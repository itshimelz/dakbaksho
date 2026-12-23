'use client';

import React from 'react';

export interface SectionHeaderProps {
  title: string;
  kicker?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  id?: string;
  className?: string;
}

export function SectionHeader({
  title,
  kicker,
  meta,
  actions,
  id,
  className = '',
}: SectionHeaderProps) {
  return (
    <div className={`ui-section-head${className ? ` ${className}` : ''}`}>
      <div className="ui-section-head-copy">
        {kicker && <span className="ui-section-kicker">{kicker}</span>}
        <div className="ui-section-title-row">
          <h2 id={id} className="ui-section-title">
            {title}
          </h2>
          {meta && <span className="ui-section-meta">{meta}</span>}
        </div>
      </div>
      {actions && <div className="ui-section-actions">{actions}</div>}
    </div>
  );
}
