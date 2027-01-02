'use client';

import React, { useEffect, useState } from 'react';
import { formatCountdownParts } from '@/lib/postal/shared-link-utils';

interface SealedCountdownProps {
  unlockAtMs: number;
  serverSkewMs?: number;
  initialServerNowMs?: number;
}

function pluralizeUnit(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

export const SealedCountdown = React.memo(function SealedCountdown({
  unlockAtMs,
  serverSkewMs = 0,
  initialServerNowMs,
}: SealedCountdownProps) {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, unlockAtMs - (initialServerNowMs ?? Date.now() - serverSkewMs))
  );

  useEffect(() => {
    let intervalId: number | null = null;

    const clearCountdownInterval = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const syncRemaining = (): number => {
      const rem = Math.max(0, unlockAtMs - (Date.now() - serverSkewMs));
      setRemainingMs(rem);
      if (rem <= 0) {
        clearCountdownInterval();
      }
      return rem;
    };

    const startIfVisible = () => {
      clearCountdownInterval();
      if (document.visibilityState !== 'visible') return;
      const rem = syncRemaining();
      if (rem > 0) {
        intervalId = window.setInterval(() => {
          if (document.visibilityState !== 'visible') return;
          syncRemaining();
        }, 1000);
      }
    };

    startIfVisible();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        startIfVisible();
      } else {
        clearCountdownInterval();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearCountdownInterval();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [unlockAtMs, serverSkewMs]);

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
});
