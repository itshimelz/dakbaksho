'use client';

import React, { useMemo } from 'react';
import type { LetterRecord } from '@/types/postal';
import { EnvelopeCard } from '@/components/mail/EnvelopeCard';

function almanacLabel(offsetMs: number): string {
  const offsetHours = Math.round(offsetMs / 3600000);
  if (offsetHours === 0) return 'Synced to live 1886 time';
  const days = Math.floor(offsetHours / 24);
  const rem = offsetHours % 24;
  return `Advanced +${days > 0 ? `${days}d ` : ''}${rem}h ahead of live 1886 clock`;
}

export const TransitView = React.memo(function TransitView({
  letters,
  eraMs,
  almanacOffsetMs,
  onAdvanceHours,
  onResetAlmanac,
  onTrack,
  onJumpDesk,
}: {
  letters: LetterRecord[];
  eraMs: number;
  almanacOffsetMs: number;
  onAdvanceHours: (hours: number) => void;
  onResetAlmanac: () => void;
  onTrack?: (id: string) => void;
  onJumpDesk?: () => void;
}) {
  const inTransit = useMemo(
    () =>
      letters
        .filter((l) => l.arrivesAtMs > eraMs)
        .sort((a, b) => a.arrivesAtMs - b.arrivesAtMs),
    [letters, eraMs]
  );

  return (
    <>
      <div className="folio-banner">
        <div className="folio-banner-media">
          <img
            src="/assets/images/royal-mail-steamer.jpg"
            alt="1886 Royal Mail paddle steamer, stone semaphore lighthouse, and overland steam packet"
            className="folio-banner-img folio-img-steamer"
            referrerPolicy="no-referrer"
          />
        </div>
        <div className="folio-banner-copy">
          <div className="folio-banner-kicker">Plate II · Overland Rail &amp; Maritime Packet Service</div>
          <h2 className="folio-banner-title">Active Dispatches in Transit</h2>
          <p className="folio-banner-desc">
            Track sealed correspondence travelling by foot post, horse coach, narrow-gauge railway, and twin-funnel Royal Mail steamers across 1886 geography.
          </p>
          <div className="folio-banner-meta">
            <span>{inTransit.length} {inTransit.length === 1 ? 'Packet' : 'Packets'} En Route</span>
            <span>·</span>
            <span>{almanacLabel(almanacOffsetMs)}</span>
          </div>
        </div>
      </div>

      <div className="almanac-bar">
        <div className="almanac-info">
          <strong>Almanac Preview Clock: </strong>
          <span id="almanacOffsetLabel">{almanacLabel(almanacOffsetMs)}</span>
        </div>
        <div className="almanac-actions">
          <button type="button" className="icon-btn" onClick={() => onAdvanceHours(6)}>
            +6 Hours
          </button>
          <button type="button" className="icon-btn" onClick={() => onAdvanceHours(24)}>
            +1 Day
          </button>
          <button type="button" className="icon-btn" onClick={() => onAdvanceHours(168)}>
            +7 Days
          </button>
          <button type="button" className="icon-btn" id="resetAlmanacBtn" onClick={onResetAlmanac}>
            Reset Clock
          </button>
        </div>
      </div>

      {inTransit.length === 0 ? (
        <div className="empty-ledger">
          <h3>No Dispatches Currently on the Road</h3>
          <p>
            Every posted letter has reached its destination post office. Compose a new letter from the Writing Desk.
          </p>
          <button type="button" className="icon-btn" onClick={onJumpDesk}>
            Return to Writing Desk
          </button>
        </div>
      ) : (
        <div className="envelope-grid">
          {inTransit.map((l) => (
            <EnvelopeCard key={l.id} letter={l} mode="transit" eraMs={eraMs} onTrack={onTrack} />
          ))}
        </div>
      )}
    </>
  );
});