'use client';

import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'secondary' | 'crimson' | 'dispatch';
}

export function Button({ variant = 'secondary', className = '', children, ...props }: ButtonProps) {
  const base =
    variant === 'dispatch'
      ? 'primary-dispatch-btn'
      : variant === 'crimson'
        ? 'icon-btn btn-crimson'
        : 'icon-btn';
  return (
    <button type="button" className={`${base} ${className}`.trim()} {...props}>
      {children}
    </button>
  );
}
