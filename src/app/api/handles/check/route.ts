import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { auth } from '@/lib/auth';
import { checkHandleAvailability } from '@/lib/postal/handle-registry';
import { constantTimePadding, hashAnonFingerprint } from '@/lib/security/crypto';
import { CACHE_CONTROL, getClientIp, withCacheControl } from '@/lib/security/http';
import {
  GUEST_SESSION_COOKIE_NAME,
  verifySignedGuestSession,
} from '@/lib/security/human-verify';
import { checkRateLimit } from '@/lib/security/rate-limit';

export async function GET(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
    const startedAt = Date.now();
    const rawHandle = request.nextUrl.searchParams.get('handle') ?? '';

    if (!rawHandle.trim()) {
      return NextResponse.json(
        { available: false, code: 'INVALID_FORMAT', reason: 'Enter a postal handle.' },
        { status: 400 }
      );
    }

    const ip = getClientIp(request);
    const ua = request.headers.get('user-agent') || 'unknown';
    const fp = hashAnonFingerprint(ip, ua);
    const rl = await checkRateLimit(`rl:handle:check:${fp}`, 20, 20 / 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { available: false, code: 'RATE_LIMITED', reason: 'Too many availability checks. Please wait.' },
        { status: 429 }
      );
    }

    const session = await auth.api.getSession({ headers: request.headers });
    const isGuest = !session?.user || request.nextUrl.searchParams.get('guest') === '1';
    const guestCookie = request.cookies.get(GUEST_SESSION_COOKIE_NAME)?.value;
    const guestSession = verifySignedGuestSession(guestCookie);

    const result = await checkHandleAvailability(rawHandle, {
      isGuest,
      guestSessionHash: guestSession.valid ? guestSession.sessionHash : null,
    });

    await constantTimePadding(startedAt, 120);

    return NextResponse.json(result, {
      status: result.code === 'INVALID_FORMAT' ? 400 : 200,
      headers: { 'Cache-Control': CACHE_CONTROL.privateNoStore },
    });
  }), CACHE_CONTROL.privateNoStore);
}
