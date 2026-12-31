'use client';

import React from 'react';
import { formatCountdownParts } from '@/lib/postal/shared-link-utils';

interface SealedCountdownProps {
  unlockAtMs: number;
  remainingMs: number;
}

export function SealedCountdown({ remainingMs }: SealedCountdownProps) {
  const countdown = formatCountdownParts(remainingMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  const accessibleText = `${countdown.days} days, ${countdown.hours} hours, ${countdown.minutes} minutes, ${countdown.seconds} seconds remaining`;

  return (
    <div className="sealed-countdown-box" role="timer" aria-live="off" aria-label={accessibleText}>
      <div className="sealed-countdown-grid" aria-hidden="true">
        <div className="sealed-countdown-cell">
          <span className="sealed-countdown-num">{pad(countdown.days)}d</span>
          <span className="sealed-countdown-unit">Days</span>
        </div>
        <div className="sealed-countdown-cell">
          <span className="sealed-countdown-num">{pad(countdown.hours)}h</span>
          <span className="sealed-countdown-unit">Hours</span>
        </div>
        <div className="sealed-countdown-cell">
          <span className="sealed-countdown-num">{pad(countdown.minutes)}m</span>
          <span className="sealed-countdown-unit">Mins</span>
        </div>
        <div className="sealed-countdown-cell">
          <span className="sealed-countdown-num">{pad(countdown.seconds)}s</span>
          <span className="sealed-countdown-unit">Secs</span>
        </div>
      </div>
    </div>
  );
}
