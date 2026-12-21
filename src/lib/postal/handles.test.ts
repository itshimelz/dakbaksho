import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalizeHandle,
  formatPostalEmail,
  getPostalEmailCandidates,
  isDisposableEmail,
  normalizeHandleInput,
  parsePostalAddress,
  POSTAL_EMAIL_DOMAIN,
  validateHandle,
} from './handles';
import {
  createSignedGuestSession,
  verifyBotHeuristics,
  verifySignedGuestSession,
} from '../security/human-verify';

test('normalizeHandleInput and canonicalizeHandle collapse punctuation and domain consistently', () => {
  assert.equal(normalizeHandleInput('  @Rahat.Himel  '), 'rahat.himel');
  assert.equal(normalizeHandleInput(`Rahat_Himel@${POSTAL_EMAIL_DOMAIN}`), 'rahat_himel');
  assert.equal(canonicalizeHandle('rahat.himel'), 'rahathimel');
  assert.equal(canonicalizeHandle('rahat_himel'), 'rahathimel');
  assert.equal(canonicalizeHandle('rahat-himel'), 'rahathimel');
  assert.equal(formatPostalEmail('Clara.Vance'), `clara.vance@${POSTAL_EMAIL_DOMAIN}`);
  assert.deepEqual(getPostalEmailCandidates('Clara.Vance@1886post.org'), [
    `clara.vance@${POSTAL_EMAIL_DOMAIN}`,
    'clara.vance@1886post.org',
  ]);
});

test('validateHandle enforces ASCII syntax, reserved names, PO Box collisions, and guest length floor', () => {
  assert.equal(validateHandle('clara.vance').valid, true);
  assert.equal(validateHandle('sam', { isGuest: false }).valid, true);
  assert.equal(validateHandle('sam', { isGuest: true }).code, 'TOO_SHORT_FOR_GUEST');
  assert.equal(validateHandle('clara', { isGuest: true }).valid, true);

  assert.equal(validateHandle('postmaster').code, 'RESERVED_HANDLE');
  assert.equal(validateHandle('no.reply').code, 'RESERVED_HANDLE');
  assert.equal(validateHandle('1886post').code, 'RESERVED_HANDLE');
  assert.equal(validateHandle('dakbaksho').code, 'RESERVED_HANDLE');
  assert.equal(validateHandle('admin').code, 'RESERVED_HANDLE');
  assert.equal(validateHandle('po-dac-1886').code, 'PO_BOX_COLLISION');
  assert.equal(validateHandle('BD-1000-8842A').code, 'PO_BOX_COLLISION');

  assert.equal(validateHandle('rahat..himel').code, 'INVALID_FORMAT');
  assert.equal(validateHandle('.rahat').code, 'INVALID_FORMAT');
  assert.equal(validateHandle('rahat+tag').code, 'INVALID_FORMAT');
  assert.equal(validateHandle('rаhat').code, 'INVALID_FORMAT');
});

test('parsePostalAddress distinguishes @dakbaksho.org, PO Box, external email, and invalid input', () => {
  const internal = parsePostalAddress(`Clara.Vance@${POSTAL_EMAIL_DOMAIN}`);
  assert.equal(internal.kind, 'postal_email');
  if (internal.kind === 'postal_email') {
    assert.equal(internal.handle, 'clara.vance');
    assert.equal(internal.canonical, 'claravance');
  }

  const legacy = parsePostalAddress('Clara.Vance@1886post.org');
  assert.equal(legacy.kind, 'postal_email');
  if (legacy.kind === 'postal_email') {
    assert.equal(legacy.handle, 'clara.vance');
    assert.equal(legacy.address, `clara.vance@${POSTAL_EMAIL_DOMAIN}`);
  }

  const shorthand = parsePostalAddress('@elena.croft');
  assert.equal(shorthand.kind, 'postal_email');
  if (shorthand.kind === 'postal_email') {
    assert.equal(shorthand.address, `elena.croft@${POSTAL_EMAIL_DOMAIN}`);
  }

  const poBox = parsePostalAddress('bd-1000-8842a');
  assert.equal(poBox.kind, 'po_box');
  if (poBox.kind === 'po_box') {
    assert.equal(poBox.code, 'BD-1000-8842A');
  }

  const ext = parsePostalAddress('friend@gmail.com');
  assert.equal(ext.kind, 'external_email');

  const bad = parsePostalAddress(`bad..handle@${POSTAL_EMAIL_DOMAIN}`);
  assert.equal(bad.kind, 'invalid');
});

test('isDisposableEmail flags throwaway domains and allows real email providers', () => {
  assert.equal(isDisposableEmail('bot@mailinator.com'), true);
  assert.equal(isDisposableEmail('temp@10minutemail.com'), true);
  assert.equal(isDisposableEmail('user@yopmail.com'), true);
  assert.equal(isDisposableEmail('rahat@gmail.com'), false);
  assert.equal(isDisposableEmail('reader@proton.me'), false);
});

test('signed guest session cookies and bot heuristics verify integrity and reject tampering', () => {
  const { cookieValue, sessionHash } = createSignedGuestSession();
  const ok = verifySignedGuestSession(cookieValue);
  assert.equal(ok.valid, true);
  assert.equal(ok.sessionHash, sessionHash);

  const tampered = `${cookieValue.slice(0, -2)}AA`;
  assert.equal(verifySignedGuestSession(tampered).valid, false);
  assert.equal(verifySignedGuestSession('unsigned-garbage').valid, false);

  assert.equal(verifyBotHeuristics({ honeypot: 'spam-bot' }).ok, false);
  assert.equal(
    verifyBotHeuristics({ honeypot: '', formLoadedAtMs: 10_000, nowMs: 10_500 }).ok,
    false
  );
  assert.equal(
    verifyBotHeuristics({ honeypot: '', formLoadedAtMs: 10_000, nowMs: 15_000 }).ok,
    true
  );
});
