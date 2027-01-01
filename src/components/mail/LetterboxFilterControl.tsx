'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
} from '@/components/icons/PostalIcons';
import { Popover } from '@/components/ui/Popover';

export type LetterboxFilter = 'all' | 'unread' | 'contacts' | 'anonymous';

export interface LetterboxFilterCounts {
  all: number;
  unread: number;
  contacts: number;
  anonymous: number;
}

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

const FILTER_LABELS: Record<LetterboxFilter, string> = {
  all: 'All',
  unread: 'Unread',
  contacts: 'Contacts',
  anonymous: 'Anonymous',
};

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

export function LetterboxFilterControl({
  filter,
  onFilterChange,
  counts,
  selectedDateKey,
  onDateChange,
  letterCountsByDate,
  defaultMonthMs,
}: {
  filter: LetterboxFilter;
  onFilterChange: (next: LetterboxFilter) => void;
  counts: LetterboxFilterCounts;
  selectedDateKey: string | null;
  onDateChange: (next: string | null) => void;
  letterCountsByDate: ReadonlyMap<string, number>;
  defaultMonthMs?: number;
}) {
  const [open, setOpen] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const d = defaultMonthMs ? new Date(defaultMonthMs) : new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);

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
  const hasActiveFilter = filter !== 'all' || selectedDateKey !== null;
  const activeCount = counts[filter];

  function stepMonth(delta: number) {
    setViewMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  function handleToggleOpen() {
    if (!open) {
      if (selectedDateKey) {
        const [y, m] = selectedDateKey.split('-').map(Number);
        if (y && m) setViewMonth({ year: y, month: m - 1 });
      } else if (defaultMonthMs) {
        const d = new Date(defaultMonthMs);
        setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
      }
    }
    setOpen((v) => !v);
  }

  const filterItems: ReadonlyArray<{ id: LetterboxFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'unread', label: 'Unread', count: counts.unread },
    { id: 'contacts', label: 'Contacts', count: counts.contacts },
    { id: 'anonymous', label: 'Anonymous', count: counts.anonymous },
  ];

  return (
    <div className="popover-anchor nav-filter-anchor">
      <button
        ref={triggerRef}
        type="button"
        className={`nav-filter-trigger${hasActiveFilter || open ? ' is-active' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Filter letters"
        onClick={handleToggleOpen}
      >
        <span className="nav-filter-label">{FILTER_LABELS[filter]}</span>
        <span className="nav-filter-count">{activeCount}</span>
        {selectedDateKey && (
          <span className="nav-filter-date-chip">{formatDateBadge(selectedDateKey)}</span>
        )}
        <svg
          className="nav-filter-caret"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 4.5L6 7.5L9 4.5" />
        </svg>
      </button>

      <Popover
        open={open}
        onClose={() => setOpen(false)}
        title="Filter Letters"
        align="right"
        triggerRef={triggerRef}
        alwaysPopover
        className="nav-filter-popover"
        footer={
          hasActiveFilter ? (
            <div className="nav-filter-footer">
              <button
                type="button"
                className="notif-mini-btn"
                onClick={() => {
                  onFilterChange('all');
                  onDateChange(null);
                  setShowCalendar(false);
                }}
              >
                Reset filters
              </button>
            </div>
          ) : undefined
        }
      >
        <div className="nav-filter-list" role="radiogroup" aria-label="Letter category">
          {filterItems.map((item) => {
            const selected = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`nav-filter-option${selected ? ' is-selected' : ''}`}
                onClick={() => {
                  onFilterChange(item.id);
                  if (!showCalendar) setOpen(false);
                }}
              >
                <span className="nav-filter-option-label">{item.label}</span>
                <span className="nav-filter-option-count">{item.count}</span>
              </button>
            );
          })}
        </div>

        <div className="nav-filter-divider" />

        <div className="nav-filter-date-section">
          <button
            type="button"
            className={`nav-filter-date-toggle${showCalendar || selectedDateKey ? ' is-active' : ''}`}
            onClick={() => setShowCalendar((v) => !v)}
          >
            <span className="nav-filter-date-toggle-left">
              <span>{selectedDateKey ? formatDateBadge(selectedDateKey) : 'Filter by Date'}</span>
            </span>
            <span className="nav-filter-date-toggle-state">{showCalendar ? 'Hide' : 'Pick'}</span>
          </button>

          {showCalendar && (
            <div className="nav-filter-calendar">
              <div className="letterbox-cal-head">
                <button
                  type="button"
                  className="letterbox-cal-nav"
                  aria-label="Previous month"
                  onClick={() => stepMonth(-1)}
                >
                  <ArrowLeftIcon className="letterbox-cal-nav-ico" />
                </button>
                <span className="letterbox-cal-month">
                  {MONTH_NAMES[viewMonth.month]} {viewMonth.year}
                </span>
                <button
                  type="button"
                  className="letterbox-cal-nav"
                  aria-label="Next month"
                  onClick={() => stepMonth(1)}
                >
                  <ArrowRightIcon className="letterbox-cal-nav-ico" />
                </button>
              </div>
              <div className="letterbox-cal-weekdays">
                {WEEKDAYS.map((w) => (
                  <span key={w} className="letterbox-cal-wd">
                    {w}
                  </span>
                ))}
              </div>
              <div className="letterbox-cal-grid">
                {calendarCells.map((cell, idx) =>
                  cell ? (
                    <button
                      key={cell.key}
                      type="button"
                      className={`letterbox-cal-day${cell.count > 0 ? ' has-mail' : ''}${
                        selectedDateKey === cell.key ? ' selected' : ''
                      }${cell.key === todayKey ? ' today' : ''}`}
                      onClick={() => {
                        onDateChange(selectedDateKey === cell.key ? null : cell.key);
                        setOpen(false);
                      }}
                    >
                      <span>{cell.day}</span>
                      {cell.count > 0 && <span className="letterbox-cal-dot" aria-hidden="true" />}
                    </button>
                  ) : (
                    <span key={`empty-${idx}`} className="letterbox-cal-pad" aria-hidden="true" />
                  )
                )}
              </div>
            </div>
          )}
        </div>
      </Popover>
    </div>
  );
}
