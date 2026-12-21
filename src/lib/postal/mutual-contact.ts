import { and, eq, inArray, or } from 'drizzle-orm';
import { db } from '@/db';
import { contactRequests, contacts, users } from '@/db/schema';
import { formatPostalEmail } from '@/lib/postal/handles';
import type { ContactStatus } from '@/types/postal';

export async function areMutualContacts(
  userAId: string,
  userBId: string,
  preloadedPeer?: { id: string; poBoxCode: string; handle: string | null }
): Promise<boolean> {
  if (!userAId || !userBId || userAId === userBId) return false;

  let userA: { id: string; poBoxCode: string; handle: string | null } | undefined;
  let userB: { id: string; poBoxCode: string; handle: string | null } | undefined;

  if (preloadedPeer && preloadedPeer.id === userBId) {
    userB = preloadedPeer;
    const [row] = await db
      .select({
        id: users.id,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
      })
      .from(users)
      .where(eq(users.id, userAId))
      .limit(1);
    userA = row;
  } else {
    const rows = await db
      .select({
        id: users.id,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
      })
      .from(users)
      .where(inArray(users.id, [userAId, userBId]))
      .limit(2);

    if (rows.length < 2) return false;
    userA = rows.find((r) => r.id === userAId);
    userB = rows.find((r) => r.id === userBId);
  }

  if (!userA || !userB) return false;

  const emailA = userA.handle ? formatPostalEmail(userA.handle) : null;
  const emailB = userB.handle ? formatPostalEmail(userB.handle) : null;

  const matchA = emailA
    ? or(eq(contacts.poBoxCode, userA.poBoxCode), eq(contacts.postalAddress, emailA))
    : eq(contacts.poBoxCode, userA.poBoxCode);
  const matchB = emailB
    ? or(eq(contacts.poBoxCode, userB.poBoxCode), eq(contacts.postalAddress, emailB))
    : eq(contacts.poBoxCode, userB.poBoxCode);

  const contactRows = await db
    .select({ userId: contacts.userId })
    .from(contacts)
    .where(
      or(
        and(eq(contacts.userId, userAId), matchB),
        and(eq(contacts.userId, userBId), matchA)
      )
    )
    .limit(4);

  const owners = new Set(contactRows.map((c) => c.userId));
  return owners.has(userAId) && owners.has(userBId);
}

export async function resolveSenderContactStatusForLetter(
  viewerUserId: string,
  letter: {
    recipientUserId: string | null;
    senderType: string;
    senderUserId: string | null;
  }
): Promise<ContactStatus> {
  if (
    !viewerUserId ||
    letter.recipientUserId !== viewerUserId ||
    letter.senderType !== 'USER' ||
    !letter.senderUserId ||
    letter.senderUserId === viewerUserId
  ) {
    return 'none';
  }

  const [sender] = await db
    .select({
      poBoxCode: users.poBoxCode,
      handle: users.handle,
    })
    .from(users)
    .where(eq(users.id, letter.senderUserId))
    .limit(1);

  if (!sender) {
    return 'can_request';
  }

  const senderEmail = sender.handle ? formatPostalEmail(sender.handle) : null;
  const contactMatch = senderEmail
    ? or(eq(contacts.poBoxCode, sender.poBoxCode), eq(contacts.postalAddress, senderEmail))
    : eq(contacts.poBoxCode, sender.poBoxCode);

  const [savedRows, pendingRows] = await Promise.all([
    db
      .select({ id: contacts.contactId })
      .from(contacts)
      .where(and(eq(contacts.userId, viewerUserId), contactMatch))
      .limit(1),
    db
      .select({ id: contactRequests.requestId })
      .from(contactRequests)
      .where(
        and(
          eq(contactRequests.requesterUserId, viewerUserId),
          eq(contactRequests.targetUserId, letter.senderUserId),
          eq(contactRequests.status, 'PENDING')
        )
      )
      .limit(1),
  ]);

  if (savedRows.length > 0) return 'connected';
  if (pendingRows.length > 0) return 'pending';
  return 'can_request';
}
