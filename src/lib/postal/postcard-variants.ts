import type { LetterRecord, PostcardVariantId } from '@/types/postal';

export type { PostcardVariantId };

export type PostcardSurfaceContext = 'transit' | 'letterbox' | 'keepsakes' | 'stack';

export interface PostcardThemeMeta {
  id: PostcardVariantId;
  headerLabel: string;
  rubberStamp: string;
  stampTone: 'crimson' | 'ink' | 'slate';
  stripeMode: 'none' | 'bottom' | 'left' | 'frame';
  emblem: 'anchor' | 'wings' | 'envelope' | 'none';
  showDivider: boolean;
}

export const POSTCARD_THEMES: Record<PostcardVariantId, PostcardThemeMeta> = {
  'express-ribbon': {
    id: 'express-ribbon',
    headerLabel: 'AIR MAIL',
    rubberStamp: 'EXPRESS',
    stampTone: 'crimson',
    stripeMode: 'bottom',
    emblem: 'wings',
    showDivider: true,
  },
  'airmail-frame': {
    id: 'airmail-frame',
    headerLabel: 'POSTCARD',
    rubberStamp: 'POST',
    stampTone: 'slate',
    stripeMode: 'frame',
    emblem: 'anchor',
    showDivider: false,
  },
  'kraft-post': {
    id: 'kraft-post',
    headerLabel: 'POST',
    rubberStamp: 'APPROVED',
    stampTone: 'crimson',
    stripeMode: 'none',
    emblem: 'anchor',
    showDivider: false,
  },
  'archival-cream': {
    id: 'archival-cream',
    headerLabel: 'POSTCARD',
    rubberStamp: 'APPROVED',
    stampTone: 'ink',
    stripeMode: 'none',
    emblem: 'none',
    showDivider: false,
  },
  'sky-airmail': {
    id: 'sky-airmail',
    headerLabel: 'AIR MAIL',
    rubberStamp: 'POST',
    stampTone: 'slate',
    stripeMode: 'frame',
    emblem: 'none',
    showDivider: true,
  },
  'ribbon-slate': {
    id: 'ribbon-slate',
    headerLabel: 'AIR MAIL',
    rubberStamp: 'AIR POST',
    stampTone: 'slate',
    stripeMode: 'left',
    emblem: 'wings',
    showDivider: false,
  },
  'ivory-post': {
    id: 'ivory-post',
    headerLabel: 'POST OFFICE',
    rubberStamp: 'APPROVED',
    stampTone: 'ink',
    stripeMode: 'none',
    emblem: 'envelope',
    showDivider: true,
  },
};

const ALL_VARIANT_IDS: readonly PostcardVariantId[] = [
  'airmail-frame',
  'kraft-post',
  'archival-cream',
  'sky-airmail',
  'ribbon-slate',
  'ivory-post',
];

const INTERNATIONAL_POOL: readonly PostcardVariantId[] = [
  'airmail-frame',
  'sky-airmail',
  'ribbon-slate',
];

const KEEPSAKES_POOL: readonly PostcardVariantId[] = [
  'archival-cream',
  'kraft-post',
  'ivory-post',
];

const TRANSIT_OUTGOING_POOL: readonly PostcardVariantId[] = [
  'ribbon-slate',
  'airmail-frame',
  'kraft-post',
];

const TRANSIT_INCOMING_POOL: readonly PostcardVariantId[] = [
  'sky-airmail',
  'archival-cream',
  'ivory-post',
];

const ANONYMOUS_POOL: readonly PostcardVariantId[] = [
  'kraft-post',
  'ivory-post',
  'archival-cream',
];

function fnv1aHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function pickPostcardVariant(
  letter: Pick<LetterRecord, 'id' | 'direction' | 'senderType' | 'carrier' | 'distanceKm'> & {
    postage?: string;
    express?: boolean;
    postcardVariant?: PostcardVariantId;
  },
  context: PostcardSurfaceContext
): PostcardThemeMeta {
  const isExpress =
    Boolean(letter.express) || Boolean(letter.postage?.toLowerCase().includes('express'));
  if (isExpress) {
    return POSTCARD_THEMES['express-ribbon'];
  }
  if (
    letter.postcardVariant &&
    letter.postcardVariant !== 'express-ribbon' &&
    POSTCARD_THEMES[letter.postcardVariant]
  ) {
    return POSTCARD_THEMES[letter.postcardVariant];
  }
  let pool: readonly PostcardVariantId[];
  if (letter.carrier === 'Ocean Mail Steamer' || letter.distanceKm >= 1500) {
    pool = INTERNATIONAL_POOL;
  } else if (context === 'keepsakes') {
    pool = KEEPSAKES_POOL;
  } else if (context === 'transit') {
    pool = letter.direction === 'outgoing' ? TRANSIT_OUTGOING_POOL : TRANSIT_INCOMING_POOL;
  } else if (letter.senderType === 'ANONYMOUS') {
    pool = ANONYMOUS_POOL;
  } else {
    pool = ALL_VARIANT_IDS;
  }
  const idx = fnv1aHash(letter.id) % pool.length;
  return POSTCARD_THEMES[pool[idx]];
}
