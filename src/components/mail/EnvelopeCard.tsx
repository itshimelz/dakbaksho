'use client';

import React from 'react';
import { buildReplyCouponUrl } from '@/lib/postal/guest-coupons';
import { getCityById } from '@/lib/constants/cities';
import { FONT_MAP } from '@/lib/constants/stationery';
import { ContactCheckIcon, ContactPendingIcon } from '@/components/icons/PostalIcons';
import {
  canRecallLetter,
  formatRecalledRemaining,
  isDestinationHidden,
  isOriginHidden,
} from '@/lib/postal/addressing';
import { pickPostcardVariant } from '@/lib/postal/postcard-variants';
import {
  computeTransitProgress,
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
export type EnvelopeContactState = 'none' | 'can_request' | 'pending' | 'connected';

export const EnvelopeCard = React.memo(function EnvelopeCard({
  letter,
  mode,
  eraMs,
  contactState,
  onOpen,
  onTrack,
  onRecall,
  onCopyReplyLink,
  onOpenLetterbox,
  isNew = false,
}: {
  letter: LetterRecord;
  mode: EnvelopeCardMode;
  eraMs: number;
  contactState?: EnvelopeContactState;
  onOpen?: (id: string) => void;
  onTrack?: (id: string) => void;
  onRecall?: (letter: LetterRecord) => void;
  onCopyReplyLink?: (url: string) => void;
  onOpenLetterbox?: () => void;
  isNew?: boolean;
}) {
  const originHidden = isOriginHidden(letter);
  const destHidden = isDestinationHidden(letter);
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
  const isCouponLetter = Boolean(letter.replyCoupon);
  const couponArrived = isCouponLetter && letter.arrivesAtMs <= eraMs;
  const rubberText =
    mode === 'recalled'
      ? 'RECALLED'
      : mode === 'keepsakes'
        ? 'KEEPSAKE'
        : mode === 'transit'
          ? couponArrived
            ? 'DELIVERED'
            : isExpressLetter
              ? 'EXPRESS'
              : 'IN TRANSIT'
          : isExpressLetter
            ? 'EXPRESS'
            : isOpened
              ? theme.rubberStamp
              : 'SEALED';

  const primaryName = isIncoming ? letter.senderName : letter.recipientName;
  const directionLabel = isIncoming ? 'From' : 'To';
  const originShort = origin.name.split(' (')[0];
  const destShort = dest.name.split(' (')[0];
  const postmarkCity = originHidden
    ? 'PRIVATE'
    : originShort.split(' ')[0].slice(0, 8);
  const postmarkShortDate = postmarkDate.replace(/\s+(\d{4})$/, '');

  const progress = computeTransitProgress(letter.sentAtMs, letter.arrivesAtMs, eraMs);
  const pct = progress.percent;
  const remMs = progress.remainingMs;
  const recallable =
    mode === 'transit' &&
    !isCouponLetter &&
    letter.direction === 'outgoing' &&
    Boolean(onRecall) &&
    canRecallLetter(letter.sentAtMs, Date.now(), letter.deliveryState);

  const handleActivate = () => {
    if (clickable && onOpen) onOpen(letter.id);
  };

  return (
    <article
      className={`real-envelope postcard-card pc-theme-${theme.id} pc-paper-${letter.paper} pc-ink-${letter.ink}${clickable ? ' clickable' : ''}${isOpened ? ' opened' : ' sealed'}${mode === 'recalled' ? ' env-recalled' : mode === 'transit' ? (isIncoming ? ' env-incoming' : ' env-outgoing') : mode === 'letterbox' ? ' env-letterbox' : ' env-keepsake'}${isNew ? ' dakbaksho-card-enter' : ''}`}
      style={{ '--letter-font': (FONT_MAP[letter.font] ?? FONT_MAP['font-literary']).cssFamily } as React.CSSProperties}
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
      {(mode === 'letterbox' || mode === 'keepsakes') && (
        <svg
          className={`env-fold-backdrop${isOpened ? ' is-opened' : ' is-sealed'}`}
          viewBox="0 0 440 240"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polygon points="0,0 156,96 0,240" className="env-backdrop-wing" />
          <polygon points="440,0 284,96 440,240" className="env-backdrop-wing" />
          <path
            d="M 0,240 L 180,152 Q 220,136 260,152 L 440,240 Z"
            className="env-backdrop-bottom"
          />
          <line x1="0" y1="0" x2="156" y2="96" className="env-backdrop-seam" />
          <line x1="440" y1="0" x2="284" y2="96" className="env-backdrop-seam" />
          <path
            d="M 0,240 L 180,152 Q 220,136 260,152 L 440,240"
            className="env-backdrop-seam"
          />
          {!isOpened ? (
            <>
              <path
                d="M 0,0 L 440,0 L 236,78 Q 220,88 204,78 Z"
                className="env-backdrop-flap"
              />
              <path
                d="M 0,0 L 204,78 Q 220,88 236,78 L 440,0"
                className="env-backdrop-flap-edge"
              />
            </>
          ) : (
            <>
              <path
                d="M 0,0 L 440,0 L 440,22 L 414,29 L 388,19 L 358,31 L 328,20 L 296,33 L 266,22 L 238,35 L 214,21 L 184,34 L 156,22 L 126,31 L 94,19 L 64,30 L 32,21 L 0,28 Z"
                className="env-backdrop-rip-liner"
              />
              <path
                d="M 0,28 L 32,21 L 64,30 L 94,19 L 126,31 L 156,22 L 184,34 L 214,21 L 238,35 L 266,22 L 296,33 L 328,20 L 358,31 L 388,19 L 414,29 L 440,22"
                className="env-backdrop-rip-edge"
              />
              <path
                d="M 0,29 L 32,22 L 64,31 L 94,20 L 126,32 L 156,23 L 184,35 L 214,22 L 238,36 L 266,23 L 296,34 L 328,21 L 358,32 L 388,20 L 414,30 L 440,23"
                className="env-backdrop-rip-highlight"
              />
            </>
          )}
        </svg>
      )}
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
            <span>{postmarkCity}</span>
            <span>{postmarkShortDate}</span>
          </div>
          <div className="pc-stamp-slot">
            <StampSvg stampId={letter.stamp} size={34} />
          </div>
        </div>
      </div>

      <div className="pc-body env-card-body-clean">
        <div className="env-person-block">
          <div className="env-eyebrow-row">
            <span className="env-person-label">{directionLabel}</span>
            {mode === 'transit' && (
              <span className={`env-meta-inline ${isIncoming ? 'is-incoming' : 'is-outgoing'}`}>
                {isIncoming ? (
                  <span className="env-dir-dot" aria-hidden="true" />
                ) : (
                  <ArrowUpRightIcon className="btn-svg-ico btn-ico-xs" />
                )}
                <span>{letter.carrier}</span>
              </span>
            )}
            {mode === 'recalled' && (
              <span className="env-meta-inline is-recalled">
                <span className="env-meta-sep" aria-hidden="true">·</span>
                <span>Recalled</span>
              </span>
            )}
            {(mode === 'letterbox' || mode === 'keepsakes') && (
              <span className="env-meta-inline">
                <span className="env-meta-sep" aria-hidden="true">·</span>
                <span>{letter.carrier}</span>
              </span>
            )}
            {letter.attachedTrack && (
              <span
                className="env-music-pill"
                title={`Attached song: ${letter.attachedTrack.title} — ${letter.attachedTrack.artist}`}
                aria-label={`Includes song ${letter.attachedTrack.title}`}
              >
                ♪
              </span>
            )}
            {(mode === 'letterbox' || mode === 'keepsakes') &&
              isIncoming &&
              (contactState === 'connected' || contactState === 'pending') && (
                <span
                  className={`env-contact-pill ${contactState === 'connected' ? 'is-connected' : 'is-pending'}`}
                  title={contactState === 'connected' ? 'In contacts' : 'Contact request sent'}
                  aria-label={contactState === 'connected' ? 'In contacts' : 'Contact request sent'}
                  role="img"
                >
                  {contactState === 'connected' ? (
                    <ContactCheckIcon className="env-contact-ico" />
                  ) : (
                    <ContactPendingIcon className="env-contact-ico" />
                  )}
                </span>
              )}
          </div>
          <h3 className="envelope-address pc-address-title env-primary-name">{primaryName}</h3>
          <div className="envelope-route pc-route-line env-route-clean">
            {originHidden && destHidden
              ? 'Origin hidden → Private destination'
              : originHidden
                ? `Origin hidden → ${destShort}`
                : destHidden
                  ? `${originShort} → Private destination`
                  : `${originShort} → ${destShort} · ${letter.distanceKm.toLocaleString()} km`}
          </div>
        </div>
      </div>

      {mode === 'transit' && (
        <div className="transit-progress-wrap pc-progress-wrap env-progress-clean">
          <div className="env-progress-top">
            <span className="env-progress-pct">{pct}%</span>
            <span className="env-progress-rem">
              {couponArrived ? 'Delivered · Check replies' : formatRemainingMs(remMs)}
            </span>
          </div>
          <div className="transit-bar-track env-bar-track">
            <div
              className={`transit-bar-fill transit-bar-animated ${isIncoming ? 'incoming' : 'outgoing'}`}
              style={{ transform: `scaleX(${progress.ratio})` }}
            />
          </div>
          <div className="env-progress-dates">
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
                <WaxSealSvg sealId={letter.seal} initials={initials} size={22} color={waxCol} />
              </div>
              <div className="wax-half wax-half-right">
                <WaxSealSvg sealId={letter.seal} initials={initials} size={22} color={waxCol} />
              </div>
            </div>
          ) : (
            <WaxSealSvg sealId={letter.seal} initials={initials} size={22} color={waxCol} />
          )}
          {mode === 'recalled' && (
            <span className="seal-status-text env-seal-quiet">Recalled before transit</span>
          )}
          {mode === 'transit' && (
            <span className={`seal-status-text env-seal-quiet${recallable ? ' is-recallable' : ''}`}>
              {isCouponLetter
                ? couponArrived
                  ? 'Delivered · Check Letterbox'
                  : 'Private desk · Sealed in transit'
                : recallable
                  ? 'Queued · Recallable'
                  : 'Sealed in transit'}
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
            {isCouponLetter && letter.replyCoupon ? (
              <>
                {couponArrived && onOpenLetterbox ? (
                  <button
                    type="button"
                    className="env-track-btn env-coupon-open-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenLetterbox();
                    }}
                  >
                    Letterbox
                  </button>
                ) : (
                  onCopyReplyLink && (
                    <button
                      type="button"
                      className="env-track-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyReplyLink(buildReplyCouponUrl(letter.replyCoupon!));
                      }}
                    >
                      Desk Link
                    </button>
                  )
                )}
              </>
            ) : (
              <>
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
                {!originHidden && !destHidden && (
                  <button
                    type="button"
                    className="env-track-btn"
                    aria-label="Track on Route Atlas"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTrack?.(letter.id);
                    }}
                  >
                    Track
                  </button>
                )}
              </>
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
