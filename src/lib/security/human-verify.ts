import crypto from 'crypto';

export const GUEST_SESSION_COOKIE_NAME = 'postal_guest_session';
export const MIN_HUMAN_COMPOSE_MS = 2500;

function getGuestCookieSecret(): string {
  const secret = process.env.GUEST_SESSION_SECRET || process.env.BETTER_AUTH_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Missing required security secret: GUEST_SESSION_SECRET or BETTER_AUTH_SECRET');
  }
  return 'dev-1886-guest-session-secret-change-me';
}

export function createSignedGuestSession(): {
  cookieValue: string;
  sessionHash: string;
} {
  const token = crypto.randomBytes(24).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getGuestCookieSecret())
    .update(token)
    .digest('base64url');
  const cookieValue = `${token}.${sig}`;
  return {
    cookieValue,
    sessionHash: hashGuestSessionToken(token),
  };
}

export function verifySignedGuestSession(cookieValue: string | undefined | null): {
  valid: boolean;
  sessionHash?: string;
} {
  if (!cookieValue) return { valid: false };
  const dotIdx = cookieValue.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== cookieValue.lastIndexOf('.')) {
    return { valid: false };
  }
  const token = cookieValue.slice(0, dotIdx);
  const providedSig = cookieValue.slice(dotIdx + 1);
  if (token.length < 16 || providedSig.length < 16) {
    return { valid: false };
  }
  const expectedSig = crypto
    .createHmac('sha256', getGuestCookieSecret())
    .update(token)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false };
  }
  return {
    valid: true,
    sessionHash: hashGuestSessionToken(token),
  };
}

export function hashGuestSessionToken(token: string): string {
  return crypto
    .createHmac('sha256', getGuestCookieSecret())
    .update(`guest:${token}`)
    .digest('hex');
}

export function verifyBotHeuristics(input: {
  honeypot?: string | null;
  formLoadedAtMs?: number | null;
  nowMs?: number;
}): { ok: boolean; reason?: 'HONEYPOT_TRIGGERED' | 'SUBMITTED_TOO_FAST' } {
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return { ok: false, reason: 'HONEYPOT_TRIGGERED' };
  }
  if (typeof input.formLoadedAtMs === 'number' && Number.isFinite(input.formLoadedAtMs)) {
    const now = input.nowMs ?? Date.now();
    const elapsed = now - input.formLoadedAtMs;
    if (elapsed >= 0 && elapsed < MIN_HUMAN_COMPOSE_MS) {
      return { ok: false, reason: 'SUBMITTED_TOO_FAST' };
    }
  }
  return { ok: true };
}

export async function verifyTurnstileToken(
  token: string | undefined | null,
  remoteIp: string
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    return { ok: true, skipped: true };
  }
  if (!token || token.trim().length < 10) {
    return { ok: false, error: 'Human verification check is required.' };
  }

  try {
    const body = new URLSearchParams({
      secret,
      response: token.trim(),
      remoteip: remoteIp,
    });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) {
      return { ok: false, error: 'Verification service temporarily unavailable.' };
    }
    const data = (await res.json()) as { success?: boolean; hostname?: string };
    if (!data.success) {
      return { ok: false, error: 'Human verification failed. Please retry.' };
    }
    if (process.env.NODE_ENV === 'production' && data.hostname) {
      const configured = (process.env.TURNSTILE_ALLOWED_HOSTNAMES || '')
        .split(/[\s,;]+/)
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean);
      const allowedHosts = new Set(
        configured.length > 0 ? configured : ['dakbaksho.org', 'www.dakbaksho.org']
      );
      if (!allowedHosts.has(data.hostname.toLowerCase())) {
        return { ok: false, error: 'Human verification failed host check. Please retry.' };
      }
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Unable to verify human check.' };
  }
}
