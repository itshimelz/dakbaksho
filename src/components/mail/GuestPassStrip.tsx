'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckIcon, CopyIcon, ShieldLockIcon } from '@/components/icons/PostalIcons';

export const GuestPassStrip = React.memo(function GuestPassStrip({
  guestPassUrl,
  onCopyGuestCoupon,
  onResetGuestDesk,
}: {
  guestPassUrl: string;
  onCopyGuestCoupon: (url: string) => void;
  onResetGuestDesk?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = useCallback(() => {
    onCopyGuestCoupon(guestPassUrl);
    setCopied(true);
  }, [guestPassUrl, onCopyGuestCoupon]);

  return (
    <div className="guest-pass-strip" role="region" aria-label="Private Desk">
      <div className="guest-pass-strip-meta">
        <span className="guest-pass-strip-icon" aria-hidden="true">
          <ShieldLockIcon className="btn-svg-ico btn-ico-xs" />
        </span>
        <span className="guest-pass-strip-title">Private Desk</span>
        <span className="guest-pass-strip-sep" aria-hidden="true">
          ·
        </span>
        <span className="guest-pass-strip-sub">
          One link for all sent letters &amp; replies
        </span>
      </div>
      <div className="guest-pass-strip-actions">
        <button
          type="button"
          className={`guest-pass-btn primary${copied ? ' copied' : ''}`}
          onClick={handleCopy}
          title="Copy your Private Desk link"
        >
          {copied ? (
            <CheckIcon className="btn-svg-ico btn-ico-xs" />
          ) : (
            <CopyIcon className="btn-svg-ico btn-ico-xs" />
          )}
          <span>{copied ? 'Copied' : 'Copy Link'}</span>
        </button>
        {onResetGuestDesk && (
          <button
            type="button"
            className="guest-pass-btn secondary"
            onClick={onResetGuestDesk}
            title="Start a new Private Desk"
            aria-label="Start a new Private Desk"
          >
            <span className="guest-pass-label-full">New Desk</span>
            <span className="guest-pass-label-short">New</span>
          </button>
        )}
      </div>
    </div>
  );
});
