'use client';

import React from 'react';
import { getCityById } from '@/lib/constants/cities';
import {
  canRecallLetter,
  formatRecalledRemaining,
  isOriginHidden,
} from '@/lib/postal/addressing';
import { pickPostcardVariant } from '@/lib/postal/postcard-variants';
import {
  format1886ShortDate,
  formatDurationMs,
  formatRemainingMs,
  getInitials,
} from '@/lib/postal/transit';
import type { LetterRecord } from '@/types/postal';
import { ArrowUpRightIcon } from '@/components/icons/PostalIcons';
import { PostcardCancelWaves, PostcardEmblem } from '@/components/postal/PostcardEmblem';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';

export type EnvelopeCardMode = 'transit' | 'recalled' | 'letterbox' | 'keepsakes';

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
  const originHidden = isOriginHidden(letter);
  const origin = getCityById(letter.senderCity);
  const dest = getCityById(letter.recipientCity);
  const waxCol = letter.waxColor || '#7A1F1F';
  const clickable = mode === 'letterbox' || mode === 'keepsakes';
  const isOpened = mode === 'keepsakes' || (mode === 'letterbox' && !!letter.opened);
  const isIncoming = letter.direction === 'incoming';
  const initials =
    letter.senderType === 'ANONYMOUS' && letter.senderName === 'An Anonymous Correspondent'
      ? 'AN'
      : getInitials(letter.senderName);
  const postmarkDate =
    mode === 'transit' || mode === 'recalled'
      ? format1886ShortDate(letter.sentAtMs)
      : format1886ShortDate(letter.arrivesAtMs);

  const theme = pickPostcardVariant(letter, mode === 'recalled' ? 'transit' : mode);
  const isExpressLetter = letter.postage.toLowerCase().includes('express');
  const rubberText =
    mode === 'recalled'
      ? 'RECALLED'
      : mode === 'keepsakes'
        ? 'KEEPSAKE'
        : mode === 'transit'
          ? isExpressLetter
            ? 'EXPRESS'
            : 'IN TRANSIT'
          : isExpressLetter
            ? 'EXPRESS'
            : isOpened
              ? theme.rubberStamp
              : 'SEALED';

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
      className={`real-envelope postcard-card pc-theme-${theme.id} pc-paper-${letter.paper} pc-ink-${letter.ink}${clickable ? ' clickable' : ''}${isOpened ? ' opened' : ' sealed'}${mode === 'recalled' ? ' env-recalled' : mode === 'transit' ? (isIncoming ? ' env-incoming' : ' env-outgoing') : mode === 'letterbox' ? ' env-letterbox' : ' env-keepsake'}`}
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
      data-pc-theme={theme.id}
    >
      <div className="pc-top">
        <div className="pc-brand-col">
          <div className="pc-header-row">
            <PostcardEmblem emblem={theme.emblem} />
            <span className="pc-header-wordmark">{theme.headerLabel}</span>
          </div>
          <span
            className={`pc-rubber-stamp tone-${mode === 'recalled' ? 'crimson' : theme.stampTone}${
              rubberText === 'APPROVED' ? ' is-round' : ''
            }`}
          >
            {rubberText}
          </span>
        </div>

        <div className="pc-postage-col">
          <PostcardCancelWaves />
          <div className="postmark-circle pc-postmark">
            <span>{originHidden ? 'PRIVATE' : origin.name.split(' ')[0]}</span>
            <span>{postmarkDate}</span>
          </div>
          <div className="pc-stamp-slot">
            <StampSvg stampId={letter.stamp} size={36} />
          </div>
        </div>
      </div>

      <div className={`pc-body${theme.showDivider ? ' has-divider' : ''}`}>
        <div className="pc-left-meta">
          <div className="env-badge-row pc-badge-row">
            {mode === 'recalled' && (
              <span className="env-dir-pill recalled">
                <span>Recalled</span>
              </span>
            )}
            {mode === 'transit' && (
              <span className={`env-dir-pill ${isIncoming ? 'incoming' : 'outgoing'}`}>
                {isIncoming ? (
                  <>
                    <span className="env-dir-dot" aria-hidden="true" />
                    <span>Receiving</span>
                  </>
                ) : (
                  <>
                    <ArrowUpRightIcon className="btn-svg-ico btn-ico-xs" />
                    <span>Sending</span>
                  </>
                )}
              </span>
            )}
            <span className="envelope-mode-badge">{letter.carrier}</span>
          </div>
          <div className="pc-mini-origin">
            {originHidden
              ? 'Origin hidden · Anonymous'
              : `${origin.name.split(' (')[0]} · ${origin.postCode}`}
          </div>
        </div>

        <div className="pc-address-lines">
          <h3 className="envelope-address pc-address-title">{primaryName}</h3>
          <div className="envelope-route pc-route-line">
            {originHidden
              ? `Origin hidden → ${dest.name.split(' (')[0]}`
              : `${origin.name.split(' (')[0]} → ${dest.name.split(' (')[0]} · ${letter.distanceKm.toLocaleString()} km`}
          </div>
        </div>
      </div>

      {mode === 'transit' && (
        <div className="transit-progress-wrap pc-progress-wrap">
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

      <div className="env-footer-strip pc-footer-strip">
        <div className="pc-seal-inline">
          {isOpened ? (
            <div className="stage-wax-halves pc-wax-halves" aria-hidden="true">
              <div className="wax-half wax-half-left">
                <WaxSealSvg sealId={letter.seal} initials={initials} size={24} color={waxCol} />
              </div>
              <div className="wax-half wax-half-right">
                <WaxSealSvg sealId={letter.seal} initials={initials} size={24} color={waxCol} />
              </div>
            </div>
          ) : (
            <WaxSealSvg sealId={letter.seal} initials={initials} size={24} color={waxCol} />
          )}
          {mode === 'recalled' && (
            <span className="seal-status-text">Recalled before transit</span>
          )}
          {mode === 'transit' && (
            <span className="seal-status-text">
              {recallable ? 'Queued · Recallable' : 'Wax Seal Locked'}
            </span>
          )}
          {mode === 'recalled' && (
          <span className="env-footer-meta">
            {formatRecalledRemaining(letter.sentAtMs, letter.recalledAtMs, eraMs)}
          </span>
        )}
        {mode === 'letterbox' && (
            <span className={`seal-status-text${isOpened ? ' unsealed' : ''}`}>
              {isOpened ? 'Opened · Read again' : 'Break seal & open'}
            </span>
          )}
          {mode === 'keepsakes' && (
            <span className="seal-status-text unsealed">In Keepsakes</span>
          )}
        </div>

        {mode === 'transit' && (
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
            {!originHidden && (
              <button
                type="button"
                className="env-track-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onTrack?.(letter.id);
                }}
              >
                Track on Route Atlas
              </button>
            )}
          </div>
        )}
        {mode === 'recalled' && (
          <span className="env-footer-meta">
            {formatRecalledRemaining(letter.sentAtMs, letter.recalledAtMs, eraMs)}
          </span>
        )}
        {mode === 'letterbox' && (
          <span className="env-footer-meta">{formatDurationMs(letter.arrivesAtMs - letter.sentAtMs)}</span>
        )}
        {mode === 'keepsakes' && (
          <span className="env-footer-meta">{format1886ShortDate(letter.sentAtMs)}</span>
        )}
      </div>
    </article>
  );
});
