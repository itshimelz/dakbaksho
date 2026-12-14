import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

type Db = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { pgPool?: Pool; drizzleDb?: Db };

/** True when a database connection string is configured (false in demo mode). */
export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function getPool(): Pool {
  if (!globalForDb.pgPool) {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL is not set (demo mode)');
    }
    globalForDb.pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 20,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return globalForDb.pgPool;
}

function getDb(): Db {
  return (globalForDb.drizzleDb ??= drizzle(getPool(), { schema }));
}

// Lazy proxies: importing this module never opens a connection or reads env,
// so the app can build and boot without DATABASE_URL.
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
