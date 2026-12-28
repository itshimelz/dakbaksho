import { sql } from 'drizzle-orm';
import { db, isDbConfigured, withDbSession } from '@/db';
import { deliverDueLetters } from '@/lib/postal/arrival-sweep';

export interface ArrivalSweepSummary {
  departedCount: number;
  arrivedCount: number;
  pushSentCount: number;
  expiredClaimCount: number;
  prunedRateBuckets: number;
  durationMs: number;
}

const SWEEP_INTERVAL_MS = 60_000;
const INITIAL_DELAY_MS = 15_000;

const globalSweeper = globalThis as unknown as {
  postalSweeperStarted?: boolean;
  postalSweeperRunning?: boolean;
  postalSweeperTimer?: ReturnType<typeof setInterval>;
};

export async function runArrivalSweepTick(): Promise<ArrivalSweepSummary> {
  const startedAt = Date.now();
  return withDbSession(async () => {
    const sweepResult = await db.execute(sql`
      WITH ready_to_depart AS (
        SELECT letter_id
        FROM letters
        WHERE delivery_state = 'QUEUED'
          AND sent_at <= NOW() - INTERVAL '5 minutes'
          AND arrives_at > NOW()
        ORDER BY sent_at ASC
        LIMIT 500
        FOR UPDATE SKIP LOCKED
      ),
      departed AS (
        UPDATE letters l
        SET delivery_state = 'IN_TRANSIT',
            version = l.version + 1
        FROM ready_to_depart r
        WHERE l.letter_id = r.letter_id
        RETURNING l.letter_id
      ),
      expired_claims AS (
        SELECT letter_id, sender_user_id
        FROM letters
        WHERE delivery_state = 'PENDING_CLAIM'
          AND sent_at <= NOW() - INTERVAL '30 days'
        ORDER BY sent_at ASC
        LIMIT 250
        FOR UPDATE SKIP LOCKED
      ),
      expired AS (
        UPDATE letters l
        SET delivery_state = 'RETURNED_TO_SENDER',
            version = l.version + 1
        FROM expired_claims e
        WHERE l.letter_id = e.letter_id
        RETURNING l.letter_id, l.sender_user_id
      ),
      return_notifs AS (
        INSERT INTO notifications (user_id, letter_id, title, message)
        SELECT
          e.sender_user_id,
          e.letter_id,
          'Letter Returned (Unclaimed)',
          'A letter sent to an unregistered email was not claimed within 30 days and has been returned.'
        FROM expired e
        WHERE e.sender_user_id IS NOT NULL
      ),
      stale_buckets AS (
        SELECT bucket_key
        FROM security_rate_buckets
        WHERE reset_at <= NOW() - INTERVAL '1 hour'
        LIMIT 500
      ),
      pruned_buckets AS (
        DELETE FROM security_rate_buckets b
        USING stale_buckets s
        WHERE b.bucket_key = s.bucket_key
        RETURNING b.bucket_key
      )
      SELECT
        (SELECT COUNT(*)::int FROM departed) AS departed_count,
        (SELECT COUNT(*)::int FROM expired) AS expired_count,
        (SELECT COUNT(*)::int FROM pruned_buckets) AS pruned_buckets_count
    `);

    const row = (sweepResult.rows[0] ?? {}) as {
      departed_count?: number;
      expired_count?: number;
      pruned_buckets_count?: number;
    };

    const delivered = await deliverDueLetters({ limit: 500 });

    await db.execute(sql`
      DELETE FROM letters
      WHERE letter_id IN (
        SELECT letter_id
        FROM letters
        WHERE delivery_state = 'RECALLED'
          AND sent_at <= NOW() - INTERVAL '7 days'
        LIMIT 500
      )
    `);

    return {
      departedCount: Number(row.departed_count ?? 0),
      arrivedCount: delivered.arrivedCount,
      pushSentCount: delivered.pushSentCount,
      expiredClaimCount: Number(row.expired_count ?? 0),
      prunedRateBuckets: Number(row.pruned_buckets_count ?? 0),
      durationMs: Date.now() - startedAt,
    };
  });
}

export function startBackgroundArrivalSweeper(): void {
  if (globalSweeper.postalSweeperStarted) return;
  if (!isDbConfigured()) return;
  if (process.env.NODE_ENV === 'test' || process.env.DISABLE_BACKGROUND_SWEEPER === '1') return;

  globalSweeper.postalSweeperStarted = true;

  const executeTick = async () => {
    if (globalSweeper.postalSweeperRunning) return;
    globalSweeper.postalSweeperRunning = true;
    try {
      await runArrivalSweepTick();
    } catch (err) {
      const record = err && typeof err === 'object' ? (err as { code?: unknown; cause?: unknown }) : null;
      const causeObj =
        record?.cause && typeof record.cause === 'object'
          ? (record.cause as { code?: unknown; message?: unknown; detail?: unknown })
          : null;
      const message =
        typeof causeObj?.message === 'string' && causeObj.message
          ? causeObj.message
          : err instanceof Error
            ? err.message
            : String(err);
      const code =
        typeof causeObj?.code === 'string'
          ? causeObj.code
          : typeof record?.code === 'string'
            ? record.code
            : undefined;
      const detail = typeof causeObj?.detail === 'string' ? causeObj.detail : undefined;
      console.error(
        JSON.stringify({
          level: 'error',
          component: 'background-sweeper',
          code,
          message,
          detail,
          ts: new Date().toISOString(),
        })
      );
    } finally {
      globalSweeper.postalSweeperRunning = false;
    }
  };

  const initialTimer = setTimeout(() => {
    void executeTick();
    const interval = setInterval(() => {
      void executeTick();
    }, SWEEP_INTERVAL_MS);
    if (typeof interval.unref === 'function') {
      interval.unref();
    }
    globalSweeper.postalSweeperTimer = interval;
  }, INITIAL_DELAY_MS);

  if (typeof initialTimer.unref === 'function') {
    initialTimer.unref();
  }
}
