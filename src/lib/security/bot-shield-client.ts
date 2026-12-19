'use client';

const encoder = new TextEncoder();

function hasLeadingZeroBits(digest: Uint8Array, bits: number): boolean {
  let remaining = bits;
  for (let i = 0; i < digest.length && remaining > 0; i++) {
    const byte = digest[i] ?? 0;
    if (remaining >= 8) {
      if (byte !== 0) return false;
      remaining -= 8;
    } else {
      const mask = 0xff << (8 - remaining);
      return (byte & mask) === 0;
    }
  }
  return remaining <= 0;
}

export async function solveBotChallenge(nonce: string, difficultyBits: number): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this browser.');
  }
  for (let counter = 0; counter < 2_000_000; counter++) {
    const data = encoder.encode(`${nonce}:${counter}`);
    const digest = new Uint8Array(await subtle.digest('SHA-256', data));
    if (hasLeadingZeroBits(digest, difficultyBits)) {
      return String(counter);
    }
    if (counter > 0 && counter % 1024 === 0) {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 0);
      });
    }
  }
  throw new Error('Unable to complete browser verification challenge.');
}
