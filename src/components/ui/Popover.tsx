'use client';

import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useIsMobile } from '@/lib/hooks/useIsMobile';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { useSheetDrag } from '@/lib/hooks/useSheetDrag';
import { registerNativeBackHandler, triggerNativeHaptic } from '@/lib/native-bridge';
import { Button } from '@/components/ui/primitives';

const POPOVER_EDGE_PAD = 12;
const POPOVER_GAP = 10;

interface PopoverProps {
  open: boolean;
  onClose: () => void;
  title: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  align?: 'left' | 'right';
  triggerRef?: React.RefObject<HTMLElement | null>;
  alwaysPopover?: boolean;
  className?: string;
}

export function Popover({
  open,
  onClose,
  title,
  footer,
  children,
  align = 'left',
  triggerRef,
  alwaysPopover = false,
  className,
}: PopoverProps) {
  const isMobile = useIsMobile();
  const useSheet = isMobile && !alwaysPopover;
  const panelRef = useRef<HTMLDivElement | null>(null);
  const { dragHandlers, dragStyle } = useSheetDrag(open && useSheet, onClose);

  useModalLock(open && useSheet);

  useEffect(() => {
    if (!open) return;
    triggerNativeHaptic('tap');
    return registerNativeBackHandler(() => {
      onClose();
      return true;
    });
  }, [open, onClose]);

  const hasBackdrop = useSheet || (alwaysPopover && isMobile);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (hasBackdrop) return;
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
  }, [open, onClose, triggerRef, hasBackdrop]);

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

    const initialScrollY = window.scrollY;
    const handleScroll = (e: Event) => {
      const target = e.target;
      if (target instanceof Node && panel.contains(target)) return;
      if (isMobile && alwaysPopover) {
        const isPageScroll =
          target === document ||
          target === document.documentElement ||
          target === document.body ||
          target === window;
        if (!isPageScroll) return;
        const activeEl = document.activeElement;
        if (activeEl instanceof Node && panel.contains(activeEl)) {
          positionPanel();
          return;
        }
        if (Math.abs(window.scrollY - initialScrollY) < 28) {
          positionPanel();
          return;
        }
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

  const sheetStyle: React.CSSProperties | undefined = useSheet
    ? dragStyle
    : align === 'right' && !alwaysPopover
      ? { left: 'auto', right: 0 }
      : undefined;

  const panel = (
    <div
      ref={panelRef}
      className={`popover-panel open${useSheet ? ' mobile-fixed' : alwaysPopover ? ' always-popover' : ''}${className ? ` ${className}` : ''}`}
      role="dialog"
      aria-label={title}
      style={sheetStyle}
    >
      <div className="popover-header" {...dragHandlers}>
        <span className="popover-title">{title}</span>
        <Button variant="ghost" size="sm" className="popover-close" onClick={onClose}>
          Done
        </Button>
      </div>
      {children}
      {footer && <div className="popover-footer">{footer}</div>}
    </div>
  );

  if (useSheet && typeof document !== 'undefined') {
    return createPortal(
      <div
        className="mobile-sheet-backdrop visible"
        onClick={(e) => {
          if (e.target !== e.currentTarget) return;
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }}
      >
        {panel}
      </div>,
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
            onClick={(e) => {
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
