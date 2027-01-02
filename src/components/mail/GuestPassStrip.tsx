'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ShieldLockIcon } from '@/components/icons/PostalIcons';
import { Button } from '@/components/ui/primitives';

export const GuestPassStrip = React.memo(function GuestPassStrip({
  guestPassUrl,
  onCopyGuestCoupon,
}: {
  guestPassUrl: string;
  onCopyGuestCoupon: (url: string) => Promise<boolean> | boolean | void;
  onResetGuestDesk?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = useCallback(async () => {
    const result = await onCopyGuestCoupon(guestPassUrl);
    if (result !== false) {
      setCopied(true);
    }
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
        <Button
          variant={copied ? 'pine' : 'outline'}
          size="xs"
          className="guest-pass-action-btn"
          onClick={handleCopy}
          title="Copy your Private Desk link"
        >
          {copied ? 'Copied' : 'Copy Link'}
        </Button>

      </div>
    </div>
  );
});
