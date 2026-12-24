'use client';

import { useEffect, useRef, useState } from 'react';
import type React from 'react';

const DISMISS_DRAG_PX = 96;
const DISMISS_VELOCITY_PX_PER_MS = 0.55;

export function useSheetDrag(enabled: boolean, onClose: () => void) {
  const startYRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setDragY(0);
      setDragging(false);
      startYRef.current = null;
    }
  }, [enabled]);

  function onTouchStart(e: React.TouchEvent<HTMLElement>) {
    if (!enabled || e.touches.length !== 1) return;
    startYRef.current = e.touches[0].clientY;
    startTimeRef.current = Date.now();
    setDragging(true);
  }

  function onTouchMove(e: React.TouchEvent<HTMLElement>) {
    if (!enabled || startYRef.current === null || e.touches.length !== 1) return;
    const delta = e.touches[0].clientY - startYRef.current;
    setDragY(delta > 0 ? delta : delta * 0.12);
  }

  function onTouchEnd() {
    if (!enabled || startYRef.current === null) return;
    const elapsed = Math.max(1, Date.now() - startTimeRef.current);
    const shouldClose = dragY >= DISMISS_DRAG_PX || dragY / elapsed >= DISMISS_VELOCITY_PX_PER_MS;
    startYRef.current = null;
    setDragging(false);
    setDragY(0);
    if (shouldClose) onClose();
  }

  const dragHandlers = {
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel: onTouchEnd,
  };

  const dragStyle: React.CSSProperties | undefined =
    enabled && (dragY !== 0 || dragging)
      ? {
          transform: `translate3d(0, ${dragY}px, 0)`,
          transition: dragging ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
        }
      : undefined;

  return { dragHandlers, dragStyle };
}
