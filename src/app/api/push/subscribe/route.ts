import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import { pushSubscriptions } from '@/db/schema';
import { auth } from '@/lib/auth';
import { readJsonBody } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { isWebPushConfigured, sendWebPushNotification } from '@/lib/security/web-push';

const subscribeSchema = z.object({
  endpoint: z
    .string()
    .url()
    .max(2048)
    .refine((u) => u.startsWith('https://'), 'Push endpoint must use HTTPS'),
  keys: z.object({
    p256dh: z.string().min(20).max(512),
    auth: z.string().min(10).max(256),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
});

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const configured = isWebPushConfigured();
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({
        configured,
        publicKey: configured ? (process.env.VAPID_PUBLIC_KEY ?? null) : null,
        subscribed: false,
      });
    }

    const existing = await db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, session.user.id))
      .limit(1);

    return NextResponse.json({
      configured,
      publicKey: configured ? (process.env.VAPID_PUBLIC_KEY ?? null) : null,
      subscribed: existing.length > 0,
    });
  });
}

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit(`rl:push:sub:${session.user.id}`, 10, 10 / 300);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many push subscription updates.' }, { status: 429 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = subscribeSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid push subscription payload.' }, { status: 400 });
    }

    const ua = request.headers.get('user-agent')?.slice(0, 240) ?? null;

    await db
      .insert(pushSubscriptions)
      .values({
        userId: session.user.id,
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        userAgent: ua,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: {
          userId: session.user.id,
          p256dh: parsed.data.keys.p256dh,
          auth: parsed.data.keys.auth,
          userAgent: ua,
          updatedAt: new Date(),
        },
      });

    return NextResponse.json({ ok: true });
  });
}

export async function PATCH(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isWebPushConfigured()) {
      return NextResponse.json({ error: 'Push notifications are not configured.' }, { status: 503 });
    }

    const rl = await checkRateLimit(`rl:push:test:${session.user.id}`, 5, 5 / 300);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many test alerts. Please wait a moment.' }, { status: 429 });
    }

    const subs = await db
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
      })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, session.user.id));

    if (subs.length === 0) {
      return NextResponse.json({ ok: false, sent: 0, total: 0, error: 'No active push devices found.' }, { status: 404 });
    }

    const expiredIds: string[] = [];
    let sent = 0;

    await Promise.all(
      subs.map(async (sub) => {
        try {
          const result = await sendWebPushNotification(sub, {
            title: 'Dakbaksho · Alerts Ready',
            body: 'Notifications are active for dakbaksho.org on this device.',
            url: '/?tab=settings',
            tag: 'dakbaksho-test',
            kind: 'test',
            timestamp: Date.now(),
          });
          if (result.ok) sent += 1;
          else if (result.expired) expiredIds.push(sub.id);
        } catch {}
      })
    );

    if (expiredIds.length > 0) {
      await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, expiredIds));
    }

    return NextResponse.json({ ok: sent > 0, sent, total: subs.length });
  });
}

export async function DELETE(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = unsubscribeSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Valid endpoint required.' }, { status: 400 });
    }

    await db
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.userId, session.user.id),
          eq(pushSubscriptions.endpoint, parsed.data.endpoint)
        )
      );

    return NextResponse.json({ ok: true });
  });
}
