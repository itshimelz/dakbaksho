'use client';

import React, { useEffect, useState } from 'react';
import { format1886Date } from '@/lib/postal/transit';
import { formatEraClockLabel } from '@/lib/postal/desk-state';

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

const DIAL_TICKS = Array.from({ length: 12 }, (_, idx) => {
  const angleRad = ((idx * 30 - 90) * Math.PI) / 180;
  const isCardinal = idx % 3 === 0;
  const outerR = 42;
  const innerR = isCardinal ? 33 : 36.5;
  return {
    idx,
    isCardinal,
    x1: 50 + Math.cos(angleRad) * innerR,
    y1: 50 + Math.sin(angleRad) * innerR,
    x2: 50 + Math.cos(angleRad) * outerR,
    y2: 50 + Math.sin(angleRad) * outerR,
  };
});

export const PostalHeaderClock = React.memo(function PostalHeaderClock({
  almanacOffsetMs,
}: {
  almanacOffsetMs: number;
}) {
  const [mounted, setMounted] = useState(false);
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    setMounted(true);
    setNowMs(Date.now());
    const tick = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    };
    const id = window.setInterval(tick, 1_000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const eraMs = nowMs + almanacOffsetMs;
  const d = mounted ? new Date(eraMs) : null;
  const dayLabel = d ? WEEKDAYS[d.getDay()] : '---';
  const dateLabel = d ? String(d.getDate()).padStart(2, '0') : '--';
  const monthLabel = d ? MONTHS[d.getMonth()] : '---';
  const seconds = d ? d.getSeconds() : 0;
  const minutes = d ? d.getMinutes() : 0;
  const hours = d ? d.getHours() % 12 : 0;

  const secDeg = seconds * 6;
  const minDeg = minutes * 6 + seconds * 0.1;
  const hourDeg = hours * 30 + minutes * 0.5;
  const fullLabel = d ? `${format1886Date(eraMs)} · ${formatEraClockLabel(eraMs)}` : 'Postal clock';

  return (
    <div
      className="era-clock era-ledger-clock"
      role="group"
      aria-label={fullLabel}
      title={fullLabel}
      aria-live="off"
    >
      <div className="era-clock-cell era-clock-day" id="eraDayDisplay">
        <span className="era-clock-day-text">{dayLabel}</span>
      </div>

      <div className="era-clock-cell era-clock-date" id="eraDateDisplay">
        <span className="era-clock-date-num">{dateLabel}</span>
        <span className="era-clock-date-mon">{monthLabel}</span>
      </div>

      <div className="era-clock-cell era-clock-dial-cell" id="eraTimeDisplay" aria-hidden="true">
        <svg className="analog-dial" viewBox="0 0 100 100" fill="none">
          <circle
            cx="50"
            cy="50"
            r="45"
            stroke="currentColor"
            strokeWidth="2.4"
            opacity="0.72"
          />
          {DIAL_TICKS.map(({ idx, isCardinal, x1, y1, x2, y2 }) => (
            <line
              key={idx}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="currentColor"
              strokeWidth={isCardinal ? 3.2 : 1.8}
              strokeLinecap="butt"
              opacity={isCardinal ? 0.92 : 0.55}
            />
          ))}
          <line
            x1="50"
            y1="50"
            x2="50"
            y2="29"
            stroke="currentColor"
            strokeWidth="4.4"
            strokeLinecap="round"
            transform={`rotate(${hourDeg} 50 50)`}
          />
          <line
            x1="50"
            y1="50"
            x2="50"
            y2="18"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            transform={`rotate(${minDeg} 50 50)`}
          />
          <line
            x1="50"
            y1="58"
            x2="50"
            y2="15"
            className="analog-second-hand"
            strokeWidth="1.8"
            strokeLinecap="round"
            transform={`rotate(${secDeg} 50 50)`}
          />
          <circle cx="50" cy="50" r="4.2" fill="currentColor" />
          <circle cx="50" cy="50" r="1.7" className="analog-pivot-dot" />
        </svg>
      </div>
    </div>
  );
});
