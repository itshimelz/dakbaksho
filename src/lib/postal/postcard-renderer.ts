import { generateQrMatrix } from '@/lib/postal/qr-matrix';

export const POSTCARD_W = 1080;
export const POSTCARD_H = 1350;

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
}

const POLICY_COLORS: Record<
  PostcardRenderSpec['policyTone'],
  { border: string; bg: string; text: string }
> = {
  open: { border: '#244836', bg: 'rgba(36, 72, 54, 0.1)', text: '#244836' },
  contacts: { border: '#20364F', bg: 'rgba(32, 54, 79, 0.1)', text: '#20364F' },
  paused: { border: '#8F641B', bg: 'rgba(143, 100, 27, 0.14)', text: '#8F641B' },
};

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

function drawAirmailBorder(ctx: CanvasRenderingContext2D, outer: number, band: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(outer, outer, POSTCARD_W - outer * 2, POSTCARD_H - outer * 2);
  ctx.rect(
    outer + band,
    outer + band,
    POSTCARD_W - (outer + band) * 2,
    POSTCARD_H - (outer + band) * 2
  );
  ctx.clip('evenodd');

  ctx.fillStyle = '#FAF5EA';
  ctx.fillRect(outer, outer, POSTCARD_W - outer * 2, POSTCARD_H - outer * 2);

  const stripeW = 24;
  const step = 48;
  let idx = 0;
  for (let x = -POSTCARD_H; x < POSTCARD_W + POSTCARD_H; x += step) {
    ctx.fillStyle = idx % 2 === 0 ? '#86201D' : '#20364F';
    ctx.beginPath();
    ctx.moveTo(x, outer);
    ctx.lineTo(x + stripeW, outer);
    ctx.lineTo(x + stripeW - POSTCARD_H, POSTCARD_H - outer);
    ctx.lineTo(x - POSTCARD_H, POSTCARD_H - outer);
    ctx.closePath();
    ctx.fill();
    idx += 1;
  }
  ctx.restore();
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  inset: number,
  len: number,
  color: string
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  const corners: Array<[number, number, number, number]> = [
    [inset, inset, 1, 1],
    [POSTCARD_W - inset, inset, -1, 1],
    [inset, POSTCARD_H - inset, 1, -1],
    [POSTCARD_W - inset, POSTCARD_H - inset, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * len);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * len, cy);
    ctx.stroke();
  }
}

const BD_MAP_POLY: ReadonlyArray<[number, number]> = [
  [0.24, 0.08],
  [0.32, 0.11],
  [0.36, 0.17],
  [0.44, 0.18],
  [0.49, 0.27],
  [0.57, 0.29],
  [0.67, 0.29],
  [0.80, 0.30],
  [0.92, 0.28],
  [0.95, 0.35],
  [0.86, 0.42],
  [0.78, 0.48],
  [0.75, 0.56],
  [0.70, 0.61],
  [0.74, 0.71],
  [0.80, 0.82],
  [0.86, 0.92],
  [0.80, 0.96],
  [0.74, 0.89],
  [0.68, 0.79],
  [0.61, 0.74],
  [0.54, 0.79],
  [0.49, 0.85],
  [0.42, 0.83],
  [0.37, 0.87],
  [0.28, 0.85],
  [0.22, 0.87],
  [0.16, 0.80],
  [0.19, 0.71],
  [0.13, 0.66],
  [0.16, 0.57],
  [0.11, 0.52],
  [0.17, 0.43],
  [0.12, 0.36],
  [0.18, 0.28],
  [0.16, 0.19],
];

