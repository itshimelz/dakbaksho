import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTO_FREEZE_DISTINCT_IP_THRESHOLD,
  shouldTripAutoFreeze,
} from '@/lib/postal/shared-link-freeze';
import {
  generateRecipientClaimToken,
  getClaimTokenForSlug,
  hashRecipientClaimToken,
  parseClaimCookie,
  serializeClaimCookie,
  verifyRecipientClaimToken,
} from '@/lib/postal/shared-link-claim';
import {
  SHARED_LINK_DAILY_LIMIT,
  SHARED_LINK_MAX_HOLD_MS,
  SHARED_LINK_MIN_HOLD_MS,
  SHARED_LINK_MONTHLY_LIMIT,
} from '@/lib/postal/shared-link-types';
import {
  buildPublicSealedLinkPayload,
  buildShareUrl,
  classifyDeviceType,
  computeQuotaSummary,
  computeSharedLinkStatus,
  formatCountdownParts,
  generateShareSlug,
  getUtcQuotaWindows,
  isHoldTimestampValid,
  isValidShareSlug,
  sanitizeTrustedGeoHeader,
  stripLockedStationery,
} from '@/lib/postal/shared-link-utils';
import { createSharedLetterSchema } from '@/lib/security/validation';
import type { StationerySpec } from '@/types/postal';

const SAMPLE_STATIONERY: StationerySpec = {
  paper: 'stock-cream',
  frame: 'frame-classic',
  ink: 'ink-sepia',
  font: 'font-literary',
  stamp: 'bengal',
  seal: 'rose',
  waxColor: '#7A1F1F',
  attachedTrack: {
    trackId: '12345',
    title: 'Secret Song',
    artist: 'Hidden Artist',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/cover.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/preview.m4a',
    durationMs: 30_000,
  },
};

test('generateShareSlug produces strict 12-char alphanumeric unique slugs', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const slug = generateShareSlug();
    assert.equal(slug.length, 12);
    assert.equal(isValidShareSlug(slug), true);
    assert.equal(seen.has(slug), false);
    seen.add(slug);
  }
});

test('isValidShareSlug rejects non-12-char or non-alphanumeric values', () => {
  assert.equal(isValidShareSlug('AbCd1234EfGh'), true);
  assert.equal(isValidShareSlug('short12'), false);
  assert.equal(isValidShareSlug('tooLongSlug1234'), false);
  assert.equal(isValidShareSlug('AbCd1234EfG_'), false);
  assert.equal(isValidShareSlug('AbCd1234EfG-'), false);
  assert.equal(isValidShareSlug('AbCd1234/fGh'), false);
});

test('buildShareUrl normalizes origins and falls back safely', () => {
  assert.equal(
    buildShareUrl('AbCd1234EfGh', 'https://example.org///'),
    'https://example.org/l/AbCd1234EfGh'
  );
  assert.equal(
    buildShareUrl('AbCd1234EfGh', 'javascript:alert(1)'),
    buildShareUrl('AbCd1234EfGh')
  );
  assert.match(buildShareUrl('AbCd1234EfGh', 'not a url'), /^https?:\/\/.+\/l\/AbCd1234EfGh$/);
});

