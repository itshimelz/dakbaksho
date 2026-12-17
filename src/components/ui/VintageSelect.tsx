'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useIsMobile } from '@/lib/hooks/useIsMobile';

export interface VintageSelectOption<T extends string | number = string> {
  value: T;
  label: string;
  hint?: string;
}

interface VintageSelectProps<T extends string | number = string> {
  value: T;
  options: readonly VintageSelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}

export function VintageSelect<T extends string | number = string>({
  value,
  options,
  onChange,
  ariaLabel,
  disabled = false,
  className = '',
}: VintageSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(() =>
    Math.max(0, options.findIndex((o) => o.value === value))
  );
  const isMobile = useIsMobile();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  const current = options.find((o) => o.value === value) ?? options[0];

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target)) return;
      const menuEl = document.getElementById(`${listId}-menu`);
      if (menuEl?.contains(target)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, listId, close]);

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActiveIdx(Math.max(0, options.findIndex((o) => o.value === value)));
        setOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIdx(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIdx(Math.max(0, options.length - 1));
    } else if ((e.key === 'Enter' || e.key === ' ') && options[activeIdx]) {
      e.preventDefault();
      onChange(options[activeIdx].value);
      close();
    }
  };

  const menu = open ? (
    <div id={`${listId}-menu`} className="dropdown-menu open vintage-select-menu" role="presentation">
      {isMobile && (
        <div className="popover-header" style={{ padding: '4px 12px 8px', marginBottom: 4 }}>
          <span className="popover-title">{ariaLabel}</span>
          <button type="button" className="popover-close" onClick={close}>
            Done
          </button>
        </div>
      )}
      <ul id={listId} className="dropdown-list" role="listbox" aria-label={ariaLabel}>
        {options.map((opt, idx) => {
          const isSelected = opt.value === value;
          const isFocused = idx === activeIdx;
          return (
            <li
              key={String(opt.value)}
              role="option"
              aria-selected={isSelected}
              className={`dropdown-item${isSelected ? ' selected' : ''}${isFocused && !isSelected ? ' focused' : ''}`}
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => {
                onChange(opt.value);
                close();
              }}
            >
              <span>{opt.label}</span>
              {opt.hint && <span className="dropdown-item-region">{opt.hint}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  ) : null;

  return (
    <div ref={rootRef} className={`dropdown-wrap vintage-select-wrap${className ? ` ${className}` : ''}`}>
      <button
        type="button"
        className={`dropdown-trigger vintage-select-trigger${open ? ' open' : ''}`}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        onKeyDown={handleKeyDown}
        onClick={() => {
          if (disabled) return;
          setActiveIdx(Math.max(0, options.findIndex((o) => o.value === value)));
          setOpen((v) => !v);
        }}
      >
        <span className="dropdown-trigger-text">{current?.label ?? ''}</span>
        <svg
          className={`dropdown-caret-svg${open ? ' open' : ''}`}
          width="11"
          height="11"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
        >
          <path d="M2.5 4.25L6 7.75L9.5 4.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
        </svg>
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
