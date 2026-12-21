import { and, eq, inArray, or } from 'drizzle-orm';
import { db } from '@/db';
import { contactRequests, contacts, users } from '@/db/schema';
import { getPostalEmailCandidates } from '@/lib/postal/handles';
import type { ContactStatus } from '@/types/postal';

type DbExecutor = Pick<typeof db, 'select' | 'delete'>;

function buildContactAddressMatch(poBoxCode: string, handle: string | null) {
  const candidates = handle ? getPostalEmailCandidates(handle) : [];
  return candidates.length > 0
    ? or(eq(contacts.poBoxCode, poBoxCode), inArray(contacts.postalAddress, candidates))
    : eq(contacts.poBoxCode, poBoxCode);
}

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

  const matchA = buildContactAddressMatch(userA.poBoxCode, userA.handle);
  const matchB = buildContactAddressMatch(userB.poBoxCode, userB.handle);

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

export async function severMutualContactsAndPendingRequests(
  executor: DbExecutor,
  userAId: string,
  userBId: string
): Promise<void> {
  if (!userAId || !userBId || userAId === userBId) return;

  await executor
    .delete(contactRequests)
    .where(
      and(
        eq(contactRequests.status, 'PENDING'),
        or(
          and(
            eq(contactRequests.requesterUserId, userAId),
            eq(contactRequests.targetUserId, userBId)
          ),
          and(
            eq(contactRequests.requesterUserId, userBId),
            eq(contactRequests.targetUserId, userAId)
          )
        )
      )
    );

  const rows = await executor
    .select({
      id: users.id,
      poBoxCode: users.poBoxCode,
      handle: users.handle,
    })
    .from(users)
    .where(inArray(users.id, [userAId, userBId]))
    .limit(2);

  const userA = rows.find((r) => r.id === userAId);
  const userB = rows.find((r) => r.id === userBId);
  if (!userA || !userB) return;

  const matchA = buildContactAddressMatch(userA.poBoxCode, userA.handle);
  const matchB = buildContactAddressMatch(userB.poBoxCode, userB.handle);

  await executor
    .delete(contacts)
    .where(
      or(
        and(eq(contacts.userId, userAId), matchB),
        and(eq(contacts.userId, userBId), matchA)
      )
    );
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

  const contactMatch = buildContactAddressMatch(sender.poBoxCode, sender.handle);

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
