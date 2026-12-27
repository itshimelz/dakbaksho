import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compileModerationRules,
  evaluateFieldsModeration,
  evaluateTextModeration,
  normalizeModerationTerm,
  normalizeModerationText,
  type ModerationRule,
} from './moderation';
import { DEFAULT_MODERATION_SEEDS } from './moderation-defaults';

function compileDefaults() {
  const rules: ModerationRule[] = DEFAULT_MODERATION_SEEDS.map((seed, idx) => ({
    termId: `seed-${idx}`,
    term: seed.term,
    normalizedTerm: normalizeModerationTerm(seed.term),
    category: seed.category,
    matchMode: seed.matchMode,
    scope: seed.scope,
    severity: seed.severity,
    isActive: true,
  }));
  return compileModerationRules(rules);
}

test('blocks Bengali gali in names and letters including vowel and zero-width obfuscation', () => {
  const compiled = compileDefaults();

  assert.equal(evaluateTextModeration('মাগি', compiled, 'NAMES').allowed, false);
  assert.equal(evaluateTextModeration('মা\u200Bগী', compiled, 'NAMES').allowed, false);
  assert.equal(evaluateTextModeration('তুমি একটা খানকি', compiled, 'LETTERS').allowed, false);
  assert.equal(evaluateTextModeration('মাদারচোদ123', compiled, 'NAMES').allowed, false);
  assert.equal(evaluateTextModeration('নুড পাঠা এখনই', compiled, 'LETTERS').allowed, false);
});

test('blocks Banglish gali, leetspeak, and spaced obfuscation', () => {
  const compiled = compileDefaults();

  assert.equal(evaluateTextModeration('m4gi', compiled, 'NAMES').allowed, false);
  assert.equal(evaluateTextModeration('k.h.a.n.k.i', compiled, 'NAMES').allowed, false);
  assert.equal(evaluateTextModeration('chudaaaa', compiled, 'LETTERS').allowed, false);
  assert.equal(evaluateTextModeration('send nudes please', compiled, 'LETTERS').allowed, false);
  assert.equal(evaluateTextModeration('m a g i', compiled, 'NAMES').allowed, false);
});

test('does not false-positive on normal Bengali and English names or prose', () => {
  const compiled = compileDefaults();

  const safeNames = [
    'Rahat Hossain Himel',
    'Afifa Tasnim',
    'Fariha Rahman',
    'Nadia Islam',
    'Hasan Mahmud',
    'Assad Chowdhury',
    'Shihab Uddin',
    'Rupa Chakraborty',
    'Sadia Afrin',
    'মাহ্-রুখ',
    'তাসনিম জাহান',
    'ফুল',
    'আবীর হোসেন',
    'কবিতা সেন',
  ];

  for (const name of safeNames) {
    const decision = evaluateTextModeration(name, compiled, 'NAMES');
    assert.equal(decision.allowed, true, `Expected safe name "${name}" to be allowed`);
  }

  const safeLetter = 'প্রিয় সুহৃদ, আগামীকাল যদি কোনো কাজ না থাকত, তবে পৃথিবীর কোন শহরে বসে এক কাপ চা খেতে আপনার সবচেয়ে ভালো লাগত?';
  assert.equal(evaluateTextModeration(safeLetter, compiled, 'LETTERS').allowed, true);
});

test('respects scope isolation and quarantine severity', () => {
  const customRules: ModerationRule[] = [
    {
      termId: 'r1',
      term: 'creepyguy',
      normalizedTerm: normalizeModerationTerm('creepyguy'),
      category: 'CUSTOM',
      matchMode: 'WORD',
      scope: 'NAMES_ONLY',
      severity: 'BLOCK',
      isActive: true,
    },
    {
      termId: 'r2',
      term: 'toxicphrase',
      normalizedTerm: normalizeModerationTerm('toxicphrase'),
      category: 'CUSTOM',
      matchMode: 'SUBSTRING',
      scope: 'LETTERS_ONLY',
      severity: 'QUARANTINE',
      isActive: true,
    },
  ];
  const compiled = compileModerationRules(customRules);

  assert.equal(evaluateTextModeration('creepyguy', compiled, 'NAMES').action, 'BLOCK');
  assert.equal(evaluateTextModeration('creepyguy', compiled, 'LETTERS').action, 'ALLOW');

  assert.equal(evaluateTextModeration('toxicphrase', compiled, 'NAMES').action, 'ALLOW');
  assert.equal(evaluateTextModeration('hello toxicphrase here', compiled, 'LETTERS').action, 'QUARANTINE');

  const fieldDecision = evaluateFieldsModeration(
    { salutation: 'Dear friend', body: 'this contains toxicphrase inside' },
    compiled,
    'LETTERS'
  );
  assert.equal(fieldDecision.action, 'QUARANTINE');
  assert.equal(fieldDecision.primaryMatch?.field, 'body');
});

test('normalizeModerationText strips diacritics, zero-width chars, and repeated letters', () => {
  assert.equal(normalizeModerationText('M\u200B4giii!!'), 'magii');
  assert.equal(normalizeModerationText('  খানকীীী  '), 'খানকি');
});

test('avoids substring false positives and catches Cyrillic homoglyph evasion', () => {
  const compiled = compileDefaults();

  assert.equal(evaluateTextModeration('brandish', compiled, 'LETTERS').allowed, true);
  assert.equal(evaluateTextModeration('brandish', compiled, 'NAMES').allowed, true);
  assert.equal(evaluateTextModeration('Chudamani', compiled, 'NAMES').allowed, true);
  assert.equal(evaluateTextModeration('for and i went home', compiled, 'LETTERS').allowed, true);
  assert.equal(evaluateTextModeration('amar dhon sompod', compiled, 'LETTERS').allowed, true);
  assert.equal(evaluateTextModeration('fu\u0441k', compiled, 'LETTERS').allowed, false);
  assert.equal(evaluateTextModeration('m\u0430gi', compiled, 'NAMES').allowed, false);
});
