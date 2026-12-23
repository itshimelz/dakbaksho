'use client';

import React, { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from '@/components/icons/PostalIcons';
import { IconButton } from '@/components/ui/primitives';
import { useModalLock } from '@/lib/hooks/useModalLock';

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

  useModalLock(open);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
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
      <div className={`modal-sheet-card size-${size}`}>
        <div className="modal-sheet-handle" aria-hidden="true" />
        <div className="modal-sheet-head">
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