function drawPostageStampAndCancel(
  ctx: CanvasRenderingContext2D,
  cityLabel: string,
  _waxColor: string
): void {
  const stampX = POSTCARD_W - 236;
  const stampY = 98;
  const stampW = 140;
  const stampH = 168;
  const stampRed = '#D32128';
  const paperCream = '#FAF6EE';

  ctx.save();
  ctx.beginPath();
  ctx.rect(stampX, stampY, stampW, stampH);
  const perfR = 4.6;
  const perfStep = 14;
  for (let x = stampX + 7; x < stampX + stampW; x += perfStep) {
    ctx.moveTo(x + perfR, stampY);
    ctx.arc(x, stampY, perfR, 0, Math.PI * 2, true);
    ctx.moveTo(x + perfR, stampY + stampH);
    ctx.arc(x, stampY + stampH, perfR, 0, Math.PI * 2, true);
  }
  for (let y = stampY + 7; y < stampY + stampH; y += perfStep) {
    ctx.moveTo(stampX + perfR, y);
    ctx.arc(stampX, y, perfR, 0, Math.PI * 2, true);
    ctx.moveTo(stampX + stampW + perfR, y);
    ctx.arc(stampX + stampW, y, perfR, 0, Math.PI * 2, true);
  }
  ctx.clip('evenodd');

  ctx.fillStyle = stampRed;
  ctx.fillRect(stampX, stampY, stampW, stampH);

  const winX = stampX + 41;
  const winY = stampY + 18;
  const winW = 67;
  const winH = 84;
  ctx.fillStyle = paperCream;
  ctx.fillRect(winX, winY, winW, winH);

  ctx.fillStyle = stampRed;
  ctx.beginPath();
  BD_MAP_POLY.forEach(([nx, ny], idx) => {
    const px = winX + 6 + nx * (winW - 12);
    const py = winY + 6 + ny * (winH - 12);
    if (idx === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  });
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = paperCream;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.save();
  ctx.translate(stampX + 20, stampY + 38);
  ctx.rotate(-Math.PI / 2);
  ctx.font = '900 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('.10', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.translate(stampX + 34, stampY + 96);
  ctx.rotate(-Math.PI / 2);
  ctx.font = '700 9.5px system-ui, -apple-system, sans-serif';
  ctx.fillText('BANGLADESH', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.translate(stampX + 19, stampY + 106);
  ctx.rotate(-Math.PI / 2);
  ctx.font = '700 11px sans-serif';
  ctx.fillText('বাংলাদেশ', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.translate(stampX + 123, stampY + 65);
  ctx.rotate(-Math.PI / 2);
  ctx.font = '900 23px system-ui, -apple-system, sans-serif';
  ctx.fillText('DESH', 0, 0);
  ctx.restore();

  ctx.font = '900 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('BANGLA', stampX + 80, stampY + 146);

  ctx.restore();

  const cx = stampX - 58;
  const cy = stampY + 84;
  ctx.strokeStyle = 'rgba(33, 25, 20, 0.58)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.stroke();

  const cityWord = cityLabel.split(' ')[0].slice(0, 8).toUpperCase();
  ctx.fillStyle = 'rgba(33, 25, 20, 0.66)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 13px "Courier New", monospace';
  ctx.fillText(cityWord, cx, cy - 10);
  ctx.fillText('1886', cx, cy + 12);

  ctx.strokeStyle = 'rgba(33, 25, 20, 0.45)';
  ctx.lineWidth = 1.8;
  for (let w = 0; w < 4; w++) {
    const wy = cy - 22 + w * 14;
    ctx.beginPath();
    ctx.moveTo(cx + 50, wy);
    ctx.quadraticCurveTo(cx + 76, wy - 6, cx + 102, wy);
    ctx.quadraticCurveTo(cx + 128, wy + 6, cx + 154, wy);
    ctx.stroke();
  }
}

export function renderPostcardFrontCanvas(
  canvas: HTMLCanvasElement,
  spec: PostcardRenderSpec
): void {
  canvas.width = POSTCARD_W;
  canvas.height = POSTCARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#1E1713';
  ctx.fillRect(0, 0, POSTCARD_W, POSTCARD_H);

  const outer = 38;
  const band = 18;
  const inner = outer + band + 16;
  const centerX = POSTCARD_W / 2;
  const contentW = POSTCARD_W - inner * 2;

  drawAirmailBorder(ctx, outer, band);

  ctx.fillStyle = '#FAF5EA';
  ctx.fillRect(outer + band, outer + band, POSTCARD_W - (outer + band) * 2, POSTCARD_H - (outer + band) * 2);

  ctx.strokeStyle = '#211914';
  ctx.lineWidth = 4;
  ctx.strokeRect(outer, outer, POSTCARD_W - outer * 2, POSTCARD_H - outer * 2);

  ctx.strokeStyle = '#CBB99C';
  ctx.lineWidth = 2;
  ctx.strokeRect(inner, inner, contentW, POSTCARD_H - inner * 2);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#86201D';
  ctx.font = '700 20px "Courier New", monospace';
  ctx.fillText('CARTE POSTALE · 1886', inner + 34, 142);

  ctx.fillStyle = '#5C4B3E';
  ctx.font = '700 17px "Courier New", monospace';
  ctx.fillText('UNIVERSAL POSTAL UNION', inner + 34, 174);

  const pStyle = POLICY_COLORS[spec.policyTone];
  const badgeText = spec.policyLabel.toUpperCase();
  ctx.font = '700 17px "Courier New", monospace';
  const badgeW = Math.max(194, ctx.measureText(badgeText).width + 32);
  const badgeH = 36;
  ctx.fillStyle = pStyle.bg;
  ctx.fillRect(inner + 34, 198, badgeW, badgeH);
  ctx.strokeStyle = pStyle.border;
  ctx.lineWidth = 2;
  ctx.strokeRect(inner + 34, 198, badgeW, badgeH);
  ctx.fillStyle = pStyle.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, inner + 34 + badgeW / 2, 198 + badgeH / 2 + 1);

  drawPostageStampAndCancel(ctx, spec.cityLabel, spec.waxColor);

  ctx.strokeStyle = '#CBB99C';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(inner + 34, 290);
  ctx.lineTo(POSTCARD_W - inner - 34, 290);
  ctx.stroke();

  const sealY = 408;
  const sealR = 72;
  ctx.strokeStyle = '#CBB99C';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(inner + 54, sealY);
  ctx.lineTo(centerX - sealR - 28, sealY);
  ctx.moveTo(centerX + sealR + 28, sealY);
  ctx.lineTo(POSTCARD_W - inner - 54, sealY);
  ctx.stroke();

  ctx.fillStyle = spec.waxColor || '#86201D';
  ctx.beginPath();
  ctx.arc(centerX, sealY, sealR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FAF5EA';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(centerX, sealY, sealR - 12, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#FAF5EA';
  ctx.font = '700 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.initials, centerX, sealY + 2);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#211914';
  const displayName = spec.name.length > 24 ? `${spec.name.slice(0, 22)}...` : spec.name;
  ctx.font = '700 66px Georgia, serif';
  ctx.fillText(displayName, centerX, 574);

  ctx.fillStyle = '#534438';
  ctx.font = 'italic 30px Georgia, serif';
  ctx.fillText(`${spec.cityLabel}  ·  ${spec.rankTitle}`, centerX, 628);

  if (spec.bio) {
    ctx.fillStyle = '#5C4B3E';
    ctx.font = '28px Georgia, serif';
    const bioLines = wrapTextLines(ctx, spec.bio, contentW - 120, 3);
    bioLines.forEach((line, idx) => {
      ctx.fillText(line, centerX, 696 + idx * 40);
    });
  }

  const boxX = inner + 48;
  const boxW = contentW - 96;
  const boxY = 856;
  const boxH = spec.visibleHandle ? 228 : 186;

  ctx.fillStyle = '#EFE5D2';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = '#43352A';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 7]);
  ctx.strokeRect(boxX, boxY, boxW, boxH);
  ctx.setLineDash([]);

  ctx.fillStyle = '#5C4B3E';
  ctx.font = '700 20px "Courier New", monospace';
  ctx.fillText('OFFICIAL POST OFFICE BOX', centerX, boxY + 50);

  ctx.fillStyle = '#211914';
  ctx.font = '700 56px "Courier New", monospace';
  ctx.fillText(spec.poBox, centerX, boxY + 122);

  if (spec.visibleHandle) {
    ctx.strokeStyle = '#CBB99C';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(boxX + 42, boxY + 150);
    ctx.lineTo(boxX + boxW - 42, boxY + 150);
    ctx.stroke();

    ctx.fillStyle = '#534438';
    ctx.font = '600 28px "Courier New", monospace';
    ctx.fillText(spec.visibleHandle, centerX, boxY + 194);
  }

  ctx.fillStyle = '#5C4B3E';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText('Dispatched by overland rail, coach & steamer', centerX, 1144);

  const ribbonH = 70;
  const ribbonY = POSTCARD_H - inner - ribbonH - 26;
  ctx.fillStyle = '#86201D';
  ctx.fillRect(boxX, ribbonY, boxW, ribbonH);
  ctx.fillStyle = '#FAF5EA';
  ctx.font = '700 25px "Courier New", monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.cardUrl.replace(/^https?:\/\//, ''), centerX, ribbonY + ribbonH / 2 + 1);
}

export function renderPostcardQrBackCanvas(
  canvas: HTMLCanvasElement,
  spec: PostcardRenderSpec
): void {
  canvas.width = POSTCARD_W;
  canvas.height = POSTCARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#1E1713';
  ctx.fillRect(0, 0, POSTCARD_W, POSTCARD_H);

  const outer = 42;
  const inner = 66;
  const centerX = POSTCARD_W / 2;
  const contentW = POSTCARD_W - inner * 2;

  ctx.fillStyle = '#FAF5EA';
  ctx.fillRect(outer, outer, POSTCARD_W - outer * 2, POSTCARD_H - outer * 2);

  ctx.strokeStyle = '#211914';
  ctx.lineWidth = 4;
  ctx.strokeRect(outer, outer, POSTCARD_W - outer * 2, POSTCARD_H - outer * 2);

  ctx.strokeStyle = '#AF8E4B';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(inner, inner, contentW, POSTCARD_H - inner * 2);

  drawCornerBrackets(ctx, inner + 14, 28, '#86201D');

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#86201D';
  ctx.font = '700 22px "Courier New", monospace';
  ctx.fillText('SCAN TO DISPATCH · DAKBAKSHO 1886', centerX, 146);

  ctx.fillStyle = '#534438';
  ctx.font = 'italic 26px Georgia, serif';
  ctx.fillText('Point your camera to write a slow-mail letter', centerX, 190);

  const qrOuterSize = 620;
  const qrFrameSize = 540;
  const qrOuterX = centerX - qrOuterSize / 2;
  const qrOuterY = 236;
  const qrX = centerX - qrFrameSize / 2;
  const qrY = qrOuterY + (qrOuterSize - qrFrameSize) / 2;

  ctx.fillStyle = '#EFE5D2';
  ctx.fillRect(qrOuterX, qrOuterY, qrOuterSize, qrOuterSize);
  ctx.strokeStyle = '#211914';
  ctx.lineWidth = 3;
  ctx.strokeRect(qrOuterX, qrOuterY, qrOuterSize, qrOuterSize);

  ctx.strokeStyle = '#AF8E4B';
  ctx.lineWidth = 2;
  ctx.strokeRect(qrOuterX + 14, qrOuterY + 14, qrOuterSize - 28, qrOuterSize - 28);

  const pips: Array<[number, number]> = [
    [qrOuterX + 20, qrOuterY + 20],
    [qrOuterX + qrOuterSize - 20, qrOuterY + 20],
    [qrOuterX + 20, qrOuterY + qrOuterSize - 20],
    [qrOuterX + qrOuterSize - 20, qrOuterY + qrOuterSize - 20],
  ];
  ctx.fillStyle = '#86201D';
  for (const [px, py] of pips) {
    ctx.beginPath();
    ctx.moveTo(px, py - 8);
    ctx.lineTo(px + 8, py);
    ctx.lineTo(px, py + 8);
    ctx.lineTo(px - 8, py);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#FCF8F0';
  ctx.fillRect(qrX, qrY, qrFrameSize, qrFrameSize);
  ctx.strokeStyle = '#43352A';
  ctx.lineWidth = 2;
  ctx.strokeRect(qrX, qrY, qrFrameSize, qrFrameSize);

  const qrMatrix = generateQrMatrix(spec.cardUrl);
  const qrModules = qrMatrix.length;
  const quiet = 3;
  const cellSize = qrFrameSize / (qrModules + quiet * 2);

  ctx.fillStyle = '#211914';
  for (let row = 0; row < qrModules; row++) {
    for (let col = 0; col < qrModules; col++) {
      if (qrMatrix[row][col]) {
        const mx = qrX + (col + quiet) * cellSize;
        const my = qrY + (row + quiet) * cellSize;
        ctx.fillRect(Math.floor(mx), Math.floor(my), Math.ceil(cellSize), Math.ceil(cellSize));
      }
    }
  }

  ctx.fillStyle = '#5C4B3E';
  ctx.font = '700 19px "Courier New", monospace';
  ctx.fillText('OFFICIAL POST OFFICE BOX', centerX, 926);

  ctx.fillStyle = '#211914';
  ctx.font = '700 54px "Courier New", monospace';
  ctx.fillText(spec.poBox, centerX, 992);

  const displayName = spec.name.length > 28 ? `${spec.name.slice(0, 26)}...` : spec.name;
  ctx.fillStyle = '#534438';
  ctx.font = '700 32px Georgia, serif';
  ctx.fillText(displayName, centerX, 1054);

  ctx.fillStyle = '#5C4B3E';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText(`${spec.cityLabel}  ·  ${spec.policyLabel}`, centerX, 1098);

  const boxX = inner + 48;
  const boxW = contentW - 96;
  const ribbonH = 70;
  const ribbonY = POSTCARD_H - inner - ribbonH - 26;
  ctx.fillStyle = '#86201D';
  ctx.fillRect(boxX, ribbonY, boxW, ribbonH);
  ctx.fillStyle = '#FAF5EA';
  ctx.font = '700 25px "Courier New", monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.cardUrl.replace(/^https?:\/\//, ''), centerX, ribbonY + ribbonH / 2 + 1);
}
