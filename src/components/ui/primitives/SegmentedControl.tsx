'use client';

import React from 'react';
import { cn } from '@/lib/cn';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  disabled?: boolean;
  id?: string;
}

export type SegmentedSize = 'xs' | 'sm' | 'md';
export type SegmentedVariant = 'wax' | 'ink';

export interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: SegmentedSize;
  variant?: SegmentedVariant;
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  variant = 'wax',
  fullWidth = false,
  disabled = false,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      className={cn(
        'ui-segmented',
        `ui-segmented--${size}`,
        `ui-segmented--${variant}`,
        fullWidth && 'ui-segmented--full',
        className
      )}
      role="radiogroup"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            id={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled || opt.disabled}
            className={cn('ui-segmented-btn', active && 'is-active')}
            onClick={() => onChange(opt.value)}
          >
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span className="ui-segmented-count">{opt.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
