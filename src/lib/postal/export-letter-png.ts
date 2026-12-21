import { getCityById } from '@/lib/constants/cities';
import { isOriginHidden } from '@/lib/postal/addressing';
import { FONT_MAP, INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import { parseInlineFormat, type FormatStyle } from '@/lib/postal/inline-format';
import {
  format1886Date,
  format1886ShortDate,
  formatDurationMs,
  formatMonogram,
  hasNonAscii,
} from '@/lib/postal/transit';
import type { LetterRecord } from '@/types/postal';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function svgElementToImage(svgEl: SVGElement | null): Promise<HTMLImageElement | null> {
  if (!svgEl) return null;
  try {
    const clone = svgEl.cloneNode(true) as SVGElement;
    if (!clone.getAttribute('xmlns')) {
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }
    const serialized = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = await loadImage(url);
    URL.revokeObjectURL(url);
    return img;
  } catch {
    return null;
  }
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

export async function exportLetterAsPng(
  letter: LetterRecord,
  sheetElement: HTMLElement | null
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const originHidden = isOriginHidden(letter);
  const origin = getCityById(letter.senderCity);
  const dest = getCityById(letter.recipientCity);
  const pMeta = PAPER_MAP[letter.paper];
  const iMeta = INK_MAP[letter.ink];
  const fnMeta = FONT_MAP[letter.font] ?? FONT_MAP['font-literary'];
  const isGaslamp = typeof document !== 'undefined' && document.body.classList.contains('gaslamp-mode');
  const paperBg = isGaslamp ? pMeta.gaslampHex : pMeta.bgHex;
  const inkHex = iMeta.hex;

  const displayFont = resolveCssFont('var(--font-display)', 'Georgia, serif');
  const bodyFont = resolveCssFont(fnMeta.cssFamily, 'Georgia, serif');
  const stampFont = resolveCssFont('var(--font-stamp)', 'Courier New, monospace');

  const scale = 2;
  const outerW = 960;
  const outerPad = 24;
  const sheetX = outerPad;
  const sheetY = outerPad;
  const sheetW = outerW - outerPad * 2;
  const contentPadX = 48;
  const contentW = sheetW - contentPadX * 2;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) return;

  const bodyFontSize = 20;
  const bodyLineHeight = 32;
  mCtx.font = `${bodyFontSize}px ${bodyFont}`;
  const bodyLines = wrapFormattedLines(mCtx, letter.body, contentW, bodyFontSize, bodyFont);
  const bodyBlockH = Math.max(bodyLines.length * bodyLineHeight, 128);

  const headerTopH = 198;
  const salutationH = 44;
  const signoffH = 112;
  const postscriptH = 46;
  const sheetH = Math.max(540, headerTopH + salutationH + bodyBlockH + signoffH + postscriptH);
  const outerH = sheetH + outerPad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = outerW * scale;
  canvas.height = outerH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);

  ctx.fillStyle = paperBg;
  ctx.fillRect(0, 0, outerW, outerH);

  const isAgedPaper = letter.paper === 'stock-aged';
  const isLinedPaper = letter.paper === 'stock-lined';
  if (isAgedPaper) {
    ctx.save();
    const vignette = ctx.createRadialGradient(
      outerW * 0.5,
      outerH * 0.48,
      Math.min(outerW, outerH) * 0.14,
      outerW * 0.5,
      outerH * 0.5,
      Math.max(outerW, outerH) * 0.72
    );
    vignette.addColorStop(0, 'rgba(248, 236, 206, 0.28)');
    vignette.addColorStop(0.62, 'rgba(208, 172, 116, 0.10)');
    vignette.addColorStop(1, 'rgba(116, 74, 30, 0.34)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, outerW, outerH);

    const patches: [number, number, number, string][] = [
      [0.14, 0.16, 0.24, 'rgba(148, 100, 44, 0.16)'],
      [0.86, 0.18, 0.22, 'rgba(122, 78, 34, 0.14)'],
      [0.82, 0.84, 0.26, 'rgba(154, 104, 46, 0.17)'],
      [0.16, 0.86, 0.24, 'rgba(128, 82, 36, 0.15)'],
      [0.36, 0.58, 0.2, 'rgba(176, 128, 68, 0.12)'],
      [0.7, 0.44, 0.18, 'rgba(144, 96, 42, 0.1)'],
    ];
    for (const [px, py, pr, color] of patches) {
      const rx = outerW * px;
      const ry = outerH * py;
      const rad = Math.max(outerW, outerH) * pr;
      const grad = ctx.createRadialGradient(rx, ry, 0, rx, ry, rad);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'rgba(148, 100, 44, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, outerW, outerH);
    }

    for (const ratio of [0.34, 0.68]) {
      const fy = sheetY + sheetH * ratio;
      ctx.fillStyle = 'rgba(104, 68, 30, 0.16)';
      ctx.fillRect(sheetX, fy, sheetW, 1);
      ctx.fillStyle = 'rgba(255, 244, 218, 0.22)';
      ctx.fillRect(sheetX, fy + 1, sheetW, 1);
    }

    let seed = 18860519;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const speckCount = Math.min(2600, Math.floor((outerW * outerH) / 280));
    for (let i = 0; i < speckCount; i += 1) {
      const sx = Math.floor(nextRand() * outerW);
      const sy = Math.floor(nextRand() * outerH);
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

  if (letter.frame === 'frame-classic') {
    ctx.strokeStyle = '#534438';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sheetX, sheetY, sheetW, sheetH);
    ctx.strokeRect(sheetX + 4, sheetY + 4, sheetW - 8, sheetH - 8);
  } else if (letter.frame === 'frame-ornate') {
    ctx.strokeStyle = '#211914';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sheetX, sheetY, sheetW, sheetH);
    ctx.strokeStyle = '#AF8E4B';
    ctx.lineWidth = 1;
    ctx.strokeRect(sheetX + 6, sheetY + 6, sheetW - 12, sheetH - 12);
  } else if (letter.frame === 'frame-airmail') {
    ctx.save();
    ctx.strokeStyle = '#7A1F1F';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 10]);
    ctx.strokeRect(sheetX + 1, sheetY + 1, sheetW - 2, sheetH - 2);
    ctx.strokeStyle = '#20364F';
    ctx.lineDashOffset = 10;
    ctx.strokeRect(sheetX + 1, sheetY + 1, sheetW - 2, sheetH - 2);
    ctx.restore();
  } else {
    ctx.strokeStyle = '#CBB99C';
    ctx.lineWidth = 1;
    ctx.strokeRect(sheetX, sheetY, sheetW, sheetH);
  }

  ctx.save();
  ctx.strokeStyle = isLinedPaper
    ? 'rgba(110, 126, 144, 0.34)'
    : isAgedPaper
      ? 'rgba(116, 78, 38, 0.12)'
      : 'rgba(155, 134, 102, 0.22)';
  ctx.lineWidth = 1;
  for (let y = sheetY + 42; y < sheetY + sheetH - 20; y += bodyLineHeight) {
    ctx.beginPath();
    ctx.moveTo(sheetX + 20, y);
    ctx.lineTo(sheetX + sheetW - 20, y);
    ctx.stroke();
  }
  if (isLinedPaper) {
    ctx.strokeStyle = 'rgba(156, 72, 68, 0.22)';
    ctx.beginPath();
    ctx.moveTo(sheetX + 34, sheetY + 18);
    ctx.lineTo(sheetX + 34, sheetY + sheetH - 18);
    ctx.stroke();
  }
  ctx.restore();

  const cornerSvg = sheetElement?.querySelector('.sheet-corner-ornament svg') as SVGElement | null;
  const stampSvg = sheetElement?.querySelector('.reader-postal-marks svg:nth-of-type(1)') as SVGElement | null;
  const waxSvg = sheetElement?.querySelector('.reader-postal-marks svg:nth-of-type(2)') as SVGElement | null;

  const [cornerImg, stampImg, waxImg, watermarkImg, penImg] = await Promise.all([
    svgElementToImage(cornerSvg),
    svgElementToImage(stampSvg),
    svgElementToImage(waxSvg),
    loadImage('/assets/images/brass-posthorn-crest.webp'),
    loadImage('/assets/images/fountain-pen-inkwell.webp'),
  ]);

  if (watermarkImg) {
    ctx.save();
    ctx.globalAlpha = 0.09;
    const wmSize = Math.min(sheetW * 0.34, 260);
    ctx.drawImage(
      watermarkImg,
      sheetX + (sheetW - wmSize) / 2,
      sheetY + (sheetH - wmSize) / 2,
      wmSize,
      wmSize
    );
    ctx.restore();
  }

  if (cornerImg) {
    const cSize = 26;
    const cInset = 14;
    const corners: [number, number, number, number][] = [
      [sheetX + cInset, sheetY + cInset, 1, 1],
      [sheetX + sheetW - cInset, sheetY + cInset, -1, 1],
      [sheetX + cInset, sheetY + sheetH - cInset, 1, -1],
      [sheetX + sheetW - cInset, sheetY + sheetH - cInset, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, sy);
      ctx.drawImage(cornerImg, 0, 0, cSize, cSize);
      ctx.restore();
    }
  }

  const leftX = sheetX + contentPadX;
  const rightX = sheetX + sheetW - contentPadX;

  const monogramLabel = formatMonogram(letter.senderName);
  const monogram = `${monogramLabel} · ${new Date(letter.sentAtMs).getFullYear()}`;
  ctx.font = hasNonAscii(monogramLabel)
    ? `600 15px ${displayFont}, "Noto Serif Bengali", serif`
    : `600 15px ${displayFont}`;
  const monoW = Math.max(150, ctx.measureText(monogram).width + 36);
  const monoH = 34;
  const monoX = sheetX + (sheetW - monoW) / 2;
  const monoY = sheetY + 26;
  ctx.strokeStyle = '#534438';
  ctx.lineWidth = 1;
  ctx.strokeRect(monoX, monoY, monoW, monoH);
  ctx.fillStyle = '#211914';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(monogram, monoX + monoW / 2, monoY + monoH / 2 + 1);

  ctx.strokeStyle = '#CBB99C';
  ctx.beginPath();
  ctx.moveTo(leftX, sheetY + 76);
  ctx.lineTo(rightX, sheetY + 76);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `12px ${stampFont}`;
  ctx.fillStyle = '#756455';
  ctx.fillText('ADDRESSED TO', leftX, sheetY + 94);

  ctx.font = `700 22px ${displayFont}`;
  ctx.fillStyle = '#211914';
  ctx.fillText(`${letter.recipientName} · ${dest.name}`, leftX, sheetY + 120);

  ctx.textAlign = 'right';
  ctx.font = `italic 16px ${displayFont}`;
  ctx.fillStyle = '#534438';
  ctx.fillText(
    originHidden ? 'Undisclosed Post Office' : `${origin.name}, ${origin.region}`,
    rightX,
    sheetY + 96
  );

  ctx.font = `13px ${stampFont}`;
  ctx.fillStyle = '#756455';
  ctx.fillText(`Posted ${format1886Date(letter.sentAtMs)}`, rightX, sheetY + 126);

  ctx.save();
  ctx.strokeStyle = '#CBB99C';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(leftX, sheetY + 162);
  ctx.lineTo(rightX, sheetY + 162);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  if (isAgedPaper && !isGaslamp) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.92;
  }
  ctx.textAlign = 'left';
  ctx.font = `italic 21px ${displayFont}`;
  ctx.fillStyle = inkHex;
  ctx.fillText(letter.salutation, leftX, sheetY + 182);

  let cursorY = sheetY + 226;
  ctx.fillStyle = inkHex;
  for (const line of bodyLines) {
    let cursorX = leftX;
    for (const tok of line) {
      ctx.font = buildCanvasFont(bodyFontSize, bodyFont, tok);
      const w = ctx.measureText(tok.text).width;
      ctx.fillText(tok.text, cursorX, cursorY);
      if (tok.underline || tok.strike) {
        ctx.save();
        ctx.strokeStyle = inkHex;
        ctx.lineWidth = 1.25;
        if (tok.underline) {
          ctx.beginPath();
          ctx.moveTo(cursorX, cursorY + bodyFontSize + 3);
          ctx.lineTo(cursorX + w, cursorY + bodyFontSize + 3);
          ctx.stroke();
        }
        if (tok.strike) {
          ctx.beginPath();
          ctx.moveTo(cursorX, cursorY + bodyFontSize * 0.56);
          ctx.lineTo(cursorX + w, cursorY + bodyFontSize * 0.56);
          ctx.stroke();
        }
        ctx.restore();
      }
      cursorX += w;
    }
    cursorY += bodyLineHeight;
  }
  ctx.restore();

  const signoffTop = Math.max(cursorY + 12, sheetY + sheetH - signoffH - postscriptH);
  ctx.save();
  ctx.strokeStyle = '#CBB99C';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(leftX, signoffTop);
  ctx.lineTo(rightX, signoffTop);
  ctx.stroke();
  ctx.restore();

  const marksY = signoffTop + 20;
  let markX = leftX;
  if (stampImg) {
    ctx.drawImage(stampImg, markX, marksY, 44, 52);
    markX += 56;
  }
  if (waxImg) {
    ctx.drawImage(waxImg, markX, marksY + 4, 42, 42);
    markX += 54;
  }

  const pmCenterX = markX + 30;
  const pmCenterY = marksY + 25;
  ctx.save();
  ctx.strokeStyle = '#534438';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(pmCenterX, pmCenterY, 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#534438';
  ctx.font = `700 9px ${stampFont}`;
  ctx.fillText(
    originHidden ? 'PRIVATE' : origin.name.split(' (')[0].slice(0, 9).toUpperCase(),
    pmCenterX,
    pmCenterY - 8
  );
  ctx.font = `8px ${stampFont}`;
  ctx.fillText(format1886ShortDate(letter.sentAtMs), pmCenterX, pmCenterY + 7);
  markX += 70;

  if (penImg) {
    ctx.drawImage(penImg, markX, marksY - 2, 74, 54);
  }

  ctx.save();
  if (isAgedPaper && !isGaslamp) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.92;
  }
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#534438';
  ctx.font = `400 16px ${bodyFont}`;
  ctx.fillText(letter.closing, rightX, marksY + 2);

  ctx.fillStyle = inkHex;
  ctx.font = `400 18px ${bodyFont}`;
  ctx.fillText(letter.senderName, rightX, marksY + 24);
  ctx.restore();

  const footerRuleY = sheetY + sheetH - 46;
  ctx.strokeStyle = '#CBB99C';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(leftX, footerRuleY);
  ctx.lineTo(rightX, footerRuleY);
  ctx.stroke();

  ctx.font = `12px ${stampFont}`;
  ctx.fillStyle = '#756455';
  ctx.textAlign = 'left';
  ctx.fillText(
    originHidden
      ? `Carrier: ${letter.carrier} (Origin Hidden)`
      : `Carrier: ${letter.carrier} (${letter.distanceKm.toLocaleString()} km)`,
    leftX,
    footerRuleY + 12
  );

  ctx.textAlign = 'right';
  ctx.fillText(
    `Transit: ${formatDurationMs(letter.arrivesAtMs - letter.sentAtMs)} · Arrived ${format1886Date(letter.arrivesAtMs)}`,
    rightX,
    footerRuleY + 12
  );

  await new Promise<void>((resolve) => {
    canvas.toBlob(
      (blob) => {
        const a = document.createElement('a');
        a.download = `dakbaksho-letter-${letter.id}.png`;
        if (blob) {
          const url = URL.createObjectURL(blob);
          a.href = url;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } else {
          a.href = canvas.toDataURL('image/png', 1.0);
          a.click();
        }
        resolve();
      },
      'image/png',
      1.0
    );
  });
}
