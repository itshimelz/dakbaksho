import type Redis from 'ioredis';
import { sql } from 'drizzle-orm';
import { db } from '@/db';

const MAX_MEM_BUCKETS = 5_000;
const MEM_BUCKET_STALE_MS = 3_600_000;

const LUA_TOKEN_BUCKET = `
local data = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(data[1]) or tonumber(ARGV[1])
local last_ts = tonumber(data[2]) or tonumber(ARGV[3])
local delta = math.max(0, (tonumber(ARGV[3]) - last_ts) / 1000.0)
tokens = math.min(tonumber(ARGV[1]), tokens + delta * tonumber(ARGV[2]))
if tokens < tonumber(ARGV[4]) then
  return {0, math.floor(tokens)}
end
tokens = tokens - tonumber(ARGV[4])
redis.call('HMSET', KEYS[1], 'tokens', tokens, 'ts', ARGV[3])
redis.call('PEXPIRE', KEYS[1], math.ceil((tonumber(ARGV[1]) / tonumber(ARGV[2])) * 1000) + 5000)
return {1, math.floor(tokens)}
`;

const globalForRedis = globalThis as unknown as {
  redisClient?: Redis | null;
  memBuckets?: Map<string, { tokens: number; ts: number }>;
};

async function getRedis(): Promise<Redis | null> {
  if (globalForRedis.redisClient !== undefined) return globalForRedis.redisClient;
  if (!process.env.REDIS_URL) {
    globalForRedis.redisClient = null;
    return null;
  }
  try {
    // EXTERNAL: ioredis requires raw TCP sockets unavailable in Cloudflare Workers
    const { default: IORedis } = await import('ioredis');
    const client = new IORedis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: false,
      lazyConnect: true,
    });
    client.on('error', () => {});
    globalForRedis.redisClient = client;
    return client;
  } catch {
    globalForRedis.redisClient = null;
    return null;
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
}

export interface PersistentRateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export async function checkPersistentRateLimit(
  bucketKey: string,
  limit: number,
  windowSec: number
): Promise<PersistentRateLimitResult> {
  const safeLimit = Math.max(1, Math.floor(limit));
  const safeWindowSec = Math.max(1, Math.floor(windowSec));
  if (process.env.NODE_ENV === 'development' && !bucketKey.startsWith('nonce:')) {
    return { allowed: true, remaining: safeLimit, retryAfterSec: 0 };
  }
  try {
    const result = await db.execute(sql`
      INSERT INTO security_rate_buckets (bucket_key, hit_count, reset_at)
      VALUES (${bucketKey}, 1, NOW() + (${safeWindowSec} * INTERVAL '1 second'))
      ON CONFLICT (bucket_key) DO UPDATE SET
        hit_count = CASE
          WHEN security_rate_buckets.reset_at <= NOW() THEN 1
          ELSE security_rate_buckets.hit_count + 1
        END,
        reset_at = CASE
          WHEN security_rate_buckets.reset_at <= NOW() THEN NOW() + (${safeWindowSec} * INTERVAL '1 second')
          ELSE security_rate_buckets.reset_at
        END
      RETURNING hit_count, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (reset_at - NOW()))))::int AS retry_after_sec
    `);
    const row = result.rows[0] as
      | { hit_count?: number | string; retry_after_sec?: number | string }
      | undefined;
    const hitCount = Number(row?.hit_count ?? 1);
    const retryAfterSec = Number(row?.retry_after_sec ?? safeWindowSec);
    if (hitCount > safeLimit) {
      return { allowed: false, remaining: 0, retryAfterSec };
    }
    return { allowed: true, remaining: Math.max(0, safeLimit - hitCount), retryAfterSec };
  } catch {
    const fallback = await checkRateLimit(bucketKey, safeLimit, safeLimit / safeWindowSec);
    return {
      allowed: fallback.allowed,
      remaining: fallback.remaining,
      retryAfterSec: fallback.allowed ? 0 : safeWindowSec,
    };
  }
}

export async function consumeReplayNonce(nonce: string, ttlSec: number): Promise<boolean> {
  const safeTtlSec = Math.max(1, Math.floor(ttlSec));
  try {
    const result = await db.execute(sql`
      INSERT INTO security_rate_buckets (bucket_key, hit_count, reset_at)
      VALUES (${`nonce:${nonce}`}, 1, NOW() + (${safeTtlSec} * INTERVAL '1 second'))
      ON CONFLICT (bucket_key) DO UPDATE SET
        hit_count = CASE
          WHEN security_rate_buckets.reset_at <= NOW() THEN 1
          ELSE security_rate_buckets.hit_count + 1
        END,
        reset_at = CASE
          WHEN security_rate_buckets.reset_at <= NOW() THEN NOW() + (${safeTtlSec} * INTERVAL '1 second')
          ELSE security_rate_buckets.reset_at
        END
      RETURNING hit_count
    `);
    const row = result.rows[0] as { hit_count?: number | string } | undefined;
    return Number(row?.hit_count ?? 2) === 1;
  } catch {
    return false;
  }
}

export async function checkRateLimit(
  key: string,
  capacity: number,
  refillPerSec: number,
  cost = 1
): Promise<RateLimitResult> {
  if (process.env.NODE_ENV === 'development') {
    return { allowed: true, remaining: capacity };
  }
  const nowMs = Date.now();
  const redis = await getRedis();

  if (redis) {
    try {
      const res = (await redis.eval(
        LUA_TOKEN_BUCKET,
        1,
        key,
        String(capacity),
        String(refillPerSec),
        String(nowMs),
        String(cost)
      )) as [number, number];
      return { allowed: res[0] === 1, remaining: res[1] };
    } catch {
    }
  }

  const buckets = (globalForRedis.memBuckets ??= new Map());
  if (buckets.size >= MAX_MEM_BUCKETS && !buckets.has(key)) {
    const staleCutoff = nowMs - MEM_BUCKET_STALE_MS;
    for (const [k, v] of buckets) {
      if (v.ts < staleCutoff) buckets.delete(k);
    }
    while (buckets.size >= MAX_MEM_BUCKETS) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) break;
      buckets.delete(oldestKey);
    }
  }
  const cur = buckets.get(key) ?? { tokens: capacity, ts: nowMs };
  const deltaSec = Math.max(0, (nowMs - cur.ts) / 1000);
  const nextTokens = Math.min(capacity, cur.tokens + deltaSec * refillPerSec);
  if (nextTokens < cost) {
    return { allowed: false, remaining: Math.floor(nextTokens) };
  }
  buckets.delete(key);
  buckets.set(key, { tokens: nextTokens - cost, ts: nowMs });
  return { allowed: true, remaining: Math.floor(nextTokens - cost) };
}
