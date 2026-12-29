import { blobToDataUrl, getNativeBridge } from '@/lib/native-bridge';
import { getCityById } from '@/lib/constants/cities';
import { isDefaultAnonymousSenderName, isOriginHidden } from '@/lib/postal/addressing';
import { FONT_MAP, INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import { parseInlineFormat, type FormatStyle } from '@/lib/postal/inline-format';
import {
  format1886Date,
  getInitials,
  hasNonAscii,
} from '@/lib/postal/transit';
import type { AttachedMusicTrack, LetterRecord, SealEmblemId } from '@/types/postal';

const WAVEFORM_BAR_COUNT = 28;

const paperTextureCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function loadCachedPaperTexture(src: string | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  let pending = paperTextureCache.get(src);
  if (!pending) {
    pending = loadImage(src).then((img) => {
      if (!img) paperTextureCache.delete(src);
      return img;
    });
    paperTextureCache.set(src, pending);
  }
  return pending;
}

function drawPaperStockTexture(
  ctx: CanvasRenderingContext2D,
  paperId: string,
  tileImg: HTMLImageElement | null,
  opacity: number,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  if (tileImg && tileImg.naturalWidth > 0 && tileImg.naturalHeight > 0) {
    const pattern = ctx.createPattern(tileImg, 'repeat');
    if (pattern) {
      const targetTilePx = 320;
      const sx = targetTilePx / tileImg.naturalWidth;
      const sy = targetTilePx / tileImg.naturalHeight;
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = opacity;
      ctx.translate(x, y);
      ctx.scale(sx, sy);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w / sx, h / sy);
      ctx.restore();
    }
  }

  if (paperId === 'stock-parchment') {
    const grad = ctx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.48,
      Math.min(w, h) * 0.16,
      x + w * 0.5,
      y + h * 0.5,
      Math.max(w, h) * 0.74
    );
    grad.addColorStop(0, 'rgba(252, 246, 232, 0.22)');
    grad.addColorStop(0.62, 'rgba(252, 246, 232, 0)');
    grad.addColorStop(1, 'rgba(128, 96, 54, 0.08)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  } else if (paperId === 'stock-foreign') {
    const sheen = ctx.createLinearGradient(x, y, x + w, y + h);
    sheen.addColorStop(0, 'rgba(255, 255, 252, 0.24)');
    sheen.addColorStop(0.48, 'rgba(255, 255, 252, 0)');
    sheen.addColorStop(1, 'rgba(164, 152, 134, 0.08)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w, h);
  } else if (paperId === 'stock-botanical') {
    const grad = ctx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.5,
      Math.min(w, h) * 0.18,
      x + w * 0.5,
      y + h * 0.5,
      Math.max(w, h) * 0.74
    );
    grad.addColorStop(0, 'rgba(250, 252, 244, 0.20)');
    grad.addColorStop(0.65, 'rgba(250, 252, 244, 0)');
    grad.addColorStop(1, 'rgba(112, 118, 88, 0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  }

  ctx.restore();
}

async function svgMarkupToImage(svgMarkup: string): Promise<HTMLImageElement | null> {
  try {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = await loadImage(url);
    URL.revokeObjectURL(url);
    return img;
  } catch {
    return null;
  }
}

async function svgElementToImage(
  svgEl: SVGElement | null,
  bnSerifFont: string
): Promise<HTMLImageElement | null> {
  if (!svgEl) return null;
  try {
    const clone = svgEl.cloneNode(true) as SVGElement;
    if (!clone.getAttribute('xmlns')) {
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }
    const textEls = clone.querySelectorAll('text');
    for (const el of textEls) {
      const ff = el.getAttribute('font-family');
      if (ff && ff.includes('var(--font-bn-serif)')) {
        el.setAttribute('font-family', ff.replace('var(--font-bn-serif)', bnSerifFont));
      }
    }
    const serialized = new XMLSerializer().serializeToString(clone);
    return await svgMarkupToImage(serialized);
  } catch {
    return null;
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildWaxSealSvgMarkup(
  sealId: SealEmblemId,
  initials: string,
  color: string,
  bnSerifFont: string
): string {
  const isNonLatin = hasNonAscii(initials);
  const safeColor = escapeXml(color || '#7A1F1F');
  if (sealId === 'heart') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 48 48" fill="none"><path d="M24 43.2C22.4 42 15.8 36.7 10.6 31.2C5.2 25.5 3.1 20.5 3.8 14.9C4.5 9.4 9.1 5.6 14.7 5.7C18.6 5.8 21.8 7.8 24 11.4C26.2 7.8 29.4 5.8 33.3 5.7C38.9 5.6 43.5 9.4 44.2 14.9C44.9 20.5 42.8 25.5 37.4 31.2C32.2 36.7 25.6 42 24 43.2Z" fill="${safeColor}" stroke="#241C18" stroke-width="1.45" stroke-linejoin="round"/><path d="M8.6 16.5C8.5 12.1 11.5 9.2 15.5 9.4C17.8 9.5 19.6 10.7 21 12.7" stroke="#F6EFE0" stroke-width="1.2" stroke-linecap="round" opacity="0.34"/><path d="M24 37.6C19.6 34.1 14.7 29.9 11.5 26C8.1 21.9 7.6 17.9 8.7 14.4C9.7 11.1 12.6 9.5 15.7 9.7C18.8 9.9 21.6 11.8 24 15.6C26.4 11.8 29.2 9.9 32.3 9.7C35.4 9.5 38.3 11.1 39.3 14.4C40.4 17.9 39.9 21.9 36.5 26C33.3 29.9 28.4 34.1 24 37.6Z" stroke="#241C18" stroke-width="0.95" opacity="0.4" stroke-linejoin="round"/><path d="M24 35.6C20.2 32.5 15.9 28.8 13.1 25.3C10.2 21.8 9.8 18.4 10.8 15.4C11.6 12.9 13.8 11.7 16.2 11.9C18.8 12.1 21.4 13.8 24 17.6C26.6 13.8 29.2 12.1 31.8 11.9C34.2 11.7 36.4 12.9 37.2 15.4C38.2 18.4 37.8 21.8 34.9 25.3C32.1 28.8 27.8 32.5 24 35.6Z" stroke="#F6EFE0" stroke-width="0.9" stroke-dasharray="1.8 1.8" opacity="0.65" stroke-linejoin="round"/></svg>`;
  }
  const safeInitials = escapeXml(initials);
  let emblem = '';

  if (sealId === 'monogram') {
    const ff = isNonLatin ? `${bnSerifFont}, serif` : 'serif';
    emblem = `<text x="24" y="27.8" text-anchor="middle" font-family="${escapeXml(ff)}" font-weight="700" font-size="11.5" letter-spacing="${isNonLatin ? '0' : '0.8'}" fill="#F6EFE0">${safeInitials}</text><path d="M16.5 31.5H31.5" stroke="#F6EFE0" stroke-width="0.75" opacity="0.65"/>`;
  } else if (sealId === 'compass') {
    emblem = `<g stroke="#F6EFE0" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="9.5" stroke-width="0.85" opacity="0.6"/><path d="M24 12.5L26.8 21.2L35.5 24L26.8 26.8L24 35.5L21.2 26.8L12.5 24L21.2 21.2Z" stroke-width="1.25"/><circle cx="24" cy="24" r="1.7" fill="#F6EFE0" stroke="none"/></g>`;
  } else if (sealId === 'anchor') {
    emblem = `<g stroke="#F6EFE0" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="14.5" r="2.2" stroke-width="1.2"/><path d="M24 16.8V34.5M18.5 20.5H29.5" stroke-width="1.35"/><path d="M14.5 27.5C14.8 32 19 34.8 24 34.8C29 34.8 33.2 32 33.5 27.5" stroke-width="1.35"/><path d="M13 29L14.5 26.5L16.5 28.5M35 29L33.5 26.5L31.5 28.5" stroke-width="1.1"/></g>`;
  } else if (sealId === 'owl') {
    emblem = `<g stroke="#F6EFE0" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 16.5L19.5 18.5H28.5L31.5 16.5L30.5 24.5C30.5 29.8 27.8 33.2 24 34.5C20.2 33.2 17.5 29.8 17.5 24.5L16.5 16.5Z" stroke-width="1.2"/><circle cx="20.8" cy="22" r="2.1" stroke-width="1.15"/><circle cx="27.2" cy="22" r="2.1" stroke-width="1.15"/><path d="M23.2 24.5L24 26.2L24.8 24.5" stroke-width="1.15"/><path d="M20.5 29.5C22.2 28.2 25.8 28.2 27.5 29.5" stroke-width="1" opacity="0.8"/></g>`;
  } else {
    emblem = `<g stroke="#F6EFE0" stroke-linecap="round" stroke-linejoin="round"><path d="M24 14.5C26.4 14.5 28 16.2 27.6 18.3C29.8 18.2 31.8 19.9 31.4 22.1C33 23.6 32.5 26.5 30.4 27.5C30.4 29.8 28.3 31.6 26.1 31.1C24.8 32.9 22 32.9 20.8 31.1C18.5 31.5 16.6 29.7 16.7 27.5C14.7 26.4 14.3 23.6 15.9 22.1C15.5 19.9 17.5 18.2 19.7 18.3C19.4 16.2 21.5 14.5 24 14.5Z" stroke-width="1.15"/><circle cx="24" cy="23.5" r="4.2" stroke-width="1.1"/><circle cx="24" cy="23.5" r="1.6" fill="#F6EFE0" stroke="none"/></g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 48 48" fill="none"><path d="M24 2.5C29.4 2.4 33.4 4.8 36.8 6.8C40.4 8.9 44.2 12.1 44.9 17.5C45.5 22.1 45.8 25.9 44.1 30.8C42.5 35.6 39.2 40.6 34.1 43.2C29.4 45.6 25.1 45.3 20.1 44.8C14.8 44.3 9.7 42.3 6.8 37.9C3.9 33.5 2.4 28.4 2.8 23.1C3.2 17.7 4.7 12.8 8.7 8.9C12.7 5 18.1 2.6 24 2.5Z" fill="${safeColor}" stroke="#241C18" stroke-width="1.45"/><path d="M9.5 14.5C12.5 8.8 18.8 6 25.5 6.4C30.2 6.7 34.4 8.9 37.2 12.3" stroke="#F6EFE0" stroke-width="1.15" stroke-linecap="round" opacity="0.35"/><circle cx="24" cy="24" r="15.5" stroke="#241C18" stroke-width="1" opacity="0.45"/><circle cx="24" cy="24" r="14.2" stroke="#F6EFE0" stroke-width="0.95" stroke-dasharray="1.8 1.8" opacity="0.72"/>${emblem}</svg>`;
}

function resolveCssFont(varExpr: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const probe = document.createElement('span');
  probe.style.fontFamily = varExpr;
  probe.style.position = 'absolute';
  probe.style.visibility = 'hidden';
  document.body.appendChild(probe);
  const computed = getComputedStyle(probe).fontFamily || fallback;
  document.body.removeChild(probe);
  return computed;
}

function resolveCssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.body).getPropertyValue(name).trim();
  return val || fallback;
}

function parsePx(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

interface StyledToken extends FormatStyle {
  text: string;
}

function buildCanvasFont(fontSize: number, family: string, style: FormatStyle): string {
  const parts: string[] = [];
  if (style.italic) parts.push('italic');
  if (style.bold) parts.push('700');
  parts.push(`${fontSize}px`);
  parts.push(family);
  return parts.join(' ');
}

function wrapFormattedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  fontSize: number,
  family: string
): StyledToken[][] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: StyledToken[][] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push([]);
      continue;
    }
    const segments = parseInlineFormat(para);
    const tokens: StyledToken[] = [];
    for (const seg of segments) {
      const pieces = seg.text.split(/(\s+)/);
      for (const piece of pieces) {
        if (!piece) continue;
        tokens.push({ ...seg, text: piece });
      }
    }

    let current: StyledToken[] = [];
    let currentWidth = 0;

    for (const tok of tokens) {
      const isSpace = /^\s+$/.test(tok.text);
      if (isSpace && current.length === 0) continue;
      ctx.font = buildCanvasFont(fontSize, family, tok);
      const w = ctx.measureText(tok.text).width;
      if (currentWidth + w > maxWidth && current.length > 0 && !isSpace) {
        while (current.length > 0 && /^\s+$/.test(current[current.length - 1].text)) {
          current.pop();
        }
        lines.push(current);
        current = [tok];
        currentWidth = w;
      } else {
        current.push(tok);
        currentWidth += w;
      }
    }
    while (current.length > 0 && /^\s+$/.test(current[current.length - 1].text)) {
      current.pop();
    }
    lines.push(current);
  }
  return lines.length > 0 ? lines : [[]];
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function buildWaveformBars(seedText: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < WAVEFORM_BAR_COUNT; i++) {
    hash = Math.imul(hash ^ (i + 17), 1664525) + 1013904223;
    const norm = ((hash >>> 0) % 1000) / 1000;
    const envelope = Math.sin(((i + 0.5) / WAVEFORM_BAR_COUNT) * Math.PI);
    const pct = Math.round(24 + (norm * 0.62 + envelope * 0.38) * 72);
    bars.push(Math.max(22, Math.min(96, pct)));
  }
  return bars;
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  const ellW = ctx.measureText(ellipsis).width;
  let end = text.length;
  while (end > 0 && ctx.measureText(text.slice(0, end)).width + ellW > maxWidth) {
    end -= 1;
  }
  return `${text.slice(0, Math.max(0, end)).trimEnd()}${ellipsis}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawAirmailBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  thickness: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.rect(x + thickness, y + thickness, w - thickness * 2, h - thickness * 2);
  ctx.clip('evenodd');

  ctx.fillStyle = '#F4ECD8';
  ctx.fillRect(x, y, w, h);

  const stripeBands: [number, number, string][] = [
    [0, 8, '#7A1F1F'],
    [14, 22, '#22364E'],
  ];
  const period = 28;
  const diag = Math.hypot(w, h);
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-Math.PI / 4);

  const start = -diag;
  const end = diag;
  for (let pos = start; pos < end; pos += period) {
    for (const [bStart, bEnd, color] of stripeBands) {
      ctx.fillStyle = color;
      ctx.fillRect(pos + bStart, -diag, bEnd - bStart, diag * 2);
    }
  }
  ctx.restore();
}

function drawAgedPaperTexture(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const vignette = ctx.createRadialGradient(
    x + w * 0.5,
    y + h * 0.48,
    Math.min(w, h) * 0.14,
    x + w * 0.5,
    y + h * 0.5,
    Math.max(w, h) * 0.72
  );
  vignette.addColorStop(0, 'rgba(248, 236, 206, 0.28)');
  vignette.addColorStop(0.62, 'rgba(208, 172, 116, 0.10)');
  vignette.addColorStop(1, 'rgba(116, 74, 30, 0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(x, y, w, h);

  const patches: [number, number, number, string][] = [
    [0.14, 0.16, 0.24, 'rgba(148, 100, 44, 0.16)'],
    [0.86, 0.18, 0.22, 'rgba(122, 78, 34, 0.14)'],
    [0.82, 0.84, 0.26, 'rgba(154, 104, 46, 0.17)'],
    [0.16, 0.86, 0.24, 'rgba(128, 82, 36, 0.15)'],
    [0.36, 0.58, 0.2, 'rgba(176, 128, 68, 0.12)'],
    [0.7, 0.44, 0.18, 'rgba(144, 96, 42, 0.1)'],
  ];
  for (const [px, py, pr, color] of patches) {
    const rx = x + w * px;
    const ry = y + h * py;
    const rad = Math.max(w, h) * pr;
    const grad = ctx.createRadialGradient(rx, ry, 0, rx, ry, rad);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(148, 100, 44, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  }

  for (const ratio of [0.34, 0.68]) {
    const fy = y + h * ratio;
    ctx.fillStyle = 'rgba(104, 68, 30, 0.14)';
    ctx.fillRect(x, fy, w, 1);
    ctx.fillStyle = 'rgba(255, 244, 218, 0.2)';
    ctx.fillRect(x, fy + 1, w, 1);
  }

  let seed = 18860519;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const speckCount = Math.min(2200, Math.floor((w * h) / 280));
  for (let i = 0; i < speckCount; i += 1) {
    const sx = x + Math.floor(nextRand() * w);
    const sy = y + Math.floor(nextRand() * h);
    const sw = nextRand() > 0.85 ? 2 : 1;
    const sh = nextRand() > 0.9 ? 2 : 1;
    ctx.fillStyle =
      nextRand() > 0.35
        ? `rgba(108, 68, 28, ${(0.03 + nextRand() * 0.06).toFixed(3)})`
        : `rgba(255, 246, 224, ${(0.03 + nextRand() * 0.05).toFixed(3)})`;
    ctx.fillRect(sx, sy, sw, sh);
  }
  ctx.restore();
}

function drawGramophoneBar(
  ctx: CanvasRenderingContext2D,
  track: AttachedMusicTrack,
  artworkImg: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  isGaslamp: boolean,
  fonts: { body: string; stamp: string; ui: string },
  palette: {
    parchment: string;
    inkPrimary: string;
    inkMuted: string;
    ruleDark: string;
    waxRed: string;
  }
): void {
  const barBg = isGaslamp ? '#2B231B' : palette.parchment;
  const barBorder = isGaslamp ? 'rgba(240, 230, 210, 0.22)' : palette.ruleDark;
  const accentColor = isGaslamp ? '#E06B64' : palette.waxRed;
  const titleColor = isGaslamp ? '#F3E7D0' : palette.inkPrimary;
  const mutedColor = isGaslamp ? 'rgba(240, 230, 210, 0.68)' : palette.inkMuted;
  const waveColor = isGaslamp ? 'rgba(240, 230, 210, 0.24)' : 'rgba(36, 28, 24, 0.22)';
  const discBorder = isGaslamp ? 'rgba(240, 230, 210, 0.45)' : palette.inkPrimary;

  ctx.save();
  ctx.fillStyle = barBg;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = barBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  ctx.fillStyle = accentColor;
  ctx.fillRect(x, y, 3, h);

  const discSize = 36;
  const discR = discSize / 2;
  const discCx = x + 14 + discR;
  const discCy = y + h / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(discCx, discCy, discR - 1, 0, Math.PI * 2);
  ctx.clip();

  if (artworkImg && artworkImg.naturalWidth > 0 && artworkImg.naturalHeight > 0) {
    const iw = artworkImg.naturalWidth;
    const ih = artworkImg.naturalHeight;
    const side = Math.min(iw, ih);
    const sx = (iw - side) / 2;
    const sy = (ih - side) / 2;
    ctx.drawImage(artworkImg, sx, sy, side, side, discCx - discR, discCy - discR, discSize, discSize);
  } else {
    ctx.fillStyle = isGaslamp ? 'rgba(224, 107, 100, 0.18)' : 'rgba(134, 32, 29, 0.14)';
    ctx.fillRect(discCx - discR, discCy - discR, discSize, discSize);
    ctx.fillStyle = accentColor;
    ctx.font = `700 15px ${fonts.body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♪', discCx, discCy + 1);
  }
  ctx.restore();

  ctx.strokeStyle = discBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(discCx, discCy, discR - 0.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = barBg;
  ctx.beginPath();
  ctx.arc(discCx, discCy, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = discBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  const btnW = 66;
  const btnH = 28;
  const btnX = x + w - 14 - btnW;
  const btnY = y + (h - btnH) / 2;

  ctx.fillStyle = isGaslamp ? '#241C16' : palette.parchment;
  ctx.fillRect(btnX, btnY, btnW, btnH);
  ctx.strokeStyle = barBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(btnX + 0.5, btnY + 0.5, btnW - 1, btnH - 1);

  ctx.fillStyle = titleColor;
  ctx.font = `400 10px ${fonts.stamp}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('▶  PLAY', btnX + btnW / 2, btnY + btnH / 2 + 0.5);

  const infoX = discCx + discR + 12;
  const infoRight = btnX - 14;
  const infoW = Math.max(120, infoRight - infoX);

  const titleY = y + 11;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 13.5px ${fonts.body}`;
  const rawTitleW = ctx.measureText(track.title).width;
  const maxTitleW = Math.min(infoW * 0.62, infoW);
  const displayTitle = truncateText(ctx, track.title, maxTitleW);
  const actualTitleW = Math.min(rawTitleW, ctx.measureText(displayTitle).width);
  ctx.fillStyle = titleColor;
  ctx.fillText(displayTitle, infoX, titleY);

  const artistX = infoX + actualTitleW + 8;
  const maxArtistW = infoRight - artistX;
  if (maxArtistW > 24 && track.artist) {
    ctx.font = `400 12px ${fonts.body}`;
    ctx.fillStyle = mutedColor;
    const displayArtist = truncateText(ctx, track.artist, maxArtistW);
    ctx.fillText(displayArtist, artistX, titleY + 1);
  }

  const durationSec = Math.round((track.durationMs ?? 30000) / 1000);
  const clockText = `0:00 / ${formatClock(durationSec)}`;
  ctx.font = `400 9.5px ${fonts.ui}`;
  const clockW = ctx.measureText(clockText).width;

  const waveY = y + 32;
  const waveH = 22;
  const waveGap = 2.5;
  const waveAreaW = Math.max(80, infoW - clockW - 10);
  const bars = buildWaveformBars(`${track.trackId}:${track.title}`);
  const barW = Math.max(2, (waveAreaW - waveGap * (bars.length - 1)) / bars.length);

  ctx.fillStyle = waveColor;
  for (let i = 0; i < bars.length; i++) {
    const bh = Math.max(4, Math.round((bars[i] / 100) * waveH));
    const bx = infoX + i * (barW + waveGap);
    const by = waveY + (waveH - bh) / 2;
    drawRoundedRect(ctx, bx, by, barW, bh, 1);
    ctx.fill();
  }

  ctx.fillStyle = mutedColor;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(clockText, infoRight, waveY + waveH / 2 + 0.5);
  ctx.restore();
}

export const LETTER_EXPORT_WIDTH_2K = 2048;

export interface LetterExportLayout {
  outerW: number;
  padX: number;
  padTop: number;
  padBottom: number;
  fontBoost: number;
  bodyFontSize: number;
  bodyLineHeight: number;
  salutationSize: number;
  closingSize: number;
  sigSize: number;
  datelineFontSize: number;
  sealSize: number;
  minBodyLines: number;
  minSheetH: number;
  exportTargetWidth: number;
}

export function computeLetterExportLayout(input: {
  body: string;
  salutation?: string;
  closing?: string;
  hasTrack: boolean;
  baseBodyFontSize: number;
  baseLineHeight?: number;
  isBanglaFont: boolean;
  isLinedPaper: boolean;
  isCreamPaper: boolean;
  minDatelineContentW?: number;
}): LetterExportLayout {
  const plain = parseInlineFormat(input.body || '')
    .map((t) => t.text)
    .join('')
    .trim();
  const charCount = plain.length;
  const explicitLines = plain ? plain.split(/\r?\n/).length : 0;

  let outerW: number;
  let fontBoost: number;
  let padX: number;
  let padTop: number;
  let padBottom: number;
  let minBodyLines: number;
  let minSheetH: number;

  if (charCount <= 90 && explicitLines <= 4) {
    const t = Math.min(1, charCount / 90);
    outerW = Math.round(420 + t * 50);
    fontBoost = Number((1.3 - t * 0.12).toFixed(3));
    padX = 26;
    padTop = 22;
    padBottom = 20;
    minBodyLines = 2;
    minSheetH = 230;
  } else if (charCount <= 340 && explicitLines <= 9) {
    const t = Math.min(1, Math.max(0, charCount - 90) / 250);
    outerW = Math.round(500 + t * 100);
    fontBoost = Number((1.14 - t * 0.08).toFixed(3));
    padX = 30;
    padTop = 25;
    padBottom = 22;
    minBodyLines = 3;
    minSheetH = 270;
  } else if (charCount <= 900) {
    const t = Math.min(1, Math.max(0, charCount - 340) / 560);
    outerW = Math.round(620 + t * 80);
    fontBoost = Number((1.04 - t * 0.04).toFixed(3));
    padX = 34;
    padTop = 28;
    padBottom = 24;
    minBodyLines = 3;
    minSheetH = 310;
  } else {
    outerW = 760;
    fontBoost = 1;
    padX = 36;
    padTop = 28;
    padBottom = 24;
    minBodyLines = 3;
    minSheetH = 340;
  }

  if (input.hasTrack) {
    outerW = Math.max(outerW, 460);
  }
  if (input.minDatelineContentW && Number.isFinite(input.minDatelineContentW)) {
    outerW = Math.max(outerW, Math.ceil(input.minDatelineContentW + padX * 2));
  }
  outerW = Math.min(760, Math.max(420, outerW));

  const bodyFontSize = Math.round(Math.min(26, Math.max(17, input.baseBodyFontSize * fontBoost)) * 10) / 10;
  const salutationSize = Math.round(bodyFontSize * 1.06 * 10) / 10;
  const closingSize = Math.round(bodyFontSize * 0.94 * 10) / 10;
  const sigSize = Math.round(bodyFontSize * 0.96 * 10) / 10;
  const baseLh = input.baseLineHeight ?? Math.round(input.baseBodyFontSize * 1.72);
  const bodyLineHeight = input.isLinedPaper
    ? Math.max(32, Math.round(bodyFontSize * 1.62))
    : input.isCreamPaper
      ? Math.max(30, Math.round(bodyFontSize * 1.6))
      : Math.max(Math.round(bodyFontSize * 1.56), Math.round(baseLh * fontBoost));
  const datelineFontSize = outerW <= 480 ? 10 : 10.5;
  const sealSize = outerW <= 480 ? 34 : 32;
  const exportTargetWidth = Math.round(Math.min(LETTER_EXPORT_WIDTH_2K, Math.max(1360, outerW * 3)));

  return {
    outerW,
    padX,
    padTop,
    padBottom,
    fontBoost,
    bodyFontSize,
    bodyLineHeight,
    salutationSize,
    closingSize,
    sigSize,
    datelineFontSize,
    sealSize,
    minBodyLines,
    minSheetH,
    exportTargetWidth,
  };
}

export interface LetterRenderOptions {
  mode?: 'preview' | 'export';
  scale?: number;
}

async function renderLetterCardCanvas(
  letter: LetterRecord,
  sheetElement: HTMLElement | null,
  options?: LetterRenderOptions
): Promise<HTMLCanvasElement | null> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const originHidden = isOriginHidden(letter);
  const origin = getCityById(letter.senderCity);
  const originShort = origin.name.split(' (')[0];
  const pMeta = PAPER_MAP[letter.paper] ?? PAPER_MAP['stock-cream'];
  const iMeta = INK_MAP[letter.ink] ?? INK_MAP['ink-sepia'];
  const fnMeta = FONT_MAP[letter.font] ?? FONT_MAP['font-literary'];
  const isGaslamp =
    typeof document !== 'undefined' && document.body.classList.contains('gaslamp-mode');
  const paperBg = isGaslamp ? pMeta.gaslampHex : pMeta.bgHex;
  const inkHex = iMeta.hex;

  const parchment = resolveCssVar('--parchment', isGaslamp ? '#E6D3B1' : '#F6EFE0');
  const parchmentAlt = resolveCssVar('--parchment-alt', isGaslamp ? '#DAC59F' : '#EDE3CB');
  const inkPrimary = resolveCssVar('--ink-primary', isGaslamp ? '#1C130C' : '#211914');
  const inkSecondary = resolveCssVar('--ink-secondary', isGaslamp ? '#483628' : '#534438');
  const inkMuted = resolveCssVar('--ink-muted', isGaslamp ? '#634E3B' : '#756455');
  const ruleLight = resolveCssVar('--rule-light', isGaslamp ? '#AE9670' : '#CBB99C');
  const ruleDark = resolveCssVar('--rule-dark', isGaslamp ? '#392A1D' : '#43352A');
  const waxRed = resolveCssVar('--wax-red', isGaslamp ? '#912420' : '#86201D');
  const brass = resolveCssVar('--brass', isGaslamp ? '#C29A4C' : '#AF8E4B');

  const stampFont = resolveCssFont('var(--font-stamp)', 'Courier New, monospace');
  const uiFont = resolveCssFont('var(--font-literary)', 'Georgia, serif');
  const bnSerifFont = resolveCssFont('var(--font-bn-serif)', 'Georgia, serif');

  const liveBodyEl = sheetElement?.querySelector('.reader-clean-body') as HTMLElement | null;
  const liveSalutationEl = sheetElement?.querySelector(
    '.reader-clean-salutation'
  ) as HTMLElement | null;

  const liveBodyStyle = liveBodyEl ? getComputedStyle(liveBodyEl) : null;
  const liveSalStyle = liveSalutationEl ? getComputedStyle(liveSalutationEl) : null;

  const bodyFont = liveBodyStyle?.fontFamily || resolveCssFont(fnMeta.cssFamily, 'Georgia, serif');
  const isBanglaFont = fnMeta.lang === 'bn';
  const isLinedPaper = letter.paper === 'stock-lined';
  const isCreamPaper = letter.paper === 'stock-cream';
  const isAgedPaper = letter.paper === 'stock-aged';

  const baseBodyFontSize = parsePx(liveBodyStyle?.fontSize, isBanglaFont ? 18 : 17.5);
  const computedLineHeight = parsePx(liveBodyStyle?.lineHeight, Math.round(baseBodyFontSize * 1.72));
  const greetingItalic =
    liveSalStyle?.fontStyle === 'italic' ||
    (!liveSalStyle && !isBanglaFont && (letter.font === 'font-literary' || letter.font === 'font-chancery' || letter.font === 'font-gazette'));

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) return null;

  const rawLeftDateline = (
    originHidden ? 'Origin hidden · Anonymous' : `${originShort}, ${origin.region}`
  ).toUpperCase();
  const rightDateline = format1886Date(letter.sentAtMs).toUpperCase();
  mCtx.font = `400 10px ${stampFont}`;
  const minDatelineContentW =
    mCtx.measureText(rawLeftDateline).width + mCtx.measureText(rightDateline).width + 24;

  const track = letter.attachedTrack ?? null;
  const layout = computeLetterExportLayout({
    body: letter.body,
    salutation: letter.salutation,
    closing: letter.closing,
    hasTrack: Boolean(track),
    baseBodyFontSize,
    baseLineHeight: computedLineHeight,
    isBanglaFont,
    isLinedPaper,
    isCreamPaper,
    minDatelineContentW,
  });

  const {
    outerW,
    padX,
    padTop,
    padBottom,
    bodyFontSize,
    bodyLineHeight,
    salutationSize,
    closingSize,
    sigSize,
    datelineFontSize,
    sealSize,
    minBodyLines,
    minSheetH,
    exportTargetWidth,
  } = layout;

  const mode = options?.mode ?? 'export';
  const dpr =
    typeof window !== 'undefined'
      ? Math.min(Math.max(window.devicePixelRatio || 1, 1), 2)
      : 1;
  const previewScale = Math.min(1400, Math.max(Math.round(outerW * dpr * 1.35), 760)) / outerW;
  const scale =
    options?.scale ?? (mode === 'preview' ? previewScale : exportTargetWidth / outerW);
  const outerPad = 0;
  const gramophoneH = track ? 66 : 0;
  const gramophoneGap = track ? 14 : 0;

  const sheetX = outerPad;
  const sheetY = outerPad + gramophoneH + gramophoneGap;
  const sheetW = outerW - outerPad * 2;
  const borderInset = letter.frame === 'frame-airmail' ? 4 : letter.frame === 'frame-ornate' ? 7 : 3;
  const contentLeft = sheetX + padX;
  const contentRight = sheetX + sheetW - padX;
  const contentW = contentRight - contentLeft;
  const bodyIndentLeft = isLinedPaper ? 14 : 0;
  const bodyWrapW = contentW - bodyIndentLeft;

  const bodyLines = wrapFormattedLines(mCtx, letter.body, bodyWrapW, bodyFontSize, bodyFont);
  const bodyLineCount = Math.max(bodyLines.length, minBodyLines);
  const bodyBlockH = bodyLineCount * bodyLineHeight;

  const hasSalutation = Boolean(letter.salutation && letter.salutation.trim());
  const datelineH = 26;
  const datelineGap = 18;
  const salutationBlockH = hasSalutation ? Math.round(salutationSize * 1.35) + 14 : 0;
  const bodyBottomGap = 24;
  const hasClosing = Boolean(letter.closing && letter.closing.trim());
  const signoffTextH =
    (hasClosing ? Math.round(closingSize * 1.35) + 6 : 0) + Math.round(sigSize * 1.35);
  const signoffInnerH = Math.max(36, signoffTextH);
  const signoffTopPad = 16;

  const sheetH = Math.max(
    minSheetH,
    padTop +
      datelineH +
      datelineGap +
      salutationBlockH +
      bodyBlockH +
      bodyBottomGap +
      signoffTopPad +
      signoffInnerH +
      padBottom
  );
  const outerH = sheetY + sheetH + outerPad;

  const sealInitials =
    letter.senderType === 'ANONYMOUS' && isDefaultAnonymousSenderName(letter.senderName)
      ? 'AN'
      : getInitials(letter.senderName);
  const liveWaxSvg = sheetElement?.querySelector('.reader-clean-seal svg') as SVGElement | null;

  const [waxImg, artworkImg, paperTileImg] = await Promise.all([
    liveWaxSvg
      ? svgElementToImage(liveWaxSvg, bnSerifFont)
      : svgMarkupToImage(
          buildWaxSealSvgMarkup(letter.seal, sealInitials, letter.waxColor, bnSerifFont)
        ),
    track?.artworkUrl ? loadImage(track.artworkUrl) : Promise.resolve(null),
    loadCachedPaperTexture(pMeta.textureUrl),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = outerW * scale;
  canvas.height = outerH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);

  if (track) {
    ctx.fillStyle = parchmentAlt;
    ctx.fillRect(0, 0, outerW, sheetY);

    drawGramophoneBar(
      ctx,
      track,
      artworkImg,
      outerPad,
      outerPad,
      sheetW,
      gramophoneH,
      isGaslamp,
      { body: uiFont, stamp: stampFont, ui: stampFont },
      {
        parchment,
        inkPrimary,
        inkMuted,
        ruleDark,
        waxRed,
      }
    );
  }

  ctx.fillStyle = paperBg;
  ctx.fillRect(sheetX, sheetY, sheetW, sheetH);

  drawPaperStockTexture(
    ctx,
    letter.paper,
    paperTileImg,
    pMeta.textureOpacity,
    sheetX,
    sheetY,
    sheetW,
    sheetH
  );

  if (isAgedPaper) {
    drawAgedPaperTexture(ctx, sheetX, sheetY, sheetW, sheetH);
  }

  if (letter.frame === 'frame-airmail') {
    drawAirmailBorder(ctx, sheetX, sheetY, sheetW, sheetH, 4.5);
  } else if (letter.frame === 'frame-classic') {
    ctx.strokeStyle = inkSecondary;
    ctx.lineWidth = 1;
    ctx.strokeRect(sheetX + 0.5, sheetY + 0.5, sheetW - 1, sheetH - 1);
    ctx.strokeRect(sheetX + 3.5, sheetY + 3.5, sheetW - 7, sheetH - 7);
  } else if (letter.frame === 'frame-ornate') {
    ctx.strokeStyle = inkPrimary;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sheetX + 0.75, sheetY + 0.75, sheetW - 1.5, sheetH - 1.5);
    ctx.strokeStyle = brass;
    ctx.lineWidth = 1;
    ctx.strokeRect(sheetX + 6.5, sheetY + 6.5, sheetW - 13, sheetH - 13);
  } else {
    ctx.strokeStyle = ruleLight;
    ctx.lineWidth = 1;
    ctx.strokeRect(sheetX + 0.5, sheetY + 0.5, sheetW - 1, sheetH - 1);
  }

  const datelineY = sheetY + padTop;
  ctx.save();
  if (isAgedPaper && !isGaslamp) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.92;
  }
  ctx.font = `400 ${datelineFontSize}px ${stampFont}`;
  ctx.fillStyle = inkMuted;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  const rightW = ctx.measureText(rightDateline).width;
  ctx.fillText(rightDateline, contentRight, datelineY);

  ctx.textAlign = 'left';
  const leftDateline = truncateText(
    ctx,
    rawLeftDateline,
    Math.max(80, contentW - rightW - 14)
  );
  ctx.fillText(leftDateline, contentLeft, datelineY);
  ctx.restore();

  const datelineRuleY = datelineY + datelineH - 4;
  ctx.strokeStyle = 'rgba(140, 120, 92, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(contentLeft, datelineRuleY);
  ctx.lineTo(contentRight, datelineRuleY);
  ctx.stroke();

  let cursorY = datelineY + datelineH + datelineGap;

  if (hasSalutation) {
    ctx.save();
    if (isAgedPaper && !isGaslamp) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.92;
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = inkHex;
    ctx.font = `${greetingItalic ? 'italic ' : ''}400 ${salutationSize}px ${bodyFont}`;
    ctx.fillText(letter.salutation, contentLeft, cursorY, contentW);
    ctx.restore();
    cursorY += salutationBlockH;
  }

  const bodyStartY = cursorY;

  if (isLinedPaper || isCreamPaper) {
    ctx.save();
    const ruleStep = bodyLineHeight;
    const ruleCount = bodyLineCount;
    ctx.strokeStyle = isLinedPaper
      ? isGaslamp
        ? 'rgba(92, 102, 114, 0.3)'
        : 'rgba(110, 126, 144, 0.28)'
      : 'rgba(140, 120, 92, 0.24)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= ruleCount; i++) {
      const ly = bodyStartY + i * ruleStep - 0.5;
      ctx.beginPath();
      ctx.moveTo(contentLeft, ly);
      ctx.lineTo(contentRight, ly);
      ctx.stroke();
    }
    if (isLinedPaper) {
      ctx.strokeStyle = isGaslamp ? 'rgba(134, 52, 48, 0.24)' : 'rgba(156, 72, 68, 0.2)';
      ctx.beginPath();
      ctx.moveTo(contentLeft + 6.5, bodyStartY);
      ctx.lineTo(contentLeft + 6.5, bodyStartY + ruleCount * ruleStep);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  if (isAgedPaper && !isGaslamp) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.92;
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = inkHex;
  const baselineOffset = Math.round(bodyLineHeight * 0.72);
  let lineY = bodyStartY;

  for (const line of bodyLines) {
    let cursorX = contentLeft + bodyIndentLeft;
    const textBaselineY = lineY + baselineOffset;
    for (const tok of line) {
      ctx.font = buildCanvasFont(bodyFontSize, bodyFont, tok);
      const w = ctx.measureText(tok.text).width;
      ctx.fillText(tok.text, cursorX, textBaselineY);
      if (tok.underline || tok.strike) {
        ctx.save();
        ctx.strokeStyle = inkHex;
        ctx.lineWidth = 1.15;
        if (tok.underline) {
          ctx.beginPath();
          ctx.moveTo(cursorX, textBaselineY + 3);
          ctx.lineTo(cursorX + w, textBaselineY + 3);
          ctx.stroke();
        }
        if (tok.strike) {
          ctx.beginPath();
          ctx.moveTo(cursorX, textBaselineY - bodyFontSize * 0.3);
          ctx.lineTo(cursorX + w, textBaselineY - bodyFontSize * 0.3);
          ctx.stroke();
        }
        ctx.restore();
      }
      cursorX += w;
    }
    lineY += bodyLineHeight;
  }
  ctx.restore();

  const signoffRuleY = Math.max(
    bodyStartY + bodyBlockH + bodyBottomGap,
    sheetY + sheetH - padBottom - signoffInnerH - signoffTopPad
  );

  ctx.save();
  ctx.strokeStyle = 'rgba(140, 120, 92, 0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(contentLeft, signoffRuleY);
  ctx.lineTo(contentRight, signoffRuleY);
  ctx.stroke();
  ctx.restore();

  const signoffContentBottom = sheetY + sheetH - padBottom - borderInset * 0.25;
  if (waxImg) {
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(waxImg, contentLeft, signoffContentBottom - sealSize, sealSize, sealSize);
    ctx.restore();
  }

  ctx.save();
  if (isAgedPaper && !isGaslamp) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.92;
  }
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = inkHex;
  const sigStartY = signoffRuleY + signoffTopPad;
  const sigMaxW = Math.max(120, contentW - sealSize - 16);
  if (hasClosing) {
    ctx.font = `${greetingItalic ? 'italic ' : ''}400 ${closingSize}px ${bodyFont}`;
    ctx.fillText(letter.closing, contentRight, sigStartY, sigMaxW);
    ctx.font = `400 ${sigSize}px ${bodyFont}`;
    ctx.fillText(
      letter.senderName,
      contentRight,
      sigStartY + Math.round(closingSize * 1.35) + 6,
      sigMaxW
    );
  } else {
    ctx.font = `400 ${sigSize}px ${bodyFont}`;
    ctx.fillText(letter.senderName, contentRight, sigStartY + 4, sigMaxW);
  }
  ctx.restore();

  return canvas;
}

