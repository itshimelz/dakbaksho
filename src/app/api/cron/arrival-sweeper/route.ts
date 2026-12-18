import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { inArray, sql } from 'drizzle-orm';
import { db } from '@/db';
import { pushSubscriptions } from '@/db/schema';
import { isWebPushConfigured, sendWebPushNotification } from '@/lib/security/web-push';

function verifyCronSecret(header: string | null, expected: string | undefined): boolean {
  if (!header || !expected) return false;
  const candidate = `Bearer ${expected}`;
  const a = Buffer.from(header);
  const b = Buffer.from(candidate);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!verifyCronSecret(authHeader, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const dispatchedResult = await db.execute(sql`
    WITH ready_to_depart AS (
      SELECT letter_id
      FROM letters
      WHERE delivery_state = 'QUEUED'
        AND sent_at <= NOW() - INTERVAL '5 minutes'
      ORDER BY sent_at ASC
      LIMIT 500
      FOR UPDATE SKIP LOCKED
    ),
    updated AS (
      UPDATE letters l
      SET delivery_state = 'IN_TRANSIT',
          version = l.version + 1
      FROM ready_to_depart r
      WHERE l.letter_id = r.letter_id
      RETURNING l.letter_id
    )
    SELECT COUNT(*)::int AS departed_count FROM updated;
  `);

  const arrivedResult = await db.execute(sql`
    WITH due_letters AS (
      SELECT letter_id, recipient_user_id
      FROM letters
      WHERE delivery_state = 'IN_TRANSIT'
        AND arrives_at <= NOW()
      ORDER BY arrives_at ASC
      LIMIT 500
      FOR UPDATE SKIP LOCKED
    ),
    updated AS (
      UPDATE letters l
      SET delivery_state = 'ARRIVED_AT_POSTBOX',
          version = l.version + 1
      FROM due_letters d
      WHERE l.letter_id = d.letter_id
      RETURNING l.letter_id, l.recipient_user_id
    ),
    per_user AS (
      SELECT recipient_user_id, COUNT(*)::int AS cnt
      FROM updated
      WHERE recipient_user_id IS NOT NULL
      GROUP BY recipient_user_id
    ),
    counters AS (
      UPDATE user_mailbox_counters c
      SET in_transit_count = GREATEST(0, c.in_transit_count - p.cnt),
          uncollected_count = c.uncollected_count + p.cnt,
          updated_at = NOW()
      FROM per_user p
      WHERE c.user_id = p.recipient_user_id
    )
    SELECT
      (SELECT COUNT(*)::int FROM updated) AS arrived_count,
      COALESCE(
        (SELECT json_agg(json_build_object('userId', recipient_user_id, 'cnt', cnt)) FROM per_user),
        '[]'::json
      ) AS arrived_users;
  `);

  const arrivedRow = arrivedResult.rows[0] as
    | { arrived_count?: number; arrived_users?: Array<{ userId: string; cnt: number }> }
    | undefined;
  const arrivedUsers = Array.isArray(arrivedRow?.arrived_users) ? arrivedRow.arrived_users : [];

  let pushSentCount = 0;
  if (arrivedUsers.length > 0 && isWebPushConfigured()) {
    const userIds = arrivedUsers.map((u) => u.userId);
    const subs = await db
      .select({
        id: pushSubscriptions.id,
        userId: pushSubscriptions.userId,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
      })
      .from(pushSubscriptions)
      .where(inArray(pushSubscriptions.userId, userIds));

    const countByUser = new Map(arrivedUsers.map((u) => [u.userId, u.cnt]));
    const expiredIds: string[] = [];

    await Promise.all(
      subs.map(async (sub) => {
        const cnt = countByUser.get(sub.userId) ?? 1;
        try {
          const result = await sendWebPushNotification(sub, {
            title: 'Mail Arrived at Your Postbox',
            body:
              cnt === 1
                ? 'A new letter has arrived at your 1886 Postbox.'
                : `${cnt} new letters have arrived at your 1886 Postbox.`,
            url: '/',
            tag: 'postal-desk-arrival',
          });
          if (result.ok) pushSentCount += 1;
          else if (result.expired) expiredIds.push(sub.id);
        } catch {}
      })
    );

    if (expiredIds.length > 0) {
      await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, expiredIds));
    }
  }

  const expiredResult = await db.execute(sql`
    WITH expired_claims AS (
      SELECT letter_id, sender_user_id
      FROM letters
      WHERE delivery_state = 'PENDING_CLAIM'
        AND sent_at <= NOW() - INTERVAL '30 days'
      ORDER BY sent_at ASC
      LIMIT 250
      FOR UPDATE SKIP LOCKED
    ),
    updated AS (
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
      FROM updated u
    )
    SELECT COUNT(*)::int AS expired_count FROM updated;
  `);

  return NextResponse.json({
    ok: true,
    departedCount:
      (dispatchedResult.rows[0] as { departed_count?: number } | undefined)?.departed_count ?? 0,
    arrivedCount: arrivedRow?.arrived_count ?? 0,
    pushSentCount,
    expiredCount:
      (expiredResult.rows[0] as { expired_count?: number } | undefined)?.expired_count ?? 0,
  });
}
