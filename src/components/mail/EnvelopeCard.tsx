'use client';

import React from 'react';
import { getCityById } from '@/lib/constants/cities';
import {
  format1886ShortDate,
  formatDurationHours,
  formatRemainingMs,
  getInitials,
} from '@/lib/postal/transit';
import type { LetterRecord } from '@/types/postal';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';

export type EnvelopeCardMode = 'transit' | 'letterbox' | 'keepsakes';

export function EnvelopeCard({
  letter,
  mode,
  eraMs,
  onOpen,
  onTrack,
}: {
  letter: LetterRecord;
  mode: EnvelopeCardMode;
  eraMs: number;
  onOpen?: (id: string) => void;
  onTrack?: (id: string) => void;
}) {
  const origin = getCityById(letter.senderCity);
  const dest = getCityById(letter.recipientCity);
  const waxCol = letter.waxColor || '#7A1F1F';
  const clickable = mode !== 'transit';
  const postmarkDate =
    mode === 'transit' ? format1886ShortDate(letter.sentAtMs) : format1886ShortDate(letter.arrivesAtMs);

  const primaryName =
    mode === 'transit'
      ? `To: ${letter.recipientName}`
      : letter.direction === 'outgoing'
        ? `To: ${letter.recipientName}`
        : `From: ${letter.senderName}`;

  const totalSpan = Math.max(1, letter.arrivesAtMs - letter.sentAtMs);
  const elapsed = Math.max(0, eraMs - letter.sentAtMs);
  const pct = Math.min(99, Math.max(2, Math.round((elapsed / totalSpan) * 100)));
  const remMs = letter.arrivesAtMs - eraMs;

  const handleActivate = () => {
    if (clickable && onOpen) onOpen(letter.id);
  };

  return (
    <article
      className={`real-envelope ${letter.paper || 'stock-cream'}${clickable ? ' clickable' : ''}`}
      tabIndex={clickable ? 0 : undefined}
      role={clickable ? 'button' : undefined}
      onClick={clickable ? handleActivate : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleActivate();
              }
            }
          : undefined
      }
    >
      <div className="env-flap-header">
        <svg className="env-flap-svg" viewBox="0 0 360 68" preserveAspectRatio="none" aria-hidden="true">
          <polygon points="0,0 360,0 180,66" fill="#DAC8A4" stroke="#241C18" strokeWidth="1.5" />
        </svg>
        <div className="env-postmark-corner">
          <div className="postmark-circle">
            <span>{origin.name.split(' ')[0]}</span>
            <span>{postmarkDate}</span>
          </div>
        </div>
        <div className="env-stamp-corner">
          <StampSvg stampId={letter.stamp} size={38} />
        </div>
        <div className="env-flap-seal">
          <WaxSealSvg sealId={letter.seal} initials={getInitials(letter.senderName)} size={38} color={waxCol} />
        </div>
      </div>

      <div className="env-body">
        <div className="env-address-block">
          <span className="envelope-mode-badge">{letter.carrier}</span>
          <h3 className="envelope-address">{primaryName}</h3>
          <div className="envelope-route">
            {origin.name} → {dest.name} ({letter.distanceKm.toLocaleString()} km)
          </div>
        </div>

        {mode === 'transit' && (
          <div className="transit-progress-wrap">
            <div className="transit-stats">
              <span>{pct}% of journey</span>
              <span>{formatRemainingMs(remMs)}</span>
            </div>
            <div className="transit-bar-track">
              <div className="transit-bar-fill" style={{ width: `${pct}%` }} />
            </div>
            <div className="transit-stats">
              <span>Posted {format1886ShortDate(letter.sentAtMs)}</span>
              <span>Due {format1886ShortDate(letter.arrivesAtMs)}</span>
            </div>
          </div>
        )}
      </div>

      <div className="env-footer-strip">
        {mode === 'transit' && (
          <>
            <span className="seal-status-text">Wax Seal Locked</span>
            <button
              type="button"
              className="env-track-btn"
              onClick={(e) => {
                e.stopPropagation();
                onTrack?.(letter.id);
              }}
            >
              Track on Map
            </button>
          </>
        )}
        {mode === 'letterbox' && (
          <>
            <span className="seal-status-text">
              {letter.opened ? 'Unsealed · Read Again' : 'Break Wax Seal & Open'}
            </span>
            <span>{formatDurationHours(letter.totalHours)}</span>
          </>
        )}
        {mode === 'keepsakes' && (
          <>
            <span style={{ color: 'var(--ink-secondary)' }}>Keepsake Ribbon · Re-Read</span>
            <span>{format1886ShortDate(letter.sentAtMs)}</span>
          </>
        )}
      </div>
    </article>
  );
}