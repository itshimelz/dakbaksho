import type {
  RandomNoteKind,
  RandomNoteLanguage,
  RandomNoteMood,
} from '@/types/random-notes';

export const PROMPT_LANGS: readonly RandomNoteLanguage[] = ['en', 'bn'];
export const PROMPT_KINDS: readonly RandomNoteKind[] = ['note', 'question'];
export const PROMPT_MOODS: readonly RandomNoteMood[] = [
  'warm',
  'nostalgic',
  'rainy',
  'travel',
  'evening',
  'cheerful',
  'curious',
];

export interface AdminPromptRecord {
  promptId: string;
  slug: string;
  lang: RandomNoteLanguage;
  kind: RandomNoteKind;
  mood: RandomNoteMood;
  body: string;
  isActive: boolean;
  createdAt: string;
}
