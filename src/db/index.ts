import { AsyncLocalStorage } from 'node:async_hooks';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Client, Pool } from 'pg';
import * as schema from './schema';

type Db = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { pgPool?: Pool; drizzleDb?: Db };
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

function createWorkerClient(): Client {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set.');
  }
  return new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 6_000,
    statement_timeout: 10_000,
  });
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

function getPool(): Pool {
  if (isCloudflareWorkersRuntime()) {
    return createCloudflarePoolAdapter();
  }
  if (!globalForDb.pgPool) {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL is not set.');
    }
    const parsedMax = Number(process.env.PG_POOL_MAX);
    const maxConnections =
      Number.isFinite(parsedMax) && parsedMax > 0 ? Math.floor(parsedMax) : 10;

    globalForDb.pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: maxConnections,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 5_000,
      statement_timeout: 10_000,
      idle_in_transaction_session_timeout: 15_000,
      allowExitOnIdle: true,
    });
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