export async function renderLetterPngBlob(
  letter: LetterRecord,
  sheetElement: HTMLElement | null,
  options?: LetterRenderOptions
): Promise<Blob | null> {
  const canvas = await renderLetterCardCanvas(letter, sheetElement, options);
  if (!canvas) return null;

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0);
  });
}

export async function renderLetterPreviewDataUrl(
  letter: LetterRecord,
  sheetElement: HTMLElement | null
): Promise<string | null> {
  const canvas = await renderLetterCardCanvas(letter, sheetElement, { mode: 'preview' });
  if (!canvas) return null;
  const webp = canvas.toDataURL('image/webp', 0.86);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/png');
}

export async function exportLetterAsPng(
  letter: LetterRecord,
  sheetElement: HTMLElement | null
): Promise<{ ok: boolean; savedVia: 'native' | 'browser' | 'failed'; filename: string }> {
  const filename = `dakbaksho-letter-${letter.id}.png`;
  const blob = await renderLetterPngBlob(letter, sheetElement, { mode: 'export' });
  if (!blob) {
    return { ok: false, savedVia: 'failed', filename };
  }

  const nativeBridge = getNativeBridge();
  if (nativeBridge?.saveBase64File) {
    try {
      const dataUrl = await blobToDataUrl(blob);
      nativeBridge.haptic?.('confirm');
      nativeBridge.saveBase64File(dataUrl, filename, 'image/png');
      return { ok: true, savedVia: 'native', filename };
    } catch {
      return { ok: false, savedVia: 'failed', filename };
    }
  }

  const a = document.createElement('a');
  a.download = filename;
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, savedVia: 'browser', filename };
}
