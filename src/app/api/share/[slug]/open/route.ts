import { NextRequest, NextResponse, after } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';
import { eq, inArray, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import {
  notifications,
  pushSubscriptions,
  sharedLetterLinks,
  userMailboxCounters,
} from '@/db/schema';
import { auth } from '@/lib/auth';
import {
  SEALED_CLAIM_COOKIE_NAME,
  getClaimTokenForSlug,
  getSealedClaimCookieOptions,
  serializeClaimCookie,
  verifyRecipientClaimToken,
} from '@/lib/postal/shared-link-claim';
import {
  freezeSealedLinkAtomic,
  recordSharedLinkVisitorAndCheckFreeze,
} from '@/lib/postal/shared-link-freeze';
import {
  classifyDeviceType,
  sanitizeTrustedGeoHeader,
} from '@/lib/postal/shared-link-utils';
import { openSealedLinkAtomic } from '@/lib/postal/shared-links';
import { isBlockedBotUserAgent } from '@/lib/security/bot-shield';
import { hashAnonFingerprint } from '@/lib/security/crypto';
import { CACHE_CONTROL, PRIVATE_NO_STORE_HEADERS, getClientIp, withCacheControl } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';
import { isWebPushConfigured, sendWebPushNotification } from '@/lib/security/web-push';

const NO_STORE_HEADERS = {
  ...PRIVATE_NO_STORE_HEADERS,
  'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
  'Referrer-Policy': 'no-referrer',
};

export async function POST(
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

      const { slug } = await context.params;
      const ip = getClientIp(request);
      const ipHash = hashAnonFingerprint(ip, 'share');

      const rawClaimCookie = request.cookies.get(SEALED_CLAIM_COOKIE_NAME)?.value;
      const claimToken = getClaimTokenForSlug(rawClaimCookie, slug);
      let viewerUserId: string | null = null;
      if (getSessionCookie(request)) {
        try {
          viewerUserId = (await auth.api.getSession({ headers: request.headers }))?.user?.id ?? null;
        } catch {
          viewerUserId = null;
        }
      }

      const [ipLimit, slugLimit, linkMeta] = await Promise.all([
        checkPersistentRateLimit(`rl:share_open_ip:${ipHash}`, 30, 60),
        checkPersistentRateLimit(`rl:share_open_slug:${ipHash}:${slug.slice(0, 32)}`, 10, 60),
        db
          .select({
            accessMode: sharedLetterLinks.accessMode,
            senderUserId: sharedLetterLinks.senderUserId,
            claimedTokenHash: sharedLetterLinks.claimedTokenHash,
          })
          .from(sharedLetterLinks)
          .where(eq(sharedLetterLinks.slug, slug))
          .limit(1)
          .then((rows) => rows[0] ?? null),
      ]);
      if (!ipLimit.allowed || !slugLimit.allowed) {
        return NextResponse.json(
          { error: 'Too many requests. Please pause a moment before opening again.' },
          { status: 429, headers: NO_STORE_HEADERS }
        );
      }
      const isAuthorizedViewer = Boolean(
        linkMeta &&
          ((viewerUserId && viewerUserId === linkMeta.senderUserId) ||
            (linkMeta.accessMode !== 'PUBLIC' &&
              verifyRecipientClaimToken(slug, claimToken, linkMeta.claimedTokenHash)))
      );
      if (linkMeta && linkMeta.accessMode !== 'PUBLIC' && !isAuthorizedViewer) {
        const globalSlugLimit = await checkPersistentRateLimit(
          `rl:share_open_global:${slug.slice(0, 32)}`,
          25,
          3600
        );
        if (!globalSlugLimit.allowed) {
          return NextResponse.json(
            { error: 'Too many requests. Please pause a moment before opening again.' },
            { status: 429, headers: NO_STORE_HEADERS }
          );
        }
      }

      const deviceType = classifyDeviceType(request.headers.get('user-agent'));
      const countryCode = sanitizeTrustedGeoHeader(
        request.headers.get('cf-ipcountry') || request.headers.get('x-vercel-ip-country'),
        'country'
      );
      const city = sanitizeTrustedGeoHeader(
        request.headers.get('cf-ipcity') || request.headers.get('x-vercel-ip-city'),
        'city'
      );

      const result = await openSealedLinkAtomic(slug, {
        claimToken,
        viewerUserId,
        openInsight: {
          visitorHash: ipHash,
          deviceType,
          countryCode,
          city,
        },
      });

      if (result.status === 'missing') {
        return NextResponse.json(
          { error: 'Sealed letter not found.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      if (result.status === 'revoked') {
        return NextResponse.json(
          { error: 'This sealed letter has been withdrawn.', revoked: true },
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
      if (result.status === 'locked') {
        return NextResponse.json(
          {
            error: 'This wax seal is held until its scheduled unlock time.',
            code: 'LOCKED',
            locked: true,
            unlockAtMs: result.unlockAtMs,
            serverNowMs: result.serverNowMs,
          },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      const shouldTrackVisitor = Boolean(!result.senderPreview && result.newClaimToken);
      const shouldNotifySender = Boolean(result.response.firstOpen && !result.senderPreview);

      if (shouldTrackVisitor || shouldNotifySender) {
        const senderUserId = result.senderUserId;
        const linkId = result.linkId;
        const letterId = result.response.letterId;
        const recipientLabel = result.recipientLabel;
        const serverNowMs = result.response.serverNowMs;

        after(async () => {
          await withDbSession(async () => {
            if (shouldTrackVisitor) {
              try {
                const shouldFreeze = await recordSharedLinkVisitorAndCheckFreeze(slug, ipHash);
                if (shouldFreeze) {
                  await freezeSealedLinkAtomic(slug);
                }
              } catch (err) {
                console.error('Sealed link visitor tracking failed:', err);
              }
            }

            if (shouldNotifySender) {
              const targetText = recipientLabel ? `to ${recipientLabel}` : 'via sealed link';
              const title = 'Wax seal broken';
              const message = `Your sealed letter ${targetText} was just opened.`;
              const now = new Date(serverNowMs);

              try {
                await db.transaction(async (tx) => {
                  await tx.insert(notifications).values({
                    userId: senderUserId,
                    letterId,
                    title,
                    message,
                  });
                  await tx
                    .insert(userMailboxCounters)
                    .values({
                      userId: senderUserId,
                      unreadNotifCount: 1,
                      updatedAt: now,
                    })
                    .onConflictDoUpdate({
                      target: userMailboxCounters.userId,
                      set: {
                        unreadNotifCount: sql`${userMailboxCounters.unreadNotifCount} + 1`,
                        updatedAt: now,
                      },
                    });
                });
              } catch (err) {
                console.error('Sealed link notice write failed:', err);
              }

              if (isWebPushConfigured()) {
                try {
                  const subs = await db
                    .select({
                      id: pushSubscriptions.id,
                      endpoint: pushSubscriptions.endpoint,
                      p256dh: pushSubscriptions.p256dh,
                      auth: pushSubscriptions.auth,
                    })
                    .from(pushSubscriptions)
                    .where(eq(pushSubscriptions.userId, senderUserId));

                  const expiredIds: string[] = [];
                  await Promise.all(
                    subs.map(async (sub) => {
                      try {
                        const pushResult = await sendWebPushNotification(
                          {
                            endpoint: sub.endpoint,
                            p256dh: sub.p256dh,
                            auth: sub.auth,
                          },
                          {
                            title,
                            body: message,
                            url: '/profile/shared',
                            tag: `shared-open-${linkId}`,
                            kind: 'sealed_link_opened',
                            timestamp: serverNowMs,
                          }
                        );
                        if (pushResult.expired) {
                          expiredIds.push(sub.id);
                        }
                      } catch {}
                    })
                  );
                  if (expiredIds.length > 0) {
                    await db
                      .delete(pushSubscriptions)
                      .where(inArray(pushSubscriptions.id, expiredIds));
                  }
                } catch (err) {
                  console.error('Sealed link push dispatch failed:', err);
                }
              }
            }
          });
        });
      }

      const res = NextResponse.json(result.response, { headers: NO_STORE_HEADERS });
      if (result.newClaimToken) {
        res.cookies.set(
          SEALED_CLAIM_COOKIE_NAME,
          serializeClaimCookie(rawClaimCookie, slug, result.newClaimToken),
          getSealedClaimCookieOptions()
        );
      }
      return res;
    } catch (err) {
      console.error('Open sealed link error:', err);
      return NextResponse.json(
        { error: 'Unable to unseal this letter right now.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
