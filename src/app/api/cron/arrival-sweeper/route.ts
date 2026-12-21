import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { deliverDueLetters } from '@/lib/postal/arrival-sweep';

function verifyCronSecret(header: string | null, expected: string | undefined): boolean {
  if (!header || !expected) return false;
  const candidate = `Bearer ${expected}`;
  const a = Buffer.from(header);
  const b = Buffer.from(candidate);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const authHeader = request.headers.get('authorization');
    if (!verifyCronSecret(authHeader, process.env.CRON_SECRET)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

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
      events AS (
        INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
        SELECT
          'LETTER',
          u.letter_id::text,
          'LETTER_RETURNED_UNCLAIMED',
          jsonb_build_object('letterId', u.letter_id, 'senderUserId', u.sender_user_id)
        FROM expired u
      )
      SELECT
        (SELECT COUNT(*)::int FROM departed) AS departed_count,
        (SELECT COUNT(*)::int FROM expired) AS expired_count;
    `);

    const sweepRow = sweepResult.rows[0] as
      | {
          departed_count?: number;
          expired_count?: number;
        }
      | undefined;

    const { arrivedCount, pushSentCount } = await deliverDueLetters({ limit: 500 });

    await db.execute(sql`
      DELETE FROM security_rate_buckets
      WHERE ctid IN (
        SELECT ctid
        FROM security_rate_buckets
        WHERE reset_at <= NOW() - INTERVAL '1 hour'
        LIMIT 5000
      )
    `);

    await db.execute(sql`
      DELETE FROM letters
      WHERE letter_id IN (
        SELECT letter_id
        FROM letters
        WHERE delivery_state = 'RECALLED'
          AND sent_at <= NOW() - INTERVAL '7 days'
        LIMIT 1000
      )
    `);

    return NextResponse.json({
      ok: true,
      departedCount: sweepRow?.departed_count ?? 0,
      arrivedCount,
      pushSentCount,
      expiredCount: sweepRow?.expired_count ?? 0,
    });
  });
}
