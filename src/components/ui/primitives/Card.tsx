'use client';

import React from 'react';

export type CardVariant = 'sheet' | 'inset' | 'flat';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'article' | 'section';
  variant?: CardVariant;
  padding?: CardPadding;
}

export function Card({
  as = 'div',
  variant = 'sheet',
  padding = 'md',
  className = '',
  children,
  ...rest
}: CardProps) {
  const Tag = as;
  const classes = [
    'ui-card',
    variant !== 'sheet' ? `ui-card--${variant}` : '',
    `ui-card--pad-${padding}`,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Tag className={classes} {...rest}>
      {children}
    </Tag>
  );
}
