import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeLetterExportLayout,
  LETTER_EXPORT_WIDTH_2K,
} from '@/lib/postal/export-letter-png';

test('computeLetterExportLayout makes short Bengali notes compact with boosted text size', () => {
  const layout = computeLetterExportLayout({
    body: 'তোমাকে ভালোবাসি',
    salutation: 'প্রিয়',
    closing: 'তোমার',
    hasTrack: false,
    baseBodyFontSize: 18,
    isBanglaFont: true,
    isLinedPaper: false,
    isCreamPaper: true,
  });

  assert.ok(layout.outerW >= 420 && layout.outerW <= 450, `expected compact width, got ${layout.outerW}`);
  assert.ok(layout.bodyFontSize > 22, `expected boosted body font size, got ${layout.bodyFontSize}`);
  assert.equal(layout.minBodyLines, 2);
  assert.ok(layout.exportTargetWidth >= 1360);
});

test('computeLetterExportLayout scales width monotonically from short to very long letters', () => {
  const shortLayout = computeLetterExportLayout({
    body: 'Thinking of you today.',
    hasTrack: false,
    baseBodyFontSize: 17.5,
    isBanglaFont: false,
    isLinedPaper: false,
    isCreamPaper: false,
  });
  const mediumLayout = computeLetterExportLayout({
    body: 'A'.repeat(200),
    hasTrack: false,
    baseBodyFontSize: 17.5,
    isBanglaFont: false,
    isLinedPaper: false,
    isCreamPaper: false,
  });
  const longLayout = computeLetterExportLayout({
    body: 'A'.repeat(600),
    hasTrack: false,
    baseBodyFontSize: 17.5,
    isBanglaFont: false,
    isLinedPaper: false,
    isCreamPaper: false,
  });
  const veryLongLayout = computeLetterExportLayout({
    body: 'A'.repeat(1100),
    hasTrack: false,
    baseBodyFontSize: 17.5,
    isBanglaFont: false,
    isLinedPaper: false,
    isCreamPaper: false,
  });

  assert.ok(shortLayout.outerW < mediumLayout.outerW);
  assert.ok(mediumLayout.outerW < longLayout.outerW);
  assert.ok(longLayout.outerW < veryLongLayout.outerW);
  assert.equal(veryLongLayout.outerW, 760);
  assert.equal(veryLongLayout.fontBoost, 1);
  assert.equal(veryLongLayout.exportTargetWidth, LETTER_EXPORT_WIDTH_2K);
});

test('computeLetterExportLayout respects track and dateline width guardrails', () => {
  const withTrack = computeLetterExportLayout({
    body: 'Hi',
    hasTrack: true,
    baseBodyFontSize: 18,
    isBanglaFont: false,
    isLinedPaper: false,
    isCreamPaper: false,
  });
  assert.ok(withTrack.outerW >= 460);

  const wideDateline = computeLetterExportLayout({
    body: 'Hi',
    hasTrack: false,
    baseBodyFontSize: 18,
    isBanglaFont: false,
    isLinedPaper: false,
    isCreamPaper: false,
    minDatelineContentW: 500,
  });
  assert.ok(wideDateline.outerW >= 500 + wideDateline.padX * 2);
});
