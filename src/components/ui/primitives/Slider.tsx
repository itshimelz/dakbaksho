'use client';

import React, { useCallback, useEffect, useRef } from 'react';

export interface SliderProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  tone?: 'wax' | 'brass' | 'pine';
  className?: string;
}

function computeSliderPct(raw: number, min: number, max: number): number {
  const span = max - min;
  if (!Number.isFinite(raw) || !Number.isFinite(span) || span <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, ((raw - min) / span) * 100));
}

export const Slider = React.forwardRef<HTMLInputElement, SliderProps>(function Slider(
  {
    tone = 'wax',
    className = '',
    min = 0,
    max = 100,
    value,
    defaultValue,
    disabled = false,
    onInput,
    ...rest
  },
  forwardedRef
) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const minNum = Number(min);
  const maxNum = Number(max);
  const initialRaw = Number(value ?? defaultValue ?? minNum);
  const initialPct = computeSliderPct(initialRaw, minNum, maxNum);

  const setInputRef = useCallback(
    (node: HTMLInputElement | null) => {
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef]
  );

  useEffect(() => {
    if (value === undefined || !wrapRef.current) return;
    const nextPct = computeSliderPct(Number(value), minNum, maxNum);
    wrapRef.current.style.setProperty('--slider-pct', String(nextPct));
  }, [value, minNum, maxNum]);

  return (
    <div
      ref={wrapRef}
      className={`ui-slider ui-slider--${tone}${disabled ? ' is-disabled' : ''}${className ? ` ${className}` : ''}`}
      style={{ '--slider-pct': initialPct } as React.CSSProperties}
    >
      <div className="ui-slider-track" aria-hidden="true">
        <div className="ui-slider-fill" />
      </div>
      <div className="ui-slider-thumb" aria-hidden="true" />
      <input
        {...rest}
        ref={setInputRef}
        type="range"
        min={min}
        max={max}
        value={value}
        defaultValue={defaultValue}
        disabled={disabled}
        className="ui-slider-input"
        onInput={(e) => {
          const nextPct = computeSliderPct(Number(e.currentTarget.value), minNum, maxNum);
          wrapRef.current?.style.setProperty('--slider-pct', String(nextPct));
          onInput?.(e);
        }}
      />
    </div>
  );
});

Slider.displayName = 'Slider';
