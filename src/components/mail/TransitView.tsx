'use client';

import React, { useMemo, useState } from 'react';
import type { LetterRecord } from '@/types/postal';
import { ArrowDownLeftIcon, ArrowUpRightIcon } from '@/components/icons/PostalIcons';
import { EnvelopeCard } from '@/components/mail/EnvelopeCard';

type TransitFilter = 'all' | 'incoming' | 'outgoing';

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
  const [filter, setFilter] = useState<TransitFilter>('all');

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

  const incoming = useMemo(
    () => inTransit.filter((l) => l.direction === 'incoming'),
    [inTransit]
  );
  const outgoing = useMemo(
    () => inTransit.filter((l) => l.direction === 'outgoing'),
    [inTransit]
  );

  const visibleList = filter === 'incoming' ? incoming : filter === 'outgoing' ? outgoing : inTransit;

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
        <div className="transit-view-wrap">
          <div className="transit-filter-bar" role="tablist" aria-label="Filter in-transit mail">
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              className={`transit-filter-pill${filter === 'all' ? ' active' : ''}`}
              onClick={() => setFilter('all')}
            >
              <span>All</span>
              <span className="transit-filter-count">{inTransit.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'incoming'}
              className={`transit-filter-pill incoming${filter === 'incoming' ? ' active' : ''}`}
              onClick={() => setFilter('incoming')}
            >
              <ArrowDownLeftIcon className="btn-svg-ico btn-ico-xs" />
              <span>Receiving</span>
              <span className="transit-filter-count">{incoming.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'outgoing'}
              className={`transit-filter-pill outgoing${filter === 'outgoing' ? ' active' : ''}`}
              onClick={() => setFilter('outgoing')}
            >
              <ArrowUpRightIcon className="btn-svg-ico btn-ico-xs" />
              <span>Sending</span>
              <span className="transit-filter-count">{outgoing.length}</span>
            </button>
          </div>

          {filter === 'all' && incoming.length > 0 && outgoing.length > 0 ? (
            <div className="transit-grouped-lists">
              <div className="transit-group-block">
                <div className="transit-group-heading incoming">
                  <span className="env-dir-dot" aria-hidden="true" />
                  <span>Receiving · On The Way To You ({incoming.length})</span>
                </div>
                <div className={`envelope-grid${incoming.length === 1 ? ' single-item' : ''}`}>
                  {incoming.map((l) => (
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
              </div>

              <div className="transit-group-block">
                <div className="transit-group-heading outgoing">
                  <ArrowUpRightIcon className="btn-svg-ico btn-ico-xs" />
                  <span>Sending · Dispatched By You ({outgoing.length})</span>
                </div>
                <div className={`envelope-grid${outgoing.length === 1 ? ' single-item' : ''}`}>
                  {outgoing.map((l) => (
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
              </div>
            </div>
          ) : visibleList.length === 0 ? (
            <div className="empty-ledger">
              <h3>
                {filter === 'incoming' ? 'No Incoming Mail On The Way' : 'No Outgoing Dispatches'}
              </h3>
              <p>
                {filter === 'incoming'
                  ? 'No letters are currently traveling toward your Postbox.'
                  : 'You have no outgoing letters currently in transit.'}
              </p>
            </div>
          ) : (
            <div className={`envelope-grid${visibleList.length === 1 ? ' single-item' : ''}`}>
              {visibleList.map((l) => (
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
        </div>
      )}
    </>
  );
});
