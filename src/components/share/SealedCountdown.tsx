'use client';

import React from 'react';
import { formatCountdownParts } from '@/lib/postal/shared-link-utils';

interface SealedCountdownProps {
  unlockAtMs: number;
  remainingMs: number;
}

function pluralizeUnit(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

export function SealedCountdown({ remainingMs }: SealedCountdownProps) {
  const countdown = formatCountdownParts(remainingMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  const accessibleText = `${countdown.days} ${pluralizeUnit(countdown.days, 'day', 'days')}, ${countdown.hours} ${pluralizeUnit(countdown.hours, 'hour', 'hours')}, ${countdown.minutes} ${pluralizeUnit(countdown.minutes, 'minute', 'minutes')}, ${countdown.seconds} ${pluralizeUnit(countdown.seconds, 'second', 'seconds')} remaining`;

  return (
    <div className="sealed-countdown-box" role="timer" aria-live="off" aria-label={accessibleText}>
      <div className="sealed-countdown-grid" aria-hidden="true">
        <div className="sealed-countdown-cell">
          <span className="sealed-countdown-num">{pad(countdown.days)}</span>
          <span className="sealed-countdown-unit">
            {pluralizeUnit(countdown.days, 'Day', 'Days')}
          </span>
        </div>
        <div className="sealed-countdown-cell">
          <span className="sealed-countdown-num">{pad(countdown.hours)}</span>
          <span className="sealed-countdown-unit">
            {pluralizeUnit(countdown.hours, 'Hour', 'Hours')}
          </span>
        </div>
        <div className="sealed-countdown-cell">
          <span className="sealed-countdown-num">{pad(countdown.minutes)}</span>
          <span className="sealed-countdown-unit">
            {pluralizeUnit(countdown.minutes, 'Min', 'Mins')}
          </span>
        </div>
        <div className="sealed-countdown-cell">
          <span className="sealed-countdown-num">{pad(countdown.seconds)}</span>
          <span className="sealed-countdown-unit">
            {pluralizeUnit(countdown.seconds, 'Sec', 'Secs')}
          </span>
        </div>
      </div>
    </div>
  );
}
