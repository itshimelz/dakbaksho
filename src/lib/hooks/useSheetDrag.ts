'use client';

import { useEffect, useRef } from 'react';
import type React from 'react';
import { triggerNativeHaptic } from '@/lib/native-bridge';

const DISMISS_DRAG_PX = 96;
const DISMISS_FLICK_MIN_PX = 28;
const DISMISS_VELOCITY_PX_PER_MS = 0.48;
const MAX_UPWARD_PULL_PX = 18;
const SPRING_BACK_MS = 220;
const DISMISS_EXIT_MS = 200;

const SHEET_SELECTOR = [
  '.modal-sheet',
  '.popover-panel',
  '.sheet-panel',
  '.confirm-dialog',
  '.city-sheet',
  '.reader-share-dialog',
  '[role="dialog"]',
  '[role="alertdialog"]',
].join(', ');

function resolveSheetElement(target: HTMLElement): HTMLElement {
  const matched = target.closest<HTMLElement>(SHEET_SELECTOR);
  if (matched) return matched;
  return target.parentElement ?? target;
}

function dampUpward(delta: number): number {
  if (delta >= 0) return delta;
  const abs = Math.abs(delta);
  return -MAX_UPWARD_PULL_PX * (1 - Math.exp(-abs / 72));
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Native Android-style bottom sheet drag-to-dismiss hook.
 * Mutates `transform` directly on the sheet DOM node inside `requestAnimationFrame`
 * (zero React re-renders during drag), tracks instantaneous flick velocity, triggers
 * a haptic tick at the dismiss threshold, and plays a smooth slide-out exit before
 * invoking `onClose()`.
 */
export function useSheetDrag(enabled: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const stateRef = useRef({
    sheetEl: null as HTMLElement | null,
    active: false,
    dismissing: false,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    velocityY: 0,
    currentY: 0,
    crossedThreshold: false,
    rafId: 0,
    timerId: 0,
  });

  useEffect(() => {
    const s = stateRef.current;
    const clearPending = () => {
      if (s.rafId) {
        window.cancelAnimationFrame(s.rafId);
        s.rafId = 0;
      }
      if (s.timerId) {
        window.clearTimeout(s.timerId);
        s.timerId = 0;
      }
    };

    const resetSheet = () => {
      if (s.sheetEl) {
        s.sheetEl.style.transform = '';
        s.sheetEl.style.transition = '';
        s.sheetEl.style.willChange = '';
      }
      s.active = false;
      s.dismissing = false;
      s.currentY = 0;
      s.velocityY = 0;
      s.crossedThreshold = false;
    };

    if (!enabled) {
      clearPending();
      resetSheet();
      s.sheetEl = null;
    }

    return () => {
      clearPending();
      if (s.sheetEl) {
        s.sheetEl.style.transform = '';
        s.sheetEl.style.transition = '';
        s.sheetEl.style.willChange = '';
      }
    };
  }, [enabled]);

  function onTouchStart(e: React.TouchEvent<HTMLElement>) {
    const s = stateRef.current;
    if (!enabled || s.dismissing || e.touches.length !== 1) return;

    const touch = e.touches[0];
    if (!touch) return;

    if (s.timerId) {
      window.clearTimeout(s.timerId);
      s.timerId = 0;
    }

    const sheetEl = resolveSheetElement(e.currentTarget);
    s.sheetEl = sheetEl;
    s.active = true;
    s.startY = touch.clientY;
    s.lastY = touch.clientY;
    s.lastTime = performance.now();
    s.velocityY = 0;
    s.currentY = 0;
    s.crossedThreshold = false;

    sheetEl.style.transition = 'none';
    sheetEl.style.willChange = 'transform';
  }

  function onTouchMove(e: React.TouchEvent<HTMLElement>) {
    const s = stateRef.current;
    if (!enabled || !s.active || s.dismissing || e.touches.length !== 1) return;

    const touch = e.touches[0];
    if (!touch || !s.sheetEl) return;

    const now = performance.now();
    const dt = Math.max(1, now - s.lastTime);
    const instantVy = (touch.clientY - s.lastY) / dt;
    s.velocityY = s.velocityY * 0.4 + instantVy * 0.6;
    s.lastY = touch.clientY;
    s.lastTime = now;

    const rawDelta = touch.clientY - s.startY;
    s.currentY = dampUpward(rawDelta);

    const crossed = rawDelta >= DISMISS_DRAG_PX;
    if (crossed !== s.crossedThreshold) {
      s.crossedThreshold = crossed;
      if (crossed) {
        triggerNativeHaptic('tap');
      }
    }

    if (!s.rafId) {
      s.rafId = window.requestAnimationFrame(() => {
        s.rafId = 0;
        if (s.active && s.sheetEl) {
          s.sheetEl.style.transform = `translate3d(0, ${s.currentY.toFixed(1)}px, 0)`;
        }
      });
    }
  }

  function onTouchEnd() {
    const s = stateRef.current;
    if (!enabled || !s.active || s.dismissing) return;

    if (s.rafId) {
      window.cancelAnimationFrame(s.rafId);
      s.rafId = 0;
    }

    const sheetEl = s.sheetEl;
    const sheetHeight = sheetEl?.getBoundingClientRect().height || 360;
    const dragThreshold = Math.min(DISMISS_DRAG_PX, Math.max(64, sheetHeight * 0.25));
    const shouldClose =
      s.currentY >= dragThreshold ||
      (s.currentY >= DISMISS_FLICK_MIN_PX && s.velocityY >= DISMISS_VELOCITY_PX_PER_MS);

    s.active = false;
    s.crossedThreshold = false;

    if (!sheetEl) {
      if (shouldClose) onCloseRef.current();
      return;
    }

    if (shouldClose) {
      if (prefersReducedMotion()) {
        sheetEl.style.transform = '';
        sheetEl.style.transition = '';
        sheetEl.style.willChange = '';
        onCloseRef.current();
        return;
      }

      s.dismissing = true;
      triggerNativeHaptic('confirm');
      sheetEl.style.transition = `transform ${DISMISS_EXIT_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;
      sheetEl.style.transform = `translate3d(0, ${Math.ceil(sheetHeight + 36)}px, 0)`;
      s.timerId = window.setTimeout(() => {
        s.timerId = 0;
        s.dismissing = false;
        sheetEl.style.transform = '';
        sheetEl.style.transition = '';
        sheetEl.style.willChange = '';
        onCloseRef.current();
      }, DISMISS_EXIT_MS);
      return;
    }

    const duration = prefersReducedMotion() ? 100 : SPRING_BACK_MS;
    sheetEl.style.transition = `transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`;
    sheetEl.style.transform = 'translate3d(0, 0, 0)';
    s.currentY = 0;
    s.timerId = window.setTimeout(() => {
      s.timerId = 0;
      sheetEl.style.transform = '';
      sheetEl.style.transition = '';
      sheetEl.style.willChange = '';
    }, duration + 20);
  }

  const dragHandlers = {
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel: onTouchEnd,
  };

  return {
    dragHandlers,
    dragStyle: undefined as React.CSSProperties | undefined,
  };
}
