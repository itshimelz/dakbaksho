'use client';

import React, { useMemo, useState } from 'react';
import '@/app/styles/letterbox-envelope.css';
import type { LetterRecord } from '@/types/postal';
import { isRecalledWithinRetention } from '@/lib/postal/addressing';
import { hasLetterArrived } from '@/lib/postal/desk-state';
import {
  ArrowUpRightIcon,
} from '@/components/icons/PostalIcons';
import { EnvelopeCard } from '@/components/mail/EnvelopeCard';
import { TransitFilterControl, type TransitFilter } from '@/components/mail/TransitFilterControl';
import { Button } from '@/components/ui/primitives';
import {
  InlineErrorBanner,
  SkeletonEnvelopeGrid,
} from '@/components/ui/AsyncPrimitives';
import { InfoTip } from '@/components/ui/InfoTip';
import { GuestPassStrip } from '@/components/mail/GuestPassStrip';


export const TransitView = React.memo(function TransitView({
  letters,
  eraMs,
  onTrack,
  onRecall,
  onJumpDesk,
  onCopyPoBox,
  loading = false,
  refreshing = false,
  error = null,
  onRetry,
  isSignedIn = true,
  guestPassUrl = null,
  onCopyGuestCoupon,
  onResetGuestDesk,
  filter: controlledFilter,
  onFilterChange: controlledOnFilterChange,
  isVisible = true,
}: {
  letters: LetterRecord[];
  eraMs: number;
  onTrack?: (id: string) => void;
  onRecall?: (letter: LetterRecord) => void;
  onJumpDesk?: () => void;
  onCopyPoBox?: () => void;
  loading?: boolean;
  refreshing?: boolean;
  error?: string | null;
  onRetry?: () => void;
  isSignedIn?: boolean;
  guestPassUrl?: string | null;
  onCopyGuestCoupon?: (url: string) => void;
  onResetGuestDesk?: () => void;
  filter?: TransitFilter;
  onFilterChange?: (next: TransitFilter) => void;
  isVisible?: boolean;
}) {
  const [localFilter, setLocalFilter] = useState<TransitFilter>('all');
  const filter = controlledFilter ?? localFilter;
  const setFilter = controlledOnFilterChange ?? setLocalFilter;

  const inTransit = useMemo(
    () =>
      letters
        .filter(
          (l) =>
            !hasLetterArrived(l, eraMs) &&
            !l.quarantined &&
            l.deliveryState !== 'RECALLED' &&
            l.deliveryState !== 'QUARANTINED'
        )
        .sort((a, b) => a.arrivesAtMs - b.arrivesAtMs),
    [letters, eraMs]
  );

  const recalled = useMemo(
    () =>
      letters
        .filter(
          (l) =>
            l.direction === 'outgoing' &&
            l.deliveryState === 'RECALLED' &&
            isRecalledWithinRetention(l, eraMs)
        )
        .sort((a, b) => (b.recalledAtMs ?? b.sentAtMs) - (a.recalledAtMs ?? a.sentAtMs)),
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

  const hasAny = inTransit.length > 0 || recalled.length > 0;
  const visibleList =
    filter === 'incoming'
      ? incoming
      : filter === 'outgoing'
        ? outgoing
        : filter === 'recalled'
          ? recalled
          : inTransit;

  return (
    <>
      {error && (
        <InlineErrorBanner message={error} onRetry={onRetry} retrying={refreshing} />
      )}
      {hasAny && (
        <div className="filter-bar transit-filter-bar is-compact-mobile">
          <span className="letterbox-mobile-summary">
            {filter !== 'all'
              ? `${visibleList.length} ${filter === 'recalled' ? 'recalled' : `of ${inTransit.length} in transit`}`
              : inTransit.length > 0
                ? `${inTransit.length} in transit`
                : `${recalled.length} recalled`}
          </span>
          <TransitFilterControl
            filter={filter}
            onFilterChange={setFilter}
            counts={{
              all: inTransit.length,
              incoming: incoming.length,
              outgoing: outgoing.length,
              recalled: recalled.length,
            }}
          />
        </div>
      )}
      {!isSignedIn && guestPassUrl && onCopyGuestCoupon && (
        <GuestPassStrip
          guestPassUrl={guestPassUrl}
          onCopyGuestCoupon={onCopyGuestCoupon}
          onResetGuestDesk={onResetGuestDesk}
        />
      )}
      {loading && !hasAny ? (
        <SkeletonEnvelopeGrid count={4} />
      ) : !hasAny ? (
        <div className="empty-ledger">
          <h3>No dispatches in transit</h3>
          <p>
            Every posted letter has reached its destination. Write a new letter from the Writing Desk or share your PO Box.
          </p>
          <div className="empty-ledger-actions">
            {onJumpDesk && (
              <Button variant="primary" size="sm" onClick={onJumpDesk}>
                Write a letter
              </Button>
            )}
            {onCopyPoBox && (
              <Button variant="secondary" size="sm" onClick={onCopyPoBox}>
                Copy PO Box
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="transit-view-wrap">

          {filter === 'all' ? (
            <div className="transit-grouped-lists">
              {incoming.length > 0 && (
                <div className="transit-group-block">
                  <div className="transit-section-head incoming">
                    <span className="env-dir-dot" aria-hidden="true" />
                    <span>Receiving</span>
                    <span className="transit-section-count">{incoming.length}</span>
                    <span className="transit-section-rule" aria-hidden="true" />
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
                        isVisible={isVisible}
                      />
                    ))}
                  </div>
                </div>
              )}

              {outgoing.length > 0 && (
                <div className="transit-group-block">
                  <div className="transit-section-head outgoing">
                    <ArrowUpRightIcon className="btn-svg-ico btn-ico-xs" />
                    <span>Sending</span>
                    <span className="transit-section-count">{outgoing.length}</span>
                    <InfoTip
                      align="left"
                      label="About sent mail"
                      text={
                        isSignedIn
                          ? 'Queued letters can be recalled within 5 minutes of sending before they leave the post office.'
                          : 'Letters posted without an account include a private reply link saved on this device.'
                      }
                    />
                    <span className="transit-section-rule" aria-hidden="true" />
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
                        isVisible={isVisible}
                      />
                    ))}
                  </div>
                </div>
              )}

              {recalled.length > 0 && (
                <div className="transit-group-block">
                  <div className="transit-section-head recalled">
                    <span>Recalled</span>
                    <span className="transit-section-count">{recalled.length}</span>
                    <InfoTip
                      align="left"
                      label="About recalled letters"
                      text="Recalled letters stay here for 7 days, then are removed automatically."
                    />
                    <span className="transit-section-rule" aria-hidden="true" />
                  </div>
                  <div className={`envelope-grid${recalled.length === 1 ? ' single-item' : ''}`}>
                    {recalled.map((l) => (
                      <EnvelopeCard
                        key={l.id}
                        letter={l}
                        mode="recalled"
                        eraMs={eraMs}
                        isVisible={isVisible}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : filter === 'recalled' ? (
            recalled.length === 0 ? (
              <div className="empty-ledger">
                <h3>No recalled letters</h3>
                <p>Letters recalled within 5 minutes of sending stay here for 7 days, then are removed automatically.</p>
              </div>
            ) : (
              <div className="transit-grouped-lists">
                <div className="transit-group-block">
                  <div className="transit-section-head recalled">
                    <span>Recalled</span>
                    <span className="transit-section-count">{recalled.length}</span>
                    <InfoTip
                      align="left"
                      label="About recalled letters"
                      text="Recalled letters stay here for 7 days, then are removed automatically."
                    />
                    <span className="transit-section-rule" aria-hidden="true" />
                  </div>
                  <div className={`envelope-grid${recalled.length === 1 ? ' single-item' : ''}`}>
                    {recalled.map((l) => (
                      <EnvelopeCard
                        key={l.id}
                        letter={l}
                        mode="recalled"
                        eraMs={eraMs}
                        isVisible={isVisible}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )
          ) : visibleList.length === 0 ? (
            <div className="empty-ledger">
              <h3>
                {filter === 'incoming' ? 'No incoming mail on the way' : 'No outgoing dispatches'}
              </h3>
              <p>
                {filter === 'incoming'
                  ? 'No letters are currently traveling toward your Letterbox.'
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
                  isVisible={isVisible}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
});
