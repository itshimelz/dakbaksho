import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { letters } from '@/db/schema';
import { auth } from '@/lib/auth';
import { sanitizeLetterForClient } from '@/lib/postal/addressing';
import { isValidUuid, readJsonBody } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { archiveLetterSchema } from '@/lib/security/validation';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit(`rl:archive:${session.user.id}`, 60, 1);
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

    const parsed = archiveLetterSchema.safeParse(rawBody.data);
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
          inArray(letters.deliveryState, ['OPENED', 'ARCHIVED', 'COLLECTED', 'ARRIVED_AT_POSTBOX'])
        )
      )
      .returning();

    if (!row) {
      return NextResponse.json({ error: 'Letter not found.' }, { status: 404 });
    }

    return NextResponse.json({ letter: sanitizeLetterForClient(row) });
  });
}
