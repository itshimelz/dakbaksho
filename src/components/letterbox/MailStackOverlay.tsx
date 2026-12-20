'use client';

import React from 'react';
import { getCityById } from '@/lib/constants/cities';
import { isOriginHidden } from '@/lib/postal/addressing';
import { pickPostcardVariant } from '@/lib/postal/postcard-variants';
import { INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import { format1886Date, format1886ShortDate, getInitials } from '@/lib/postal/transit';
import { PostcardCancelWaves, PostcardEmblem } from '@/components/postal/PostcardEmblem';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { ArrowRightIcon, CloseIcon, LetterboxIcon } from '@/components/icons/PostalIcons';
import type { LetterRecord } from '@/types/postal';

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
  if (!open || letters.length === 0) return null;

  return (
    <div id="mailStackOverlay" className="mail-stack-overlay open" role="dialog" aria-modal="true" aria-label="Newly Arrived Letters Stack">
      <div className="mail-stack-shell">
        <div className="mail-stack-header">
          <div className="mail-stack-counter-wrap">
            <span className="mail-stack-dot-live" aria-hidden="true" />
            <span className="mail-stack-counter">
              Post Box Stack · {letters.length} {letters.length === 1 ? 'Letter Waiting' : 'Letters Waiting'}
            </span>
          </div>
          <button type="button" className="mail-stack-close-btn" onClick={onClose}>
            <CloseIcon className="btn-svg-ico btn-ico-sm" />
            <span>Close</span>
          </button>
        </div>

        <div className="mail-stack-deck">
          {letters.slice(0, 4).map((letter, idx) => {
            const originHidden = isOriginHidden(letter);
            const origin = getCityById(letter.senderCity);
            const dest = getCityById(letter.recipientCity);
            const originShort = origin.name.split(' (')[0];
            const destShort = dest.name.split(' (')[0];
            const pMeta = PAPER_MAP[letter.paper];
            const iMeta = INK_MAP[letter.ink];
            const theme = pickPostcardVariant(letter, 'stack');
            const initials =
              letter.senderType === 'ANONYMOUS' && letter.senderName === 'An Anonymous Correspondent'
                ? 'AN'
                : getInitials(letter.senderName);
            return (
              <div
                key={letter.id}
                className={`stack-letter-card postcard-card pc-theme-${theme.id} pc-paper-${letter.paper} pc-ink-${letter.ink} pos-${idx}`}
                data-pc-theme={theme.id}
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
                      ? `FROM: UNDISCLOSED ORIGIN · ARRIVED ${format1886Date(letter.arrivesAtMs)}`
                      : `FROM: ${originShort} · ${origin.postCode} · ARRIVED ${format1886Date(letter.arrivesAtMs)}`}
                  </div>
                  <div className="pc-address-lines stack-pc-address">
                    <div className="stack-card-sender">{letter.senderName}</div>
                    <div className="stack-card-route">
                      {originHidden ? `Undisclosed Origin → ${destShort}` : `${originShort} → ${destShort}`}
                    </div>
                  </div>
                  <div className="stack-card-excerpt">
                    {pMeta.label} · {iMeta.label} Ink · Sealed
                  </div>
                </div>

                <div className="stack-card-bottom">
                  <span className="envelope-mode-badge" style={{ margin: 0 }}>{letter.carrier}</span>
                  <WaxSealSvg sealId={letter.seal} initials={initials} size={30} color={letter.waxColor} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mail-stack-controls">
          <button type="button" className="stack-btn-primary" onClick={() => onCollectOne(letters[0])}>
            <LetterboxIcon />
            <span>Collect to Inbox</span>
          </button>
          {letters.length > 1 && (
            <div className="mail-stack-secondary-row">
              <button type="button" className="stack-btn-secondary" onClick={onCycleNext}>
                <span>Next Letter</span>
                <ArrowRightIcon className="btn-svg-ico btn-ico-sm" />
              </button>
              <button type="button" className="stack-btn-secondary" disabled={collectBusy} onClick={onCollectAll}>
                {collectBusy ? 'Collecting...' : `Collect All (${letters.length})`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
