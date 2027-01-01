'use client';

import React, {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { CITIES, getCityById, type PostalCity } from '@/lib/constants/cities';
import { CheckIcon, ChevronDownIcon, CloseIcon } from '@/components/icons/PostalIcons';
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

const SEARCH_INDEX = CITIES.map((city, order) => ({
  city,
  order,
  nameLower: city.name.toLowerCase(),
  districtLower: (city.district ?? '').toLowerCase(),
  postCodeLower: city.postCode.toLowerCase(),
  haystack: `${city.name} ${city.district ?? ''} ${city.region} ${city.postCode}`.toLowerCase(),
}));

function rankCityMatches(query: string, currentCity: PostalCity): PostalCity[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return [currentCity, ...CITIES.filter((c) => c.id !== currentCity.id)];
  }
  const scored: Array<{ city: PostalCity; score: number; order: number }> = [];
  for (const entry of SEARCH_INDEX) {
    if (!entry.haystack.includes(q)) continue;
    let score = 5;
    if (entry.postCodeLower === q) score = 0;
    else if (entry.nameLower.startsWith(q)) score = 1;
    else if (entry.postCodeLower.startsWith(q)) score = 2;
    else if (entry.districtLower.startsWith(q)) score = 3;
    else if (entry.nameLower.includes(q)) score = 4;
    scored.push({ city: entry.city, score, order: entry.order });
  }
  scored.sort((a, b) => a.score - b.score || a.order - b.order);
  return scored.map((item) => item.city);
}

