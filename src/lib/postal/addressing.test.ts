import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getFormatCommandFromKeyEvent,
  inlineMarkupToSafeHtml,
  parseInlineFormat,
  stripInlineFormat,
} from '@/lib/postal/inline-format';
import {
  buildCanonicalPoBoxCode,
  canRecallLetter,
  CONTACT_DECLINED_COOLDOWN_MS,
  evaluateReceivingDecision,
  formatBlockedSenderForClient,
  formatCooldownRemaining,
  formatRecalledRemaining,
  isAcceptedPoBoxCode,
  isCanonicalPoBoxCode,
  isDestinationHidden,
  isOriginHidden,
  resolveSafeCitySlug,
  isRecalledWithinRetention,
  isValidEmailAddress,
  normalizePoBoxCode,
  RECALLED_RETENTION_MS,
  RECALL_WINDOW_MS,
  resolveVisibleCorrespondentName,
  sanitizeLetterForClient,
  UNDISCLOSED_ORIGIN_SLUG,
} from './addressing';
import { hasLetterArrived, letterBuckets, pruneExpiredRecalled } from './desk-state';
import { mapServerLetterToRecord, type ServerLetterRow } from './server-letter';
import {
  calculate1886Transit,
  computeTransitProgress,
  format1886Date,
  format1886ShortDate,
  formatMonogram,
  formatPostalDateTime,
  formatRemainingMs,
  getInitials,
  paginateLetterText,
} from './transit';
import { CITIES, findNearestCityByCoords } from '../constants/cities';
import {
  isSameStationeryTheme,
  PAPER_MAP,
  pickRandomStationery,
} from '../constants/stationery';
import { dispatchLetterSchema, stationerySpecSchema } from '../security/validation';
import { pickPostcardVariant } from './postcard-variants';
import type { LetterRecord } from '@/types/postal';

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
  assert.equal(isValidEmailAddress('clara@dakbaksho.org'), true);
  assert.equal(isValidEmailAddress('bad-email'), false);
  assert.equal(isValidEmailAddress('a@b'), false);
});

test('evaluateReceivingDecision blocks self-sending and silently drops blocked senders', () => {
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
  assert.equal(blockedAuth.outcome, 'SILENT_DROP');
  assert.equal(blockedAuth.httpStatus, 202);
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
  assert.equal(blockedAnon.outcome, 'SILENT_DROP');
  assert.equal(blockedAnon.httpStatus, 202);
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
  assert.equal(pausedAnon.outcome, 'SILENT_DROP');
  assert.equal(pausedAnon.httpStatus, 202);
  assert.equal(pausedAnon.reason, 'MAILBOX_PAUSED');

  const regOnlyAnon = evaluateReceivingDecision({
    isAnon: true,
    isSelf: false,
    isBlocked: false,
    isContact: false,
    policy: 'REGISTERED_ONLY',
    allowAnonymousMail: true,
    withinAnonCap: true,
  });
  assert.equal(regOnlyAnon.outcome, 'SILENT_DROP');
  assert.equal(regOnlyAnon.httpStatus, 202);
  assert.equal(regOnlyAnon.reason, 'ANONYMOUS_DISALLOWED');

  const contactsOnlyAnon = evaluateReceivingDecision({
    isAnon: true,
    isSelf: false,
    isBlocked: false,
    isContact: false,
    policy: 'CONTACTS_ONLY',
    allowAnonymousMail: true,
    withinAnonCap: true,
  });
  assert.equal(contactsOnlyAnon.outcome, 'SILENT_DROP');
  assert.equal(contactsOnlyAnon.reason, 'ANONYMOUS_DISALLOWED');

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
  assert.equal(contactsOnlyStranger.deliveryState, 'QUARANTINED');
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
  assert.equal(anonCapExceeded.outcome, 'SILENT_DROP');
  assert.equal(anonCapExceeded.httpStatus, 202);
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
    senderPostalAddress: 'secret@dakbaksho.org',
    senderCitySlug: 'jatrabari',
    originGpoId: 'gpo-1234',
    distanceKm: 166,
    leagues: 34,
    senderDisplayName: '   ',
    senderGuestSessionHash: 'guest-hash',
    senderAnonFpHash: 'fp-hash',
  });

  assert.equal(clean.senderUserId, null);
  assert.equal(clean.senderPostalAddress, null);
  assert.equal(clean.senderCitySlug, UNDISCLOSED_ORIGIN_SLUG);
  assert.equal(clean.originGpoId, null);
  assert.equal(clean.distanceKm, 0);
  assert.equal(clean.leagues, 0);
  assert.equal(clean.senderDisplayName, 'Anonymous');
  assert.equal('senderGuestSessionHash' in clean, false);
  assert.equal('senderAnonFpHash' in clean, false);

  const withAlias = sanitizeLetterForClient({
    letterId: 'anon-2',
    senderType: 'ANONYMOUS',
    senderUserId: 'usr_secret',
    senderPostalAddress: 'secret@dakbaksho.org',
    senderCitySlug: 'dhaka',
    originGpoId: 'gpo-5678',
    distanceKm: 220,
    leagues: 45,
    senderDisplayName: 'A Midnight Reader',
  });
  assert.equal(withAlias.senderUserId, null);
  assert.equal(withAlias.senderPostalAddress, null);
  assert.equal(withAlias.senderCitySlug, UNDISCLOSED_ORIGIN_SLUG);
  assert.equal(withAlias.originGpoId, null);
  assert.equal(withAlias.distanceKm, 0);
  assert.equal(withAlias.leagues, 0);
  assert.equal(withAlias.senderDisplayName, 'A Midnight Reader');

  const regular = sanitizeLetterForClient({
    letterId: 'reg-1',
    senderType: 'USER',
    senderUserId: 'usr_1',
    senderCitySlug: 'dhaka',
    distanceKm: 166,
    leagues: 34,
    senderDisplayName: 'Arundhati Sen',
  });
  assert.equal(regular.senderCitySlug, 'dhaka');
  assert.equal(regular.distanceKm, 166);
  assert.equal(regular.leagues, 34);
});

