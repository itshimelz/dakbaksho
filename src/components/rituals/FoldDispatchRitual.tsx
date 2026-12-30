'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import '@/app/styles/fold-ritual.css';
import { createPortal } from 'react-dom';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { PILLAR_POSTBOX_SRC } from '@/lib/constants/assets';
import { getCityById } from '@/lib/constants/cities';
import { FONT_MAP } from '@/lib/constants/stationery';
import {
  DEFAULT_ANONYMOUS_SENDER_NAME,
  isDefaultAnonymousSenderName,
  isOriginHidden,
} from '@/lib/postal/addressing';
import { pickPostcardVariant } from '@/lib/postal/postcard-variants';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import { triggerNativeHaptic } from '@/lib/native-bridge';
import {
  format1886Date,
  format1886ShortDate,
  formatDurationMs,
  getInitials,
} from '@/lib/postal/transit';
import { ArrowRightIcon } from '@/components/icons/PostalIcons';
import { PostcardEmblem } from '@/components/postal/PostcardEmblem';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { FormattedLetterText } from '@/components/ui/FormattedLetterText';
import type { LetterRecord } from '@/types/postal';

type FoldPhase = 'present' | 'folding' | 'tucking' | 'flapping' | 'sealing' | 'handoff';
type MailboxState = 'hidden' | 'visible' | 'posted' | 'leaving';
type CornerSide = 'corner-left' | 'corner-right';

const RITUAL_TIMINGS_MS = {
  folding: 440,
  tucking: 1040,
  flapping: 1600,
  sealing: 2180,
  handoff: 2860,
  mailboxIn: 3040,
  flightDelayAfterMailbox: 420,
  flightDuration: 640,
  postedHold: 680,
  leaveDuration: 380,
  reducedComplete: 720,
} as const;

const ENVELOPE_FLY_COLOR: Record<string, string> = {
  'stock-cream': '#EFE5CE',
  'stock-parchment': '#E6D6B7',
  'stock-foreign': '#ECE8DF',
  'stock-botanical': '#E6E8D9',
  'stock-aged': '#D4B788',
  'stock-lined': '#EFEADB',
};

