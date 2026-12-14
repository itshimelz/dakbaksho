import type Redis from 'ioredis';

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
    // Loaded lazily so ioredis is never evaluated unless REDIS_URL is set
    // (it needs raw TCP sockets, which are not available in demo mode).
    const { default: IORedis } = await import('ioredis');
    const client = new IORedis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: false,
      lazyConnect: true,
    });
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

export async function checkRateLimit(
  key: string,
  capacity: number,
  refillPerSec: number,
  cost = 1
): Promise<RateLimitResult> {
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
      // Fail-open to in-memory bucket if Redis is transiently unreachable
    }
  }

  const buckets = (globalForRedis.memBuckets ??= new Map());
  if (buckets.size > 5000) {
    const staleCutoff = nowMs - 3600_000;
    for (const [k, v] of buckets) {
      if (v.ts < staleCutoff) buckets.delete(k);
    }
  }
  const cur = buckets.get(key) ?? { tokens: capacity, ts: nowMs };
  const deltaSec = Math.max(0, (nowMs - cur.ts) / 1000);
  const nextTokens = Math.min(capacity, cur.tokens + deltaSec * refillPerSec);
  if (nextTokens < cost) {
    return { allowed: false, remaining: Math.floor(nextTokens) };
  }
  buckets.set(key, { tokens: nextTokens - cost, ts: nowMs });
  return { allowed: true, remaining: Math.floor(nextTokens - cost) };
}
