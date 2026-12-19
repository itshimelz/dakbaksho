'use client';

import React from 'react';
import { getCityById } from '@/lib/constants/cities';
import { INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import { format1886Date, getInitials } from '@/lib/postal/transit';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { LetterboxIcon } from '@/components/icons/PostalIcons';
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
            &times; Close
          </button>
        </div>

        <div className="mail-stack-deck">
          {letters.slice(0, 4).map((letter, idx) => {
            const origin = getCityById(letter.senderCity);
            const dest = getCityById(letter.recipientCity);
            const originShort = origin.name.split(' (')[0];
            const destShort = dest.name.split(' (')[0];
            const pMeta = PAPER_MAP[letter.paper];
            const iMeta = INK_MAP[letter.ink];
            return (
              <div key={letter.id} className={`stack-letter-card ${letter.paper} pos-${idx}`}>
                <svg className="env-seam-bg" viewBox="0 0 360 220" preserveAspectRatio="none" fill="none" aria-hidden="true">
                  <path d="M0 0L180 112L360 0" stroke="#5A4B3F" strokeWidth="1" strokeDasharray="4 3" />
                </svg>
                <div className="stack-card-top">
                  <div className="stack-card-from">
                    <div>FROM: {originShort} · {origin.postCode}</div>
                    <div>ARRIVED: {format1886Date(letter.arrivesAtMs)}</div>
                    <div className="stack-card-spec-tag">{pMeta.label} · {iMeta.label} Ink</div>
                  </div>
                  <StampSvg stampId={letter.stamp} size={38} />
                </div>
                <div className="stack-card-mid">
                  <div className="stack-card-sender">{letter.senderName}</div>
                  <div className="stack-card-route">{originShort} &rarr; {destShort}</div>
                  <div className="stack-card-excerpt">Sealed · Collect &amp; Break Seal to Read</div>
                </div>
                <div className="stack-card-bottom">
                  <span className="envelope-mode-badge" style={{ margin: 0 }}>{letter.carrier}</span>
                  <WaxSealSvg sealId={letter.seal} initials={getInitials(letter.senderName)} size={36} color={letter.waxColor} />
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
                Next Letter &rarr;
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
