'use client';

import React, { useRef, useState } from 'react';
import { Popover } from '@/components/ui/Popover';

export type TransitFilter = 'all' | 'incoming' | 'outgoing' | 'recalled';

export interface TransitFilterCounts {
  all: number;
  incoming: number;
  outgoing: number;
  recalled: number;
}

const FILTER_LABELS: Record<TransitFilter, string> = {
  all: 'All',
  incoming: 'Receiving',
  outgoing: 'Sending',
  recalled: 'Recalled',
};

export function TransitFilterControl({
  filter,
  onFilterChange,
  counts,
}: {
  filter: TransitFilter;
  onFilterChange: (next: TransitFilter) => void;
  counts: TransitFilterCounts;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const activeCount = counts[filter];
  const hasActiveFilter = filter !== 'all';

  const options: ReadonlyArray<{ id: TransitFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'incoming', label: 'Receiving', count: counts.incoming },
    { id: 'outgoing', label: 'Sending', count: counts.outgoing },
    { id: 'recalled', label: 'Recalled', count: counts.recalled },
  ];

  return (
    <div className="nav-filter-wrap">
      <button
        ref={triggerRef}
        type="button"
        className={`nav-filter-trigger${open ? ' is-open' : ''}${hasActiveFilter ? ' is-active' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Filter in-transit mail"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="nav-filter-label">{FILTER_LABELS[filter]}</span>
        <span className="nav-filter-count">{activeCount}</span>
        <svg className="nav-filter-chevron" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <Popover
        open={open}
        onClose={() => setOpen(false)}
        title="Filter Transit"
        align="right"
        triggerRef={triggerRef}
        alwaysPopover
      >
        <div className="nav-filter-popover">
          <div className="nav-filter-list" role="radiogroup" aria-label="Filter transit mail by status">
            {options.map((opt) => {
              const selected = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`nav-filter-option${selected ? ' is-selected' : ''}`}
                  onClick={() => {
                    onFilterChange(opt.id);
                    setOpen(false);
                  }}
                >
                  <span>{opt.label}</span>
                  <span className="nav-filter-opt-count">{opt.count}</span>
                </button>
              );
            })}
          </div>

          {hasActiveFilter && (
            <div className="nav-filter-footer">
              <button
                type="button"
                className="nav-filter-reset"
                onClick={() => {
                  onFilterChange('all');
                  setOpen(false);
                }}
              >
                Reset
              </button>
            </div>
          )}
        </div>
      </Popover>
    </div>
  );
}
