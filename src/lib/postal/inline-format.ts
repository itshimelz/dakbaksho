export type InlineFormatCommand =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikeThrough'
  | 'removeFormat';

export interface FormatStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
}

export interface FormatSegment extends FormatStyle {
  text: string;
}

const DELIMITERS: readonly { marker: string; key: keyof FormatStyle }[] = [
  { marker: '**', key: 'bold' },
  { marker: '__', key: 'underline' },
  { marker: '~~', key: 'strike' },
  { marker: '*', key: 'italic' },
];

function pushSegment(out: FormatSegment[], text: string, style: FormatStyle): void {
  if (!text) return;
  const prev = out[out.length - 1];
  if (
    prev &&
    Boolean(prev.bold) === Boolean(style.bold) &&
    Boolean(prev.italic) === Boolean(style.italic) &&
    Boolean(prev.underline) === Boolean(style.underline) &&
    Boolean(prev.strike) === Boolean(style.strike)
  ) {
    prev.text += text;
    return;
  }
  const seg: FormatSegment = { text };
  if (style.bold) seg.bold = true;
  if (style.italic) seg.italic = true;
  if (style.underline) seg.underline = true;
  if (style.strike) seg.strike = true;
  out.push(seg);
}

function findClosingMarker(input: string, marker: string, from: number): number {
  let idx = input.indexOf(marker, from);
  while (idx !== -1) {
    if (marker === '*' && input[idx + 1] === '*') {
      idx = input.indexOf(marker, idx + 2);
      continue;
    }
    if (marker === '**' && input[idx + 2] === '*') {
      idx += 1;
      continue;
    }
    const before = input[idx - 1];
    if (before && !/\s/.test(before)) {
      return idx;
    }
    idx = input.indexOf(marker, idx + marker.length);
  }
  return -1;
}

function parseRecursive(input: string, style: FormatStyle, out: FormatSegment[]): void {
  let i = 0;
  let plain = '';

  const flush = () => {
    if (plain) {
      pushSegment(out, plain, style);
      plain = '';
    }
  };

  while (i < input.length) {
    let matched = false;
    for (const { marker, key } of DELIMITERS) {
      if (style[key]) continue;
      if (!input.startsWith(marker, i)) continue;
      const nextChar = input[i + marker.length];
      if (!nextChar || /\s/.test(nextChar)) continue;
      if (marker === '*' && input[i + 1] === '*') continue;
      const closeIdx = findClosingMarker(input, marker, i + marker.length);
      if (closeIdx === -1 || closeIdx === i + marker.length) continue;
      const inner = input.slice(i + marker.length, closeIdx);
      flush();
      parseRecursive(inner, { ...style, [key]: true }, out);
      i = closeIdx + marker.length;
      matched = true;
      break;
    }
    if (!matched) {
      plain += input[i];
      i += 1;
    }
  }
  flush();
}

export function parseInlineFormat(text: string): FormatSegment[] {
  if (!text) return [];
  const out: FormatSegment[] = [];
  parseRecursive(text.replace(/\r\n/g, '\n'), {}, out);
  return out;
}

export function stripInlineFormat(text: string): string {
  if (!text) return '';
  return parseInlineFormat(text)
    .map((s) => s.text)
    .join('');
}

export function segmentsToInlineMarkup(segments: FormatSegment[]): string {
  return segments.map((seg) => wrapWithMarkup(seg.text, seg)).join('');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function inlineMarkupToSafeHtml(text: string): string {
  if (!text) return '';
  const segments = parseInlineFormat(text);
  return segments
    .map((seg) => {
      let html = escapeHtml(seg.text).replace(/\n/g, '<br>');
      if (seg.italic) html = `<em>${html}</em>`;
      if (seg.bold) html = `<strong>${html}</strong>`;
      if (seg.underline) html = `<u>${html}</u>`;
      if (seg.strike) html = `<s>${html}</s>`;
      return html;
    })
    .join('');
}

function wrapWithMarkup(text: string, style: FormatStyle): string {
  if (!text) return '';
  const lead = text.match(/^\s*/)?.[0] ?? '';
  const trail = text.match(/\s*$/)?.[0] ?? '';
  const core = text.slice(lead.length, text.length - trail.length);
  if (!core) return text;
  let wrapped = core;
  if (style.italic) wrapped = `*${wrapped}*`;
  if (style.bold) wrapped = `**${wrapped}**`;
  if (style.underline) wrapped = `__${wrapped}__`;
  if (style.strike) wrapped = `~~${wrapped}~~`;
  return `${lead}${wrapped}${trail}`;
}

function readElementStyle(el: HTMLElement, inherited: FormatStyle): FormatStyle {
  const tag = el.tagName.toUpperCase();
  const next: FormatStyle = { ...inherited };
  if (tag === 'STRONG' || tag === 'B') next.bold = true;
  if (tag === 'EM' || tag === 'I') next.italic = true;
  if (tag === 'U') next.underline = true;
  if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') next.strike = true;

  const fw = el.style?.fontWeight;
  if (fw === 'bold' || fw === 'bolder' || (fw && Number(fw) >= 600)) {
    next.bold = true;
  }
  if (el.style?.fontStyle === 'italic') {
    next.italic = true;
  }
  const td = el.style?.textDecorationLine || el.style?.textDecoration || '';
  if (td.includes('underline')) next.underline = true;
  if (td.includes('line-through')) next.strike = true;
  return next;
}

const BLOCK_TAGS = new Set(['DIV', 'P', 'LI', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

export function domToInlineMarkup(root: HTMLElement): string {
  const parts: string[] = [];

  const emitNewline = () => {
    const last = parts[parts.length - 1];
    if (!last || !last.endsWith('\n')) {
      parts.push('\n');
    }
  };

  const walk = (node: Node, style: FormatStyle) => {
    if (node.nodeType === 3) {
      const value = (node.nodeValue || '').replace(/\u00a0/g, ' ');
      if (value) {
        parts.push(wrapWithMarkup(value, style));
      }
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IMG') return;
    if (tag === 'BR') {
      parts.push('\n');
      return;
    }

    const isBlock = el !== root && BLOCK_TAGS.has(tag);
    if (isBlock && parts.length > 0) {
      emitNewline();
    }

    const nextStyle = readElementStyle(el, style);
    for (let i = 0; i < el.childNodes.length; i += 1) {
      walk(el.childNodes[i], nextStyle);
    }
  };

  walk(root, {});
  const joined = parts.join('');
  if (joined === '\n' || joined.replace(/\n/g, '').trim() === '') {
    return joined.replace(/\n/g, '').trim();
  }
  return joined.replace(/\n+$/g, (match) => (match.length > 1 ? '\n' : ''));
}

export function getFormatCommandFromKeyEvent(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): InlineFormatCommand | null {
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();

  if (mod && !e.altKey && !e.shiftKey) {
    if (k === 'b') return 'bold';
    if (k === 'i') return 'italic';
    if (k === 'u') return 'underline';
    if (k === '\\') return 'removeFormat';
  }
  if (mod && e.shiftKey && !e.altKey && k === 'x') {
    return 'strikeThrough';
  }
  if (e.altKey && e.shiftKey && !mod && (k === '5' || e.key === '%')) {
    return 'strikeThrough';
  }
  return null;
}
