'use client';

import React, { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from '@/components/icons/PostalIcons';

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

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;

    const currentCount = Number(document.body.dataset.modalSheetCount || '0');
    document.body.dataset.modalSheetCount = String(currentCount + 1);
    document.body.classList.add('modal-scroll-lock');

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      const nextCount = Math.max(0, Number(document.body.dataset.modalSheetCount || '1') - 1);
      if (nextCount === 0) {
        delete document.body.dataset.modalSheetCount;
        document.body.classList.remove('modal-scroll-lock');
      } else {
        document.body.dataset.modalSheetCount = String(nextCount);
      }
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
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`modal-sheet-card size-${size}`}>
        <div className="modal-sheet-handle" aria-hidden="true" />
        <div className="modal-sheet-head">
          <div className="modal-sheet-head-copy">
            <h2 id={titleId} className="modal-sheet-title">
              {title}
            </h2>
            {subtitle && <p className="modal-sheet-subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="icon-btn modal-sheet-close"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </div>
        <div className="modal-sheet-body">{children}</div>
        {footer && <div className="modal-sheet-footer">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
