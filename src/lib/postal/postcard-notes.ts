import postcardNotes from '@/lib/data/postcard-notes.json';

export type PostcardNoteLang = 'en' | 'bn';

const NOTES_BY_LANG: Record<PostcardNoteLang, readonly string[]> = {
  en: postcardNotes.en,
  bn: postcardNotes.bn,
};

export function getPostcardNotes(lang: PostcardNoteLang): readonly string[] {
  return NOTES_BY_LANG[lang] ?? NOTES_BY_LANG.en;
}

export function getDefaultPostcardNote(lang: PostcardNoteLang): string {
  const list = getPostcardNotes(lang);
  return list[0] ?? '';
}

export function pickRandomPostcardNote(lang: PostcardNoteLang, exclude?: string): string {
  const list = getPostcardNotes(lang);
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];
  let idx = Math.floor(Math.random() * list.length);
  if (exclude && list[idx] === exclude) {
    idx = (idx + 1) % list.length;
  }
  return list[idx];
}
