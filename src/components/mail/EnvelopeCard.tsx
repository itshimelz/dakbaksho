'use client';

import React from 'react';
import { getCityById } from '@/lib/constants/cities';
import { canRecallLetter } from '@/lib/postal/addressing';
import {
  format1886ShortDate,
  formatDurationMs,
  formatRemainingMs,
  getInitials,
} from '@/lib/postal/transit';
import type { LetterRecord } from '@/types/postal';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';

export type EnvelopeCardMode = 'transit' | 'letterbox' | 'keepsakes';

export const EnvelopeCard = React.memo(function EnvelopeCard({
  letter,
  mode,
  eraMs,
  onOpen,
  onTrack,
  onRecall,
}: {
  letter: LetterRecord;
  mode: EnvelopeCardMode;
  eraMs: number;
  onOpen?: (id: string) => void;
  onTrack?: (id: string) => void;
  onRecall?: (letter: LetterRecord) => void;
}) {
  const origin = getCityById(letter.senderCity);
  const dest = getCityById(letter.recipientCity);
  const waxCol = letter.waxColor || '#7A1F1F';
  const clickable = mode !== 'transit';
  const isOpened = mode === 'keepsakes' || (mode === 'letterbox' && !!letter.opened);
  const isIncoming = letter.direction === 'incoming';
  const initials =
    letter.senderType === 'ANONYMOUS' && letter.senderName === 'An Anonymous Correspondent'
      ? 'AN'
      : getInitials(letter.senderName);
  const postmarkDate =
    mode === 'transit' ? format1886ShortDate(letter.sentAtMs) : format1886ShortDate(letter.arrivesAtMs);

  const primaryName = isIncoming
    ? `From: ${letter.senderName}`
    : `To: ${letter.recipientName}`;

  const totalSpan = Math.max(1, letter.arrivesAtMs - letter.sentAtMs);
  const elapsed = Math.max(0, eraMs - letter.sentAtMs);
  const pct = Math.min(99, Math.max(2, Math.round((elapsed / totalSpan) * 100)));
  const remMs = letter.arrivesAtMs - eraMs;
  const recallable =
    mode === 'transit' &&
    letter.direction === 'outgoing' &&
    Boolean(onRecall) &&
    canRecallLetter(letter.sentAtMs, Date.now(), letter.deliveryState);

  const handleActivate = () => {
    if (clickable && onOpen) onOpen(letter.id);
  };

  return (
    <article
      className={`real-envelope ${letter.paper || 'stock-cream'}${clickable ? ' clickable' : ''}${isOpened ? ' opened' : ' sealed'}${mode === 'transit' ? (isIncoming ? ' env-incoming' : ' env-outgoing') : mode === 'letterbox' ? ' env-letterbox' : ' env-keepsake'}`}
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
      data-opened={isOpened ? 'true' : 'false'}
    >
      <div className="env-flap-header">
        <svg className="env-flap-svg" viewBox="0 0 360 68" preserveAspectRatio="none" aria-hidden="true">
          {isOpened ? (
            <>
              <polygon points="0,0 360,0 180,58" fill="#E8D9B8" stroke="#241C18" strokeWidth="1.5" />
              <line x1="0" y1="0" x2="180" y2="58" stroke="#241C18" strokeWidth="1" opacity="0.35" />
              <line x1="360" y1="0" x2="180" y2="58" stroke="#241C18" strokeWidth="1" opacity="0.35" />
            </>
          ) : (
            <polygon points="0,0 360,0 180,66" fill="#DAC8A4" stroke="#241C18" strokeWidth="1.5" />
          )}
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
        <div className={`env-flap-seal${isOpened ? ' seal-broken' : ''}`}>
          {isOpened ? (
            <div className="stage-wax-halves env-card-wax-halves" aria-hidden="true">
              <div className="wax-half wax-half-left">
                <WaxSealSvg sealId={letter.seal} initials={initials} size={38} color={waxCol} />
              </div>
              <div className="wax-half wax-half-right">
                <WaxSealSvg sealId={letter.seal} initials={initials} size={38} color={waxCol} />
              </div>
            </div>
          ) : (
            <WaxSealSvg sealId={letter.seal} initials={initials} size={38} color={waxCol} />
          )}
        </div>
      </div>

      <div className="env-body">
        <div className="env-address-block">
          <div className="env-badge-row">
            {mode === 'transit' && (
              <span className={`env-dir-pill ${isIncoming ? 'incoming' : 'outgoing'}`}>
                {isIncoming ? (
                  <>
                    <span className="env-dir-dot" aria-hidden="true" />
                    <span>Receiving</span>
                  </>
                ) : (
                  <>
                    <span aria-hidden="true">&#8599;</span>
                    <span>Sending</span>
                  </>
                )}
              </span>
            )}
            <span className="envelope-mode-badge">{letter.carrier}</span>
          </div>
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
              <div
                className={`transit-bar-fill transit-bar-animated ${isIncoming ? 'incoming' : 'outgoing'}`}
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})` }}
              />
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
            <span className="seal-status-text">
              {recallable ? 'Queued · Recallable' : 'Wax Seal Locked'}
            </span>
            <div className="env-footer-actions">
              {recallable && (
                <button
                  type="button"
                  className="env-track-btn env-recall-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRecall?.(letter);
                  }}
                >
                  Recall
                </button>
              )}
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
            </div>
          </>
        )}
        {mode === 'letterbox' && (
          <>
            <span className={`seal-status-text${isOpened ? ' unsealed' : ''}`}>
              {isOpened ? 'Unsealed · Read Again' : 'Break Wax Seal & Open'}
            </span>
            <span className="env-footer-meta">{formatDurationMs(letter.arrivesAtMs - letter.sentAtMs)}</span>
          </>
        )}
        {mode === 'keepsakes' && (
          <>
            <span className="seal-status-text unsealed">Keepsake Ribbon · Re-Read</span>
            <span className="env-footer-meta">{format1886ShortDate(letter.sentAtMs)}</span>
          </>
        )}
      </div>
    </article>
  );
});