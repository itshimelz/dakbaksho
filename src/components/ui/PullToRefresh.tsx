'use client';

import React, { useEffect, useRef, useState } from 'react';
import { triggerNativeHaptic } from '@/lib/native-bridge';

const TRIGGER_PX = 68;
const HOLD_PX = 86;
const MAX_PULL_PX = 112;
const MIN_REFRESH_MS = 580;
const DONE_HOLD_MS = 380;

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

type PtrPhase = 'idle' | 'pulling' | 'ready' | 'refreshing' | 'done' | 'closing';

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
  const damped = TRIGGER_PX + (MAX_PULL_PX - TRIGGER_PX) * (1 - Math.exp(-extra / 64));
  return Math.min(MAX_PULL_PX, Math.round(damped));
}

export const PullToRefresh = React.memo(function PullToRefresh({
  onRefresh,
  disabled = false,
  children,
}: PullToRefreshProps) {
  const [phase, setPhase] = useState<PtrPhase>('idle');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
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

    const clearInlineStyles = () => {
      if (stageRef.current) {
        stageRef.current.style.height = '';
      }
      if (innerRef.current) {
        innerRef.current.style.transform = '';
        innerRef.current.style.opacity = '';
      }
      if (postboxRef.current) {
        postboxRef.current.style.transform = '';
      }
      if (contentRef.current) {
        contentRef.current.style.transform = '';
      }
    };

    const applyDragVisual = (pullPx: number) => {
      const stage = stageRef.current;
      const inner = innerRef.current;
      const postbox = postboxRef.current;
      const content = contentRef.current;

      const clamped = Math.max(0, Math.min(MAX_PULL_PX, pullPx));
      const progress = Math.min(1, clamped / TRIGGER_PX);
      const scale = clamped <= 0 ? 0.5 : Math.min(1, Math.max(0.5, clamped / HOLD_PX));
      const opacity = clamped <= 2 ? 0 : Math.min(1, clamped / 24);

      if (stage) {
        stage.style.height = `${clamped}px`;
      }
      if (inner) {
        inner.style.transform = `translate3d(0, 0, 0) scale(${scale.toFixed(3)})`;
        inner.style.opacity = opacity.toFixed(3);
      }
      if (postbox) {
        const tilt = (progress - 0.5) * 6;
        const lift = -Math.round(progress * 3);
        postbox.style.transform = `translate3d(0, ${lift}px, 0) rotate(${tilt.toFixed(1)}deg)`;
      }
      if (content) {
        content.style.transform = clamped > 0 ? `translate3d(0, ${clamped}px, 0)` : '';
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
        clearInlineStyles();
        setPhase('idle');
        return;
      }

      setPhase('closing');
      s.settleTimer = window.setTimeout(() => {
        s.settleTimer = 0;
        clearInlineStyles();
        setPhase('idle');
      }, 270);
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
            applyDragVisual(stateRef.current.pullPx);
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
            applyDragVisual(stateRef.current.pullPx);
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
      if (postboxRef.current) {
        postboxRef.current.style.transform = '';
      }
      setPhase('refreshing');

      const started = Date.now();
      Promise.resolve()
        .then(() => onRefreshRef.current())
        .catch(() => {})
        .finally(() => {
          const elapsed = Date.now() - started;
          const remaining = Math.max(0, MIN_REFRESH_MS - elapsed);
          s.doneTimer = window.setTimeout(() => {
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

  return (
    <div className="dakbaksho-ptr-region">
      <div
        ref={stageRef}
        className={`dakbaksho-ptr-stage${isActive ? ' is-active' : ''}${phase === 'ready' ? ' is-ready' : ''}${phase === 'refreshing' ? ' is-refreshing' : ''}${phase === 'done' ? ' is-done' : ''}${phase === 'closing' ? ' is-closing' : ''}`}
        role="status"
        aria-live="polite"
        aria-label={phase === 'refreshing' ? 'Checking postbox' : undefined}
        aria-hidden={!isActive}
      >
        <div ref={innerRef} className="dakbaksho-ptr-inner">
          <div ref={postboxRef} className="dakbaksho-ptr-postbox" aria-hidden="true">
            <div className="dakbaksho-ptr-burst">
              <span className="dakbaksho-ptr-env e1" />
              <span className="dakbaksho-ptr-env e2" />
              <span className="dakbaksho-ptr-env e3" />
            </div>
            <img
              className="dakbaksho-ptr-postbox-img"
              src="/assets/images/pillar-postbox.webp"
              alt=""
              width={50}
              height={64}
              loading="eager"
              decoding="async"
              draggable={false}
            />
          </div>
        </div>
      </div>
      <div
        ref={contentRef}
        className={`dakbaksho-ptr-content${isActive ? ' is-active' : ''}${phase === 'refreshing' ? ' is-refreshing' : ''}${phase === 'done' ? ' is-done' : ''}${phase === 'closing' ? ' is-closing' : ''}`}
      >
        {children}
      </div>
    </div>
  );
});
