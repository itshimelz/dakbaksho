'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import '@/app/styles/letterbox-envelope.css';
import '@/app/styles/pull-to-refresh.css';
import { getCityById } from '@/lib/constants/cities';
import { FONT_MAP, INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import {
  canRecallLetter,
  formatRecalledRemaining,
  isDefaultAnonymousSenderName,
  isDestinationHidden,
  isOriginHidden,
} from '@/lib/postal/addressing';
import { pickPostcardVariant } from '@/lib/postal/postcard-variants';
import {
  computeTransitProgress,
  format1886ShortDate,
  formatRemainingMs,
  getInitials,
} from '@/lib/postal/transit';
import type { LetterRecord } from '@/types/postal';
import { ArrowUpRightIcon } from '@/components/icons/PostalIcons';
import { PostcardCancelWaves, PostcardEmblem } from '@/components/postal/PostcardEmblem';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { getPostmarkTiltDeg } from './LetterboxEnvelopeCard';

export const TransitEnvelopeCard = React.memo(function TransitEnvelopeCard({
  letter,
  mode,
  eraMs,
  onTrack,
  onRecall,
  isNew = false,
}: {
  letter: LetterRecord;
  mode: 'transit' | 'recalled';
  eraMs: number;
  onTrack?: (id: string) => void;
  onRecall?: (letter: LetterRecord) => void;
  isNew?: boolean;
}) {
  const originHidden = isOriginHidden(letter);
  const destHidden = isDestinationHidden(letter);
  const origin = getCityById(letter.senderCity);
  const dest = getCityById(letter.recipientCity);
  const waxCol = letter.waxColor || '#7A1F1F';
  const isIncoming = letter.direction === 'incoming';
  const initials =
    letter.senderType === 'ANONYMOUS' && isDefaultAnonymousSenderName(letter.senderName)
      ? 'AN'
      : getInitials(letter.senderName);
  const postmarkDate = format1886ShortDate(letter.sentAtMs);

  const theme = pickPostcardVariant(letter, 'transit');
  const isExpressLetter = letter.postage.toLowerCase().includes('express');
  const rubberText =
    mode === 'recalled'
      ? 'RECALLED'
      : isExpressLetter
        ? 'EXPRESS'
        : 'IN TRANSIT';

  const primaryName = isIncoming ? letter.senderName : letter.recipientName;
  const directionLabel = isIncoming ? 'From' : 'To';
  const originShort = origin.name.split(' (')[0];
  const destShort = dest.name.split(' (')[0];
  const postmarkCity = originHidden
    ? 'PRIVATE'
    : originShort.split(' ')[0].slice(0, 8);
  const postmarkShortDate = postmarkDate.replace(/\s+(\d{4})$/, '');
  const postmarkTiltDeg = getPostmarkTiltDeg(letter.id);

  const progress = computeTransitProgress(letter.sentAtMs, letter.arrivesAtMs, eraMs);
  const pct = progress.percent;
  const remMs = progress.remainingMs;
  const recallable =
    mode === 'transit' &&
    letter.direction === 'outgoing' &&
    Boolean(onRecall) &&
    canRecallLetter(letter.sentAtMs, Date.now(), letter.deliveryState);

  const paperMeta = PAPER_MAP[letter.paper];
  const inkHex = INK_MAP[letter.ink]?.hex ?? '#2B1F17';
  const letterFont = (FONT_MAP[letter.font] ?? FONT_MAP['font-literary']).cssFamily;
  const frameClass = letter.frame || 'frame-plain';
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const sealBandRef = useRef<HTMLDivElement | null>(null);
  const [flapApexY, setFlapApexY] = useState(92);

  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    const sealBand = sealBandRef.current;
    if (!surface || !sealBand) return;

    const measure = () => {
      const sRect = surface.getBoundingClientRect();
      const bRect = sealBand.getBoundingClientRect();
      if (sRect.height <= 0 || bRect.height <= 0) return;
      const sealCenterY = bRect.top - sRect.top + bRect.height / 2;
      const scaled = (sealCenterY / sRect.height) * 280;
      const clamped = Math.max(56, Math.min(180, Math.round(scaled * 10) / 10));
      setFlapApexY((prev) => (Math.abs(prev - clamped) < 0.5 ? prev : clamped));
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(surface);
    observer.observe(sealBand);
    return () => observer.disconnect();
  }, [mode, letter.id]);

  const routeLabel =
    originHidden && destHidden
      ? 'Origin hidden → Private destination'
      : originHidden
        ? `Origin hidden → ${destShort}`
        : destHidden
          ? `${originShort} → Private destination`
          : `${originShort} → ${destShort} · ${letter.distanceKm.toLocaleString()} km`;

  const statusDotColor =
    mode === 'recalled'
      ? 'rgba(43, 31, 23, 0.44)'
      : recallable
        ? '#8A5A12'
        : isIncoming
          ? '#254736'
          : waxCol;

  return (
    <article
      className={`lbe-envelope lbe-transit-card ${letter.paper} ${frameClass} is-sealed ${mode === 'recalled' ? 'is-recalled' : isIncoming ? 'is-incoming' : 'is-outgoing'}${isNew ? ' dakbaksho-card-enter' : ''}`}
      style={
        {
          '--letter-font': letterFont,
          '--lbe-ink-color': inkHex,
          '--lbe-paper-bg': paperMeta?.bgHex ?? '#F5EFE0',
          '--lbe-paper-gaslamp': paperMeta?.gaslampHex ?? '#E6D6B7',
          '--lbe-paper-tex': paperMeta ? `url('${paperMeta.textureUrl}')` : 'none',
          '--pc-postmark-tilt': `${postmarkTiltDeg}deg`,
        } as React.CSSProperties
      }
      data-opened="false"
      data-pc-theme={theme.id}
    >
      <div className="lbe-surface" ref={surfaceRef}>
        <svg
          className="lbe-folds"
          viewBox="0 0 440 280"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polygon points={`0,0 214,${flapApexY} 0,280`} className="lbe-wing" />
          <polygon points={`440,0 226,${flapApexY} 440,280`} className="lbe-wing" />
          <path
            d={`M 0,280 L 194,${flapApexY - 8} Q 220,${flapApexY - 20} 246,${flapApexY - 8} L 440,280 Z`}
            className="lbe-pocket"
          />
          <path
            d={`M 0,0 L 440,0 L 238,${flapApexY - 6} Q 220,${flapApexY + 6} 202,${flapApexY - 6} Z`}
            className="lbe-flap"
          />
          <line x1="0" y1="0" x2="214" y2={flapApexY} className="lbe-seam" />
          <line x1="440" y1="0" x2="226" y2={flapApexY} className="lbe-seam" />
          <path
            d={`M 0,280 L 194,${flapApexY - 8} Q 220,${flapApexY - 20} 246,${flapApexY - 8} L 440,280`}
            className="lbe-seam"
          />
          <path
            d={`M 0,0 L 202,${flapApexY - 6} Q 220,${flapApexY + 6} 238,${flapApexY - 6} L 440,0`}
            className="lbe-flap-seam"
          />
        </svg>

        <div className="lbe-flap-header">
          <div className="lbe-brand-col">
            <div className="lbe-header-row">
              <PostcardEmblem emblem={theme.emblem} />
              <span className="lbe-wordmark">{theme.headerLabel}</span>
            </div>
            <span
              className={`pc-rubber-stamp lbe-rubber-stamp tone-${mode === 'recalled' ? 'crimson' : theme.stampTone}`}
            >
              {rubberText}
            </span>
          </div>

          <div className="lbe-postage-col">
            <PostcardCancelWaves />
            <div className="postmark-circle lbe-postmark">
              <span>{postmarkCity}</span>
              <span>{postmarkShortDate}</span>
            </div>
            <div className="lbe-stamp-slot">
              <StampSvg stampId={letter.stamp} size={34} />
            </div>
          </div>
        </div>

        <div className="lbe-seal-band" ref={sealBandRef} aria-hidden="true">
          <div className="lbe-wax-intact">
            <WaxSealSvg sealId={letter.seal} initials={initials} size={42} color={waxCol} />
          </div>
        </div>

        <div className="lbe-pocket-body">
          <div className="lbe-eyebrow-row">
            <span className="lbe-direction">{directionLabel}</span>
            {mode === 'transit' ? (
              <span className={`lbe-transit-dir ${isIncoming ? 'is-incoming' : 'is-outgoing'}`}>
                {isIncoming ? (
                  <span className="lbe-dir-dot" aria-hidden="true" />
                ) : (
                  <ArrowUpRightIcon className="btn-svg-ico btn-ico-xs" />
                )}
                <span>{letter.carrier}</span>
              </span>
            ) : (
              <>
                <span className="lbe-meta-sep" aria-hidden="true">·</span>
                <span className="lbe-recalled-tag">Recalled</span>
              </>
            )}
            {letter.attachedTrack ? (
              <span
                className="env-music-pill lbe-music-pill"
                title={`Attached song: ${letter.attachedTrack.title} — ${letter.attachedTrack.artist}`}
                aria-label={`Includes song ${letter.attachedTrack.title}`}
              >
                ♪
              </span>
            ) : null}
          </div>

          <h3 className="lbe-primary-name">{primaryName}</h3>

          {mode === 'recalled' ? <div className="lbe-route">{routeLabel}</div> : null}
        </div>

        {mode === 'transit' ? (
          <div className="lbe-progress-box">
            <div className="lbe-progress-top">
              <span className="lbe-progress-pct-group">
                <span className="lbe-progress-pct">{pct}%</span>
                <span className="lbe-progress-route-sep" aria-hidden="true">·</span>
                <span className="lbe-progress-route">{routeLabel}</span>
              </span>
              <span className="lbe-progress-rem">{formatRemainingMs(remMs)}</span>
            </div>
            <div className="env-route-strip lbe-route-strip">
              <span className="env-route-node is-origin" aria-hidden="true" />
              <div className="transit-bar-track env-bar-track">
                <div
                  className={`transit-bar-fill transit-bar-animated ${isIncoming ? 'incoming' : 'outgoing'}`}
                  style={{ transform: `scaleX(${progress.ratio})` }}
                />
              </div>
              <span
                className={`env-route-marker${isIncoming ? ' is-incoming' : ''}`}
                style={{ left: `calc(5px + ${Math.max(0, Math.min(100, pct)) / 100} * (100% - 10px))` }}
                aria-hidden="true"
              />
              <span className="env-route-node is-dest" aria-hidden="true" />
            </div>
            <div className="lbe-progress-dates">
              <span>Posted {format1886ShortDate(letter.sentAtMs)}</span>
              <span>Due {format1886ShortDate(letter.arrivesAtMs)}</span>
            </div>
          </div>
        ) : null}

        <div className="lbe-footer lbe-transit-footer">
          <span
            className={`lbe-status${mode === 'recalled' ? ' is-opened' : recallable ? ' is-recallable' : ' is-opened'}`}
          >
            <span
              className="lbe-status-dot"
              style={{ backgroundColor: statusDotColor }}
              aria-hidden="true"
            />
            {mode === 'recalled'
              ? 'Recalled before transit'
              : recallable
                ? 'Queued · Recallable'
                : 'Sealed in transit'}
          </span>

          {mode === 'transit' ? (
            <div className="lbe-transit-actions">
              {recallable ? (
                <button
                  type="button"
                  className="lbe-action-btn is-recall"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRecall?.(letter);
                  }}
                >
                  Recall
                </button>
              ) : null}
              {!originHidden && !destHidden ? (
                <button
                  type="button"
                  className="lbe-action-btn"
                  aria-label="Track on Route Atlas"
                  onClick={(e) => {
                    e.stopPropagation();
                    onTrack?.(letter.id);
                  }}
                >
                  Track
                </button>
              ) : null}
            </div>
          ) : (
            <span className="lbe-duration">
              {formatRecalledRemaining(letter.sentAtMs, letter.recalledAtMs, eraMs)}
            </span>
          )}
        </div>

        <div className={`lbe-frame-overlay ${frameClass}`} aria-hidden="true" />
      </div>
    </article>
  );
});
