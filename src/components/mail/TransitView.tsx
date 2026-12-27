'use client';

import React, { useMemo, useState } from 'react';
import {
  guestCouponToLetterRecord,
  type GuestCouponReceipt,
} from '@/lib/postal/guest-coupons';
import type { LetterRecord } from '@/types/postal';
import { isRecalledWithinRetention } from '@/lib/postal/addressing';
import { hasLetterArrived } from '@/lib/postal/desk-state';
import {
  ArrowDownLeftIcon,
  ArrowLeftIcon,
  ArrowUpRightIcon,
  ClockIcon,
} from '@/components/icons/PostalIcons';
import { EnvelopeCard } from '@/components/mail/EnvelopeCard';
import { Button } from '@/components/ui/primitives';
import {
  InlineErrorBanner,
  RefreshButton,
  SkeletonEnvelopeGrid,
} from '@/components/ui/AsyncPrimitives';
import { InfoTip } from '@/components/ui/InfoTip';

type TransitFilter = 'all' | 'incoming' | 'outgoing' | 'recalled';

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
  guestCoupons = [],
  guestPassUrl = null,
  onCopyGuestCoupon,
  onResetGuestDesk,
  onOpenLetterbox,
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
  guestCoupons?: GuestCouponReceipt[];
  guestPassUrl?: string | null;
  onCopyGuestCoupon?: (url: string) => void;
  onResetGuestDesk?: () => void;
  onOpenLetterbox?: () => void;
}) {
  const [filter, setFilter] = useState<TransitFilter>('all');
  const [showDeliveredGuest, setShowDeliveredGuest] = useState(false);

  const guestCouponLetters = useMemo(() => {
    if (isSignedIn || guestCoupons.length === 0) return [];
    return guestCoupons.map(guestCouponToLetterRecord);
  }, [isSignedIn, guestCoupons]);

  const activeGuestCoupons = useMemo(
    () => guestCouponLetters.filter((l) => l.arrivesAtMs > eraMs),
    [guestCouponLetters, eraMs]
  );
  const deliveredGuestCoupons = useMemo(
    () => guestCouponLetters.filter((l) => l.arrivesAtMs <= eraMs),
    [guestCouponLetters, eraMs]
  );

  const inTransit = useMemo(() => {
    const activeLetters = letters.filter(
      (l) =>
        !hasLetterArrived(l, eraMs) &&
        !l.quarantined &&
        l.deliveryState !== 'RECALLED' &&
        l.deliveryState !== 'QUARANTINED'
    );
    return [...activeGuestCoupons, ...activeLetters].sort((a, b) => a.arrivesAtMs - b.arrivesAtMs);
  }, [letters, activeGuestCoupons, eraMs]);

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

  const hasAny = inTransit.length > 0 || recalled.length > 0 || deliveredGuestCoupons.length > 0;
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
          <div className="transit-bar-row">
            <div className="transit-filter-bar" role="tablist" aria-label="Filter transit mail">
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'all'}
                aria-label={`All (${inTransit.length})`}
                className={`transit-filter-pill${filter === 'all' ? ' active' : ''}`}
                onClick={() => setFilter('all')}
              >
                <span className="transit-filter-head">
                  <ClockIcon className="btn-svg-ico btn-ico-xs" />
                  <span className="transit-filter-count">{inTransit.length}</span>
                </span>
                <span className="transit-filter-label">All</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'incoming'}
                aria-label={`Receiving (${incoming.length})`}
                className={`transit-filter-pill incoming${filter === 'incoming' ? ' active' : ''}`}
                onClick={() => setFilter('incoming')}
              >
                <span className="transit-filter-head">
                  <ArrowDownLeftIcon className="btn-svg-ico btn-ico-xs" />
                  <span className="transit-filter-count">{incoming.length}</span>
                </span>
                <span className="transit-filter-label">Receiving</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'outgoing'}
                aria-label={`Sending (${outgoing.length})`}
                className={`transit-filter-pill outgoing${filter === 'outgoing' ? ' active' : ''}`}
                onClick={() => setFilter('outgoing')}
              >
                <span className="transit-filter-head">
                  <ArrowUpRightIcon className="btn-svg-ico btn-ico-xs" />
                  <span className="transit-filter-count">{outgoing.length}</span>
                </span>
                <span className="transit-filter-label">Sending</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'recalled'}
                aria-label={`Recalled (${recalled.length})`}
                className={`transit-filter-pill recalled${filter === 'recalled' ? ' active' : ''}`}
                onClick={() => setFilter('recalled')}
              >
                <span className="transit-filter-head">
                  <ArrowLeftIcon className="btn-svg-ico btn-ico-xs" />
                  <span className="transit-filter-count">{recalled.length}</span>
                </span>
                <span className="transit-filter-label">Recalled</span>
              </button>
            </div>
            {onRetry && <RefreshButton isFetching={refreshing} onRefresh={onRetry} />}
          </div>
          {!isSignedIn && guestPassUrl && onCopyGuestCoupon && (
            <div className="guest-pass-strip">
              <span className="guest-pass-strip-text">
                Private Desk · One link for all sent letters &amp; replies
              </span>
              <div className="guest-pass-strip-actions">
                <button
                  type="button"
                  className="env-track-btn"
                  onClick={() => onCopyGuestCoupon(guestPassUrl)}
                >
                  Copy Desk Link
                </button>
                {onResetGuestDesk && (
                  <button
                    type="button"
                    className="env-track-btn"
                    onClick={onResetGuestDesk}
                  >
                    New Desk
                  </button>
                )}
              </div>
            </div>
          )}

          {filter === 'all' ? (
            <div className="transit-grouped-lists">
              {incoming.length > 0 && (
                <div className="transit-group-block">
                  <div className="transit-group-heading incoming">
                    <span className="env-dir-dot" aria-hidden="true" />
                    <span>Receiving · On the way to you ({incoming.length})</span>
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
                        onCopyReplyLink={onCopyGuestCoupon}
                        onOpenLetterbox={onOpenLetterbox}
                      />
                    ))}
                  </div>
                </div>
              )}

              {outgoing.length > 0 && (
                <div className="transit-group-block">
                  <div className="transit-group-heading outgoing">
                    <ArrowUpRightIcon className="btn-svg-ico btn-ico-xs" />
                    <span className="field-caption-inline">
                      <span>Sending · Dispatched by you ({outgoing.length})</span>
                      <InfoTip
                        align="left"
                        label="About sent mail"
                        text={
                          isSignedIn
                            ? 'Queued letters can be recalled within 5 minutes of sending before they leave the post office.'
                            : 'Letters posted without an account include a private reply link saved on this device.'
                        }
                      />
                    </span>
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
                        onCopyReplyLink={onCopyGuestCoupon}
                        onOpenLetterbox={onOpenLetterbox}
                      />
                    ))}
                  </div>
                </div>
              )}

              {deliveredGuestCoupons.length > 0 && (
                <div className="transit-group-block">
                  <div className="transit-group-heading outgoing">
                    <span className="field-caption-inline">
                      <span>Delivered · Private Desk ({deliveredGuestCoupons.length})</span>
                      <button
                        type="button"
                        className="env-track-btn"
                        onClick={() => setShowDeliveredGuest((v) => !v)}
                      >
                        {showDeliveredGuest || inTransit.length === 0 ? 'Hide' : 'Show'}
                      </button>
                    </span>
                  </div>
                  {(showDeliveredGuest || inTransit.length === 0) && (
                    <div
                      className={`envelope-grid${deliveredGuestCoupons.length === 1 ? ' single-item' : ''}`}
                    >
                      {deliveredGuestCoupons.map((l) => (
                        <EnvelopeCard
                          key={l.id}
                          letter={l}
                          mode="transit"
                          eraMs={eraMs}
                          onTrack={onTrack}
                          onRecall={onRecall}
                          onCopyReplyLink={onCopyGuestCoupon}
                          onOpenLetterbox={onOpenLetterbox}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {recalled.length > 0 && (
                <div className="transit-group-block">
                  <div className="transit-group-heading recalled">
                    <span className="field-caption-inline">
                      <span>Recalled ({recalled.length})</span>
                      <InfoTip
                        align="left"
                        label="About recalled letters"
                        text="Recalled letters stay here for 7 days, then are removed automatically."
                      />
                    </span>
                  </div>
                  <div className={`envelope-grid${recalled.length === 1 ? ' single-item' : ''}`}>
                    {recalled.map((l) => (
                      <EnvelopeCard
                        key={l.id}
                        letter={l}
                        mode="recalled"
                        eraMs={eraMs}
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
                  <div className="transit-group-heading recalled">
                    <span className="field-caption-inline">
                      <span>Recalled ({recalled.length})</span>
                      <InfoTip
                        align="left"
                        label="About recalled letters"
                        text="Recalled letters stay here for 7 days, then are removed automatically."
                      />
                    </span>
                  </div>
                  <div className={`envelope-grid${recalled.length === 1 ? ' single-item' : ''}`}>
                    {recalled.map((l) => (
                      <EnvelopeCard
                        key={l.id}
                        letter={l}
                        mode="recalled"
                        eraMs={eraMs}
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
                  onCopyReplyLink={onCopyGuestCoupon}
                        onOpenLetterbox={onOpenLetterbox}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
});
