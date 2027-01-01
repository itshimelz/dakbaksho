'use client';

import React from 'react';
import { cn } from '@/lib/cn';

export type CardVariant = 'sheet' | 'inset' | 'flat';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'article' | 'section';
  variant?: CardVariant;
  padding?: CardPadding;
  interactive?: boolean;
  selected?: boolean;
}

export function Card({
  as = 'div',
  variant = 'sheet',
  padding = 'md',
  interactive = false,
  selected = false,
  className,
  children,
  ...rest
}: CardProps) {
  const Tag = as;
  return (
    <Tag
      className={cn(
        'ui-card',
        variant !== 'sheet' && `ui-card--${variant}`,
        `ui-card--pad-${padding}`,
        interactive && 'ui-card--interactive',
        selected && 'is-selected',
        className
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}