test('computeQuotaSummary enforces 30/day & 200/month caps, UTC windows, and admin exemption', () => {
  const fixedNowMs = Date.UTC(2026, 4, 15, 14, 30, 0);
  const windows = getUtcQuotaWindows(fixedNowMs);
  assert.equal(windows.dailyStart.toISOString(), '2026-05-15T00:00:00.000Z');
  assert.equal(windows.dailyResetsAt.toISOString(), '2026-05-16T00:00:00.000Z');
  assert.equal(windows.monthlyStart.toISOString(), '2026-05-01T00:00:00.000Z');
  assert.equal(windows.monthlyResetsAt.toISOString(), '2026-06-01T00:00:00.000Z');

  assert.equal(SHARED_LINK_DAILY_LIMIT, 30);
  assert.equal(SHARED_LINK_MONTHLY_LIMIT, 200);

  assert.deepEqual(computeQuotaSummary(1, 4, { nowMs: fixedNowMs }), {
    usedToday: 1,
    dailyLimit: 30,
    remainingToday: 29,
    usedThisMonth: 4,
    monthlyLimit: 200,
    remainingThisMonth: 196,
    canCreate: true,
    isExempt: false,
    dailyResetsAtMs: Date.UTC(2026, 4, 16, 0, 0, 0),
    monthlyResetsAtMs: Date.UTC(2026, 5, 1, 0, 0, 0),
    lastAdminResetAtMs: null,
  });

  const dailyExhausted = computeQuotaSummary(30, 35, { nowMs: fixedNowMs });
  assert.equal(dailyExhausted.remainingToday, 0);
  assert.equal(dailyExhausted.canCreate, false);

  const monthlyExhausted = computeQuotaSummary(0, 200, { nowMs: fixedNowMs });
  assert.equal(monthlyExhausted.remainingThisMonth, 0);
  assert.equal(monthlyExhausted.canCreate, false);

  const adminExempt = computeQuotaSummary(999, 9999, { nowMs: fixedNowMs, isExempt: true });
  assert.equal(adminExempt.isExempt, true);
  assert.equal(adminExempt.canCreate, true);
  assert.equal(adminExempt.remainingToday, 30);
  assert.equal(adminExempt.remainingThisMonth, 200);

  const negativeClamped = computeQuotaSummary(-2, -5, { nowMs: fixedNowMs });
  assert.equal(negativeClamped.usedToday, 0);
  assert.equal(negativeClamped.usedThisMonth, 0);
  assert.equal(negativeClamped.canCreate, true);
});

