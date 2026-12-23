import type { RandomNoteKind, RandomNoteLanguage, RandomPostcardNote } from '@/types/random-notes';
import { RANDOM_NOTES_EN } from '@/lib/constants/random-notes-en';
import { RANDOM_NOTES_BN } from '@/lib/constants/random-notes-bn';

export function getAllRandomNotes(): readonly RandomPostcardNote[] {
  return [...RANDOM_NOTES_EN, ...RANDOM_NOTES_BN];
}

export function getRandomNotesByLanguage(
  lang: RandomNoteLanguage,
  kind?: RandomNoteKind
): readonly RandomPostcardNote[] {
  const base = lang === 'bn' ? RANDOM_NOTES_BN : RANDOM_NOTES_EN;
  return kind ? base.filter((item) => item.kind === kind) : base;
}

export function pickRandomPostcardNote(
  lang: RandomNoteLanguage,
  excludeId?: string | null,
  poolOverride?: readonly RandomPostcardNote[]
): RandomPostcardNote {
  const pool =
    poolOverride && poolOverride.length > 0
      ? poolOverride
      : getRandomNotesByLanguage(lang);
  const candidates =
    excludeId && pool.length > 1
      ? pool.filter((item) => item.id !== excludeId)
      : pool;
  const idx = Math.floor(Math.random() * candidates.length);
  return candidates[idx] ?? pool[0];
}
