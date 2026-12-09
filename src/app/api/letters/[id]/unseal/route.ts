import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { letters, userMailboxCounters, userPhilatelistLedger } from '@/db/schema';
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

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(letters)
      .set({
        deliveryState: 'OPENED',
        openedAt: new Date(),
        version: sql`${letters.version} + 1`,
      })
      .where(
        and(
          eq(letters.letterId, id),
          eq(letters.recipientUserId, session.user.id),
          eq(letters.deliveryState, 'COLLECTED'),
          eq(letters.version, parsed.data.version)
        )
      )
      .returning();

    if (row) {
      await tx
        .update(userMailboxCounters)
        .set({
          unreadInboxCount: sql`GREATEST(0, ${userMailboxCounters.unreadInboxCount} - 1)`,
          updatedAt: new Date(),
        })
        .where(eq(userMailboxCounters.userId, session.user.id));

      // Credit Philatelist Stamp Album
      await tx
        .insert(userPhilatelistLedger)
        .values({
          userId: session.user.id,
          itemType: 'STAMP',
          itemCode: row.stationerySpec.stamp,
        })
        .onConflictDoUpdate({
          target: [
            userPhilatelistLedger.userId,
            userPhilatelistLedger.itemType,
            userPhilatelistLedger.itemCode,
          ],
          set: { collectCount: sql`${userPhilatelistLedger.collectCount} + 1` },
        });
    }
    return row;
  });

  if (!updated) {
    return NextResponse.json({ error: 'Already unsealed or version mismatch' }, { status: 409 });
  }

  return NextResponse.json({ letter: updated });
}
