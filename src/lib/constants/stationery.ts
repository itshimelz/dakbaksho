import type {
  FrameStyleId,
  InkColorId,
  LetterFontId,
  PaperStockId,
  SealEmblemId,
  StampId,
} from '@/types/postal';

export const ERA_YEAR_SHIFT = 140; // 2026 -> 1886
export const MAX_LETTER_WORDS = 250;

export const PAPERS: readonly { id: PaperStockId; label: string; bgHex: string; gaslampHex: string }[] = [
  { id: 'stock-cream', label: 'Cream Laid', bgHex: '#F5EFE0', gaslampHex: '#E6D6B7' },
  { id: 'stock-parchment', label: 'Aged Parchment', bgHex: '#ECE0C6', gaslampHex: '#DBC7A2' },
  { id: 'stock-foreign', label: 'Foreign Post', bgHex: '#F3F0E9', gaslampHex: '#E2D5BC' },
  { id: 'stock-botanical', label: 'Botanical', bgHex: '#EFF0E4', gaslampHex: '#DDD2B6' },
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
  // English — Official
  {
    id: 'font-literary',
    label: 'Literary Serif',
    lang: 'en',
    category: 'official',
    sample: 'Dear Friend',
    cssFamily: 'var(--font-body)',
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
  // English — Handwritten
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
  // Bengali — Official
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
  // Bengali — Handwritten
  {
    id: 'font-bn-hand',
    label: 'বাংলা হাতের লেখা',
    lang: 'bn',
    category: 'handwritten',
    sample: 'ইতি তোমারই',
    cssFamily: 'var(--font-bn-hand)',
  },
  {
    id: 'font-bn-calligraphy',
    label: 'চারুলিপি',
    lang: 'bn',
    category: 'handwritten',
    sample: 'স্নেহের চিঠি',
    cssFamily: 'var(--font-bn-calligraphy)',
  },
];

export const STAMPS: readonly {
  id: StampId;
  label: string;
  sub: string;
  color: string;
  glyph: 'arch' | 'ship' | 'wheel' | 'crown';
}[] = [
  { id: 'bengal', label: '1 Anna', sub: 'BENGAL', color: '#8B3A2B', glyph: 'arch' },
  { id: 'packet', label: '1 Penny', sub: 'PACKET', color: '#24415A', glyph: 'ship' },
  { id: 'rail', label: '25 Cts', sub: 'RAILWAY', color: '#35513E', glyph: 'wheel' },
  { id: 'imperial', label: '2 Cents', sub: 'POST', color: '#5A2B43', glyph: 'crown' },
];

export const SEALS: readonly { id: SealEmblemId; label: string }[] = [
  { id: 'rose', label: 'Rose' },
  { id: 'compass', label: 'Compass' },
  { id: 'owl', label: 'Owl' },
  { id: 'anchor', label: 'Anchor' },
  { id: 'monogram', label: 'Initials' },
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
export const STAMP_MAP = Object.fromEntries(STAMPS.map((s) => [s.id, s]));
export const SEAL_MAP = Object.fromEntries(SEALS.map((s) => [s.id, s]));
