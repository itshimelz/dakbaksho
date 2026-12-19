'use client';

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface TipPosition {
  left: number;
  top: number;
  arrowX: number;
  placement: 'top' | 'bottom';
}

export function InfoTip({
  text,
  label = 'More information',
  align = 'center',
}: {
  text: string;
  label?: string;
  align?: 'left' | 'center' | 'right';
}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<TipPosition | null>(null);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const bubbleRef = useRef<HTMLSpanElement | null>(null);
  const tipId = useId();

  const visible = hovered || focused || pinned;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const bubble = bubbleRef.current;
    if (!trigger || !bubble) return;

    const pad = 12;
    const gap = 9;
    const tRect = trigger.getBoundingClientRect();
    const width = bubble.offsetWidth || 220;
    const height = bubble.offsetHeight || 64;
    const vw = window.innerWidth;
    const triggerCenterX = tRect.left + tRect.width / 2;

    let idealLeft: number;
    if (align === 'left') {
      idealLeft = tRect.left - 8;
    } else if (align === 'right') {
      idealLeft = tRect.right - width + 8;
    } else {
      idealLeft = triggerCenterX - width / 2;
    }

    const left = Math.max(pad, Math.min(vw - width - pad, idealLeft));
    const placeBelow = tRect.top < height + gap + pad;
    const top = placeBelow
      ? Math.min(window.innerHeight - height - pad, tRect.bottom + gap)
      : Math.max(pad, tRect.top - height - gap);
    const arrowX = Math.max(12, Math.min(width - 12, triggerCenterX - left));

    setPos({
      left: Math.round(left),
      top: Math.round(top),
      arrowX: Math.round(arrowX),
      placement: placeBelow ? 'bottom' : 'top',
    });
  }, [align]);

  useLayoutEffect(() => {
    if (!visible) {
      setPos(null);
      return;
    }
    updatePosition();
    const handleViewportChange = () => updatePosition();
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [visible, updatePosition, text]);

  useEffect(() => {
    if (!pinned && !focused) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (wrapRef.current?.contains(target) || bubbleRef.current?.contains(target)) return;
      setPinned(false);
      setFocused(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinned(false);
        setFocused(false);
        setHovered(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [pinned, focused]);

  return (
    <span
      ref={wrapRef}
      className={`postal-tip-wrap${visible ? ' is-open' : ''}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        className="postal-tip-trigger"
        aria-label={label}
        aria-expanded={visible}
        aria-describedby={visible ? tipId : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setPinned((prev) => !prev);
        }}
      >
        <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="4.25" r="1.15" fill="currentColor" />
          <path d="M8 7.1V12.2" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
        </svg>
      </button>
      {visible &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            ref={bubbleRef}
            id={tipId}
            role="tooltip"
            className="postal-tip-bubble is-visible"
            data-placement={pos?.placement ?? 'top'}
            style={
              pos
                ? ({
                    left: `${pos.left}px`,
                    top: `${pos.top}px`,
                    '--tip-arrow-x': `${pos.arrowX}px`,
                  } as React.CSSProperties)
                : { left: '-9999px', top: '-9999px', opacity: 0 }
            }
          >
            {text}
          </span>,
          document.body
        )}
    </span>
  );
}
