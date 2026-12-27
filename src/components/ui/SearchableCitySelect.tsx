'use client';

import React, { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CITIES, getCityById } from '@/lib/constants/cities';
import { ChevronDownIcon } from '@/components/icons/PostalIcons';
import { Button } from '@/components/ui/primitives';
import { useIsMobile } from '@/lib/hooks/useIsMobile';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { useSheetDrag } from '@/lib/hooks/useSheetDrag';
import {
  hasNativeBottomSheets,
  openNativePickerSheet,
  registerNativeBackHandler,
  triggerNativeHaptic,
} from '@/lib/native-bridge';

const SEARCH_INDEX = CITIES.map((city) => ({
  city,
  haystack: `${city.name} ${city.district ?? ''} ${city.region} ${city.postCode}`.toLowerCase(),
}));

export const SearchableCitySelect = React.memo(function SearchableCitySelect({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (cityId: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [activeIdx, setActiveIdx] = useState(0);
  const [visibleCount, setVisibleCount] = useState(48);
  const isMobile = useIsMobile();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();
  const current = getCityById(value);

  const matches = useMemo(() => {
    if (!open) return [];
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return CITIES;
    return SEARCH_INDEX.filter((entry) => entry.haystack.includes(q)).map((e) => e.city);
  }, [open, deferredQuery]);

  const visibleMatches = useMemo(
    () => (visibleCount >= matches.length ? matches : matches.slice(0, visibleCount)),
    [matches, visibleCount]
  );

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setActiveIdx(0);
    setVisibleCount(48);
  }, []);

  const { dragHandlers, dragStyle } = useSheetDrag(open && isMobile, close);

  useModalLock(open && isMobile);

  useEffect(() => {
    if (!open) return;
    if (isMobile) triggerNativeHaptic('tap');
    const unregisterBack = registerNativeBackHandler(() => {
      close();
      return true;
    });
    const onPointer = (e: MouseEvent) => {
      if (isMobile) return;
      if (!rootRef.current?.contains(e.target as Node)) {
        const menu = document.getElementById(listId + '-menu');
        if (menu?.contains(e.target as Node)) return;
        close();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      unregisterBack();
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, listId, close, isMobile]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => {
        const next = Math.min(matches.length - 1, i + 1);
        if (next >= visibleCount - 4 && visibleCount < matches.length) {
          setVisibleCount((v) => Math.min(matches.length, v + 48));
        }
        return next;
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && matches[activeIdx]) {
      e.preventDefault();
      onChange(matches[activeIdx].id);
      close();
    }
  };

  const menu = open ? (
    <div
      id={listId + '-menu'}
      className={isMobile ? 'popover-panel open mobile-fixed' : 'dropdown-menu open'}
      role={isMobile ? 'dialog' : 'presentation'}
      aria-label={isMobile ? label : undefined}
      style={isMobile ? dragStyle : undefined}
    >
      {isMobile && (
        <div className="popover-header" {...dragHandlers}>
          <span className="popover-title">{label}</span>
          <Button variant="ghost" size="sm" className="popover-close" onClick={close}>
            Done
          </Button>
        </div>
      )}
      <div className="dropdown-search-wrap">
        <input
          type="text"
          className="dropdown-search"
          placeholder="Search upazila, district, city, or post code..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIdx(0);
            setVisibleCount(48);
          }}
          onKeyDown={handleSearchKeyDown}
          aria-label={`Search ${label}`}
          autoFocus
        />
      </div>
      <ul
        id={listId}
        className="dropdown-list"
        role="listbox"
        aria-label={label}
        onScroll={(e) => {
          if (visibleCount >= matches.length) return;
          const el = e.currentTarget;
          if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) {
            setVisibleCount((v) => Math.min(matches.length, v + 48));
          }
        }}
      >
        {matches.length === 0 && (
          <li
            className="dropdown-item is-empty"
            role="option"
            aria-disabled="true"
          >
            No post office, upazila, or post code found
          </li>
        )}
        {visibleMatches.map((c, idx) => (
          <li
            key={c.id}
            role="option"
            aria-selected={c.id === value}
            className={`dropdown-item${c.id === value || idx === activeIdx ? ' selected' : ''}`}
            onClick={() => {
              onChange(c.id);
              close();
            }}
          >
            <span>{c.name}</span>
            <span className="dropdown-item-region">
              {c.district ? `${c.postCode} · ${c.district} · ${c.region}` : `${c.postCode} · ${c.region}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  ) : null;

  return (
    <div className="custom-dropdown" ref={rootRef}>
      <button
        type="button"
        className={`dropdown-trigger${open ? ' open' : ''}`}
        onClick={() => {
          if (isMobile && hasNativeBottomSheets()) {
            void openNativePickerSheet({
              title: label,
              searchPlaceholder: 'Search city or post code...',
              selectedId: value,
              searchable: true,
              options: CITIES.map((c) => ({
                id: c.id,
                label: c.name,
                subtitle: c.district
                  ? `${c.postCode} · ${c.district} · ${c.region}`
                  : `${c.postCode} · ${c.region}`,
              })),
            }).then((picked) => {
              if (picked) onChange(picked);
            });
            return;
          }
          if (open) close();
          else setOpen(true);
        }}
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        aria-haspopup="listbox"
      >
        <span className="dropdown-trigger-text">
          {current.name} ({current.postCode})
        </span>
        <ChevronDownIcon className="dropdown-caret btn-svg-ico btn-ico-xs" />
      </button>
      {isMobile && open && typeof document !== 'undefined'
        ? createPortal(
            <>
              <div
                className="mobile-sheet-backdrop visible"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  close();
                }}
              />
              {menu}
            </>,
            document.body
          )
        : menu}
    </div>
  );
});
