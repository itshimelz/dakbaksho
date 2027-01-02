import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import {
  getAdminBroadcastSnapshot,
  normalizeBroadcastUrl,
  parseBroadcastAudience,
  parseBroadcastCategory,
  sendAdminPushBroadcast,
} from '@/lib/admin/broadcasts';
import { requireAdminApi } from '@/lib/admin/rbac';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';
import { isWebPushConfigured } from '@/lib/security/web-push';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'system:read');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkPersistentRateLimit(
      `rl:admin:broadcasts:get:${authResult.principal.userId}`,
      40,
      60
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const snapshot = await getAdminBroadcastSnapshot(authResult.principal.userId);
    return NextResponse.json(
      { snapshot },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'system:write');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkPersistentRateLimit(
      `rl:admin:broadcasts:post:${authResult.principal.userId}`,
      10,
      300
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Rate limit reached. Please wait a few minutes before sending another broadcast.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (!isWebPushConfigured()) {
      return NextResponse.json(
        { error: 'Push delivery is not configured (missing VAPID keys and FCM credentials).' },
        { status: 503, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    let rawBody: Record<string, unknown>;
    try {
      rawBody = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const title = typeof rawBody.title === 'string' ? rawBody.title.trim() : '';
    const body = typeof rawBody.body === 'string' ? rawBody.body.trim() : '';
    const audience = parseBroadcastAudience(rawBody.audience);
    const category = parseBroadcastCategory(rawBody.category);
    const url = normalizeBroadcastUrl(rawBody.url);

    if (title.length < 3 || title.length > 90) {
      return NextResponse.json(
        { error: 'Title must be between 3 and 90 characters.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (body.length < 5 || body.length > 240) {
      return NextResponse.json(
        { error: 'Message body must be between 5 and 240 characters.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (!audience) {
      return NextResponse.json(
        { error: 'Invalid target audience.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const result = await sendAdminPushBroadcast({
      actor: authResult.principal,
      title,
      body,
      category,
      audience,
      url,
    });

    const snapshot = await getAdminBroadcastSnapshot(authResult.principal.userId);

    return NextResponse.json(
      { ok: true, result, snapshot },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}
