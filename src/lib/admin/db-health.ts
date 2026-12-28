import { sql } from 'drizzle-orm';
import { db, isDbConfigured, withDbSession } from '@/db';
import { letters, outboxEvents, sessions, userMailboxCounters, users } from '@/db/schema';

export type DbHealthStatus = 'HEALTHY' | 'DEGRADED' | 'DOWN';

export interface DbTableHealth {
  tableName: string;
  liveRows: number;
  deadRows: number;
  deadRatioPct: number;
  seqScans: number;
  idxScans: number;
  idxScanRatioPct: number;
  totalBytes: number;
  lastAutovacuum: string | null;
}

export interface DbIndexHealth {
  indexName: string;
  tableName: string;
  scans: number;
  tuplesRead: number;
  sizeBytes: number;
}

export interface AdminDbHealth {
  checkedAt: string;
  status: DbHealthStatus;
  configured: boolean;
  latencyMs: number;
  databaseName: string;
  postgresVersion: string;
  databaseSizeBytes: number;
  cacheHitRatioPct: number | null;
  transactions: {
    commits: number;
    rollbacks: number;
    deadlocks: number;
  };
  connections: {
    total: number;
    active: number;
    idle: number;
    idleInTransaction: number;
    waiting: number;
    restricted: boolean;
  };
  queues: {
    unprocessedOutbox: number;
    expiredSessions: number;
    overdueInTransit: number;
    usersCount: number;
    countersCount: number;
  };
  tables: DbTableHealth[];
  indexes: DbIndexHealth[];
  warnings: string[];
  cacheAgeMs: number;
}

const DB_HEALTH_CACHE_TTL_MS = 10_000;

const globalDbHealthState = globalThis as unknown as {
  dbHealthCache?: { data: AdminDbHealth; fetchedAtMs: number };
  dbHealthInFlight?: Promise<AdminDbHealth>;
};

function shortPgVersion(raw: string): string {
  const match = raw.match(/PostgreSQL\s+[\d.]+/i);
  return match ? match[0] : raw.slice(0, 48);
}

