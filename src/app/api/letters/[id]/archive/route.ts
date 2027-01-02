import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { letters, userMailboxCounters } from '@/db/schema';
import { resolvePostalActor } from '@/lib/security/actor';
import { sanitizeLetterForClient } from '@/lib/postal/addressing';
import { resolveSenderContactStatusForLetter } from '@/lib/postal/mutual-contact';
import { CACHE_CONTROL, isValidUuid, readJsonBody, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { archiveLetterSchema } from '@/lib/security/validation';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const response = await withDbSession(async () => {
    const actor = await resolvePostalActor(request);
    if (actor.scope === 'UNINITIALIZED_GUEST') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const actorKey = actor.scope === 'ACCOUNT' ? `usr:${actor.userId}` : `gst:${actor.guestDeskId}`;
    const rl = await checkRateLimit(`rl:archive:${actorKey}`, 60, 1);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
    }

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: 'Invalid letter identifier.' }, { status: 400 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = archiveLetterSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid archive payload' }, { status: 400 });
    }

    const recipientMatch =
      actor.scope === 'ACCOUNT'
        ? eq(letters.recipientUserId, actor.userId)
        : eq(letters.recipientGuestDeskId, actor.guestDeskId);
    const now = new Date();
    const row = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ deliveryState: letters.deliveryState })
        .from(letters)
        .where(
          and(
            eq(letters.letterId, id),
            recipientMatch,
            inArray(letters.deliveryState, ['OPENED', 'ARCHIVED', 'COLLECTED', 'ARRIVED_AT_POSTBOX'])
          )
        )
        .limit(1);

      if (!existing) return null;

      const [updated] = await tx
        .update(letters)
        .set({
          deliveryState: parsed.data.archived ? 'ARCHIVED' : 'OPENED',
          archivedAt: parsed.data.archived ? now : null,
          collectedAt: sql`COALESCE(${letters.collectedAt}, NOW())`,
          openedAt: sql`COALESCE(${letters.openedAt}, NOW())`,
          version: sql`${letters.version} + 1`,
        })
        .where(
          and(
            eq(letters.letterId, id),
            recipientMatch,
            eq(letters.deliveryState, existing.deliveryState)
          )
        )
        .returning();

      if (updated && actor.scope === 'ACCOUNT') {
        const wasArchived = existing.deliveryState === 'ARCHIVED';
        const nowArchived = parsed.data.archived;
        const keepsakeDelta = !wasArchived && nowArchived ? 1 : wasArchived && !nowArchived ? -1 : 0;
        const uncollectedDelta = existing.deliveryState === 'ARRIVED_AT_POSTBOX' ? -1 : 0;
        const unreadDelta = existing.deliveryState === 'COLLECTED' ? -1 : 0;

        if (keepsakeDelta !== 0 || uncollectedDelta !== 0 || unreadDelta !== 0) {
          await tx
            .update(userMailboxCounters)
            .set({
              uncollectedCount:
                uncollectedDelta < 0
                  ? sql`GREATEST(0, ${userMailboxCounters.uncollectedCount} - 1)`
                  : userMailboxCounters.uncollectedCount,
              unreadInboxCount:
                unreadDelta < 0
                  ? sql`GREATEST(0, ${userMailboxCounters.unreadInboxCount} - 1)`
                  : userMailboxCounters.unreadInboxCount,
              keepsakeCount:
                keepsakeDelta > 0
                  ? sql`${userMailboxCounters.keepsakeCount} + 1`
                  : keepsakeDelta < 0
                    ? sql`GREATEST(0, ${userMailboxCounters.keepsakeCount} - 1)`
                    : userMailboxCounters.keepsakeCount,
              updatedAt: now,
            })
            .where(eq(userMailboxCounters.userId, actor.userId));
        }
      }

      return updated ?? null;
    });

    if (!row) {
      return NextResponse.json({ error: 'Letter not found.' }, { status: 404 });
    }

    const senderContactStatus =
      actor.scope === 'ACCOUNT'
        ? await resolveSenderContactStatusForLetter(actor.userId, row)
        : 'none';
    const hasReplyCoupon = Boolean(
      row.senderGuestDeskId ||
        row.anonReplyTokenHash ||
        (row.isAnonymous && row.senderUserId) ||
        (row.senderType === 'ANONYMOUS' && row.senderUserId)
    );
    const canRequestContact =
      actor.scope === 'ACCOUNT' &&
      !row.isAnonymous &&
      row.senderType === 'USER' &&
      Boolean(row.senderUserId) &&
      row.senderUserId !== actor.userId;

    return NextResponse.json({
      letter: sanitizeLetterForClient(
        {
          ...row,
          hasReplyCoupon,
          canRequestContact,
          senderContactStatus,
        },
        { viewerRole: 'recipient' }
      ),
    });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
