import { inArray, sql } from 'drizzle-orm';
import { db } from '@/db';
import { pushSubscriptions } from '@/db/schema';
import { isWebPushConfigured, sendWebPushNotification } from '@/lib/security/web-push';

interface ArrivedUserRow {
  userId: string;
  cnt: number;
}

interface DeliveredSenderRow {
  userId: string;
  cnt: number;
  lastRecipient: string;
}

export async function deliverDueLetters(options?: {
  userId?: string;
  limit?: number;
}): Promise<{ arrivedCount: number; pushSentCount: number }> {
  const safeLimit = Math.min(500, Math.max(1, Math.floor(options?.limit ?? 500)));
  const userFilter = options?.userId
    ? sql`AND (recipient_user_id = ${options.userId} OR sender_user_id = ${options.userId})`
    : sql``;

  const result = await db.execute(sql`
    WITH due_letters AS (
      SELECT letter_id
      FROM letters
      WHERE delivery_state IN ('QUEUED', 'IN_TRANSIT')
        AND arrives_at <= NOW()
        ${userFilter}
      ORDER BY arrives_at ASC
      LIMIT ${safeLimit}
      FOR UPDATE SKIP LOCKED
    ),
    arrived AS (
      UPDATE letters l
      SET delivery_state = 'ARRIVED_AT_POSTBOX',
          version = l.version + 1
      FROM due_letters d
      WHERE l.letter_id = d.letter_id
      RETURNING
        l.letter_id,
        l.recipient_user_id,
        l.sender_user_id,
        l.recipient_display_name,
        l.recipient_po_box_code,
        l.distance_km
    ),
    recipient_arrival_notifs AS (
      INSERT INTO notifications (user_id, letter_id, title, message)
      SELECT
        a.recipient_user_id,
        a.letter_id,
        'Mail arrived',
        'A letter has arrived in your waiting stack and is ready to collect.'
      FROM arrived a
      WHERE a.recipient_user_id IS NOT NULL
    ),
    sender_delivery_notifs AS (
      INSERT INTO notifications (user_id, letter_id, title, message)
      SELECT
        a.sender_user_id,
        a.letter_id,
        'Letter delivered',
        'Your letter to ' || COALESCE(NULLIF(a.recipient_display_name, ''), a.recipient_po_box_code, 'your recipient') || ' has arrived in their waiting stack and is ready to collect.'
      FROM arrived a
      WHERE a.sender_user_id IS NOT NULL
        AND (a.recipient_user_id IS NULL OR a.sender_user_id <> a.recipient_user_id)
    ),
    per_recipient AS (
      SELECT
        recipient_user_id,
        COUNT(*)::int AS cnt,
        COALESCE(SUM(distance_km), 0)::int AS dist_km
      FROM arrived
      WHERE recipient_user_id IS NOT NULL
      GROUP BY recipient_user_id
    ),
    per_sender AS (
      SELECT
        sender_user_id,
        COUNT(*)::int AS cnt,
        MAX(COALESCE(NULLIF(recipient_display_name, ''), recipient_po_box_code, 'your recipient')) AS last_recipient
      FROM arrived
      WHERE sender_user_id IS NOT NULL
        AND (recipient_user_id IS NULL OR sender_user_id <> recipient_user_id)
      GROUP BY sender_user_id
    ),
    counter_deltas AS (
      SELECT
        user_id,
        SUM(uncollected_delta)::int AS uncollected_delta,
        SUM(received_delta)::int AS received_delta,
        SUM(notif_delta)::int AS notif_delta,
        SUM(dist_delta)::int AS dist_delta
      FROM (
        SELECT
          recipient_user_id AS user_id,
          cnt AS uncollected_delta,
          cnt AS received_delta,
          cnt AS notif_delta,
          dist_km AS dist_delta
        FROM per_recipient
        UNION ALL
        SELECT
          sender_user_id AS user_id,
          0 AS uncollected_delta,
          0 AS received_delta,
          cnt AS notif_delta,
          0 AS dist_delta
        FROM per_sender
      ) combined
      GROUP BY user_id
    ),
    counters AS (
      INSERT INTO user_mailbox_counters (
        user_id,
        in_transit_count,
        uncollected_count,
        received_count,
        unread_notif_count,
        total_distance_km,
        updated_at
      )
      SELECT
        d.user_id,
        0,
        d.uncollected_delta,
        d.received_delta,
        d.notif_delta,
        d.dist_delta,
        NOW()
      FROM counter_deltas d
      ON CONFLICT (user_id) DO UPDATE SET
        in_transit_count = GREATEST(0, user_mailbox_counters.in_transit_count - EXCLUDED.uncollected_count),
        uncollected_count = user_mailbox_counters.uncollected_count + EXCLUDED.uncollected_count,
        received_count = user_mailbox_counters.received_count + EXCLUDED.received_count,
        unread_notif_count = user_mailbox_counters.unread_notif_count + EXCLUDED.unread_notif_count,
        total_distance_km = user_mailbox_counters.total_distance_km + EXCLUDED.total_distance_km,
        updated_at = NOW()
    )
    SELECT
      (SELECT COUNT(*)::int FROM arrived) AS arrived_count,
      COALESCE(
        (SELECT json_agg(json_build_object('userId', recipient_user_id, 'cnt', cnt)) FROM per_recipient),
        '[]'::json
      ) AS arrived_users,
      COALESCE(
        (SELECT json_agg(json_build_object('userId', sender_user_id, 'cnt', cnt, 'lastRecipient', last_recipient)) FROM per_sender),
        '[]'::json
      ) AS delivered_senders;
  `);

  const row = result.rows[0] as
    | {
        arrived_count?: number;
        arrived_users?: ArrivedUserRow[];
        delivered_senders?: DeliveredSenderRow[];
      }
    | undefined;

  const arrivedCount = Number(row?.arrived_count ?? 0);
  const arrivedUsers = Array.isArray(row?.arrived_users) ? row.arrived_users : [];
  const deliveredSenders = Array.isArray(row?.delivered_senders) ? row.delivered_senders : [];

  let pushSentCount = 0;
  if (isWebPushConfigured() && (arrivedUsers.length > 0 || deliveredSenders.length > 0)) {
    const allUserIds = Array.from(
      new Set([
        ...arrivedUsers.map((u) => u.userId),
        ...deliveredSenders.map((u) => u.userId),
      ])
    );
    const subs = await db
      .select({
        id: pushSubscriptions.id,
        userId: pushSubscriptions.userId,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
      })
      .from(pushSubscriptions)
      .where(inArray(pushSubscriptions.userId, allUserIds));

    const arrivalByUser = new Map(arrivedUsers.map((u) => [u.userId, u]));
    const deliveredByUser = new Map(deliveredSenders.map((u) => [u.userId, u]));
    const expiredIds = new Set<string>();
    const tasks: Array<Promise<void>> = [];

    for (const sub of subs) {
      const arrival = arrivalByUser.get(sub.userId);
      if (arrival) {
        tasks.push(
          sendWebPushNotification(sub, {
            title:
              arrival.cnt === 1
                ? 'Dakbaksho · Mail Arrived'
                : `Dakbaksho · ${arrival.cnt} Letters Arrived`,
            body:
              arrival.cnt === 1
                ? 'A letter is ready to collect in your Postbox on dakbaksho.org.'
                : `${arrival.cnt} letters are ready to collect in your Postbox on dakbaksho.org.`,
            url: '/letterbox',
            tag: 'dakbaksho-arrival',
            kind: 'arrival',
            count: arrival.cnt,
            timestamp: Date.now(),
          })
            .then((res) => {
              if (res.ok) pushSentCount += 1;
              else if (res.expired) expiredIds.add(sub.id);
            })
            .catch(() => {})
        );
      }

      const delivered = deliveredByUser.get(sub.userId);
      if (delivered) {
        tasks.push(
          sendWebPushNotification(sub, {
            title:
              delivered.cnt === 1
                ? 'Dakbaksho · Letter Delivered'
                : `Dakbaksho · ${delivered.cnt} Letters Delivered`,
            body:
              delivered.cnt === 1
                ? `Your letter to ${delivered.lastRecipient} is ready to collect on dakbaksho.org.`
                : `${delivered.cnt} of your letters have arrived on dakbaksho.org.`,
            url: '/atlas',
            tag: 'dakbaksho-delivered',
            kind: 'delivered',
            count: delivered.cnt,
            timestamp: Date.now(),
          })
            .then((res) => {
              if (res.ok) pushSentCount += 1;
              else if (res.expired) expiredIds.add(sub.id);
            })
            .catch(() => {})
        );
      }
    }

    await Promise.all(tasks);

    if (expiredIds.size > 0) {
      await db
        .delete(pushSubscriptions)
        .where(inArray(pushSubscriptions.id, Array.from(expiredIds)));
    }
  }

  return { arrivedCount, pushSentCount };
}