test('sanitizeLetterForClient preserves claimed named guest origin and hides claimed anonymous origin', () => {
  const claimedNamed = sanitizeLetterForClient({
    letterId: 'guest-claimed-1',
    senderType: 'USER',
    senderUserId: 'u1',
    senderCitySlug: 'sylhet',
    distanceKm: 198,
    leagues: 41,
    senderDisplayName: 'Guest Friend',
  });
  assert.equal(claimedNamed.senderCitySlug, 'sylhet');
  assert.equal(claimedNamed.distanceKm, 198);
  assert.equal(claimedNamed.leagues, 41);

  const claimedHidden = sanitizeLetterForClient({
    letterId: 'guest-claimed-2',
    senderType: 'ANONYMOUS',
    senderUserId: 'u1',
    senderCitySlug: UNDISCLOSED_ORIGIN_SLUG,
    distanceKm: 0,
    leagues: 0,
    senderDisplayName: 'Secret Sender',
  });
  assert.equal(claimedHidden.senderUserId, null);
  assert.equal(claimedHidden.senderCitySlug, UNDISCLOSED_ORIGIN_SLUG);
  assert.equal(claimedHidden.distanceKm, 0);
  assert.equal(claimedHidden.leagues, 0);
});

test('sanitizeLetterForClient scrubs senderGuestDeskId when isAnonymous is true and keeps it for named guests', () => {
  const anonGuest = sanitizeLetterForClient({
    letterId: 'anon-guest-1',
    senderType: 'ANONYMOUS',
    isAnonymous: true,
    senderGuestDeskId: 'desk-secret',
    senderCitySlug: 'dhaka',
    distanceKm: 120,
    leagues: 25,
    senderDisplayName: '   ',
  });
  assert.equal(anonGuest.senderGuestDeskId, null);
  assert.equal(anonGuest.senderCitySlug, UNDISCLOSED_ORIGIN_SLUG);
  assert.equal(anonGuest.distanceKm, 0);
  assert.equal(anonGuest.senderDisplayName, 'Anonymous');
  assert.equal(isOriginHidden({ isAnonymous: true, senderCity: 'dhaka' }), true);

  const legacyAnon = sanitizeLetterForClient({
    letterId: 'anon-legacy',
    senderType: 'ANONYMOUS',
    isAnonymous: true,
    senderCitySlug: 'dhaka',
    senderDisplayName: 'An Anonymous Correspondent',
  });
  assert.equal(legacyAnon.senderDisplayName, 'Anonymous');

  const namedGuest = sanitizeLetterForClient({
    letterId: 'named-guest-1',
    senderType: 'ANONYMOUS',
    isAnonymous: false,
    senderGuestDeskId: 'desk-public',
    senderCitySlug: 'sylhet',
    distanceKm: 198,
    leagues: 41,
    senderDisplayName: 'Traveler',
  });
  assert.equal(namedGuest.senderGuestDeskId, 'desk-public');
  assert.equal(namedGuest.senderCitySlug, 'sylhet');
  assert.equal(namedGuest.distanceKm, 198);
});

test('sanitizeLetterForClient masks real cities and distances when isAnonymous or hideDestination is true', () => {
  const anonFromChittagong = sanitizeLetterForClient({
    letterId: 'real-anon-ctg',
    senderType: 'ANONYMOUS',
    isAnonymous: true,
    senderCitySlug: 'chittagong',
    recipientCitySlug: 'dhaka',
    distanceKm: 215,
    leagues: 45,
    senderDisplayName: 'Secret Reader',
  });
  assert.equal(anonFromChittagong.senderCitySlug, UNDISCLOSED_ORIGIN_SLUG);
  assert.equal(anonFromChittagong.recipientCitySlug, 'dhaka');
  assert.equal(anonFromChittagong.distanceKm, 0);
  assert.equal(anonFromChittagong.leagues, 0);

  const blindReplyToChittagong = sanitizeLetterForClient({
    letterId: 'real-reply-ctg',
    senderType: 'USER',
    isAnonymous: false,
    hideDestination: true,
    senderCitySlug: 'dhaka',
    recipientCitySlug: 'chittagong',
    destinationGpoId: 'gpo-ctg',
    distanceKm: 215,
    leagues: 45,
    senderDisplayName: 'Dhaka Friend',
  });
  assert.equal(blindReplyToChittagong.senderCitySlug, 'dhaka');
  assert.equal(blindReplyToChittagong.recipientCitySlug, UNDISCLOSED_ORIGIN_SLUG);
  assert.equal(blindReplyToChittagong.destinationGpoId, null);
  assert.equal(blindReplyToChittagong.distanceKm, 0);
  assert.equal(blindReplyToChittagong.leagues, 0);
  assert.equal(isDestinationHidden({ hideDestination: true, recipientCity: 'chittagong' }), true);

  const recipientOwnView = sanitizeLetterForClient(
    {
      letterId: 'real-reply-ctg-rec',
      senderType: 'USER',
      isAnonymous: false,
      hideDestination: true,
      senderCitySlug: 'dhaka',
      recipientCitySlug: 'chittagong',
      destinationGpoId: 'gpo-ctg',
      distanceKm: 215,
      leagues: 45,
      senderDisplayName: 'Dhaka Friend',
    },
    { viewerRole: 'recipient' }
  );
  assert.equal(recipientOwnView.senderCitySlug, 'dhaka');
  assert.equal(recipientOwnView.recipientCitySlug, 'chittagong');
  assert.equal(recipientOwnView.destinationGpoId, 'gpo-ctg');
  assert.equal(recipientOwnView.hideDestination, false);
  assert.equal(recipientOwnView.distanceKm, 215);
  assert.equal(recipientOwnView.leagues, 45);

  const recipientAnonView = sanitizeLetterForClient(
    {
      letterId: 'real-anon-reply-ctg-rec',
      senderType: 'ANONYMOUS',
      isAnonymous: true,
      hideDestination: true,
      senderCitySlug: 'dhaka',
      recipientCitySlug: 'chittagong',
      destinationGpoId: 'gpo-ctg',
      distanceKm: 215,
      leagues: 45,
      senderDisplayName: 'Secret Sender',
    },
    { viewerRole: 'recipient' }
  );
  assert.equal(recipientAnonView.senderCitySlug, UNDISCLOSED_ORIGIN_SLUG);
  assert.equal(recipientAnonView.recipientCitySlug, 'chittagong');
  assert.equal(recipientAnonView.destinationGpoId, 'gpo-ctg');
  assert.equal(recipientAnonView.hideDestination, false);
  assert.equal(recipientAnonView.distanceKm, 0);
  assert.equal(recipientAnonView.leagues, 0);
});

