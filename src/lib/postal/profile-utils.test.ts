import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { LetterRecord } from '@/types/postal';
import {
  buildContactStatsMap,
  buildPostmarkPassport,
  buildStampCollectionMap,
  formatRelativeDays,
  getPostalRank,
  getReceivingPolicyMeta,
  lookupContactStats,
} from './profile-utils';

function makeLetter(overrides: Partial<LetterRecord> = {}): LetterRecord {
  return {
    id: 'ltr-1',
    direction: 'incoming',
    senderType: 'USER',
    senderName: 'Afifa',
    senderCity: 'dhaka',
    recipientName: 'Rahat',
    recipientCity: 'chittagong',
    salutation: 'Dear Rahat,',
    body: 'Hello from Dhaka.',
    closing: 'Warmly,',
    paper: 'stock-cream',
    frame: 'frame-classic',
    ink: 'ink-sepia',
    font: 'font-literary',
    stamp: 'bengal',
    seal: 'monogram',
    waxColor: '#86201D',
    sentAtMs: Date.UTC(2025, 4, 10),
    arrivesAtMs: Date.UTC(2025, 4, 12),
    distanceKm: 245,
    leagues: 51,
    carrier: 'Steam Railway Post',
    totalHours: 14,
    postage: '2 Annas',
    opened: true,
    archived: false,
    collected: true,
    version: 1,
    ...overrides,
  };
}

describe('profile-utils', () => {
  it('computes postal ranks and progression', () => {
    const rookie = getPostalRank(0, 0);
    assert.equal(rookie.title, 'Apprentice Scribe');
    assert.equal(rookie.tier, 1);

    const town = getPostalRank(4, 300);
    assert.equal(town.title, 'Town Correspondent');
    assert.equal(town.tier, 2);

    const grand = getPostalRank(65, 120_000);
    assert.equal(grand.title, 'Grand Cartographer');
    assert.equal(grand.nextLabel, null);
    assert.equal(grand.progressPct, 100);
  });

  it('matches contact correspondence across poBox, poBoxCode, and postalAddress without double counting', () => {
    const letters: LetterRecord[] = [
      makeLetter({
        id: 'in-1',
        direction: 'incoming',
        senderType: 'USER',
        senderPostalAddress: 'afifa@dakbaksho.org',
        arrivesAtMs: Date.UTC(2026, 2, 10),
      }),
      makeLetter({
        id: 'out-1',
        direction: 'outgoing',
        recipientPoBoxCode: 'DAC-1000-AA11',
        recipientPostalAddress: 'afifa@dakbaksho.org',
        sentAtMs: Date.UTC(2026, 2, 15),
      }),
      makeLetter({
        id: 'anon-1',
        direction: 'incoming',
        senderType: 'ANONYMOUS',
        senderPostalAddress: 'afifa@dakbaksho.org',
      }),
    ];

    const map = buildContactStatsMap(letters);
    const stats = lookupContactStats(map, {
      poBox: 'DAC-1000-AA11',
      poBoxCode: 'DAC-1000-AA11',
      postalAddress: 'afifa@dakbaksho.org',
    });

    assert.equal(stats.received, 1);
    assert.equal(stats.sent, 1);
    assert.equal(stats.total, 2);
    assert.equal(stats.lastAtMs, Date.UTC(2026, 2, 15));
  });

  it('tracks stamp provenance and real postmark years', () => {
    const letters: LetterRecord[] = [
      makeLetter({
        id: 'l1',
        stamp: 'bengal',
        senderCity: 'dhaka',
        arrivesAtMs: Date.UTC(2024, 1, 5),
      }),
      makeLetter({
        id: 'l2',
        stamp: 'bengal',
        senderCity: 'dhaka',
        arrivesAtMs: Date.UTC(2026, 5, 20),
      }),
    ];

    const stamps = buildStampCollectionMap(letters);
    const queen = stamps.get('bengal');
    assert.ok(queen);
    assert.equal(queen.count, 2);
    assert.equal(queen.firstAtMs, Date.UTC(2024, 1, 5));
    assert.equal(queen.latestAtMs, Date.UTC(2026, 5, 20));

    const passport = buildPostmarkPassport(letters);
    assert.equal(passport.length, 1);
    assert.equal(passport[0].cityId, 'dhaka');
    assert.equal(passport[0].count, 2);
    assert.equal(passport[0].firstYear, 2024);
  });

  it('formats relative days and receiving policy labels', () => {
    const now = Date.UTC(2026, 11, 22);
    assert.equal(formatRelativeDays(now - 3_600_000, now), 'Today');
    assert.equal(formatRelativeDays(now - 86_400_000, now), 'Yesterday');
    assert.equal(formatRelativeDays(now - 5 * 86_400_000, now), '5d ago');

    assert.equal(getReceivingPolicyMeta('EVERYONE').tone, 'open');
    assert.equal(getReceivingPolicyMeta('REGISTERED_ONLY').label, 'Registered only');
    assert.equal(getReceivingPolicyMeta('CONTACTS_ONLY').tone, 'contacts');
    assert.equal(getReceivingPolicyMeta('PAUSED').tone, 'paused');
  });
});
