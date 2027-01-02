import { NextRequest, NextResponse } from 'next/server';
import { toNextJsHandler } from 'better-auth/next-js';
import { withDbSession } from '@/db';
import { auth } from '@/lib/auth';
import { isBlockedBotUserAgent, verifyBotChallenge } from '@/lib/security/bot-shield';
import { hashAnonFingerprint, hashEmailLookup } from '@/lib/security/crypto';
import { getEmailControlSettings } from '@/lib/email/controls';
import {
  describeEmailBlockReason,
  isBlockedTestOrDisposableEmail,
  normalizeCanonicalEmail,
} from '@/lib/security/email-policy';
import { CACHE_CONTROL, getClientIp, withCacheControl } from '@/lib/security/http';
import { verifyTurnstileToken } from '@/lib/security/human-verify';
import { checkPersistentRateLimit, consumeReplayNonce } from '@/lib/security/rate-limit';

const handler = toNextJsHandler(auth);

export async function GET(request: NextRequest) {
  return withCacheControl(await withDbSession(() => handler.GET(request)), CACHE_CONTROL.privateNoStore);
}

export async function POST(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
    const pathname = request.nextUrl.pathname;
    const ip = getClientIp(request);
    const ua = request.headers.get('user-agent');
    const ipHash = hashAnonFingerprint(ip, 'auth');

    const contentType = (request.headers.get('content-type') || '').toLowerCase();
    const isJsonSensitiveAuthPath =
      pathname.endsWith('/sign-up/email') ||
      pathname.endsWith('/sign-in/email') ||
      pathname.endsWith('/request-password-reset') ||
      pathname.endsWith('/send-verification-email') ||
      pathname.endsWith('/reset-password') ||
      pathname.endsWith('/change-password');

    if (isJsonSensitiveAuthPath && !contentType.includes('application/json')) {
      return NextResponse.json(
        { message: 'Content-Type must be application/json.' },
        { status: 415 }
      );
    }

    if (pathname.endsWith('/reset-password') || pathname.endsWith('/change-password')) {
      const action = pathname.endsWith('/reset-password') ? 'reset_pw' : 'change_pw';
      const rl = await checkPersistentRateLimit(`rl:auth:${action}:ip:${ipHash}`, 10, 900);
      if (!rl.allowed) {
        return NextResponse.json(
          { message: 'Too many password update attempts. Please wait a few minutes and try again.' },
          {
            status: 429,
            headers: { 'Retry-After': String(Math.max(1, rl.retryAfterSec)) },
          }
        );
      }
    }

    if (pathname.endsWith('/sign-up/email')) {
      if (isBlockedBotUserAgent(ua)) {
        return NextResponse.json(
          { message: 'Automated registrations are not permitted.' },
          { status: 403 }
        );
      }

      const honeypot = request.headers.get('x-postal-hp') ?? '';
      if (honeypot.trim().length > 0) {
        return NextResponse.json(
          { message: 'Human verification failed. Please reload and try again.' },
          { status: 400 }
        );
      }

      const challengeCheck = verifyBotChallenge({
        token: request.headers.get('x-postal-challenge'),
        solution: request.headers.get('x-postal-solution'),
        ip,
        expectedPurpose: 'signup',
      });
      if (!challengeCheck.ok) {
        return NextResponse.json({ message: challengeCheck.error }, { status: 400 });
      }

      const nonceFresh = await consumeReplayNonce(challengeCheck.nonce, 660);
      if (!nonceFresh) {
        return NextResponse.json(
          { message: 'Verification token already used. Please try again.' },
          { status: 400 }
        );
      }

      const turnstile = await verifyTurnstileToken(request.headers.get('x-turnstile-token'), ip);
      if (!turnstile.ok) {
        return NextResponse.json(
          { message: turnstile.error || 'Human verification failed.' },
          { status: 400 }
        );
      }

      const [hourRl, dayRl] = await Promise.all([
        checkPersistentRateLimit(`rl:auth:signup:ip_1h:${ipHash}`, 3, 3600),
        checkPersistentRateLimit(`rl:auth:signup:ip_24h:${ipHash}`, 6, 86400),
      ]);
      if (!hourRl.allowed || !dayRl.allowed) {
        const retryAfter = Math.max(hourRl.allowed ? 0 : hourRl.retryAfterSec, dayRl.allowed ? 0 : dayRl.retryAfterSec);
        return NextResponse.json(
          {
            message:
              'Too many account registrations from this network. Please wait before trying again.',
          },
          {
            status: 429,
            headers: { 'Retry-After': String(Math.max(1, retryAfter)) },
          }
        );
      }

      const peek = (await request.clone().json().catch(() => null)) as { email?: unknown } | null;
      if (peek && typeof peek.email === 'string') {
        const settings = await getEmailControlSettings();
        const policy = isBlockedTestOrDisposableEmail(peek.email, settings.blockedDomains);
        if (policy.blocked) {
          return NextResponse.json(
            { message: describeEmailBlockReason(policy.reason) },
            { status: 400 }
          );
        }
        const canonical = normalizeCanonicalEmail(peek.email);
        const canonicalHash = hashEmailLookup(canonical);
        const aliasRl = await checkPersistentRateLimit(
          `rl:auth:signup:alias_24h:${canonicalHash}`,
          2,
          86400
        );
        if (!aliasRl.allowed) {
          return NextResponse.json(
            {
              message:
                'Too many registration attempts for this email address. Please wait before trying again.',
            },
            {
              status: 429,
              headers: { 'Retry-After': String(Math.max(1, aliasRl.retryAfterSec)) },
            }
          );
        }
      }
    }

    if (
      pathname.endsWith('/request-password-reset') ||
      pathname.endsWith('/send-verification-email')
    ) {
      const purpose = pathname.endsWith('/request-password-reset') ? 'reset' : 'verify';
      const settings = await getEmailControlSettings();
      const ipRl = await checkPersistentRateLimit(
        `rl:auth:${purpose}:ip_1h:${ipHash}`,
        settings.hourlyPerIpCap,
        3600
      );
      if (!ipRl.allowed) {
        return NextResponse.json(
          { message: 'Too many email requests from this network. Please try again later.' },
          {
            status: 429,
            headers: { 'Retry-After': String(Math.max(1, ipRl.retryAfterSec)) },
          }
        );
      }

      const peek = (await request.clone().json().catch(() => null)) as { email?: unknown } | null;
      if (peek && typeof peek.email === 'string' && peek.email.trim().length > 0) {
        const policy = isBlockedTestOrDisposableEmail(peek.email, settings.blockedDomains);
        if (policy.blocked) {
          if (purpose === 'reset') {
            return NextResponse.json({
              status: true,
              message: 'If an account exists with this email, a reset link has been sent.',
            });
          }
          return NextResponse.json(
            { message: describeEmailBlockReason(policy.reason) },
            { status: 400 }
          );
        }

        const canonicalHash = hashEmailLookup(normalizeCanonicalEmail(peek.email));
        const emailHourRl = await checkPersistentRateLimit(
          `rl:auth:${purpose}:email_1h:${canonicalHash}`,
          settings.hourlyPerEmailCap,
          3600
        );
        if (!emailHourRl.allowed) {
          return NextResponse.json(
            { message: 'Too many requests for this email address. Please try again later.' },
            {
              status: 429,
              headers: { 'Retry-After': String(Math.max(1, emailHourRl.retryAfterSec)) },
            }
          );
        }
      }
    }

    if (pathname.endsWith('/sign-in/email')) {
      const ipRl = await checkPersistentRateLimit(`rl:auth:signin:ip:${ipHash}`, 12, 900);
      if (!ipRl.allowed) {
        return NextResponse.json(
          { message: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
          {
            status: 429,
            headers: { 'Retry-After': String(Math.max(1, ipRl.retryAfterSec)) },
          }
        );
      }

      const peek = (await request.clone().json().catch(() => null)) as { email?: unknown } | null;
      if (peek && typeof peek.email === 'string' && peek.email.trim().length > 0) {
        const emailHash = hashEmailLookup(peek.email.trim().toLowerCase());
        const emailRl = await checkPersistentRateLimit(
          `rl:auth:signin:email:${emailHash}`,
          6,
          900
        );
        if (!emailRl.allowed) {
          return NextResponse.json(
            { message: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
            {
              status: 429,
              headers: { 'Retry-After': String(Math.max(1, emailRl.retryAfterSec)) },
            }
          );
        }
      }
    }

    return handler.POST(request);
  }), CACHE_CONTROL.privateNoStore);
}