test('dispatchLetterSchema allows undisclosed or omitted recipientCity only for coupon replies', () => {
  const base = {
    clientDispatchId: '11111111-1111-4111-8111-111111111111',
    senderCity: 'dhaka',
    body: 'Hello from Dhaka',
    stationery: {
      paper: 'stock-cream',
      frame: 'frame-classic',
      ink: 'ink-sepia',
      font: 'font-literary',
      stamp: 'bengal',
      seal: 'rose',
      waxColor: '#7A1F1F',
    },
  };

  assert.equal(
    dispatchLetterSchema.safeParse({
      ...base,
      replyViaCoupon: true,
      replyToLetterId: '22222222-2222-4222-8222-222222222222',
      recipientCity: UNDISCLOSED_ORIGIN_SLUG,
    }).success,
    true
  );
  assert.equal(
    dispatchLetterSchema.safeParse({
      ...base,
      replyViaCoupon: true,
      replyToLetterId: '22222222-2222-4222-8222-222222222222',
    }).success,
    true
  );
  assert.equal(
    dispatchLetterSchema.safeParse({
      ...base,
      replyViaCoupon: false,
      recipientCity: UNDISCLOSED_ORIGIN_SLUG,
    }).success,
    false
  );
  assert.equal(
    dispatchLetterSchema.safeParse({
      ...base,
      replyViaCoupon: false,
    }).success,
    false
  );
});

test('isOriginHidden detects anonymous sender type and undisclosed origin slug', () => {
  assert.equal(isOriginHidden({ senderType: 'ANONYMOUS' }), true);
  assert.equal(isOriginHidden({ senderType: 'ANONYMOUS', senderCity: 'dhaka' }), false);
  assert.equal(isOriginHidden({ senderType: 'USER', senderCity: UNDISCLOSED_ORIGIN_SLUG }), true);
  assert.equal(
    isOriginHidden({ senderType: 'USER', senderCitySlug: UNDISCLOSED_ORIGIN_SLUG }),
    true
  );
  assert.equal(isOriginHidden({ senderType: 'USER', senderCity: 'dhaka' }), false);
});

test('letterBuckets keeps outgoing letters out of incoming-only buckets', () => {
  const eraMs = 1_000_000;
  const makeLetter = (overrides: Partial<LetterRecord>): LetterRecord => ({
    id: 'ltr-1',
    direction: 'incoming',
    senderType: 'USER',
    senderName: 'Sender',
    senderCity: 'dhaka',
    recipientName: 'Recipient',
    recipientCity: 'bogura',
    salutation: 'Dear Friend,',
    body: 'Hello',
    closing: 'Yours,',
    paper: 'stock-cream',
    frame: 'frame-classic',
    ink: 'ink-sepia',
    font: 'font-literary',
    stamp: 'bengal',
    seal: 'rose',
    waxColor: '#7A1F1F',
    sentAtMs: eraMs - 500_000,
    arrivesAtMs: eraMs - 10_000,
    distanceKm: 100,
    leagues: 20,
    carrier: 'Horse Mail Coach',
    totalHours: 2,
    postage: '1 Anna',
    opened: false,
    archived: false,
    collected: false,
    version: 1,
    ...overrides,
  });

  const letters: LetterRecord[] = [
    makeLetter({ id: 'out-transit', direction: 'outgoing', arrivesAtMs: eraMs + 60_000 }),
    makeLetter({ id: 'out-arrived', direction: 'outgoing', arrivesAtMs: eraMs - 1000, collected: false }),
    makeLetter({ id: 'out-collected', direction: 'outgoing', arrivesAtMs: eraMs - 1000, collected: true }),
    makeLetter({ id: 'out-archived', direction: 'outgoing', arrivesAtMs: eraMs - 1000, archived: true, deliveryState: 'ARCHIVED' }),
    makeLetter({ id: 'out-quarantined', direction: 'outgoing', arrivesAtMs: eraMs - 1000, quarantined: true, deliveryState: 'QUARANTINED' }),
    makeLetter({ id: 'in-transit', direction: 'incoming', arrivesAtMs: eraMs + 60_000 }),
    makeLetter({ id: 'in-uncollected', direction: 'incoming', arrivesAtMs: eraMs - 1000, collected: false, deliveryState: 'ARRIVED_AT_POSTBOX' }),
    makeLetter({ id: 'in-inbox', direction: 'incoming', arrivesAtMs: eraMs - 1000, collected: true, deliveryState: 'COLLECTED' }),
    makeLetter({ id: 'in-keepsake', direction: 'incoming', arrivesAtMs: eraMs - 1000, collected: true, opened: true, archived: true, deliveryState: 'ARCHIVED' }),
    makeLetter({ id: 'in-quarantined', direction: 'incoming', arrivesAtMs: eraMs - 1000, quarantined: true, deliveryState: 'QUARANTINED' }),
  ];

  const b = letterBuckets(letters, eraMs);
  assert.deepEqual(
    b.inTransit.map((l) => l.id),
    ['out-transit', 'in-transit']
  );
  assert.deepEqual(
    b.uncollected.map((l) => l.id),
    ['in-uncollected']
  );
  assert.deepEqual(
    b.inbox.map((l) => l.id),
    ['in-inbox']
  );
  assert.deepEqual(
    b.keepsakes.map((l) => l.id),
    ['in-keepsake']
  );
  assert.deepEqual(
    b.quarantined.map((l) => l.id),
    ['in-quarantined']
  );
});

