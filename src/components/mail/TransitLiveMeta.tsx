'use client';

import React, { useEffect, useState } from 'react';
import {
  RECALL_WINDOW_MS,
  canRecallLetter,
  formatRecalledRemaining,
} from '@/lib/postal/addressing';
import {
  computeTransitProgress,
  format1886ShortDate,
  formatRemainingMs,
} from '@/lib/postal/transit';
import type { LetterRecord } from '@/types/postal';

export const TransitCountdownProgress = React.memo(function TransitCountdownProgress({
  sentAtMs,
  arrivesAtMs,
  routeLabel,
  isIncoming,
  active,
}: {
  sentAtMs: number;
  arrivesAtMs: number;
  routeLabel: string;
  isIncoming: boolean;
  active: boolean;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!active) return;

    let timerId: number | null = null;
    let cancelled = false;

    const clearTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const getNextDelay = (): number | null => {
      const now = Date.now();
      const rem = arrivesAtMs - now;
      if (rem <= 0) return null;
      const isShortOrNear =
        arrivesAtMs - sentAtMs <= 30 * 60 * 1000 || rem <= 10 * 60 * 1000;
      const intervalMs = isShortOrNear ? 1000 : 30000;
      const alignedDelay = intervalMs - (now % intervalMs) || intervalMs;
      return Math.max(50, Math.min(alignedDelay, rem + 50));
    };

    const scheduleNext = () => {
      clearTimer();
      if (cancelled || document.visibilityState !== 'visible') return;
      const delay = getNextDelay();
      if (delay === null) return;
      timerId = window.setTimeout(() => {
        timerId = null;
        if (cancelled || document.visibilityState !== 'visible') return;
        setNowMs(Date.now());
        scheduleNext();
      }, delay);
    };

    setNowMs(Date.now());
    scheduleNext();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
        scheduleNext();
      } else {
        clearTimer();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      clearTimer();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [active, sentAtMs, arrivesAtMs]);

  const progress = computeTransitProgress(sentAtMs, arrivesAtMs, nowMs);
  const pct = progress.percent;
  const remMs = progress.remainingMs;

  return (
    <div className="lbe-progress-box">
      <div className="lbe-progress-top">
        <span className="lbe-progress-pct-group">
          <span className="lbe-progress-pct">{pct}%</span>
          <span className="lbe-progress-route-sep" aria-hidden="true">·</span>
          <span className="lbe-progress-route">{routeLabel}</span>
        </span>
        <span className="lbe-progress-rem">{formatRemainingMs(remMs)}</span>
      </div>
      <div className="env-route-strip lbe-route-strip">
        <span className="env-route-node is-origin" aria-hidden="true" />
        <div className="transit-bar-track env-bar-track">
          <div
            className={`transit-bar-fill transit-bar-animated ${isIncoming ? 'incoming' : 'outgoing'}`}
            style={{ transform: `scaleX(${progress.ratio})` }}
          />
        </div>
        <span
          className={`env-route-marker${isIncoming ? ' is-incoming' : ''}`}
          style={{ left: `calc(5px + ${Math.max(0, Math.min(100, pct)) / 100} * (100% - 10px))` }}
          aria-hidden="true"
        />
        <span className="env-route-node is-dest" aria-hidden="true" />
      </div>
      <div className="lbe-progress-dates">
        <span>Posted {format1886ShortDate(sentAtMs)}</span>
        <span>Due {format1886ShortDate(arrivesAtMs)}</span>
      </div>
    </div>
  );
});

export const TransitCardFooter = React.memo(function TransitCardFooter({
  letter,
  mode,
  isIncoming,
  waxCol,
  originHidden,
  destHidden,
  active,
  onTrack,
  onRecall,
}: {
  letter: LetterRecord;
  mode: 'transit' | 'recalled';
  isIncoming: boolean;
  waxCol: string;
  originHidden: boolean;
  destHidden: boolean;
  active: boolean;
  onTrack?: (id: string) => void;
  onRecall?: (letter: LetterRecord) => void;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const recallable =
    mode === 'transit' &&
    letter.direction === 'outgoing' &&
    Boolean(onRecall) &&
    canRecallLetter(letter.sentAtMs, nowMs, letter.deliveryState);

  useEffect(() => {
    if (!active) return;

    let timerId: number | null = null;
    let intervalId: number | null = null;
    let cancelled = false;

    const clearTimers = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const startTimers = () => {
      clearTimers();
      if (cancelled || document.visibilityState !== 'visible') return;
      if (mode === 'transit') {
        if (recallable) {
          const delay = Math.max(50, letter.sentAtMs + RECALL_WINDOW_MS - Date.now() + 50);
          timerId = window.setTimeout(() => {
            timerId = null;
            if (!cancelled) {
              setNowMs(Date.now());
            }
          }, delay);
        }
      } else {
        intervalId = window.setInterval(() => {
          if (!cancelled && document.visibilityState === 'visible') {
            setNowMs(Date.now());
          }
        }, 60_000);
      }
    };

    if (document.visibilityState === 'visible') {
      setNowMs(Date.now());
    }
    startTimers();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
        startTimers();
      } else {
        clearTimers();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      clearTimers();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [mode, recallable, active, letter.sentAtMs, letter.recalledAtMs]);

  const statusDotColor =
    mode === 'recalled'
      ? 'rgba(43, 31, 23, 0.44)'
      : recallable
        ? '#8A5A12'
        : isIncoming
          ? '#254736'
          : waxCol;

  return (
    <div className="lbe-footer lbe-transit-footer">
      <span
        className={`lbe-status${mode === 'recalled' ? ' is-opened' : recallable ? ' is-recallable' : ' is-opened'}`}
      >
        <span
          className="lbe-status-dot"
          style={{ backgroundColor: statusDotColor }}
          aria-hidden="true"
        />
        {mode === 'recalled'
          ? 'Recalled before transit'
          : recallable
            ? 'Queued · Recallable'
            : 'Sealed in transit'}
      </span>

      {mode === 'transit' ? (
        <div className="lbe-transit-actions">
          {recallable ? (
            <button
              type="button"
              className="lbe-action-btn is-recall"
              onClick={(e) => {
                e.stopPropagation();
                onRecall?.(letter);
              }}
            >
              Recall
            </button>
          ) : null}
          {!originHidden && !destHidden ? (
            <button
              type="button"
              className="lbe-action-btn"
              aria-label="Track on Route Atlas"
              onClick={(e) => {
                e.stopPropagation();
                onTrack?.(letter.id);
              }}
            >
              Track
            </button>
          ) : null}
        </div>
      ) : (
        <span className="lbe-duration">
          {formatRecalledRemaining(letter.sentAtMs, letter.recalledAtMs, nowMs)}
        </span>
      )}
    </div>
  );
});
