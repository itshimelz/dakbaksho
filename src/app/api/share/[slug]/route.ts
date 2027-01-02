import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { auth } from '@/lib/auth';
import {
  SEALED_CLAIM_COOKIE_NAME,
  getClaimTokenForSlug,
} from '@/lib/postal/shared-link-claim';
import {
  freezeSealedLinkAtomic,
  recordSharedLinkVisitorAndCheckFreeze,
  unfreezeSealedLink,
} from '@/lib/postal/shared-link-freeze';
import { fetchPublicSealedLink, revokeSealedLink } from '@/lib/postal/shared-links';
import { isBlockedBotUserAgent } from '@/lib/security/bot-shield';
import { hashAnonFingerprint } from '@/lib/security/crypto';
import { CACHE_CONTROL, PRIVATE_NO_STORE_HEADERS, getClientIp, withCacheControl } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

const NO_STORE_HEADERS = {
  ...PRIVATE_NO_STORE_HEADERS,
  'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
  'Referrer-Policy': 'no-referrer',
};

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const response = await withDbSession(async () => {
    try {
      if (isBlockedBotUserAgent(request.headers.get('user-agent'))) {
        return NextResponse.json(
          { error: 'Automated access is not permitted.' },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      const ipHash = hashAnonFingerprint(getClientIp(request), 'share_get');
      const rl = await checkPersistentRateLimit(`rl:share_get_ip:${ipHash}`, 45, 60);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Too many requests. Please pause a moment.' },
          {
            status: 429,
            headers: {
              ...NO_STORE_HEADERS,
              'Retry-After': String(rl.retryAfterSec),
            },
          }
        );
      }

      const { slug } = await context.params;
      const claimToken = getClaimTokenForSlug(
        request.cookies.get(SEALED_CLAIM_COOKIE_NAME)?.value,
        slug
      );
      let viewerUserId: string | null = null;
      try {
        viewerUserId = (await auth.api.getSession({ headers: request.headers }))?.user?.id ?? null;
      } catch {
        viewerUserId = null;
      }

      const result = await fetchPublicSealedLink(slug, { claimToken, viewerUserId });

      if (result.status === 'missing') {
        return NextResponse.json(
          { error: 'Sealed letter not found.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      if (result.status === 'revoked') {
        return NextResponse.json(
          { error: 'This sealed letter has been withdrawn by the sender.', revoked: true },
          { status: 410, headers: NO_STORE_HEADERS }
        );
      }
      if (result.status === 'frozen') {
        return NextResponse.json(
          {
            error: 'This private link has been temporarily paused due to unusual traffic.',
            code: 'FROZEN',
            frozen: true,
          },
          { status: 423, headers: NO_STORE_HEADERS }
        );
      }
      if (result.status === 'claimed') {
        const shouldFreeze = await recordSharedLinkVisitorAndCheckFreeze(slug, ipHash);
        if (shouldFreeze) {
          await freezeSealedLinkAtomic(slug);
          return NextResponse.json(
            {
              error: 'This private link has been temporarily paused due to unusual traffic.',
              code: 'FROZEN',
              frozen: true,
            },
            { status: 423, headers: NO_STORE_HEADERS }
          );
        }
        return NextResponse.json(
          {
            error: 'This private 1-to-1 letter has already been opened by its recipient.',
            code: 'ALREADY_CLAIMED',
            claimed: true,
          },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      if (result.payload.accessMode !== 'PUBLIC' && !claimToken && !viewerUserId) {
        const shouldFreeze = await recordSharedLinkVisitorAndCheckFreeze(slug, ipHash);
        if (shouldFreeze) {
          await freezeSealedLinkAtomic(slug);
          return NextResponse.json(
            {
              error: 'This private link has been temporarily paused due to unusual traffic.',
              code: 'FROZEN',
              frozen: true,
            },
            { status: 423, headers: NO_STORE_HEADERS }
          );
        }
      }

      return NextResponse.json(result.payload, { headers: NO_STORE_HEADERS });
    } catch (err) {
      console.error('Get sealed link error:', err);
      return NextResponse.json(
        { error: 'Unable to load sealed letter.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const response = await withDbSession(async () => {
    try {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session?.user) {
        return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
      }

      const { slug } = await context.params;
      const result = await revokeSealedLink(slug, session.user.id);
      if (result === 'not_found') {
        return NextResponse.json(
          { error: 'Sealed link not found.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json({ ok: true, revoked: true }, { headers: NO_STORE_HEADERS });
    } catch (err) {
      console.error('Revoke sealed link error:', err);
      return NextResponse.json(
        { error: 'Unable to revoke sealed link.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const response = await withDbSession(async () => {
    try {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session?.user) {
        return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
      }

      const body = (await request.json().catch(() => ({}))) as { action?: string };
      if (body.action !== 'unfreeze') {
        return NextResponse.json(
          { error: 'Unsupported action.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const { slug } = await context.params;
      const result = await unfreezeSealedLink(slug, session.user.id);
      if (result === 'not_found') {
        return NextResponse.json(
          { error: 'Sealed link not found or already revoked.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json({ ok: true, unfrozen: true }, { headers: NO_STORE_HEADERS });
    } catch (err) {
      console.error('Unfreeze sealed link error:', err);
      return NextResponse.json(
        { error: 'Unable to resume sealed link.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
