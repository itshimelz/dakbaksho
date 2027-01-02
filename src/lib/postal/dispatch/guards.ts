import type { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';
import { runDispatchModeration } from '@/lib/postal/dispatch-moderation';
import { formatPostalEmail } from '@/lib/postal/handles';
import { hashAnonFingerprint } from '@/lib/security/crypto';
import { getClientIp, readJsonBody } from '@/lib/security/http';
import { verifyBotHeuristics, verifyTurnstileToken } from '@/lib/security/human-verify';
import { checkPersistentRateLimit, checkRateLimit } from '@/lib/security/rate-limit';
import { dispatchLetterSchema } from '@/lib/security/validation';
import type {
  DispatchErrorResult,
  DispatchInput,
  DispatchSessionUser,
} from '@/lib/postal/dispatch/types';

export async function parseDispatchInput(
  request: NextRequest
): Promise<{ ok: true; input: DispatchInput } | DispatchErrorResult> {
  const rawBody = await readJsonBody(request);
  if (!rawBody.ok) {
    return { ok: false, kind: 'error', status: rawBody.status, body: { error: rawBody.error } };
  }

  const parsed = dispatchLetterSchema.safeParse(rawBody.data);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const fieldName = firstIssue?.path?.join('.') || 'payload';
    const issueMsg = firstIssue?.message || 'Invalid letter payload';
    return {
      ok: false,
      kind: 'error',
      status: 400,
      body: { error: `Invalid ${fieldName}: ${issueMsg}`, details: parsed.error.flatten() },
    };
  }

  return { ok: true, input: parsed.data };
}

export async function moderateDispatchInput(
  input: DispatchInput
): Promise<{ ok: true; quarantine: boolean } | DispatchErrorResult> {
  const moderation = await runDispatchModeration(
    input.encryptionVersion === 0
      ? {
          senderName: input.senderName,
          recipientName: input.recipientName,
          encryptionVersion: input.encryptionVersion,
          salutation: input.salutation,
          body: input.body,
          closing: input.closing,
        }
      : {
          senderName: input.senderName,
          recipientName: input.recipientName,
          encryptionVersion: input.encryptionVersion,
        }
  );

  if (!moderation.ok) {
    return { ok: false, kind: 'error', status: 400, body: { error: moderation.error } };
  }

  return { ok: true, quarantine: moderation.quarantine };
}

export async function verifySenderGuards(params: {
  request: NextRequest;
  input: DispatchInput;
  sessionUser: DispatchSessionUser | null;
  isAnon: boolean;
  hideOrigin: boolean;
}): Promise<
  | {
      ok: true;
      anonFpHash: string | null;
      senderPostalAddress: string | null;
      senderPoBoxCode: string | null;
    }
  | DispatchErrorResult
> {
  const { request, input, sessionUser, isAnon, hideOrigin } = params;
  const ip = getClientIp(request);
  const ua = request.headers.get('user-agent') || 'unknown';
  const anonFpHash = isAnon ? hashAnonFingerprint(ip, ua) : null;

  if (!sessionUser) {
    const botCheck = verifyBotHeuristics({
      honeypot: input.honeypot,
      formLoadedAtMs: input.formLoadedAtMs,
    });
    if (!botCheck.ok) {
      return {
        ok: false,
        kind: 'error',
        status: 400,
        body: { error: 'Unable to verify human dispatch. Please compose and try again.' },
      };
    }

    const turnstile = await verifyTurnstileToken(input.turnstileToken, ip);
    if (!turnstile.ok) {
      return { ok: false, kind: 'error', status: 400, body: { error: turnstile.error } };
    }
  } else if (input.anonymous) {
    const rl = await checkPersistentRateLimit(`rl:dispatch:anon_usr:${sessionUser.id}`, 2, 900);
    if (!rl.allowed) {
      return {
        ok: false,
        kind: 'error',
        status: 429,
        body: {
          error: 'Post box temporarily busy. Please wait before posting another anonymous letter.',
        },
      };
    }
  }

  let senderPostalAddress: string | null = null;
  let senderPoBoxCode: string | null = null;

  if (!isAnon && sessionUser) {
    const rl = await checkRateLimit(`rl:dispatch:usr:${sessionUser.id}`, 10, 10 / 600);
    if (!rl.allowed) {
      return {
        ok: false,
        kind: 'error',
        status: 429,
        body: { error: 'Dispatch rate limit reached.' },
      };
    }
    const [senderRow] = await db
      .select({ handle: users.handle, poBoxCode: users.poBoxCode })
      .from(users)
      .where(eq(users.id, sessionUser.id))
      .limit(1);
    if (senderRow) {
      senderPoBoxCode = senderRow.poBoxCode;
      if (senderRow.handle) {
        senderPostalAddress = formatPostalEmail(senderRow.handle);
      }
    }
  } else if (hideOrigin) {
    const rl = await checkPersistentRateLimit(`rl:dispatch:anon_ip:${anonFpHash}`, 2, 900);
    if (!rl.allowed) {
      return {
        ok: false,
        kind: 'error',
        status: 429,
        body: {
          error: 'Post box temporarily busy. Please wait before posting another anonymous letter.',
        },
      };
    }
  } else {
    const rl = await checkPersistentRateLimit(`rl:dispatch:guest_ip:${anonFpHash}`, 5, 900);
    if (!rl.allowed) {
      return {
        ok: false,
        kind: 'error',
        status: 429,
        body: { error: 'Please wait a few minutes before posting another guest letter.' },
      };
    }
  }

  return { ok: true, anonFpHash, senderPostalAddress, senderPoBoxCode };
}
