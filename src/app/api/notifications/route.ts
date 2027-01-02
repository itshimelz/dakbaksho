import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import { notifications, userMailboxCounters } from '@/db/schema';
import { auth } from '@/lib/auth';
import { CACHE_CONTROL, isValidUuid, readJsonBody, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

const markReadSchema = z.object({
  id: z.string().optional(),
  markAllRead: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rl = await checkRateLimit(`rl:notifs:${session.user.id}`, 60, 1);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many notification requests.' }, { status: 429 });
  }

  const rows = await db
    .select({
      notificationId: notifications.notificationId,
      letterId: notifications.letterId,
      title: notifications.title,
      message: notifications.message,
      isRead: notifications.isRead,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .where(eq(notifications.userId, session.user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(50);

    return NextResponse.json({
      notifications: rows.map((r) => ({
        id: r.notificationId,
        letterId: r.letterId ?? '',
        title: r.title,
        message: r.message,
        createdAtMs: r.createdAt.getTime(),
        read: r.isRead,
      })),
    });
  }), CACHE_CONTROL.privateNoStore);
}

export async function PATCH(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rawBody = await readJsonBody(request);
  if (!rawBody.ok) {
    return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
  }

  const parsed = markReadSchema.safeParse(rawBody.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid notification update payload.' }, { status: 400 });
  }

  if (parsed.data.markAllRead) {
    await db.transaction(async (tx) => {
      await tx
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.userId, session.user.id), eq(notifications.isRead, false)));
      await tx
        .update(userMailboxCounters)
        .set({ unreadNotifCount: 0, updatedAt: new Date() })
        .where(eq(userMailboxCounters.userId, session.user.id));
    });
    return NextResponse.json({ ok: true });
  }

  if (parsed.data.id && isValidUuid(parsed.data.id)) {
    await db.transaction(async (tx) => {
      const updated = await tx
        .update(notifications)
        .set({ isRead: true })
        .where(
          and(
            eq(notifications.notificationId, parsed.data.id!),
            eq(notifications.userId, session.user.id),
            eq(notifications.isRead, false)
          )
        )
        .returning({ id: notifications.notificationId });
      if (updated.length > 0) {
        await tx
          .update(userMailboxCounters)
          .set({
            unreadNotifCount: sql`GREATEST(0, ${userMailboxCounters.unreadNotifCount} - 1)`,
            updatedAt: new Date(),
          })
          .where(eq(userMailboxCounters.userId, session.user.id));
      }
    });
    return NextResponse.json({ ok: true });
  }

    return NextResponse.json({ error: 'Provide id or markAllRead.' }, { status: 400 });
  }), CACHE_CONTROL.privateNoStore);
}

export async function DELETE(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await db.transaction(async (tx) => {
      await tx.delete(notifications).where(eq(notifications.userId, session.user.id));
      await tx
        .update(userMailboxCounters)
        .set({ unreadNotifCount: 0, updatedAt: new Date() })
        .where(eq(userMailboxCounters.userId, session.user.id));
    });
    return NextResponse.json({ ok: true });
  }), CACHE_CONTROL.privateNoStore);
}
