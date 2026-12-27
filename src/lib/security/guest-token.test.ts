import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSignedGuestCoupon,
  isServerSignedGuestCoupon,
  isValidCouponFormat,
} from './guest-token';

test('generateSignedGuestCoupon produces tokens accepted by isServerSignedGuestCoupon', () => {
  const token = generateSignedGuestCoupon();
  assert.equal(token.startsWith('RC-'), true);
  assert.equal(isValidCouponFormat(token), true);
  assert.equal(isServerSignedGuestCoupon(token), true);
  assert.equal(isServerSignedGuestCoupon(`  ${token}  `), true);
});

test('isServerSignedGuestCoupon rejects forged, predictable, and tampered tokens', () => {
  const token = generateSignedGuestCoupon();
  const [prefix, sig] = token.split('.');
  const flippedSig = `${sig[0] === 'A' ? 'B' : 'A'}${sig.slice(1)}`;
  const flippedPayload = `${prefix.slice(0, -1)}${prefix.endsWith('A') ? 'B' : 'A'}`;

  assert.equal(isServerSignedGuestCoupon('RC-123456789012'), false);
  assert.equal(isServerSignedGuestCoupon('RC-forged-token-value-1234567890'), false);
  assert.equal(isServerSignedGuestCoupon(`${prefix}.${flippedSig}`), false);
  assert.equal(isServerSignedGuestCoupon(`${flippedPayload}.${sig}`), false);
  assert.equal(isServerSignedGuestCoupon(''), false);
});
