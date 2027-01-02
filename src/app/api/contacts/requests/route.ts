import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import {
  contactRequests,
  contacts,
  letters,
  notifications,
  pushSubscriptions,
  userBlockedSenders,
  users,
} from '@/db/schema';
import { auth } from '@/lib/auth';
import {
  CONTACT_DECLINED_COOLDOWN_MS,
  formatCooldownRemaining,
  resolveVisibleCorrespondentName,
} from '@/lib/postal/addressing';
import { constantTimePadding } from '@/lib/security/crypto';
import { resolveRecipientByAddress } from '@/lib/postal/handle-registry';
import { buildContactAcceptedNotificationCopy } from '@/lib/postal/notifications';
import {
  formatPostalEmail,
  getPostalEmailCandidates,
  parsePostalAddress,
} from '@/lib/postal/handles';
import { CACHE_CONTROL, readJsonBody, withCacheControl } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';
import { isWebPushConfigured, sendWebPushNotification, type WebPushPayload } from '@/lib/security/web-push';
import type { NameVisibility } from '@/types/postal';

const createRequestSchema = z.union([
  z.object({ letterId: z.string().uuid() }),
  z.object({ address: z.string().trim().min(2).max(160) }),
]);

const respondRequestSchema = z.object({
  requestId: z.string().uuid(),
  action: z.enum(['accept', 'decline']),
});

const cancelRequestSchema = z.object({
  requestId: z.string().uuid(),
});

type ContactPeerRow = {
  id: string;
  name: string;
  homeCitySlug: string;
  poBoxCode: string;
  handle: string | null;
  hideHandle: boolean;
  nameVisibility: NameVisibility;
};

async function sendPushToUser(userId: string, payload: WebPushPayload) {
  if (!isWebPushConfigured()) return;
  try {
    const subs = await db
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
      })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, userId));

    const expiredIds: string[] = [];
    await Promise.all(
      subs.map(async (sub) => {
        try {
          const result = await sendWebPushNotification(sub, payload);
          if (result.expired) expiredIds.push(sub.id);
        } catch {}
      })
    );
    if (expiredIds.length > 0) {
      await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, expiredIds));
    }
  } catch {}
}

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function upsertMutualContacts(
  tx: DbTransaction,
  userA: ContactPeerRow,
  userB: ContactPeerRow
) {
  const upsertOne = async (ownerId: string, peer: ContactPeerRow) => {
    const peerPostal = peer.handle && !peer.hideHandle ? formatPostalEmail(peer.handle) : null;
    const peerLabel = resolveVisibleCorrespondentName({
      name: peer.name,
      nameVisibility: peer.nameVisibility,
      poBoxCode: peer.poBoxCode,
      handle: peer.handle,
      hideHandle: peer.hideHandle,
      isMutualContact: true,
    });
    const peerCandidates = peer.handle && !peer.hideHandle ? getPostalEmailCandidates(peer.handle) : [];
    const cond = peerCandidates.length > 0
      ? or(eq(contacts.poBoxCode, peer.poBoxCode), inArray(contacts.postalAddress, peerCandidates))
      : eq(contacts.poBoxCode, peer.poBoxCode);
    const [exists] = await tx
      .select({ contactId: contacts.contactId })
      .from(contacts)
      .where(and(eq(contacts.userId, ownerId), cond))
      .limit(1);
    if (exists) {
      await tx
        .update(contacts)
        .set({
          name: peerLabel,
          citySlug: peer.homeCitySlug,
          poBoxCode: peer.poBoxCode,
          postalAddress: peerPostal,
        })
        .where(eq(contacts.contactId, exists.contactId));
    } else {
      await tx.insert(contacts).values({
        userId: ownerId,
        name: peerLabel,
        citySlug: peer.homeCitySlug,
        poBoxCode: peer.poBoxCode,
        postalAddress: peerPostal,
      });
    }
  };

  await upsertOne(userA.id, userB);
  await upsertOne(userB.id, userA);
}