export const SearchableCitySelect = React.memo(function SearchableCitySelect({
  value,
  onChange,
  label,
  autoOpen = false,
}: {
  value: string;
  onChange: (cityId: string) => void;
  label: string;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [activeIdx, setActiveIdx] = useState(0);
  const [visibleCount, setVisibleCount] = useState(48);
  const [placement, setPlacement] = useState<'bottom' | 'top'>('bottom');
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties | null>(null);
  const isMobile = useIsMobile();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const prevAutoOpenRef = useRef(false);
  const listId = useId();
  const current = getCityById(value);

  const matches = useMemo(() => {
    if (!open) return [];
    return rankCityMatches(deferredQuery, current);
  }, [open, deferredQuery, current]);

  const visibleMatches = useMemo(
    () => (visibleCount >= matches.length ? matches : matches.slice(0, visibleCount)),
    [matches, visibleCount]
  );

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setActiveIdx(0);
    setVisibleCount(48);
    setPopoverStyle(null);
  }, []);

  const updatePopoverPosition = useCallback(() => {
    if (isMobile || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 6;
    const width = Math.min(Math.max(rect.width, 320), vw - margin * 2);
    const left = Math.min(Math.max(rect.left, margin), vw - width - margin);
    const spaceBelow = vh - rect.bottom - gap - margin;
    const spaceAbove = rect.top - gap - margin;
    const nextPlacement: 'bottom' | 'top' =
      spaceBelow < 260 && spaceAbove > spaceBelow ? 'top' : 'bottom';
    const available = nextPlacement === 'top' ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(210, Math.min(390, available));

    setPlacement(nextPlacement);
    setPopoverStyle({
      position: 'fixed',
      left: Math.round(left),
      width: Math.round(width),
      maxHeight: Math.round(maxHeight),
      top: nextPlacement === 'bottom' ? Math.round(rect.bottom + gap) : 'auto',
      bottom: nextPlacement === 'top' ? Math.round(vh - rect.top + gap) : 'auto',
      right: 'auto',
      zIndex: 12000,
    });
  }, [isMobile]);

  useEffect(() => {
    if (autoOpen && !prevAutoOpenRef.current) {
      if (!isMobile) {
        const timer = window.setTimeout(() => {
          setOpen(true);
        }, 120);
        prevAutoOpenRef.current = true;
        return () => window.clearTimeout(timer);
      }
    }
    prevAutoOpenRef.current = autoOpen;
  }, [autoOpen, isMobile]);

  useLayoutEffect(() => {
    if (!open || isMobile) return;
    updatePopoverPosition();
    const rafId = window.requestAnimationFrame(updatePopoverPosition);
    const settleTimer = window.setTimeout(updatePopoverPosition, 220);
    window.addEventListener('resize', updatePopoverPosition);
    window.addEventListener('scroll', updatePopoverPosition, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', updatePopoverPosition);
      window.removeEventListener('scroll', updatePopoverPosition, true);
    };
  }, [open, isMobile, updatePopoverPosition]);

  useEffect(() => {
    if (!open) return;
    const rafId = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open]);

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
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close();
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      unregisterBack();
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close, isMobile]);

  const scrollActiveIntoView = useCallback((idx: number) => {
    const item = listRef.current?.querySelector<HTMLElement>(`[data-city-idx="${idx}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, []);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => {
        const next = Math.min(matches.length - 1, i + 1);
        if (next >= visibleCount - 4 && visibleCount < matches.length) {
          setVisibleCount((v) => Math.min(matches.length, v + 48));
        }
        window.requestAnimationFrame(() => scrollActiveIntoView(next));
        return next;
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => {
        const next = Math.max(0, i - 1);
        window.requestAnimationFrame(() => scrollActiveIntoView(next));
        return next;
      });
    } else if (e.key === 'Enter' && matches[activeIdx]) {
      e.preventDefault();
      onChange(matches[activeIdx].id);
      close();
    }
  };

  const countLabel =
    matches.length === 0
      ? 'No matching post offices'
      : deferredQuery.trim()
        ? `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`
        : `${CITIES.length} post offices`;

  const menu = open ? (
    <div
      ref={menuRef}
      id={listId + '-menu'}
      className={
        isMobile
          ? 'popover-panel open mobile-fixed city-select-popover is-mobile'
          : `dropdown-menu open city-select-popover is-portal is-${placement}`
      }
      role={isMobile ? 'dialog' : 'presentation'}
      aria-label={isMobile ? label : undefined}
      style={isMobile ? dragStyle : popoverStyle ?? { visibility: 'hidden', position: 'fixed' }}
    >
      {isMobile && (
        <div className="popover-header" {...dragHandlers}>
          <span className="popover-title">{label}</span>
          <Button variant="ghost" size="sm" className="popover-close" onClick={close}>
            Done
          </Button>
        </div>
      )}
      <div className="dropdown-search-wrap city-select-search-wrap">
        <div className="city-select-search-box">
          <input
            ref={searchInputRef}
            type="text"
            className="dropdown-search city-select-search"
            placeholder="Search upazila, district, city, or post code..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
              setVisibleCount(48);
              if (listRef.current) listRef.current.scrollTop = 0;
            }}
            onKeyDown={handleSearchKeyDown}
            aria-label={`Search ${label}`}
            autoComplete="off"
            spellCheck={false}
          />
          {query && (
            <button
              type="button"
              className="city-select-clear-btn"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                setActiveIdx(0);
                setVisibleCount(48);
                searchInputRef.current?.focus();
              }}
            >
              <CloseIcon className="btn-svg-ico btn-ico-xs" />
            </button>
          )}
        </div>
        <div className="city-select-meta">
          <span className="city-select-count">{countLabel}</span>
          {!isMobile && <span className="city-select-kbd-hint">↑↓ navigate · ↵ select</span>}
        </div>
      </div>
      <ul
        ref={listRef}
        id={listId}
        className="dropdown-list city-select-list"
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
            className="dropdown-item is-empty city-select-empty"
            role="option"
            aria-disabled="true"
          >
            No post office, upazila, or post code found
          </li>
        )}
        {visibleMatches.map((c, idx) => {
          const isSelected = c.id === value;
          const isActive = idx === activeIdx;
          return (
            <li
              key={c.id}
              data-city-idx={idx}
              role="option"
              aria-selected={isSelected}
              className={`dropdown-item city-select-item${isSelected ? ' is-selected' : ''}${
                isActive ? ' is-active' : ''
              }`}
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => {
                onChange(c.id);
                close();
              }}
            >
              <div className="city-select-item-main">
                <span className="city-select-item-name">{c.name}</span>
                <span className="city-select-item-sub">
                  {c.district ? `${c.district} · ${c.region}` : c.region}
                </span>
              </div>
              <div className="city-select-item-end">
                <span className="city-select-postcode">{c.postCode}</span>
                {isSelected && <CheckIcon className="city-select-check btn-svg-ico btn-ico-xs" />}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  ) : null;

  return (
    <div className="custom-dropdown city-select-root" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`dropdown-trigger city-select-trigger${open ? ' open' : ''}`}
        onClick={() => {
          if (hasNativeBottomSheets()) {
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
      {open && typeof document !== 'undefined'
        ? createPortal(
            isMobile ? (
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
              </>
            ) : (
              menu
            ),
            document.body
          )
        : null}
    </div>
  );
});
