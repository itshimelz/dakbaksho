import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, lte, or, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { letters, userMailboxCounters } from '@/db/schema';
import { auth } from '@/lib/auth';
import { checkRateLimit } from '@/lib/security/rate-limit';

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit(`rl:collect_all:${session.user.id}`, 20, 20 / 300);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
    }

    const now = new Date();
    const collectedIds = await db.transaction(async (tx) => {
      const rows = await tx
        .update(letters)
        .set({
          deliveryState: 'COLLECTED',
          collectedAt: sql`COALESCE(${letters.collectedAt}, NOW())`,
          version: sql`${letters.version} + 1`,
        })
        .where(
          and(
            eq(letters.recipientUserId, session.user.id),
            or(
              eq(letters.deliveryState, 'ARRIVED_AT_POSTBOX'),
              and(
                inArray(letters.deliveryState, ['QUEUED', 'IN_TRANSIT']),
                lte(letters.arrivesAt, sql`NOW()`)
              )
            )
          )
        )
        .returning({ id: letters.letterId });

      if (rows.length > 0) {
        await tx
          .update(userMailboxCounters)
          .set({
            uncollectedCount: sql`GREATEST(0, ${userMailboxCounters.uncollectedCount} - ${rows.length})`,
            unreadInboxCount: sql`${userMailboxCounters.unreadInboxCount} + ${rows.length}`,
            updatedAt: now,
          })
          .where(eq(userMailboxCounters.userId, session.user.id));
      }
      return rows.map((r) => r.id);
    });

    return NextResponse.json({ ok: true, collectedCount: collectedIds.length, collectedIds });
  });
}
