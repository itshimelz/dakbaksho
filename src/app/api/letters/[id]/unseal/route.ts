import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, lte, or, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { letters, userMailboxCounters, userPhilatelistLedger } from '@/db/schema';
import { resolvePostalActor } from '@/lib/security/actor';
import { sanitizeLetterForClient } from '@/lib/postal/addressing';
import { resolveSenderContactStatusForLetter } from '@/lib/postal/mutual-contact';
import { CACHE_CONTROL, isValidUuid, readJsonBody, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { versionedMutationSchema } from '@/lib/security/validation';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const response = await withDbSession(async () => {
    const actor = await resolvePostalActor(request);
    if (actor.scope === 'UNINITIALIZED_GUEST') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const actorKey = actor.scope === 'ACCOUNT' ? `usr:${actor.userId}` : `gst:${actor.guestDeskId}`;
    const rl = await checkRateLimit(`rl:unseal:${actorKey}`, 60, 1);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
    }

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: 'Invalid letter identifier.' }, { status: 400 });
    }

    const rawBody = await readJsonBody(request);
    if (rawBody.ok) {
      const parsed = versionedMutationSchema.safeParse(rawBody.data);
      if (!parsed.success) {
        return NextResponse.json({ error: 'Invalid unseal payload' }, { status: 400 });
      }
    }

    const recipientMatch =
      actor.scope === 'ACCOUNT'
        ? eq(letters.recipientUserId, actor.userId)
        : eq(letters.recipientGuestDeskId, actor.guestDeskId);
    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(letters)
        .set({
          deliveryState: 'OPENED',
          collectedAt: sql`COALESCE(${letters.collectedAt}, NOW())`,
          openedAt: sql`COALESCE(${letters.openedAt}, NOW())`,
          version: sql`${letters.version} + 1`,
        })
        .where(
          and(
            eq(letters.letterId, id),
            recipientMatch,
            or(
              inArray(letters.deliveryState, ['COLLECTED', 'ARRIVED_AT_POSTBOX']),
              and(
                inArray(letters.deliveryState, ['QUEUED', 'IN_TRANSIT']),
                lte(letters.arrivesAt, sql`NOW()`)
              )
            )
          )
        )
        .returning();

      if (row) {
        if (actor.scope === 'ACCOUNT') {
          await tx
            .update(userMailboxCounters)
            .set({
              unreadInboxCount: sql`GREATEST(0, ${userMailboxCounters.unreadInboxCount} - 1)`,
              updatedAt: now,
            })
            .where(eq(userMailboxCounters.userId, actor.userId));

          await tx
            .insert(userPhilatelistLedger)
            .values({
              userId: actor.userId,
              itemType: 'STAMP',
              itemCode: row.stationerySpec.stamp,
            })
            .onConflictDoUpdate({
              target: [
                userPhilatelistLedger.userId,
                userPhilatelistLedger.itemType,
                userPhilatelistLedger.itemCode,
              ],
              set: { collectCount: sql`${userPhilatelistLedger.collectCount} + 1` },
            });
        }
        return row;
      }

      const [existing] = await tx
        .select()
        .from(letters)
        .where(
          and(
            eq(letters.letterId, id),
            recipientMatch,
            inArray(letters.deliveryState, ['OPENED', 'ARCHIVED'])
          )
        )
        .limit(1);
      return existing ?? null;
    });

    if (!updated) {
      return NextResponse.json({ error: 'Letter is not ready to unseal yet.' }, { status: 409 });
    }

    const senderContactStatus =
      actor.scope === 'ACCOUNT'
        ? await resolveSenderContactStatusForLetter(actor.userId, updated)
        : 'none';
    const hasReplyCoupon = Boolean(
      updated.senderGuestDeskId ||
        updated.anonReplyTokenHash ||
        (updated.isAnonymous && updated.senderUserId) ||
        (updated.senderType === 'ANONYMOUS' && updated.senderUserId)
    );
    const canRequestContact =
      actor.scope === 'ACCOUNT' &&
      !updated.isAnonymous &&
      updated.senderType === 'USER' &&
      Boolean(updated.senderUserId) &&
      updated.senderUserId !== actor.userId;

    return NextResponse.json({
      letter: sanitizeLetterForClient(
        {
          ...updated,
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
