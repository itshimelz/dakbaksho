import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { letters, userMailboxCounters } from '@/db/schema';
import { auth } from '@/lib/auth';
import { versionedMutationSchema } from '@/lib/security/validation';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const parsed = versionedMutationSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid version required' }, { status: 400 });
  }

  // Optimistic Concurrency Control: only one concurrent device wins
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

  return NextResponse.json({ letter: updated });
}
