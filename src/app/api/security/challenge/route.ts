import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { issueBotChallenge, type BotChallengePurpose } from '@/lib/security/bot-shield';
import { hashAnonFingerprint } from '@/lib/security/crypto';
import { CACHE_CONTROL, getClientIp, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

export async function GET(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
    const ip = getClientIp(request);
    const ipHash = hashAnonFingerprint(ip, 'challenge');
    const rl = await checkRateLimit(`rl:challenge:${ipHash}`, 30, 30 / 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many verification requests. Please wait a moment.' },
        { status: 429 }
      );
    }

    const rawPurpose = request.nextUrl.searchParams.get('purpose');
    const purpose: BotChallengePurpose = rawPurpose === 'dispatch' ? 'dispatch' : 'signup';
    const challenge = issueBotChallenge(ip, purpose);

    return NextResponse.json(
      {
        token: challenge.token,
        nonce: challenge.nonce,
        difficulty: challenge.difficulty,
        minDwellMs: challenge.minDwellMs,
        turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || null,
      },
      {
        headers: {
          'Cache-Control': CACHE_CONTROL.privateNoStore,
        },
      }
    );
  }), CACHE_CONTROL.privateNoStore);
}
