'use client';

import React from 'react';

export const GuestPassStrip = React.memo(function GuestPassStrip({
  guestPassUrl,
  onCopyGuestCoupon,
  onResetGuestDesk,
}: {
  guestPassUrl: string;
  onCopyGuestCoupon: (url: string) => void;
  onResetGuestDesk?: () => void;
}) {
  return (
    <div className="guest-pass-strip">
      <span className="guest-pass-strip-text">
        Private Desk · One link for all sent letters &amp; replies
      </span>
      <div className="guest-pass-strip-actions">
        <button
          type="button"
          className="env-track-btn"
          onClick={() => onCopyGuestCoupon(guestPassUrl)}
        >
          Copy Desk Link
        </button>
        {onResetGuestDesk && (
          <button
            type="button"
            className="env-track-btn"
            onClick={onResetGuestDesk}
          >
            New Desk
          </button>
        )}
      </div>
    </div>
  );
});
