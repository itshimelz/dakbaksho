'use client';

import React, { useEffect, useRef, useState } from 'react';
import { triggerNativeHaptic } from '@/lib/native-bridge';

const TRIGGER_PX = 76;
const HOLD_PX = 104;
const MAX_PULL_PX = 132;
const MIN_REFRESH_MS = 560;
const DONE_HOLD_MS = 480;
const RING_CIRCUMFERENCE = 226.2;

const BLOCKED_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '[role="dialog"]',
  '[aria-modal="true"]',
  '.modal-overlay',
  '.sheet-overlay',
  '.popover-panel',
  '.atlas-view',
  '.atlas-canvas',
  '.atlas-viewport',
  '.atlas-canvas-wrap',
  '.reader-sheet-card',
].join(', ');

export interface PullToRefreshResult {
  newCount?: number;
  message?: string;
}

interface PullToRefreshProps {
  onRefresh: () => Promise<PullToRefreshResult | void> | PullToRefreshResult | void;
  disabled?: boolean;
  children: React.ReactNode;
}

type PtrPhase = 'idle' | 'pulling' | 'ready' | 'refreshing' | 'done';

function hasScrolledAncestor(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.scrollTop > 1) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

function dampPullDistance(rawDy: number): number {
  if (rawDy <= 0) return 0;
  const linear = rawDy * 0.52;
  if (linear <= TRIGGER_PX) {
    return Math.round(linear);
  }
  const extra = linear - TRIGGER_PX;
  const damped = TRIGGER_PX + (MAX_PULL_PX - TRIGGER_PX) * (1 - Math.exp(-extra / 68));
  return Math.min(MAX_PULL_PX, Math.round(damped));
}

