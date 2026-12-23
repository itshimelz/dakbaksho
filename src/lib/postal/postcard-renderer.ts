import { FONT_MAP, INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import {
  getCallingCardNotes,
  type CallingCardNoteLang,
} from '@/lib/postal/calling-card-notes';
import { generateQrMatrix } from '@/lib/postal/qr-matrix';
import type {
  FrameStyleId,
  InkColorId,
  LetterFontId,
  NameVisibility,
  PaperStockId,
  SealEmblemId,
  StampId,
} from '@/types/postal';

export const POSTCARD_W = 2400;
export const POSTCARD_H = 1600;

export interface PostcardRenderOptions {
  scale?: number;
}

export function getPostcardPreviewScale(canvas: HTMLCanvasElement): number {
  if (typeof window === 'undefined') return 1;
  const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
  const cssWidth = canvas.getBoundingClientRect().width || 680;
  const targetWidth = Math.min(
    POSTCARD_W,
    Math.max(Math.round(cssWidth * dpr * 1.25), 900)
  );
  return targetWidth / POSTCARD_W;
}

const STAMP_IMAGE_PATHS: Record<StampId, string> = {
  bengal: '/stamps/bengal.webp',
  packet: '/stamps/packet.webp',
  rail: '/stamps/rail.webp',
  imperial: '/stamps/imperial.webp',
};

const stampImageCache = new Map<string, HTMLImageElement>();

function loadStampImage(stampId: StampId): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const src = STAMP_IMAGE_PATHS[stampId] ?? STAMP_IMAGE_PATHS.bengal;
  const cached = stampImageCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  }
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      stampImageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function waitForWebFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await document.fonts.ready;
  } catch {}
}

function resolveCssVarFont(varExpr: string, fallback: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return fallback;
  const styles = window.getComputedStyle(document.documentElement);
  const match = varExpr.match(/var\((--[^)]+)\)/);
  if (!match) return varExpr || fallback;
  const resolved = styles.getPropertyValue(match[1]).trim();
  if (!resolved) return fallback;
  const nested = resolved.replace(/var\((--[^)]+)\)/g, (_m, name: string) => {
    const v = styles.getPropertyValue(name).trim();
    return v || '';
  });
  return nested.replace(/,\s*,/g, ',').replace(/^,|,$/g, '').trim() || fallback;
}

function resolveCanvasFonts(fontId?: LetterFontId): {
  display: string;
  stamp: string;
  letter: string;
  lang: CallingCardNoteLang;
} {
  const fallbackDisplay = '"Newsreader", Georgia, "Times New Roman", serif';
  const fallbackStamp = '"Special Elite", "Courier New", monospace';
  const display = resolveCssVarFont('var(--font-display)', fallbackDisplay);
  const stamp = resolveCssVarFont('var(--font-stamp)', fallbackStamp);
  const fontMeta = fontId ? FONT_MAP[fontId] : undefined;
  const letter = fontMeta
    ? resolveCssVarFont(fontMeta.cssFamily, display)
    : display;
  const lang: CallingCardNoteLang = fontMeta?.lang === 'bn' ? 'bn' : 'en';
  return { display, stamp, letter, lang };
}

