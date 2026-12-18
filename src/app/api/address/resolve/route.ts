import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { parsePostalAddress } from '@/lib/postal/handles';
import { resolveRecipientByAddress } from '@/lib/postal/handle-registry';
import { constantTimePadding, hashAnonFingerprint } from '@/lib/security/crypto';
import { getClientIp } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

export async function GET(request: NextRequest) {
  const startedAt = Date.now();
  const rawInput =
    request.nextUrl.searchParams.get('address') ??
    request.nextUrl.searchParams.get('code') ??
    '';

  const parsed = parsePostalAddress(rawInput);
  if (parsed.kind === 'invalid' || parsed.kind === 'external_email') {
    return NextResponse.json(
      { valid: false, error: 'Invalid PO Box or @1886post.org address format.' },
      { status: 400 }
    );
  }

  const ip = getClientIp(request);
  const ua = request.headers.get('user-agent') || 'unknown';
  const fp = hashAnonFingerprint(ip, ua);
  const rl = await checkRateLimit(`rl:addr:resolve:${fp}`, 25, 25 / 300);
  if (!rl.allowed) {
    return NextResponse.json(
      { valid: false, error: 'Too many address verifications. Please wait.' },
      { status: 429 }
    );
  }

  const resolved = await withDbSession(() => resolveRecipientByAddress(rawInput));

  await constantTimePadding(startedAt, 120);

  if (resolved?.user && resolved.user.status === 'ACTIVE') {
    if (parsed.kind === 'postal_email' && resolved.user.hideHandle) {
      return NextResponse.json({ valid: false }, { status: 404 });
    }
    const isHandleLookup = parsed.kind === 'postal_email';
    return NextResponse.json(
      {
        valid: true,
        addressType: parsed.kind,
        canonicalCode: resolved.user.poBoxCode,
        postalEmail:
          isHandleLookup && !resolved.user.hideHandle ? (resolved.postalAddress ?? null) : null,
        displayName: isHandleLookup && !resolved.user.hideHandle ? resolved.user.name : null,
        destinationCitySlug: resolved.user.homeCitySlug,
        receivingPolicy: resolved.user.receivingPolicy,
        acceptsAnonymous:
          resolved.user.allowAnonymousMail && resolved.user.receivingPolicy === 'EVERYONE',
        hasPublicKey: Boolean(resolved.user.publicKeyJwk),
        keyVersion: resolved.user.keyVersion,
      },
      {
        headers: {
          'Cache-Control': 'private, max-age=120',
        },
      }
    );
  }

  if (resolved?.provisionalHandle) {
    return NextResponse.json(
      {
        valid: true,
        addressType: 'postal_email',
        provisional: true,
        postalEmail: resolved.provisionalHandle.postalEmail,
        receivingPolicy: 'EVERYONE',
        acceptsAnonymous: true,
        hasPublicKey: false,
      },
      {
        headers: {
          'Cache-Control': 'private, max-age=60',
        },
      }
    );
  }

  return NextResponse.json({ valid: false }, { status: 404 });
}
