'use client';

import React, { useEffect, useState } from 'react';
import { format1886Date } from '@/lib/postal/transit';
import { formatEraClockLabel } from '@/lib/postal/desk-state';

export const PostalHeaderClock = React.memo(function PostalHeaderClock({
  almanacOffsetMs,
}: {
  almanacOffsetMs: number;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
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
    const id = window.setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const eraMs = nowMs + almanacOffsetMs;

  return (
    <div className="era-clock" aria-live="polite">
      <div id="eraDateDisplay" className="era-date">
        {format1886Date(eraMs)}
      </div>
      <div id="eraTimeDisplay" className="era-time">
        {formatEraClockLabel(eraMs)}
      </div>
    </div>
  );
});
