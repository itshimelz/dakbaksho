'use client';

import React, { useId } from 'react';
import { STAMP_MAP, STAMPS } from '@/lib/constants/stationery';
import type { StampId } from '@/types/postal';

interface StampGraphicConfig {
  bg: string;
  denom: string;
  leftSub: string;
  leftBn: string;
  bottomWord: string;
  rightWord: string;
}

const PAPER_TINT = '#EFE3C8';

const STAMP_CONFIG: Record<StampId, StampGraphicConfig> = {
  bengal: {
    bg: '#8B3A2B',
    denom: '1A',
    leftSub: 'BENGAL POST',
    leftBn: 'ডাকবাক্স',
    bottomWord: 'BENGAL',
    rightWord: '1886',
  },
  packet: {
    bg: '#24415A',
    denom: '1P',
    leftSub: 'STEAMER',
    leftBn: 'ডাকবাক্স',
    bottomWord: 'PACKET',
    rightWord: 'MAIL',
  },
  rail: {
    bg: '#35513E',
    denom: '25C',
    leftSub: 'OVERLAND',
    leftBn: 'ডাকবাক্স',
    bottomWord: 'RAIL',
    rightWord: 'WAY',
  },
  imperial: {
    bg: '#5A2B43',
    denom: '2C',
    leftSub: 'IMPERIAL',
    leftBn: 'ডাকবাক্স',
    bottomWord: 'POST',
    rightWord: '1886',
  },
};

const BANGLADESH_MAP_PATH =
  'M36 17 L39 18 L41 21 L44 21 L46 25 L49 26 L53 26 L58 27 L63 26 L65 29 L62 32 L59 35 L58 38 L56 40 L57 44 L59 49 L62 54 L60 56 L58 53 L56 48 L53 46 L50 48 L48 51 L45 50 L43 52 L39 51 L37 52 L34 49 L35 45 L33 43 L34 39 L32 37 L34 33 L32 30 L34 26 L33 22 Z';

export const StampSvg = React.memo(function StampSvg({
  stampId,
  size = 44,
}: {
  stampId: StampId;
  size?: number;
}) {
  const s = STAMP_MAP[stampId] ?? STAMPS[0];
  const cfg = STAMP_CONFIG[stampId] ?? STAMP_CONFIG.bengal;
  const h = Math.round(size * 1.2);
  const uid = useId().replace(/:/g, '');
  const maskId = `perf-${uid}`;

  return (
    <svg
      width={size}
      height={h}
      viewBox="0 0 88 106"
      fill="none"
      aria-label={`${s.label} ${s.sub} stamp`}
    >
      <defs>
        <mask id={maskId}>
          <rect x="4" y="4" width="80" height="98" fill="white" />
          {[10, 18, 26, 34, 42, 50, 58, 66, 74, 80].map((x) => (
            <React.Fragment key={`hx-${x}`}>
              <circle cx={x} cy="4" r="2.7" fill="black" />
              <circle cx={x} cy="102" r="2.7" fill="black" />
            </React.Fragment>
          ))}
          {[10, 18, 26, 34, 42, 50, 58, 66, 74, 82, 90, 96].map((y) => (
            <React.Fragment key={`hy-${y}`}>
              <circle cx="4" cy={y} r="2.7" fill="black" />
              <circle cx="84" cy={y} r="2.7" fill="black" />
            </React.Fragment>
          ))}
        </mask>
      </defs>

      <g mask={`url(#${maskId})`}>
        <rect x="4" y="4" width="80" height="98" fill={cfg.bg} />
        <rect
          x="7.5"
          y="7.5"
          width="73"
          height="91"
          stroke={PAPER_TINT}
          strokeWidth="0.75"
          strokeOpacity="0.45"
          fill="none"
        />

        <rect x="27" y="13" width="41" height="51" fill={PAPER_TINT} />
        <rect
          x="25.2"
          y="11.2"
          width="44.6"
          height="54.6"
          stroke={PAPER_TINT}
          strokeWidth="0.7"
          strokeOpacity="0.55"
          fill="none"
        />

        {s.glyph === 'arch' && (
          <path d={BANGLADESH_MAP_PATH} fill={cfg.bg} />
        )}

        {s.glyph === 'ship' && (
          <g fill={cfg.bg}>
            <path d="M31 44 H64 L59 51 H36 Z" />
            <rect x="38" y="34" width="18" height="8" />
            <rect x="42" y="26" width="4" height="8" />
            <rect x="49" y="28" width="4" height="6" />
            <circle cx="47.5" cy="45" r="4.2" fill={PAPER_TINT} />
            <circle cx="47.5" cy="45" r="2.2" fill={cfg.bg} />
            <path d="M31 55 Q36 52 41 55 T51 55 T64 55" stroke={cfg.bg} strokeWidth="2.2" fill="none" />
          </g>
        )}

        {s.glyph === 'wheel' && (
          <g stroke={cfg.bg} strokeLinecap="round">
            <circle cx="47.5" cy="36" r="12.5" strokeWidth="3.2" fill="none" />
            <circle cx="47.5" cy="36" r="3.4" fill={cfg.bg} stroke="none" />
            <path d="M47.5 23.5 V48.5 M35 36 H60 M38.7 27.2 L56.3 44.8 M56.3 27.2 L38.7 44.8" strokeWidth="2" />
            <line x1="31" y1="53" x2="64" y2="53" strokeWidth="2.8" />
          </g>
        )}

        {s.glyph === 'crown' && (
          <g fill={cfg.bg}>
            <path d="M33 49 L35 31 L42 38 L47.5 26 L53 38 L60 31 L62 49 Z" />
            <rect x="33" y="51.5" width="29" height="3.2" />
            <circle cx="47.5" cy="22.5" r="2.3" />
            <circle cx="34.5" cy="28" r="1.8" />
            <circle cx="60.5" cy="28" r="1.8" />
          </g>
        )}

        <g transform="translate(15.5, 25) rotate(-90)">
          <text
            x="0"
            y="0"
            textAnchor="middle"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight="700"
            fontSize="12.5"
            fill={PAPER_TINT}
            letterSpacing="0.5"
          >
            {cfg.denom}
          </text>
        </g>

        <g transform="translate(22.5, 59) rotate(-90)">
          <text
            x="0"
            y="0"
            textAnchor="middle"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight="700"
            fontSize="5.2"
            fill={PAPER_TINT}
            letterSpacing="0.5"
          >
            {cfg.leftSub}
          </text>
        </g>

        <g transform="translate(14.5, 65) rotate(-90)">
          <text
            x="0"
            y="0"
            textAnchor="middle"
            fontFamily="serif"
            fontWeight="700"
            fontSize="6.4"
            fill={PAPER_TINT}
          >
            {cfg.leftBn}
          </text>
        </g>

        <g transform="translate(78.5, 41) rotate(-90)">
          <text
            x="0"
            y="0"
            textAnchor="middle"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight="700"
            fontSize="13.5"
            fill={PAPER_TINT}
            letterSpacing="0.8"
          >
            {cfg.rightWord}
          </text>
        </g>

        <text
          x="52"
          y="91"
          textAnchor="middle"
          fontFamily="Georgia, 'Times New Roman', serif"
          fontWeight="700"
          fontSize="15"
          fill={PAPER_TINT}
          letterSpacing="0.8"
        >
          {cfg.bottomWord}
        </text>
      </g>
    </svg>
  );
});
