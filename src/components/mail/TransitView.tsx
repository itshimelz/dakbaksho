'use client';

import React, { useMemo } from 'react';
import type { LetterRecord } from '@/types/postal';
import { EnvelopeCard } from '@/components/mail/EnvelopeCard';

export const TransitView = React.memo(function TransitView({
  letters,
  eraMs,
  onTrack,
  onRecall,
  onJumpDesk,
}: {
  letters: LetterRecord[];
  eraMs: number;
  onTrack?: (id: string) => void;
  onRecall?: (letter: LetterRecord) => void;
  onJumpDesk?: () => void;
}) {
  const inTransit = useMemo(
    () =>
      letters
        .filter(
          (l) =>
            l.arrivesAtMs > eraMs &&
            !l.quarantined &&
            l.deliveryState !== 'RECALLED' &&
            l.deliveryState !== 'QUARANTINED'
        )
        .sort((a, b) => a.arrivesAtMs - b.arrivesAtMs),
    [letters, eraMs]
  );

  return (
    <>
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
            <EnvelopeCard
              key={l.id}
              letter={l}
              mode="transit"
              eraMs={eraMs}
              onTrack={onTrack}
              onRecall={onRecall}
            />
          ))}
        </div>
      )}
    </>
  );
});
