'use client';

import React from 'react';
import { cn } from '@/lib/cn';

export interface ToggleProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  pressed: boolean;
  onPressedChange: (next: boolean) => void;
  size?: 'xs' | 'sm' | 'md';
}

export const Toggle = React.forwardRef<HTMLButtonElement, ToggleProps>(function Toggle(
  { pressed, onPressedChange, size = 'sm', className, children, type = 'button', onClick, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-pressed={pressed}
      className={cn('ui-toggle', `ui-toggle--${size}`, pressed && 'is-pressed', className)}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) {
          onPressedChange(!pressed);
        }
      }}
      {...rest}
    >
      {children}
    </button>
  );
});

export interface ToggleGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  ariaLabel: string;
}

export function ToggleGroup({ ariaLabel, className, children, ...rest }: ToggleGroupProps) {
  return (
    <div className={cn('ui-toggle-group', className)} role="group" aria-label={ariaLabel} {...rest}>
      {children}
    </div>
  );
}
