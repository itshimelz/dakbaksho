'use client';

import React from 'react';
import { STAMP_MAP, STAMPS } from '@/lib/constants/stationery';
import type { StampId } from '@/types/postal';

export const StampSvg = React.memo(function StampSvg({ stampId, size = 40 }: { stampId: StampId; size?: number }) {
  const s = STAMP_MAP[stampId] ?? STAMPS[0];
  const h = Math.round(size * 1.22);
  return (
    <svg width={size} height={h} viewBox="0 0 44 54" fill="none" aria-label={`${s.label} ${s.sub} stamp`}>
      <rect x="2" y="2" width="40" height="50" fill="#F5EFE0" stroke={s.color} strokeWidth="1.6" strokeDasharray="2.5 2" />
      <rect x="6" y="6" width="32" height="42" stroke={s.color} strokeWidth="1.2" />
      {s.glyph === 'arch' && <path d="M14 34V22C14 17.6 17.6 14 22 14C26.4 14 30 17.6 30 22V34" stroke={s.color} strokeWidth="1.5" />}
      {s.glyph === 'ship' && <path d="M11 28H33L30 34H14L11 28ZM22 15V28M22 17L30 24H22" stroke={s.color} strokeWidth="1.4" />}
      {s.glyph === 'wheel' && <><circle cx="22" cy="24" r="8" stroke={s.color} strokeWidth="1.5" /><path d="M22 16V32M14 24H30" stroke={s.color} strokeWidth="1.2" /></>}
      {s.glyph === 'crown' && <path d="M12 31L14 18L22 23L30 18L32 31H12Z" stroke={s.color} strokeWidth="1.5" strokeLinejoin="round" />}
      <text x="22" y="44" textAnchor="middle" fontFamily="monospace" fontSize="6" fill={s.color}>
        {s.sub}
      </text>
    </svg>
  );
});
