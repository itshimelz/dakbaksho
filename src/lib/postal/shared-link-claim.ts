import crypto from 'crypto';
import { isValidShareSlug } from '@/lib/postal/shared-link-utils';

export const SEALED_CLAIM_COOKIE_NAME = 'dakbaksho_sealed_claims';
const MAX_STORED_CLAIMS = 12;
const CLAIM_TOKEN_REGEX = /^[A-Za-z0-9_-]{32,64}$/;
const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;

function getClaimSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET || process.env.GUEST_SESSION_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Missing required security secret: BETTER_AUTH_SECRET or GUEST_SESSION_SECRET');
  }
  return 'dev-1886-sealed-claim-secret-change-me';
}

export function generateRecipientClaimToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashRecipientClaimToken(slug: string, token: string): string {
  return crypto
    .createHmac('sha256', getClaimSecret())
    .update(`sealed-claim:${slug}:${token}`)
    .digest('hex');
}

export function verifyRecipientClaimToken(
  slug: string,
  token: string | null | undefined,
  expectedHash: string | null | undefined
): boolean {
  if (!isValidShareSlug(slug)) return false;
  if (!token || !CLAIM_TOKEN_REGEX.test(token)) return false;
  if (!expectedHash || !SHA256_HEX_REGEX.test(expectedHash)) return false;

  const computedHash = hashRecipientClaimToken(slug, token);
  const a = Buffer.from(computedHash, 'utf8');
  const b = Buffer.from(expectedHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function parseClaimCookie(raw: string | null | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!raw) return map;

  const entries = raw.split(',');
  for (const entry of entries) {
    const sep = entry.indexOf(':');
    if (sep <= 0) continue;
    const slug = entry.slice(0, sep).trim();
    const token = entry.slice(sep + 1).trim();
    if (!isValidShareSlug(slug) || !CLAIM_TOKEN_REGEX.test(token)) continue;
    map.delete(slug);
    map.set(slug, token);
  }
  return map;
}

export function getClaimTokenForSlug(
  rawCookie: string | null | undefined,
  slug: string
): string | null {
  if (!isValidShareSlug(slug)) return null;
  const map = parseClaimCookie(rawCookie);
  return map.get(slug) ?? null;
}

export function serializeClaimCookie(
  existingCookie: string | null | undefined,
  slug: string,
  token: string
): string {
  const map = parseClaimCookie(existingCookie);
  if (isValidShareSlug(slug) && CLAIM_TOKEN_REGEX.test(token)) {
    map.delete(slug);
    map.set(slug, token);
  }
  while (map.size > MAX_STORED_CLAIMS) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
  return Array.from(map.entries(), ([k, v]) => `${k}:${v}`).join(',');
}

export function getSealedClaimCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  };
}