test('mapServerLetterToRecord preserves server senderContactStatus safely', () => {
  const baseRow: ServerLetterRow = {
    letterId: 'ltr-contact-1',
    senderType: 'USER',
    senderUserId: 'usr-sender',
    senderPostalAddress: 'sender@dakbaksho.org',
    senderDisplayName: 'Clara',
    senderCitySlug: 'dhaka',
    recipientUserId: 'usr-viewer',
    recipientPoBoxCode: 'BD-1000-23456',
    recipientPostalAddress: null,
    recipientDisplayName: 'Viewer',
    recipientCitySlug: 'bogura',
    distanceKm: 166,
    leagues: 34,
    carrierMode: 'Horse Mail Coach',
    totalHours: 3,
    postageTariff: '1 Anna',
    sentAt: '2026-12-19T00:00:00.000Z',
    arrivesAt: '2026-12-19T03:00:00.000Z',
    salutation: 'Dear Viewer,',
    bodyText: 'Hello!',
    closing: 'Yours,',
    deliveryState: 'OPENED',
    version: 1,
  };

  assert.equal(
    mapServerLetterToRecord({ ...baseRow, senderContactStatus: 'connected' }, 'usr-viewer').contactStatus,
    'connected'
  );
  assert.equal(
    mapServerLetterToRecord({ ...baseRow, senderContactStatus: 'pending' }, 'usr-viewer').contactStatus,
    'pending'
  );
  assert.equal(
    mapServerLetterToRecord({ ...baseRow, senderContactStatus: 'can_request' }, 'usr-viewer').contactStatus,
    'can_request'
  );
  assert.equal(
    mapServerLetterToRecord({ ...baseRow, senderType: 'ANONYMOUS', senderContactStatus: 'connected' }, 'usr-viewer').contactStatus,
    'none'
  );
  assert.equal(
    mapServerLetterToRecord(
      {
        ...baseRow,
        senderUserId: 'usr-viewer',
        recipientUserId: 'usr-other',
        senderContactStatus: 'connected',
      },
      'usr-viewer'
    ).contactStatus,
    'none'
  );
});

test('date formatters preserve real original year and time instead of shifting to 1886', () => {
  const sampleMs = new Date(2026, 11, 19, 14, 5, 0).getTime();
  assert.equal(format1886Date(sampleMs), '19th December, 2026');
  assert.equal(format1886ShortDate(sampleMs), '19 DEC 2026');
  assert.equal(formatPostalDateTime(sampleMs), '19th December, 2026 · 14:05');
});

test('findNearestCityByCoords resolves exact nearest post office and handles invalid coords', () => {
  assert.equal(findNearestCityByCoords(23.711, 90.435).city.id, 'jatrabari');
  assert.equal(findNearestCityByCoords(24.844, 89.37).city.id, 'bogura');
  assert.equal(findNearestCityByCoords(51.508, -0.128).city.id, 'london');
  assert.equal(findNearestCityByCoords(25.205, 55.271).city.id, 'dubai');
  assert.equal(findNearestCityByCoords(43.653, -79.383).city.id, 'toronto');
  assert.equal(findNearestCityByCoords(3.139, 101.687).city.id, 'kuala_lumpur');
  assert.equal(findNearestCityByCoords(-37.814, 144.963).city.id, 'melbourne');
  assert.equal(findNearestCityByCoords(45.464, 9.19).city.id, 'milan');
  assert.equal(findNearestCityByCoords(Number.NaN, 90.4).city.id, 'dhaka');
});

test('all postal cities have unique IDs and generate valid canonical PO Box codes', () => {
  const seen = new Set<string>();
  const entropy = new Uint8Array([1, 2, 3, 4, 5]);
  for (const city of CITIES) {
    assert.equal(seen.has(city.id), false, `Duplicate city id: ${city.id}`);
    seen.add(city.id);
    const code = buildCanonicalPoBoxCode(city.id, entropy);
    assert.equal(isCanonicalPoBoxCode(code), true, `Invalid PO Box for ${city.id}: ${code}`);
  }
});

