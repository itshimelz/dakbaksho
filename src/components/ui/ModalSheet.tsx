'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from '@/components/icons/PostalIcons';
import { IconButton } from '@/components/ui/primitives';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { registerNativeBackHandler } from '@/lib/native-bridge';

export interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const DISMISS_DRAG_PX = 96;
const DISMISS_VELOCITY_PX_PER_MS = 0.55;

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
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

  useModalLock(open);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      setDragging(false);
      dragStartYRef.current = null;
    }
  }, [open]);

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length !== 1) return;
    dragStartYRef.current = e.touches[0].clientY;
    dragStartTimeRef.current = Date.now();
    setDragging(true);
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (dragStartYRef.current === null || e.touches.length !== 1) return;
    const delta = e.touches[0].clientY - dragStartYRef.current;
    if (delta > 0) {
      setDragY(delta);
    } else {
      setDragY(delta * 0.12);
    }
  }

  function handleTouchEnd() {
    if (dragStartYRef.current === null) return;
    const elapsed = Math.max(1, Date.now() - dragStartTimeRef.current);
    const velocity = dragY / elapsed;
    const shouldClose = dragY >= DISMISS_DRAG_PX || velocity >= DISMISS_VELOCITY_PX_PER_MS;
    dragStartYRef.current = null;
    setDragging(false);
    if (shouldClose) {
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
  }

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
        className={`modal-sheet-card size-${size}`}
        style={
          dragY !== 0
            ? {
                transform: `translate3d(0, ${dragY}px, 0)`,
                transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
              }
            : dragging
              ? { transition: 'none' }
              : undefined
        }
      >
        <div
          className="modal-sheet-handle"
          aria-hidden="true"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        />
        <div
          className="modal-sheet-head"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        >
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
