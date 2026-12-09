'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CITIES, getCityById } from '@/lib/constants/cities';

export function SearchableCitySelect({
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
  const [isMobile, setIsMobile] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();
  const current = getCityById(value);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CITIES;
    return CITIES.filter((c) => (c.name + ' ' + c.region + ' ' + c.postCode).toLowerCase().includes(q));
  }, [query]);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 720);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        const menu = document.getElementById(listId + '-menu');
        if (menu?.contains(e.target as Node)) return;
        setOpen(false);
        setQuery('');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, listId]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const menu = (
    <div
      id={listId + '-menu'}
      className={`dropdown-menu${open ? ' open' : ''}`}
      role="presentation"
    >
      <div className="dropdown-search-wrap">
        <input
          type="text"
          className="dropdown-search"
          placeholder="Search district, city, or post code..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={`Search ${label}`}
          autoFocus={open}
        />
      </div>
      <ul id={listId} className="dropdown-list" role="listbox" aria-label={label}>
        {matches.length === 0 && (
          <li className="dropdown-item" role="option" aria-disabled="true" style={{ cursor: 'default', color: 'var(--ink-muted)' }}>
            No district or post code found
          </li>
        )}
        {matches.map((c) => (
          <li
            key={c.id}
            role="option"
            aria-selected={c.id === value}
            className={`dropdown-item${c.id === value ? ' selected' : ''}`}
            onClick={() => {
              onChange(c.id);
              close();
            }}
          >
            <span>{c.name}</span>
            <span className="dropdown-item-region">
              {c.postCode} · {c.region}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="custom-dropdown" ref={rootRef}>
      <button
        type="button"
        className={`dropdown-trigger${open ? ' open' : ''}`}
        onClick={() => {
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
        <span className="dropdown-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {isMobile && open && typeof document !== 'undefined'
        ? createPortal(
            <>
              <div className="mobile-sheet-backdrop visible" onClick={close} />
              {menu}
            </>,
            document.body
          )
        : menu}
    </div>
  );
}