test('pickPostcardVariant is deterministic, varied, and respects context pools', () => {
  const base = {
    id: 'ltr-1',
    direction: 'incoming' as const,
    senderType: 'USER' as const,
    carrier: 'Horse Mail Coach' as const,
    distanceKm: 166,
  };
  assert.equal(
    pickPostcardVariant(base, 'letterbox').id,
    pickPostcardVariant(base, 'letterbox').id
  );

  const inboxSet = new Set(
    Array.from({ length: 24 }, (_, i) =>
      pickPostcardVariant({ ...base, id: `inbox-letter-${i}` }, 'letterbox').id
    )
  );
  assert.ok(inboxSet.size >= 4);

  const oceanPool = new Set(['airmail-frame', 'sky-airmail', 'ribbon-slate']);
  for (let i = 0; i < 12; i++) {
    const picked = pickPostcardVariant(
      { ...base, id: `ocean-${i}`, carrier: 'Ocean Mail Steamer', distanceKm: 8000 },
      'transit'
    );
    assert.ok(oceanPool.has(picked.id));
  }

  const keepsakePool = new Set(['archival-cream', 'kraft-post', 'ivory-post']);
  for (let i = 0; i < 12; i++) {
    const picked = pickPostcardVariant({ ...base, id: `keep-${i}` }, 'keepsakes');
    assert.ok(keepsakePool.has(picked.id));
  }

  const anonPool = new Set(['kraft-post', 'ivory-post', 'archival-cream']);
  for (let i = 0; i < 12; i++) {
    const picked = pickPostcardVariant(
      { ...base, id: `anon-${i}`, senderType: 'ANONYMOUS' },
      'letterbox'
    );
    assert.ok(anonPool.has(picked.id));
  }
});

test('calculate1886Transit express mode is strictly faster across all route tiers', () => {
  const footStd = calculate1886Transit('dhaka', 'jatrabari');
  const footExp = calculate1886Transit('dhaka', 'jatrabari', { express: true });
  assert.ok(footExp.totalMinutes < footStd.totalMinutes);
  assert.ok(footExp.totalMinutes >= 6);
  assert.equal(footExp.express, true);
  assert.match(footExp.postage, /Express$/);

  const coachStd = calculate1886Transit('dhaka', 'bogura');
  const coachExp = calculate1886Transit('dhaka', 'bogura', { express: true });
  assert.ok(coachExp.totalMinutes < coachStd.totalMinutes);
  assert.match(coachExp.postage, /Express$/);

  const seaStd = calculate1886Transit('dhaka', 'london');
  const seaExp = calculate1886Transit('dhaka', 'london', { express: true });
  assert.ok(seaExp.totalMinutes < seaStd.totalMinutes);
  assert.match(seaExp.postage, /Express$/);
});

test('pickPostcardVariant never shows EXPRESS mark unless express is enabled', () => {
  const contexts = ['transit', 'letterbox', 'keepsakes', 'stack'] as const;
  const directions = ['incoming', 'outgoing'] as const;
  const carriers = ['City Foot Post', 'Horse Mail Coach', 'Steam Railway Post', 'Ocean Mail Steamer'] as const;

  for (let i = 0; i < 100; i++) {
    const context = contexts[i % contexts.length];
    const direction = directions[i % directions.length];
    const carrier = carriers[i % carriers.length];
    const distanceKm = carrier === 'Ocean Mail Steamer' ? 7500 : 120;
    const picked = pickPostcardVariant(
      {
        id: `non-express-${i}`,
        direction,
        senderType: i % 5 === 0 ? 'ANONYMOUS' : 'USER',
        carrier,
        distanceKm,
        postage: '1 Anna Stamp',
        express: false,
      },
      context
    );
    assert.notEqual(picked.id, 'express-ribbon');
    assert.notEqual(picked.rubberStamp, 'EXPRESS');
  }

  const byFlag = pickPostcardVariant(
    {
      id: 'exp-flag',
      direction: 'outgoing',
      senderType: 'USER',
      carrier: 'Horse Mail Coach',
      distanceKm: 120,
      express: true,
    },
    'transit'
  );
  assert.equal(byFlag.id, 'express-ribbon');
  assert.equal(byFlag.rubberStamp, 'EXPRESS');

  const byPostage = pickPostcardVariant(
    {
      id: 'exp-postage',
      direction: 'incoming',
      senderType: 'USER',
      carrier: 'City Foot Post',
      distanceKm: 10,
      postage: '1 Anna · Express',
    },
    'letterbox'
  );
  assert.equal(byPostage.id, 'express-ribbon');
  assert.equal(byPostage.rubberStamp, 'EXPRESS');
});

test('pickPostcardVariant preserves saved postcardVariant across surfaces without leaking express', () => {
  const contexts = ['transit', 'stack', 'letterbox', 'keepsakes'] as const;
  for (const ctx of contexts) {
    const picked = pickPostcardVariant(
      {
        id: 'saved-variant-1',
        direction: ctx === 'transit' ? 'outgoing' : 'incoming',
        senderType: 'USER',
        carrier: 'Horse Mail Coach',
        distanceKm: 166,
        postage: '1 Anna',
        postcardVariant: 'sky-airmail',
      },
      ctx
    );
    assert.equal(picked.id, 'sky-airmail');
  }

  const nonExpressBlocked = pickPostcardVariant(
    {
      id: 'saved-express-guard',
      direction: 'incoming',
      senderType: 'USER',
      carrier: 'Horse Mail Coach',
      distanceKm: 166,
      postage: '1 Anna',
      express: false,
      postcardVariant: 'express-ribbon',
    },
    'letterbox'
  );
  assert.notEqual(nonExpressBlocked.id, 'express-ribbon');
  assert.notEqual(nonExpressBlocked.rubberStamp, 'EXPRESS');
});

