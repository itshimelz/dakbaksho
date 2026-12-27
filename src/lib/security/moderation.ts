export type ModerationCategory =
  | 'BENGALI_GALI'
  | 'BANGLISH_GALI'
  | 'SEXUAL_HARASSMENT'
  | 'SLANG'
  | 'HATE_THREAT'
  | 'CUSTOM';

export type ModerationMatchMode = 'WORD' | 'SUBSTRING' | 'PHRASE';

export type ModerationScope = 'ALL' | 'NAMES_ONLY' | 'LETTERS_ONLY';

export type ModerationSeverity = 'BLOCK' | 'QUARANTINE';

export type ModerationTarget = 'NAMES' | 'LETTERS';

export const MODERATION_CATEGORIES: readonly ModerationCategory[] = [
  'BENGALI_GALI',
  'BANGLISH_GALI',
  'SEXUAL_HARASSMENT',
  'SLANG',
  'HATE_THREAT',
  'CUSTOM',
];

export const MODERATION_MATCH_MODES: readonly ModerationMatchMode[] = [
  'WORD',
  'SUBSTRING',
  'PHRASE',
];

export const MODERATION_SCOPES: readonly ModerationScope[] = [
  'ALL',
  'NAMES_ONLY',
  'LETTERS_ONLY',
];

export const MODERATION_SEVERITIES: readonly ModerationSeverity[] = [
  'BLOCK',
  'QUARANTINE',
];

export interface ModerationRule {
  termId?: string;
  term: string;
  normalizedTerm: string;
  category: ModerationCategory;
  matchMode: ModerationMatchMode;
  scope: ModerationScope;
  severity: ModerationSeverity;
  isActive: boolean;
}

export interface CompiledModerationRule {
  rule: ModerationRule;
  normalized: string;
  compact: string;
  wordRegex: RegExp | null;
}

export interface ModerationMatch {
  termId?: string;
  term: string;
  normalizedTerm: string;
  category: ModerationCategory;
  matchMode: ModerationMatchMode;
  scope: ModerationScope;
  severity: ModerationSeverity;
  field?: string;
}

export interface ModerationDecision {
  allowed: boolean;
  action: 'ALLOW' | 'BLOCK' | 'QUARANTINE';
  matches: ModerationMatch[];
  primaryMatch: ModerationMatch | null;
}

const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD]/g;
const LATIN_DIACRITIC_RE = /[\u0300-\u036f]/g;
const SEPARATORS_RE = /[^\p{L}\p{M}\p{N}]+/gu;
const REPEATED_LATIN_RE = /([a-z])\1{2,}/g;
const REPEATED_BENGALI_RE = /([\u0980-\u09FF])\1{2,}/g;
const BENGALI_CHAR_RE = /[\u0980-\u09FF]/;

const HOMOGLYPH_MAP: Record<string, string> = {
  '\u0430': 'a',
  '\u0435': 'e',
  '\u043E': 'o',
  '\u0440': 'p',
  '\u0441': 'c',
  '\u0445': 'x',
  '\u0456': 'i',
  '\u0443': 'y',
  '\u03BA': 'k',
  '\u03BD': 'v',
};

function mapHomoglyphs(input: string): string {
  let out = '';
  for (const ch of input) {
    out += HOMOGLYPH_MAP[ch] ?? ch;
  }
  return out;
}

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  '$': 's',
  '!': 'i',
  '+': 't',
};

function mapLeetspeak(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const mapped = LEET_MAP[ch];
    if (mapped) {
      const prev = i > 0 ? input[i - 1] : '';
      const next = i + 1 < input.length ? input[i + 1] : '';
      const nearLetter =
        /[a-zA-Z]/.test(prev) ||
        /[a-zA-Z]/.test(next) ||
        (ch === '@' || ch === '$' || ch === '!' || ch === '+');
      out += nearLetter ? mapped : ch;
    } else {
      out += ch;
    }
  }
  return out;
}

