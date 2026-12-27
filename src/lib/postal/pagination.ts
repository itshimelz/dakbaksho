import type { LetterRecord } from '@/types/postal';

export function mergeHeadSyncLetters(
  prev: LetterRecord[],
  serverLetters: LetterRecord[],
  preserveOlder: boolean
): LetterRecord[] {
  if (!preserveOlder || serverLetters.length === 0) {
    return serverLetters;
  }
  const serverIds = new Set(serverLetters.map((l) => l.id));
  let oldestServerSentAtMs = Infinity;
  for (const letter of serverLetters) {
    if (letter.sentAtMs < oldestServerSentAtMs) {
      oldestServerSentAtMs = letter.sentAtMs;
    }
  }
  const olderKept = prev.filter(
    (letter) => !serverIds.has(letter.id) && letter.sentAtMs <= oldestServerSentAtMs
  );
  if (olderKept.length === 0) {
    return serverLetters;
  }
  return [...serverLetters, ...olderKept].sort((a, b) => b.sentAtMs - a.sentAtMs);
}

export function appendOlderLetters(
  prev: LetterRecord[],
  olderLetters: LetterRecord[]
): LetterRecord[] {
  if (olderLetters.length === 0) {
    return prev;
  }
  const seenIds = new Set(prev.map((l) => l.id));
  const additions = olderLetters.filter((letter) => !seenIds.has(letter.id));
  if (additions.length === 0) {
    return prev;
  }
  return [...prev, ...additions].sort((a, b) => b.sentAtMs - a.sentAtMs);
}
