'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useIsMobile } from '@/lib/hooks/useIsMobile';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { useSheetDrag } from '@/lib/hooks/useSheetDrag';
import {
  hasNativeBottomSheets,
  openNativeConfirmSheet,
  registerNativeBackHandler,
} from '@/lib/native-bridge';
import { Button } from '@/components/ui/primitives';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error('useConfirm must be used within ConfirmProvider');
  }
  return ctx;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<ConfirmOptions | null>(null);
  const isMobile = useIsMobile();
  useModalLock(Boolean(pending));
  const resolverRef = useRef<((value: boolean) => void) | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  const settle = useCallback((result: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setPending(null);
    resolve?.(result);
  }, []);

  const dismiss = useCallback(() => settle(false), [settle]);
  const { dragHandlers, dragStyle } = useSheetDrag(Boolean(pending) && isMobile, dismiss);

  const confirm = useCallback<ConfirmFn>((options) => {
    if (hasNativeBottomSheets()) {
      return openNativeConfirmSheet(options).then((result) => {
        if (result !== null) return result;
        if (resolverRef.current) {
          resolverRef.current(false);
        }
        setPending(options);
        return new Promise<boolean>((resolve) => {
          resolverRef.current = resolve;
        });
      });
    }
    if (resolverRef.current) {
      resolverRef.current(false);
    }
    setPending(options);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  useEffect(() => {
    if (!pending) return;
    cancelBtnRef.current?.focus();
    const unregisterBack = registerNativeBackHandler(() => {
      settle(false);
      return true;
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        settle(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      unregisterBack();
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [pending, settle]);

  useEffect(() => {
    return () => {
      resolverRef.current?.(false);
      resolverRef.current = null;
    };
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && typeof document !== 'undefined' && createPortal(
        <div
          className="confirm-backdrop"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirmDialogTitle"
          aria-describedby="confirmDialogMessage"
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) {
              e.preventDefault();
              settle(false);
            }
          }}
        >
          <div className="confirm-card" style={isMobile ? dragStyle : undefined}>
            <div className="confirm-sheet-handle" aria-hidden="true" {...dragHandlers} />
            <div className="confirm-inner">
              <div className="confirm-kicker">Dakbaksho · Confirmation</div>
              <h3 id="confirmDialogTitle" className="confirm-title">
                {pending.title}
              </h3>
              <p id="confirmDialogMessage" className="confirm-message">
                {pending.message}
              </p>
              <div className="confirm-actions">
                <Button
                  ref={cancelBtnRef}
                  variant="secondary"
                  size="sm"
                  onClick={() => settle(false)}
                >
                  {pending.cancelLabel ?? 'Cancel'}
                </Button>
                <Button
                  variant={pending.tone === 'danger' ? 'primary' : 'secondary'}
                  active={pending.tone !== 'danger'}
                  size="sm"
                  onClick={() => settle(true)}
                >
                  {pending.confirmLabel ?? 'Confirm'}
                </Button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </ConfirmContext.Provider>
  );
}
