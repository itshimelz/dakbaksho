import crypto from 'crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHALLENGE_TTL_MS,
  hasLeadingZeroBits,
  isBlockedBotUserAgent,
  issueBotChallenge,
  MIN_SIGNUP_DWELL_MS,
  verifyBotChallenge,
} from './bot-shield';

function solveNonce(nonce: string, difficulty: number): string {
  for (let i = 0; i < 2_000_000; i++) {
    const digest = crypto.createHash('sha256').update(`${nonce}:${i}`).digest();
    if (hasLeadingZeroBits(digest, difficulty)) {
      return String(i);
    }
  }
  throw new Error('Failed to solve test PoW challenge');
}

test('issueBotChallenge and verifyBotChallenge accept valid PoW solution after dwell time', () => {
  const issuedAt = 1_700_000_000_000;
  const ch = issueBotChallenge('203.0.113.10', 'signup', issuedAt);
  const solution = solveNonce(ch.nonce, ch.difficulty);

  const ok = verifyBotChallenge({
    token: ch.token,
    solution,
    ip: '203.0.113.10',
    expectedPurpose: 'signup',
    nowMs: issuedAt + MIN_SIGNUP_DWELL_MS + 100,
  });
  assert.deepEqual(ok, { ok: true, nonce: ch.nonce });
});

test('verifyBotChallenge enforces dwell time, expiry, IP binding, purpose, signature, and PoW', () => {
  const issuedAt = 1_700_000_000_000;
  const ch = issueBotChallenge('203.0.113.10', 'signup', issuedAt);
  const solution = solveNonce(ch.nonce, ch.difficulty);

  const missing = verifyBotChallenge({
    token: '',
    solution: '',
    ip: '203.0.113.10',
    expectedPurpose: 'signup',
    nowMs: issuedAt + MIN_SIGNUP_DWELL_MS + 100,
  });
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.reason, 'MISSING_CHALLENGE');

  const tooFast = verifyBotChallenge({
    token: ch.token,
    solution,
    ip: '203.0.113.10',
    expectedPurpose: 'signup',
    nowMs: issuedAt + 200,
  });
  assert.equal(tooFast.ok, false);
  if (!tooFast.ok) assert.equal(tooFast.reason, 'SUBMITTED_TOO_FAST');

  const expired = verifyBotChallenge({
    token: ch.token,
    solution,
    ip: '203.0.113.10',
    expectedPurpose: 'signup',
    nowMs: issuedAt + CHALLENGE_TTL_MS + 1,
  });
  assert.equal(expired.ok, false);
  if (!expired.ok) assert.equal(expired.reason, 'EXPIRED');

  const wrongIp = verifyBotChallenge({
    token: ch.token,
    solution,
    ip: '198.51.100.22',
    expectedPurpose: 'signup',
    nowMs: issuedAt + MIN_SIGNUP_DWELL_MS + 100,
  });
  assert.equal(wrongIp.ok, false);
  if (!wrongIp.ok) assert.equal(wrongIp.reason, 'IP_MISMATCH');

  const wrongPurpose = verifyBotChallenge({
    token: ch.token,
    solution,
    ip: '203.0.113.10',
    expectedPurpose: 'dispatch',
    nowMs: issuedAt + MIN_SIGNUP_DWELL_MS + 100,
  });
  assert.equal(wrongPurpose.ok, false);
  if (!wrongPurpose.ok) assert.equal(wrongPurpose.reason, 'WRONG_PURPOSE');

  const tampered = verifyBotChallenge({
    token: `${ch.token.slice(0, -1)}x`,
    solution,
    ip: '203.0.113.10',
    expectedPurpose: 'signup',
    nowMs: issuedAt + MIN_SIGNUP_DWELL_MS + 100,
  });
  assert.equal(tampered.ok, false);
  if (!tampered.ok) assert.equal(tampered.reason, 'INVALID_SIGNATURE');

  const badPow = verifyBotChallenge({
    token: ch.token,
    solution: `${solution}99999`,
    ip: '203.0.113.10',
    expectedPurpose: 'signup',
    nowMs: issuedAt + MIN_SIGNUP_DWELL_MS + 100,
  });
  assert.equal(badPow.ok, false);
  if (!badPow.ok) assert.equal(badPow.reason, 'INVALID_POW');
});

test('isBlockedBotUserAgent blocks automated clients and allows browsers', () => {
  assert.equal(isBlockedBotUserAgent(''), true);
  assert.equal(isBlockedBotUserAgent(undefined), true);
  assert.equal(isBlockedBotUserAgent('curl/8.7.1'), true);
  assert.equal(isBlockedBotUserAgent('python-requests/2.31.0'), true);
  assert.equal(isBlockedBotUserAgent('Go-http-client/1.1'), true);
  assert.equal(
    isBlockedBotUserAgent(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36'
    ),
    false
  );
  assert.equal(
    isBlockedBotUserAgent(
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/132.0.0.0 Safari/537.36'
    ),
    false
  );
});
