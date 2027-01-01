'use client';

import React from 'react';
import { buttonVariants, type ButtonSize, type ButtonSurface, type ButtonVariant } from './Button';

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  'aria-label': string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  surface?: ButtonSurface;
  active?: boolean;
  loading?: boolean;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    variant = 'outline',
    size = 'md',
    surface = 'auto',
    active = false,
    loading = false,
    type = 'button',
    disabled = false,
    className,
    children,
    ...rest
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonVariants({
        variant,
        size,
        surface,
        active,
        loading,
        iconOnly: true,
        className,
      })}
      {...rest}
    >
      {loading ? <span className="ui-btn-spinner" aria-hidden="true" /> : children}
    </button>
  );
});
