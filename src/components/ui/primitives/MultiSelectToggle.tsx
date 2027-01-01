'use client';

import React from 'react';
import { cn } from '@/lib/cn';

export interface MultiSelectToggleOption<T extends string = string> {
  id: T;
  label: string;
  hint?: string;
  disabled?: boolean;
}

export interface MultiSelectToggleSingleProps<T extends string = string> {
  mode?: 'single';
  options: readonly MultiSelectToggleOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  showActiveHint?: boolean;
  className?: string;
}

export interface MultiSelectToggleMultipleProps<T extends string = string> {
  mode: 'multiple';
  options: readonly MultiSelectToggleOption<T>[];
  value: readonly T[];
  onChange: (next: T[]) => void;
  ariaLabel: string;
  allowEmpty?: boolean;
  showActiveHint?: boolean;
  className?: string;
}

export type MultiSelectToggleProps<T extends string = string> =
  | MultiSelectToggleSingleProps<T>
  | MultiSelectToggleMultipleProps<T>;

export function MultiSelectToggle<T extends string = string>(
  props: MultiSelectToggleProps<T>
) {
  const { options, ariaLabel, className, showActiveHint = true } = props;

  const isSelected = (id: T): boolean => {
    if (props.mode === 'multiple') {
      return props.value.includes(id);
    }
    return props.value === id;
  };

  const handleSelect = (id: T) => {
    if (props.mode === 'multiple') {
      const exists = props.value.includes(id);
      if (exists) {
        if (props.allowEmpty === false && props.value.length <= 1) {
          return;
        }
        props.onChange(props.value.filter((item) => item !== id));
      } else {
        props.onChange([...props.value, id]);
      }
      return;
    }
    if (props.value !== id) {
      props.onChange(id);
    }
  };

  const activeHint =
    showActiveHint && props.mode !== 'multiple'
      ? options.find((opt) => opt.id === props.value)?.hint
      : undefined;

  return (
    <div className={cn('ui-multi-toggle-wrap', className)}>
      <div className="ui-multi-toggle" role="group" aria-label={ariaLabel}>
        {options.map((opt) => {
          const pressed = isSelected(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={pressed}
              disabled={opt.disabled}
              className={cn('ui-multi-toggle-btn', pressed && 'is-pressed')}
              onClick={() => handleSelect(opt.id)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      {activeHint ? <p className="ui-multi-toggle-hint">{activeHint}</p> : null}
    </div>
  );
}
