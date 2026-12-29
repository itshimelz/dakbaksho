import { STAMPS, STAMP_MAP } from '@/lib/stamps';
import type {
  FrameStyleId,
  InkColorId,
  LetterFontId,
  PaperStockId,
  SealEmblemId,
  StampId,
} from '@/types/postal';

export const MAX_LETTER_WORDS = 500;

export const PAPERS: readonly {
  id: PaperStockId;
  label: string;
  bgHex: string;
  gaslampHex: string;
  textureUrl: string;
  textureOpacity: number;
}[] = [
  {
    id: 'stock-cream',
    label: 'Cream Laid',
    bgHex: '#F5EFE0',
    gaslampHex: '#E6D6B7',
    textureUrl: '/assets/textures/paper-laid.webp',
    textureOpacity: 0.50,
  },
  {
    id: 'stock-parchment',
    label: 'Aged Parchment',
    bgHex: '#ECE0C6',
    gaslampHex: '#DBC7A2',
    textureUrl: '/assets/textures/paper-parchment.webp',
    textureOpacity: 0.52,
  },
  {
    id: 'stock-foreign',
    label: 'Foreign Post',
    bgHex: '#F3F0E9',
    gaslampHex: '#E2D5BC',
    textureUrl: '/assets/textures/paper-foreign.webp',
    textureOpacity: 0.42,
  },
  {
    id: 'stock-botanical',
    label: 'Botanical',
    bgHex: '#EFF0E4',
    gaslampHex: '#DDD2B6',
    textureUrl: '/assets/textures/paper-botanical.webp',
    textureOpacity: 0.48,
  },
  {
    id: 'stock-aged',
    label: 'Old Vintage Paper',
    bgHex: '#DFC89E',
    gaslampHex: '#CBB082',
    textureUrl: '/assets/textures/paper-aged.webp',
    textureOpacity: 0.58,
  },
  {
    id: 'stock-lined',
    label: 'Lined Paper',
    bgHex: '#F7F2E6',
    gaslampHex: '#E5D8BD',
    textureUrl: '/assets/textures/paper-lined.webp',
    textureOpacity: 0.44,
  },
];

export const FRAMES: readonly { id: FrameStyleId; label: string }[] = [
  { id: 'frame-classic', label: 'Double Rule' },
  { id: 'frame-ornate', label: 'Brass Trim' },
  { id: 'frame-airmail', label: 'Par Avion' },
  { id: 'frame-plain', label: 'Plain Deckle' },
];

export const INKS: readonly { id: InkColorId; label: string; hex: string }[] = [
  { id: 'ink-sepia', label: 'Iron-Gall', hex: '#2B1F17' },
  { id: 'ink-indigo', label: 'Indigo', hex: '#1C2B42' },
  { id: 'ink-pine', label: 'Pine', hex: '#1F3B2C' },
  { id: 'ink-charcoal', label: 'Charcoal', hex: '#222222' },
];

export interface FontMeta {
  id: LetterFontId;
  label: string;
  lang: 'en' | 'bn';
  category: 'official' | 'handwritten';
  sample: string;
  cssFamily: string;
}

export const FONTS: readonly FontMeta[] = [
  {
    id: 'font-literary',
    label: 'Literary Serif',
    lang: 'en',
    category: 'official',
    sample: 'Dear Friend',
    cssFamily: 'var(--font-literary)',
  },
  {
    id: 'font-chancery',
    label: 'Chancery Formal',
    lang: 'en',
    category: 'official',
    sample: 'Official Post',
    cssFamily: 'var(--font-chancery)',
  },
  {
    id: 'font-gazette',
    label: 'Imperial Gazette',
    lang: 'en',
    category: 'official',
    sample: 'Royal Dispatch',
    cssFamily: 'var(--font-gazette)',
  },
  {
    id: 'font-typewriter',
    label: 'Telegraph Type',
    lang: 'en',
    category: 'official',
    sample: 'GPO · 1886',
    cssFamily: 'var(--font-stamp)',
  },
  {
    id: 'font-hand',
    label: 'Quill Script',
    lang: 'en',
    category: 'handwritten',
    sample: 'Yours truly',
    cssFamily: 'var(--font-hand)',
  },
  {
    id: 'font-cursive',
    label: 'Epistolary Cursive',
    lang: 'en',
    category: 'handwritten',
    sample: 'My Dearest',
    cssFamily: 'var(--font-cursive)',
  },
  {
    id: 'font-inkpen',
    label: 'Fountain Pen',
    lang: 'en',
    category: 'handwritten',
    sample: 'By candlelight',
    cssFamily: 'var(--font-inkpen)',
  },
  {
    id: 'font-bn-serif',
    label: 'বাংলা সাহিত্য',
    lang: 'bn',
    category: 'official',
    sample: 'প্রিয় সুহৃদ',
    cssFamily: 'var(--font-bn-serif)',
  },
  {
    id: 'font-bn-official',
    label: 'দাপ্তরিক বাংলা',
    lang: 'bn',
    category: 'official',
    sample: 'সরকারি ডাক',
    cssFamily: 'var(--font-bn-official)',
  },
  {
    id: 'font-bn-classic',
    label: 'ক্লাসিক পুঁথি',
    lang: 'bn',
    category: 'official',
    sample: 'ঢাকা · ১৮৮৬',
    cssFamily: 'var(--font-bn-classic)',
  },
  {
    id: 'font-bn-calligraphy',
    label: 'চারুলিপি',
    lang: 'bn',
    category: 'handwritten',
    sample: 'স্নেহের চিঠি',
    cssFamily: 'var(--font-bn-calligraphy)',
  },
  {
    id: 'font-bn-nobin',
    label: 'আলিনূর নবীন',
    lang: 'bn',
    category: 'handwritten',
    sample: 'প্রিয় সম্ভাষণ',
    cssFamily: 'var(--font-bn-nobin)',
  },
];

