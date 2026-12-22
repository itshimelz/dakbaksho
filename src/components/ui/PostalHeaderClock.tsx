'use client';

import React, { useEffect, useState } from 'react';
import { format1886Date } from '@/lib/postal/transit';
import { formatEraClockLabel } from '@/lib/postal/desk-state';

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;

const DIAL_NUMERALS = Array.from({ length: 12 }, (_, idx) => {
  const num = idx === 0 ? 12 : idx;
  const angleRad = ((idx * 30 - 90) * Math.PI) / 180;
  const r = 39;
  return {
    num,
    x: 50 + Math.cos(angleRad) * r,
    y: 50 + Math.sin(angleRad) * r,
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
  const seconds = d ? d.getSeconds() : 0;
  const minutes = d ? d.getMinutes() : 0;
  const hours = d ? d.getHours() % 12 : 0;

  const secDeg = seconds * 6;
  const minDeg = minutes * 6 + seconds * 0.1;
  const hourDeg = hours * 30 + minutes * 0.5;
  const fullLabel = d ? `${format1886Date(eraMs)} · ${formatEraClockLabel(eraMs)}` : 'Postal clock';

  return (
    <div
      className="era-clock era-flip-clock"
      role="group"
      aria-label={fullLabel}
      title={fullLabel}
      aria-live="off"
    >
      <div className="flip-slot">
        <span className="flip-slot-label">DAY</span>
        <div className="flip-window">
          <div className="flip-card" id="eraDayDisplay">
            <span className="flip-value">{dayLabel}</span>
          </div>
        </div>
      </div>

      <div className="flip-slot">
        <span className="flip-slot-label">DATE</span>
        <div className="flip-window">
          <div className="flip-card" id="eraDateDisplay">
            <span className="flip-value">{dateLabel}</span>
          </div>
        </div>
      </div>

      <div className="analog-dial-wrap" id="eraTimeDisplay" aria-hidden="true">
        <svg className="analog-dial" viewBox="0 0 100 100" fill="none">
          <circle
            cx="50"
            cy="50"
            r="29"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeDasharray="0.9 5.17"
            strokeLinecap="round"
            opacity="0.72"
          />
          {DIAL_NUMERALS.map(({ num, x, y }) => (
            <text
              key={num}
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="central"
              className="analog-numeral"
            >
              {num}
            </text>
          ))}
          <line
            x1="50"
            y1="50"
            x2="50"
            y2="31"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            transform={`rotate(${hourDeg} 50 50)`}
          />
          <line
            x1="50"
            y1="50"
            x2="50"
            y2="21"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            transform={`rotate(${minDeg} 50 50)`}
          />
          <line
            x1="50"
            y1="57"
            x2="50"
            y2="18"
            className="analog-second-hand"
            strokeWidth="1.4"
            strokeLinecap="round"
            transform={`rotate(${secDeg} 50 50)`}
          />
          <circle cx="50" cy="50" r="3.4" fill="currentColor" />
          <circle cx="50" cy="50" r="1.4" className="analog-pivot-dot" />
        </svg>
      </div>
    </div>
  );
});