test('resolveVisibleCorrespondentName respects visibility and mutual contact status', () => {
  const base = {
    name: 'Clara Rahman',
    poBoxCode: 'BD-1000-8842A',
    handle: 'clara',
    hideHandle: false,
  };

  assert.equal(
    resolveVisibleCorrespondentName({ ...base, nameVisibility: 'ONLY_ME', isMutualContact: false }),
    'clara@dakbaksho.org'
  );
  assert.equal(
    resolveVisibleCorrespondentName({ ...base, nameVisibility: 'ONLY_ME', isMutualContact: true }),
    'clara@dakbaksho.org'
  );
  assert.equal(
    resolveVisibleCorrespondentName({
      ...base,
      nameVisibility: 'ONLY_ME',
      hideHandle: true,
      isMutualContact: true,
    }),
    'BD-1000-8842A'
  );
  assert.equal(
    resolveVisibleCorrespondentName({ ...base, nameVisibility: 'CONTACTS', isMutualContact: false }),
    'clara@dakbaksho.org'
  );
  assert.equal(
    resolveVisibleCorrespondentName({ ...base, nameVisibility: 'CONTACTS', isMutualContact: true }),
    'Clara Rahman'
  );
  assert.equal(
    resolveVisibleCorrespondentName({ ...base, nameVisibility: 'EVERYONE', isMutualContact: false }),
    'Clara Rahman'
  );
  assert.equal(
    resolveVisibleCorrespondentName({ ...base, nameVisibility: null, isMutualContact: false }),
    'clara@dakbaksho.org'
  );
});

test('getInitials and formatMonogram keep Bengali vowel signs and conjuncts intact', () => {
  assert.equal(getInitials('শুভাকাঙ্ক্ষী'), 'শু');
  assert.equal(formatMonogram('শুভাকাঙ্ক্ষী'), 'শু');

  assert.equal(getInitials('ক্ষমা'), 'ক্ষ');
  assert.equal(formatMonogram('ক্ষমা'), 'ক্ষ');

  assert.equal(getInitials('আফিফা তাসনিম'), 'আতা');
  assert.equal(formatMonogram('আফিফা তাসনিম'), 'আ. তা.');

  assert.equal(getInitials('শুভাকাঙ্ক্ষী হিমেল'), 'শুহি');
  assert.equal(formatMonogram('শুভাকাঙ্ক্ষী হিমেল'), 'শু. হি.');

  assert.equal(getInitials('Rahat'), 'RA');
  assert.equal(formatMonogram('Rahat'), 'R. A.');

  assert.equal(getInitials('Afifa Tasnim'), 'AT');
  assert.equal(formatMonogram('Afifa Tasnim'), 'A. T.');

  assert.equal(getInitials('G'), 'G');
  assert.equal(formatMonogram('G'), 'G.');

  assert.equal(getInitials(''), 'ER');
  assert.equal(formatMonogram(''), 'E. R.');
});

test('stock-aged Old Vintage Paper is registered and accepted by validation schema', () => {
  assert.ok(PAPER_MAP['stock-aged']);
  assert.equal(PAPER_MAP['stock-aged'].label, 'Old Vintage Paper');
  assert.equal(PAPER_MAP['stock-aged'].bgHex, '#DFC89E');
  assert.equal(PAPER_MAP['stock-aged'].gaslampHex, '#CBB082');

  const parsed = stationerySpecSchema.safeParse({
    paper: 'stock-aged',
    frame: 'frame-classic',
    ink: 'ink-sepia',
    font: 'font-literary',
    stamp: 'bengal',
    seal: 'rose',
    waxColor: '#7A1F1F',
  });
  assert.equal(parsed.success, true);

  assert.ok(PAPER_MAP['stock-lined']);
  assert.equal(PAPER_MAP['stock-lined'].label, 'Lined Paper');
  const linedParsed = stationerySpecSchema.safeParse({
    paper: 'stock-lined',
    frame: 'frame-classic',
    ink: 'ink-sepia',
    font: 'font-literary',
    stamp: 'bengal',
    seal: 'rose',
    waxColor: '#7A1F1F',
  });
  assert.equal(linedParsed.success, true);
});

test('recalled letters are kept for 7 days then pruned automatically', () => {
  const now = 1_700_000_000_000;
  const freshRecalled = {
    deliveryState: 'RECALLED',
    sentAtMs: now - 2 * 24 * 60 * 60 * 1000,
  };
  const expiredRecalled = {
    deliveryState: 'RECALLED',
    sentAtMs: now - RECALLED_RETENTION_MS - 1000,
  };
  assert.equal(isRecalledWithinRetention(freshRecalled, now), true);
  assert.equal(isRecalledWithinRetention(expiredRecalled, now), false);
  assert.equal(formatRecalledRemaining(freshRecalled.sentAtMs, null, now), 'Removes in 5d');
  assert.equal(formatRecalledRemaining(now - (RECALLED_RETENTION_MS - 3 * 60 * 60 * 1000), null, now), 'Removes in 3h');

  const base: LetterRecord = {
    id: 'r-base',
    direction: 'outgoing',
    senderType: 'USER',
    senderName: 'Sender',
    senderCity: 'dhaka',
    recipientName: 'Recipient',
    recipientCity: 'bogura',
    salutation: 'Dear,',
    body: 'Body',
    closing: 'Yours,',
    paper: 'stock-cream',
    frame: 'frame-classic',
    ink: 'ink-sepia',
    font: 'font-literary',
    stamp: 'bengal',
    seal: 'rose',
    waxColor: '#7A1F1F',
    sentAtMs: now - 1000,
    arrivesAtMs: now + 60_000,
    distanceKm: 100,
    leagues: 20,
    carrier: 'Horse Mail Coach',
    totalHours: 2,
    postage: '1 Anna',
    opened: false,
    archived: false,
    collected: false,
    version: 1,
  };

  const list: LetterRecord[] = [
    { ...base, id: 'fresh-out', deliveryState: 'RECALLED', sentAtMs: freshRecalled.sentAtMs },
    { ...base, id: 'expired-out', deliveryState: 'RECALLED', sentAtMs: expiredRecalled.sentAtMs },
    { ...base, id: 'incoming-recalled', direction: 'incoming', deliveryState: 'RECALLED', sentAtMs: freshRecalled.sentAtMs },
    { ...base, id: 'active-out', deliveryState: 'QUEUED' },
  ];

  const buckets = letterBuckets(list, now);
  assert.deepEqual(buckets.recalled.map((l) => l.id), ['fresh-out']);
  assert.deepEqual(buckets.inTransit.map((l) => l.id), ['active-out']);

  const pruned = pruneExpiredRecalled(list, now);
  assert.deepEqual(pruned.map((l) => l.id), ['fresh-out', 'incoming-recalled', 'active-out']);
});