export { STAMPS, STAMP_MAP };

export const SEALS: readonly { id: SealEmblemId; label: string }[] = [
  { id: 'rose', label: 'Rose' },
  { id: 'compass', label: 'Compass' },
  { id: 'owl', label: 'Owl' },
  { id: 'anchor', label: 'Anchor' },
  { id: 'monogram', label: 'Initials' },
  { id: 'heart', label: 'Heart' },
];

export const WAX_COLORS: readonly { id: string; label: string }[] = [
  { id: '#7A1F1F', label: 'Oxblood' },
  { id: '#254736', label: 'Pine' },
  { id: '#22364E', label: 'Prussian' },
  { id: '#8A611C', label: 'Ochre' },
  { id: '#2A2522', label: 'Obsidian' },
];

export const PAPER_MAP = Object.fromEntries(PAPERS.map((p) => [p.id, p]));
export const FRAME_MAP = Object.fromEntries(FRAMES.map((f) => [f.id, f]));
export const INK_MAP = Object.fromEntries(INKS.map((i) => [i.id, i]));
export const FONT_MAP = Object.fromEntries(FONTS.map((f) => [f.id, f])) as Record<LetterFontId, FontMeta>;
export const SEAL_MAP = Object.fromEntries(SEALS.map((s) => [s.id, s]));

export interface StationeryTheme {
  paper: PaperStockId;
  frame: FrameStyleId;
  ink: InkColorId;
  font: LetterFontId;
  stamp: StampId;
  seal: SealEmblemId;
  waxColor: string;
}

function pickDifferent<T>(items: readonly T[], exclude?: T): T {
  const pool =
    exclude !== undefined && items.length > 1
      ? items.filter((item) => item !== exclude)
      : items;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function pickRandomStationery(exclude?: Partial<StationeryTheme>): StationeryTheme {
  const preferBn = exclude?.font ? FONT_MAP[exclude.font]?.lang === 'bn' : false;
  const fontPool = FONTS.filter((f) => (preferBn ? f.lang === 'bn' : f.lang === 'en')).map(
    (f) => f.id
  );
  return {
    paper: pickDifferent(
      PAPERS.map((p) => p.id),
      exclude?.paper
    ),
    frame: pickDifferent(
      FRAMES.map((f) => f.id),
      exclude?.frame
    ),
    ink: pickDifferent(
      INKS.map((i) => i.id),
      exclude?.ink
    ),
    font: pickDifferent(fontPool, exclude?.font),
    stamp: pickDifferent(
      STAMPS.map((s) => s.id),
      exclude?.stamp
    ),
    seal: pickDifferent(
      SEALS.map((s) => s.id),
      exclude?.seal
    ),
    waxColor: pickDifferent(
      WAX_COLORS.map((w) => w.id),
      exclude?.waxColor
    ),
  };
}

export function isSameStationeryTheme(a: StationeryTheme, b: StationeryTheme): boolean {
  return (
    a.paper === b.paper &&
    a.frame === b.frame &&
    a.ink === b.ink &&
    a.font === b.font &&
    a.stamp === b.stamp &&
    a.seal === b.seal &&
    a.waxColor.toLowerCase() === b.waxColor.toLowerCase()
  );
}
