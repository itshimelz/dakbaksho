'use client';

import React from 'react';
import { cn } from '@/lib/cn';

export type ButtonVariant =
  | 'wax'
  | 'ink'
  | 'tonal'
  | 'outline'
  | 'brass'
  | 'ghost'
  | 'pine'
  | 'danger'
  | 'primary'
  | 'secondary';

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';
export type ButtonSurface = 'auto' | 'dark';

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  surface?: ButtonSurface;
  fullWidth?: boolean;
  active?: boolean;
  iconOnly?: boolean;
  loading?: boolean;
  className?: string;
}

function resolveButtonVariant(variant: ButtonVariant): Exclude<ButtonVariant, 'primary' | 'secondary'> {
  if (variant === 'primary') return 'wax';
  if (variant === 'secondary') return 'outline';
  return variant;
}

export function buttonVariants({
  variant = 'outline',
  size = 'md',
  surface = 'auto',
  fullWidth = false,
  active = false,
  iconOnly = false,
  loading = false,
  className,
}: ButtonStyleOptions = {}): string {
  const resolved = resolveButtonVariant(variant);
  return cn(
    'ui-btn',
    `ui-btn--${resolved}`,
    `ui-btn--${size}`,
    surface === 'dark' && 'ui-btn--surface-dark',
    fullWidth && 'ui-btn--full',
    iconOnly && 'ui-btn--icon-only',
    active && 'is-active',
    loading && 'is-loading',
    className
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  surface?: ButtonSurface;
  fullWidth?: boolean;
  active?: boolean;
  loading?: boolean;
  loadingText?: React.ReactNode;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'outline',
    size = 'md',
    surface = 'auto',
    fullWidth = false,
    active = false,
    loading = false,
    loadingText,
    leftIcon,
    rightIcon,
    type = 'button',
    disabled = false,
    className,
    children,
    ...rest
  },
  ref
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={buttonVariants({
        variant,
        size,
        surface,
        fullWidth,
        active,
        loading,
        className,
      })}
      {...rest}
    >
      {loading ? (
        <span className="ui-btn-spinner" aria-hidden="true" />
      ) : (
        leftIcon && (
          <span className="ui-btn-icon" aria-hidden="true">
            {leftIcon}
          </span>
        )
      )}
      {loading && loadingText !== undefined ? loadingText : children}
      {!loading && rightIcon && (
        <span className="ui-btn-icon ui-btn-icon--right" aria-hidden="true">
          {rightIcon}
        </span>
      )}
    </button>
  );
});
