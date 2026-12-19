import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import {
  contactRequests,
  contacts,
  letters,
  notifications,
  pushSubscriptions,
  users,
} from '@/db/schema';
import { auth } from '@/lib/auth';
import { formatPostalEmail } from '@/lib/postal/handles';
import { readJsonBody } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { isWebPushConfigured, sendWebPushNotification, type WebPushPayload } from '@/lib/security/web-push';

const createRequestSchema = z.object({
  letterId: z.string().uuid(),
});

const respondRequestSchema = z.object({
  requestId: z.string().uuid(),
  action: z.enum(['accept', 'decline']),
});

type ContactPeerRow = {
  id: string;
  name: string;
  homeCitySlug: string;
  poBoxCode: string;
  handle: string | null;
  hideHandle: boolean;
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
    const cond = peerPostal
      ? or(eq(contacts.poBoxCode, peer.poBoxCode), eq(contacts.postalAddress, peerPostal))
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
          name: peer.name,
          citySlug: peer.homeCitySlug,
          poBoxCode: peer.poBoxCode,
          postalAddress: peerPostal,
        })
        .where(eq(contacts.contactId, exists.contactId));
    } else {
      await tx.insert(contacts).values({
        userId: ownerId,
        name: peer.name,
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
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Sign in to send contact requests.' }, { status: 401 });
    }

    const rl = await checkRateLimit(`rl:contact_req:${session.user.id}`, 20, 20 / 300);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many contact requests. Please wait.' }, { status: 429 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = createRequestSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Valid letterId is required.' }, { status: 400 });
    }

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

    const [targetUser] = await db
      .select({
        id: users.id,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
      })
      .from(users)
      .where(eq(users.id, letter.senderUserId))
      .limit(1);

    if (!targetUser) {
      return NextResponse.json({ error: 'Sender account no longer exists.' }, { status: 404 });
    }

    const targetPostal = targetUser.handle ? formatPostalEmail(targetUser.handle) : null;
    const matchCond = targetPostal
      ? or(eq(contacts.poBoxCode, targetUser.poBoxCode), eq(contacts.postalAddress, targetPostal))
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
        })
        .from(users)
        .where(inArray(users.id, [session.user.id, targetUser.id]));

      const requester = pairUsers.find((u) => u.id === session.user.id);
      const target = pairUsers.find((u) => u.id === targetUser.id);
      if (requester && target) {
        const now = new Date();
        await db.transaction(async (tx) => {
          await tx
            .update(contactRequests)
            .set({ status: 'ACCEPTED', respondedAt: now })
            .where(eq(contactRequests.requestId, reversePending.requestId));

          await upsertMutualContacts(tx, requester, target);

          await tx.insert(notifications).values({
            userId: target.id,
            letterId: reversePending.letterId ?? letter.letterId,
            title: 'Contact Connected',
            message: `${requester.name} accepted your contact request and is now in your Address Book.`,
          });
        });

        await sendPushToUser(target.id, {
          title: 'Contact Connected',
          body: `${requester.name} accepted your contact request.`,
          url: '/?tab=profile',
          tag: 'postal-desk-contact',
          kind: 'contact',
          timestamp: Date.now(),
        });

        return NextResponse.json({ status: 'accepted' });
      }
    }

    const requesterName = session.user.name || 'A Correspondent';
    const [created] = await db.transaction(async (tx) => {
      const [reqRow] = await tx
        .insert(contactRequests)
        .values({
          requesterUserId: session.user.id,
          targetUserId: targetUser.id,
          letterId: letter.letterId,
          status: 'PENDING',
        })
        .returning({ requestId: contactRequests.requestId });

      await tx.insert(notifications).values({
        userId: targetUser.id,
        letterId: letter.letterId,
        title: 'Contact Request',
        message: `${requesterName} would like to connect and exchange postal addresses with you.`,
      });

      return [reqRow];
    });

    if (created) {
      await sendPushToUser(targetUser.id, {
        title: 'Contact Request',
        body: `${requesterName} wants to exchange postal addresses.`,
        url: '/?tab=profile',
        tag: 'postal-desk-contact',
        kind: 'contact',
        timestamp: Date.now(),
      });
    }

    return NextResponse.json({ status: 'pending', requestId: created.requestId }, { status: 201 });
  });
}

export async function PATCH(request: NextRequest) {
  return withDbSession(async () => {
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

      await tx.insert(notifications).values({
        userId: requester.id,
        letterId: reqRow.letterId,
        title: 'Contact Connected',
        message: `${target.name} accepted your contact request and is now in your Address Book.`,
      });
    });

    await sendPushToUser(requester.id, {
      title: 'Contact Connected',
      body: `${target.name} accepted your contact request.`,
      url: '/?tab=profile',
      tag: 'postal-desk-contact',
      kind: 'contact',
      timestamp: Date.now(),
    });

    return NextResponse.json({
      status: 'accepted',
      contact: {
        name: requester.name,
        city: requester.homeCitySlug,
        poBox: requesterPostal || requester.poBoxCode,
      },
    });
  });
}