export const PullToRefresh = React.memo(function PullToRefresh({
  onRefresh,
  disabled = false,
  children,
}: PullToRefreshProps) {
  const [phase, setPhase] = useState<PtrPhase>('idle');
  const [doneLabel, setDoneLabel] = useState<string>('Postbox Up to Date');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const postboxRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const stateRef = useRef({
    tracking: false,
    engaged: false,
    startX: 0,
    startY: 0,
    pullPx: 0,
    crossedThreshold: false,
    refreshing: false,
    rafId: 0,
    settleTimer: 0,
    doneTimer: 0,
  });

  useEffect(() => {
    const clearTimers = () => {
      const s = stateRef.current;
      if (s.rafId) {
        window.cancelAnimationFrame(s.rafId);
        s.rafId = 0;
      }
      if (s.settleTimer) {
        window.clearTimeout(s.settleTimer);
        s.settleTimer = 0;
      }
      if (s.doneTimer) {
        window.clearTimeout(s.doneTimer);
        s.doneTimer = 0;
      }
    };

    const applyVisual = (pullPx: number, settling: boolean, forceFullRing: boolean) => {
      const stage = stageRef.current;
      const inner = innerRef.current;
      const ring = ringRef.current;
      const postbox = postboxRef.current;
      const content = contentRef.current;

      const clamped = Math.max(0, Math.min(MAX_PULL_PX, pullPx));
      const progress = Math.min(1, clamped / TRIGGER_PX);
      const scale = clamped <= 0 ? 0.5 : Math.min(1, Math.max(0.46, clamped / HOLD_PX));
      const opacity = clamped <= 2 ? 0 : Math.min(1, clamped / 28);

      if (stage) {
        stage.classList.toggle('is-settling', settling);
        stage.classList.toggle('is-visible', clamped > 2);
        stage.style.height = `${clamped}px`;
      }

      if (inner) {
        inner.style.transform = `translate3d(0, 0, 0) scale(${scale.toFixed(3)})`;
        inner.style.opacity = opacity.toFixed(3);
      }

      if (ring) {
        const ringRatio = forceFullRing ? 1 : progress;
        const offset = RING_CIRCUMFERENCE * (1 - ringRatio);
        ring.style.strokeDashoffset = offset.toFixed(2);
      }

      if (postbox && !forceFullRing) {
        const tilt = (progress - 0.5) * 6;
        const lift = -Math.round(progress * 3);
        postbox.style.transform = `translate3d(0, ${lift}px, 0) rotate(${tilt.toFixed(1)}deg)`;
      } else if (postbox) {
        postbox.style.transform = '';
      }

      if (content) {
        content.classList.toggle('is-settling', settling);
        if (clamped > 0) {
          content.style.transform = `translate3d(0, ${clamped}px, 0)`;
        } else if (settling) {
          content.style.transform = 'translate3d(0, 0, 0)';
        } else {
          content.style.transform = '';
        }
      }
    };

    const resetToIdle = (animate: boolean) => {
      const s = stateRef.current;
      s.pullPx = 0;
      s.refreshing = false;
      s.tracking = false;
      s.engaged = false;
      s.crossedThreshold = false;

      if (!animate) {
        applyVisual(0, false, false);
        setPhase('idle');
        return;
      }

      applyVisual(0, true, false);
      s.settleTimer = window.setTimeout(() => {
        s.settleTimer = 0;
        if (contentRef.current) {
          contentRef.current.classList.remove('is-settling');
          contentRef.current.style.transform = '';
        }
        if (stageRef.current) {
          stageRef.current.classList.remove('is-settling');
        }
        setPhase('idle');
      }, 290);
    };

    if (disabled) {
      clearTimers();
      resetToIdle(false);
      return;
    }

    const touchCapableQuery = window.matchMedia('(max-width: 1024px), (pointer: coarse)');

    const onTouchStart = (e: TouchEvent) => {
      const s = stateRef.current;
      if (s.refreshing || e.touches.length !== 1) return;
      if (!touchCapableQuery.matches && !('ontouchstart' in window)) return;
      if (window.scrollY > 1 || document.documentElement.scrollTop > 1) return;

      const target = e.target;
      if (target instanceof Element && target.closest(BLOCKED_SELECTOR)) return;
      if (hasScrolledAncestor(target)) return;

      const touch = e.touches[0];
      if (!touch) return;

      if (s.settleTimer) {
        window.clearTimeout(s.settleTimer);
        s.settleTimer = 0;
      }
      if (s.doneTimer) {
        window.clearTimeout(s.doneTimer);
        s.doneTimer = 0;
      }

      s.tracking = true;
      s.engaged = false;
      s.startX = touch.clientX;
      s.startY = touch.clientY;
      s.pullPx = 0;
      s.crossedThreshold = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      const s = stateRef.current;
      if (!s.tracking || s.refreshing || e.touches.length !== 1) return;

      const touch = e.touches[0];
      if (!touch) return;

      const dx = touch.clientX - s.startX;
      const dy = touch.clientY - s.startY;

      if (!s.engaged) {
        if (dy <= 0 || Math.abs(dx) * 1.35 > dy || window.scrollY > 1) {
          if (Math.abs(dx) > 10 || dy < -6 || window.scrollY > 1) {
            s.tracking = false;
          }
          return;
        }
        if (dy < 10) return;
        s.engaged = true;
        setPhase('pulling');
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      if (dy <= 0) {
        s.pullPx = 0;
        if (s.crossedThreshold) {
          s.crossedThreshold = false;
          setPhase('pulling');
        }
        if (!s.rafId) {
          s.rafId = window.requestAnimationFrame(() => {
            s.rafId = 0;
            applyVisual(stateRef.current.pullPx, false, false);
          });
        }
        return;
      }

      const nextPull = dampPullDistance(dy);
      const crossed = nextPull >= TRIGGER_PX;
      if (crossed !== s.crossedThreshold) {
        s.crossedThreshold = crossed;
        if (crossed) {
          triggerNativeHaptic('tap');
          try {
            navigator.vibrate?.(12);
          } catch {}
          setPhase('ready');
        } else {
          setPhase('pulling');
        }
      }

      s.pullPx = nextPull;
      if (!s.rafId) {
        s.rafId = window.requestAnimationFrame(() => {
          s.rafId = 0;
          if (!stateRef.current.refreshing) {
            applyVisual(stateRef.current.pullPx, false, false);
          }
        });
      }
    };

    const finishTouch = () => {
      const s = stateRef.current;
      if (!s.tracking) return;
      const shouldRefresh = s.engaged && s.pullPx >= TRIGGER_PX && !s.refreshing;

      s.tracking = false;
      s.engaged = false;
      s.crossedThreshold = false;

      if (s.rafId) {
        window.cancelAnimationFrame(s.rafId);
        s.rafId = 0;
      }

      if (!shouldRefresh) {
        resetToIdle(s.pullPx > 0);
        return;
      }

      s.refreshing = true;
      s.pullPx = HOLD_PX;
      applyVisual(HOLD_PX, true, true);
      setPhase('refreshing');

      const started = Date.now();
      let result: PullToRefreshResult | void;
      Promise.resolve()
        .then(() => onRefreshRef.current())
        .then((res) => {
          result = res;
        })
        .catch(() => {})
        .finally(() => {
          const elapsed = Date.now() - started;
          const remaining = Math.max(0, MIN_REFRESH_MS - elapsed);
          s.doneTimer = window.setTimeout(() => {
            if (result && typeof result.message === 'string' && result.message.trim()) {
              setDoneLabel(result.message.trim());
            } else if (result && typeof result.newCount === 'number' && result.newCount > 0) {
              setDoneLabel(
                result.newCount === 1 ? '1 New Letter Arrived' : `${result.newCount} New Letters Arrived`
              );
            } else {
              setDoneLabel('Postbox Up to Date');
            }
            triggerNativeHaptic('confirm');
            setPhase('done');
            s.doneTimer = window.setTimeout(() => {
              s.doneTimer = 0;
              resetToIdle(true);
            }, DONE_HOLD_MS);
          }, remaining);
        });
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', finishTouch, { passive: true });
    window.addEventListener('touchcancel', finishTouch, { passive: true });

    return () => {
      clearTimers();
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', finishTouch);
      window.removeEventListener('touchcancel', finishTouch);
    };
  }, [disabled]);

  const isActive = phase !== 'idle';
  const label =
    phase === 'refreshing'
      ? 'Checking Postbox...'
      : phase === 'done'
        ? doneLabel
        : phase === 'ready'
          ? 'Release to Check Postbox'
          : 'Pull to Check Postbox';

  return (
    <div className="dakbaksho-ptr-region">
      <div
        ref={stageRef}
        className={`dakbaksho-ptr-stage${isActive ? ' is-active' : ''}${phase === 'ready' ? ' is-ready' : ''}${phase === 'refreshing' ? ' is-refreshing' : ''}${phase === 'done' ? ' is-done' : ''}`}
        role="status"
        aria-live="polite"
        aria-hidden={!isActive}
      >
        <div className="dakbaksho-ptr-glow" aria-hidden="true" />
        <div ref={innerRef} className="dakbaksho-ptr-inner">
          <div className="dakbaksho-ptr-unit" aria-hidden="true">
            <svg className="dakbaksho-ptr-ring" viewBox="0 0 80 80">
              <circle className="dakbaksho-ptr-ring-track" cx="40" cy="40" r="36" />
              <circle
                ref={ringRef}
                className="dakbaksho-ptr-ring-progress"
                cx="40"
                cy="40"
                r="36"
              />
            </svg>
            <div ref={postboxRef} className="dakbaksho-ptr-postbox">
              <div className="dakbaksho-ptr-burst">
                <span className="dakbaksho-ptr-env e1" />
                <span className="dakbaksho-ptr-env e2" />
                <span className="dakbaksho-ptr-env e3" />
              </div>
              <img
                className="dakbaksho-ptr-postbox-img"
                src="/assets/images/pillar-postbox.webp"
                alt=""
                width={48}
                height={60}
                decoding="async"
                draggable={false}
              />
              <span className="dakbaksho-ptr-shadow" />
            </div>
          </div>
          <div className="dakbaksho-ptr-plaque">
            <span className="dakbaksho-ptr-rule" aria-hidden="true" />
            <span className="dakbaksho-ptr-label">{label}</span>
            <span className="dakbaksho-ptr-rule" aria-hidden="true" />
          </div>
        </div>
      </div>
      <div ref={contentRef} className={`dakbaksho-ptr-content${isActive ? ' is-active' : ''}`}>
        {children}
      </div>
    </div>
  );
});
