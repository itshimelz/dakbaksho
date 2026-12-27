'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { getCityById } from '@/lib/constants/cities';
import { FONT_MAP } from '@/lib/constants/stationery';
import {
  DEFAULT_ANONYMOUS_SENDER_NAME,
  isDefaultAnonymousSenderName,
  isOriginHidden,
} from '@/lib/postal/addressing';
import { pickPostcardVariant } from '@/lib/postal/postcard-variants';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import { format1886Date, getInitials } from '@/lib/postal/transit';
import { PostcardEmblem } from '@/components/postal/PostcardEmblem';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { FormattedLetterText } from '@/components/ui/FormattedLetterText';
import type { LetterRecord } from '@/types/postal';

type Phase =
  | 'idle'
  | 'seal-broken'
  | 'flap-open'
  | 'letter-rising'
  | 'letter-unfolding'
  | 'handoff';

export function UnsealRitual({
  letter,
  open,
  soundEnabled,
  onCancel,
  onUnsealed,
}: {
  letter: LetterRecord | null;
  open: boolean;
  soundEnabled: boolean;
  onCancel: () => void;
  onUnsealed: (letter: LetterRecord) => void;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [subText, setSubText] = useState('Select the wax seal to break it and open the envelope.');
  const [mounted, setMounted] = useState(false);
  useModalLock(Boolean(open && letter));
  const timersRef = useRef<number[]>([]);
  const patternUid = useId().replace(/:/g, '');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || !letter) return;
    setPhase('idle');
    setSubText('Select the wax seal to break it and open the envelope.');
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, [open, letter?.id]);

  useEffect(() => {
    if (!open || !letter) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase === 'idle') {
        timersRef.current.forEach((t) => window.clearTimeout(t));
        timersRef.current = [];
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, letter, phase, onCancel]);

  if (!open || !letter || !mounted) return null;

  const originHidden = isOriginHidden(letter);
  const origin = getCityById(letter.senderCity);
  const dest = getCityById(letter.recipientCity);
  const originShort = origin.name.split(' (')[0];
  const destShort = dest.name.split(' (')[0];
  const theme = pickPostcardVariant(letter, 'letterbox');
  const isExpressLetter = letter.postage.toLowerCase().includes('express');
  const sealColor = letter.waxColor || '#7A1F1F';
  const initials =
    letter.senderType === 'ANONYMOUS' && isDefaultAnonymousSenderName(letter.senderName)
      ? 'AN'
      : getInitials(letter.senderName);
  const paperClass = letter.paper || 'stock-cream';
  const inkClass = letter.ink || 'ink-sepia';
  const fontClass = letter.font || 'font-literary';

  const flapIsOpen =
    phase === 'flap-open' ||
    phase === 'letter-rising' ||
    phase === 'letter-unfolding' ||
    phase === 'handoff';
  const letterIsRising =
    phase === 'letter-rising' || phase === 'letter-unfolding' || phase === 'handoff';
  const letterIsUnfolding = phase === 'letter-unfolding' || phase === 'handoff';

  const wrapClass = [
    'stage-envelope-wrap',
    `pc-paper-${paperClass}`,
    `pc-ink-${inkClass}`,
    phase !== 'idle' ? 'seal-broken' : '',
    flapIsOpen ? 'flap-open' : '',
    letterIsRising ? 'letter-rising' : '',
    letterIsUnfolding ? 'letter-unfolding' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const slipClass = [
    'stage-letter-slip',
    paperClass,
    inkClass,
    fontClass,
  ].join(' ');

  const closingLabel = letter.closing?.trim() || 'Yours faithfully,';
  const senderDisplay =
    letter.senderType === 'ANONYMOUS'
      ? letter.senderName || DEFAULT_ANONYMOUS_SENDER_NAME
      : letter.senderName || 'Correspondent';

  const linerPatternId = `flap-liner-${patternUid}`;

  function clearTimers() {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }

  function breakSeal() {
    if (phase !== 'idle' || !letter) return;
    const target = letter;
    clearTimers();

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      playVintageSound('crack', soundEnabled);
      setPhase('handoff');
      timersRef.current.push(
        window.setTimeout(() => {
          onUnsealed(target);
          setPhase('idle');
        }, 320)
      );
      return;
    }

    playVintageSound('crack', soundEnabled);
    setPhase('seal-broken');
    setSubText('Breaking wax seal...');

    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('flap-open');
        setSubText('Opening envelope flap...');
        playVintageSound('paper', soundEnabled);
      }, 420)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('letter-rising');
        setSubText('Drawing out your letter...');
      }, 1100)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('letter-unfolding');
        setSubText('Unfolding your correspondence...');
        playVintageSound('paper', soundEnabled);
      }, 1780)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('handoff');
      }, 2600)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        onUnsealed(target);
        setPhase('idle');
        setSubText('Select the wax seal to break it and open the envelope.');
      }, 2860)
    );
  }

  const content = (
    <div
      id="unsealModal"
      className="modal-backdrop open unseal-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unsealHeading"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget && phase === 'idle') {
          e.preventDefault();
          clearTimers();
          onCancel();
        }
      }}
    >
      <div className={`unseal-stage${phase === 'handoff' ? ' is-handoff' : ''}${phase !== 'idle' ? ' is-opening' : ''}`}>
        <div className="unseal-stage-header">
          <div className="unseal-stage-kicker">
            {isExpressLetter ? 'Express Dispatch' : 'Sealed Post'}
          </div>
          <h2 id="unsealHeading" className="stage-caption">
            {originHidden ? 'Anonymous letter' : `Letter from ${origin.name}`}
          </h2>
          <p id="unsealSub" className="stage-sub" aria-live="polite">
            {subText}
          </p>
        </div>

        <div id="stageEnvelopeWrap" className={wrapClass} style={{ '--letter-font': (FONT_MAP[letter.font] ?? FONT_MAP['font-literary']).cssFamily } as React.CSSProperties}>
          <div className={`stage-env-back pc-paper-${paperClass}`} aria-hidden="true">
            <div className="stage-env-liner" />
          </div>

          <div id="stageLetterSlip" className={slipClass}>
            <div className="slip-upper-panel">
              <div className="slip-header-rule">
                <span className="slip-origin-place">
                  {originHidden ? 'Origin hidden' : originShort}
                </span>
                <span id="stageSlipOrigin" className="slip-origin-line">
                  {format1886Date(letter.sentAtMs)}
                </span>
              </div>
              <div id="stageSlipSalutation" className="slip-salutation">
                {letter.salutation}
              </div>
              <div id="stageSlipExcerpt" className="slip-excerpt">
                <FormattedLetterText text={letter.body} />
              </div>
              <div className="slip-crease-fade" aria-hidden="true" />
              <div className="slip-crease-line" aria-hidden="true" />
            </div>

            <div className="slip-lower-panel" aria-hidden="true">
              <div className="slip-lower-seal">
                <WaxSealSvg sealId={letter.seal} initials={initials} size={28} color={sealColor} />
              </div>
              <div className="slip-signoff">
                <span className="slip-closing">{closingLabel}</span>
                <span className="slip-signature">{senderDisplay}</span>
              </div>
            </div>
          </div>

          <div
            className={`stage-env-pocket pc-paper-${paperClass} pc-ink-${inkClass}`}
            aria-hidden="true"
          >
            <svg
              className="stage-env-pocket-svg"
              viewBox="0 0 440 268"
              preserveAspectRatio="none"
            >
              <polygon points="0,0 214,126 0,268" className="stage-env-wing stage-env-wing-left" />
              <polygon points="440,0 226,126 440,268" className="stage-env-wing stage-env-wing-right" />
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
              <div className="unseal-pc-sender">{senderDisplay}</div>
              <div className="unseal-pc-route">
                {originHidden
                  ? `Origin hidden → ${destShort}`
                  : `${originShort} → ${destShort}`}
              </div>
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
                {isExpressLetter && <span className="unseal-flap-express">Express</span>}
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

          <button
            type="button"
            id="stageWaxBtn"
            className="stage-wax-btn"
            aria-label="Break wax seal and open envelope"
            disabled={phase !== 'idle'}
            onClick={breakSeal}
          >
            <span className="stage-wax-pulse" aria-hidden="true" />
            {phase === 'idle' ? (
              <span className="stage-wax-whole">
                <WaxSealSvg sealId={letter.seal} initials={initials} size={58} color={sealColor} />
              </span>
            ) : (
              <span className="stage-wax-halves">
                <span className="wax-half wax-half-left">
                  <WaxSealSvg sealId={letter.seal} initials={initials} size={58} color={sealColor} />
                </span>
                <span className="wax-half wax-half-right">
                  <WaxSealSvg sealId={letter.seal} initials={initials} size={58} color={sealColor} />
                </span>
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          id="unsealCancelBtn"
          className="icon-btn unseal-cancel-btn"
          disabled={phase !== 'idle'}
          onClick={() => {
            clearTimers();
            setPhase('idle');
            onCancel();
          }}
        >
          Return to Letterbox
        </button>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
