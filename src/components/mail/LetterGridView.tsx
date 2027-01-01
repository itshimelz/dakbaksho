'use client';

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import '@/app/styles/letterbox-envelope.css';
import { getCityById } from '@/lib/constants/cities';
import { hasLetterArrived } from '@/lib/postal/desk-state';
import type { LetterRecord } from '@/types/postal';
import { ArrowLeftIcon } from '@/components/icons/PostalIcons';
import { EnvelopeCard, type EnvelopeContactState } from '@/components/mail/EnvelopeCard';
import { LetterboxFilterControl } from '@/components/mail/LetterboxFilterControl';
import { GuestPassStrip } from '@/components/mail/GuestPassStrip';
import { Button, EmptyState } from '@/components/ui/primitives';
import {
  InlineErrorBanner,
  SkeletonEnvelopeGrid,
} from '@/components/ui/AsyncPrimitives';

type LetterboxFilter = 'all' | 'unread' | 'contacts' | 'anonymous';

function toDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const LetterGridView = React.memo(function LetterGridView({
  letters,
  mode,
  eraMs,
  initialQuery = '',
  getContactState,
  onOpen,
  onWriteLetter,
  onCopyPoBox,
  onOpenLetterbox,
  onBackToProfile,
  loading = false,
  refreshing = false,
  error = null,
  onRetry,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  guestPassUrl = null,
  onCopyGuestCoupon,
  onResetGuestDesk,
  letterboxFilter: controlledFilter,
  onLetterboxFilterChange,
  selectedDateKey: controlledDateKey,
  onSelectedDateKeyChange,
}: {
  letters: LetterRecord[];
  mode: 'letterbox' | 'keepsakes';
  eraMs: number;
  initialQuery?: string;
  getContactState?: (letter: LetterRecord) => EnvelopeContactState;
  onOpen?: (id: string) => void;
  onWriteLetter?: () => void;
  onCopyPoBox?: () => void;
  onOpenLetterbox?: () => void;
  onBackToProfile?: () => void;
  loading?: boolean;
  refreshing?: boolean;
  error?: string | null;
  onRetry?: () => void;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  guestPassUrl?: string | null;
  onCopyGuestCoupon?: (url: string) => void;
  onResetGuestDesk?: () => void;
  letterboxFilter?: LetterboxFilter;
  onLetterboxFilterChange?: (next: LetterboxFilter) => void;
  selectedDateKey?: string | null;
  onSelectedDateKeyChange?: (next: string | null) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const deferredQuery = useDeferredValue(query);
  const [visibleCount, setVisibleCount] = useState(16);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [internalFilter, setInternalFilter] = useState<LetterboxFilter>('all');
  const [internalDateKey, setInternalDateKey] = useState<string | null>(null);
  const letterboxFilter = controlledFilter ?? internalFilter;
  const setLetterboxFilter = onLetterboxFilterChange ?? setInternalFilter;
  const selectedDateKey = controlledDateKey !== undefined ? controlledDateKey : internalDateKey;
  const setSelectedDateKey = onSelectedDateKeyChange ?? setInternalDateKey;
  const seenIdsRef = useRef<Set<string> | null>(null);
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
    }
  }, [initialQuery]);

  const baseList = useMemo(() => {
    if (mode === 'letterbox') {
      return letters
        .filter((l) => l.direction === 'incoming' && hasLetterArrived(l, eraMs) && !l.archived && l.collected)
        .sort((a, b) => b.arrivesAtMs - a.arrivesAtMs);
    }
    return letters
      .filter((l) => l.direction === 'incoming' && l.archived)
      .sort((a, b) => b.arrivesAtMs - a.arrivesAtMs);
  }, [letters, mode, eraMs]);

  useEffect(() => {
    const currentIds = baseList.map((l) => l.id);
    if (seenIdsRef.current === null) {
      if (currentIds.length > 0 || !loading) {
        seenIdsRef.current = new Set(currentIds);
      }
      return;
    }
    const added: string[] = [];
    for (const id of currentIds) {
      if (!seenIdsRef.current.has(id)) {
        added.push(id);
        seenIdsRef.current.add(id);
      }
    }
    if (added.length > 0) {
      setFreshIds(new Set(added));
      const timer = window.setTimeout(() => {
        setFreshIds(new Set());
      }, 420);
      return () => window.clearTimeout(timer);
    }
  }, [baseList, loading]);

  const letterboxCounts = useMemo(() => {
    if (mode !== 'letterbox') {
      return { all: 0, unread: 0, contacts: 0, anonymous: 0 };
    }
    let unread = 0;
    let contacts = 0;
    let anonymous = 0;
    for (const l of baseList) {
      if (!l.opened) unread += 1;
      if (getContactState?.(l) === 'connected') contacts += 1;
      if (l.senderType === 'ANONYMOUS') anonymous += 1;
    }
    return { all: baseList.length, unread, contacts, anonymous };
  }, [baseList, getContactState, mode]);

  const letterCountsByDate = useMemo(() => {
    const map = new Map<string, number>();
    if (mode !== 'letterbox') return map;
    for (const l of baseList) {
      const key = toDateKey(l.arrivesAtMs);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [baseList, mode]);

  const list = useMemo(() => {
    let filtered = baseList;
    if (mode === 'letterbox') {
      if (letterboxFilter === 'unread') {
        filtered = filtered.filter((l) => !l.opened);
      } else if (letterboxFilter === 'contacts') {
        filtered = filtered.filter((l) => getContactState?.(l) === 'connected');
      } else if (letterboxFilter === 'anonymous') {
        filtered = filtered.filter((l) => l.senderType === 'ANONYMOUS');
      }
      if (selectedDateKey) {
        filtered = filtered.filter((l) => toDateKey(l.arrivesAtMs) === selectedDateKey);
      }
      return filtered;
    }
    const q = deferredQuery.trim().toLowerCase();
    if (q) {
      filtered = filtered.filter((l) => {
        const origin = getCityById(l.senderCity).name.toLowerCase();
        const dest = getCityById(l.recipientCity).name.toLowerCase();
        const contentText = l.opened ? `${l.salutation} ${l.body}` : '';
        const haystack = `${l.senderName} ${l.recipientName} ${origin} ${dest} ${contentText}`.toLowerCase();
        return haystack.includes(q);
      });
    }
    return filtered;
  }, [baseList, getContactState, letterboxFilter, mode, deferredQuery, selectedDateKey]);

  useEffect(() => {
    setVisibleCount(16);
  }, [mode, letterboxFilter, selectedDateKey, deferredQuery]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || (visibleCount >= list.length && !hasMore)) return;
    if (typeof IntersectionObserver === 'undefined') {
      if (visibleCount < list.length) {
        setVisibleCount(list.length);
      }
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        if (visibleCount < list.length) {
          setVisibleCount((prev) => Math.min(list.length, prev + 16));
        }
        if (visibleCount + 8 >= list.length && hasMore && !loadingMore && onLoadMore) {
          onLoadMore();
        }
      },
      { rootMargin: '400px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleCount, list.length, hasMore, loadingMore, onLoadMore]);

  const visibleList = useMemo(
    () => (visibleCount >= list.length ? list : list.slice(0, visibleCount)),
    [list, visibleCount]
  );

  const hasActiveFilter = letterboxFilter !== 'all' || selectedDateKey !== null;

  return (
    <>
      {error && (
        <InlineErrorBanner message={error} onRetry={onRetry} retrying={refreshing} />
      )}
      {mode === 'letterbox' && baseList.length > 0 && (
        <div className="filter-bar letterbox-filter-bar is-compact-mobile">
          <span className="letterbox-mobile-summary">
            {hasActiveFilter
              ? `${list.length} of ${baseList.length} letters`
              : `${baseList.length} ${baseList.length === 1 ? 'letter' : 'letters'}`}
          </span>
          <LetterboxFilterControl
            filter={letterboxFilter}
            onFilterChange={setLetterboxFilter}
            counts={letterboxCounts}
            selectedDateKey={selectedDateKey}
            onDateChange={setSelectedDateKey}
            letterCountsByDate={letterCountsByDate}
            defaultMonthMs={baseList[0]?.arrivesAtMs}
          />
        </div>
      )}
      {mode === 'letterbox' && guestPassUrl && onCopyGuestCoupon && (
        <GuestPassStrip
          guestPassUrl={guestPassUrl}
          onCopyGuestCoupon={onCopyGuestCoupon}
          onResetGuestDesk={onResetGuestDesk}
        />
      )}

      {mode === 'keepsakes' && (
        <header className="keepsakes-subpage-bar">
          <div className="keepsakes-subpage-left">
            {onBackToProfile ? (
              <Button
                variant="secondary"
                size="sm"
                className="subpage-back-btn"
                aria-label="Back to Profile"
                leftIcon={<ArrowLeftIcon className="btn-svg-ico btn-ico-sm" />}
                onClick={onBackToProfile}
              >
                <span className="subpage-back-label">Profile</span>
              </Button>
            ) : null}
            <div className="keepsakes-subpage-heading">
              <h1 className="keepsakes-subpage-title">Keepsakes</h1>
              <span id="keepsakeCountLabel" className="keepsakes-subpage-meta">
                {list.length} archived
              </span>
            </div>
          </div>

          <div className="keepsakes-compact-search-wrap">
            <input
              id="keepsakeSearch"
              type="search"
              className="keepsakes-compact-search"
              aria-label="Search keepsakes"
              placeholder="Search keepsakes..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query.trim().length > 0 ? (
              <button
                type="button"
                className="keepsakes-compact-clear"
                aria-label="Clear search"
                onClick={() => setQuery('')}
              >
                Clear
              </button>
            ) : null}
          </div>
        </header>
      )}

      {loading && baseList.length === 0 ? (
        <SkeletonEnvelopeGrid count={6} />
      ) : list.length === 0 ? (
        <div className="empty-ledger">
          {mode === 'letterbox' ? (
            hasActiveFilter ? (
              <EmptyState
                compact
                title="No matching letters"
                description="No letters in your Letterbox match the selected filter or date."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setLetterboxFilter('all');
                      setSelectedDateKey(null);
                    }}
                  >
                    Reset filters
                  </Button>
                }
                secondaryAction={
                  hasMore && onLoadMore ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={loadingMore}
                      onClick={() => onLoadMore()}
                    >
                      {loadingMore ? 'Loading older…' : 'Load older letters'}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <EmptyState
                compact
                title="Letterbox empty"
                description="No collected letters yet. Share your PO Box to receive mail, or send the first letter from your Writing Desk."
                action={
                  onWriteLetter ? (
                    <Button variant="primary" size="sm" onClick={onWriteLetter}>
                      Write a letter
                    </Button>
                  ) : undefined
                }
                secondaryAction={
                  onCopyPoBox ? (
                    <Button variant="secondary" size="sm" onClick={onCopyPoBox}>
                      Copy PO Box
                    </Button>
                  ) : undefined
                }
              />
            )
          ) : query.trim() ? (
            <EmptyState
              compact
              title={`No Keepsakes match "${query.trim()}"`}
              description="Try a different name, city, or word from a letter."
              action={
                <Button variant="secondary" size="sm" onClick={() => setQuery('')}>
                  Clear search
                </Button>
              }
            />
          ) : (
            <EmptyState
              compact
              title="No Keepsakes yet"
              description="Open a letter in your Letterbox and choose Archive to move it here for safekeeping."
              action={
                onOpenLetterbox ? (
                  <Button variant="primary" size="sm" onClick={onOpenLetterbox}>
                    Open Letterbox
                  </Button>
                ) : undefined
              }
              secondaryAction={
                onWriteLetter ? (
                  <Button variant="secondary" size="sm" onClick={onWriteLetter}>
                    Write a letter
                  </Button>
                ) : undefined
              }
            />
          )}
        </div>
      ) : (
        <>
          <div className={`envelope-grid${list.length === 1 ? ' single-item' : ''}`}>
            {visibleList.map((l) => (
              <EnvelopeCard
                key={l.id}
                letter={l}
                mode={mode}
                eraMs={eraMs}
                contactState={getContactState ? getContactState(l) : undefined}
                onOpen={onOpen}
                isNew={freshIds.has(l.id)}
              />
            ))}
          </div>
          {(visibleCount < list.length || hasMore) && (
            <div ref={loadMoreRef} aria-hidden="true" className="scroll-sentinel" />
          )}
          {loadingMore && <SkeletonEnvelopeGrid count={2} />}
        </>
      )}
    </>
  );
});