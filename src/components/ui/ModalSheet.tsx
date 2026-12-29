'use client';

import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from '@/components/icons/PostalIcons';
import { IconButton } from '@/components/ui/primitives';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { useSheetDrag } from '@/lib/hooks/useSheetDrag';
import {
  hasNativeBottomSheets,
  registerNativeBackHandler,
  setNativeWebModalOverlay,
} from '@/lib/native-bridge';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) =>
      el.getAttribute('aria-hidden') !== 'true' &&
      !el.closest('[inert]') &&
      el.getClientRects().length > 0
  );
}

export interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function ModalSheet({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  footer,
  children,
}: ModalSheetProps) {
  const titleId = useId();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const { dragHandlers, dragStyle } = useSheetDrag(open, onClose);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [open]);

  useModalLock(open);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const card = cardRef.current;
    if (card && !card.contains(document.activeElement)) {
      card.focus({ preventScroll: true });
    }

    const onTabKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !cardRef.current) return;
      const panel = cardRef.current;
      const focusables = getFocusableElements(panel);
      if (focusables.length === 0) {
        e.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (!panel.contains(active) || active === first || active === panel) {
          e.preventDefault();
          last?.focus({ preventScroll: true });
        }
      } else if (!panel.contains(active) || active === last) {
        e.preventDefault();
        first?.focus({ preventScroll: true });
      }
    };

    window.addEventListener('keydown', onTabKey);
    return () => {
      window.removeEventListener('keydown', onTabKey);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected && !prev.closest('[inert]')) {
        prev.focus({ preventScroll: true });
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open || !hasNativeBottomSheets()) return;
    setNativeWebModalOverlay(true);
    return () => {
      setNativeWebModalOverlay(false);
    };
  }, [open]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;

    const unregisterBack = registerNativeBackHandler(() => {
      onClose();
      return true;
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      unregisterBack();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="modal-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        className={`modal-sheet-card size-${size}`}
        style={dragStyle}
      >
        <div className="modal-sheet-handle" aria-hidden="true" {...dragHandlers} />
        <div className="modal-sheet-head" {...dragHandlers}>
          <div className="modal-sheet-head-copy">
            <h2 id={titleId} className="modal-sheet-title">
              {title}
            </h2>
            {subtitle && <p className="modal-sheet-subtitle">{subtitle}</p>}
          </div>
          <IconButton
            variant="ghost"
            size="sm"
            className="modal-sheet-close"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <CloseIcon />
          </IconButton>
        </div>
        <div className="modal-sheet-body">{children}</div>
        {footer && <div className="modal-sheet-footer">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
