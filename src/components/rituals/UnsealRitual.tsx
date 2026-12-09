'use client';

import React, { useEffect, useRef, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import { format1886Date, getInitials } from '@/lib/postal/transit';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import type { LetterRecord } from '@/types/postal';

type Phase = 'idle' | 'seal-broken' | 'flap-open' | 'letter-rising';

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
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    if (!open || !letter) return;
    setPhase('idle');
    setSubText('Click the wax seal to crack it open and slide out the letter.');
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, [open, letter?.id]);

  if (!open || !letter) return null;

  const origin = getCityById(letter.senderCity);
  const sealColor = letter.waxColor || '#7A1F1F';
  const initials = getInitials(letter.senderName);
  const wrapClass = [
    'stage-envelope-wrap',
    phase !== 'idle' ? 'seal-broken' : '',
    phase === 'flap-open' || phase === 'letter-rising' ? 'flap-open' : '',
    phase === 'letter-rising' ? 'letter-rising' : '',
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
    playVintageSound('crack', soundEnabled);
    setPhase('seal-broken');
    setSubText('Breaking wax seal & unfolding letter...');

    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('flap-open');
        playVintageSound('paper', soundEnabled);
      }, 200)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('letter-rising');
      }, 620)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        onUnsealed(target);
        setPhase('idle');
        setSubText('Click the wax seal to crack it open and slide out the letter.');
      }, 1420)
    );
  }

  return (
    <div
      id="unsealModal"
      className="modal-backdrop open"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unsealHeading"
    >
      <div className="unseal-stage">
        <h2 id="unsealHeading" className="stage-caption">
          Dispatch from {origin.name}
        </h2>
        <p id="unsealSub" className="stage-sub">
          {subText}
        </p>

        <div id="stageEnvelopeWrap" className={wrapClass}>
          <div className="stage-env-back" aria-hidden="true" />

          <div id="stageLetterSlip" className={slipClass}>
            <div
              id="stageSlipOrigin"
              style={{
                fontFamily: 'var(--font-display)',
                fontStyle: 'italic',
                fontSize: '0.9rem',
                color: 'var(--ink-secondary)',
                textAlign: 'right',
              }}
            >
              {origin.name} · {format1886Date(letter.sentAtMs)}
            </div>
            <div id="stageSlipSalutation" style={{ fontStyle: 'italic', fontSize: '1.05rem', margin: '6px 0' }}>
              {letter.salutation}
            </div>
            <div
              id="stageSlipExcerpt"
              style={{
                fontSize: '0.9rem',
                color: 'var(--ink-secondary)',
                lineHeight: 1.45,
                overflow: 'hidden',
                maxHeight: 92,
              }}
            >
              {letter.body}
            </div>
          </div>

          <svg className="stage-env-front" viewBox="0 0 440 270" preserveAspectRatio="none" aria-hidden="true">
            <polygon points="0,0 220,145 0,270" fill="#E5D6B8" stroke="#241C18" strokeWidth="2" />
            <polygon points="440,0 220,145 440,270" fill="#E5D6B8" stroke="#241C18" strokeWidth="2" />
            <polygon points="0,270 220,132 440,270" fill="#DFCEA9" stroke="#241C18" strokeWidth="2" />
          </svg>

          <div className="stage-env-flap" aria-hidden="true">
            <svg width="100%" height="100%" viewBox="0 0 440 150" preserveAspectRatio="none">
              <polygon points="0,0 440,0 220,148" fill="#DAC8A4" stroke="#241C18" strokeWidth="2" />
            </svg>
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
}
