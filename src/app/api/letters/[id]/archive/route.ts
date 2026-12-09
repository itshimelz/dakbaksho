import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { letters } from '@/db/schema';
import { auth } from '@/lib/auth';
import { z } from 'zod';

const archiveSchema = z.object({
  archived: z.boolean(),
  version: z.number().int().positive(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const parsed = archiveSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid archive payload' }, { status: 400 });
  }

  const [row] = await db
    .update(letters)
    .set({
      deliveryState: parsed.data.archived ? 'ARCHIVED' : 'OPENED',
      archivedAt: parsed.data.archived ? new Date() : null,
      version: sql`${letters.version} + 1`,
    })
    .where(
      and(
        eq(letters.letterId, id),
        eq(letters.recipientUserId, session.user.id),
        eq(letters.version, parsed.data.version)
      )
    )
    .returning();

  if (!row) {
    return NextResponse.json({ error: 'Letter not found or version conflict' }, { status: 409 });
  }

  return NextResponse.json({ letter: row });
}
