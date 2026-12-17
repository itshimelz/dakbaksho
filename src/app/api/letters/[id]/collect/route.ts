import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { letters, userMailboxCounters } from '@/db/schema';
import { auth } from '@/lib/auth';
import { sanitizeLetterForClient } from '@/lib/postal/addressing';
import { isValidUuid, readJsonBody } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { versionedMutationSchema } from '@/lib/security/validation';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rl = await checkRateLimit(`rl:collect:${session.user.id}`, 60, 1);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid letter identifier.' }, { status: 400 });
  }

  const rawBody = await readJsonBody(request);
  if (!rawBody.ok) {
    return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
  }

  const parsed = versionedMutationSchema.safeParse(rawBody.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid version required' }, { status: 400 });
  }

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(letters)
      .set({
        deliveryState: 'COLLECTED',
        collectedAt: new Date(),
        version: sql`${letters.version} + 1`,
      })
      .where(
        and(
          eq(letters.letterId, id),
          eq(letters.recipientUserId, session.user.id),
          eq(letters.deliveryState, 'ARRIVED_AT_POSTBOX'),
          eq(letters.version, parsed.data.version)
        )
      )
      .returning();

    if (row) {
      await tx
        .update(userMailboxCounters)
        .set({
          uncollectedCount: sql`GREATEST(0, ${userMailboxCounters.uncollectedCount} - 1)`,
          unreadInboxCount: sql`${userMailboxCounters.unreadInboxCount} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(userMailboxCounters.userId, session.user.id));
    }
    return row;
  });

  if (!updated) {
    return NextResponse.json(
      { error: 'Letter already collected or version conflict' },
      { status: 409 }
    );
  }

  return NextResponse.json({ letter: sanitizeLetterForClient(updated) });
}
