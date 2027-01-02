import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { letters, userBlockedSenders, userMailboxCounters } from '@/db/schema';
import { auth } from '@/lib/auth';
import { sanitizeLetterForClient } from '@/lib/postal/addressing';
import { severMutualContactsAndPendingRequests } from '@/lib/postal/mutual-contact';
import { hashAnonFingerprint } from '@/lib/security/crypto';
import { CACHE_CONTROL, isValidUuid, readJsonBody, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { quarantineActionSchema } from '@/lib/security/validation';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const response = await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit(`rl:quarantine:${session.user.id}`, 30, 0.5);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many quarantine actions.' }, { status: 429 });
    }

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: 'Invalid letter identifier.' }, { status: 400 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = quarantineActionSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid quarantine action payload.' }, { status: 400 });
    }

    if (parsed.data.action === 'accept') {
      const accepted = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(letters)
          .set({
            deliveryState: sql`CASE WHEN ${letters.arrivesAt} <= NOW() THEN 'ARRIVED_AT_POSTBOX' ELSE 'IN_TRANSIT' END`,
            version: sql`${letters.version} + 1`,
          })
          .where(
            and(
              eq(letters.letterId, id),
              eq(letters.recipientUserId, session.user.id),
              eq(letters.deliveryState, 'QUARANTINED'),
              eq(letters.version, parsed.data.version)
            )
          )
          .returning();

        if (row) {
          if (row.deliveryState === 'ARRIVED_AT_POSTBOX') {
            await tx
              .update(userMailboxCounters)
              .set({
                uncollectedCount: sql`${userMailboxCounters.uncollectedCount} + 1`,
                updatedAt: new Date(),
              })
              .where(eq(userMailboxCounters.userId, session.user.id));
          } else {
            await tx
              .update(userMailboxCounters)
              .set({
                inTransitCount: sql`${userMailboxCounters.inTransitCount} + 1`,
                updatedAt: new Date(),
              })
              .where(eq(userMailboxCounters.userId, session.user.id));
          }
        }

        return row;
      });

      if (!accepted) {
        return NextResponse.json({ error: 'Quarantined letter not found or version conflict.' }, { status: 409 });
      }

      return NextResponse.json({
        status: 'accepted',
        letter: sanitizeLetterForClient(accepted, { viewerRole: 'recipient' }),
      });
    }

    const rejected = await db.transaction(async (tx) => {
      const [row] = await tx
        .delete(letters)
        .where(
          and(
            eq(letters.letterId, id),
            eq(letters.recipientUserId, session.user.id),
            eq(letters.deliveryState, 'QUARANTINED'),
            eq(letters.version, parsed.data.version)
          )
        )
        .returning();

      if (row && parsed.data.blockSender) {
        const isAnonOrigin = row.isAnonymous || row.senderType === 'ANONYMOUS';
        const anonHash = isAnonOrigin
          ? (row.senderAnonFpHash ?? hashAnonFingerprint('anon-letter', row.letterId))
          : null;
        if (row.senderUserId) {
          await tx
            .insert(userBlockedSenders)
            .values({
              userId: session.user.id,
              blockedUserId: row.senderUserId,
              blockedAnonFpHash: anonHash,
              reason: isAnonOrigin
                ? 'Rejected anonymous sender from quarantine'
                : 'Rejected from quarantine',
            })
            .onConflictDoNothing();
          if (!isAnonOrigin) {
            await severMutualContactsAndPendingRequests(tx, session.user.id, row.senderUserId);
          }
        } else if (anonHash) {
          await tx
            .insert(userBlockedSenders)
            .values({
              userId: session.user.id,
              blockedAnonFpHash: anonHash,
              reason: 'Rejected anonymous sender from quarantine',
            })
            .onConflictDoNothing();
        }
      }

      return row;
    });

    if (!rejected) {
      return NextResponse.json({ error: 'Quarantined letter not found or version conflict.' }, { status: 409 });
    }

    return NextResponse.json({ status: 'rejected', blocked: parsed.data.blockSender });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
