import callingCardNotes from '@/lib/data/calling-card-notes.json';

export type CallingCardNoteLang = 'en' | 'bn';

const NOTES_BY_LANG: Record<CallingCardNoteLang, readonly string[]> = {
  en: callingCardNotes.en,
  bn: callingCardNotes.bn,
};

export function getCallingCardNotes(lang: CallingCardNoteLang): readonly string[] {
  return NOTES_BY_LANG[lang] ?? NOTES_BY_LANG.en;
}

export function pickRandomCallingCardNote(
  lang: CallingCardNoteLang,
  exclude?: string
): string {
  const list = getCallingCardNotes(lang);
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];
  let idx = Math.floor(Math.random() * list.length);
  if (exclude && list[idx] === exclude) {
    idx = (idx + 1) % list.length;
  }
  return list[idx];
}
