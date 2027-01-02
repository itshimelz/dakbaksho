import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { auth } from '@/lib/auth';
import { parsePostalAddress } from '@/lib/postal/handles';
import { resolveRecipientByAddress } from '@/lib/postal/handle-registry';
import { areMutualContacts } from '@/lib/postal/mutual-contact';
import { constantTimePadding } from '@/lib/security/crypto';
import { CACHE_CONTROL, getClientIp, withCacheControl } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

export async function GET(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
    const startedAt = Date.now();
    const rawInput =
      request.nextUrl.searchParams.get('address') ??
      request.nextUrl.searchParams.get('code') ??
      '';

    const parsed = parsePostalAddress(rawInput);
    if (parsed.kind === 'invalid' || parsed.kind === 'external_email') {
      return NextResponse.json(
        { valid: false, error: 'Invalid PO Box or @dakbaksho.org address format.' },
        { status: 400 }
      );
    }

    const ip = getClientIp(request);
    const rl = await checkPersistentRateLimit(`rl:addr:resolve:${ip}`, 25, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { valid: false, error: 'Too many address verifications. Please wait.' },
        { status: 429 }
      );
    }

    const resolved = await resolveRecipientByAddress(rawInput);

    if (resolved?.user && resolved.user.status === 'ACTIVE') {
      if (parsed.kind === 'postal_email' && resolved.user.hideHandle) {
        await constantTimePadding(startedAt, 120);
        return NextResponse.json({ valid: false }, { status: 404 });
      }

      const isHandleLookup = parsed.kind === 'postal_email';
      const visibility = resolved.user.nameVisibility ?? 'ONLY_ME';
      const session = await auth.api.getSession({ headers: request.headers });
      const isMutualContact =
        session?.user && session.user.id !== resolved.user.id
          ? await areMutualContacts(session.user.id, resolved.user.id, resolved.user)
          : false;
      let displayName: string | null = null;

      if (isHandleLookup && !resolved.user.hideHandle) {
        if (visibility === 'EVERYONE') {
          displayName = resolved.user.name;
        } else if (visibility === 'CONTACTS' && session?.user) {
          if (session.user.id === resolved.user.id || isMutualContact) {
            displayName = resolved.user.name;
          }
        }
      }

      await constantTimePadding(startedAt, 120);
      const isSignedIn = Boolean(session?.user);
      return NextResponse.json(
        {
          valid: true,
          addressType: parsed.kind,
          canonicalCode: parsed.kind === 'po_box' ? resolved.user.poBoxCode : null,
          postalEmail:
            isHandleLookup && !resolved.user.hideHandle ? (resolved.postalAddress ?? null) : null,
          displayName,
          ...(isSignedIn
            ? {
                destinationCitySlug: resolved.user.homeCitySlug,
                receivingPolicy: resolved.user.receivingPolicy,
                acceptsAnonymous:
                  resolved.user.allowAnonymousMail && resolved.user.receivingPolicy === 'EVERYONE',
                isMutualContact,
              }
            : {}),
          hasPublicKey: Boolean(resolved.user.e2eeEnabled && resolved.user.publicKeyJwk),
          keyVersion: resolved.user.keyVersion,
        },
        {
          headers: {
            'Cache-Control': 'private, max-age=15',
          },
        }
      );
    }

    await constantTimePadding(startedAt, 120);

    if (resolved?.provisionalHandle) {
      return NextResponse.json(
        {
          valid: true,
          addressType: 'postal_email',
          provisional: true,
          postalEmail: resolved.provisionalHandle.postalEmail,
          displayName: null,
          receivingPolicy: 'EVERYONE',
          acceptsAnonymous: true,
          isMutualContact: false,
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
  }), CACHE_CONTROL.privateNoStore);
}
