import { and, eq, isNull, sql } from 'drizzle-orm';
import { db, isDbConfigured, withDbSession } from '@/db';
import { letters, outboxEvents, sessions } from '@/db/schema';

export interface AdminOutboxItem {
  eventId: number;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  createdAt: string;
  ageMinutes: number;
}

export interface AdminOverdueLetterItem {
  letterId: string;
  deliveryState: string;
  carrierMode: string;
  senderCitySlug: string;
  recipientCitySlug: string;
  sentAt: string;
  arrivesAt: string;
  overdueMinutes: number;
}

export interface AdminQueueSnapshot {
  checkedAt: string;
  counts: {
    unprocessedOutbox: number;
    overdueLetters: number;
    expiredSessions: number;
    recalledCleanupReady: number;
  };
  outbox: AdminOutboxItem[];
  overdueLetters: AdminOverdueLetterItem[];
}

export async function getAdminQueueSnapshot(): Promise<AdminQueueSnapshot> {
  const checkedAt = new Date().toISOString();
  if (!isDbConfigured()) {
    return {
      checkedAt,
      counts: {
        unprocessedOutbox: 0,
        overdueLetters: 0,
        expiredSessions: 0,
        recalledCleanupReady: 0,
      },
      outbox: [],
      overdueLetters: [],
    };
  }

  return withDbSession(async () => {
    const [outboxCountRes, overdueCountRes, expiredSessionRes, recalledRes, outboxRows, overdueRows] =
      await Promise.all([
        db
          .select({ cnt: sql<number>`COUNT(*) FILTER (WHERE ${outboxEvents.processedAt} IS NULL)::int` })
          .from(outboxEvents),
        db
          .select({
            cnt: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} IN ('QUEUED', 'IN_TRANSIT') AND ${letters.arrivesAt} <= NOW())::int`,
          })
          .from(letters),
        db
          .select({ cnt: sql<number>`COUNT(*) FILTER (WHERE ${sessions.expiresAt} <= NOW())::int` })
          .from(sessions),
        db
          .select({
            cnt: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} = 'RECALLED' AND ${letters.sentAt} <= NOW() - INTERVAL '7 days')::int`,
          })
          .from(letters),
        db.execute<{
          event_id: string | number;
          aggregate_type: string;
          aggregate_id: string;
          event_type: string;
          created_at: string | Date;
          age_minutes: number;
        }>(sql`
          SELECT
            event_id,
            aggregate_type,
            aggregate_id,
            event_type,
            created_at,
            GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - created_at)) / 60))::int AS age_minutes
          FROM outbox_events
          WHERE processed_at IS NULL
          ORDER BY created_at ASC
          LIMIT 30
        `),
        db.execute<{
          letter_id: string;
          delivery_state: string;
          carrier_mode: string;
          sender_city_slug: string;
          recipient_city_slug: string;
          sent_at: string | Date;
          arrives_at: string | Date;
          overdue_minutes: number;
        }>(sql`
          SELECT
            letter_id,
            delivery_state,
            carrier_mode,
            sender_city_slug,
            recipient_city_slug,
            sent_at,
            arrives_at,
            GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - arrives_at)) / 60))::int AS overdue_minutes
          FROM letters
          WHERE delivery_state IN ('QUEUED', 'IN_TRANSIT')
            AND arrives_at <= NOW()
          ORDER BY arrives_at ASC
          LIMIT 30
        `),
      ]);

    return {
      checkedAt,
      counts: {
        unprocessedOutbox: outboxCountRes[0]?.cnt ?? 0,
        overdueLetters: overdueCountRes[0]?.cnt ?? 0,
        expiredSessions: expiredSessionRes[0]?.cnt ?? 0,
        recalledCleanupReady: recalledRes[0]?.cnt ?? 0,
      },
      outbox: (outboxRows.rows ?? []).map((row) => ({
        eventId: Number(row.event_id),
        aggregateType: row.aggregate_type,
        aggregateId: row.aggregate_id,
        eventType: row.event_type,
        createdAt:
          row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
        ageMinutes: Number(row.age_minutes) || 0,
      })),
      overdueLetters: (overdueRows.rows ?? []).map((row) => ({
        letterId: row.letter_id,
        deliveryState: row.delivery_state,
        carrierMode: row.carrier_mode,
        senderCitySlug: row.sender_city_slug,
        recipientCitySlug: row.recipient_city_slug,
        sentAt: row.sent_at instanceof Date ? row.sent_at.toISOString() : String(row.sent_at),
        arrivesAt:
          row.arrives_at instanceof Date ? row.arrives_at.toISOString() : String(row.arrives_at),
        overdueMinutes: Number(row.overdue_minutes) || 0,
      })),
    };
  });
}

export async function markOutboxEventProcessed(eventId: number): Promise<boolean> {
  return withDbSession(async () => {
    const updated = await db
      .update(outboxEvents)
      .set({ processedAt: new Date() })
      .where(and(eq(outboxEvents.eventId, eventId), isNull(outboxEvents.processedAt)))
      .returning({ eventId: outboxEvents.eventId });
    return updated.length > 0;
  });
}

export async function markAllOutboxProcessed(): Promise<{ updatedCount: number }> {
  return withDbSession(async () => {
    const updated = await db
      .update(outboxEvents)
      .set({ processedAt: new Date() })
      .where(isNull(outboxEvents.processedAt))
      .returning({ eventId: outboxEvents.eventId });
    return { updatedCount: updated.length };
  });
}

export async function pruneExpiredSessions(): Promise<{ deletedCount: number }> {
  return withDbSession(async () => {
    const deleted = await db
      .delete(sessions)
      .where(sql`${sessions.expiresAt} <= NOW()`)
      .returning({ id: sessions.id });
    return { deletedCount: deleted.length };
  });
}
