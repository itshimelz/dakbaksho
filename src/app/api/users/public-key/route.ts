import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { parsePostalAddress } from '@/lib/postal/handles';
import { resolveRecipientByAddress } from '@/lib/postal/handle-registry';
import { constantTimePadding, hashAnonFingerprint } from '@/lib/security/crypto';
import { CACHE_CONTROL, getClientIp, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

export async function GET(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
    const startedAt = Date.now();
    const rawInput =
      request.nextUrl.searchParams.get('address') ??
      request.nextUrl.searchParams.get('poBox') ??
      '';

    const parsed = parsePostalAddress(rawInput);
    if (parsed.kind === 'invalid' || parsed.kind === 'external_email') {
      return NextResponse.json(
        { error: 'Valid PO Box code or @dakbaksho.org address required' },
        { status: 400 }
      );
    }

    const ip = getClientIp(request);
    const ua = request.headers.get('user-agent') || 'unknown';
    const fp = hashAnonFingerprint(ip, ua);
    const rl = await checkRateLimit(`rl:pubkey:${fp}`, 20, 20 / 300);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many key lookups. Please wait.' }, { status: 429 });
    }

    const resolved = await resolveRecipientByAddress(rawInput);

    await constantTimePadding(startedAt, 120);

    if (!resolved?.user?.e2eeEnabled || !resolved.user.publicKeyJwk || (parsed.kind === 'postal_email' && resolved.user.hideHandle)) {
      return NextResponse.json({ error: 'Public key not found' }, { status: 404 });
    }

    return NextResponse.json(
      {
        publicKeyJwk: resolved.user.publicKeyJwk,
        keyVersion: resolved.user.keyVersion,
      },
      {
        headers: {
          'Cache-Control': 'private, max-age=300',
        },
      }
    );
  }), CACHE_CONTROL.privateNoStore);
}
