import { NextRequest, NextResponse } from 'next/server';
import { desc, eq, or, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import {
  clientLetterColumns,
  contacts,
  letters,
  notifications,
  userBlockedSenders,
  users,
} from '@/db/schema';
import { auth } from '@/lib/auth';
import { sanitizeLetterForClient } from '@/lib/postal/addressing';
import { formatPostalEmail } from '@/lib/postal/handles';
import { checkRateLimit } from '@/lib/security/rate-limit';

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;
    const rl = await checkRateLimit(`rl:sync:${userId}`, 60, 1);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many sync requests.' }, { status: 429 });
    }

    const [userRow] = await db
      .select({
        name: users.name,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
        homeCitySlug: users.homeCitySlug,
        receivingPolicy: users.receivingPolicy,
        allowAnonymousMail: users.allowAnonymousMail,
        hideHandle: users.hideHandle,
        anonDailyCap: users.anonDailyCap,
        defaultPaper: users.defaultPaper,
        defaultFrame: users.defaultFrame,
        defaultInk: users.defaultInk,
        defaultFont: users.defaultFont,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const letterRows = await db
      .select({
        ...clientLetterColumns,
        hasReplyCoupon: sql<boolean>`${letters.anonReplyTokenHash} IS NOT NULL`,
      })
      .from(letters)
      .where(or(eq(letters.recipientUserId, userId), eq(letters.senderUserId, userId)))
      .orderBy(desc(letters.sentAt))
      .limit(120);

    const notifRows = await db
      .select({
        id: notifications.notificationId,
        letterId: notifications.letterId,
        title: notifications.title,
        message: notifications.message,
        isRead: notifications.isRead,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(50);

    const contactRows = await db
      .select({
        name: contacts.name,
        citySlug: contacts.citySlug,
        poBoxCode: contacts.poBoxCode,
        postalAddress: contacts.postalAddress,
      })
      .from(contacts)
      .where(eq(contacts.userId, userId))
      .orderBy(desc(contacts.createdAt))
      .limit(200);

    const blockedRows = await db
      .select({
        id: userBlockedSenders.id,
        blockedUserId: userBlockedSenders.blockedUserId,
        hasAnonHash: userBlockedSenders.blockedAnonFpHash,
        reason: userBlockedSenders.reason,
        createdAt: userBlockedSenders.createdAt,
        blockedName: users.name,
        blockedPoBox: users.poBoxCode,
      })
      .from(userBlockedSenders)
      .leftJoin(users, eq(userBlockedSenders.blockedUserId, users.id))
      .where(eq(userBlockedSenders.userId, userId))
      .orderBy(desc(userBlockedSenders.createdAt))
      .limit(100);

    return NextResponse.json(
      {
        serverNowMs: Date.now(),
        preferences: userRow
          ? {
              ...userRow,
              postalEmail: userRow.handle ? formatPostalEmail(userRow.handle) : null,
            }
          : null,
        letters: letterRows.map((row) => sanitizeLetterForClient(row)),
        notifications: notifRows.map((r) => ({
          id: r.id,
          letterId: r.letterId ?? '',
          title: r.title,
          message: r.message,
          createdAtMs: r.createdAt.getTime(),
          read: r.isRead,
        })),
        contacts: contactRows.map((r) => ({
          name: r.name,
          city: r.citySlug,
          poBox: r.postalAddress || r.poBoxCode || '',
        })),
        blockedSenders: blockedRows.map((r) => ({
          id: r.id,
          label: r.blockedName || 'Anonymous Correspondent',
          poBoxCode: r.blockedPoBox ?? null,
          isAnonymous: Boolean(r.hasAnonHash && !r.blockedUserId),
          reason: r.reason ?? null,
          createdAtMs: r.createdAt.getTime(),
        })),
      },
      {
        headers: {
          'Cache-Control': 'private, no-store',
        },
      }
    );
  });
}
