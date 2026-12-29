'use client';

import React, { useId } from 'react';
import { PostcardEmblem } from '@/components/postal/PostcardEmblem';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { SealedCountdown } from '@/components/share/SealedCountdown';
import type { EnvelopePhase, ViewerStage } from '@/components/share/useSealedLinkState';
import { FormattedLetterText } from '@/components/ui/FormattedLetterText';
import { FONT_MAP, INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import { POSTCARD_THEMES } from '@/lib/postal/postcard-variants';
import type { PublicSealedLinkPayload } from '@/lib/postal/shared-link-types';

interface SealedEnvelopeStageProps {
  payload: PublicSealedLinkPayload;
  stage: Exclude<ViewerStage, 'OPENED'>;
  envelopePhase: EnvelopePhase;
  remainingMs: number;
  senderCityLabel: string;
  senderAddressBadge: string | null;
  senderInitials: string;
  displayDate: string;
  errorMsg: string | null;
  onBreakSeal: () => void;
}

export function SealedEnvelopeStage({
  payload,
  stage,
  envelopePhase,
  remainingMs,
  senderCityLabel,
  senderAddressBadge,
  senderInitials,
  displayDate,
  errorMsg,
  onBreakSeal,
}: SealedEnvelopeStageProps) {
  const patternUid = useId().replace(/:/g, '');
  const linerPatternId = `sealed-flap-liner-${patternUid}`;
  const isLocked = stage === 'LOCKED_COUNTDOWN';
  const isOpening = stage === 'OPENING';
  const sealBroken = isOpening && envelopePhase !== 'idle';
  const flapOpen =
    isOpening && (envelopePhase === 'flap' || envelopePhase === 'slide' || envelopePhase === 'unfold');
  const letterRising = isOpening && (envelopePhase === 'slide' || envelopePhase === 'unfold');
  const letterUnfolding = isOpening && envelopePhase === 'unfold';

  const paperClass = payload.stationery.paper || 'stock-cream';
  const frameClass = payload.stationery.frame || 'frame-classic';
  const inkClass = payload.stationery.ink || 'ink-sepia';
  const fontClass = payload.stationery.font || 'font-literary';
  const sealColor = payload.stationery.waxColor || '#7A1F1F';
  const paperMeta = PAPER_MAP[paperClass];
  const inkHex = INK_MAP[inkClass]?.hex ?? '#2B1F17';
  const theme =
    (payload.stationery.postcardVariant &&
      POSTCARD_THEMES[payload.stationery.postcardVariant]) ||
    (frameClass === 'frame-airmail'
      ? POSTCARD_THEMES['airmail-frame']
      : POSTCARD_THEMES['ivory-post']);

  const wrapClass = [
    'stage-envelope-wrap',
    `pc-paper-${paperClass}`,
    `pc-ink-${inkClass}`,
    paperClass,
    frameClass,
    inkClass,
    fontClass,
    isLocked ? 'is-locked' : '',
    sealBroken ? 'seal-broken' : '',
    flapOpen ? 'flap-open' : '',
    letterRising ? 'letter-rising' : '',
    letterUnfolding ? 'letter-unfolding' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const slipClass = ['stage-letter-slip', paperClass, inkClass, fontClass].join(' ');
  const showUnlockedPreview = !isLocked && Boolean(payload.salutation || payload.bodyText);
  const promptLabel = isLocked
    ? 'Locked'
    : isOpening
      ? envelopePhase === 'slide' || envelopePhase === 'unfold'
        ? 'Opening…'
        : 'Breaking seal…'
      : payload.alreadyOpened
        ? 'Tap to view again'
        : 'Tap to open';

  return (
    <div className={`sealed-unseal-scope${isOpening ? ' is-opening' : ''}`}>
      <div className="sealed-unseal-header">
        <div className="sealed-envelope-label">From the desk of</div>
        <h1 className="sealed-unseal-title">{payload.senderDisplayName}</h1>
        <p className="sealed-unseal-meta">
          {senderAddressBadge ? <span>{senderAddressBadge} · </span> : null}
          <span>{senderCityLabel} · {displayDate}</span>
        </p>
        {!isLocked && payload.alreadyOpened ? (
          <div className="sealed-already-opened-pill">Opened earlier</div>
        ) : null}
      </div>

      <div
        className={wrapClass}
        style={
          {
            '--letter-font': (FONT_MAP[payload.stationery.font] ?? FONT_MAP['font-literary']).cssFamily,
            '--sealed-ink-color': inkHex,
            '--sealed-paper-bg': paperMeta?.bgHex ?? '#F5EFE0',
            '--sealed-paper-tex': paperMeta ? `url('${paperMeta.textureUrl}')` : 'none',
          } as React.CSSProperties
        }
      >
        <div className={`stage-env-back pc-paper-${paperClass}`} aria-hidden="true">
          <div className="stage-env-liner" />
        </div>

        <div className={slipClass} aria-hidden="true">
          <div className="slip-upper-panel">
            <div className="slip-header-rule">
              <span className="slip-origin-place">{senderCityLabel}</span>
              <span className="slip-origin-line">{displayDate}</span>
            </div>
            {showUnlockedPreview ? (
              <>
                {payload.salutation ? (
                  <div className="slip-salutation">
                    <FormattedLetterText text={payload.salutation} />
                  </div>
                ) : null}
                {payload.bodyText ? (
                  <div className="slip-excerpt">
                    <FormattedLetterText text={payload.bodyText} />
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <div className="slip-placeholder-line is-short" />
                <div className="slip-placeholder-line" />
                <div className="slip-placeholder-line is-mid" />
                <div className="slip-placeholder-line" />
              </>
            )}
            <div className="slip-crease-fade" />
            <div className="slip-crease-line" />
          </div>
          <div className="slip-lower-panel">
            <div className="slip-lower-seal">
              <WaxSealSvg
                sealId={payload.stationery.seal}
                initials={senderInitials}
                size={28}
                color={sealColor}
              />
            </div>
            <div className="slip-signoff">
              {showUnlockedPreview && payload.closing ? (
                <span className="slip-closing">
                  <FormattedLetterText text={payload.closing} />
                </span>
              ) : null}
              <span className="slip-signature">{payload.senderDisplayName}</span>
            </div>
          </div>
        </div>

        <div className={`stage-env-pocket pc-paper-${paperClass} pc-ink-${inkClass}`} aria-hidden="true">
          <svg
            className="stage-env-pocket-svg"
            viewBox="0 0 440 268"
            preserveAspectRatio="none"
          >
            <polygon points="0,0 214,126 0,268" className="stage-env-wing" />
            <polygon points="440,0 226,126 440,268" className="stage-env-wing" />
            <path
              d="M 0,268 L 194,114 Q 220,102 246,114 L 440,268 Z"
              className="stage-env-bottom-fold"
            />
            <line x1="0" y1="0" x2="214" y2="126" className="stage-env-seam" />
            <line x1="440" y1="0" x2="226" y2="126" className="stage-env-seam" />
            <path
              d="M 0,268 L 194,114 Q 220,102 246,114 L 440,268"
              className="stage-env-seam stage-env-seam-pocket"
            />
            <polyline
              points="0.75,0.75 0.75,267.25 439.25,267.25 439.25,0.75"
              className="stage-env-outer-stroke"
            />
          </svg>

          <div className="unseal-pc-footer">
            <div className="unseal-pc-sender">
              {payload.recipientLabel ? `For ${payload.recipientLabel}` : payload.senderDisplayName}
            </div>
            <div className="unseal-pc-route">
              {payload.senderPoBoxCode
                ? `${payload.senderPoBoxCode} · ${senderCityLabel}`
                : senderCityLabel}
            </div>
          </div>

          <div className="sealed-pocket-stamp">
            <StampSvg stampId={payload.stationery.stamp} size={36} />
          </div>
        </div>

        <div className={`stage-env-flap pc-paper-${paperClass}`} aria-hidden="true">
          <div className="stage-env-flap-face stage-env-flap-front">
            <svg
              className="stage-env-flap-svg"
              viewBox="0 0 440 132"
              preserveAspectRatio="none"
            >
              <path
                d="M 0,0 L 440,0 L 238,118 Q 220,131 202,118 Z"
                className="stage-env-flap-poly"
              />
              <path
                d="M 0.75,0.75 L 439.25,0.75 L 238,118 Q 220,131 202,118 Z"
                className="stage-env-flap-edge"
              />
            </svg>
            <div className="stage-env-flap-content">
              <div className="unseal-flap-emblem-row">
                <PostcardEmblem emblem={theme.emblem} />
                <span className="unseal-flap-wordmark">{theme.headerLabel}</span>
              </div>
              {isLocked ? <span className="unseal-flap-locked">Time-Locked</span> : null}
            </div>
          </div>

          <div className="stage-env-flap-face stage-env-flap-back">
            <svg
              className="stage-env-flap-svg"
              viewBox="0 0 440 132"
              preserveAspectRatio="none"
            >
              <defs>
                <pattern
                  id={linerPatternId}
                  width="12"
                  height="12"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(-45)"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="12"
                    className="stage-env-flap-liner-stripe"
                    strokeWidth="3"
                  />
                </pattern>
              </defs>
              <path
                d="M 0,132 L 440,132 L 238,14 Q 220,1 202,14 Z"
                className="stage-env-flap-inner-poly"
              />
              <path
                d="M 10,129 L 430,129 L 235,18 Q 220,7 205,18 Z"
                fill={`url(#${linerPatternId})`}
              />
              <path
                d="M 0.75,131.25 L 439.25,131.25 L 238,14 Q 220,1 202,14 Z"
                className="stage-env-flap-edge"
              />
            </svg>
          </div>
        </div>

        <div className={`sealed-envelope-frame-overlay ${frameClass}`} aria-hidden="true" />

        <button
          type="button"
          className="stage-wax-btn"
          aria-label={
            isLocked
              ? 'Wax seal is locked until the scheduled time'
              : isOpening
                ? 'Opening sealed letter'
                : 'Break the wax seal to open this letter'
          }
          disabled={stage !== 'SEALED'}
          onClick={onBreakSeal}
        >
          {!isLocked ? <span className="stage-wax-pulse" aria-hidden="true" /> : null}
          {!sealBroken ? (
            <span className="stage-wax-whole">
              <WaxSealSvg
                sealId={payload.stationery.seal}
                initials={senderInitials}
                size={58}
                color={sealColor}
              />
            </span>
          ) : (
            <span className="stage-wax-halves">
              <span className="wax-half wax-half-left">
                <WaxSealSvg
                  sealId={payload.stationery.seal}
                  initials={senderInitials}
                  size={58}
                  color={sealColor}
                />
              </span>
              <span className="wax-half wax-half-right">
                <WaxSealSvg
                  sealId={payload.stationery.seal}
                  initials={senderInitials}
                  size={58}
                  color={sealColor}
                />
              </span>
            </span>
          )}
        </button>
      </div>

      <div className="sealed-wax-prompt" aria-live="polite">
        {promptLabel}
      </div>

      {isLocked && payload.unlockAtMs ? (
        <div className="sealed-countdown-wrap">
          <SealedCountdown unlockAtMs={payload.unlockAtMs} remainingMs={remainingMs} />
        </div>
      ) : null}

      {errorMsg ? (
        <div className="sealed-inline-error" role="alert">
          {errorMsg}
        </div>
      ) : null}
    </div>
  );
}
