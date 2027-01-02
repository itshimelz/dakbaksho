import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { clientLetterColumns, letters } from '@/db/schema';
import { auth } from '@/lib/auth';
import { sanitizeLetterForClient } from '@/lib/postal/addressing';
import { CACHE_CONTROL, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

const VALID_BUCKETS = new Set(['all', 'transit', 'inbox', 'keepsakes', 'sent', 'quarantined']);

export async function GET(request: NextRequest) {
  const response = await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit(`rl:mailbox:${session.user.id}`, 60, 1);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many mailbox requests.' }, { status: 429 });
    }

    const bucket = request.nextUrl.searchParams.get('bucket') || 'inbox';
    if (!VALID_BUCKETS.has(bucket)) {
      return NextResponse.json({ error: 'Invalid mailbox bucket.' }, { status: 400 });
    }

    const rawLimit = Number(request.nextUrl.searchParams.get('limit') || '50');
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(1, Math.floor(rawLimit)), 100) : 50;

    let rows: Array<
      Omit<
        typeof letters.$inferSelect,
        'senderAnonFpHash' | 'senderGuestSessionHash' | 'anonReplyTokenHash' | 'recipientEmailHash'
      > & { hasReplyCoupon: boolean }
    > = [];

    const selectColumns = {
      ...clientLetterColumns,
      hasReplyCoupon: sql<boolean>`${letters.senderGuestDeskId} IS NOT NULL OR ${letters.anonReplyTokenHash} IS NOT NULL OR (${letters.isAnonymous} = true AND ${letters.senderUserId} IS NOT NULL)`,
    };

    if (bucket === 'all') {
      rows = await db
        .select(selectColumns)
        .from(letters)
        .where(
          and(
            or(
              eq(letters.recipientUserId, session.user.id),
              eq(letters.senderUserId, session.user.id)
            ),
            sql`${letters.deliveryState} NOT IN ('RECALLED', 'SHARED_LINK')`
          )
        )
        .orderBy(desc(letters.sentAt))
        .limit(Math.max(limit, 100));
    } else if (bucket === 'transit') {
      rows = await db
        .select(selectColumns)
        .from(letters)
        .where(
          and(
            eq(letters.recipientUserId, session.user.id),
            inArray(letters.deliveryState, ['QUEUED', 'IN_TRANSIT'])
          )
        )
        .orderBy(desc(letters.arrivesAt))
        .limit(limit);
    } else if (bucket === 'inbox') {
      rows = await db
        .select(selectColumns)
        .from(letters)
        .where(
          and(
            eq(letters.recipientUserId, session.user.id),
            inArray(letters.deliveryState, ['COLLECTED', 'OPENED'])
          )
        )
        .orderBy(desc(letters.arrivesAt))
        .limit(limit);
    } else if (bucket === 'keepsakes') {
      rows = await db
        .select(selectColumns)
        .from(letters)
        .where(
          and(
            eq(letters.recipientUserId, session.user.id),
            eq(letters.deliveryState, 'ARCHIVED')
          )
        )
        .orderBy(desc(letters.archivedAt))
        .limit(limit);
    } else if (bucket === 'quarantined') {
      rows = await db
        .select(selectColumns)
        .from(letters)
        .where(
          and(
            eq(letters.recipientUserId, session.user.id),
            eq(letters.deliveryState, 'QUARANTINED')
          )
        )
        .orderBy(desc(letters.sentAt))
        .limit(limit);
    } else if (bucket === 'sent') {
      rows = await db
        .select(selectColumns)
        .from(letters)
        .where(
          and(
            eq(letters.senderUserId, session.user.id),
            sql`${letters.deliveryState} NOT IN ('RECALLED', 'SHARED_LINK')`
          )
        )
        .orderBy(desc(letters.sentAt))
        .limit(limit);
    }

    const nowMs = Date.now();
    return NextResponse.json({
      bucket,
      letters: rows.map((row) => {
        const isIncomingInTransit =
          row.recipientUserId === session.user.id &&
          row.senderUserId !== session.user.id &&
          row.arrivesAt.getTime() > nowMs &&
          (row.deliveryState === 'QUEUED' || row.deliveryState === 'IN_TRANSIT');
        const maskedRow = isIncomingInTransit
          ? {
              ...row,
              salutation: null,
              bodyText: null,
              closing: null,
              encryptedPayload: null,
              payloadIv: null,
              recipientWrappedKey: null,
              senderWrappedKey: null,
            }
          : row;
        return sanitizeLetterForClient(maskedRow, {
          viewerRole:
            row.recipientUserId === session.user.id && row.senderUserId !== session.user.id
              ? 'recipient'
              : 'sender',
        });
      }),
    });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
