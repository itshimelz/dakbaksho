'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getCityById } from '@/lib/constants/cities';
import { isOriginHidden } from '@/lib/postal/addressing';
import { pickPostcardVariant } from '@/lib/postal/postcard-variants';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import { format1886Date, format1886ShortDate, getInitials } from '@/lib/postal/transit';
import { PostcardCancelWaves, PostcardEmblem } from '@/components/postal/PostcardEmblem';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import type { LetterRecord } from '@/types/postal';

type Phase = 'idle' | 'seal-broken' | 'flap-open' | 'letter-rising' | 'handoff';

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
  const [subText, setSubText] = useState('Click the wax seal to crack it open and slide out the letter.');
  const [mounted, setMounted] = useState(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || !letter) return;
    setPhase('idle');
    setSubText('Click the wax seal to crack it open and slide out the letter.');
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
  const postmarkDate = format1886ShortDate(letter.arrivesAtMs);
  const theme = pickPostcardVariant(letter, 'letterbox');
  const isExpressLetter = letter.postage.toLowerCase().includes('express');
  const sealColor = letter.waxColor || '#7A1F1F';
  const initials =
    letter.senderType === 'ANONYMOUS' && letter.senderName === 'An Anonymous Correspondent'
      ? 'AN'
      : getInitials(letter.senderName);
  const stampLabel = isExpressLetter ? 'EXPRESS' : 'SEALED';
  const stampTone = isExpressLetter ? 'crimson' : theme.stampTone;

  const wrapClass = [
    'stage-envelope-wrap',
    'postcard-card',
    `pc-theme-${theme.id}`,
    `pc-paper-${letter.paper}`,
    `pc-ink-${letter.ink}`,
    phase !== 'idle' ? 'seal-broken' : '',
    phase === 'flap-open' || phase === 'letter-rising' || phase === 'handoff' ? 'flap-open' : '',
    phase === 'letter-rising' || phase === 'handoff' ? 'letter-rising' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const slipClass = [
    'stage-letter-slip',
    letter.paper || 'stock-cream',
    letter.ink || 'ink-sepia',
    letter.font || 'font-literary',
  ].join(' ');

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
        }, 360)
      );
      return;
    }

    playVintageSound('crack', soundEnabled);
    setPhase('seal-broken');
    setSubText('Breaking wax seal...');

    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('flap-open');
        setSubText('Opening sealed flap...');
        playVintageSound('paper', soundEnabled);
      }, 280)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('letter-rising');
        setSubText('Drawing out your correspondence...');
      }, 740)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('handoff');
      }, 1520)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        onUnsealed(target);
        setPhase('idle');
        setSubText('Click the wax seal to crack it open and slide out the letter.');
      }, 1740)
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
        if (e.target === e.currentTarget && phase === 'idle') {
          clearTimers();
          onCancel();
        }
      }}
    >
      <div className={`unseal-stage${phase === 'handoff' ? ' is-handoff' : ''}`}>
        <h2 id="unsealHeading" className="stage-caption">
          {originHidden ? 'Anonymous Sealed Dispatch' : `Dispatch from ${origin.name}`}
        </h2>
        <p id="unsealSub" className="stage-sub">
          {subText}
        </p>

        <div id="stageEnvelopeWrap" className={wrapClass} data-pc-theme={theme.id}>
          <div className={`stage-env-back pc-paper-${letter.paper}`} aria-hidden="true" />

          <div id="stageLetterSlip" className={slipClass}>
            <div
              id="stageSlipOrigin"
              style={{
                fontFamily: 'var(--font-body), var(--font-bn-serif), serif',
                fontStyle: 'italic',
                fontSize: '0.84rem',
                color: 'var(--ink-secondary)',
                textAlign: 'right',
              }}
            >
              {originHidden ? 'Undisclosed Post Office' : origin.name} · {format1886Date(letter.sentAtMs)}
            </div>
            <div id="stageSlipSalutation" style={{ fontSize: '1rem', margin: '6px 0' }}>
              {letter.salutation}
            </div>
            <div
              id="stageSlipExcerpt"
              style={{
                fontSize: '0.88rem',
                color: 'var(--ink-secondary)',
                lineHeight: 1.45,
                overflow: 'hidden',
                maxHeight: '58%',
              }}
            >
              {letter.body}
            </div>
          </div>

          <div
            className={`stage-env-front-card pc-paper-${letter.paper} pc-ink-${letter.ink}`}
            aria-hidden="true"
          >
            <svg
              className="stage-env-fold-lines"
              viewBox="0 0 440 276"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <line x1="0" y1="276" x2="220" y2="144" stroke="rgba(36, 28, 24, 0.22)" strokeWidth="1.2" />
              <line x1="440" y1="276" x2="220" y2="144" stroke="rgba(36, 28, 24, 0.22)" strokeWidth="1.2" />
            </svg>

            <div className="unseal-pc-footer">
              <div className="unseal-pc-sender">From: {letter.senderName}</div>
              <div className="unseal-pc-route">
                {originHidden
                  ? `Undisclosed Origin → ${destShort}`
                  : `${originShort} → ${destShort}`}
              </div>
            </div>
          </div>

          <div className={`stage-env-flap pc-paper-${letter.paper}`} aria-hidden="true">
            <svg
              className="stage-env-flap-svg"
              width="100%"
              height="100%"
              viewBox="0 0 440 152"
              preserveAspectRatio="none"
            >
              <polygon
                points="0,0 440,0 220,148"
                className="stage-env-flap-poly"
                stroke="rgba(36, 28, 24, 0.55)"
                strokeWidth="1.6"
              />
            </svg>

            <div className="stage-env-flap-content">
              <div className="unseal-pc-top">
                <div className="pc-brand-col">
                  <div className="pc-header-row">
                    <PostcardEmblem emblem={theme.emblem} />
                    <span className="pc-header-wordmark">{theme.headerLabel}</span>
                  </div>
                  <span className={`pc-rubber-stamp tone-${stampTone}`}>{stampLabel}</span>
                </div>

                <div className="pc-postage-col">
                  <PostcardCancelWaves />
                  <div className="postmark-circle pc-postmark">
                    <span>{originHidden ? 'PRIVATE' : origin.name.split(' ')[0]}</span>
                    <span>{postmarkDate}</span>
                  </div>
                  <div className="pc-stamp-slot">
                    <StampSvg stampId={letter.stamp} size={32} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            id="stageWaxBtn"
            className="stage-wax-btn"
            aria-label="Break wax seal and open envelope"
            onClick={breakSeal}
          >
            <div className="stage-wax-halves">
              <div className="wax-half wax-half-left">
                <WaxSealSvg sealId={letter.seal} initials={initials} size={68} color={sealColor} />
              </div>
              <div className="wax-half wax-half-right">
                <WaxSealSvg sealId={letter.seal} initials={initials} size={68} color={sealColor} />
              </div>
            </div>
          </button>
        </div>

        <button
          type="button"
          id="unsealCancelBtn"
          className="icon-btn"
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
