import crypto from 'crypto';

const SIGNED_COUPON_RE = /^RC-([A-Za-z0-9_-]{24,64})\.([A-Za-z0-9_-]{16})$/;

function getCouponSecret(): string {
  const val = process.env.ANON_FINGERPRINT_SALT;
  if (val && val.length >= 16) return val;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Missing required security secret: ANON_FINGERPRINT_SALT');
  }
  return 'dev-1886-anon-salt-change-me';
}

function signPayload(payload: string): string {
  return crypto
    .createHmac('sha256', getCouponSecret())
    .update(`guest-coupon-v1:${payload}`)
    .digest('base64url')
    .slice(0, 16);
}

export function generateSignedGuestCoupon(): string {
  const payload = crypto.randomBytes(18).toString('base64url');
  const sig = signPayload(payload);
  return `RC-${payload}.${sig}`;
}

export function isServerSignedGuestCoupon(token: string): boolean {
  const trimmed = token.trim();
  const match = SIGNED_COUPON_RE.exec(trimmed);
  if (!match) return false;
  const [, payload, providedSig] = match;
  const expectedSig = signPayload(payload);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function isValidCouponFormat(token: string): boolean {
  const trimmed = token.trim();
  return trimmed.startsWith('RC-') && trimmed.length >= 12 && trimmed.length <= 128;
}
