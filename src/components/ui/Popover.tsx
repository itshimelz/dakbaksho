'use client';

import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useIsMobile } from '@/lib/hooks/useIsMobile';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { Button } from '@/components/ui/primitives';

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

  useModalLock(open && useSheet);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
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
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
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

  const panel = (
    <div
      ref={panelRef}
      className={`popover-panel open${useSheet ? ' mobile-fixed' : alwaysPopover ? ' always-popover' : ''}`}
      role="dialog"
      aria-label={title}
      style={align === 'right' && !useSheet ? { left: 'auto', right: 0 } : undefined}
    >
      <div className="popover-header">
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
