import { NextRequest, NextResponse } from 'next/server';
import { and, eq, ne, or, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { clientLetterColumns, letters, users } from '@/db/schema';
import { resolvePostalActor } from '@/lib/security/actor';
import { sanitizeLetterForClient } from '@/lib/postal/addressing';
import { formatPostalEmail } from '@/lib/postal/handles';
import { resolveSenderContactStatusForLetter } from '@/lib/postal/mutual-contact';
import { isValidUuid } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import type { ContactStatus } from '@/types/postal';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withDbSession(async () => {
    const actor = await resolvePostalActor(request);
    if (actor.scope === 'UNINITIALIZED_GUEST') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const actorKey =
      actor.scope === 'ACCOUNT' ? `usr:${actor.userId}` : `gst:${actor.guestDeskId}`;
    const rl = await checkRateLimit(`rl:letter:${actorKey}`, 120, 1);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
    }

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: 'Invalid letter identifier.' }, { status: 400 });
    }

    const ownershipMatch =
      actor.scope === 'ACCOUNT'
        ? or(eq(letters.recipientUserId, actor.userId), eq(letters.senderUserId, actor.userId))
        : or(
            eq(letters.recipientGuestDeskId, actor.guestDeskId),
            eq(letters.senderGuestDeskId, actor.guestDeskId)
          );

    const [row] = await db
      .select({
        ...clientLetterColumns,
        hasReplyCoupon: sql<boolean>`${letters.senderGuestDeskId} IS NOT NULL OR ${letters.anonReplyTokenHash} IS NOT NULL OR (${letters.isAnonymous} = true AND ${letters.senderUserId} IS NOT NULL)`,
        canRequestContact:
          actor.scope === 'ACCOUNT'
            ? sql<boolean>`${letters.senderType} = 'USER' AND ${letters.senderUserId} IS NOT NULL AND ${letters.senderUserId} <> ${actor.userId}`
            : sql<boolean>`false`,
      })
      .from(letters)
      .where(
        and(eq(letters.letterId, id), ownershipMatch, ne(letters.deliveryState, 'SHARED_LINK'))
      )
      .limit(1);

    if (!row) {
      return NextResponse.json({ error: 'Letter not found.' }, { status: 404 });
    }

    const isIncoming =
      actor.scope === 'ACCOUNT'
        ? row.recipientUserId === actor.userId
        : row.recipientGuestDeskId === actor.guestDeskId;
    const isSender =
      actor.scope === 'ACCOUNT'
        ? row.senderUserId === actor.userId
        : row.senderGuestDeskId === actor.guestDeskId;

    if (row.deliveryState === 'RECALLED' && !isSender) {
      return NextResponse.json({ error: 'Letter not found.' }, { status: 404 });
    }
    if (actor.scope === 'GUEST' && row.deliveryState === 'QUARANTINED' && !isSender) {
      return NextResponse.json({ error: 'Letter not found.' }, { status: 404 });
    }

    const nowMs = Date.now();
    const isIncomingInTransit =
      isIncoming &&
      !isSender &&
      row.arrivesAt.getTime() > nowMs &&
      (row.deliveryState === 'QUEUED' || row.deliveryState === 'IN_TRANSIT');

    let senderPostalAddress = row.senderPostalAddress;
    if (
      actor.scope === 'GUEST' &&
      isIncoming &&
      !row.isAnonymous &&
      row.senderType === 'USER' &&
      row.senderUserId
    ) {
      const [sender] = await db
        .select({
          poBoxCode: users.poBoxCode,
          handle: users.handle,
          hideHandle: users.hideHandle,
        })
        .from(users)
        .where(eq(users.id, row.senderUserId))
        .limit(1);
      if (sender) {
        senderPostalAddress =
          !sender.hideHandle && sender.handle
            ? formatPostalEmail(sender.handle)
            : (sender.poBoxCode ?? row.senderPostalAddress);
      }
    }

    const senderContactStatus: ContactStatus =
      actor.scope === 'ACCOUNT' && isIncoming && !isSender
        ? await resolveSenderContactStatusForLetter(actor.userId, row)
        : 'none';

    const payloadRow = isIncomingInTransit
      ? {
          ...row,
          senderPostalAddress,
          salutation: null,
          bodyText: null,
          closing: null,
          encryptedPayload: null,
          payloadIv: null,
          recipientWrappedKey: null,
          senderWrappedKey: null,
        }
      : {
          ...row,
          senderPostalAddress,
        };

    return NextResponse.json(
      {
        letter: sanitizeLetterForClient(
          {
            ...payloadRow,
            senderContactStatus,
          },
          { viewerRole: isIncoming && !isSender ? 'recipient' : 'sender' }
        ),
      },
      {
        headers: {
          'Cache-Control': 'private, no-store',
        },
      }
    );
  });
}
