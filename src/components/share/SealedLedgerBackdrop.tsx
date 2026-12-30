import React from 'react';

interface SealedLedgerBackdropProps {
  newYearEdition?: number | null;
  calm?: boolean;
}

interface BurstSpec {
  cx: number;
  cy: number;
  radius: number;
  rays: number;
  seed: number;
  tone: 'sepia' | 'brass';
  trail?: string;
}

interface StarSpec {
  x: number;
  y: number;
  size: number;
  kind: 'four' | 'dot' | 'diamond';
  tone: 'sepia' | 'brass';
}

function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return x - Math.floor(x);
}

function fmt(n: number): string {
  return n.toFixed(1);
}

function starPoints(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push(`${fmt(cx + Math.cos(angle) * r)},${fmt(cy + Math.sin(angle) * r)}`);
  }
  return pts.join(' ');
}

function CornerFlourish({ className }: { className: string }) {
  return (
    <svg
      className={`sealed-corner-ornament ${className}`}
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 116V24C3 12.4 12.4 3 24 3H116"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M8.5 114V27C8.5 16.8 16.8 8.5 27 8.5H114"
        stroke="currentColor"
        strokeWidth="0.9"
        opacity="0.72"
      />
      <path
        d="M15 48C12 36 14 23 23 16C30 11 40 12 47 15C38 17 30 22 25 29C20 35 17 42 15 48Z"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M13 27C10 21 12 13 18 10C23 7.5 30 9 34 12.5"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d="M16 16C11 11 6 14 5.5 20C5 25 9.5 28 13.5 25.5"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path
        d="M16 16C20 10 27 7 34 8.5C40 10 43 15 39 19C35.5 22.5 29 20.5 30.5 16.5"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d="M16 16C10 20 7 27 8.5 34C10 40 15 43 19 39C22.5 35.5 20.5 29 16.5 30.5"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d="M46 13.5C58 11 70 15 76 23C79.5 27.5 76 33 70.5 31C65.5 29.2 66.5 23 71 23"
        stroke="currentColor"
        strokeWidth="1.05"
        strokeLinecap="round"
      />
      <path
        d="M74 12C85 9 96 11 104 16.5C95 16 86 18 79 22"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.82"
      />
      <path
        d="M13.5 46C11 58 15 70 23 76C27.5 79.5 33 76 31 70.5C29.2 65.5 23 66.5 23 71"
        stroke="currentColor"
        strokeWidth="1.05"
        strokeLinecap="round"
      />
      <path
        d="M12 74C9 85 11 96 16.5 104C16 95 18 86 22 79"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.82"
      />
      <path
        d="M28 28C35 28 42 33 44 40C38 38 33 34 28 28Z"
        stroke="currentColor"
        strokeWidth="0.9"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path
        d="M28 28C28 35 33 42 40 44C38 38 34 33 28 28Z"
        stroke="currentColor"
        strokeWidth="0.9"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <circle cx="19" cy="19" r="2.2" fill="currentColor" opacity="0.72" />
      <circle cx="44" cy="44" r="1.4" fill="currentColor" opacity="0.58" />
      <circle cx="107" cy="12" r="1.3" fill="currentColor" opacity="0.55" />
      <circle cx="12" cy="107" r="1.3" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

function SideMidOrnament({ className }: { className: string }) {
  return (
    <svg
      className={`sealed-side-ornament ${className}`}
      viewBox="0 0 26 112"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M6 2C12 14 20 22 14 34C10 42 6 47 13 56C6 65 10 70 14 78C20 90 12 98 6 110"
        stroke="currentColor"
        strokeWidth="1.05"
        strokeLinecap="round"
      />
      <path
        d="M11 26C19 25 22 33 16 38C12 41 9 37 12 34"
        stroke="currentColor"
        strokeWidth="0.95"
        strokeLinecap="round"
      />
      <path
        d="M11 86C19 87 22 79 16 74C12 71 9 75 12 78"
        stroke="currentColor"
        strokeWidth="0.95"
        strokeLinecap="round"
      />
      <path
        d="M13 48L18 56L13 64L8 56L13 48Z"
        stroke="currentColor"
        strokeWidth="0.95"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <circle cx="13" cy="56" r="1.5" fill="currentColor" opacity="0.72" />
    </svg>
  );
}

function BottomCenterCrest() {
  return (
    <svg
      className="sealed-bottom-crest"
      viewBox="0 0 180 34"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 26C24 26 32 14 48 16C59 17.5 64 26 74 22C80 19.5 84 11 90 6C96 11 100 19.5 106 22C116 26 121 17.5 132 16C148 14 156 26 172 26"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path
        d="M44 22C38 28 28 28 24 23C22 20 25 17 28 19"
        stroke="currentColor"
        strokeWidth="0.95"
        strokeLinecap="round"
      />
      <path
        d="M136 22C142 28 152 28 156 23C158 20 155 17 152 19"
        stroke="currentColor"
        strokeWidth="0.95"
        strokeLinecap="round"
      />
      <path
        d="M66 19C62 12 69 7 75 11C79 13.5 76 18 72 17"
        stroke="currentColor"
        strokeWidth="0.95"
        strokeLinecap="round"
      />
      <path
        d="M114 19C118 12 111 7 105 11C101 13.5 104 18 108 17"
        stroke="currentColor"
        strokeWidth="0.95"
        strokeLinecap="round"
      />
      <path
        d="M90 10L96 20L90 29L84 20L90 10Z"
        stroke="currentColor"
        strokeWidth="0.95"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <circle cx="90" cy="20" r="1.6" fill="currentColor" opacity="0.76" />
      <circle cx="48" cy="11" r="1.1" fill="currentColor" opacity="0.58" />
      <circle cx="132" cy="11" r="1.1" fill="currentColor" opacity="0.58" />
    </svg>
  );
}

function EngravedBurst({ burst }: { burst: BurstSpec }) {
  const strokeColor = burst.tone === 'brass' ? '#8A672C' : '#584127';
  const accentColor = burst.tone === 'brass' ? '#A07A35' : '#7B5C32';

  const elements: React.ReactNode[] = [];
  for (let i = 0; i < burst.rays; i += 1) {
    const baseAngle = (Math.PI * 2 * i) / burst.rays;
    const angle = baseAngle + (seededUnit(burst.seed + i * 3.1) - 0.5) * 0.08;
    const isLong = i % 2 === 0;
    const innerR = burst.radius * (isLong ? 0.14 : 0.24) + seededUnit(burst.seed + i * 5.3) * burst.radius * 0.06;
    const outerR = burst.radius * (isLong ? 0.88 : 0.58) + seededUnit(burst.seed + i * 7.7) * burst.radius * 0.18;

    const x1 = burst.cx + Math.cos(angle) * innerR;
    const y1 = burst.cy + Math.sin(angle) * innerR;
    const x2 = burst.cx + Math.cos(angle) * outerR;
    const y2 = burst.cy + Math.sin(angle) * outerR;

    const bend = (seededUnit(burst.seed + i * 2.9) - 0.5) * burst.radius * 0.09;
    const midR = (innerR + outerR) * 0.52;
    const qx = burst.cx + Math.cos(angle + bend * 0.015) * midR;
    const qy = burst.cy + Math.sin(angle + bend * 0.015) * midR + Math.pow(Math.abs(Math.cos(angle)), 2) * burst.radius * 0.05;

    elements.push(
      <path
        key={`r-${i}`}
        d={`M${fmt(x1)} ${fmt(y1)} Q${fmt(qx)} ${fmt(qy)} ${fmt(x2)} ${fmt(y2)}`}
        stroke={i % 5 === 0 ? accentColor : strokeColor}
        strokeWidth={isLong ? 1.12 : 0.8}
        strokeLinecap="round"
        opacity={isLong ? 0.9 : 0.68}
      />
    );

    if (isLong && i % 4 === 0) {
      const tipR = outerR + 4.5 + seededUnit(burst.seed + i * 11.3) * 3;
      const sx = burst.cx + Math.cos(angle) * tipR;
      const sy = burst.cy + Math.sin(angle) * tipR;
      elements.push(
        <polygon
          key={`st-${i}`}
          points={starPoints(sx, sy, 3.6, 1.5)}
          fill={i % 8 === 0 ? accentColor : 'none'}
          fillOpacity={0.28}
          stroke={strokeColor}
          strokeWidth="0.65"
          opacity="0.82"
        />
      );
    } else if (isLong && i % 4 === 2) {
      const tipR = outerR + 3.2;
      const dx = burst.cx + Math.cos(angle) * tipR;
      const dy = burst.cy + Math.sin(angle) * tipR;
      elements.push(
        <circle
          key={`d-${i}`}
          cx={fmt(dx)}
          cy={fmt(dy)}
          r={seededUnit(burst.seed + i * 13.1) > 0.5 ? 1.55 : 1.1}
          fill={i % 6 === 2 ? accentColor : strokeColor}
          opacity="0.72"
        />
      );
    }

    if (!isLong && i % 3 === 1) {
      const midDotR = outerR + 2.8;
      const dx = burst.cx + Math.cos(angle) * midDotR;
      const dy = burst.cy + Math.sin(angle) * midDotR;
      elements.push(
        <ellipse
          key={`o-${i}`}
          cx={fmt(dx)}
          cy={fmt(dy)}
          rx="1.15"
          ry="1.8"
          transform={`rotate(${fmt((angle * 180) / Math.PI + 90)} ${fmt(dx)} ${fmt(dy)})`}
          stroke={strokeColor}
          strokeWidth="0.58"
          opacity="0.56"
        />
      );
    }
  }

  return (
    <g>
      {burst.trail ? (
        <path
          d={burst.trail}
          stroke={strokeColor}
          strokeWidth="0.85"
          strokeLinecap="round"
          strokeDasharray="1 0"
          opacity="0.52"
        />
      ) : null}
      <circle
        cx={fmt(burst.cx)}
        cy={fmt(burst.cy)}
        r={fmt(burst.radius * 0.08)}
        fill={accentColor}
        opacity="0.45"
      />
      <circle
        cx={fmt(burst.cx)}
        cy={fmt(burst.cy)}
        r="1.9"
        fill={strokeColor}
        opacity="0.75"
      />
      {elements}
    </g>
  );
}

function ScatteredStar({ star }: { star: StarSpec }) {
  const color = star.tone === 'brass' ? '#9B7531' : '#5E4528';
  if (star.kind === 'dot') {
    return <circle cx={star.x} cy={star.y} r={star.size} fill={color} opacity="0.58" />;
  }
  if (star.kind === 'diamond') {
    const s = star.size;
    return (
      <path
        d={`M${star.x} ${star.y - s} L${star.x + s * 0.72} ${star.y} L${star.x} ${star.y + s} L${star.x - s * 0.72} ${star.y} Z`}
        fill={star.tone === 'brass' ? color : 'none'}
        fillOpacity={0.38}
        stroke={color}
        strokeWidth="0.7"
        opacity="0.72"
      />
    );
  }
  const s = star.size;
  const inner = s * 0.28;
  return (
    <path
      d={`M${star.x} ${star.y - s} L${star.x + inner} ${star.y - inner} L${star.x + s} ${star.y} L${star.x + inner} ${star.y + inner} L${star.x} ${star.y + s} L${star.x - inner} ${star.y + inner} L${star.x - s} ${star.y} L${star.x - inner} ${star.y - inner} Z`}
      fill={color}
      opacity="0.62"
    />
  );
}

const LEFT_UPPER_BURSTS: readonly BurstSpec[] = [
  {
    cx: 132,
    cy: 158,
    radius: 82,
    rays: 30,
    seed: 11,
    tone: 'sepia',
    trail: 'M140 166 Q162 246 184 366 M126 168 Q144 252 150 326',
  },
  {
    cx: 224,
    cy: 86,
    radius: 42,
    rays: 20,
    seed: 29,
    tone: 'brass',
    trail: 'M216 96 Q198 128 188 164',
  },
  {
    cx: 64,
    cy: 288,
    radius: 38,
    rays: 18,
    seed: 47,
    tone: 'brass',
    trail: 'M72 296 Q98 326 112 372',
  },
];

const LEFT_LOWER_BURSTS: readonly BurstSpec[] = [
  {
    cx: 112,
    cy: 150,
    radius: 66,
    rays: 26,
    seed: 73,
    tone: 'sepia',
    trail: 'M104 162 Q86 210 66 254',
  },
  {
    cx: 48,
    cy: 64,
    radius: 32,
    rays: 16,
    seed: 91,
    tone: 'brass',
  },
];

const RIGHT_UPPER_BURSTS: readonly BurstSpec[] = [
  {
    cx: 176,
    cy: 172,
    radius: 80,
    rays: 30,
    seed: 109,
    tone: 'sepia',
    trail: 'M166 182 Q138 258 118 370 M184 182 Q168 256 162 328',
  },
  {
    cx: 74,
    cy: 98,
    radius: 46,
    rays: 22,
    seed: 131,
    tone: 'brass',
    trail: 'M84 108 Q106 142 118 176',
  },
  {
    cx: 120,
    cy: 256,
    radius: 32,
    rays: 16,
    seed: 157,
    tone: 'brass',
    trail: 'M126 266 Q134 294 132 326',
  },
];

const RIGHT_LOWER_BURSTS: readonly BurstSpec[] = [
  {
    cx: 156,
    cy: 138,
    radius: 74,
    rays: 28,
    seed: 181,
    tone: 'sepia',
    trail: 'M144 150 Q120 206 100 256 M164 152 Q168 202 184 248',
  },
  {
    cx: 56,
    cy: 174,
    radius: 40,
    rays: 18,
    seed: 211,
    tone: 'brass',
    trail: 'M62 186 Q76 218 82 248',
  },
];

const LEFT_UPPER_STARS: readonly StarSpec[] = [
  { x: 54, y: 74, size: 5.2, kind: 'four', tone: 'brass' },
  { x: 258, y: 174, size: 3.4, kind: 'diamond', tone: 'brass' },
  { x: 212, y: 204, size: 1.8, kind: 'dot', tone: 'sepia' },
  { x: 96, y: 66, size: 2.1, kind: 'dot', tone: 'sepia' },
  { x: 166, y: 266, size: 4.2, kind: 'four', tone: 'brass' },
  { x: 34, y: 188, size: 2.2, kind: 'dot', tone: 'brass' },
];

const LEFT_LOWER_STARS: readonly StarSpec[] = [
  { x: 164, y: 72, size: 4.6, kind: 'four', tone: 'brass' },
  { x: 224, y: 120, size: 2.2, kind: 'dot', tone: 'sepia' },
  { x: 42, y: 196, size: 3.6, kind: 'diamond', tone: 'brass' },
  { x: 192, y: 202, size: 1.9, kind: 'dot', tone: 'brass' },
];

const RIGHT_UPPER_STARS: readonly StarSpec[] = [
  { x: 258, y: 72, size: 5.4, kind: 'four', tone: 'brass' },
  { x: 36, y: 168, size: 3.5, kind: 'diamond', tone: 'brass' },
  { x: 64, y: 222, size: 2.0, kind: 'dot', tone: 'sepia' },
  { x: 228, y: 264, size: 4.0, kind: 'four', tone: 'brass' },
  { x: 138, y: 68, size: 2.0, kind: 'dot', tone: 'brass' },
  { x: 268, y: 218, size: 1.9, kind: 'dot', tone: 'sepia' },
];

const RIGHT_LOWER_STARS: readonly StarSpec[] = [
  { x: 84, y: 58, size: 4.8, kind: 'four', tone: 'brass' },
  { x: 218, y: 56, size: 2.4, kind: 'dot', tone: 'brass' },
  { x: 242, y: 186, size: 3.8, kind: 'diamond', tone: 'brass' },
  { x: 38, y: 112, size: 2.0, kind: 'dot', tone: 'sepia' },
];

function NewYearRibbonBanner({ edition }: { edition: number }) {
  return (
    <div className="sealed-ny-ribbon">
      <svg
        className="sealed-ny-ribbon-svg"
        viewBox="0 0 380 56"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="nyRibbonFace" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F2E7CE" />
            <stop offset="55%" stopColor="#E6D4B0" />
            <stop offset="100%" stopColor="#D6BE91" />
          </linearGradient>
          <linearGradient id="nyRibbonTail" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#CCB387" />
            <stop offset="100%" stopColor="#DFCAA2" />
          </linearGradient>
        </defs>

        <path
          d="M28 19 L74 15 L64 46 L14 48 L28 34 Z"
          fill="url(#nyRibbonTail)"
          stroke="#4A3520"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        <path
          d="M24 23 L68 20"
          stroke="#4A3520"
          strokeWidth="0.65"
          opacity="0.45"
        />
        <path
          d="M64 46 L74 36 L52 38 Z"
          fill="#8E724C"
          stroke="#4A3520"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        <path
          d="M352 19 L306 15 L316 46 L366 48 L352 34 Z"
          fill="url(#nyRibbonTail)"
          stroke="#4A3520"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        <path
          d="M356 23 L312 20"
          stroke="#4A3520"
          strokeWidth="0.65"
          opacity="0.45"
        />
        <path
          d="M316 46 L306 36 L328 38 Z"
          fill="#8E724C"
          stroke="#4A3520"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        <path
          d="M52 12 Q190 6 328 12 L328 38 Q190 44 52 38 Z"
          fill="url(#nyRibbonFace)"
          stroke="#46321E"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <path
          d="M57 16 Q190 10.6 323 16 L323 34 Q190 39.4 57 34 Z"
          stroke="#46321E"
          strokeWidth="0.65"
          opacity="0.48"
        />
      </svg>
      <span className="sealed-ny-ribbon-text">
        <span className="sealed-ny-ribbon-star">✦</span>
        <span>Happy New Year &middot; {edition}</span>
        <span className="sealed-ny-ribbon-star">✦</span>
      </span>
    </div>
  );
}

export const SealedLedgerBackdrop = React.memo(function SealedLedgerBackdrop({
  newYearEdition = null,
  calm = false,
}: SealedLedgerBackdropProps) {
  return (
    <div
      className={`sealed-ledger-backdrop${newYearEdition ? ' is-new-year' : ''}${calm ? ' is-calm' : ''}`}
      aria-hidden="true"
    >
      <div className="sealed-parchment-vignette" />
      <div className="sealed-ledger-frame">
        <CornerFlourish className="is-tl" />
        <CornerFlourish className="is-tr" />
        <CornerFlourish className="is-bl" />
        <CornerFlourish className="is-br" />
        <SideMidOrnament className="is-left" />
        <SideMidOrnament className="is-right" />
        <BottomCenterCrest />
      </div>

      {newYearEdition ? (
        <>
          <NewYearRibbonBanner edition={newYearEdition} />

          <svg
            className="sealed-ny-cluster is-left-upper"
            viewBox="0 0 280 390"
            fill="none"
          >
            {LEFT_UPPER_BURSTS.map((b, i) => (
              <EngravedBurst key={`lu-${i}`} burst={b} />
            ))}
            {LEFT_UPPER_STARS.map((s, i) => (
              <ScatteredStar key={`lus-${i}`} star={s} />
            ))}
          </svg>

          <svg
            className="sealed-ny-cluster is-left-lower"
            viewBox="0 0 240 270"
            fill="none"
          >
            {LEFT_LOWER_BURSTS.map((b, i) => (
              <EngravedBurst key={`ll-${i}`} burst={b} />
            ))}
            {LEFT_LOWER_STARS.map((s, i) => (
              <ScatteredStar key={`lls-${i}`} star={s} />
            ))}
          </svg>

          <svg
            className="sealed-ny-cluster is-right-upper"
            viewBox="0 0 280 390"
            fill="none"
          >
            {RIGHT_UPPER_BURSTS.map((b, i) => (
              <EngravedBurst key={`ru-${i}`} burst={b} />
            ))}
            {RIGHT_UPPER_STARS.map((s, i) => (
              <ScatteredStar key={`rus-${i}`} star={s} />
            ))}
          </svg>

          <svg
            className="sealed-ny-cluster is-right-lower"
            viewBox="0 0 260 270"
            fill="none"
          >
            {RIGHT_LOWER_BURSTS.map((b, i) => (
              <EngravedBurst key={`rl-${i}`} burst={b} />
            ))}
            {RIGHT_LOWER_STARS.map((s, i) => (
              <ScatteredStar key={`rls-${i}`} star={s} />
            ))}
          </svg>

          <span className="sealed-ny-glint is-g1" />
          <span className="sealed-ny-glint is-g2" />
          <span className="sealed-ny-glint is-g3" />
          <span className="sealed-ny-glint is-g4" />
        </>
      ) : null}
    </div>
  );
});
