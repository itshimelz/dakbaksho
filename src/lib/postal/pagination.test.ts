import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appendOlderLetters, mergeHeadSyncLetters } from '@/lib/postal/pagination';
import type { LetterRecord } from '@/types/postal';

function makeLetter(id: string, sentAtMs: number): LetterRecord {
  return {
    id,
    direction: 'incoming',
    senderName: 'Test Sender',
    senderCity: 'dhaka',
    recipientName: 'Test Recipient',
    recipientCity: 'chattogram',
    salutation: 'Dear Friend,',
    body: 'Body text',
    closing: 'Yours,',
    paper: 'stock-cream',
    frame: 'frame-classic',
    ink: 'ink-sepia',
    font: 'font-literary',
    stamp: 'bengal',
    seal: 'rose',
    waxColor: '#7A1F1F',
    sentAtMs,
    arrivesAtMs: sentAtMs + 60_000,
    transitMode: 'Horse Mail Coach',
    distanceKm: 200,
    collected: true,
    opened: true,
    archived: false,
  } as unknown as LetterRecord;
}

test('mergeHeadSyncLetters replaces head when preserveOlder is false', () => {
  const prev = [makeLetter('a', 300), makeLetter('b', 200), makeLetter('c', 100)];
  const head = [makeLetter('d', 400), makeLetter('a', 300)];
  const merged = mergeHeadSyncLetters(prev, head, false);
  assert.deepEqual(
    merged.map((l) => l.id),
    ['d', 'a']
  );
});

test('mergeHeadSyncLetters keeps older paginated letters and refreshes head items', () => {
  const prev = [makeLetter('a', 300), makeLetter('b', 200), makeLetter('c', 100)];
  const freshHead = [makeLetter('d', 400), makeLetter('a', 300)];
  const merged = mergeHeadSyncLetters(prev, freshHead, true);
  assert.deepEqual(
    merged.map((l) => l.id),
    ['d', 'a', 'b', 'c']
  );
});

test('mergeHeadSyncLetters drops deleted letters newer than oldest head item', () => {
  const prev = [makeLetter('new-deleted', 350), makeLetter('a', 300), makeLetter('old', 100)];
  const freshHead = [makeLetter('a', 300), makeLetter('b', 200)];
  const merged = mergeHeadSyncLetters(prev, freshHead, true);
  assert.deepEqual(
    merged.map((l) => l.id),
    ['a', 'b', 'old']
  );
});

test('appendOlderLetters deduplicates and keeps descending sentAtMs order', () => {
  const prev = [makeLetter('a', 400), makeLetter('b', 300)];
  const older = [makeLetter('b', 300), makeLetter('c', 200), makeLetter('d', 100)];
  const merged = appendOlderLetters(prev, older);
  assert.deepEqual(
    merged.map((l) => l.id),
    ['a', 'b', 'c', 'd']
  );
});

test('mergeHeadSyncLetters preserves already-loaded letter body when head sync returns summaries', () => {
  const prev = [
    {
      ...makeLetter('a', 300),
      body: 'Full loaded body',
      salutation: 'My Dear Friend,',
      closing: 'Ever yours,',
      bodyLoaded: true,
    },
  ];
  const summaryHead = [
    {
      ...makeLetter('a', 300),
      body: '',
      salutation: '',
      closing: '',
      bodyLoaded: false,
    },
  ];
  const merged = mergeHeadSyncLetters(prev, summaryHead, false);
  assert.equal(merged[0].bodyLoaded, true);
  assert.equal(merged[0].body, 'Full loaded body');
  assert.equal(merged[0].salutation, 'My Dear Friend,');
  assert.equal(merged[0].closing, 'Ever yours,');
});

test('mergeHeadSyncLetters does not poison summary rows with empty legacy or masked bodies', () => {
  const prev = [
    {
      ...makeLetter('legacy-empty', 300),
      body: '',
      salutation: '',
      closing: '',
      bodyLoaded: undefined,
    },
    {
      ...makeLetter('poisoned-empty', 250),
      body: '',
      salutation: '',
      closing: '',
      bodyLoaded: true,
    },
  ];
  const summaryHead = [
    {
      ...makeLetter('legacy-empty', 300),
      body: '',
      salutation: '',
      closing: '',
      bodyLoaded: false,
    },
    {
      ...makeLetter('poisoned-empty', 250),
      body: '',
      salutation: '',
      closing: '',
      bodyLoaded: false,
    },
  ];
  const merged = mergeHeadSyncLetters(prev, summaryHead, false);
  assert.equal(merged[0].bodyLoaded, false);
  assert.equal(merged[1].bodyLoaded, false);
});
