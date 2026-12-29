'use client';

import React from 'react';
import { SealedLedgerBackdrop } from '@/components/share/SealedLedgerBackdrop';

interface SealedErrorViewProps {
  variant: 'revoked' | 'missing' | 'claimed' | 'frozen' | 'error';
  message?: string;
  onRetry?: () => void;
}

const COPY_BY_VARIANT: Record<
  SealedErrorViewProps['variant'],
  { title: string; defaultMessage?: string }
> = {
  revoked: {
    title: 'Link Withdrawn',
  },
  missing: {
    title: 'Not Found',
  },
  claimed: {
    title: 'Private Letter Claimed',
    defaultMessage:
      'This 1-to-1 sealed letter has already been opened by its intended recipient.',
  },
  frozen: {
    title: 'Link Temporarily Paused',
    defaultMessage:
      'Unusual traffic was detected on this private 1-to-1 link. It has been paused to protect both sender and recipient.',
  },
  error: {
    title: 'Unable to Open',
  },
};

export function SealedErrorView({ variant, message, onRetry }: SealedErrorViewProps) {
  const copy = COPY_BY_VARIANT[variant];
  const body = message ?? copy.defaultMessage;

  return (
    <main className="sealed-stage">
      <SealedLedgerBackdrop />
      <div className="sealed-empty-card" role={variant === 'error' ? 'alert' : undefined}>
        <h1 className="sealed-empty-title">{copy.title}</h1>
        {body ? <p className="sealed-empty-body">{body}</p> : null}
        <div className="sealed-actions-bar">
          {onRetry ? (
            <button type="button" className="sealed-action-btn primary" onClick={onRetry}>
              Try Again
            </button>
          ) : null}
          <a href="/" className="sealed-action-btn secondary">
            Visit Dakbaksho
          </a>
        </div>
      </div>
    </main>
  );
}
