'use client';

import { useId, useState, type ReactNode } from 'react';

export interface AdminTooltipRow {
  label: string;
  value: string;
  tone?: 'crimson' | 'pine' | 'ochre' | 'muted';
}

export function AdminTooltip({
  title,
  text,
  rows,
  note,
  placement = 'top',
  align = 'center',
  children,
}: {
  title?: string;
  text?: string;
  rows?: readonly AdminTooltipRow[];
  note?: string;
  placement?: 'top' | 'bottom';
  align?: 'center' | 'left' | 'right';
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  return (
    <span
      className="admin-tip-anchor"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
      aria-describedby={open ? tooltipId : undefined}
    >
      {children}
      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          className={`admin-tip-box placement-${placement} align-${align}`}
        >
          {title && <span className="admin-tip-title">{title}</span>}
          {text && <span className="admin-tip-text">{text}</span>}
          {rows && rows.length > 0 && (
            <span className="admin-tip-rows">
              {rows.map((row) => (
                <span key={row.label} className="admin-tip-row">
                  <span className="admin-tip-row-label">{row.label}</span>
                  <span className={`admin-tip-row-val${row.tone ? ` tone-${row.tone}` : ''}`}>
                    {row.value}
                  </span>
                </span>
              ))}
            </span>
          )}
          {note && <span className="admin-tip-note">{note}</span>}
        </span>
      )}
    </span>
  );
}

export function AdminInfoTip({
  title,
  text,
  align = 'right',
  placement = 'top',
}: {
  title?: string;
  text: string;
  align?: 'center' | 'left' | 'right';
  placement?: 'top' | 'bottom';
}) {
  return (
    <AdminTooltip title={title} text={text} placement={placement} align={align}>
      <button
        type="button"
        className="admin-info-btn"
        aria-label={title ? `Info: ${title}` : 'Metric information'}
      >
        i
      </button>
    </AdminTooltip>
  );
}
