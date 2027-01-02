'use client';

import React, { useEffect, useRef } from 'react';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Button } from '@/components/ui/primitives';

export interface CopyFallbackModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  text: string;
  onClose: () => void;
}

export function CopyFallbackModal({
  open,
  title,
  subtitle,
  text,
  onClose,
}: CopyFallbackModalProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const raf = window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.select();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      size="sm"
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              textareaRef.current?.focus();
              textareaRef.current?.select();
            }}
          >
            Select All
          </Button>
          <Button variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <textarea
        ref={textareaRef}
        readOnly
        value={text}
        aria-label={title}
        onFocus={(e) => e.currentTarget.select()}
        style={{
          width: '100%',
          minHeight: 160,
          resize: 'vertical',
          fontFamily: 'inherit',
          fontSize: '0.92rem',
          lineHeight: 1.55,
          padding: '12px',
          borderRadius: '8px',
          border: '1px solid var(--border-subtle, rgba(43, 31, 23, 0.2))',
          background: 'var(--paper-soft, rgba(245, 239, 224, 0.55))',
          color: 'inherit',
        }}
      />
    </ModalSheet>
  );
}
