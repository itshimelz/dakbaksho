import crypto from 'crypto';

export type BotChallengePurpose = 'signup' | 'dispatch';

export const POW_DIFFICULTY_BITS = 14;
export const MIN_SIGNUP_DWELL_MS = 1500;
export const CHALLENGE_TTL_MS = 10 * 60 * 1000;

interface ChallengePayload {
  nonce: string;
  ipHash: string;
  purpose: BotChallengePurpose;
  issuedAt: number;
  expiresAt: number;
  diff: number;
}

const BLOCKED_BOT_UA_PATTERNS = [
  /curl\//i,
  /wget\//i,
  /python-requests/i,
  /python-urllib/i,
  /scrapy/i,
  /go-http-client/i,
  /libwww-perl/i,
  /httpie\//i,
  /aiohttp\//i,
];

function getShieldSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET || process.env.GUEST_SESSION_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Missing required security secret: BETTER_AUTH_SECRET or GUEST_SESSION_SECRET');
  }
  return 'dev-1886-bot-shield-secret-change-me';
}

function hashIpForChallenge(ip: string): string {
  return crypto
    .createHmac('sha256', getShieldSecret())
    .update(`ip:${ip.trim()}`)
    .digest('hex')
    .slice(0, 24);
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', getShieldSecret())
    .update(`challenge:${encodedPayload}`)
    .digest('base64url');
}

export function isBlockedBotUserAgent(userAgent: string | null | undefined): boolean {
  const ua = userAgent?.trim() ?? '';
  if (!ua) return true;
  return BLOCKED_BOT_UA_PATTERNS.some((pattern) => pattern.test(ua));
}

export function hasLeadingZeroBits(digest: Uint8Array, bits: number): boolean {
  let remaining = bits;
  for (let i = 0; i < digest.length && remaining > 0; i++) {
    const byte = digest[i] ?? 0;
    if (remaining >= 8) {
      if (byte !== 0) return false;
      remaining -= 8;
    } else {
      const mask = 0xff << (8 - remaining);
      return (byte & mask) === 0;
    }
  }
  return remaining <= 0;
}

export function issueBotChallenge(
  ip: string,
  purpose: BotChallengePurpose,
  nowMs = Date.now()
): {
  token: string;
  nonce: string;
  difficulty: number;
  minDwellMs: number;
  expiresAt: number;
} {
  const nonce = crypto.randomBytes(16).toString('hex');
  const expiresAt = nowMs + CHALLENGE_TTL_MS;
  const payload: ChallengePayload = {
    nonce,
    ipHash: hashIpForChallenge(ip),
    purpose,
    issuedAt: nowMs,
    expiresAt,
    diff: POW_DIFFICULTY_BITS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(encoded);
  return {
    token: `${encoded}.${sig}`,
    nonce,
    difficulty: POW_DIFFICULTY_BITS,
    minDwellMs: MIN_SIGNUP_DWELL_MS,
    expiresAt,
  };
}

export type VerifyBotChallengeResult =
  | { ok: true; nonce: string }
  | {
      ok: false;
      reason:
        | 'MISSING_CHALLENGE'
        | 'MALFORMED_CHALLENGE'
        | 'INVALID_SIGNATURE'
        | 'WRONG_PURPOSE'
        | 'IP_MISMATCH'
        | 'EXPIRED'
        | 'SUBMITTED_TOO_FAST'
        | 'INVALID_POW';
      error: string;
    };

export function verifyBotChallenge(input: {
  token?: string | null;
  solution?: string | null;
  ip: string;
  expectedPurpose: BotChallengePurpose;
  nowMs?: number;
}): VerifyBotChallengeResult {
  const token = input.token?.trim() ?? '';
  const solution = input.solution?.trim() ?? '';
  if (!token || !solution) {
    return {
      ok: false,
      reason: 'MISSING_CHALLENGE',
      error: 'Human verification check is required. Please wait a moment and try again.',
    };
  }

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf('.')) {
    return {
      ok: false,
      reason: 'MALFORMED_CHALLENGE',
      error: 'Invalid verification token. Please reload and try again.',
    };
  }

  const encoded = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expectedSig = signPayload(encoded);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return {
      ok: false,
      reason: 'INVALID_SIGNATURE',
      error: 'Verification signature failed. Please reload and try again.',
    };
  }

  let payload: Partial<ChallengePayload>;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<ChallengePayload>;
  } catch {
    return {
      ok: false,
      reason: 'MALFORMED_CHALLENGE',
      error: 'Invalid verification payload. Please reload and try again.',
    };
  }

  if (
    typeof payload.nonce !== 'string' ||
    payload.nonce.length < 16 ||
    typeof payload.ipHash !== 'string' ||
    typeof payload.purpose !== 'string' ||
    typeof payload.issuedAt !== 'number' ||
    typeof payload.expiresAt !== 'number' ||
    typeof payload.diff !== 'number'
  ) {
    return {
      ok: false,
      reason: 'MALFORMED_CHALLENGE',
      error: 'Incomplete verification payload. Please reload and try again.',
    };
  }

  if (payload.purpose !== input.expectedPurpose) {
    return {
      ok: false,
      reason: 'WRONG_PURPOSE',
      error: 'Verification token does not match this action. Please retry.',
    };
  }

  const expectedIpHash = hashIpForChallenge(input.ip);
  const ipA = Buffer.from(payload.ipHash, 'utf8');
  const ipB = Buffer.from(expectedIpHash, 'utf8');
  if (ipA.length !== ipB.length || !crypto.timingSafeEqual(ipA, ipB)) {
    return {
      ok: false,
      reason: 'IP_MISMATCH',
      error: 'Your network changed during verification. Please retry.',
    };
  }

  const now = input.nowMs ?? Date.now();
  if (now > payload.expiresAt) {
    return {
      ok: false,
      reason: 'EXPIRED',
      error: 'Verification check expired. Please submit again.',
    };
  }

  if (now - payload.issuedAt < MIN_SIGNUP_DWELL_MS) {
    return {
      ok: false,
      reason: 'SUBMITTED_TOO_FAST',
      error: 'Form submitted too quickly. Please pause a moment and try again.',
    };
  }

  if (solution.length > 32) {
    return {
      ok: false,
      reason: 'INVALID_POW',
      error: 'Human verification check failed. Please retry.',
    };
  }

  const digest = crypto
    .createHash('sha256')
    .update(`${payload.nonce}:${solution}`)
    .digest();
  if (!hasLeadingZeroBits(digest, payload.diff)) {
    return {
      ok: false,
      reason: 'INVALID_POW',
      error: 'Human verification check failed. Please retry.',
    };
  }

  return { ok: true, nonce: payload.nonce };
}