export async function POST(request: NextRequest) {
  const response = await withDbSession(async () => {
    const startedAt = Date.now();
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Sign in to send contact requests.' }, { status: 401 });
    }

    const rl = await checkPersistentRateLimit(`rl:contact_req:${session.user.id}`, 20, 300);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many contact requests. Please wait.' }, { status: 429 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = createRequestSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Provide a valid letterId or postal address.' },
        { status: 400 }
      );
    }

    let targetUserId: string;
    let sourceLetterId: string | null = null;

    if ('letterId' in parsed.data) {
      const [letter] = await db
        .select({
          letterId: letters.letterId,
          senderType: letters.senderType,
          senderUserId: letters.senderUserId,
          recipientUserId: letters.recipientUserId,
        })
        .from(letters)
        .where(
          and(
            eq(letters.letterId, parsed.data.letterId),
            eq(letters.recipientUserId, session.user.id)
          )
        )
        .limit(1);

      if (!letter) {
        return NextResponse.json({ error: 'Letter not found.' }, { status: 404 });
      }

      if (letter.senderType !== 'USER' || !letter.senderUserId) {
        return NextResponse.json(
          { error: 'Anonymous senders cannot receive contact requests.' },
          { status: 400 }
        );
      }

      if (letter.senderUserId === session.user.id) {
        return NextResponse.json({ error: 'Cannot send a contact request to yourself.' }, { status: 400 });
      }

      targetUserId = letter.senderUserId;
      sourceLetterId = letter.letterId;
    } else {
      const parsedAddr = parsePostalAddress(parsed.data.address);
      if (parsedAddr.kind !== 'po_box' && parsedAddr.kind !== 'postal_email') {
        return NextResponse.json(
          { error: 'Enter a valid PO Box code or @dakbaksho.org address.' },
          { status: 400 }
        );
      }
      const resolved = await resolveRecipientByAddress(parsed.data.address);
      if (
        !resolved?.user ||
        resolved.user.status !== 'ACTIVE' ||
        (parsedAddr.kind === 'postal_email' && resolved.user.hideHandle)
      ) {
        return NextResponse.json({ error: 'Correspondent address not found.' }, { status: 404 });
      }
      if (resolved.user.id === session.user.id) {
        return NextResponse.json(
          { error: 'You cannot send a contact request to yourself.' },
          { status: 400 }
        );
      }
      targetUserId = resolved.user.id;
    }

    const blockRows = await db
      .select({
        userId: userBlockedSenders.userId,
        blockedUserId: userBlockedSenders.blockedUserId,
        blockedAnonFpHash: userBlockedSenders.blockedAnonFpHash,
      })
      .from(userBlockedSenders)
      .where(
        or(
          and(
            eq(userBlockedSenders.userId, targetUserId),
            eq(userBlockedSenders.blockedUserId, session.user.id)
          ),
          and(
            eq(userBlockedSenders.userId, session.user.id),
            eq(userBlockedSenders.blockedUserId, targetUserId)
          )
        )
      )
      .limit(2);

    const directBlockByRequester = blockRows.some(
      (r) => r.userId === session.user.id && !r.blockedAnonFpHash
    );
    if (directBlockByRequester) {
      return NextResponse.json(
        {
          error:
            'You have blocked this correspondent. Unblock them in Settings before sending a contact request.',
        },
        { status: 400 }
      );
    }

    const blockedByTarget = blockRows.some((r) => r.userId === targetUserId);
    if (blockedByTarget) {
      await constantTimePadding(startedAt, 120);
      return NextResponse.json({ error: 'Correspondent address not found.' }, { status: 404 });
    }

    const [targetUser] = await db
      .select({
        id: users.id,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
      })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (!targetUser) {
      return NextResponse.json({ error: 'Sender account no longer exists.' }, { status: 404 });
    }

    const targetCandidates = targetUser.handle ? getPostalEmailCandidates(targetUser.handle) : [];
    const matchCond = targetCandidates.length > 0
      ? or(eq(contacts.poBoxCode, targetUser.poBoxCode), inArray(contacts.postalAddress, targetCandidates))
      : eq(contacts.poBoxCode, targetUser.poBoxCode);

    const [alreadyConnected] = await db
      .select({ contactId: contacts.contactId })
      .from(contacts)
      .where(and(eq(contacts.userId, session.user.id), matchCond))
      .limit(1);

    if (alreadyConnected) {
      return NextResponse.json({ status: 'already_connected' });
    }

    const [existingPending] = await db
      .select({ requestId: contactRequests.requestId })
      .from(contactRequests)
      .where(
        and(
          eq(contactRequests.requesterUserId, session.user.id),
          eq(contactRequests.targetUserId, targetUser.id),
          eq(contactRequests.status, 'PENDING')
        )
      )
      .limit(1);

    if (existingPending) {
      return NextResponse.json({ status: 'pending', requestId: existingPending.requestId });
    }

    const [reversePending] = await db
      .select({ requestId: contactRequests.requestId, letterId: contactRequests.letterId })
      .from(contactRequests)
      .where(
        and(
          eq(contactRequests.requesterUserId, targetUser.id),
          eq(contactRequests.targetUserId, session.user.id),
          eq(contactRequests.status, 'PENDING')
        )
      )
      .limit(1);

    if (reversePending) {
      const pairUsers = await db
        .select({
          id: users.id,
          name: users.name,
          homeCitySlug: users.homeCitySlug,
          poBoxCode: users.poBoxCode,
          handle: users.handle,
          hideHandle: users.hideHandle,
          nameVisibility: users.nameVisibility,
        })
        .from(users)
        .where(inArray(users.id, [session.user.id, targetUser.id]));

      const requester = pairUsers.find((u) => u.id === session.user.id);
      const target = pairUsers.find((u) => u.id === targetUser.id);
      if (requester && target) {
        const requesterMutualLabel = resolveVisibleCorrespondentName({
          name: requester.name,
          nameVisibility: requester.nameVisibility,
          poBoxCode: requester.poBoxCode,
          handle: requester.handle,
          hideHandle: requester.hideHandle,
          isMutualContact: true,
        });
        const now = new Date();
        await db.transaction(async (tx) => {
          await tx
            .update(contactRequests)
            .set({ status: 'ACCEPTED', respondedAt: now })
            .where(eq(contactRequests.requestId, reversePending.requestId));

          await upsertMutualContacts(tx, requester, target);

          const acceptedCopy = buildContactAcceptedNotificationCopy(requesterMutualLabel);
          await tx.insert(notifications).values({
            userId: target.id,
            letterId: reversePending.letterId ?? sourceLetterId,
            title: acceptedCopy.title,
            message: acceptedCopy.message,
          });
        });

        const acceptedPushCopy = buildContactAcceptedNotificationCopy(requesterMutualLabel);
        await sendPushToUser(target.id, {
          title: acceptedPushCopy.pushTitle,
          body: acceptedPushCopy.pushBody,
          url: '/profile',
          tag: 'dakbaksho-contact',
          kind: 'contact',
          timestamp: Date.now(),
        });

        return NextResponse.json({ status: 'accepted' });
      }
    }

    const [recentDeclined] = await db
      .select({
        respondedAt: contactRequests.respondedAt,
        createdAt: contactRequests.createdAt,
      })
      .from(contactRequests)
      .where(
        and(
          eq(contactRequests.requesterUserId, session.user.id),
          eq(contactRequests.targetUserId, targetUser.id),
          eq(contactRequests.status, 'DECLINED')
        )
      )
      .orderBy(desc(contactRequests.respondedAt), desc(contactRequests.createdAt))
      .limit(1);

    if (recentDeclined) {
      const declinedAtMs = (recentDeclined.respondedAt ?? recentDeclined.createdAt).getTime();
      const remainingMs = declinedAtMs + CONTACT_DECLINED_COOLDOWN_MS - Date.now();
      if (remainingMs > 0) {
        const retryAfterSec = Math.max(1, Math.ceil(remainingMs / 1000));
        const waitLabel = formatCooldownRemaining(remainingMs);
        return NextResponse.json(
          {
            error: `Your previous contact request was declined. You can send another request in ${waitLabel}.`,
            code: 'CONTACT_REQUEST_COOLDOWN',
            retryAfterSec,
          },
          {
            status: 429,
            headers: { 'Retry-After': String(retryAfterSec) },
          }
        );
      }
    }

    const [requesterRow] = await db
      .select({
        name: users.name,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
        hideHandle: users.hideHandle,
        nameVisibility: users.nameVisibility,
      })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);

    const requesterPublicLabel = requesterRow
      ? resolveVisibleCorrespondentName({
          name: requesterRow.name,
          nameVisibility: requesterRow.nameVisibility,
          poBoxCode: requesterRow.poBoxCode,
          handle: requesterRow.handle,
          hideHandle: requesterRow.hideHandle,
          isMutualContact: false,
        })
      : 'A Correspondent';

    const [created] = await db.transaction(async (tx) => {
      const [reqRow] = await tx
        .insert(contactRequests)
        .values({
          requesterUserId: session.user.id,
          targetUserId: targetUser.id,
          letterId: sourceLetterId,
          status: 'PENDING',
        })
        .returning({ requestId: contactRequests.requestId });

      return [reqRow];
    });

    if (created) {
      await sendPushToUser(targetUser.id, {
        title: 'Contact request',
        body: `${requesterPublicLabel} wants to connect.`,
        url: '/profile',
        tag: 'dakbaksho-contact',
        kind: 'contact',
        timestamp: Date.now(),
      });
    }

    return NextResponse.json({ status: 'pending', requestId: created.requestId }, { status: 201 });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}

