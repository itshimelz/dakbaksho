'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface PopoverProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  align?: 'left' | 'right';
  /** Trigger button element — used to aim the pointing cone */
  triggerRef?: React.RefObject<HTMLElement | null>;
}

export function Popover({ open, onClose, title, children, align = 'left', triggerRef }: PopoverProps) {
  const [isMobile, setIsMobile] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 720);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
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
  }, [open, onClose, triggerRef]);

  useLayoutEffect(() => {
    if (!open || isMobile) return;
    const panel = panelRef.current;
    const trigger = triggerRef?.current;
    if (!panel || !trigger) return;

    const positionArrow = () => {
      const tRect = trigger.getBoundingClientRect();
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
      window.removeEventListener('resize', positionArrow);
      window.removeEventListener('scroll', positionArrow, true);
    };
  }, [open, isMobile, triggerRef, align]);

  if (!open) return null;

  const panel = (
    <div
      ref={panelRef}
      className={`popover-panel open${isMobile ? ' mobile-fixed' : ''}`}
      role="dialog"
      aria-label={title}
      style={align === 'right' && !isMobile ? { left: 'auto', right: 0 } : undefined}
    >
      <div className="popover-header">
        <span className="popover-title">{title}</span>
        <button type="button" className="popover-close" onClick={onClose}>
          Done
        </button>
      </div>
      {children}
    </div>
  );

  if (isMobile && typeof document !== 'undefined') {
    return createPortal(
      <>
        <div className="mobile-sheet-backdrop visible" onClick={onClose} />
        {panel}
      </>,
      document.body
    );
  }

  return panel;
}
