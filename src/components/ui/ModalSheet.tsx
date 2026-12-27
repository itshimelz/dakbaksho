'use client';

import React, { useEffect, useId } from 'react';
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
  const { dragHandlers, dragStyle } = useSheetDrag(open, onClose);

  useModalLock(open);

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
      <div className={`modal-sheet-card size-${size}`} style={dragStyle}>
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
