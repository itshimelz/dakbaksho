'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useIsMobile } from '@/lib/hooks/useIsMobile';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { registerNativeBackHandler, triggerNativeHaptic } from '@/lib/native-bridge';
import { Button } from '@/components/ui/primitives';

const SHEET_DISMISS_DRAG_PX = 96;
const SHEET_DISMISS_VELOCITY = 0.55;
const POPOVER_EDGE_PAD = 12;
const POPOVER_GAP = 10;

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
      return;
    }
    triggerNativeHaptic('tap');
    return registerNativeBackHandler(() => {
      onClose();
      return true;
    });
  }, [open, onClose]);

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

    const positionPanel = () => {
      const tRect = trigger.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const bottomSafeReserve = isMobile && !document.documentElement.classList.contains('keyboard-open') ? 76 : 16;

      if (alwaysPopover) {
        const panelWidth = Math.min(panel.offsetWidth || 320, vw - POPOVER_EDGE_PAD * 2);
        const idealLeft = align === 'right' ? tRect.right - panelWidth : tRect.left;
        const clampedLeft = Math.max(
          POPOVER_EDGE_PAD,
          Math.min(vw - panelWidth - POPOVER_EDGE_PAD, idealLeft)
        );

        const spaceBelow = vh - tRect.bottom - POPOVER_GAP - bottomSafeReserve;
        const spaceAbove = tRect.top - POPOVER_GAP - POPOVER_EDGE_PAD;
        const measuredHeight = panel.offsetHeight || 260;
        const placeAbove = spaceBelow < Math.min(220, measuredHeight) && spaceAbove > spaceBelow;

        const maxHeight = Math.max(
          160,
          Math.floor(placeAbove ? spaceAbove : spaceBelow)
        );
        const effectiveHeight = Math.min(measuredHeight, maxHeight);
        const top = placeAbove
          ? Math.max(POPOVER_EDGE_PAD, tRect.top - POPOVER_GAP - effectiveHeight)
          : Math.max(POPOVER_EDGE_PAD, tRect.bottom + POPOVER_GAP);

        panel.setAttribute('data-placement', placeAbove ? 'top' : 'bottom');
        panel.style.setProperty('--always-popover-left', `${Math.round(clampedLeft)}px`);
        panel.style.setProperty('--always-popover-top', `${Math.round(top)}px`);
        panel.style.setProperty('--always-popover-max-height', `${maxHeight}px`);

        const triggerCenterX = tRect.left + tRect.width / 2;
        const rawArrowX = triggerCenterX - clampedLeft;
        const clampedArrowX = Math.max(18, Math.min(panelWidth - 18, rawArrowX));
        panel.style.setProperty('--popover-arrow-x', `${Math.round(clampedArrowX)}px`);
        return;
      }

      panel.removeAttribute('data-placement');
      panel.style.removeProperty('--always-popover-top');
      panel.style.removeProperty('--always-popover-left');
      panel.style.removeProperty('--always-popover-max-height');
      const pRect = panel.getBoundingClientRect();
      if (!pRect.width) return;
      const triggerCenterX = tRect.left + tRect.width / 2;
      const rawArrowX = triggerCenterX - pRect.left;
      const clampedArrowX = Math.max(18, Math.min(pRect.width - 18, rawArrowX));
      panel.style.setProperty('--popover-arrow-x', `${Math.round(clampedArrowX)}px`);
    };

    const handleScroll = (e: Event) => {
      if (panel.contains(e.target as Node)) return;
      if (isMobile && alwaysPopover) {
        onClose();
        return;
      }
      positionPanel();
    };

    positionPanel();
    const rafId = window.requestAnimationFrame(positionPanel);
    window.addEventListener('resize', positionPanel);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      panel.removeAttribute('data-placement');
      panel.style.removeProperty('--always-popover-top');
      panel.style.removeProperty('--always-popover-left');
      panel.style.removeProperty('--always-popover-max-height');
      window.removeEventListener('resize', positionPanel);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open, useSheet, isMobile, alwaysPopover, triggerRef, align, onClose]);

  if (!open) return null;

  const sheetStyle: React.CSSProperties | undefined =
    useSheet && (dragY !== 0 || dragging)
      ? {
          transform: `translate3d(0, ${dragY}px, 0)`,
          transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }
      : align === 'right' && !useSheet && !alwaysPopover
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

  if (alwaysPopover && typeof document !== 'undefined') {
    return createPortal(
      <>
        {isMobile && (
          <div
            className="popover-dismiss-backdrop"
            aria-hidden="true"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            }}
          />
        )}
        {panel}
      </>,
      document.body
    );
  }

  return panel;
}
