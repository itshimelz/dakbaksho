import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { letters } from '@/db/schema';
import { auth } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const waiting = await db
    .select()
    .from(letters)
    .where(
      and(
        eq(letters.recipientUserId, session.user.id),
        eq(letters.deliveryState, 'ARRIVED_AT_POSTBOX')
      )
    )
    .orderBy(desc(letters.arrivesAt))
    .limit(50);

  return NextResponse.json({ letters: waiting });
}
