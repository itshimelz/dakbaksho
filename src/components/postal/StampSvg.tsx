'use client';

import React, { useId } from 'react';
import { STAMP_MAP, STAMPS } from '@/lib/constants/stationery';
import type { StampId } from '@/types/postal';

export const StampSvg = React.memo(function StampSvg({ stampId, size = 40 }: { stampId: StampId; size?: number }) {
  const s = STAMP_MAP[stampId] ?? STAMPS[0];
  const h = Math.round(size * 1.22);
  const uid = useId().replace(/:/g, '');
  const maskId = `perf-${uid}`;

  return (
    <svg width={size} height={h} viewBox="0 0 44 54" fill="none" aria-label={`${s.label} ${s.sub} stamp`}>
      <defs>
        <mask id={maskId}>
          <rect x="2" y="2" width="40" height="50" fill="white" />
          {[6, 11, 16, 22, 28, 33, 38].map((x) => (
            <React.Fragment key={`hx-${x}`}>
              <circle cx={x} cy="2" r="1.45" fill="black" />
              <circle cx={x} cy="52" r="1.45" fill="black" />
            </React.Fragment>
          ))}
          {[6, 11, 16, 21, 27, 33, 38, 43, 48].map((y) => (
            <React.Fragment key={`hy-${y}`}>
              <circle cx="2" cy={y} r="1.45" fill="black" />
              <circle cx="42" cy={y} r="1.45" fill="black" />
            </React.Fragment>
          ))}
        </mask>
      </defs>

      {/* Perforated cotton stamp body */}
      <rect x="2" y="2" width="40" height="50" fill="#F5EFE0" mask={`url(#${maskId})`} />
      <rect x="4.5" y="4.5" width="35" height="45" stroke={s.color} strokeWidth="1.25" />
      <rect x="6.5" y="6.5" width="31" height="41" stroke={s.color} strokeWidth="0.65" strokeDasharray="1.5 1.2" opacity="0.72" />

      {/* Corner rosettes */}
      <circle cx="8" cy="8" r="1.1" fill={s.color} />
      <circle cx="36" cy="8" r="1.1" fill={s.color} />
      <circle cx="8" cy="46" r="1.1" fill={s.color} />
      <circle cx="36" cy="46" r="1.1" fill={s.color} />

      {/* Top denomination banner */}
      <text x="22" y="12.2" textAnchor="middle" fontFamily="serif" fontWeight="700" fontSize="4.6" letterSpacing="0.5" fill={s.color}>
        {s.label.toUpperCase()}
      </text>
      <line x1="9" y1="14" x2="35" y2="14" stroke={s.color} strokeWidth="0.6" opacity="0.6" />

      {/* Engraved central motif */}
      {s.glyph === 'arch' && (
        <g stroke={s.color} strokeLinecap="round" strokeLinejoin="round">
          <path d="M13 35V24C13 18.5 17 15.5 22 15.5C27 15.5 31 18.5 31 24V35" strokeWidth="1.35" />
          <path d="M16 35V24.5C16 20.6 18.7 18.2 22 18.2C25.3 18.2 28 20.6 28 24.5V35" strokeWidth="0.95" />
          <path d="M19.5 35V26.5C19.5 24.4 20.6 23 22 23C23.4 23 24.5 24.4 24.5 26.5V35" strokeWidth="0.95" />
          <line x1="11" y1="35" x2="33" y2="35" strokeWidth="1.2" />
          <circle cx="22" cy="20.6" r="0.9" fill={s.color} stroke="none" />
        </g>
      )}
      {s.glyph === 'ship' && (
        <g stroke={s.color} strokeLinecap="round" strokeLinejoin="round">
          <path d="M10.5 29.5H33.5L30.5 34H13.5L10.5 29.5Z" strokeWidth="1.25" />
          <path d="M17.5 29.5V22.5H20V29.5M23 29.5V22.5H25.5V29.5" strokeWidth="1.05" />
          <path d="M18.8 22.5C20 20.2 22.5 20.2 24.5 18.8M24.2 22.5C25.5 20.5 28 20.6 29.8 19.5" strokeWidth="0.8" opacity="0.8" />
          <path d="M14 29.5V20M14 20L18.5 21.5L14 23" strokeWidth="0.95" />
          <path d="M11 36.2C13 35.4 15 37 17 36.2C19 35.4 21 37 23 36.2C25 35.4 27 37 29 36.2C31 35.4 33 36.6 34 36.2" strokeWidth="0.85" />
        </g>
      )}
      {s.glyph === 'wheel' && (
        <g stroke={s.color} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22" cy="25" r="8.2" strokeWidth="1.35" />
          <circle cx="22" cy="25" r="2.2" fill={s.color} stroke="none" />
          <path d="M22 17V33M14 25H30M16.3 19.3L27.7 30.7M27.7 19.3L16.3 30.7" strokeWidth="0.95" />
          <line x1="10.5" y1="34.8" x2="33.5" y2="34.8" strokeWidth="1.3" />
          <line x1="12" y1="36.5" x2="32" y2="36.5" strokeWidth="0.7" opacity="0.75" />
        </g>
      )}
      {s.glyph === 'crown' && (
        <g stroke={s.color} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12.5 32.5L13.5 21.5L18.2 25.8L22 19L25.8 25.8L30.5 21.5L31.5 32.5H12.5Z" strokeWidth="1.3" />
          <line x1="12.5" y1="34.8" x2="31.5" y2="34.8" strokeWidth="1.25" />
          <path d="M22 15.5V19M20.5 17H23.5" strokeWidth="1.05" />
          <circle cx="13.5" cy="20.2" r="1" fill={s.color} stroke="none" />
          <circle cx="30.5" cy="20.2" r="1" fill={s.color} stroke="none" />
          <circle cx="22" cy="28.8" r="1.2" fill={s.color} stroke="none" />
        </g>
      )}

      {/* Bottom post script */}
      <line x1="9" y1="38.5" x2="35" y2="38.5" stroke={s.color} strokeWidth="0.6" opacity="0.6" />
      <text x="22" y="45" textAnchor="middle" fontFamily="monospace" fontWeight="700" fontSize="5.4" letterSpacing="0.4" fill={s.color}>
        {s.sub}
      </text>
    </svg>
  );
});
