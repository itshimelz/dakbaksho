'use client';

import { useQuery } from '@tanstack/react-query';
import { getRandomNotesByLanguage } from '@/lib/constants/random-notes';
import type { RandomNoteKind, RandomNoteLanguage, RandomPostcardNote } from '@/types/random-notes';

export const PROMPT_QUERY_KEYS = {
  byLang: (lang: RandomNoteLanguage, kind?: RandomNoteKind) =>
    ['postal-prompts', lang, kind ?? 'all'] as const,
};

async function fetchPostalPrompts(
  lang: RandomNoteLanguage,
  kind?: RandomNoteKind
): Promise<readonly RandomPostcardNote[]> {
  const params = new URLSearchParams({ lang });
  if (kind) params.set('kind', kind);
  const res = await fetch(`/api/prompts?${params.toString()}`);
  if (!res.ok) {
    return getRandomNotesByLanguage(lang, kind);
  }
  const data = (await res.json()) as { prompts?: RandomPostcardNote[] };
  if (Array.isArray(data.prompts) && data.prompts.length > 0) {
    return data.prompts;
  }
  return getRandomNotesByLanguage(lang, kind);
}

export function usePostalPrompts(lang: RandomNoteLanguage, kind?: RandomNoteKind) {
  return useQuery({
    queryKey: PROMPT_QUERY_KEYS.byLang(lang, kind),
    queryFn: () => fetchPostalPrompts(lang, kind),
    initialData: () => getRandomNotesByLanguage(lang, kind),
    staleTime: 10 * 60_000,
  });
}
