'use client';

import React, { useMemo, useState } from 'react';
import {
  STAMPS,
  STAMP_SERIES,
  getStampById,
  type StampId,
  type StampSeriesId,
} from '@/lib/stamps';
import { StampSvg } from '@/components/postal/StampSvg';

type StampFilter = 'all' | StampSeriesId;

export interface StampPickerProps {
  value: StampId;
  onSelect: (stampId: StampId) => void;
  size?: number;
}

export const StampPicker = React.memo(function StampPicker({
  value,
  onSelect,
  size = 32,
}: StampPickerProps) {
  const initialSeries = getStampById(value).series;
  const [activeFilter, setActiveFilter] = useState<StampFilter>(initialSeries);
  const [query, setQuery] = useState('');

  const seriesStamps = useMemo(() => {
    if (activeFilter === 'all') return STAMPS;
    return STAMPS.filter((s) => s.series === activeFilter);
  }, [activeFilter]);

  const showSearch = seriesStamps.length > 12;

  const visibleStamps = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return seriesStamps;
    return seriesStamps.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.sub.toLowerCase().includes(q) ||
        (s.district?.toLowerCase().includes(q) ?? false) ||
        (s.division?.toLowerCase().includes(q) ?? false) ||
        (s.landmark?.toLowerCase().includes(q) ?? false)
    );
  }, [seriesStamps, query]);

  return (
    <div className="stamp-picker-root">
      <div className="stamp-picker-sticky-bar">
        <div className="stamp-picker-tabs" role="tablist" aria-label="Stamp series">
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'all'}
            className={`stamp-picker-tab${activeFilter === 'all' ? ' active' : ''}`}
            onClick={() => {
              setActiveFilter('all');
              setQuery('');
            }}
          >
            All ({STAMPS.length})
          </button>
          {STAMP_SERIES.map((series) => {
            const count = STAMPS.filter((s) => s.series === series.id).length;
            return (
              <button
                key={series.id}
                type="button"
                role="tab"
                aria-selected={activeFilter === series.id}
                className={`stamp-picker-tab${activeFilter === series.id ? ' active' : ''}`}
                onClick={() => {
                  setActiveFilter(series.id);
                  setQuery('');
                }}
              >
                {series.shortLabel} ({count})
              </button>
            );
          })}
        </div>
        {showSearch && (
          <input
            type="search"
            className="stamp-picker-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter district or landmark..."
            aria-label="Filter stamps"
          />
        )}
      </div>
      {visibleStamps.length > 0 ? (
        <div className="stamp-grid">
          {visibleStamps.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`stamp-btn${value === s.id ? ' active' : ''}`}
              aria-pressed={value === s.id}
              title={s.landmark ? `${s.label} — ${s.landmark}` : `${s.label} · ${s.sub}`}
              onClick={() => onSelect(s.id)}
            >
              <StampSvg stampId={s.id} size={size} />
              <span className="stamp-caption">{s.label}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="stamp-picker-empty">No matching district stamp found.</p>
      )}
    </div>
  );
});