function normalizeBengaliVariants(input: string): string {
  return input
    .replace(/\u09AF\u09BC/g, '\u09AF')
    .replace(/\u09DF/g, '\u09AF')
    .replace(/\u09A1\u09BC/g, '\u09A1')
    .replace(/\u09DC/g, '\u09A1')
    .replace(/\u09A2\u09BC/g, '\u09A2')
    .replace(/\u09DD/g, '\u09A2')
    .replace(/\u09C0/g, '\u09BF')
    .replace(/\u09C2/g, '\u09C1')
    .replace(/\u0988/g, '\u0987')
    .replace(/\u098A/g, '\u0989')
    .replace(/\u09B6|\u09B7/g, '\u09B8');
}

function stripLatinDiacritics(input: string): string {
  let out = '';
  for (const ch of input) {
    if (BENGALI_CHAR_RE.test(ch)) {
      out += ch;
    } else {
      out += ch.normalize('NFD').replace(LATIN_DIACRITIC_RE, '');
    }
  }
  return out;
}

export function normalizeModerationText(raw: string): string {
  if (!raw) return '';
  const cleaned = mapHomoglyphs(
    stripLatinDiacritics(raw.normalize('NFC'))
      .replace(ZERO_WIDTH_RE, '')
      .toLowerCase()
  );
  const deLeeted = mapLeetspeak(cleaned);
  const bnNormalized = normalizeBengaliVariants(deLeeted);
  return bnNormalized
    .replace(SEPARATORS_RE, ' ')
    .replace(REPEATED_LATIN_RE, '$1$1')
    .replace(REPEATED_BENGALI_RE, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCompactText(raw: string): string {
  const normalized = normalizeModerationText(raw);
  if (!normalized) return '';
  return normalized
    .replace(/\s+/g, '')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/([\u0980-\u09FF])\1+/g, '$1');
}

export function normalizeModerationTerm(term: string): string {
  return normalizeModerationText(term);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildWordBoundaryRegex(normalizedTerm: string): RegExp | null {
  if (!normalizedTerm) return null;
  const parts = normalizedTerm.split(' ').filter(Boolean).map(escapeRegExp);
  if (parts.length === 0) return null;
  const pattern = parts.join('\\s+');
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${pattern}(?![\\p{L}\\p{M}\\p{N}])`, 'u');
}

function ruleAppliesToTarget(scope: ModerationScope, target: ModerationTarget): boolean {
  if (scope === 'ALL') return true;
  if (scope === 'NAMES_ONLY') return target === 'NAMES';
  return target === 'LETTERS';
}

export function compileModerationRules(rules: readonly ModerationRule[]): CompiledModerationRule[] {
  const compiled: CompiledModerationRule[] = [];
  for (const rule of rules) {
    if (!rule.isActive) continue;
    const normalized = rule.normalizedTerm || normalizeModerationTerm(rule.term);
    if (!normalized) continue;
    const compact = normalizeCompactText(normalized);
    const wordRegex =
      rule.matchMode === 'WORD' || rule.matchMode === 'PHRASE'
        ? buildWordBoundaryRegex(normalized)
        : null;
    compiled.push({
      rule,
      normalized,
      compact,
      wordRegex,
    });
  }
  return compiled;
}

function extractSpacedSingleCharRuns(normalized: string): string[] {
  const tokens = normalized.split(' ').filter(Boolean);
  const runs: string[] = [];
  let current: string[] = [];
  for (const tok of tokens) {
    if (tok.length === 1) {
      current.push(tok);
    } else {
      if (current.length >= 3) {
        runs.push(current.join(''));
      }
      current = [];
    }
  }
  if (current.length >= 3) {
    runs.push(current.join(''));
  }
  return runs;
}

function matchesCompiledRule(
  normalizedText: string,
  compactText: string,
  spacedRuns: readonly string[],
  compiled: CompiledModerationRule,
  target: ModerationTarget
): boolean {
  const { rule, normalized, compact, wordRegex } = compiled;
  if (!ruleAppliesToTarget(rule.scope, target)) {
    return false;
  }

  if (rule.matchMode === 'SUBSTRING') {
    if (normalizedText.includes(normalized)) return true;
    if (compact.length >= 5 && compactText.includes(compact)) return true;
    return false;
  }

  if (rule.matchMode === 'PHRASE') {
    if (wordRegex && wordRegex.test(normalizedText)) return true;
    if (compact.length >= 6 && compactText.includes(compact)) return true;
    return false;
  }

  if (wordRegex && wordRegex.test(normalizedText)) {
    return true;
  }

  if (compact.length >= 3) {
    const words = normalizedText.split(' ');
    for (const word of words) {
      const collapsedWord = word
        .replace(/([a-z])\1+/g, '$1')
        .replace(/([\u0980-\u09FF])\1+/g, '$1');
      if (collapsedWord === compact) return true;
    }
    for (const run of spacedRuns) {
      const collapsedRun = run
        .replace(/([a-z])\1+/g, '$1')
        .replace(/([\u0980-\u09FF])\1+/g, '$1');
      if (collapsedRun === compact || collapsedRun.includes(compact)) {
        return true;
      }
    }
    if (target === 'NAMES' && compact.length >= 4 && compactText === compact) {
      return true;
    }
  }

  return false;
}

export function evaluateTextModeration(
  text: string | null | undefined,
  compiledRules: readonly CompiledModerationRule[],
  target: ModerationTarget,
  field?: string
): ModerationDecision {
  if (!text || !text.trim() || compiledRules.length === 0) {
    return { allowed: true, action: 'ALLOW', matches: [], primaryMatch: null };
  }

  const normalizedText = normalizeModerationText(text);
  if (!normalizedText) {
    return { allowed: true, action: 'ALLOW', matches: [], primaryMatch: null };
  }

  const compactText = normalizeCompactText(normalizedText);
  const spacedRuns = extractSpacedSingleCharRuns(normalizedText);
  const matches: ModerationMatch[] = [];

  for (const compiled of compiledRules) {
    if (matchesCompiledRule(normalizedText, compactText, spacedRuns, compiled, target)) {
      matches.push({
        termId: compiled.rule.termId,
        term: compiled.rule.term,
        normalizedTerm: compiled.normalized,
        category: compiled.rule.category,
        matchMode: compiled.rule.matchMode,
        scope: compiled.rule.scope,
        severity: compiled.rule.severity,
        field,
      });
    }
  }

  if (matches.length === 0) {
    return { allowed: true, action: 'ALLOW', matches: [], primaryMatch: null };
  }

  const blockingMatch =
    matches.find((m) => m.severity === 'BLOCK') ??
    (target === 'NAMES' ? matches[0] : null);

  if (blockingMatch) {
    return {
      allowed: false,
      action: 'BLOCK',
      matches,
      primaryMatch: blockingMatch,
    };
  }

  return {
    allowed: false,
    action: 'QUARANTINE',
    matches,
    primaryMatch: matches[0],
  };
}

export function evaluateFieldsModeration(
  fields: Record<string, string | null | undefined>,
  compiledRules: readonly CompiledModerationRule[],
  target: ModerationTarget
): ModerationDecision {
  const allMatches: ModerationMatch[] = [];

  for (const [field, value] of Object.entries(fields)) {
    if (!value || !value.trim()) continue;
    const result = evaluateTextModeration(value, compiledRules, target, field);
    if (!result.allowed) {
      allMatches.push(...result.matches);
    }
  }

  if (allMatches.length === 0) {
    return { allowed: true, action: 'ALLOW', matches: [], primaryMatch: null };
  }

  const blockingMatch =
    allMatches.find((m) => m.severity === 'BLOCK') ??
    (target === 'NAMES' ? allMatches[0] : null);

  if (blockingMatch) {
    return {
      allowed: false,
      action: 'BLOCK',
      matches: allMatches,
      primaryMatch: blockingMatch,
    };
  }

  return {
    allowed: false,
    action: 'QUARANTINE',
    matches: allMatches,
    primaryMatch: allMatches[0],
  };
}
