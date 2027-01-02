import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { clientLetterColumns, letters } from '@/db/schema';
import { auth } from '@/lib/auth';
import { sanitizeLetterForClient } from '@/lib/postal/addressing';
import { CACHE_CONTROL, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

export async function GET(request: NextRequest) {
  const response = await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit(`rl:postbox:${session.user.id}`, 60, 1);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many postbox requests.' }, { status: 429 });
    }

    const waiting = await db
      .select({
        ...clientLetterColumns,
        hasReplyCoupon: sql<boolean>`${letters.senderGuestDeskId} IS NOT NULL OR ${letters.anonReplyTokenHash} IS NOT NULL OR (${letters.isAnonymous} = true AND ${letters.senderUserId} IS NOT NULL)`,
      })
      .from(letters)
      .where(
        and(
          eq(letters.recipientUserId, session.user.id),
          eq(letters.deliveryState, 'ARRIVED_AT_POSTBOX')
        )
      )
      .orderBy(desc(letters.arrivesAt))
      .limit(50);

    return NextResponse.json({
      letters: waiting.map((row) =>
        sanitizeLetterForClient(row, { viewerRole: 'recipient' })
      ),
    });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
