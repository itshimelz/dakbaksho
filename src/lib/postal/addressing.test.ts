import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCanonicalPoBoxCode,
  canRecallLetter,
  evaluateReceivingDecision,
  isAcceptedPoBoxCode,
  isCanonicalPoBoxCode,
  isValidEmailAddress,
  normalizePoBoxCode,
  RECALL_WINDOW_MS,
  sanitizeLetterForClient,
} from './addressing';

test('buildCanonicalPoBoxCode generates deterministic city-based PO Box codes', () => {
  const entropy = new Uint8Array([0, 1, 2, 3, 4]);
  const dhaka = buildCanonicalPoBoxCode('dhaka', entropy);
  const london = buildCanonicalPoBoxCode('london', entropy);
  const kolkata = buildCanonicalPoBoxCode('kolkata', entropy);

  assert.equal(dhaka, 'BD-1000-23456');
  assert.equal(london, 'GB-EC1A-23456');
  assert.equal(kolkata, 'IN-700001-23456');
  assert.equal(isCanonicalPoBoxCode(dhaka), true);
  assert.equal(isCanonicalPoBoxCode(london), true);
  assert.equal(isCanonicalPoBoxCode(kolkata), true);
});

test('normalizePoBoxCode and validators accept canonical and legacy codes only', () => {
  assert.equal(normalizePoBoxCode('  bd 1000_8842a '), 'BD-1000-8842A');
  assert.equal(isCanonicalPoBoxCode('bd-1000-8842a'), true);
  assert.equal(isAcceptedPoBoxCode('PO-DAC-1886'), true);
  assert.equal(isCanonicalPoBoxCode('PO-DAC-1886'), false);
  assert.equal(isAcceptedPoBoxCode('BD-1000-0O1IL'), false);
  assert.equal(isAcceptedPoBoxCode('not-a-code'), false);
});

test('isValidEmailAddress validates email format and rejects malformed values', () => {
  assert.equal(isValidEmailAddress('clara@1886post.org'), true);
  assert.equal(isValidEmailAddress('bad-email'), false);
  assert.equal(isValidEmailAddress('a@b'), false);
});

test('evaluateReceivingDecision blocks self-sending and silently quarantines blocked senders', () => {
  const selfRes = evaluateReceivingDecision({
    isAnon: false,
    isSelf: true,
    isBlocked: false,
    isContact: true,
    policy: 'EVERYONE',
    allowAnonymousMail: true,
    withinAnonCap: true,
  });
  assert.equal(selfRes.outcome, 'REJECT');
  assert.equal(selfRes.reason, 'SELF_SEND_FORBIDDEN');
  assert.equal(selfRes.httpStatus, 400);

  const blockedAuth = evaluateReceivingDecision({
    isAnon: false,
    isSelf: false,
    isBlocked: true,
    isContact: true,
    policy: 'EVERYONE',
    allowAnonymousMail: true,
    withinAnonCap: true,
  });
  assert.equal(blockedAuth.outcome, 'QUARANTINE');
  assert.equal(blockedAuth.deliveryState, 'QUARANTINED');
  assert.equal(blockedAuth.reason, 'SENDER_BLOCKED');

  const blockedAnon = evaluateReceivingDecision({
    isAnon: true,
    isSelf: false,
    isBlocked: true,
    isContact: false,
    policy: 'EVERYONE',
    allowAnonymousMail: true,
    withinAnonCap: true,
  });
  assert.equal(blockedAnon.outcome, 'QUARANTINE');
  assert.equal(blockedAnon.reason, 'SENDER_BLOCKED');
});

