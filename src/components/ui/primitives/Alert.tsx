'use client';

import React from 'react';
import { cn } from '@/lib/cn';

export type AlertTone = 'neutral' | 'brass' | 'pine' | 'wax';

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: AlertTone;
  title?: string;
  action?: React.ReactNode;
}

export function Alert({
  tone = 'brass',
  title,
  action,
  className,
  children,
  ...rest
}: AlertProps) {
  return (
    <div className={cn('ui-alert', `ui-alert--${tone}`, className)} role="status" {...rest}>
      <div className="ui-alert-body">
        {title && <strong className="ui-alert-title">{title}</strong>}
        <div className="ui-alert-text">{children}</div>
      </div>
      {action && <div className="ui-alert-action">{action}</div>}
    </div>
  );
}
