import { hasLetterContent } from '@/lib/postal/server-letter';
import type { LetterRecord } from '@/types/postal';

function preserveLoadedBody(
  prevById: Map<string, LetterRecord>,
  incoming: LetterRecord
): LetterRecord {
  if (incoming.bodyLoaded === true && hasLetterContent(incoming)) {
    return incoming;
  }
  const existing = prevById.get(incoming.id);
  if (!existing || existing.bodyLoaded !== true || !hasLetterContent(existing)) {
    return incoming;
  }
  return {
    ...incoming,
    salutation: existing.salutation,
    body: existing.body,
    closing: existing.closing,
    bodyLoaded: true,
    encryptedPayload: existing.encryptedPayload ?? incoming.encryptedPayload,
    payloadIv: existing.payloadIv ?? incoming.payloadIv,
    recipientWrappedKey: existing.recipientWrappedKey ?? incoming.recipientWrappedKey,
    senderWrappedKey: existing.senderWrappedKey ?? incoming.senderWrappedKey,
  };
}

export function mergeHeadSyncLetters(
  prev: LetterRecord[],
  serverLetters: LetterRecord[],
  preserveOlder: boolean
): LetterRecord[] {
  const prevById = new Map(prev.map((l) => [l.id, l]));
  const hydratedHead = serverLetters.map((letter) => preserveLoadedBody(prevById, letter));
  if (!preserveOlder || hydratedHead.length === 0) {
    return hydratedHead;
  }
  const serverIds = new Set(hydratedHead.map((l) => l.id));
  let oldestServerSentAtMs = Infinity;
  for (const letter of hydratedHead) {
    if (letter.sentAtMs < oldestServerSentAtMs) {
      oldestServerSentAtMs = letter.sentAtMs;
    }
  }
  const olderKept = prev.filter(
    (letter) => !serverIds.has(letter.id) && letter.sentAtMs <= oldestServerSentAtMs
  );
  if (olderKept.length === 0) {
    return hydratedHead;
  }
  return [...hydratedHead, ...olderKept].sort((a, b) => b.sentAtMs - a.sentAtMs);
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
