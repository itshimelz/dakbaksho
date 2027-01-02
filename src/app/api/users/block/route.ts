import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { letters, userBlockedSenders, users } from '@/db/schema';
import { auth } from '@/lib/auth';
import { formatBlockedSenderForClient, isAcceptedPoBoxCode, normalizePoBoxCode } from '@/lib/postal/addressing';
import { hashAnonFingerprint } from '@/lib/security/crypto';
import { severMutualContactsAndPendingRequests } from '@/lib/postal/mutual-contact';
import { CACHE_CONTROL, readJsonBody, withCacheControl } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';
import { blockSenderSchema, unblockSenderSchema } from '@/lib/security/validation';

export async function GET(request: NextRequest) {
  const response = await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rows = await db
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
      .where(eq(userBlockedSenders.userId, session.user.id))
      .orderBy(desc(userBlockedSenders.createdAt))
      .limit(100);

    return NextResponse.json({
      blocked: rows.map((r) => formatBlockedSenderForClient(r)),
    });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}

export async function POST(request: NextRequest) {
  const response = await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkPersistentRateLimit(`rl:block:${session.user.id}`, 20, 300);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many block requests.' }, { status: 429 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = blockSenderSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid block request.' }, { status: 400 });
    }

    let blockedUserId: string | null = null;
    let blockedAnonFpHash: string | null = null;
    let isAnonOrigin = false;

    if (parsed.data.letterId) {
      const [letter] = await db
        .select({
          senderType: letters.senderType,
          isAnonymous: letters.isAnonymous,
          senderUserId: letters.senderUserId,
          senderAnonFpHash: letters.senderAnonFpHash,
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
      isAnonOrigin = letter.senderType === 'ANONYMOUS' || Boolean(letter.isAnonymous);
      blockedUserId = letter.senderUserId;
      blockedAnonFpHash = isAnonOrigin
        ? (letter.senderAnonFpHash ?? hashAnonFingerprint('anon-letter', parsed.data.letterId))
        : letter.senderAnonFpHash;
    } else if (parsed.data.poBoxCode) {
      if (!isAcceptedPoBoxCode(parsed.data.poBoxCode)) {
        return NextResponse.json({ error: 'Invalid PO Box code format.' }, { status: 400 });
      }
      const normalized = normalizePoBoxCode(parsed.data.poBoxCode);
      const [target] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.poBoxCode, normalized))
        .limit(1);
      if (!target) {
        return NextResponse.json({ error: 'Correspondent PO Box not found.' }, { status: 404 });
      }
      blockedUserId = target.id;
    }

    if (blockedUserId === session.user.id) {
      return NextResponse.json({ error: 'You cannot block your own account.' }, { status: 400 });
    }

    if (!blockedUserId && !blockedAnonFpHash) {
      return NextResponse.json(
        { error: 'Unable to identify a blockable sender on this letter.' },
        { status: 400 }
      );
    }

    const outcome = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(userBlockedSenders)
        .values({
          userId: session.user.id,
          blockedUserId,
          blockedAnonFpHash,
          reason: parsed.data.reason ?? null,
        })
        .onConflictDoNothing()
        .returning({ id: userBlockedSenders.id, createdAt: userBlockedSenders.createdAt });

      if (blockedUserId && !isAnonOrigin) {
        await severMutualContactsAndPendingRequests(tx, session.user.id, blockedUserId);
      }

      if (created) {
        return { created, existingId: null as string | null, isAnonBlock: false };
      }

      const [existing] = await tx
        .select({
          id: userBlockedSenders.id,
          blockedAnonFpHash: userBlockedSenders.blockedAnonFpHash,
        })
        .from(userBlockedSenders)
        .where(
          blockedUserId
            ? and(
                eq(userBlockedSenders.userId, session.user.id),
                eq(userBlockedSenders.blockedUserId, blockedUserId)
              )
            : and(
                eq(userBlockedSenders.userId, session.user.id),
                eq(userBlockedSenders.blockedAnonFpHash, blockedAnonFpHash!)
              )
        )
        .limit(1);
      return {
        created: null,
        existingId: existing?.id ?? null,
        isAnonBlock: Boolean(existing?.blockedAnonFpHash),
      };
    });

    if (!outcome.created) {
      if (parsed.data.poBoxCode && outcome.isAnonBlock) {
        return NextResponse.json({ status: 'blocked', id: outcome.existingId }, { status: 201 });
      }
      return NextResponse.json({ status: 'already_blocked', id: outcome.existingId });
    }

    return NextResponse.json(
      { status: 'blocked', id: outcome.created.id, createdAtMs: outcome.created.createdAt.getTime() },
      { status: 201 }
    );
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

    const parsed = unblockSenderSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Valid blockId required.' }, { status: 400 });
    }

    const [deleted] = await db
      .delete(userBlockedSenders)
      .where(
        and(
          eq(userBlockedSenders.id, parsed.data.blockId),
          eq(userBlockedSenders.userId, session.user.id)
        )
      )
      .returning({ id: userBlockedSenders.id });

    if (!deleted) {
      return NextResponse.json({ error: 'Block entry not found.' }, { status: 404 });
    }

    return NextResponse.json({ status: 'unblocked', id: deleted.id });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
