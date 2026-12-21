import { NextRequest, NextResponse } from 'next/server';
import { and, eq, gt } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { postalHandles, users } from '@/db/schema';
import { auth } from '@/lib/auth';
import { formatPostalEmail } from '@/lib/postal/handles';
import { claimPermanentHandle, promoteGuestHandleToUser } from '@/lib/postal/handle-registry';
import { getClientIp, readJsonBody } from '@/lib/security/http';
import {
  GUEST_SESSION_COOKIE_NAME,
  verifySignedGuestSession,
  verifyTurnstileToken,
} from '@/lib/security/human-verify';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { claimHandleSchema } from '@/lib/security/validation';

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    const guestCookie = request.cookies.get(GUEST_SESSION_COOKIE_NAME)?.value;
    const guestSession = verifySignedGuestSession(guestCookie);

    if (session?.user) {
      const [row] = await db
        .select({ handle: users.handle })
        .from(users)
        .where(eq(users.id, session.user.id))
        .limit(1);

      if (row?.handle) {
        return NextResponse.json({
          mode: 'permanent',
          handle: row.handle,
          postalEmail: formatPostalEmail(row.handle),
          immutable: true,
        });
      }

      if (guestSession.valid && guestSession.sessionHash) {
        const promoted = await promoteGuestHandleToUser(session.user.id, guestSession.sessionHash);
        if (promoted.promoted && promoted.handle && promoted.postalEmail) {
          const res = NextResponse.json({
            mode: 'permanent',
            handle: promoted.handle,
            postalEmail: promoted.postalEmail,
            immutable: true,
            promotedFromGuest: true,
          });
          res.cookies.delete(GUEST_SESSION_COOKIE_NAME);
          return res;
        }
      }

      return NextResponse.json({ mode: 'unclaimed', handle: null, postalEmail: null, immutable: false });
    }

    if (guestSession.valid && guestSession.sessionHash) {
      const [held] = await db
        .select({
          handle: postalHandles.handle,
          expiresAt: postalHandles.expiresAt,
        })
        .from(postalHandles)
        .where(
          and(
            eq(postalHandles.guestSessionHash, guestSession.sessionHash),
            eq(postalHandles.kind, 'PROVISIONAL'),
            gt(postalHandles.expiresAt, new Date())
          )
        )
        .limit(1);

      if (held) {
        return NextResponse.json({
          mode: 'provisional',
          handle: held.handle,
          postalEmail: formatPostalEmail(held.handle),
          expiresAt: held.expiresAt?.toISOString() ?? null,
          immutable: false,
        });
      }
    }

    return NextResponse.json({ mode: 'none', handle: null, postalEmail: null, immutable: false });
  });
}

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Sign in to permanently lock a @dakbaksho.org address.' },
        { status: 401 }
      );
    }

    const rl = await checkRateLimit(`rl:handle:claim:${session.user.id}`, 6, 6 / 600);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many handle claim attempts. Please wait.' }, { status: 429 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = claimHandleSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid handle payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const ip = getClientIp(request);
    const turnstile = await verifyTurnstileToken(parsed.data.turnstileToken, ip);
    if (!turnstile.ok) {
      return NextResponse.json({ error: turnstile.error }, { status: 400 });
    }

    const guestCookie = request.cookies.get(GUEST_SESSION_COOKIE_NAME)?.value;
    const guestSession = verifySignedGuestSession(guestCookie);

    const result = await claimPermanentHandle(
      session.user.id,
      parsed.data.handle,
      guestSession.valid ? guestSession.sessionHash : null
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, code: result.code },
        { status: result.status }
      );
    }

    const res = NextResponse.json({
      ok: true,
      handle: result.handle,
      postalEmail: result.postalEmail,
      immutable: true,
    });
    if (guestSession.valid) {
      res.cookies.delete(GUEST_SESSION_COOKIE_NAME);
    }
    return res;
  });
}
