'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { getCityById } from '@/lib/constants/cities';
import { FONT_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import {
  DEFAULT_ANONYMOUS_SENDER_NAME,
  isDefaultAnonymousSenderName,
  isOriginHidden,
} from '@/lib/postal/addressing';
import { pickPostcardVariant } from '@/lib/postal/postcard-variants';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import { format1886Date, getInitials } from '@/lib/postal/transit';
import { PostcardEmblem } from '@/components/postal/PostcardEmblem';
import { StampSvg } from '@/components/postal/StampSvg';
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
  inline = false,
  locked = false,
  kickerText,
  headingText,
  metaText,
  badgeText,
  footerTitle,
  footerSub,
  promptText,
  showStamp = false,
  showFrameBorder = false,
  onBeforeUnseal,
  belowContent,
}: {
  letter: LetterRecord | null;
  open: boolean;
  soundEnabled: boolean;
  onCancel: () => void;
  onUnsealed: (letter: LetterRecord) => void;
  inline?: boolean;
  locked?: boolean;
  kickerText?: string;
  headingText?: string;
  metaText?: string;
  badgeText?: string | null;
  footerTitle?: string;
  footerSub?: string;
  promptText?: string;
  showStamp?: boolean;
  showFrameBorder?: boolean;
  onBeforeUnseal?: () => Promise<LetterRecord | null>;
  belowContent?: React.ReactNode;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [subText, setSubText] = useState('Select the wax seal to break it and open the envelope.');
  const [mounted, setMounted] = useState(false);
  const [activeLetter, setActiveLetter] = useState<LetterRecord | null>(letter);
  useModalLock(Boolean(!inline && open && letter));
  const timersRef = useRef<number[]>([]);
  const runIdRef = useRef(0);
  const patternUid = useId().replace(/:/g, '');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (phase === 'idle') {
      setActiveLetter(letter);
    }
  }, [letter, phase]);

  useEffect(() => {
    if (!open || !letter) return;
    runIdRef.current += 1;
    setPhase('idle');
    setActiveLetter(letter);
    setSubText('Select the wax seal to break it and open the envelope.');
    return () => {
      runIdRef.current += 1;
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, [open, letter?.id]);

  useEffect(() => {
    if (inline || !open || !letter) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase === 'idle') {
        runIdRef.current += 1;
        timersRef.current.forEach((t) => window.clearTimeout(t));
        timersRef.current = [];
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inline, open, letter, phase, onCancel]);

  const currentLetter = activeLetter ?? letter;
  if (!open || !currentLetter) return null;
  if (!inline && !mounted) return null;

  const originHidden = isOriginHidden(currentLetter);
  const origin = getCityById(currentLetter.senderCity);
  const dest = getCityById(currentLetter.recipientCity);
  const originShort = origin.name.split(' (')[0];
  const destShort = dest.name.split(' (')[0];
  const theme = pickPostcardVariant(currentLetter, 'letterbox');
  const isExpressLetter = currentLetter.postage.toLowerCase().includes('express');
  const sealColor = currentLetter.waxColor || '#7A1F1F';
  const initials =
    currentLetter.senderType === 'ANONYMOUS' && isDefaultAnonymousSenderName(currentLetter.senderName)
      ? 'AN'
      : getInitials(currentLetter.senderName);
  const paperClass = currentLetter.paper || 'stock-cream';
  const frameClass = currentLetter.frame || 'frame-classic';
  const inkClass = currentLetter.ink || 'ink-sepia';
  const fontClass = currentLetter.font || 'font-literary';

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
    showFrameBorder ? frameClass : '',
    locked ? 'is-locked' : '',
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

  const closingLabel = currentLetter.closing?.trim() || 'Yours faithfully,';
  const senderDisplay =
    currentLetter.senderType === 'ANONYMOUS'
      ? currentLetter.senderName || DEFAULT_ANONYMOUS_SENDER_NAME
      : currentLetter.senderName || 'Correspondent';

  const resolvedKicker = kickerText ?? (isExpressLetter ? 'Express Dispatch' : 'Sealed Post');
  const resolvedHeading =
    headingText ?? (originHidden ? 'Anonymous letter' : `Letter from ${origin.name}`);
  const resolvedMeta = metaText ?? (inline ? undefined : subText);
  const resolvedFooterTitle = footerTitle ?? senderDisplay;
  const resolvedFooterSub =
    footerSub ??
    (originHidden ? `Origin hidden → ${destShort}` : `${originShort} → ${destShort}`);
  const hideInlinePrompt = phase !== 'idle';
  const resolvedPrompt =
    promptText ?? (locked ? 'Locked' : phase !== 'idle' ? 'Breaking seal…' : 'Tap to open');

  const linerPatternId = `flap-liner-${patternUid}`;

  function clearTimers() {
    runIdRef.current += 1;
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }

  function scheduleLetterRise(target: LetterRecord, runId: number) {
    const unfoldDelay = inline ? 620 : 680;
    const handoffDelay = inline ? 1280 : 1500;
    const doneDelay = inline ? 1400 : 1760;

    setPhase('letter-rising');
    setSubText('Drawing out your letter...');

    timersRef.current.push(
      window.setTimeout(() => {
        if (runIdRef.current !== runId) return;
        setPhase('letter-unfolding');
        setSubText('Unfolding your correspondence...');
        playVintageSound('paper', soundEnabled);
      }, unfoldDelay)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        if (runIdRef.current !== runId) return;
        setPhase('handoff');
      }, handoffDelay)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        if (runIdRef.current !== runId) return;
        onUnsealed(target);
        setPhase('idle');
        setSubText('Select the wax seal to break it and open the envelope.');
      }, doneDelay)
    );
  }

  function scheduleReveal(target: LetterRecord, runId: number, reducedMotion: boolean) {
    if (reducedMotion) {
      setPhase('handoff');
      timersRef.current.push(
        window.setTimeout(() => {
          if (runIdRef.current !== runId) return;
          onUnsealed(target);
          setPhase('idle');
        }, 220)
      );
      return;
    }

    setPhase('flap-open');
    setSubText('Opening envelope flap...');
    playVintageSound('paper', soundEnabled);

    const riseAt = inline ? 640 : 680;

    timersRef.current.push(
      window.setTimeout(() => {
        if (runIdRef.current !== runId) return;
        scheduleLetterRise(target, runId);
      }, riseAt)
    );
  }

  function breakSeal() {
    if (locked || phase !== 'idle' || !currentLetter) return;
    const baseTarget = currentLetter;
    clearTimers();
    const runId = runIdRef.current;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    playVintageSound('crack', soundEnabled);
    setPhase('seal-broken');
    setSubText('Breaking wax seal...');

    if (onBeforeUnseal) {
      let abortedEarly = false;
      const pendingOpen = onBeforeUnseal().catch(() => null);

      void pendingOpen.then((hydrated) => {
        if (runIdRef.current !== runId || hydrated) return;
        abortedEarly = true;
        clearTimers();
        setPhase('idle');
        setSubText('Select the wax seal to break it and open the envelope.');
      });

      if (reducedMotion) {
        void pendingOpen.then((hydrated) => {
          if (runIdRef.current !== runId || !hydrated) return;
          setActiveLetter(hydrated);
          scheduleReveal(hydrated, runId, true);
        });
        return;
      }

      const flapAt = 420;
      const riseAt = inline ? 640 : 680;

      timersRef.current.push(
        window.setTimeout(() => {
          if (runIdRef.current !== runId || abortedEarly) return;
          setPhase('flap-open');
          setSubText('Opening envelope flap...');
          playVintageSound('paper', soundEnabled);

          timersRef.current.push(
            window.setTimeout(() => {
              if (runIdRef.current !== runId || abortedEarly) return;
              void pendingOpen.then((hydrated) => {
                if (runIdRef.current !== runId || abortedEarly) return;
                if (!hydrated) {
                  setPhase('idle');
                  setSubText('Select the wax seal to break it and open the envelope.');
                  return;
                }
                setActiveLetter(hydrated);
                scheduleLetterRise(hydrated, runId);
              });
            }, riseAt)
          );
        }, flapAt)
      );
      return;
    }

    if (reducedMotion) {
      scheduleReveal(baseTarget, runId, true);
      return;
    }

    timersRef.current.push(
      window.setTimeout(() => {
        if (runIdRef.current !== runId) return;
        scheduleReveal(baseTarget, runId, false);
      }, 420)
    );
  }

  const content = (
    <div
      id="unsealModal"
      className={
        inline
          ? 'unseal-modal-backdrop unseal-inline-host'
          : 'modal-backdrop open unseal-modal-backdrop'
      }
      role={inline ? undefined : 'dialog'}
      aria-modal={inline ? undefined : 'true'}
      aria-labelledby="unsealHeading"
      onClick={
        inline
          ? undefined
          : (e) => {
              e.stopPropagation();
              if (e.target === e.currentTarget && phase === 'idle') {
                e.preventDefault();
                clearTimers();
                onCancel();
              }
            }
      }
    >
      <div
        className={`unseal-stage${phase === 'handoff' ? ' is-handoff' : ''}${phase !== 'idle' ? ' is-opening' : ''}`}
      >
        <div className="unseal-stage-header">
          <div className="unseal-stage-kicker">{resolvedKicker}</div>
          <h2 id="unsealHeading" className="stage-caption">
            {resolvedHeading}
          </h2>
          {resolvedMeta ? (
            <p id="unsealSub" className="stage-sub" aria-live="polite">
              {resolvedMeta}
            </p>
          ) : null}
          {badgeText && phase === 'idle' ? (
            <div className="unseal-stage-badge">{badgeText}</div>
          ) : null}
        </div>

        <div
          id="stageEnvelopeWrap"
          className={wrapClass}
          style={
            {
              '--letter-font': (FONT_MAP[currentLetter.font] ?? FONT_MAP['font-literary'])
                .cssFamily,
              '--env-paper-tex': `url('${(PAPER_MAP[currentLetter.paper] ?? PAPER_MAP['stock-cream']).textureUrl}')`,
            } as React.CSSProperties
          }
        >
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
                  {format1886Date(currentLetter.sentAtMs)}
                </span>
              </div>
              <div id="stageSlipSalutation" className="slip-salutation">
                {currentLetter.salutation}
              </div>
              <div id="stageSlipExcerpt" className="slip-excerpt">
                <FormattedLetterText text={currentLetter.body} />
              </div>
              <div className="slip-crease-fade" aria-hidden="true" />
              <div className="slip-crease-line" aria-hidden="true" />
            </div>

            <div className="slip-lower-panel" aria-hidden="true">
              <div className="slip-lower-seal">
                <WaxSealSvg
                  sealId={currentLetter.seal}
                  initials={initials}
                  size={28}
                  color={sealColor}
                />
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
              <polygon
                points="440,0 226,126 440,268"
                className="stage-env-wing stage-env-wing-right"
              />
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
              <div className="unseal-pc-sender">{resolvedFooterTitle}</div>
              <div className="unseal-pc-route">{resolvedFooterSub}</div>
            </div>

            {showStamp ? (
              <div className="unseal-pocket-stamp">
                <StampSvg stampId={currentLetter.stamp} size={36} />
              </div>
            ) : null}
          </div>

          {showFrameBorder ? (
            <div className={`unseal-frame-trim ${frameClass}`} aria-hidden="true" />
          ) : null}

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
                {locked ? (
                  <span className="unseal-flap-locked">Time-Locked</span>
                ) : isExpressLetter ? (
                  <span className="unseal-flap-express">Express</span>
                ) : null}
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
            aria-label={
              locked
                ? 'Wax seal is locked until the scheduled time'
                : 'Break wax seal and open envelope'
            }
            disabled={locked || phase !== 'idle'}
            onClick={breakSeal}
          >
            {!locked ? <span className="stage-wax-pulse" aria-hidden="true" /> : null}
            {phase === 'idle' ? (
              <span className="stage-wax-whole">
                <WaxSealSvg
                  sealId={currentLetter.seal}
                  initials={initials}
                  size={58}
                  color={sealColor}
                />
              </span>
            ) : (
              <span className="stage-wax-halves">
                <span className="wax-half wax-half-left">
                  <WaxSealSvg
                    sealId={currentLetter.seal}
                    initials={initials}
                    size={58}
                    color={sealColor}
                  />
                </span>
                <span className="wax-half wax-half-right">
                  <WaxSealSvg
                    sealId={currentLetter.seal}
                    initials={initials}
                    size={58}
                    color={sealColor}
                  />
                </span>
              </span>
            )}
          </button>
        </div>

        {inline ? (
          <div className={`unseal-inline-prompt${hideInlinePrompt ? ' is-hidden' : ''}`} aria-live="polite">
            {phase === 'seal-broken' ? 'Breaking seal…' : resolvedPrompt}
          </div>
        ) : (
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
        )}

        {belowContent}
      </div>
    </div>
  );

  if (inline) {
    return content;
  }

  return createPortal(content, document.body);
}