export async function PATCH(request: NextRequest) {
  const response = await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = respondRequestSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid contact response.' }, { status: 400 });
    }

    const { requestId, action } = parsed.data;
    const now = new Date();

    const [reqRow] = await db
      .select()
      .from(contactRequests)
      .where(
        and(
          eq(contactRequests.requestId, requestId),
          eq(contactRequests.targetUserId, session.user.id),
          eq(contactRequests.status, 'PENDING')
        )
      )
      .limit(1);

    if (!reqRow) {
      return NextResponse.json({ error: 'Contact request not found or already handled.' }, { status: 404 });
    }

    if (action === 'decline') {
      await db
        .update(contactRequests)
        .set({ status: 'DECLINED', respondedAt: now })
        .where(eq(contactRequests.requestId, requestId));
      return NextResponse.json({ status: 'declined' });
    }

    const pairUsers = await db
      .select({
        id: users.id,
        name: users.name,
        homeCitySlug: users.homeCitySlug,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
        hideHandle: users.hideHandle,
        nameVisibility: users.nameVisibility,
      })
      .from(users)
      .where(inArray(users.id, [reqRow.requesterUserId, reqRow.targetUserId]));

    const requester = pairUsers.find((u) => u.id === reqRow.requesterUserId);
    const target = pairUsers.find((u) => u.id === reqRow.targetUserId);

    if (!requester || !target) {
      return NextResponse.json({ error: 'Correspondent account not found.' }, { status: 404 });
    }

    const requesterPostal =
      requester.handle && !requester.hideHandle ? formatPostalEmail(requester.handle) : null;
    const requesterMutualLabel = resolveVisibleCorrespondentName({
      name: requester.name,
      nameVisibility: requester.nameVisibility,
      poBoxCode: requester.poBoxCode,
      handle: requester.handle,
      hideHandle: requester.hideHandle,
      isMutualContact: true,
    });
    const targetMutualLabel = resolveVisibleCorrespondentName({
      name: target.name,
      nameVisibility: target.nameVisibility,
      poBoxCode: target.poBoxCode,
      handle: target.handle,
      hideHandle: target.hideHandle,
      isMutualContact: true,
    });

    await db.transaction(async (tx) => {
      await tx
        .update(contactRequests)
        .set({ status: 'ACCEPTED', respondedAt: now })
        .where(
          or(
            eq(contactRequests.requestId, requestId),
            and(
              eq(contactRequests.requesterUserId, target.id),
              eq(contactRequests.targetUserId, requester.id),
              eq(contactRequests.status, 'PENDING')
            )
          )
        );

      await upsertMutualContacts(tx, requester, target);

      const acceptedCopy = buildContactAcceptedNotificationCopy(targetMutualLabel);
      await tx.insert(notifications).values({
        userId: requester.id,
        letterId: reqRow.letterId,
        title: acceptedCopy.title,
        message: acceptedCopy.message,
      });
    });

    const acceptedPushCopy = buildContactAcceptedNotificationCopy(targetMutualLabel);
    await sendPushToUser(requester.id, {
      title: acceptedPushCopy.pushTitle,
      body: acceptedPushCopy.pushBody,
      url: '/profile',
      tag: 'dakbaksho-contact',
      kind: 'contact',
      timestamp: Date.now(),
    });

    return NextResponse.json({
      status: 'accepted',
      contact: {
        name: requesterMutualLabel,
        city: requester.homeCitySlug,
        poBox: requesterPostal || requester.poBoxCode,
        poBoxCode: requester.poBoxCode,
        postalAddress: requesterPostal,
      },
    });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}

export async function DELETE(request: NextRequest) {
  const response = await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = cancelRequestSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request ID.' }, { status: 400 });
    }

    const deleted = await db
      .delete(contactRequests)
      .where(
        and(
          eq(contactRequests.requestId, parsed.data.requestId),
          eq(contactRequests.requesterUserId, session.user.id),
          eq(contactRequests.status, 'PENDING')
        )
      )
      .returning({ requestId: contactRequests.requestId });

    if (!deleted[0]) {
      return NextResponse.json(
        { error: 'Pending contact request not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ status: 'cancelled' });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