test('classifyDeviceType and sanitizeTrustedGeoHeader safely normalize privacy-safe open insights', () => {
  assert.equal(classifyDeviceType('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), 'mobile');
  assert.equal(classifyDeviceType('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'), 'tablet');
  assert.equal(classifyDeviceType('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'), 'desktop');
  assert.equal(classifyDeviceType(null), 'unknown');

  assert.equal(sanitizeTrustedGeoHeader('bd', 'country'), 'BD');
  assert.equal(sanitizeTrustedGeoHeader('XX', 'country'), null);
  assert.equal(sanitizeTrustedGeoHeader('Dhaka%20Division', 'city'), 'Dhaka Division');
  assert.equal(sanitizeTrustedGeoHeader('<script>alert(1)</script>', 'city'), null);
});

test('computeSharedLinkStatus respects REVOKED > REPLIED > OPENED > LOCKED > SEALED', () => {
  const nowMs = 1_000_000;
  assert.equal(
    computeSharedLinkStatus({
      revokedAtMs: nowMs,
      replied: true,
      openedAtMs: nowMs,
      unlockAtMs: nowMs + 60_000,
      nowMs,
    }),
    'REVOKED'
  );
  assert.equal(
    computeSharedLinkStatus({
      revokedAtMs: null,
      replied: true,
      openedAtMs: nowMs,
      unlockAtMs: nowMs + 60_000,
      nowMs,
    }),
    'REPLIED'
  );
  assert.equal(
    computeSharedLinkStatus({
      revokedAtMs: null,
      replied: false,
      openedAtMs: nowMs - 1_000,
      unlockAtMs: nowMs + 60_000,
      nowMs,
    }),
    'OPENED'
  );
  assert.equal(
    computeSharedLinkStatus({
      revokedAtMs: null,
      replied: false,
      openedAtMs: null,
      unlockAtMs: nowMs + 60_000,
      nowMs,
    }),
    'LOCKED'
  );
  assert.equal(
    computeSharedLinkStatus({
      revokedAtMs: null,
      replied: false,
      openedAtMs: null,
      unlockAtMs: nowMs - 1,
      nowMs,
    }),
    'SEALED'
  );
  assert.equal(
    computeSharedLinkStatus({
      revokedAtMs: null,
      replied: false,
      openedAtMs: null,
      unlockAtMs: null,
      nowMs,
    }),
    'SEALED'
  );
});

test('stripLockedStationery removes attachedTrack without mutating input', () => {
  const stripped = stripLockedStationery(SAMPLE_STATIONERY);
  assert.equal('attachedTrack' in stripped, false);
  assert.equal(SAMPLE_STATIONERY.attachedTrack?.title, 'Secret Song');
  assert.equal(stripped.waxColor, '#7A1F1F');
});

test('buildPublicSealedLinkPayload always redacts letter contents and gates letterId', () => {
  const nowMs = 1_000_000;
  const locked = buildPublicSealedLinkPayload(
    {
      slug: 'AbCd1234EfGh',
      letterId: '11111111-1111-4111-8111-111111111111',
      recipientLabel: 'Nadia',
      senderDisplayName: 'Rahat',
      senderPoBoxCode: 'BD-1000-23456',
      senderPostalAddress: 'rahat@dakbaksho.org',
      senderCitySlug: 'dhaka',
      sentAt: new Date(nowMs - 5_000),
      unlockAt: new Date(nowMs + 60_000),
      openedAt: null,
      stationerySpec: SAMPLE_STATIONERY,
      salutation: 'My dear Nadia,',
      bodyText: 'Top secret birthday note.',
      closing: 'Always,',
    },
    nowMs,
    { exposeReplyLetterId: true }
  );

  assert.equal(locked.locked, true);
  assert.equal(locked.alreadyOpened, false);
  assert.equal(locked.letterId, null);
  assert.equal(locked.salutation, null);
  assert.equal(locked.bodyText, null);
  assert.equal(locked.closing, null);
  assert.equal(locked.openedAtMs, null);
  assert.equal('attachedTrack' in locked.stationery, false);
  assert.equal('openCount' in locked, false);

  const unlockedUnclaimed = buildPublicSealedLinkPayload(
    {
      slug: 'AbCd1234EfGh',
      letterId: '11111111-1111-4111-8111-111111111111',
      recipientLabel: 'Nadia',
      senderDisplayName: 'Rahat',
      senderPoBoxCode: 'BD-1000-23456',
      senderPostalAddress: 'rahat@dakbaksho.org',
      senderCitySlug: 'dhaka',
      sentAt: new Date(nowMs - 100_000),
      unlockAt: new Date(nowMs - 1_000),
      openedAt: null,
      stationerySpec: SAMPLE_STATIONERY,
      salutation: 'My dear Nadia,',
      bodyText: 'Top secret birthday note.',
      closing: 'Always,',
    },
    nowMs,
    { exposeReplyLetterId: true }
  );

  assert.equal(unlockedUnclaimed.locked, false);
  assert.equal(unlockedUnclaimed.alreadyOpened, false);
  assert.equal(unlockedUnclaimed.letterId, null);
  assert.equal(unlockedUnclaimed.salutation, null);
  assert.equal(unlockedUnclaimed.bodyText, null);
  assert.equal(unlockedUnclaimed.closing, null);
  assert.equal('attachedTrack' in unlockedUnclaimed.stationery, false);

  const unlockedClaimedNoExpose = buildPublicSealedLinkPayload(
    {
      slug: 'AbCd1234EfGh',
      letterId: '11111111-1111-4111-8111-111111111111',
      recipientLabel: 'Nadia',
      senderDisplayName: 'Rahat',
      senderPoBoxCode: 'BD-1000-23456',
      senderPostalAddress: 'rahat@dakbaksho.org',
      senderCitySlug: 'dhaka',
      sentAt: new Date(nowMs - 100_000),
      unlockAt: new Date(nowMs - 1_000),
      openedAt: new Date(nowMs - 500),
      stationerySpec: SAMPLE_STATIONERY,
      salutation: 'My dear Nadia,',
      bodyText: 'Top secret birthday note.',
      closing: 'Always,',
    },
    nowMs
  );

  assert.equal(unlockedClaimedNoExpose.alreadyOpened, true);
  assert.equal(unlockedClaimedNoExpose.letterId, null);
  assert.equal(unlockedClaimedNoExpose.salutation, null);
  assert.equal(unlockedClaimedNoExpose.bodyText, null);
  assert.equal(unlockedClaimedNoExpose.closing, null);
  assert.equal('attachedTrack' in unlockedClaimedNoExpose.stationery, false);

  const unlockedClaimant = buildPublicSealedLinkPayload(
    {
      slug: 'AbCd1234EfGh',
      letterId: '11111111-1111-4111-8111-111111111111',
      recipientLabel: 'Nadia',
      senderDisplayName: 'Rahat',
      senderPoBoxCode: 'BD-1000-23456',
      senderPostalAddress: 'rahat@dakbaksho.org',
      senderCitySlug: 'dhaka',
      sentAt: new Date(nowMs - 100_000),
      unlockAt: new Date(nowMs - 1_000),
      openedAt: new Date(nowMs - 500),
      stationerySpec: SAMPLE_STATIONERY,
      salutation: 'My dear Nadia,',
      bodyText: 'Top secret birthday note.',
      closing: 'Always,',
    },
    nowMs,
    { exposeReplyLetterId: true }
  );

  assert.equal(unlockedClaimant.locked, false);
  assert.equal(unlockedClaimant.alreadyOpened, true);
  assert.equal(unlockedClaimant.letterId, '11111111-1111-4111-8111-111111111111');
  assert.equal(unlockedClaimant.salutation, null);
  assert.equal(unlockedClaimant.bodyText, null);
  assert.equal(unlockedClaimant.closing, null);
  assert.equal(unlockedClaimant.openedAtMs, nowMs - 500);
  assert.equal('attachedTrack' in unlockedClaimant.stationery, false);
  assert.equal('openCount' in unlockedClaimant, false);
});

test('recipient claim tokens verify per slug and cookies cap at 12 LRU entries', () => {
  const slugA = 'AbCd1234EfGh';
  const slugB = 'ZyXw9876VuTs';
  const tokenA = generateRecipientClaimToken();
  const hashA = hashRecipientClaimToken(slugA, tokenA);

  assert.equal(verifyRecipientClaimToken(slugA, tokenA, hashA), true);
  assert.equal(verifyRecipientClaimToken(slugB, tokenA, hashA), false);
  assert.equal(verifyRecipientClaimToken(slugA, `${tokenA}x`, hashA), false);
  assert.equal(verifyRecipientClaimToken(slugA, 'short', hashA), false);
  assert.equal(verifyRecipientClaimToken(slugA, tokenA, null), false);

  let cookie = '';
  const slugs: string[] = [];
  for (let i = 0; i < 14; i++) {
    const slug = `SlugTest00${String(i).padStart(2, '0')}`;
    const token = generateRecipientClaimToken();
    slugs.push(slug);
    cookie = serializeClaimCookie(cookie, slug, token);
  }
  const parsed = parseClaimCookie(cookie);
  assert.equal(parsed.size, 12);
  assert.equal(getClaimTokenForSlug(cookie, slugs[0]), null);
  assert.equal(getClaimTokenForSlug(cookie, slugs[1]), null);
  assert.ok(getClaimTokenForSlug(cookie, slugs[13]));
});

test('formatCountdownParts formats sub-day and multi-day spans and clamps negatives', () => {
  assert.deepEqual(formatCountdownParts(-500), {
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    compact: '00:00:00',
  });
  assert.deepEqual(formatCountdownParts((2 * 3600 + 3 * 60 + 4) * 1000), {
    days: 0,
    hours: 2,
    minutes: 3,
    seconds: 4,
    compact: '02:03:04',
  });
  assert.deepEqual(formatCountdownParts((2 * 86400 + 5 * 60 + 9) * 1000), {
    days: 2,
    hours: 0,
    minutes: 5,
    seconds: 9,
    compact: '2d 00h 05m 09s',
  });
});

test('isHoldTimestampValid checks invalid, too-soon, exact-min, exact-max, and too-far', () => {
  const nowMs = 1_700_000_000_000;
  assert.deepEqual(isHoldTimestampValid(Number.NaN, nowMs), { ok: false, reason: 'INVALID' });
  assert.deepEqual(isHoldTimestampValid(nowMs + SHARED_LINK_MIN_HOLD_MS - 1, nowMs), {
    ok: false,
    reason: 'TOO_SOON',
  });
  assert.deepEqual(isHoldTimestampValid(nowMs + SHARED_LINK_MIN_HOLD_MS, nowMs), { ok: true });
  assert.deepEqual(isHoldTimestampValid(nowMs + SHARED_LINK_MAX_HOLD_MS, nowMs), { ok: true });
  assert.deepEqual(isHoldTimestampValid(nowMs + SHARED_LINK_MAX_HOLD_MS + 1, nowMs), {
    ok: false,
    reason: 'TOO_FAR',
  });
});

test('createSharedLetterSchema rejects replies (including empty string), control chars, and extra fields', () => {
  const valid = {
    clientDispatchId: '11111111-1111-4111-8111-111111111111',
    senderName: 'Rahat',
    senderCity: 'dhaka',
    recipientLabel: 'Nadia',
    stationery: SAMPLE_STATIONERY,
    salutation: 'Dear Nadia,',
    body: 'Happy anniversary!',
    closing: 'Yours,',
  };

  assert.equal(createSharedLetterSchema.safeParse(valid).success, true);
  assert.equal(createSharedLetterSchema.safeParse({ ...valid, replyToLetterId: null }).success, true);
  assert.equal(createSharedLetterSchema.safeParse({ ...valid, replyToLetterId: '' }).success, false);
  assert.equal(
    createSharedLetterSchema.safeParse({
      ...valid,
      replyToLetterId: '22222222-2222-4222-8222-222222222222',
    }).success,
    false
  );
  assert.equal(
    createSharedLetterSchema.safeParse({ ...valid, recipientLabel: 'Bad\nName' }).success,
    false
  );
  assert.equal(
    createSharedLetterSchema.safeParse({ ...valid, encryptionVersion: 1 }).success,
    false
  );
});

test('auto-freeze tripwire and FROZEN status priority work correctly', () => {
  assert.equal(shouldTripAutoFreeze(0), false);
  assert.equal(shouldTripAutoFreeze(AUTO_FREEZE_DISTINCT_IP_THRESHOLD - 1), false);
  assert.equal(shouldTripAutoFreeze(AUTO_FREEZE_DISTINCT_IP_THRESHOLD), true);
  assert.equal(shouldTripAutoFreeze(AUTO_FREEZE_DISTINCT_IP_THRESHOLD + 5), true);

  const nowMs = 1_000_000;
  assert.equal(
    computeSharedLinkStatus({
      revokedAtMs: null,
      frozenAtMs: nowMs,
      replied: true,
      openedAtMs: nowMs,
      unlockAtMs: nowMs + 60_000,
      nowMs,
    }),
    'FROZEN'
  );
  assert.equal(
    computeSharedLinkStatus({
      revokedAtMs: nowMs,
      frozenAtMs: nowMs,
      replied: true,
      openedAtMs: nowMs,
      nowMs,
    }),
    'REVOKED'
  );
});

test('public sealed links accept PUBLIC mode, hide alreadyOpened, and never expose reply letterId', () => {
  const parsedDefault = createSharedLetterSchema.safeParse({
    clientDispatchId: '11111111-1111-4111-8111-111111111111',
    senderCity: 'dhaka',
    stationery: SAMPLE_STATIONERY,
    body: 'Public New Year greeting.',
  });
  assert.equal(parsedDefault.success, true);
  assert.equal(parsedDefault.data?.accessMode, 'SINGLE_RECIPIENT');

  const parsedPublic = createSharedLetterSchema.safeParse({
    clientDispatchId: '11111111-1111-4111-8111-111111111111',
    senderCity: 'dhaka',
    accessMode: 'PUBLIC',
    stationery: SAMPLE_STATIONERY,
    body: 'Public New Year greeting.',
  });
  assert.equal(parsedPublic.success, true);
  assert.equal(parsedPublic.data?.accessMode, 'PUBLIC');

  assert.equal(
    createSharedLetterSchema.safeParse({
      clientDispatchId: '11111111-1111-4111-8111-111111111111',
      senderCity: 'dhaka',
      accessMode: 'ANYONE',
      stationery: SAMPLE_STATIONERY,
      body: 'Invalid mode.',
    }).success,
    false
  );

  const nowMs = 1_000_000;
  const payload = buildPublicSealedLinkPayload(
    {
      slug: 'AbCd1234EfGh',
      letterId: '11111111-1111-4111-8111-111111111111',
      recipientLabel: 'Everyone',
      accessMode: 'PUBLIC',
      senderDisplayName: 'Rahat',
      senderPoBoxCode: 'BD-1000-23456',
      senderPostalAddress: 'rahat@dakbaksho.org',
      senderCitySlug: 'dhaka',
      sentAt: new Date(nowMs - 5_000),
      unlockAt: null,
      openedAt: new Date(nowMs - 1_000),
      stationerySpec: SAMPLE_STATIONERY,
      salutation: 'Friends,',
      bodyText: 'Open to all.',
      closing: 'Warmly,',
    },
    nowMs,
    { exposeReplyLetterId: true }
  );

  assert.equal(payload.accessMode, 'PUBLIC');
  assert.equal(payload.alreadyOpened, false);
  assert.equal(payload.letterId, null);
});
