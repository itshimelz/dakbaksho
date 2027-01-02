import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, lte, or, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { letters, userMailboxCounters } from '@/db/schema';
import { auth } from '@/lib/auth';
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
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit(`rl:collect:${session.user.id}`, 60, 1);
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
        return NextResponse.json({ error: 'Invalid collect payload' }, { status: 400 });
      }
    }

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(letters)
        .set({
          deliveryState: 'COLLECTED',
          collectedAt: sql`COALESCE(${letters.collectedAt}, NOW())`,
          version: sql`${letters.version} + 1`,
        })
        .where(
          and(
            eq(letters.letterId, id),
            eq(letters.recipientUserId, session.user.id),
            or(
              eq(letters.deliveryState, 'ARRIVED_AT_POSTBOX'),
              and(
                inArray(letters.deliveryState, ['QUEUED', 'IN_TRANSIT']),
                lte(letters.arrivesAt, sql`NOW() + INTERVAL '5 seconds'`)
              )
            )
          )
        )
        .returning();

      if (row) {
        await tx
          .update(userMailboxCounters)
          .set({
            uncollectedCount: sql`GREATEST(0, ${userMailboxCounters.uncollectedCount} - 1)`,
            unreadInboxCount: sql`${userMailboxCounters.unreadInboxCount} + 1`,
            updatedAt: now,
          })
          .where(eq(userMailboxCounters.userId, session.user.id));
        return row;
      }

      const [existing] = await tx
        .select()
        .from(letters)
        .where(
          and(
            eq(letters.letterId, id),
            eq(letters.recipientUserId, session.user.id),
            inArray(letters.deliveryState, ['COLLECTED', 'OPENED', 'ARCHIVED'])
          )
        )
        .limit(1);
      return existing ?? null;
    });

    if (!updated) {
      return NextResponse.json({ error: 'Letter not ready to collect yet.' }, { status: 409 });
    }

    const senderContactStatus = await resolveSenderContactStatusForLetter(
      session.user.id,
      updated
    );
    const hasReplyCoupon = Boolean(
      updated.senderGuestDeskId ||
        updated.anonReplyTokenHash ||
        (updated.isAnonymous && updated.senderUserId) ||
        (updated.senderType === 'ANONYMOUS' && updated.senderUserId)
    );
    const canRequestContact =
      updated.senderType === 'USER' &&
      Boolean(updated.senderUserId) &&
      updated.senderUserId !== session.user.id;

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