async function computeAdminDbHealth(): Promise<AdminDbHealth> {
  const checkedAt = new Date().toISOString();
  if (!isDbConfigured()) {
    return {
      checkedAt,
      status: 'DOWN',
      configured: false,
      latencyMs: 0,
      databaseName: 'unconfigured',
      postgresVersion: 'unknown',
      databaseSizeBytes: 0,
      cacheHitRatioPct: null,
      transactions: { commits: 0, rollbacks: 0, deadlocks: 0 },
      connections: {
        total: 0,
        active: 0,
        idle: 0,
        idleInTransaction: 0,
        waiting: 0,
        restricted: true,
      },
      queues: {
        unprocessedOutbox: 0,
        expiredSessions: 0,
        overdueInTransit: 0,
        usersCount: 0,
        countersCount: 0,
      },
      tables: [],
      indexes: [],
      warnings: ['DATABASE_URL is not configured.'],
      cacheAgeMs: 0,
    };
  }

  return withDbSession(async () => {
    const startedAt = Date.now();
    try {
      const metaRes = await db.execute<{
        version: string;
        db_name: string;
        db_size_bytes: string;
      }>(sql`
        SELECT
          version() AS version,
          current_database() AS db_name,
          pg_database_size(current_database())::bigint AS db_size_bytes
      `);
      const latencyMs = Date.now() - startedAt;
      const metaRow = metaRes.rows?.[0];

      const [statDbRes, activityRes, tableRes, indexRes, queueRes] = await Promise.all([
        db
          .execute<{
            numbackends: number;
            xact_commit: string;
            xact_rollback: string;
            blks_read: string;
            blks_hit: string;
            deadlocks: string;
          }>(sql`
            SELECT
              numbackends::int AS numbackends,
              xact_commit::bigint AS xact_commit,
              xact_rollback::bigint AS xact_rollback,
              blks_read::bigint AS blks_read,
              blks_hit::bigint AS blks_hit,
              deadlocks::bigint AS deadlocks
            FROM pg_stat_database
            WHERE datname = current_database()
            LIMIT 1
          `)
          .catch(() => null),
        db
          .execute<{
            total: number;
            active: number;
            idle: number;
            idle_in_tx: number;
            waiting: number;
          }>(sql`
            SELECT
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE state = 'active')::int AS active,
              COUNT(*) FILTER (WHERE state = 'idle')::int AS idle,
              COUNT(*) FILTER (WHERE state = 'idle in transaction')::int AS idle_in_tx,
              COUNT(*) FILTER (WHERE wait_event_type IS NOT NULL AND state = 'active')::int AS waiting
            FROM pg_stat_activity
            WHERE datname = current_database()
          `)
          .catch(() => null),
        db
          .execute<{
            table_name: string;
            live_rows: string;
            dead_rows: string;
            seq_scans: string;
            idx_scans: string;
            total_bytes: string;
            last_autovacuum: string | null;
          }>(sql`
            SELECT
              relname AS table_name,
              COALESCE(n_live_tup, 0)::bigint AS live_rows,
              COALESCE(n_dead_tup, 0)::bigint AS dead_rows,
              COALESCE(seq_scan, 0)::bigint AS seq_scans,
              COALESCE(idx_scan, 0)::bigint AS idx_scans,
              pg_total_relation_size(relid)::bigint AS total_bytes,
              last_autovacuum::text AS last_autovacuum
            FROM pg_stat_user_tables
            WHERE schemaname = 'public'
            ORDER BY pg_total_relation_size(relid) DESC
            LIMIT 12
          `)
          .catch(() => null),
        db
          .execute<{
            index_name: string;
            table_name: string;
            scans: string;
            tuples_read: string;
            size_bytes: string;
          }>(sql`
            SELECT
              indexrelname AS index_name,
              relname AS table_name,
              COALESCE(idx_scan, 0)::bigint AS scans,
              COALESCE(idx_tup_read, 0)::bigint AS tuples_read,
              pg_relation_size(indexrelid)::bigint AS size_bytes
            FROM pg_stat_user_indexes
            WHERE schemaname = 'public'
            ORDER BY COALESCE(idx_scan, 0) DESC, pg_relation_size(indexrelid) DESC
            LIMIT 14
          `)
          .catch(() => null),
        Promise.all([
          db
            .select({ cnt: sql<number>`COUNT(*) FILTER (WHERE ${outboxEvents.processedAt} IS NULL)::int` })
            .from(outboxEvents),
          db
            .select({ cnt: sql<number>`COUNT(*) FILTER (WHERE ${sessions.expiresAt} <= NOW())::int` })
            .from(sessions),
          db
            .select({
              cnt: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} IN ('QUEUED', 'IN_TRANSIT') AND ${letters.arrivesAt} <= NOW())::int`,
            })
            .from(letters),
          db.select({ cnt: sql<number>`COUNT(*)::int` }).from(users),
          db.select({ cnt: sql<number>`COUNT(*)::int` }).from(userMailboxCounters),
        ]),
      ]);

      const statDb = statDbRes?.rows?.[0];
      const blksHit = Number(statDb?.blks_hit ?? 0);
      const blksRead = Number(statDb?.blks_read ?? 0);
      const totalBlks = blksHit + blksRead;
      const cacheHitRatioPct =
        totalBlks > 0 ? Math.round((blksHit / totalBlks) * 1000) / 10 : null;

      const activity = activityRes?.rows?.[0];
      const restrictedActivity = !activity;
      const connections = {
        total: activity ? Number(activity.total) : Number(statDb?.numbackends ?? 0),
        active: activity ? Number(activity.active) : 0,
        idle: activity ? Number(activity.idle) : 0,
        idleInTransaction: activity ? Number(activity.idle_in_tx) : 0,
        waiting: activity ? Number(activity.waiting) : 0,
        restricted: restrictedActivity,
      };

      const tables: DbTableHealth[] = (tableRes?.rows ?? []).map((row) => {
        const liveRows = Number(row.live_rows) || 0;
        const deadRows = Number(row.dead_rows) || 0;
        const seqScans = Number(row.seq_scans) || 0;
        const idxScans = Number(row.idx_scans) || 0;
        const totalTuples = liveRows + deadRows;
        const totalScans = seqScans + idxScans;
        return {
          tableName: row.table_name,
          liveRows,
          deadRows,
          deadRatioPct:
            totalTuples > 0 ? Math.round((deadRows / totalTuples) * 1000) / 10 : 0,
          seqScans,
          idxScans,
          idxScanRatioPct:
            totalScans > 0 ? Math.round((idxScans / totalScans) * 1000) / 10 : 100,
          totalBytes: Number(row.total_bytes) || 0,
          lastAutovacuum: row.last_autovacuum,
        };
      });

      const indexes: DbIndexHealth[] = (indexRes?.rows ?? []).map((row) => ({
        indexName: row.index_name,
        tableName: row.table_name,
        scans: Number(row.scans) || 0,
        tuplesRead: Number(row.tuples_read) || 0,
        sizeBytes: Number(row.size_bytes) || 0,
      }));

      const [outboxRows, expiredSessionRows, overdueRows, userCountRows, counterCountRows] =
        queueRes;
      const queues = {
        unprocessedOutbox: outboxRows[0]?.cnt ?? 0,
        expiredSessions: expiredSessionRows[0]?.cnt ?? 0,
        overdueInTransit: overdueRows[0]?.cnt ?? 0,
        usersCount: userCountRows[0]?.cnt ?? 0,
        countersCount: counterCountRows[0]?.cnt ?? 0,
      };

      const warnings: string[] = [];
      if (latencyMs > 300) {
        warnings.push(`High database ping latency (${latencyMs}ms).`);
      }
      if (cacheHitRatioPct !== null && cacheHitRatioPct < 95) {
        warnings.push(`Buffer cache hit ratio is below 95% (${cacheHitRatioPct}%).`);
      }
      if (queues.overdueInTransit > 10) {
        warnings.push(
          `${queues.overdueInTransit} in-transit letters are past their arrival time; check the arrival sweeper.`
        );
      }
      if (queues.unprocessedOutbox > 50) {
        warnings.push(`${queues.unprocessedOutbox} unprocessed outbox events are queued.`);
      }
      if (connections.idleInTransaction > 3) {
        warnings.push(`${connections.idleInTransaction} connections are idle in transaction.`);
      }
      if (queues.usersCount > queues.countersCount) {
        warnings.push(
          `${queues.usersCount - queues.countersCount} user(s) are missing a user_mailbox_counters row.`
        );
      }
      const bloated = tables.find((t) => t.deadRows >= 500 && t.deadRatioPct >= 25);
      if (bloated) {
        warnings.push(
          `Table "${bloated.tableName}" has ${bloated.deadRatioPct}% dead tuples (${bloated.deadRows} rows).`
        );
      }

      const status: DbHealthStatus = warnings.length > 0 ? 'DEGRADED' : 'HEALTHY';

      return {
        checkedAt,
        status,
        configured: true,
        latencyMs,
        databaseName: metaRow?.db_name || 'postgres',
        postgresVersion: shortPgVersion(metaRow?.version || 'PostgreSQL'),
        databaseSizeBytes: Number(metaRow?.db_size_bytes ?? 0),
        cacheHitRatioPct,
        transactions: {
          commits: Number(statDb?.xact_commit ?? 0),
          rollbacks: Number(statDb?.xact_rollback ?? 0),
          deadlocks: Number(statDb?.deadlocks ?? 0),
        },
        connections,
        queues,
        tables,
        indexes,
        warnings,
        cacheAgeMs: 0,
      };
    } catch (err) {
      console.error('Admin DB health check failed:', err);
      return {
        checkedAt,
        status: 'DOWN',
        configured: true,
        latencyMs: Date.now() - startedAt,
        databaseName: 'unreachable',
        postgresVersion: 'unknown',
        databaseSizeBytes: 0,
        cacheHitRatioPct: null,
        transactions: { commits: 0, rollbacks: 0, deadlocks: 0 },
        connections: {
          total: 0,
          active: 0,
          idle: 0,
          idleInTransaction: 0,
          waiting: 0,
          restricted: true,
        },
        queues: {
          unprocessedOutbox: 0,
          expiredSessions: 0,
          overdueInTransit: 0,
          usersCount: 0,
          countersCount: 0,
        },
        tables: [],
        indexes: [],
        warnings: ['Database connection check failed. Inspect server logs for details.'],
        cacheAgeMs: 0,
      };
    }
  });
}

export async function getAdminDbHealth(options?: {
  forceFresh?: boolean;
}): Promise<AdminDbHealth> {
  const now = Date.now();
  const cached = globalDbHealthState.dbHealthCache;
  if (!options?.forceFresh && cached && now - cached.fetchedAtMs < DB_HEALTH_CACHE_TTL_MS) {
    return {
      ...cached.data,
      cacheAgeMs: now - cached.fetchedAtMs,
    };
  }

  if (!options?.forceFresh && globalDbHealthState.dbHealthInFlight) {
    return globalDbHealthState.dbHealthInFlight;
  }

  const pending = computeAdminDbHealth()
    .then((data) => {
      globalDbHealthState.dbHealthCache = { data, fetchedAtMs: Date.now() };
      return data;
    })
    .finally(() => {
      if (globalDbHealthState.dbHealthInFlight === pending) {
        globalDbHealthState.dbHealthInFlight = undefined;
      }
    });

  globalDbHealthState.dbHealthInFlight = pending;
  return pending;
}
