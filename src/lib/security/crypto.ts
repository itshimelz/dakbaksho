import crypto from 'crypto';
import { generateSignedGuestCoupon } from './guest-token';

function getEnvSecret(key: string, devFallback: string): string {
  const val = process.env[key];
  if (val && val.length >= 16) return val;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`Missing required security secret: ${key}`);
  }
  return devFallback;
}

export function hashEmailLookup(email: string): string {
  const pepper = getEnvSecret('EMAIL_LOOKUP_HMAC_PEPPER', 'dev-1886-email-pepper-change-me');
  return crypto
    .createHmac('sha256', pepper)
    .update(email.trim().toLowerCase())
    .digest('hex');
}

export function hashAnonFingerprint(ip: string, userAgent: string): string {
  const salt = getEnvSecret('ANON_FINGERPRINT_SALT', 'dev-1886-anon-salt-change-me');
  return crypto
    .createHmac('sha256', salt)
    .update(`${ip.trim()}|${userAgent.slice(0, 120)}`)
    .digest('hex');
}

export function generatePoBoxCode(countryCode = 'BD', postCode = '1000'): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(5);
  let suffix = '';
  for (let i = 0; i < 5; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `${countryCode.toUpperCase()}-${postCode.replace(/[^A-Z0-9]/gi, '').slice(0, 5)}-${suffix}`;
}

export function generateAnonReplyCoupon(): string {
  return generateSignedGuestCoupon();
}

export function hashAnonReplyToken(token: string): string {
  const salt = getEnvSecret('ANON_FINGERPRINT_SALT', 'dev-1886-anon-salt-change-me');
  return crypto
    .createHmac('sha256', salt)
    .update(`reply-coupon:${token.trim()}`)
    .digest('hex');
}

export async function constantTimePadding(startMs: number, minDurationMs = 140): Promise<void> {
  const elapsed = Date.now() - startMs;
  if (elapsed < minDurationMs) {
    await new Promise((r) => setTimeout(r, minDurationMs - elapsed));
  }
}
