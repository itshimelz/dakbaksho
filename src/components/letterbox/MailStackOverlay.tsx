'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { getCityById } from '@/lib/constants/cities';
import { isDefaultAnonymousSenderName, isOriginHidden } from '@/lib/postal/addressing';
import { pickPostcardVariant } from '@/lib/postal/postcard-variants';
import { FONT_MAP, INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import { format1886Date, format1886ShortDate, getInitials } from '@/lib/postal/transit';
import { PostcardCancelWaves, PostcardEmblem } from '@/components/postal/PostcardEmblem';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { ArrowRightIcon, CloseIcon, LetterboxIcon } from '@/components/icons/PostalIcons';
import { Button } from '@/components/ui/primitives';
import type { LetterRecord } from '@/types/postal';

type LeavingState = {
  id: string;
  mode: 'cycle' | 'collect';
} | null;

export function MailStackOverlay({
  open,
  letters,
  collectBusy = false,
  onClose,
  onCollectOne,
  onCycleNext,
  onCollectAll,
}: {
  open: boolean;
  letters: LetterRecord[];
  collectBusy?: boolean;
  onClose: () => void;
  onCollectOne: (letter: LetterRecord) => void;
  onCycleNext: () => void;
  onCollectAll: () => void;
}) {
  const [leaving, setLeaving] = useState<LeavingState>(null);
  useModalLock(Boolean(open && letters.length > 0));
  const [activeDotIdx, setActiveDotIdx] = useState(0);
  const timerRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setLeaving(null);
      setActiveDotIdx(0);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (letters.length > 0 && activeDotIdx >= letters.length) {
      setActiveDotIdx(0);
    }
  }, [letters.length, activeDotIdx]);

  if (!open || letters.length === 0) return null;

  const isReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const triggerCycle = () => {
    if (leaving || letters.length <= 1 || collectBusy) return;
    const top = letters[0];
    if (isReducedMotion()) {
      setActiveDotIdx((prev) => (prev + 1) % letters.length);
      onCycleNext();
      return;
    }
    setLeaving({ id: top.id, mode: 'cycle' });
    timerRef.current = window.setTimeout(() => {
      setActiveDotIdx((prev) => (prev + 1) % letters.length);
      onCycleNext();
      setLeaving(null);
      timerRef.current = null;
    }, 270);
  };

  const triggerCollectOne = () => {
    if (leaving || collectBusy) return;
    const top = letters[0];
    if (isReducedMotion() || letters.length === 1) {
      onCollectOne(top);
      return;
    }
    setLeaving({ id: top.id, mode: 'collect' });
    timerRef.current = window.setTimeout(() => {
      onCollectOne(top);
      setLeaving(null);
      timerRef.current = null;
    }, 280);
  };

  const visibleCards = letters.slice(0, 4);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      id="mailStackOverlay"
      className="mail-stack-overlay open"
      role="dialog"
      aria-modal="true"
      aria-label="Newly Arrived Letters Stack"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget && !leaving) {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div className="mail-stack-shell">
        <div className="mail-stack-header">
          <div className="mail-stack-counter-wrap">
            <span className="mail-stack-dot-live" aria-hidden="true" />
            <span className="mail-stack-counter">
              Waiting stack · {letters.length} {letters.length === 1 ? 'letter' : 'letters'} ready
            </span>
          </div>
          <button type="button" className="mail-stack-close-btn" onClick={onClose}>
            <CloseIcon className="btn-svg-ico btn-ico-sm" />
            <span>Close</span>
          </button>
        </div>

        <div
          className={`mail-stack-deck${leaving ? ' is-shifting' : ''}`}
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null) return;
            const dx = (e.changedTouches[0]?.clientX ?? touchStartXRef.current) - touchStartXRef.current;
            touchStartXRef.current = null;
            if (Math.abs(dx) > 42 && letters.length > 1) {
              triggerCycle();
            }
          }}
        >
          {visibleCards.map((letter, idx) => {
            const originHidden = isOriginHidden(letter);
            const origin = getCityById(letter.senderCity);
            const dest = getCityById(letter.recipientCity);
            const originShort = origin.name.split(' (')[0];
            const destShort = dest.name.split(' (')[0];
            const pMeta = PAPER_MAP[letter.paper];
            const iMeta = INK_MAP[letter.ink];
            const theme = pickPostcardVariant(letter, 'stack');
            const initials =
              letter.senderType === 'ANONYMOUS' && isDefaultAnonymousSenderName(letter.senderName)
                ? 'AN'
                : getInitials(letter.senderName);

            const isLeavingCard = leaving?.id === letter.id;
            const effectivePos = leaving && !isLeavingCard ? Math.max(0, idx - 1) : idx;
            const leaveClass = isLeavingCard
              ? leaving.mode === 'cycle'
                ? ' anim-swap-out'
                : ' anim-to-inbox'
              : '';

            return (
              <div
                key={letter.id}
                className={`stack-letter-card postcard-card pc-theme-${theme.id} pc-paper-${letter.paper} pc-ink-${letter.ink} pos-${effectivePos}${leaveClass}`}
                style={{ '--letter-font': (FONT_MAP[letter.font] ?? FONT_MAP['font-literary']).cssFamily } as React.CSSProperties}
                data-pc-theme={theme.id}
                onClick={() => {
                  if (idx > 0 && letters.length > 1) {
                    triggerCycle();
                  }
                }}
              >
                <div className="pc-top">
                  <div className="pc-brand-col">
                    <div className="pc-header-row">
                      <PostcardEmblem emblem={theme.emblem} />
                      <span className="pc-header-wordmark">{theme.headerLabel}</span>
                    </div>
                    <span className={`pc-rubber-stamp tone-${theme.stampTone}`}>
                      ARRIVED
                    </span>
                  </div>
                  <div className="pc-postage-col">
                    <PostcardCancelWaves />
                    <div className="postmark-circle pc-postmark">
                      <span>{originHidden ? 'PRIVATE' : originShort}</span>
                      <span>{format1886ShortDate(letter.arrivesAtMs)}</span>
                    </div>
                    <div className="pc-stamp-slot">
                      <StampSvg stampId={letter.stamp} size={36} />
                    </div>
                  </div>
                </div>

                <div className="stack-card-mid">
                  <div className="stack-card-from">
                    {originHidden
                      ? `FROM: ORIGIN HIDDEN · ARRIVED ${format1886Date(letter.arrivesAtMs)}`
                      : `FROM: ${originShort} · ${origin.postCode} · ARRIVED ${format1886Date(letter.arrivesAtMs)}`}
                  </div>
                  <div className="pc-address-lines stack-pc-address">
                    <div className="stack-card-sender">{letter.senderName}</div>
                    <div className="stack-card-route">
                      {originHidden ? `Origin hidden → ${destShort}` : `${originShort} → ${destShort}`}
                    </div>
                  </div>
                  <div className="stack-card-excerpt">
                    {pMeta.label} · {iMeta.label} Ink · Sealed
                  </div>
                </div>

                <div className="stack-card-bottom">
                  <span className="envelope-mode-badge is-flush">{letter.carrier}</span>
                  <WaxSealSvg sealId={letter.seal} initials={initials} size={30} color={letter.waxColor} />
                </div>
              </div>
            );
          })}
        </div>

        {letters.length > 1 && (
          <div className="mail-stack-dots" aria-hidden="true">
            {letters.slice(0, 6).map((_, dotIdx) => (
              <span
                key={dotIdx}
                className={`stack-dot${dotIdx === activeDotIdx % Math.min(letters.length, 6) ? ' active' : ''}`}
              />
            ))}
          </div>
        )}

        <div className="mail-stack-controls">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            className="stack-btn-primary"
            disabled={Boolean(leaving) || collectBusy}
            leftIcon={<LetterboxIcon />}
            onClick={triggerCollectOne}
          >
            Collect to Letterbox
          </Button>
          {letters.length > 1 && (
            <div className="mail-stack-secondary-row">
              <Button
                variant="secondary"
                size="md"
                className="stack-btn-secondary"
                disabled={Boolean(leaving) || collectBusy}
                rightIcon={<ArrowRightIcon className="btn-svg-ico btn-ico-sm" />}
                onClick={triggerCycle}
              >
                Next letter
              </Button>
              <Button
                variant="secondary"
                size="md"
                className="stack-btn-secondary"
                disabled={Boolean(leaving) || collectBusy}
                onClick={onCollectAll}
              >
                {collectBusy ? 'Collecting...' : `Collect all (${letters.length})`}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
