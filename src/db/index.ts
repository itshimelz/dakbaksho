import { AsyncLocalStorage } from 'node:async_hooks';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Client, Pool, type ClientConfig, type PoolConfig } from 'pg';
import * as schema from './schema';

type Db = NodePgDatabase<typeof schema>;

const DEFAULT_PG_POOL_MAX = 6;
const MAX_PG_POOL_LIMIT = 25;
const POOL_IDLE_TIMEOUT_MS = 15_000;
const POOL_CONNECT_TIMEOUT_MS = 15_000;
const WORKER_CONNECT_TIMEOUT_MS = 15_000;
const QUERY_TIMEOUT_MS = 12_000;
const STATEMENT_TIMEOUT_MS = 10_000;
const IDLE_TX_TIMEOUT_MS = 15_000;
const SOCKET_KEEPALIVE_DELAY_MS = 10_000;
const POOL_MAX_USES = 7_500;

const globalForDb = globalThis as unknown as {
  pgPool?: Pool;
  drizzleDb?: Db;
  pgShutdownHookRegistered?: boolean;
};
const requestClientStorage = new AsyncLocalStorage<Client>();

export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function isCloudflareWorkersRuntime(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.userAgent === 'string' &&
    navigator.userAgent.includes('Cloudflare-Workers')
  );
}

function isTransactionPoolerUrl(connectionString: string): boolean {
  try {
    const parsed = new URL(connectionString);
    if (parsed.port === '6543') return true;
    const pgbouncer = parsed.searchParams.get('pgbouncer');
    return pgbouncer === 'true' || pgbouncer === '1';
  } catch {
    return connectionString.includes(':6543') || connectionString.includes('pgbouncer=true');
  }
}

function resolvePoolMax(raw: string | undefined): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return DEFAULT_PG_POOL_MAX;
  }
  return Math.min(MAX_PG_POOL_LIMIT, Math.floor(parsed));
}

function createWorkerClient(): Client {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set.');
  }
  const config: ClientConfig = {
    connectionString,
    connectionTimeoutMillis: WORKER_CONNECT_TIMEOUT_MS,
    query_timeout: QUERY_TIMEOUT_MS,
  };
  if (!isTransactionPoolerUrl(connectionString)) {
    config.statement_timeout = STATEMENT_TIMEOUT_MS;
  }
  return new Client(config);
}

export async function withDbSession<T>(fn: () => Promise<T>): Promise<T> {
  if (!isCloudflareWorkersRuntime()) {
    return fn();
  }
  if (requestClientStorage.getStore()) {
    return fn();
  }
  const client = createWorkerClient();
  await client.connect();
  try {
    return await requestClientStorage.run(client, fn);
  } finally {
    await client.end().catch(() => {});
  }
}

function createCloudflarePoolAdapter(): Pool {
  const adapter = {
    async query(...args: unknown[]) {
      const scoped = requestClientStorage.getStore();
      if (scoped) {
        return await (scoped.query as (...a: unknown[]) => Promise<unknown>)(...args);
      }
      const client = createWorkerClient();
      await client.connect();
      try {
        return await (client.query as (...a: unknown[]) => Promise<unknown>)(...args);
      } finally {
        await client.end().catch(() => {});
      }
    },
    async connect() {
      const scoped = requestClientStorage.getStore();
      if (scoped) {
        const release = () => {};
        return Object.assign(scoped, { release });
      }
      const client = createWorkerClient();
      await client.connect();
      const release = () => {
        void client.end().catch(() => {});
      };
      return Object.assign(client, { release });
    },
    async end() {},
    on() {
      return adapter;
    },
  };
  return adapter as unknown as Pool;
}

function registerGracefulPoolDrain(): void {
  if (globalForDb.pgShutdownHookRegistered || typeof process === 'undefined' || !process.once) {
    return;
  }
  globalForDb.pgShutdownHookRegistered = true;
  const drain = () => {
    const activePool = globalForDb.pgPool;
    if (!activePool) return;
    globalForDb.pgPool = undefined;
    globalForDb.drizzleDb = undefined;
    void activePool.end().catch(() => {});
  };
  process.once('SIGTERM', drain);
  process.once('SIGINT', drain);
}

function getPool(): Pool {
  if (isCloudflareWorkersRuntime()) {
    return createCloudflarePoolAdapter();
  }
  if (!globalForDb.pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is not set.');
    }
    const maxConnections = resolvePoolMax(process.env.PG_POOL_MAX);
    const poolConfig: PoolConfig = {
      connectionString,
      max: maxConnections,
      min: 0,
      idleTimeoutMillis: POOL_IDLE_TIMEOUT_MS,
      connectionTimeoutMillis: POOL_CONNECT_TIMEOUT_MS,
      query_timeout: QUERY_TIMEOUT_MS,
      maxUses: POOL_MAX_USES,
      keepAlive: true,
      keepAliveInitialDelayMillis: SOCKET_KEEPALIVE_DELAY_MS,
      allowExitOnIdle: true,
    };
    if (!isTransactionPoolerUrl(connectionString)) {
      poolConfig.statement_timeout = STATEMENT_TIMEOUT_MS;
      poolConfig.idle_in_transaction_session_timeout = IDLE_TX_TIMEOUT_MS;
    }

    const nextPool = new Pool(poolConfig);
    nextPool.on('error', (err) => {
      console.error(
        JSON.stringify({
          level: 'error',
          component: 'pg-pool',
          message: err instanceof Error ? err.message : String(err),
          ts: new Date().toISOString(),
        })
      );
    });
    globalForDb.pgPool = nextPool;
    registerGracefulPoolDrain();
  }
  return globalForDb.pgPool;
}

function getDb(): Db {
  return (globalForDb.drizzleDb ??= drizzle(getPool(), { schema }));
}

function lazy<T extends object>(resolve: () => T): T {
  return new Proxy({} as T, {
    get(_t, prop) {
      const target = resolve();
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

export const db = lazy(getDb);
export const pool = lazy(getPool);

export async function checkDbHealth(): Promise<{
  configured: boolean;
  ok: boolean;
  latencyMs: number;
}> {
  if (!isDbConfigured()) {
    return { configured: false, ok: true, latencyMs: 0 };
  }
  const startedAt = Date.now();
  try {
    await withDbSession(async () => {
      await pool.query('SELECT 1');
    });
    return {
      configured: true,
      ok: true,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    console.error(
      JSON.stringify({
        level: 'error',
        component: 'db-health',
        message: err instanceof Error ? err.message : String(err),
        ts: new Date().toISOString(),
      })
    );
    return {
      configured: true,
      ok: false,
      latencyMs: Date.now() - startedAt,
    };
  }
}