export function FoldDispatchRitual({
  open,
  letter,
  soundEnabled,
  onComplete,
}: {
  open: boolean;
  letter: LetterRecord | null;
  soundEnabled: boolean;
  onComplete: () => void;
}) {
  const [phase, setPhase] = useState<FoldPhase>('present');
  const [modalOpen, setModalOpen] = useState(false);
  const [mailboxState, setMailboxState] = useState<MailboxState>('hidden');
  const [corner, setCorner] = useState<CornerSide>('corner-right');
  const [flyingActive, setFlyingActive] = useState(false);
  const [mounted, setMounted] = useState(false);
  useModalLock(Boolean(open && letter && modalOpen));

  const envelopeRef = useRef<HTMLDivElement | null>(null);
  const pillarSlotRef = useRef<HTMLDivElement | null>(null);
  const flyingEnvRef = useRef<HTMLDivElement | null>(null);
  const patternUid = useId().replace(/:/g, '');

  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  useEffect(() => {
    setMounted(true);
  }, []);

  const finishOnce = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  }, []);

  useEffect(() => {
    if (!open || !letter) {
      setPhase('present');
      setModalOpen(false);
      setMailboxState('hidden');
      setFlyingActive(false);
      completedRef.current = false;
      return;
    }

    completedRef.current = false;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setPhase('sealing');
      setModalOpen(true);
      setMailboxState('hidden');
      setFlyingActive(false);
      playVintageSound('stamp', soundRef.current);
      triggerNativeHaptic('confirm');
      const tDone = window.setTimeout(finishOnce, RITUAL_TIMINGS_MS.reducedComplete);
      return () => window.clearTimeout(tDone);
    }

    const chosenCorner: CornerSide = Math.random() < 0.5 ? 'corner-left' : 'corner-right';
    setCorner(chosenCorner);
    setPhase('present');
    setModalOpen(true);
    setMailboxState('hidden');
    setFlyingActive(false);
    playVintageSound('paper', soundRef.current);

    let cancelled = false;
    let rafId: number | null = null;
    let capturedStartX = window.innerWidth / 2;
    let capturedStartY = window.innerHeight / 2;
    const timers: number[] = [];

    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
      timers.push(id);
    };

    schedule(() => {
      setPhase('folding');
      playVintageSound('paper', soundRef.current);
      triggerNativeHaptic('page_turn');
    }, RITUAL_TIMINGS_MS.folding);

    schedule(() => {
      setPhase('tucking');
    }, RITUAL_TIMINGS_MS.tucking);

    schedule(() => {
      setPhase('flapping');
      playVintageSound('paper', soundRef.current);
      triggerNativeHaptic('page_turn');
    }, RITUAL_TIMINGS_MS.flapping);

    schedule(() => {
      setPhase('sealing');
      playVintageSound('stamp', soundRef.current);
      triggerNativeHaptic('confirm');
    }, RITUAL_TIMINGS_MS.sealing);

    schedule(() => {
      const rect = envelopeRef.current?.getBoundingClientRect();
      if (rect && rect.width > 0) {
        capturedStartX = rect.left + rect.width / 2;
        capturedStartY = rect.top + rect.height / 2;
      }
      setPhase('handoff');
    }, RITUAL_TIMINGS_MS.handoff);

    schedule(() => {
      setMailboxState('visible');
      setModalOpen(false);

      schedule(() => {
        const slotEl = pillarSlotRef.current;
        const flyingEl = flyingEnvRef.current;
        if (!slotEl || !flyingEl) {
          finishOnce();
          return;
        }

        const slotRect = slotEl.getBoundingClientRect();
        const endX = slotRect.left + slotRect.width / 2;
        const endY = slotRect.top + slotRect.height / 2;
        const ctrlX = (capturedStartX + endX) / 2;
        const ctrlY = Math.min(capturedStartY, endY) - 110;
        const tiltSign = chosenCorner === 'corner-right' ? 1 : -1;

        flyingEl.style.opacity = '1';
        flyingEl.style.transform = `translate3d(${(capturedStartX - 54).toFixed(1)}px, ${(capturedStartY - 33).toFixed(1)}px, 0) rotate(0deg) scale(1)`;
        setFlyingActive(true);
        playVintageSound('paper', soundRef.current);

        const flightStart = performance.now();
        const stepFlight = (now: number) => {
          if (cancelled) return;
          const rawT = Math.min(1, (now - flightStart) / RITUAL_TIMINGS_MS.flightDuration);
          const t =
            rawT < 0.5
              ? 4 * rawT * rawT * rawT
              : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
          const inv = 1 - t;
          const x = inv * inv * capturedStartX + 2 * inv * t * ctrlX + t * t * endX;
          const y = inv * inv * capturedStartY + 2 * inv * t * ctrlY + t * t * endY;
          const scale = 1 - 0.62 * t;
          const rot = tiltSign * (Math.sin(t * Math.PI) * 18 + t * 8);
          const opacity = rawT > 0.85 ? Math.max(0, 1 - (rawT - 0.85) / 0.15) : 1;

          flyingEl.style.transform = `translate3d(${(x - 54).toFixed(1)}px, ${(y - 33).toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
          flyingEl.style.opacity = String(opacity);

          if (rawT < 1) {
            rafId = window.requestAnimationFrame(stepFlight);
          } else {
            setFlyingActive(false);
            flyingEl.style.transform = '';
            flyingEl.style.opacity = '';
            setMailboxState('posted');
            playVintageSound('stamp', soundRef.current);
            triggerNativeHaptic('confirm');

            schedule(() => {
              setMailboxState('leaving');
              schedule(() => {
                setMailboxState('hidden');
                finishOnce();
              }, RITUAL_TIMINGS_MS.leaveDuration);
            }, RITUAL_TIMINGS_MS.postedHold);
          }
        };

        rafId = window.requestAnimationFrame(stepFlight);
      }, RITUAL_TIMINGS_MS.flightDelayAfterMailbox);
    }, RITUAL_TIMINGS_MS.mailboxIn);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishOnce();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, letter?.id, finishOnce]);

  if (!open || !letter || !mounted) return null;

  const originHidden = isOriginHidden(letter);
  const origin = getCityById(letter.senderCity);
  const dest = getCityById(letter.recipientCity);
  const originShort = origin.name.split(' (')[0];
  const destShort = dest.name.split(' (')[0];
  const theme = pickPostcardVariant(letter, 'letterbox');
  const isExpressLetter = letter.postage.toLowerCase().includes('express');
  const paperClass = letter.paper || 'stock-cream';
  const frameClass = letter.frame || 'frame-classic';
  const inkClass = letter.ink || 'ink-sepia';
  const fontClass = letter.font || 'font-literary';
  const sealColor = letter.waxColor || '#7A1F1F';
  const sealInitials =
    letter.senderType === 'ANONYMOUS' && isDefaultAnonymousSenderName(letter.senderName)
      ? 'AN'
      : getInitials(letter.senderName);
  const closingLabel = letter.closing?.trim() || 'Yours faithfully,';
  const senderDisplay =
    letter.senderType === 'ANONYMOUS'
      ? letter.senderName || DEFAULT_ANONYMOUS_SENDER_NAME
      : letter.senderName || 'Correspondent';
  const linerPatternId = `fold-flap-liner-${patternUid}`;
  const flyFill = ENVELOPE_FLY_COLOR[paperClass] ?? '#EFE5CE';

  const stepIndex =
    phase === 'present'
      ? 0
      : phase === 'folding'
        ? 1
        : phase === 'tucking'
          ? 2
          : phase === 'flapping'
            ? 3
            : 4;

  const ritualTitle =
    phase === 'sealing' || phase === 'handoff'
      ? 'Wax Seal Pressed'
      : phase === 'flapping'
        ? 'Closing Envelope Flap...'
        : phase === 'tucking'
          ? 'Tucking Into Envelope...'
          : 'Folding Correspondence...';

  const ritualSub =
    phase === 'sealing' || phase === 'handoff'
      ? `Dispatched via ${letter.carrier} · Due ${format1886ShortDate(letter.arrivesAtMs)}`
      : `Preparing sealed post for ${destShort}`;

  const stageShellClass = [
    'fold-stage-shell',
    phase === 'present' ? 'is-present' : '',
    phase === 'folding' ? 'is-folding' : '',
    phase === 'handoff' ? 'is-handoff' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const wrapClass = [
    'fold-envelope-wrap',
    `phase-${phase}`,
    `pc-paper-${paperClass}`,
    `pc-ink-${inkClass}`,
    frameClass,
  ].join(' ');

  const slipClass = ['fold-letter-slip', paperClass, inkClass, fontClass].join(' ');

  const mailboxClass = [
    'pillar-mailbox-stage',
    corner,
    mailboxState === 'visible' || mailboxState === 'posted' ? 'visible' : '',
    mailboxState === 'posted' ? 'receiving posted' : '',
    mailboxState === 'leaving' ? 'leaving' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      {modalOpen && (
        <div
          id="ritualModal"
          className="modal-backdrop open fold-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ritualTitle"
          onClick={(e) => e.stopPropagation()}
        >
          <div className={stageShellClass}>
            <div className="fold-stage-header">
              <div className="fold-stage-kicker">
                {isExpressLetter ? 'Express Dispatch' : 'Postal Dispatch'}
              </div>
              <h2 id="ritualTitle" className="fold-stage-caption">
                {ritualTitle}
              </h2>
              <p id="ritualSub" className="fold-stage-sub" aria-live="polite">
                {ritualSub}
              </p>
              <div className="fold-step-dots" aria-hidden="true">
                {[1, 2, 3, 4].map((idx) => (
                  <span
                    key={idx}
                    className={`fold-step-dot${stepIndex >= idx ? ' active' : ''}`}
                  />
                ))}
              </div>
            </div>

            <div
              id="foldStage"
              ref={envelopeRef}
              className={wrapClass}
              style={
                {
                  '--letter-font': (FONT_MAP[letter.font] ?? FONT_MAP['font-literary']).cssFamily,
                } as React.CSSProperties
              }
            >
              <div className={`fold-env-back pc-paper-${paperClass}`} aria-hidden="true">
                <div className="fold-env-liner" />
              </div>

              <div id="foldLetterSheet" className={slipClass}>
                <div className="fold-slip-upper">
                  <div className="fold-slip-header-rule">
                    <span className="fold-slip-origin-place">
                      {originHidden ? 'Origin hidden' : originShort}
                    </span>
                    <span className="fold-slip-origin-line">
                      {format1886Date(letter.sentAtMs)}
                    </span>
                  </div>
                  <div id="foldLetterSalutation" className="fold-slip-salutation">
                    {letter.salutation}
                  </div>
                  <div id="foldLetterExcerpt" className="fold-slip-excerpt">
                    <FormattedLetterText text={letter.body} />
                  </div>
                  <div className="fold-slip-crease-fade" aria-hidden="true" />
                  <div className="fold-slip-crease-line" aria-hidden="true" />
                </div>

                <div className="fold-slip-lower" aria-hidden="true">
                  <div className="fold-slip-lower-seal">
                    <WaxSealSvg
                      sealId={letter.seal}
                      initials={sealInitials}
                      size={28}
                      color={sealColor}
                    />
                  </div>
                  <div className="fold-slip-signoff">
                    <span className="fold-slip-closing">{closingLabel}</span>
                    <span className="fold-slip-signature">{senderDisplay}</span>
                  </div>
                </div>
              </div>

              <div
                className={`fold-env-pocket pc-paper-${paperClass} pc-ink-${inkClass}`}
                aria-hidden="true"
              >
                <svg
                  className="fold-env-pocket-svg"
                  viewBox="0 0 440 268"
                  preserveAspectRatio="none"
                >
                  <polygon
                    points="0,0 214,126 0,268"
                    className="fold-env-wing fold-env-wing-left"
                  />
                  <polygon
                    points="440,0 226,126 440,268"
                    className="fold-env-wing fold-env-wing-right"
                  />
                  <path
                    d="M 0,268 L 194,114 Q 220,102 246,114 L 440,268 Z"
                    className="fold-env-bottom-fold"
                  />
                  <line x1="0" y1="0" x2="214" y2="126" className="fold-env-seam" />
                  <line x1="440" y1="0" x2="226" y2="126" className="fold-env-seam" />
                  <path
                    d="M 0,268 L 194,114 Q 220,102 246,114 L 440,268"
                    className="fold-env-seam fold-env-seam-pocket"
                  />
                  <polyline
                    points="0.75,0.75 0.75,267.25 439.25,267.25 439.25,0.75"
                    className="fold-env-outer-stroke"
                  />
                </svg>

                <div className="fold-pc-footer">
                  <div className="fold-pc-recipient">{letter.recipientName}</div>
                  <div className="fold-pc-route">
                    {originHidden ? `Origin hidden → ${destShort}` : `${originShort} → ${destShort}`}
                  </div>
                </div>
              </div>

              <div className={`fold-frame-trim ${frameClass}`} aria-hidden="true" />

              <div className={`fold-env-flap pc-paper-${paperClass}`} aria-hidden="true">
                <div className="fold-env-flap-face fold-env-flap-front">
                  <svg
                    className="fold-env-flap-svg"
                    viewBox="0 0 440 132"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M 0,0 L 440,0 L 238,118 Q 220,131 202,118 Z"
                      className="fold-env-flap-poly"
                    />
                    <path
                      d="M 0.75,0.75 L 439.25,0.75 L 238,118 Q 220,131 202,118 Z"
                      className="fold-env-flap-edge"
                    />
                  </svg>
                  <div className="fold-env-flap-content">
                    <div className="fold-flap-emblem-row">
                      <PostcardEmblem emblem={theme.emblem} />
                      <span className="fold-flap-wordmark">{theme.headerLabel}</span>
                    </div>
                    {isExpressLetter && <span className="fold-flap-express">Express</span>}
                  </div>
                </div>

                <div className="fold-env-flap-face fold-env-flap-back">
                  <svg
                    className="fold-env-flap-svg"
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
                          className="fold-env-flap-liner-stripe"
                          strokeWidth="3"
                        />
                      </pattern>
                    </defs>
                    <path
                      d="M 0,132 L 440,132 L 238,14 Q 220,1 202,14 Z"
                      className="fold-env-flap-inner-poly"
                    />
                    <path
                      d="M 10,129 L 430,129 L 235,18 Q 220,7 205,18 Z"
                      fill={`url(#${linerPatternId})`}
                    />
                    <path
                      d="M 0.75,131.25 L 439.25,131.25 L 238,14 Q 220,1 202,14 Z"
                      className="fold-env-flap-edge"
                    />
                  </svg>
                </div>
              </div>

              <div className="fold-stamp-mark" aria-hidden="true">
                <StampSvg stampId={letter.stamp} size={38} />
              </div>

              <div className="fold-postmark-ring" aria-hidden="true">
                <span>
                  {originHidden ? 'PRIVATE' : origin.name.split(' ')[0].slice(0, 8).toUpperCase()}
                </span>
                <strong>{new Date(letter.sentAtMs).getFullYear()}</strong>
              </div>

              <div id="ritualSealGraphic" className="fold-wax-seal" aria-hidden="true">
                <span className="fold-wax-ripple" />
                <WaxSealSvg
                  sealId={letter.seal}
                  initials={sealInitials}
                  size={58}
                  color={sealColor}
                />
              </div>
            </div>

            <div className="fold-stage-footer">
              <div className="fold-route-pill">
                <span>
                  {originHidden ? `Origin hidden → ${destShort}` : `${originShort} → ${destShort}`}
                </span>
                <span>·</span>
                <span>{letter.carrier}</span>
                <span>·</span>
                <span>{formatDurationMs(letter.arrivesAtMs - letter.sentAtMs)}</span>
              </div>
              <button type="button" className="fold-skip-btn" onClick={finishOnce}>
                <span>Skip</span>
                <ArrowRightIcon className="btn-svg-ico btn-ico-xs" />
              </button>
            </div>
          </div>
        </div>
      )}

      <div id="pillarMailboxStage" className={mailboxClass} aria-hidden="true">
        <div className="mailbox-posted-stamp">Posted · {format1886ShortDate(letter.sentAtMs)}</div>
        <div className="pillar-art-wrap">
          <img
            className="pillar-art-img"
            src={PILLAR_POSTBOX_SRC}
            alt=""
            aria-hidden="true"
            decoding="async"
          />
          <div
            id="pillarMailSlot"
            ref={pillarSlotRef}
            className="pillar-slot-target"
            aria-hidden="true"
          />
        </div>
      </div>

      <div
        id="flyingPostEnvelope"
        ref={flyingEnvRef}
        className={`flying-post-envelope${flyingActive ? ' active' : ''}`}
        aria-hidden="true"
      >
        <svg width="108" height="66" viewBox="0 0 108 66" fill="none">
          <rect x="0.75" y="0.75" width="106.5" height="64.5" fill={flyFill} stroke="#241C18" strokeWidth="1.5" />
          <path d="M0 0L54 36L108 0" stroke="#241C18" strokeWidth="1.6" fill={flyFill} />
          <path d="M0 66L38 30M108 66L70 30" stroke="#5A4B3F" strokeWidth="1.1" />
          <circle
            id="flyingSealDot"
            cx="54"
            cy="35"
            r="8"
            fill={sealColor}
            stroke="#241C18"
            strokeWidth="1.4"
          />
          <circle cx="54" cy="35" r="4" fill="none" stroke="#F4ECD8" strokeWidth="0.9" />
        </svg>
      </div>
    </>
  );

  return createPortal(content, document.body);
}