test('pickRandomStationery returns valid and distinct combinations', () => {
  const first = pickRandomStationery();
  const second = pickRandomStationery(first);
  assert.equal(isSameStationeryTheme(first, second), false);
  assert.notEqual(second.paper, first.paper);
  assert.notEqual(second.frame, first.frame);
  assert.notEqual(second.ink, first.ink);
  assert.notEqual(second.font, first.font);
  assert.notEqual(second.stamp, first.stamp);
  assert.notEqual(second.seal, first.seal);
  assert.notEqual(second.waxColor, first.waxColor);
});

test('inline formatting parses bold, italic, underline, strike, and nested pairs safely', () => {
  const sample = 'Hello **bold** *italic* __under__ ~~gone~~ ***both*** and 2 * 3 = 6 or my_handle.';
  assert.deepEqual(parseInlineFormat(sample), [
    { text: 'Hello ' },
    { text: 'bold', bold: true },
    { text: ' ' },
    { text: 'italic', italic: true },
    { text: ' ' },
    { text: 'under', underline: true },
    { text: ' ' },
    { text: 'gone', strike: true },
    { text: ' ' },
    { text: 'both', bold: true, italic: true },
    { text: ' and 2 * 3 = 6 or my_handle.' },
  ]);
  assert.equal(
    stripInlineFormat(sample),
    'Hello bold italic under gone both and 2 * 3 = 6 or my_handle.'
  );
  assert.equal(
    inlineMarkupToSafeHtml('<script>alert(1)</script> **ok**'),
    '&lt;script&gt;alert(1)&lt;/script&gt; <strong>ok</strong>'
  );
});

