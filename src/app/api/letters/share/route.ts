import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { resolveAdminRoleForEmail } from '@/lib/admin/rbac';
import { auth } from '@/lib/auth';
import { runDispatchModeration } from '@/lib/postal/dispatch-moderation';
import { isHoldTimestampValid } from '@/lib/postal/shared-link-utils';
import { createSharedLetterLink } from '@/lib/postal/shared-links';
import { CACHE_CONTROL, PRIVATE_NO_STORE_HEADERS, getClientIp, readJsonBody, withCacheControl } from '@/lib/security/http';
import { verifyBotHeuristics, verifyTurnstileToken } from '@/lib/security/human-verify';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';
import { createSharedLetterSchema } from '@/lib/security/validation';

const NO_STORE_HEADERS = {
  ...PRIVATE_NO_STORE_HEADERS,
  'X-Robots-Tag': 'noindex, nofollow',
};

export async function POST(request: NextRequest) {
  const response = await withDbSession(async () => {
    try {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session?.user) {
        return NextResponse.json(
          { error: 'Please sign in to seal a shareable letter link.' },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }

      const userId = session.user.id;
      const isAdmin = Boolean(session.user.email && resolveAdminRoleForEmail(session.user.email));
      const rl = await checkPersistentRateLimit(
        `rl:share_create:${userId}`,
        isAdmin ? 60 : 15,
        300
      );
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Too many requests. Please pause a moment before sealing another link.' },
          { status: 429, headers: NO_STORE_HEADERS }
        );
      }

      const rawBody = await readJsonBody(request);
      if (!rawBody.ok) {
        return NextResponse.json(
          { error: rawBody.error },
          { status: rawBody.status, headers: NO_STORE_HEADERS }
        );
      }

      const parsed = createSharedLetterSchema.safeParse(rawBody.data);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        const fieldName = firstIssue?.path?.join('.') || 'payload';
        const issueMsg = firstIssue?.message || 'Invalid sealed letter payload';
        return NextResponse.json(
          { error: `Invalid ${fieldName}: ${issueMsg}` },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const input = parsed.data;
      if (process.env.NODE_ENV !== 'development') {
        const botCheck = verifyBotHeuristics({
          honeypot: input.honeypot,
          formLoadedAtMs: input.formLoadedAtMs,
        });
        if (!botCheck.ok) {
          return NextResponse.json(
            { error: 'Unable to verify human dispatch. Please compose and try again.' },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
      }

      if (process.env.NODE_ENV !== 'development' && input.turnstileToken) {
        const turnstile = await verifyTurnstileToken(input.turnstileToken, getClientIp(request));
        if (!turnstile.ok) {
          return NextResponse.json(
            { error: turnstile.error },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
      }

      let unlockAtDate: Date | null = null;
      if (input.unlockAt) {
        const parsedUnlock = new Date(input.unlockAt);
        const holdCheck = isHoldTimestampValid(parsedUnlock.getTime());
        if (!holdCheck.ok) {
          const message =
            holdCheck.reason === 'TOO_SOON'
              ? 'Hold Seal Until must be at least 5 minutes in the future.'
              : holdCheck.reason === 'TOO_FAR'
                ? 'Hold Seal Until cannot be more than 1 year ahead.'
                : 'Invalid unlock date/time.';
          return NextResponse.json(
            { error: message },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
        unlockAtDate = parsedUnlock;
      }

      const recipientLabel = input.recipientLabel.trim() || null;
      const moderation = await runDispatchModeration({
        senderName: input.senderName || session.user.name || 'Correspondent',
        recipientName: recipientLabel || 'Correspondent',
        encryptionVersion: 0,
        salutation: input.salutation,
        body: input.body,
        closing: input.closing,
      });
      if (!moderation.ok) {
        return NextResponse.json(
          { error: moderation.error },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (moderation.quarantine) {
        return NextResponse.json(
          {
            error:
              'This letter contains language flagged for safety review and cannot be published as a public sealed link.',
          },
          { status: 422, headers: NO_STORE_HEADERS }
        );
      }

      const outcome = await createSharedLetterLink({
        userId,
        fallbackName: session.user.name || 'Correspondent',
        clientDispatchId: input.clientDispatchId,
        senderName: input.senderName,
        senderCity: input.senderCity,
        recipientLabel,
        accessMode: input.accessMode,
        unlockAt: unlockAtDate,
        salutation: input.salutation.trim() || 'Dear Friend,',
        body: input.body.trim(),
        closing: input.closing.trim() || 'Yours faithfully,',
        stationery: input.stationery,
      });

      if (!outcome.ok) {
        return NextResponse.json(
          outcome.quota ? { error: outcome.error, quota: outcome.quota } : { error: outcome.error },
          { status: outcome.status, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json(outcome.data, {
        status: outcome.replayed ? 200 : 201,
        headers: NO_STORE_HEADERS,
      });
    } catch (err) {
      console.error('Create sealed link error:', err);
      return NextResponse.json(
        { error: 'Unable to seal this link right now.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