test('evaluateReceivingDecision enforces REGISTERED_ONLY, CONTACTS_ONLY, PAUSED, and anon caps', () => {
  const pausedAuth = evaluateReceivingDecision({
    isAnon: false,
    isSelf: false,
    isBlocked: false,
    isContact: true,
    policy: 'PAUSED',
    allowAnonymousMail: true,
    withinAnonCap: true,
  });
  assert.equal(pausedAuth.outcome, 'REJECT');
  assert.equal(pausedAuth.httpStatus, 403);

  const pausedAnon = evaluateReceivingDecision({
    isAnon: true,
    isSelf: false,
    isBlocked: false,
    isContact: false,
    policy: 'PAUSED',
    allowAnonymousMail: true,
    withinAnonCap: true,
  });
  assert.equal(pausedAnon.outcome, 'QUARANTINE');

  const regOnlyAnon = evaluateReceivingDecision({
    isAnon: true,
    isSelf: false,
    isBlocked: false,
    isContact: false,
    policy: 'REGISTERED_ONLY',
    allowAnonymousMail: true,
    withinAnonCap: true,
  });
  assert.equal(regOnlyAnon.outcome, 'QUARANTINE');
  assert.equal(regOnlyAnon.reason, 'ANONYMOUS_DISALLOWED');

  const contactsOnlyStranger = evaluateReceivingDecision({
    isAnon: false,
    isSelf: false,
    isBlocked: false,
    isContact: false,
    policy: 'CONTACTS_ONLY',
    allowAnonymousMail: true,
    withinAnonCap: true,
  });
  assert.equal(contactsOnlyStranger.outcome, 'QUARANTINE');
  assert.equal(contactsOnlyStranger.reason, 'NOT_IN_CONTACTS');

  const contactsOnlyFriend = evaluateReceivingDecision({
    isAnon: false,
    isSelf: false,
    isBlocked: false,
    isContact: true,
    policy: 'CONTACTS_ONLY',
    allowAnonymousMail: false,
    withinAnonCap: false,
  });
  assert.equal(contactsOnlyFriend.outcome, 'ACCEPT');
  assert.equal(contactsOnlyFriend.deliveryState, 'QUEUED');

  const anonCapExceeded = evaluateReceivingDecision({
    isAnon: true,
    isSelf: false,
    isBlocked: false,
    isContact: false,
    policy: 'EVERYONE',
    allowAnonymousMail: true,
    withinAnonCap: false,
  });
  assert.equal(anonCapExceeded.outcome, 'QUARANTINE');
  assert.equal(anonCapExceeded.reason, 'ANON_CAP_EXCEEDED');
});

test('canRecallLetter permits recall only during the 5-minute QUEUED window', () => {
  const sent = 1_700_000_000_000;
  assert.equal(canRecallLetter(sent, sent + 60_000, 'QUEUED'), true);
  assert.equal(canRecallLetter(sent, sent + RECALL_WINDOW_MS + 1, 'QUEUED'), false);
  assert.equal(canRecallLetter(sent, sent + 30_000, 'IN_TRANSIT'), false);
});

test('sanitizeLetterForClient strips sensitive fingerprint and lookup hashes', () => {
  const clean = sanitizeLetterForClient({
    letterId: 'abc',
    senderDisplayName: 'Arundhati Sen',
    senderAnonFpHash: 'secret-fp-hash',
    anonReplyTokenHash: 'secret-reply-hash',
    recipientEmailHash: 'secret-email-hash',
    deliveryState: 'OPENED',
  });

  assert.equal(clean.letterId, 'abc');
  assert.equal(clean.senderDisplayName, 'Arundhati Sen');
  assert.equal('senderAnonFpHash' in clean, false);
  assert.equal('anonReplyTokenHash' in clean, false);
  assert.equal('recipientEmailHash' in clean, false);
});

test('sanitizeLetterForClient scrubs sender identity on anonymous letters', () => {
  const clean = sanitizeLetterForClient({
    letterId: 'anon-1',
    senderType: 'ANONYMOUS',
    senderUserId: 'usr_secret',
    senderPostalAddress: 'secret@1886post.org',
    senderDisplayName: '   ',
    senderGuestSessionHash: 'guest-hash',
    senderAnonFpHash: 'fp-hash',
  });

  assert.equal(clean.senderUserId, null);
  assert.equal(clean.senderPostalAddress, null);
  assert.equal(clean.senderDisplayName, 'An Anonymous Correspondent');
  assert.equal('senderGuestSessionHash' in clean, false);
  assert.equal('senderAnonFpHash' in clean, false);

  const withAlias = sanitizeLetterForClient({
    letterId: 'anon-2',
    senderType: 'ANONYMOUS',
    senderUserId: 'usr_secret',
    senderPostalAddress: 'secret@1886post.org',
    senderDisplayName: 'A Midnight Reader',
  });
  assert.equal(withAlias.senderUserId, null);
  assert.equal(withAlias.senderPostalAddress, null);
  assert.equal(withAlias.senderDisplayName, 'A Midnight Reader');
});