test('inline formatting keyboard shortcuts match Docs conventions', () => {
  assert.equal(
    getFormatCommandFromKeyEvent({ key: 'b', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    'bold'
  );
  assert.equal(
    getFormatCommandFromKeyEvent({ key: 'i', ctrlKey: false, metaKey: true, shiftKey: false, altKey: false }),
    'italic'
  );
  assert.equal(
    getFormatCommandFromKeyEvent({ key: 'u', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    'underline'
  );
  assert.equal(
    getFormatCommandFromKeyEvent({ key: 'X', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }),
    'strikeThrough'
  );
  assert.equal(
    getFormatCommandFromKeyEvent({ key: '5', ctrlKey: false, metaKey: false, shiftKey: true, altKey: true }),
    'strikeThrough'
  );
  assert.equal(
    getFormatCommandFromKeyEvent({ key: '\\', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    'removeFormat'
  );
  assert.equal(
    getFormatCommandFromKeyEvent({ key: 'k', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    null
  );
});

test('paginateLetterText preserves continuous inline formatting across splits and blank lines', () => {
  const input = 'Line **one two three**\n\n__four five six__';
  const singlePage = paginateLetterText(input, 50);
  assert.deepEqual(singlePage, ['Line **one two three**\n\n__four five six__']);

  const longBold = `**${Array.from({ length: 24 }, (_, i) => `word${i}`).join(' ')}**`;
  const splitPages = paginateLetterText(longBold, 20);
  assert.equal(splitPages.length, 2);
  assert.equal(parseInlineFormat(splitPages[0]).every((s) => s.bold), true);
  assert.equal(parseInlineFormat(splitPages[1]).every((s) => s.bold), true);
  assert.equal(
    `${stripInlineFormat(splitPages[0])} ${stripInlineFormat(splitPages[1])}`,
    stripInlineFormat(longBold)
  );
});

test('computeTransitProgress stays synced with remaining time across boundaries', () => {
  const sentAt = 1_000_000;
  const duration = 20 * 60_000;
  const arrivesAt = sentAt + duration;

  const start = computeTransitProgress(sentAt, arrivesAt, sentAt);
  assert.equal(start.percent, 0);
  assert.equal(start.ratio, 0);
  assert.equal(start.arrived, false);
  assert.equal(formatRemainingMs(start.remainingMs), '20m remaining');

  const half = computeTransitProgress(sentAt, arrivesAt, sentAt + duration / 2);
  assert.equal(half.percent, 50);
  assert.equal(half.ratio, 0.5);
  assert.equal(formatRemainingMs(half.remainingMs), '10m remaining');

  const almost = computeTransitProgress(sentAt, arrivesAt, arrivesAt - 5_000);
  assert.equal(almost.percent, 99);
  assert.equal(almost.arrived, false);
  assert.equal(formatRemainingMs(almost.remainingMs), '1m remaining');

  const arrived = computeTransitProgress(sentAt, arrivesAt, arrivesAt);
  assert.equal(arrived.percent, 100);
  assert.equal(arrived.ratio, 1);
  assert.equal(arrived.arrived, true);
  assert.equal(formatRemainingMs(arrived.remainingMs), 'Arrived at Post Office');

  const skewed = computeTransitProgress(sentAt, arrivesAt, sentAt - 60_000);
  assert.equal(skewed.percent, 0);
  assert.equal(skewed.ratio, 0);
  assert.equal(skewed.arrived, false);
});

test('hasLetterArrived and letterBuckets handle server-arrived states despite stale client eraMs', () => {
  const base: LetterRecord = {
    id: 'ltr-1',
    direction: 'incoming',
    senderType: 'USER',
    senderName: 'Afifa',
    senderCity: 'bogra',
    recipientName: 'Rahat',
    recipientCity: 'dhaka',
    salutation: 'Dear,',
    body: 'Hello',
    closing: 'Yours,',
    paper: 'stock-cream',
    frame: 'frame-classic',
    ink: 'ink-sepia',
    font: 'font-literary',
    stamp: 'bengal',
    seal: 'rose',
    waxColor: '#7A1F1F',
    sentAtMs: 1_000_000,
    arrivesAtMs: 2_000_000,
    distanceKm: 166,
    leagues: 30,
    carrier: 'Horse Mail Coach',
    totalHours: 1,
    postage: '1 Anna',
    opened: false,
    archived: false,
    collected: false,
    deliveryState: 'IN_TRANSIT',
    version: 1,
  };

  const staleEraMs = 1_500_000;
  assert.equal(hasLetterArrived(base, staleEraMs), false);
  assert.equal(hasLetterArrived(base, 2_000_000), true);

  const serverArrived: LetterRecord = {
    ...base,
    id: 'ltr-arrived',
    deliveryState: 'ARRIVED_AT_POSTBOX',
  };
  const serverCollected: LetterRecord = {
    ...base,
    id: 'ltr-collected',
    collected: true,
    deliveryState: 'COLLECTED',
  };
  const serverArchived: LetterRecord = {
    ...base,
    id: 'ltr-archived',
    collected: true,
    opened: true,
    archived: true,
    deliveryState: 'ARCHIVED',
  };

  const buckets = letterBuckets(
    [base, serverArrived, serverCollected, serverArchived],
    staleEraMs
  );
  assert.deepEqual(buckets.inTransit.map((l) => l.id), ['ltr-1']);
  assert.deepEqual(buckets.uncollected.map((l) => l.id), ['ltr-arrived']);
  assert.deepEqual(buckets.inbox.map((l) => l.id), ['ltr-collected']);
  assert.deepEqual(buckets.keepsakes.map((l) => l.id), ['ltr-archived']);
});

test('formatBlockedSenderForClient masks identity on anonymous-origin blocks even when senderUserId exists', () => {
  const createdAt = new Date('2026-12-23T00:00:00.000Z');
  const anonFromSignedInUser = formatBlockedSenderForClient({
    id: 'blk-1',
    blockedUserId: 'usr-secret',
    hasAnonHash: 'fp-hash-123',
    reason: 'Spam',
    createdAt,
    blockedName: 'Secret Real Name',
    blockedPoBox: 'BD-1204-AQ234',
  });
  assert.equal(anonFromSignedInUser.isAnonymous, true);
  assert.equal(anonFromSignedInUser.label, 'Anonymous');
  assert.equal(anonFromSignedInUser.poBoxCode, null);

  const regularUserBlock = formatBlockedSenderForClient({
    id: 'blk-2',
    blockedUserId: 'usr-known',
    hasAnonHash: null,
    reason: null,
    createdAt,
    blockedName: 'Known Sender',
    blockedPoBox: 'BD-1000-23456',
  });
  assert.equal(regularUserBlock.isAnonymous, false);
  assert.equal(regularUserBlock.label, 'Known Sender');
  assert.equal(regularUserBlock.poBoxCode, 'BD-1000-23456');
});

test('formatCooldownRemaining formats 24h declined contact cooldown clearly', () => {
  assert.equal(CONTACT_DECLINED_COOLDOWN_MS, 24 * 60 * 60 * 1000);
  assert.equal(formatCooldownRemaining(CONTACT_DECLINED_COOLDOWN_MS), '24 hours');
  assert.equal(formatCooldownRemaining(60 * 60 * 1000), '1 hour');
  assert.equal(formatCooldownRemaining(45 * 60 * 1000), '45 minutes');
  assert.equal(formatCooldownRemaining(10_000), '1 minute');
});

test('isDestinationHidden and resolveSafeCitySlug protect undisclosed and invalid cities', () => {
  assert.equal(isDestinationHidden({ recipientCity: UNDISCLOSED_ORIGIN_SLUG }), true);
  assert.equal(isDestinationHidden({ recipientCitySlug: UNDISCLOSED_ORIGIN_SLUG }), true);
  assert.equal(isDestinationHidden({ recipientCity: 'dhaka' }), false);

  assert.equal(resolveSafeCitySlug(UNDISCLOSED_ORIGIN_SLUG, 'sylhet'), 'sylhet');
  assert.equal(resolveSafeCitySlug('', 'khulna'), 'khulna');
  assert.equal(resolveSafeCitySlug('nonexistent-city', 'dhaka'), 'dhaka');
  assert.equal(resolveSafeCitySlug('rajshahi', 'dhaka'), 'rajshahi');
});

test('guest with Hide City unchecked preserves origin city while signed-in anonymous still hides it', () => {
  assert.equal(
    isOriginHidden({ senderType: 'ANONYMOUS', senderCitySlug: 'dhanmondi' }),
    false
  );
  assert.equal(
    isOriginHidden({ senderType: 'ANONYMOUS', senderCitySlug: UNDISCLOSED_ORIGIN_SLUG }),
    true
  );
  assert.equal(isOriginHidden({ senderType: 'ANONYMOUS' }), true);

  const guestVisibleCity = sanitizeLetterForClient({
    letterId: 'guest-visible-1',
    senderType: 'ANONYMOUS',
    senderUserId: null,
    senderPostalAddress: null,
    senderCitySlug: 'dhanmondi',
    distanceKm: 217,
    leagues: 45,
    senderDisplayName: '',
  });
  assert.equal(guestVisibleCity.senderCitySlug, 'dhanmondi');
  assert.equal(guestVisibleCity.distanceKm, 217);
  assert.equal(guestVisibleCity.leagues, 45);
  assert.equal(guestVisibleCity.senderDisplayName, 'A Guest Correspondent');
});
