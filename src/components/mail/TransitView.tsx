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
      <div className="almanac-bar">
        <div className="almanac-info">
          <strong>Almanac Preview Clock:</strong>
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