'use client';

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import '@/app/styles/letterbox-envelope.css';
import { getCityById } from '@/lib/constants/cities';
import { hasLetterArrived } from '@/lib/postal/desk-state';
import type { LetterRecord } from '@/types/postal';
import {
  AnonymousMailIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CalendarIcon,
  ContactCheckIcon,
  LetterboxIcon,
  UnreadMailIcon,
} from '@/components/icons/PostalIcons';
import { EnvelopeCard, type EnvelopeContactState } from '@/components/mail/EnvelopeCard';
import { GuestPassStrip } from '@/components/mail/GuestPassStrip';
import { Button, EmptyState } from '@/components/ui/primitives';
import {
  InlineErrorBanner,
  SkeletonEnvelopeGrid,
} from '@/components/ui/AsyncPrimitives';
import { Popover } from '@/components/ui/Popover';

type LetterboxFilter = 'all' | 'unread' | 'contacts' | 'anonymous';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function toDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateBadge(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return `${d} ${MONTH_NAMES[m - 1].slice(0, 3)} ${y}`;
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
}) {
  const [query, setQuery] = useState(initialQuery);
  const deferredQuery = useDeferredValue(query);
  const [visibleCount, setVisibleCount] = useState(16);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [letterboxFilter, setLetterboxFilter] = useState<LetterboxFilter>('all');
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const calendarTriggerRef = useRef<HTMLButtonElement | null>(null);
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

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewMonth.year, viewMonth.month, 1).getDay();
    const daysInMonth = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate();
    const cells: Array<{ key: string; day: number; count: number } | null> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push(null);
    }
    const mStr = String(viewMonth.month + 1).padStart(2, '0');
    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = `${viewMonth.year}-${mStr}-${String(day).padStart(2, '0')}`;
      cells.push({ key, day, count: letterCountsByDate.get(key) ?? 0 });
    }
    return cells;
  }, [letterCountsByDate, viewMonth]);

  const todayKey = toDateKey(Date.now());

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

  function stepMonth(delta: number) {
    setViewMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  return (
    <>
      {error && (
        <InlineErrorBanner message={error} onRetry={onRetry} retrying={refreshing} />
      )}
      {mode === 'letterbox' && guestPassUrl && onCopyGuestCoupon && (
        <GuestPassStrip
          guestPassUrl={guestPassUrl}
          onCopyGuestCoupon={onCopyGuestCoupon}
          onResetGuestDesk={onResetGuestDesk}
        />
      )}
      {mode === 'letterbox' && baseList.length > 0 && (
        <div className="filter-bar letterbox-filter-bar">
          <div className="letterbox-filter-pills" role="tablist" aria-label="Filter letterbox">
            {(
              [
                { id: 'all', label: 'All', count: letterboxCounts.all, Icon: LetterboxIcon },
                { id: 'unread', label: 'Unread', count: letterboxCounts.unread, Icon: UnreadMailIcon },
                { id: 'contacts', label: 'Contacts', count: letterboxCounts.contacts, Icon: ContactCheckIcon },
                { id: 'anonymous', label: 'Anonymous', count: letterboxCounts.anonymous, Icon: AnonymousMailIcon },
              ] as const
            ).map((item) => {
              const Icon = item.Icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={letterboxFilter === item.id}
                  aria-label={`${item.label} (${item.count})`}
                  title={`${item.label} (${item.count})`}
                  className={`letterbox-filter-pill${letterboxFilter === item.id ? ' active' : ''}`}
                  onClick={() => setLetterboxFilter(item.id)}
                >
                  <Icon className="letterbox-filter-ico" />
                  <span className="letterbox-filter-label">{item.label}</span>
                  <span className="letterbox-filter-count">{item.count}</span>
                </button>
              );
            })}
          </div>

          <div className="letterbox-toolbar-actions">
            <div className="popover-anchor letterbox-cal-anchor">
            <button
              ref={calendarTriggerRef}
              type="button"
              className={`letterbox-cal-trigger${selectedDateKey || calendarOpen ? ' active' : ''}`}
              aria-label={selectedDateKey ? `Filter by date: ${formatDateBadge(selectedDateKey)}` : 'Filter by date'}
              title={selectedDateKey ? `Filter by date: ${formatDateBadge(selectedDateKey)}` : 'Filter by date'}
              aria-expanded={calendarOpen}
              aria-haspopup="dialog"
              onClick={() => {
                if (!calendarOpen) {
                  if (selectedDateKey) {
                    const [y, m] = selectedDateKey.split('-').map(Number);
                    if (y && m) setViewMonth({ year: y, month: m - 1 });
                  } else if (baseList[0]) {
                    const d = new Date(baseList[0].arrivesAtMs);
                    setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
                  }
                }
                setCalendarOpen((v) => !v);
              }}
            >
              <CalendarIcon className="letterbox-filter-ico" />
              <span className="letterbox-cal-label">
                {selectedDateKey ? formatDateBadge(selectedDateKey) : 'Date'}
              </span>
            </button>

            <Popover
              open={calendarOpen}
              onClose={() => setCalendarOpen(false)}
              title="Filter by Date"
              align="right"
              triggerRef={calendarTriggerRef}
              alwaysPopover
              footer={
                <div className="letterbox-cal-footer">
                  <button
                    type="button"
                    className="notif-mini-btn"
                    onClick={() => {
                      const d = new Date();
                      setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
                    }}
                  >
                    Today
                  </button>
                  {selectedDateKey && (
                    <button
                      type="button"
                      className="notif-mini-btn"
                      onClick={() => {
                        setSelectedDateKey(null);
                        setCalendarOpen(false);
                      }}
                    >
                      Clear date
                    </button>
                  )}
                </div>
              }
            >
              <div className="letterbox-cal-wrap">
                <div className="letterbox-cal-nav">
                  <button
                    type="button"
                    className="notif-mini-btn letterbox-cal-step"
                    aria-label="Previous month"
                    onClick={() => stepMonth(-1)}
                  >
                    <ArrowLeftIcon className="btn-svg-ico btn-ico-xs" />
                  </button>
                  <span className="letterbox-cal-month">
                    {MONTH_NAMES[viewMonth.month]} {viewMonth.year}
                  </span>
                  <button
                    type="button"
                    className="notif-mini-btn letterbox-cal-step"
                    aria-label="Next month"
                    onClick={() => stepMonth(1)}
                  >
                    <ArrowRightIcon className="btn-svg-ico btn-ico-xs" />
                  </button>
                </div>

                <div className="letterbox-cal-grid" role="grid" aria-label="Arrival dates">
                  {WEEKDAYS.map((wd) => (
                    <div key={wd} className="letterbox-cal-weekday" aria-hidden="true">
                      {wd}
                    </div>
                  ))}
                  {calendarCells.map((cell, idx) =>
                    cell ? (
                      <button
                        key={cell.key}
                        type="button"
                        className={`letterbox-cal-day${selectedDateKey === cell.key ? ' selected' : ''}${
                          cell.count > 0 ? ' has-mail' : ''
                        }${cell.key === todayKey ? ' is-today' : ''}`}
                        aria-pressed={selectedDateKey === cell.key}
                        aria-label={`${formatDateBadge(cell.key)}${cell.count > 0 ? `, ${cell.count} letters` : ''}`}
                        onClick={() => {
                          setSelectedDateKey((prev) => (prev === cell.key ? null : cell.key));
                          setCalendarOpen(false);
                        }}
                      >
                        <span>{cell.day}</span>
                        {cell.count > 0 && <span className="letterbox-cal-dot" aria-hidden="true" />}
                      </button>
                    ) : (
                      <div key={`empty-${idx}`} className="letterbox-cal-empty" aria-hidden="true" />
                    )
                  )}
                </div>

              </div>
            </Popover>
            </div>
          </div>
        </div>
      )}

      {mode === 'keepsakes' && (
        <div className="filter-bar keepsakes-filter-bar">
          <div className="keepsakes-search-wrap">
            <input
              id="keepsakeSearch"
              type="search"
              className="keepsakes-search-input"
              placeholder="Search keepsakes..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query.trim().length > 0 ? (
              <button
                type="button"
                className="keepsakes-search-clear"
                aria-label="Clear search"
                onClick={() => setQuery('')}
              >
                Clear
              </button>
            ) : null}
          </div>
          <span id="keepsakeCountLabel" className="keepsakes-count-label">
            {list.length} archived
          </span>
        </div>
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