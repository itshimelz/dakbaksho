import { NextRequest, NextResponse } from 'next/server';
import { and, eq, or } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { contacts, users } from '@/db/schema';
import { auth } from '@/lib/auth';
import { formatPostalEmail, parsePostalAddress } from '@/lib/postal/handles';
import { resolveRecipientByAddress } from '@/lib/postal/handle-registry';
import { areMutualContacts } from '@/lib/postal/mutual-contact';
import { constantTimePadding, hashAnonFingerprint } from '@/lib/security/crypto';
import { getClientIp } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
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
          ? await areMutualContacts(session.user.id, resolved.user.id)
          : false;
      let displayName: string | null = null;

      if (isHandleLookup && !resolved.user.hideHandle) {
        if (visibility === 'EVERYONE') {
          displayName = resolved.user.name;
        } else if (visibility === 'CONTACTS' && session?.user) {
          if (session.user.id === resolved.user.id) {
            displayName = resolved.user.name;
          } else if (isMutualContact) {
            displayName = resolved.user.name;
          } else {
            const [viewer] = await db
              .select({ poBoxCode: users.poBoxCode, handle: users.handle })
              .from(users)
              .where(eq(users.id, session.user.id))
              .limit(1);
            if (viewer) {
              const viewerEmail = viewer.handle ? formatPostalEmail(viewer.handle) : null;
              const matchCond = viewerEmail
                ? or(
                    eq(contacts.poBoxCode, viewer.poBoxCode),
                    eq(contacts.postalAddress, viewerEmail)
                  )
                : eq(contacts.poBoxCode, viewer.poBoxCode);
              const [isConnected] = await db
                .select({ contactId: contacts.contactId })
                .from(contacts)
                .where(and(eq(contacts.userId, resolved.user.id), matchCond))
                .limit(1);
              if (isConnected) {
                displayName = resolved.user.name;
              }
            }
          }
        }
      }

      await constantTimePadding(startedAt, 120);
      return NextResponse.json(
        {
          valid: true,
          addressType: parsed.kind,
          canonicalCode: resolved.user.poBoxCode,
          postalEmail:
            isHandleLookup && !resolved.user.hideHandle ? (resolved.postalAddress ?? null) : null,
          displayName,
          destinationCitySlug: resolved.user.homeCitySlug,
          receivingPolicy: resolved.user.receivingPolicy,
          acceptsAnonymous:
            resolved.user.allowAnonymousMail && resolved.user.receivingPolicy === 'EVERYONE',
          isMutualContact,
          hasPublicKey: Boolean(resolved.user.publicKeyJwk),
          keyVersion: resolved.user.keyVersion,
        },
        {
          headers: {
            'Cache-Control': 'private, no-store',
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
  });
}
