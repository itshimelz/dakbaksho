import { NextRequest, NextResponse } from 'next/server';
import { and, eq, gt, gte, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { letters, userMailboxCounters } from '@/db/schema';
import { resolvePostalActor } from '@/lib/security/actor';
import { RECALL_WINDOW_MS, sanitizeLetterForClient } from '@/lib/postal/addressing';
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
  const rl = await checkRateLimit(`rl:recall:${actorKey}`, 10, 10 / 300);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many recall requests.' }, { status: 429 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid letter identifier.' }, { status: 400 });
  }

  const rawBody = await readJsonBody(request);
  if (!rawBody.ok) {
    return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
  }

  const parsed = versionedMutationSchema.safeParse(rawBody.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid version required' }, { status: 400 });
  }

  const recallCutoff = new Date(Date.now() - RECALL_WINDOW_MS);
  const senderMatch =
    actor.scope === 'ACCOUNT'
      ? eq(letters.senderUserId, actor.userId)
      : eq(letters.senderGuestDeskId, actor.guestDeskId);

  const recalled = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(letters)
      .set({
        deliveryState: 'RECALLED',
        version: sql`${letters.version} + 1`,
      })
      .where(
        and(
          eq(letters.letterId, id),
          senderMatch,
          eq(letters.deliveryState, 'QUEUED'),
          gte(letters.sentAt, recallCutoff),
          gt(letters.arrivesAt, sql`NOW()`),
          ...(parsed.data.version !== undefined ? [eq(letters.version, parsed.data.version)] : [])
        )
      )
      .returning();

    if (row) {
      if (actor.scope === 'ACCOUNT') {
        const recalledKm = row.distanceKm ?? 0;
        await tx
          .update(userMailboxCounters)
          .set({
            sentCount: sql`GREATEST(0, ${userMailboxCounters.sentCount} - 1)`,
            totalDistanceKm: sql`GREATEST(0, ${userMailboxCounters.totalDistanceKm} - ${recalledKm})`,
            updatedAt: new Date(),
          })
          .where(eq(userMailboxCounters.userId, actor.userId));
      }

      if (row.recipientUserId) {
        await tx
          .update(userMailboxCounters)
          .set({
            inTransitCount: sql`GREATEST(0, ${userMailboxCounters.inTransitCount} - 1)`,
            updatedAt: new Date(),
          })
          .where(eq(userMailboxCounters.userId, row.recipientUserId));
      }
    }

    return row;
  });

  if (!recalled) {
    return NextResponse.json(
      { error: 'Recall window expired or letter has already entered postal transit.' },
      { status: 409 }
    );
  }

    return NextResponse.json({ letter: sanitizeLetterForClient(recalled) });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
