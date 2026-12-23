'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useIsMobile } from '@/lib/hooks/useIsMobile';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { Button } from '@/components/ui/primitives';

const SHEET_DISMISS_DRAG_PX = 96;
const SHEET_DISMISS_VELOCITY = 0.55;

interface PopoverProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  align?: 'left' | 'right';
  triggerRef?: React.RefObject<HTMLElement | null>;
  alwaysPopover?: boolean;
}

export function Popover({
  open,
  onClose,
  title,
  children,
  align = 'left',
  triggerRef,
  alwaysPopover = false,
}: PopoverProps) {
  const isMobile = useIsMobile();
  const useSheet = isMobile && !alwaysPopover;
  const panelRef = useRef<HTMLDivElement | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

  useModalLock(open && useSheet);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      setDragging(false);
      dragStartYRef.current = null;
    }
  }, [open]);

  function handleSheetTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (!useSheet || e.touches.length !== 1) return;
    dragStartYRef.current = e.touches[0].clientY;
    dragStartTimeRef.current = Date.now();
    setDragging(true);
  }

  function handleSheetTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (!useSheet || dragStartYRef.current === null || e.touches.length !== 1) return;
    const delta = e.touches[0].clientY - dragStartYRef.current;
    setDragY(delta > 0 ? delta : delta * 0.12);
  }

  function handleSheetTouchEnd() {
    if (!useSheet || dragStartYRef.current === null) return;
    const elapsed = Math.max(1, Date.now() - dragStartTimeRef.current);
    const shouldClose = dragY >= SHEET_DISMISS_DRAG_PX || dragY / elapsed >= SHEET_DISMISS_VELOCITY;
    dragStartYRef.current = null;
    setDragging(false);
    setDragY(0);
    if (shouldClose) onClose();
  }

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (useSheet) return;
      const panel = panelRef.current;
      const trigger = triggerRef?.current;
      const t = e.target as Node;
      if (panel?.contains(t) || trigger?.contains(t)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, triggerRef, useSheet]);

  useLayoutEffect(() => {
    if (!open || useSheet) return;
    const panel = panelRef.current;
    const trigger = triggerRef?.current;
    if (!panel || !trigger) return;

    const positionArrow = () => {
      const tRect = trigger.getBoundingClientRect();
      if (isMobile && alwaysPopover) {
        panel.style.setProperty('--always-popover-top', `${Math.round(tRect.bottom + 10)}px`);
      } else {
        panel.style.removeProperty('--always-popover-top');
      }
      const pRect = panel.getBoundingClientRect();
      if (!pRect.width) return;
      const triggerCenterX = tRect.left + tRect.width / 2;
      const rawArrowX = triggerCenterX - pRect.left;
      const clampedArrowX = Math.max(18, Math.min(pRect.width - 18, rawArrowX));
      panel.style.setProperty('--popover-arrow-x', `${Math.round(clampedArrowX)}px`);
    };

    positionArrow();
    window.addEventListener('resize', positionArrow);
    window.addEventListener('scroll', positionArrow, true);
    return () => {
      panel.style.removeProperty('--always-popover-top');
      window.removeEventListener('resize', positionArrow);
      window.removeEventListener('scroll', positionArrow, true);
    };
  }, [open, useSheet, isMobile, alwaysPopover, triggerRef, align]);

  if (!open) return null;

  const sheetStyle: React.CSSProperties | undefined =
    useSheet && (dragY !== 0 || dragging)
      ? {
          transform: `translate3d(0, ${dragY}px, 0)`,
          transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }
      : align === 'right' && !useSheet
        ? { left: 'auto', right: 0 }
        : undefined;

  const panel = (
    <div
      ref={panelRef}
      className={`popover-panel open${useSheet ? ' mobile-fixed' : alwaysPopover ? ' always-popover' : ''}`}
      role="dialog"
      aria-label={title}
      style={sheetStyle}
    >
      <div
        className="popover-header"
        onTouchStart={handleSheetTouchStart}
        onTouchMove={handleSheetTouchMove}
        onTouchEnd={handleSheetTouchEnd}
        onTouchCancel={handleSheetTouchEnd}
      >
        <span className="popover-title">{title}</span>
        <Button variant="ghost" size="sm" className="popover-close" onClick={onClose}>
          Done
        </Button>
      </div>
      {children}
    </div>
  );

  if (useSheet && typeof document !== 'undefined') {
    return createPortal(
      <>
        <div
          className="mobile-sheet-backdrop visible"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }}
        />
        {panel}
      </>,
      document.body
    );
  }

  return panel;
}
