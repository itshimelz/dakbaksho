'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { PILLAR_POSTBOX_SRC } from '@/lib/constants/assets';
import { getCityById } from '@/lib/constants/cities';
import { FONT_MAP } from '@/lib/constants/stationery';
import { isDefaultAnonymousSenderName, isOriginHidden } from '@/lib/postal/addressing';
import { stripInlineFormat } from '@/lib/postal/inline-format';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import {
  format1886Date,
  format1886ShortDate,
  formatDurationMs,
  getInitials,
} from '@/lib/postal/transit';
import { ArrowRightIcon } from '@/components/icons/PostalIcons';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import type { LetterRecord } from '@/types/postal';

type FoldPhase = 'idle' | 'fold' | 'flap' | 'seal';
type MailboxState = 'hidden' | 'visible' | 'posted' | 'leaving';
type CornerSide = 'corner-left' | 'corner-right';

const RITUAL_TIMINGS_MS = {
  fold: 120,
  flap: 560,
  seal: 980,
  mailboxIn: 1520,
  flightDelayAfterMailbox: 340,
  flightDuration: 680,
  postedHold: 680,
  leaveDuration: 420,
  reducedComplete: 750,
} as const;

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
  const [foldPhase, setFoldPhase] = useState<FoldPhase>('idle');
  const [modalOpen, setModalOpen] = useState(false);
  const [mailboxState, setMailboxState] = useState<MailboxState>('hidden');
  const [corner, setCorner] = useState<CornerSide>('corner-right');
  const [flyingActive, setFlyingActive] = useState(false);
  const [mounted, setMounted] = useState(false);
  useModalLock(Boolean(open && letter && modalOpen));

  const foldStageRef = useRef<HTMLDivElement | null>(null);
  const pillarSlotRef = useRef<HTMLDivElement | null>(null);
  const flyingEnvRef = useRef<HTMLDivElement | null>(null);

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
      setFoldPhase('idle');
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
      setFoldPhase('seal');
      setModalOpen(true);
      setMailboxState('hidden');
      setFlyingActive(false);
      playVintageSound('stamp', soundRef.current);
      const tDone = window.setTimeout(finishOnce, RITUAL_TIMINGS_MS.reducedComplete);
      return () => window.clearTimeout(tDone);
    }

    const chosenCorner: CornerSide = Math.random() < 0.5 ? 'corner-left' : 'corner-right';
    setCorner(chosenCorner);
    setFoldPhase('idle');
    setModalOpen(true);
    setMailboxState('hidden');
    setFlyingActive(false);
    playVintageSound('paper', soundRef.current);

    let cancelled = false;
    let rafId: number | null = null;
    const timers: number[] = [];

    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
      timers.push(id);
    };

    schedule(() => {
      setFoldPhase('fold');
    }, RITUAL_TIMINGS_MS.fold);

    schedule(() => {
      setFoldPhase('flap');
      playVintageSound('paper', soundRef.current);
    }, RITUAL_TIMINGS_MS.flap);

    schedule(() => {
      setFoldPhase('seal');
      playVintageSound('stamp', soundRef.current);
    }, RITUAL_TIMINGS_MS.seal);

    schedule(() => {
      const rect = foldStageRef.current?.getBoundingClientRect();
      const startX =
        rect && rect.width > 0 ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const startY =
        rect && rect.height > 0 ? rect.top + rect.height / 2 : window.innerHeight / 2;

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
        const ctrlX = (startX + endX) / 2;
        const ctrlY = Math.min(startY, endY) - 110;
        const tiltSign = chosenCorner === 'corner-right' ? 1 : -1;

        flyingEl.style.opacity = '1';
        flyingEl.style.transform = `translate3d(${(startX - 56).toFixed(1)}px, ${(startY - 35).toFixed(1)}px, 0) rotate(0deg) scale(1)`;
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
          const x = inv * inv * startX + 2 * inv * t * ctrlX + t * t * endX;
          const y = inv * inv * startY + 2 * inv * t * ctrlY + t * t * endY;
          const scale = 1 - 0.62 * t;
          const rot = tiltSign * (Math.sin(t * Math.PI) * 18 + t * 8);
          const opacity = rawT > 0.85 ? Math.max(0, 1 - (rawT - 0.85) / 0.15) : 1;

          flyingEl.style.transform = `translate3d(${(x - 56).toFixed(1)}px, ${(y - 35).toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
          flyingEl.style.opacity = String(opacity);

          if (rawT < 1) {
            rafId = window.requestAnimationFrame(stepFlight);
          } else {
            setFlyingActive(false);
            flyingEl.style.transform = '';
            flyingEl.style.opacity = '';
            setMailboxState('posted');
            playVintageSound('stamp', soundRef.current);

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
  const destShort = dest.name.split(' (')[0];
  const sealInitials =
    letter.senderType === 'ANONYMOUS' && isDefaultAnonymousSenderName(letter.senderName)
      ? 'AN'
      : getInitials(letter.senderName);
  const stepIndex =
    foldPhase === 'idle' ? 0 : foldPhase === 'fold' ? 1 : foldPhase === 'flap' ? 2 : 3;

  const ritualTitle =
    foldPhase === 'seal'
      ? 'Wax Seal Pressed'
      : foldPhase === 'flap'
        ? 'Closing Envelope Flap...'
        : 'Tri-Folding Stationery...';

  const ritualSub =
    foldPhase === 'seal'
      ? `Dispatched via ${letter.carrier} · Due ${format1886Date(letter.arrivesAtMs)}`
      : `Tucking letter into envelope for ${destShort}`;

  const stageClass = [
    'fold-stage',
    stepIndex >= 1 ? 'step-fold' : '',
    stepIndex >= 2 ? 'step-flap' : '',
    stepIndex >= 3 ? 'step-seal' : '',
  ]
    .filter(Boolean)
    .join(' ');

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
          className="modal-backdrop open ritual-portal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ritualTitle"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="ritual-box">
            <div className="ritual-header-row">
              <div className="ritual-step-dots" aria-hidden="true">
                {[1, 2, 3].map((idx) => (
                  <span
                    key={idx}
                    className={`ritual-step-dot${stepIndex >= idx ? ' active' : ''}`}
                  />
                ))}
              </div>
              <button type="button" className="ritual-skip-btn" onClick={finishOnce}>
                <span>Skip</span>
                <ArrowRightIcon className="btn-svg-ico btn-ico-xs" />
              </button>
            </div>

            <div id="foldStage" ref={foldStageRef} className={stageClass}>
              <div className="fold-envelope-assembly" style={{ '--letter-font': (FONT_MAP[letter.font] ?? FONT_MAP['font-literary']).cssFamily } as React.CSSProperties}>
                <div className="fold-env-back" aria-hidden="true" />

                <div
                  id="foldLetterSheet"
                  className={`fold-letter-sheet ${letter.paper} ${letter.ink} ${letter.font}`}
                >
                  <div className="fold-sheet-crease" aria-hidden="true" />
                  <div id="foldLetterSalutation" className="fold-sheet-salutation">
                    {letter.salutation}
                  </div>
                  <div id="foldLetterExcerpt" className="fold-sheet-excerpt">
                    {(() => {
                      const plain = stripInlineFormat(letter.body);
                      return `${plain.slice(0, 110)}${plain.length > 110 ? '…' : ''}`;
                    })()}
                  </div>
                </div>

                <div className="fold-env-pocket" aria-hidden="true">
                  <svg viewBox="0 0 280 175" preserveAspectRatio="none" className="fold-pocket-svg">
                    <polygon points="0,0 140,104 0,175" fill="#DFCEA9" stroke="#241C18" strokeWidth="1.5" />
                    <polygon points="280,0 140,104 280,175" fill="#D9C69F" stroke="#241C18" strokeWidth="1.5" />
                    <polygon points="0,175 140,94 280,175" fill="#E8D8B8" stroke="#241C18" strokeWidth="1.8" />
                  </svg>
                  <div className="fold-env-address-tag">
                    <span>{letter.recipientName}</span>
                    <small>{destShort}</small>
                  </div>
                </div>

                <div className="fold-env-flap" aria-hidden="true">
                  <svg viewBox="0 0 280 102" preserveAspectRatio="none" className="fold-flap-svg">
                    <polygon points="0,0 280,0 140,98" fill="#E5D4B2" stroke="#241C18" strokeWidth="2" />
                    <line x1="12" y1="6" x2="140" y2="88" stroke="#241C18" strokeWidth="0.7" opacity="0.28" />
                    <line x1="268" y1="6" x2="140" y2="88" stroke="#241C18" strokeWidth="0.7" opacity="0.28" />
                  </svg>
                </div>

                <div className="fold-stamp-mark" aria-hidden="true">
                  <StampSvg stampId={letter.stamp} size={34} />
                </div>

                <div className="fold-postmark-ring" aria-hidden="true">
                  <span>{originHidden ? 'PRIVATE' : origin.name.split(' ')[0].slice(0, 8).toUpperCase()}</span>
                  <strong>{new Date(letter.sentAtMs).getFullYear()}</strong>
                </div>

                <div id="ritualSealGraphic" className="fold-seal-stamp">
                  <WaxSealSvg
                    sealId={letter.seal}
                    initials={sealInitials}
                    size={46}
                    color={letter.waxColor}
                  />
                </div>
              </div>
            </div>

            <div id="ritualTitle" className="ritual-title">
              {ritualTitle}
            </div>
            <div id="ritualSub" className="ritual-sub">
              {ritualSub}
            </div>
            <div className="ritual-route-pill">
              <span>
                {originHidden
                  ? `Origin hidden → ${destShort}`
                  : `${origin.name.split(' (')[0]} → ${destShort}`}
              </span>
              <span>·</span>
              <span>{letter.carrier}</span>
              <span>·</span>
              <span>{formatDurationMs(letter.arrivesAtMs - letter.sentAtMs)}</span>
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
          <div id="pillarMailSlot" ref={pillarSlotRef} className="pillar-slot-target" aria-hidden="true" />
        </div>
      </div>

      <div
        id="flyingPostEnvelope"
        ref={flyingEnvRef}
        className={`flying-post-envelope${flyingActive ? ' active' : ''}`}
        aria-hidden="true"
      >
        <svg width="108" height="66" viewBox="0 0 108 66" fill="none">
          <path d="M0 0L54 36L108 0" stroke="#241C18" strokeWidth="1.6" fill="#DFCEA9" />
          <path d="M0 66L38 30M108 66L70 30" stroke="#5A4B3F" strokeWidth="1.1" />
          <circle
            id="flyingSealDot"
            cx="54"
            cy="35"
            r="8"
            fill={letter.waxColor || '#7A1F1F'}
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