export interface PostcardRenderSpec {
  name: string;
  cityLabel: string;
  rankTitle: string;
  bio: string;
  poBox: string;
  visibleHandle: string | null;
  waxColor: string;
  initials: string;
  policyLabel: string;
  policyTone: 'open' | 'contacts' | 'paused';
  cardUrl: string;
  stampId?: StampId;
  paperId?: PaperStockId;
  frameId?: FrameStyleId;
  inkId?: InkColorId;
  fontId?: LetterFontId;
  sealId?: SealEmblemId;
  noteText?: string;
  showFullIdentity?: boolean;
  allowAnonymousMail?: boolean;
  nameVisibility?: NameVisibility;
  e2eeActive?: boolean;
  hideHandle?: boolean;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (last.length > 4 && ctx.measureText(`${last}...`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    if (words.join(' ').length > lines.join(' ').length) {
      lines[maxLines - 1] = `${last.trimEnd()}...`;
    }
  }
  return lines;
}

function createSeededRandom(seedStr: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatPublicCardDisplayUrl(poBox: string): string {
  return `dakbaksho.org/u/${poBox}`;
}

function shiftHexBrightness(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, parseInt(clean.slice(0, 2), 16) + delta));
  const g = Math.max(0, Math.min(255, parseInt(clean.slice(2, 4), 16) + delta));
  const b = Math.max(0, Math.min(255, parseInt(clean.slice(4, 6), 16) + delta));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function pickPostcardLeftNote(spec: PostcardRenderSpec, lang: CallingCardNoteLang): string {
  if (spec.noteText && spec.noteText.trim()) return spec.noteText.trim();
  const list = getCallingCardNotes(lang);
  if (list.length === 0) return spec.bio.trim();
  const rand = createSeededRandom(`${spec.poBox}-${lang}-invite`);
  const idx = Math.floor(rand() * list.length);
  return list[idx] ?? list[0];
}

function drawVintagePaper(
  ctx: CanvasRenderingContext2D,
  seed: string,
  paperId?: PaperStockId
): void {
  const paper = paperId ? PAPER_MAP[paperId] : undefined;
  const centerHex = paper?.bgHex ?? '#ECE7DA';
  const edgeHex = shiftHexBrightness(centerHex, -14);

  const grad = ctx.createRadialGradient(
    POSTCARD_W * 0.5,
    POSTCARD_H * 0.45,
    180,
    POSTCARD_W * 0.5,
    POSTCARD_H * 0.5,
    POSTCARD_W * 0.65
  );
  grad.addColorStop(0, centerHex);
  grad.addColorStop(1, edgeHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, POSTCARD_W, POSTCARD_H);

  const rand = createSeededRandom(seed);
  const speckCount = paperId === 'stock-aged' ? 880 : 560;
  for (let i = 0; i < speckCount; i++) {
    const x = rand() * POSTCARD_W;
    const y = rand() * POSTCARD_H;
    const r = rand() < 0.86 ? 1 + rand() * 1.8 : 2.5 + rand() * 3.2;
    const alpha = paperId === 'stock-aged' ? 0.06 + rand() * 0.16 : 0.04 + rand() * 0.12;
    ctx.fillStyle =
      rand() < 0.72 ? `rgba(44, 35, 30, ${alpha})` : `rgba(116, 94, 72, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const blotchCount = paperId === 'stock-aged' ? 28 : 16;
  for (let i = 0; i < blotchCount; i++) {
    const bx = rand() * POSTCARD_W;
    const by = rand() * POSTCARD_H;
    const br = 4 + rand() * 8;
    ctx.fillStyle = `rgba(54, 43, 37, ${0.05 + rand() * 0.08})`;
    ctx.beginPath();
    ctx.ellipse(bx, by, br, br * (0.55 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLinedCorrespondenceRules(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  const leftX = 112;
  const rightX = 1105;
  const marginX = 132;
  const ruleYs = [536, 668, 770, 872, 974, 1076];

  ctx.strokeStyle = 'rgba(110, 126, 144, 0.30)';
  ctx.lineWidth = 2.2;
  for (const ry of ruleYs) {
    ctx.beginPath();
    ctx.moveTo(leftX, ry);
    ctx.lineTo(rightX, ry);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(156, 72, 68, 0.24)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(marginX, 452);
  ctx.lineTo(marginX, 1042);
  ctx.stroke();
  ctx.restore();
}

function drawOrganicRule(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
  seed: string
): void {
  const rand = createSeededRandom(seed);
  const steps = Math.max(12, Math.round(Math.hypot(x2 - x1, y2 - y1) / 36));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const jx = i === 0 || i === steps ? 0 : (rand() - 0.5) * 2.2;
    const jy = i === 0 || i === steps ? 0 : (rand() - 0.5) * 2.2;
    const px = x1 + (x2 - x1) * t + jx;
    const py = y1 + (y2 - y1) * t + jy;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFourSidedAirmailBorder(
  ctx: CanvasRenderingContext2D,
  thickness: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, POSTCARD_W, POSTCARD_H);
  ctx.rect(thickness, thickness, POSTCARD_W - thickness * 2, POSTCARD_H - thickness * 2);
  ctx.clip('evenodd');

  ctx.fillStyle = '#F4ECD8';
  ctx.fillRect(0, 0, POSTCARD_W, POSTCARD_H);

  const stripeBands: [number, number, string][] = [
    [0, 32, '#7A1F1F'],
    [56, 88, '#22364E'],
  ];
  const period = 112;
  const diag = Math.hypot(POSTCARD_W, POSTCARD_H);
  ctx.translate(POSTCARD_W / 2, POSTCARD_H / 2);
  ctx.rotate(-Math.PI / 4);

  for (let pos = -diag; pos < diag; pos += period) {
    for (const [bStart, bEnd, color] of stripeBands) {
      ctx.fillStyle = color;
      ctx.fillRect(pos + bStart, -diag, bEnd - bStart, diag * 2);
    }
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(42, 34, 28, 0.58)';
  ctx.lineWidth = 3;
  ctx.strokeRect(
    thickness + 14,
    thickness + 14,
    POSTCARD_W - (thickness + 14) * 2,
    POSTCARD_H - (thickness + 14) * 2
  );
  ctx.restore();
}

function drawStationeryFrame(
  ctx: CanvasRenderingContext2D,
  frameId: FrameStyleId | undefined,
  inkHex: string,
  isBackSide: boolean
): void {
  if (!isBackSide && (!frameId || frameId === 'frame-plain')) {
    return;
  }

  ctx.save();
  if (frameId === 'frame-airmail') {
    drawFourSidedAirmailBorder(ctx, 28);
  } else if (frameId === 'frame-ornate') {
    const brass = '#8F6A2E';
    ctx.strokeStyle = inkHex;
    ctx.lineWidth = 5.5;
    ctx.strokeRect(36, 36, POSTCARD_W - 72, POSTCARD_H - 72);
    ctx.strokeStyle = brass;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(56, 56, POSTCARD_W - 112, POSTCARD_H - 112);
    const corners: Array<[number, number, number, number]> = [
      [56, 56, 1, 1],
      [POSTCARD_W - 56, 56, -1, 1],
      [56, POSTCARD_H - 56, 1, -1],
      [POSTCARD_W - 56, POSTCARD_H - 56, -1, -1],
    ];
    ctx.strokeStyle = brass;
    ctx.lineWidth = 4.5;
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * 12, cy + sy * 54);
      ctx.lineTo(cx + sx * 12, cy + sy * 12);
      ctx.lineTo(cx + sx * 54, cy + sy * 12);
      ctx.stroke();
    }
  } else if (frameId === 'frame-classic') {
    ctx.strokeStyle = inkHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(38, 38, POSTCARD_W - 76, POSTCARD_H - 76);
    ctx.strokeStyle = 'rgba(54, 42, 34, 0.55)';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(56, 56, POSTCARD_W - 112, POSTCARD_H - 112);
  } else if (isBackSide) {
    const inset = 68;
    drawOrganicRule(ctx, inset, inset, POSTCARD_W - inset, inset, inkHex, 8.5, 'b-top');
    drawOrganicRule(
      ctx,
      POSTCARD_W - inset,
      inset,
      POSTCARD_W - inset,
      POSTCARD_H - inset,
      inkHex,
      8.5,
      'b-right'
    );
    drawOrganicRule(
      ctx,
      POSTCARD_W - inset,
      POSTCARD_H - inset,
      inset,
      POSTCARD_H - inset,
      inkHex,
      8.5,
      'b-bottom'
    );
    drawOrganicRule(ctx, inset, POSTCARD_H - inset, inset, inset, inkHex, 8.5, 'b-left');
  }
  ctx.restore();
}

function drawCircularArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  bottomArc: boolean
): void {
  const chars = text.split('');
  if (chars.length === 0) return;
  const totalAngle = endAngle - startAngle;
  const step = chars.length > 1 ? totalAngle / (chars.length - 1) : 0;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, idx) => {
    const angle = startAngle + step * idx;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.rotate(bottomArc ? angle - Math.PI / 2 : angle + Math.PI / 2);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });
  ctx.restore();
}

function drawReferencePostmarkAndStamp(
  ctx: CanvasRenderingContext2D,
  cityLabel: string,
  stampImg: HTMLImageElement | null,
  displayFont: string,
  stampFont: string
): void {
  const maxBoxW = 336;
  const maxBoxH = 385;
  const centerX = 2075;
  const centerY = 344;

  let boxW = 315;
  let boxH = 385;
  let drawW = 0;
  let drawH = 0;
  const pad = 12;

  if (stampImg && stampImg.complete && stampImg.naturalWidth > 0) {
    const scale = Math.min(
      (maxBoxW - pad * 2) / stampImg.naturalWidth,
      (maxBoxH - pad * 2) / stampImg.naturalHeight
    );
    drawW = Math.round(stampImg.naturalWidth * scale);
    drawH = Math.round(stampImg.naturalHeight * scale);
    boxW = drawW + pad * 2;
    boxH = drawH + pad * 2;
  }

  const stampX = Math.round(centerX - boxW / 2);
  const stampY = Math.round(centerY - boxH / 2);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.strokeStyle = '#5B4342';
  ctx.lineWidth = 4.5;
  ctx.strokeRect(stampX, stampY, boxW, boxH);

  if (stampImg && stampImg.complete && stampImg.naturalWidth > 0) {
    ctx.drawImage(stampImg, stampX + pad, stampY + pad, drawW, drawH);
  } else {
    ctx.fillStyle = '#5B4342';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 44px ${displayFont}`;
    ctx.fillText('PLACE', stampX + boxW / 2, stampY + boxH / 2 - 58);
    ctx.fillText('STAMP', stampX + boxW / 2, stampY + boxH / 2);
    ctx.fillText('HERE', stampX + boxW / 2, stampY + boxH / 2 + 58);
  }

  const pmX = 1695;
  const pmY = 340;
  const pmR = 148;

  ctx.strokeStyle = 'rgba(28, 24, 21, 0.88)';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  for (let w = 0; w < 5; w++) {
    const wy = pmY - 96 + w * 48;
    ctx.beginPath();
    ctx.moveTo(pmX - 270, wy);
    ctx.bezierCurveTo(pmX - 180, wy - 20, pmX - 110, wy + 18, pmX, wy - 4);
    ctx.bezierCurveTo(pmX + 120, wy - 24, pmX + 240, wy + 18, pmX + 370, wy - 6);
    ctx.stroke();
  }

  const scallops = 24;
  ctx.fillStyle = '#221D1A';
  ctx.beginPath();
  for (let i = 0; i <= scallops * 6; i++) {
    const a = (i * Math.PI * 2) / (scallops * 6);
    const rad = pmR + Math.sin(a * scallops) * 6.5;
    const px = pmX + Math.cos(a) * rad;
    const py = pmY + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(236, 231, 218, 0.92)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(pmX, pmY, pmR - 50, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ECE7DA';
  ctx.font = `700 22px ${stampFont}`;
  drawCircularArcText(
    ctx,
    'OFFICIAL DAKBAKSHO',
    pmX,
    pmY,
    pmR - 25,
    -Math.PI * 0.88,
    -Math.PI * 0.12,
    false
  );
  drawCircularArcText(
    ctx,
    'POSTCARD · 1886',
    pmX,
    pmY,
    pmR - 25,
    Math.PI * 0.84,
    Math.PI * 0.16,
    true
  );

  const cityWord = cityLabel.split(/[\s(]/)[0].slice(0, 10).toUpperCase();
  ctx.fillStyle = '#ECE7DA';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 28px ${displayFont}`;
  ctx.fillText(cityWord, pmX, pmY - 12);
  ctx.font = `700 21px ${stampFont}`;
  ctx.fillText('★ 1886 ★', pmX, pmY + 24);
  ctx.restore();
}

function drawSealEmblemGlyph(
  ctx: CanvasRenderingContext2D,
  sealId: SealEmblemId | undefined,
  cx: number,
  cy: number,
  r: number,
  initials: string,
  displayFont: string
): void {
  ctx.save();
  ctx.strokeStyle = '#FAF5EA';
  ctx.fillStyle = '#FAF5EA';
  ctx.lineWidth = Math.max(3, r * 0.05);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (sealId === 'compass') {
    const arm = r * 0.48;
    ctx.beginPath();
    ctx.moveTo(cx, cy - arm);
    ctx.lineTo(cx + arm * 0.28, cy);
    ctx.lineTo(cx, cy + arm);
    ctx.lineTo(cx - arm * 0.28, cy);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - arm, cy);
    ctx.lineTo(cx, cy - arm * 0.24);
    ctx.lineTo(cx + arm, cy);
    ctx.lineTo(cx, cy + arm * 0.24);
    ctx.closePath();
    ctx.stroke();
  } else if (sealId === 'heart') {
    const s = r * 0.42;
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.9);
    ctx.bezierCurveTo(cx - s * 1.4, cy + s * 0.1, cx - s * 1.1, cy - s * 0.95, cx, cy - s * 0.25);
    ctx.bezierCurveTo(cx + s * 1.1, cy - s * 0.95, cx + s * 1.4, cy + s * 0.1, cx, cy + s * 0.9);
    ctx.fill();
  } else if (sealId === 'anchor') {
    const s = r * 0.44;
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.62, s * 0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.4);
    ctx.lineTo(cx, cy + s * 0.72);
    ctx.moveTo(cx - s * 0.48, cy - s * 0.1);
    ctx.lineTo(cx + s * 0.48, cy - s * 0.1);
    ctx.moveTo(cx - s * 0.62, cy + s * 0.28);
    ctx.quadraticCurveTo(cx, cy + s * 0.98, cx + s * 0.62, cy + s * 0.28);
    ctx.stroke();
  } else if (sealId === 'rose') {
    const s = r * 0.36;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * s * 0.45, cy + Math.sin(a) * s * 0.45, s * 0.42, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (sealId === 'owl') {
    const s = r * 0.4;
    ctx.beginPath();
    ctx.arc(cx - s * 0.36, cy - s * 0.18, s * 0.28, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.36, cy - s * 0.18, s * 0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - s * 0.36, cy - s * 0.18, s * 0.1, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.36, cy - s * 0.18, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.14, cy + s * 0.18);
    ctx.lineTo(cx, cy + s * 0.46);
    ctx.lineTo(cx + s * 0.14, cy + s * 0.18);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.font = `700 ${Math.round(r * 0.56)}px ${displayFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, cx, cy + 3);
  }
  ctx.restore();
}

function drawWaxSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  waxColor: string,
  initials: string,
  displayFont: string,
  sealId?: SealEmblemId
): void {
  ctx.save();
  const baseColor = waxColor || '#86201D';

  ctx.fillStyle = 'rgba(26, 20, 15, 0.22)';
  ctx.beginPath();
  ctx.arc(cx + 5, cy + 7, radius + 3, 0, Math.PI * 2);
  ctx.fill();

  const lobes = 14;
  ctx.fillStyle = baseColor;
  ctx.beginPath();
  for (let i = 0; i <= lobes * 4; i++) {
    const angle = (i * Math.PI * 2) / (lobes * 4);
    const wobble = Math.sin(angle * lobes) * (radius * 0.045);
    const rad = radius + wobble;
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(248, 243, 232, 0.88)';
  ctx.lineWidth = Math.max(2.8, radius * 0.038);
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.78, 0, Math.PI * 2);
  ctx.stroke();

  drawSealEmblemGlyph(ctx, sealId, cx, cy, radius, initials, displayFont);
  ctx.restore();
}

function paintFront(
  ctx: CanvasRenderingContext2D,
  spec: PostcardRenderSpec,
  stampImg: HTMLImageElement | null,
  fonts: { display: string; stamp: string; letter: string; lang: CallingCardNoteLang }
): void {
  const inkHex = (spec.inkId ? INK_MAP[spec.inkId]?.hex : undefined) ?? '#231A14';
  const accentInk = spec.inkId === 'ink-indigo' || spec.inkId === 'ink-pine' ? inkHex : '#5B4342';

  drawVintagePaper(ctx, `${spec.poBox}-front-ref`, spec.paperId);
  drawStationeryFrame(ctx, spec.frameId, inkHex, false);

  const visibleDisplayName =
    spec.showFullIdentity || spec.nameVisibility !== 'ONLY_ME'
      ? spec.name
      : 'PO Box Correspondent';
  const resolvedHandle =
    spec.visibleHandle && (spec.showFullIdentity || !spec.hideHandle)
      ? spec.visibleHandle
      : null;
  const publicUrl = formatPublicCardDisplayUrl(spec.poBox);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accentInk;
  ctx.font = `700 96px ${fonts.display}`;
  ctx.fillText('DAKBAKSHO POST CARD', POSTCARD_W / 2, 174);

  drawOrganicRule(ctx, 1200, 260, 1200, 1480, inkHex, 5.2, `${spec.poBox}-div`);

  ctx.textAlign = 'center';
  ctx.fillStyle = inkHex;
  ctx.font = `600 38px ${fonts.display}`;
  ctx.fillText('This space, as well as the back, may be', 610, 294);
  ctx.fillText('used for Inland Messages.', 610, 342);

  if (spec.paperId === 'stock-lined') {
    drawLinedCorrespondenceRules(ctx);
  }

  const textLeftX = spec.paperId === 'stock-lined' ? 156 : 136;
  const textMaxW = spec.paperId === 'stock-lined' ? 925 : 945;

  ctx.textAlign = 'left';
  ctx.fillStyle = inkHex;
  ctx.font =
    fonts.lang === 'bn'
      ? `700 70px ${fonts.letter}`
      : `italic 700 70px ${fonts.letter}`;
  const salutation =
    fonts.lang === 'bn' ? 'প্রিয় সুহৃদ,' : `Hello from ${spec.cityLabel},`;
  ctx.fillText(salutation, textLeftX, 514);

  const randomPostcardNote = pickPostcardLeftNote(spec, fonts.lang);
  ctx.fillStyle = inkHex;
  ctx.font = fonts.lang === 'bn' ? `400 62px ${fonts.letter}` : `400 60px ${fonts.letter}`;
  const lines = wrapTextLines(ctx, randomPostcardNote, textMaxW, 5);
  lines.forEach((line, idx) => {
    ctx.fillText(line, textLeftX, 646 + idx * 102);
  });

  drawWaxSeal(
    ctx,
    220,
    1185,
    78,
    spec.waxColor,
    spec.initials,
    fonts.display,
    spec.sealId
  );

  ctx.fillStyle = inkHex;
  ctx.font = `italic 600 54px ${fonts.display}`;
  ctx.fillText('From:', 126, 1418);
  drawOrganicRule(ctx, 292, 1424, 1085, 1424, inkHex, 4.8, `${spec.poBox}-from`);

  ctx.fillStyle = accentInk;
  ctx.font = `700 40px ${fonts.stamp}`;
  let fromText = publicUrl;
  while (fromText.length > 10 && ctx.measureText(fromText).width > 765) {
    fromText = `${fromText.slice(0, -4)}...`;
  }
  ctx.fillText(fromText, 310, 1400);

  drawReferencePostmarkAndStamp(ctx, spec.cityLabel, stampImg, fonts.display, fonts.stamp);

  ctx.textAlign = 'center';
  ctx.fillStyle = inkHex;
  ctx.font = `600 38px ${fonts.display}`;
  ctx.fillText('The address only may be written', 1785, 636);
  ctx.fillText('here.', 1785, 684);

  const addressRows: Array<{ text: string; font: string; color: string }> = [
    {
      text: visibleDisplayName,
      font: `700 64px ${fonts.display}`,
      color: inkHex,
    },
    {
      text: spec.poBox,
      font: `700 58px ${fonts.stamp}`,
      color: inkHex,
    },
    ...(resolvedHandle
      ? [
          {
            text: resolvedHandle,
            font: `700 46px ${fonts.stamp}`,
            color: accentInk,
          },
          {
            text: `${spec.cityLabel} · General Post Office`,
            font: `600 46px ${fonts.display}`,
            color: inkHex,
          },
        ]
      : [
          {
            text: `${spec.cityLabel} · General Post Office`,
            font: `600 48px ${fonts.display}`,
            color: inkHex,
          },
          {
            text:
              spec.policyTone === 'paused'
                ? spec.policyLabel
                : spec.allowAnonymousMail
                  ? `${spec.policyLabel} · Anonymous OK`
                  : spec.policyLabel,
            font: `700 42px ${fonts.stamp}`,
            color: accentInk,
          },
        ]),
  ];

  const lineX1 = 1300;
  const lineX2 = 2265;
  const maxAddrW = lineX2 - lineX1 - 20;
  addressRows.forEach((row, idx) => {
    const ruleY = 855 + idx * 174;
    drawOrganicRule(ctx, lineX1, ruleY, lineX2, ruleY, inkHex, 4.5, `${spec.poBox}-r-${idx}`);
    ctx.textAlign = 'left';
    ctx.fillStyle = row.color;
    ctx.font = row.font;
    let text = row.text;
    while (text.length > 8 && ctx.measureText(text).width > maxAddrW) {
      text = `${text.slice(0, -4)}...`;
    }
    ctx.fillText(text, lineX1 + 10, ruleY - 22);
  });
}

export async function renderPostcardFrontCanvas(
  canvas: HTMLCanvasElement,
  spec: PostcardRenderSpec,
  options?: PostcardRenderOptions
): Promise<void> {
  const scale = Math.min(1, Math.max(0.25, options?.scale ?? 1));
  canvas.width = Math.round(POSTCARD_W * scale);
  canvas.height = Math.round(POSTCARD_H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  await waitForWebFonts();
  const fonts = resolveCanvasFonts(spec.fontId);

  const stampId: StampId = spec.stampId ?? 'bengal';
  const cachedSrc = STAMP_IMAGE_PATHS[stampId] ?? STAMP_IMAGE_PATHS.bengal;
  const cachedImg = stampImageCache.get(cachedSrc) ?? null;

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  paintFront(ctx, spec, cachedImg, fonts);

  if (!cachedImg) {
    const loaded = await loadStampImage(stampId);
    if (loaded) {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      paintFront(ctx, spec, loaded, fonts);
    }
  }
}

export async function renderPostcardQrBackCanvas(
  canvas: HTMLCanvasElement,
  spec: PostcardRenderSpec,
  options?: PostcardRenderOptions
): Promise<void> {
  const scale = Math.min(1, Math.max(0.25, options?.scale ?? 1));
  canvas.width = Math.round(POSTCARD_W * scale);
  canvas.height = Math.round(POSTCARD_H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  await waitForWebFonts();
  const fonts = resolveCanvasFonts(spec.fontId);
  const inkHex = (spec.inkId ? INK_MAP[spec.inkId]?.hex : undefined) ?? '#23332B';
  const accentInk = spec.inkId === 'ink-indigo' || spec.inkId === 'ink-pine' ? inkHex : '#5B4342';

  drawVintagePaper(ctx, `${spec.poBox}-back-ref`, spec.paperId);
  drawStationeryFrame(ctx, spec.frameId, inkHex, true);

  const qrSize = 860;
  const qrX = 215;
  const qrY = Math.round((POSTCARD_H - qrSize) / 2) - 24;
  const pad = 42;

  ctx.fillStyle = '#FAF7F0';
  ctx.fillRect(qrX - pad, qrY - pad, qrSize + pad * 2, qrSize + pad * 2);
  ctx.strokeStyle = inkHex;
  ctx.lineWidth = 4.5;
  ctx.strokeRect(qrX - pad, qrY - pad, qrSize + pad * 2, qrSize + pad * 2);

  const matrix = generateQrMatrix(spec.cardUrl);
  const quiet = 2;
  const count = matrix.length + quiet * 2;
  const cell = Math.floor(qrSize / count);
  const actualQrW = cell * count;
  const startX = qrX + Math.floor((qrSize - actualQrW) / 2);
  const startY = qrY + Math.floor((qrSize - actualQrW) / 2);

  ctx.fillStyle = '#181411';
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix.length; c++) {
      if (matrix[r][c]) {
        ctx.fillRect(startX + (c + quiet) * cell, startY + (r + quiet) * cell, cell, cell);
      }
    }
  }

  const rightCenterX = 1715;
  const visibleDisplayName =
    spec.showFullIdentity || spec.nameVisibility !== 'ONLY_ME'
      ? spec.name
      : 'PO Box Correspondent';
  const resolvedHandle =
    spec.visibleHandle && (spec.showFullIdentity || !spec.hideHandle)
      ? spec.visibleHandle
      : null;
  const publicUrl = formatPublicCardDisplayUrl(spec.poBox);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = inkHex;
  ctx.font = `700 104px ${fonts.display}`;
  ctx.fillText('DAKBAKSHO', rightCenterX, 368);

  ctx.fillStyle = accentInk;
  ctx.font = `700 36px ${fonts.stamp}`;
  ctx.fillText('SLOW MAIL · EST. 1886', rightCenterX, 442);

  drawOrganicRule(ctx, 1415, 498, 2015, 498, inkHex, 3.8, 'b-mid');

  drawWaxSeal(
    ctx,
    rightCenterX,
    678,
    102,
    spec.waxColor,
    spec.initials,
    fonts.display,
    spec.sealId
  );

  ctx.fillStyle = inkHex;
  ctx.font = `700 62px ${fonts.display}`;
  let nameLine = visibleDisplayName;
  while (nameLine.length > 10 && ctx.measureText(nameLine).width > 860) {
    nameLine = `${nameLine.slice(0, -4)}...`;
  }
  ctx.fillText(nameLine, rightCenterX, 902);

  ctx.fillStyle = inkHex;
  ctx.font = `700 64px ${fonts.stamp}`;
  ctx.fillText(spec.poBox, rightCenterX, 1004);

  if (resolvedHandle) {
    ctx.fillStyle = accentInk;
    ctx.font = `700 44px ${fonts.stamp}`;
    let handleLine = resolvedHandle;
    while (handleLine.length > 10 && ctx.measureText(handleLine).width > 860) {
      handleLine = `${handleLine.slice(0, -4)}...`;
    }
    ctx.fillText(handleLine, rightCenterX, 1094);
  }

  ctx.fillStyle = inkHex;
  ctx.font = `700 38px ${fonts.stamp}`;
  ctx.fillText(publicUrl, rightCenterX, resolvedHandle ? 1178 : 1106);

  ctx.fillStyle = inkHex;
  ctx.font = `italic 600 38px ${fonts.display}`;
  ctx.fillText('Scan to dispatch a sealed letter', rightCenterX, resolvedHandle ? 1264 : 1206);

  ctx.textAlign = 'left';
  ctx.fillStyle = inkHex;
  ctx.font = `italic 600 34px ${fonts.display}`;
  ctx.fillText('Dispatched via Dakbaksho Postal Service · 1886', 118, POSTCARD_H - 108);
}
