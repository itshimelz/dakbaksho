import { and, eq, inArray, ne, notLike } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import { pushSubscriptions } from '@/db/schema';
import { auth } from '@/lib/auth';
import { isFcmConfigured, toFcmEndpoint } from '@/lib/security/fcm-push';
import { CACHE_CONTROL, readJsonBody, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import {
  hasVapidKeys,
  isAllowedWebPushEndpoint,
  isWebPushConfigured,
  sendWebPushNotification,
} from '@/lib/security/web-push';

const webSubscribeSchema = z.object({
  platform: z.literal('web').optional(),
  endpoint: z
    .string()
    .url()
    .max(2048)
    .refine((u) => isAllowedWebPushEndpoint(u), 'Unsupported push service endpoint'),
  keys: z.object({
    p256dh: z.string().min(20).max(512),
    auth: z.string().min(10).max(256),
  }),
});

const fcmSubscribeSchema = z.object({
  platform: z.literal('fcm'),
  token: z.string().min(20).max(4096),
});

const subscribeSchema = z.union([fcmSubscribeSchema, webSubscribeSchema]);

const unsubscribeSchema = z.union([
  z.object({
    platform: z.literal('fcm'),
    token: z.string().min(20).max(4096),
  }),
  z.object({
    endpoint: z.string().url().max(2048),
  }),
]);

export async function GET(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    const vapidReady = hasVapidKeys();
    const fcmReady = isFcmConfigured();
    const configured = isWebPushConfigured();
    if (!session?.user) {
      return NextResponse.json({
        configured,
        fcmConfigured: fcmReady,
        publicKey: vapidReady ? (process.env.VAPID_PUBLIC_KEY ?? null) : null,
        subscribed: false,
      });
    }

    const existing = await db
      .select({ id: pushSubscriptions.id, endpoint: pushSubscriptions.endpoint })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, session.user.id))
      .limit(10);

    return NextResponse.json({
      configured,
      fcmConfigured: fcmReady,
      publicKey: vapidReady ? (process.env.VAPID_PUBLIC_KEY ?? null) : null,
      subscribed: existing.length > 0,
      fcmSubscribed: existing.some((row) => row.endpoint.startsWith('fcm:')),
    });
  }), CACHE_CONTROL.privateNoStore);
}

export async function POST(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit(`rl:push:sub:${session.user.id}`, 10, 10 / 300);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = subscribeSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid push subscription payload.' }, { status: 400 });
    }

    const ua = (request.headers.get('user-agent') || '').slice(0, 240);
    const endpoint =
      parsed.data.platform === 'fcm' ? toFcmEndpoint(parsed.data.token.trim()) : parsed.data.endpoint;
    const p256dh = parsed.data.platform === 'fcm' ? 'fcm' : parsed.data.keys.p256dh;
    const authSecret = parsed.data.platform === 'fcm' ? 'fcm' : parsed.data.keys.auth;

    const [existingEndpoint] = await db
      .select({ id: pushSubscriptions.id, userId: pushSubscriptions.userId })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, endpoint))
      .limit(1);

    if (existingEndpoint && existingEndpoint.userId !== session.user.id) {
      return NextResponse.json(
        { error: 'This push subscription is already registered to another account.' },
        { status: 409 }
      );
    }

    await db
      .insert(pushSubscriptions)
      .values({
        userId: session.user.id,
        endpoint,
        p256dh,
        auth: authSecret,
        userAgent: ua,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: {
          p256dh,
          auth: authSecret,
          userAgent: ua,
          updatedAt: new Date(),
        },
        setWhere: eq(pushSubscriptions.userId, session.user.id),
      });

    if (parsed.data.platform !== 'fcm' && ua) {
      await db
        .delete(pushSubscriptions)
        .where(
          and(
            eq(pushSubscriptions.userId, session.user.id),
            eq(pushSubscriptions.userAgent, ua),
            notLike(pushSubscriptions.endpoint, 'fcm:%'),
            ne(pushSubscriptions.endpoint, endpoint)
          )
        );
    }

    return NextResponse.json({ ok: true, platform: parsed.data.platform ?? 'web' });
  }), CACHE_CONTROL.privateNoStore);
}

export async function PATCH(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!isWebPushConfigured()) {
      return NextResponse.json({ error: 'Push notifications are not configured.' }, { status: 503 });
    }

    const rl = await checkRateLimit(`rl:push:test:${session.user.id}`, 5, 5 / 300);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many test alerts. Wait a moment.' }, { status: 429 });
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
      return NextResponse.json(
        { ok: false, sent: 0, total: 0, error: 'No active push devices found.' },
        { status: 404 }
      );
    }

    const expiredIds: string[] = [];
    let sent = 0;

    await Promise.all(
      subs.map(async (sub) => {
        try {
          const result = await sendWebPushNotification(sub, {
            title: 'Postal alerts are active',
            body: "You'll be notified here when letters depart, arrive, or get delivered.",
            url: '/settings',
            tag: 'dakbaksho-test',
            kind: 'test',
            timestamp: Date.now(),
          });
          if (result.ok) sent += 1;
          if (result.expired) expiredIds.push(sub.id);
        } catch {}
      })
    );

    if (expiredIds.length > 0) {
      await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, expiredIds));
    }

    return NextResponse.json({ ok: sent > 0, sent, total: subs.length });
  }), CACHE_CONTROL.privateNoStore);
}

export async function DELETE(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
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
      return NextResponse.json({ error: 'Invalid endpoint.' }, { status: 400 });
    }

    const endpoint =
      'platform' in parsed.data
        ? toFcmEndpoint(parsed.data.token.trim())
        : parsed.data.endpoint;

    await db
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.userId, session.user.id),
          eq(pushSubscriptions.endpoint, endpoint)
        )
      );

    return NextResponse.json({ ok: true });
  }), CACHE_CONTROL.privateNoStore);
}
