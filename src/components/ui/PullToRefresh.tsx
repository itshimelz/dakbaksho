'use client';

import React, { useEffect, useRef, useState } from 'react';
import { triggerNativeHaptic } from '@/lib/native-bridge';

const TRIGGER_PX = 64;
const MAX_PULL_PX = 104;
const MIN_SPIN_MS = 420;
const DAMPING = 0.48;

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
].join(', ');

function hasScrolledAncestor(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.scrollTop > 0) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  disabled?: boolean;
}

export const PullToRefresh = React.memo(function PullToRefresh({
  onRefresh,
  disabled = false,
}: PullToRefreshProps) {
  const [phase, setPhase] = useState<'idle' | 'pulling' | 'ready' | 'refreshing'>('idle');
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const iconRef = useRef<HTMLSpanElement | null>(null);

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
  });

  useEffect(() => {
    const applyVisual = (pullPx: number, isRefreshing: boolean) => {
      const banner = bannerRef.current;
      if (banner) {
        const isVisible = pullPx > 4 || isRefreshing;
        const translateY = isRefreshing ? 12 : Math.max(-56, Math.round(pullPx - 52));
        banner.style.transform = `translate3d(-50%, ${translateY}px, 0)`;
        banner.style.opacity = isVisible ? '1' : '0';
      }
      const icon = iconRef.current;
      if (icon && !isRefreshing) {
        const progress = Math.min(1, pullPx / TRIGGER_PX);
        icon.style.transform = `rotate(${Math.round(progress * 180)}deg)`;
      }
    };

    if (disabled) {
      stateRef.current.tracking = false;
      stateRef.current.engaged = false;
      stateRef.current.pullPx = 0;
      applyVisual(0, false);
      setPhase('idle');
      return;
    }

    const mediaQuery = window.matchMedia('(max-width: 880px), (pointer: coarse)');

    const onTouchStart = (e: TouchEvent) => {
      if (stateRef.current.refreshing || e.touches.length !== 1) return;
      if (!mediaQuery.matches) return;
      if (window.scrollY > 0 || document.documentElement.scrollTop > 0) return;

      const target = e.target;
      if (target instanceof Element && target.closest(BLOCKED_SELECTOR)) return;
      if (hasScrolledAncestor(target)) return;

      const touch = e.touches[0];
      if (!touch) return;

      stateRef.current.tracking = true;
      stateRef.current.engaged = false;
      stateRef.current.startX = touch.clientX;
      stateRef.current.startY = touch.clientY;
      stateRef.current.pullPx = 0;
      stateRef.current.crossedThreshold = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      const s = stateRef.current;
      if (!s.tracking || s.refreshing || e.touches.length !== 1) return;

      const touch = e.touches[0];
      if (!touch) return;

      const dx = touch.clientX - s.startX;
      const dy = touch.clientY - s.startY;

      if (!s.engaged) {
        if (dy <= 0 || Math.abs(dx) > dy || window.scrollY > 0) {
          if (Math.abs(dx) > 10 || dy < -6 || window.scrollY > 0) {
            s.tracking = false;
          }
          return;
        }
        if (dy < 10) return;
        s.engaged = true;
        setPhase('pulling');
      }

      if (dy <= 0) {
        s.pullPx = 0;
        if (s.crossedThreshold) {
          s.crossedThreshold = false;
          setPhase('pulling');
        }
        applyVisual(0, false);
        return;
      }

      const nextPull = Math.min(MAX_PULL_PX, Math.round(dy * DAMPING));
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
      applyVisual(nextPull, false);
    };

    const finishTouch = () => {
      const s = stateRef.current;
      if (!s.tracking) return;
      const shouldRefresh = s.engaged && s.pullPx >= TRIGGER_PX && !s.refreshing;

      s.tracking = false;
      s.engaged = false;
      s.crossedThreshold = false;

      if (!shouldRefresh) {
        s.pullPx = 0;
        applyVisual(0, false);
        setPhase('idle');
        return;
      }

      s.refreshing = true;
      s.pullPx = TRIGGER_PX;
      applyVisual(TRIGGER_PX, true);
      setPhase('refreshing');

      const started = Date.now();
      Promise.resolve()
        .then(() => onRefreshRef.current())
        .catch(() => {})
        .finally(() => {
          const elapsed = Date.now() - started;
          const remaining = Math.max(0, MIN_SPIN_MS - elapsed);
          window.setTimeout(() => {
            stateRef.current.refreshing = false;
            stateRef.current.pullPx = 0;
            applyVisual(0, false);
            setPhase('idle');
          }, remaining);
        });
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', finishTouch, { passive: true });
    window.addEventListener('touchcancel', finishTouch, { passive: true });

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', finishTouch);
      window.removeEventListener('touchcancel', finishTouch);
    };
  }, [disabled]);

  const visible = phase !== 'idle';
  const ready = phase === 'ready';
  const refreshing = phase === 'refreshing';
  const label = refreshing
    ? 'Checking Post Office...'
    : ready
      ? 'Release to Check Mail'
      : 'Pull to Refresh Post';

  return (
    <div
      ref={bannerRef}
      className={`ptr-banner${visible ? ' visible' : ''}${ready ? ' ready' : ''}${refreshing ? ' refreshing' : ''}`}
      style={{
        transform: 'translate3d(-50%, -56px, 0)',
        opacity: 0,
      }}
      role="status"
      aria-live="polite"
      aria-hidden={!visible}
    >
      <span
        ref={iconRef}
        className={`ptr-icon${refreshing ? ' spinning' : ''}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square">
          {refreshing ? (
            <path d="M10 3a7 7 0 1 1-6.1 3.6" />
          ) : (
            <>
              <path d="M10 3v11" />
              <path d="M5.5 10.5 10 15l4.5-4.5" />
            </>
          )}
        </svg>
      </span>
      <span className="ptr-label">{label}</span>
    </div>
  );
});
