'use client';

import React, { useId } from 'react';

export interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
  className = '',
}: SwitchProps) {
  const autoId = useId();
  const controlId = id ?? autoId;

  return (
    <div className={`ui-switch-row${disabled ? ' is-disabled' : ''}${className ? ` ${className}` : ''}`}>
      <div className="ui-switch-copy">
        <label htmlFor={controlId} className="ui-switch-label">
          {label}
        </label>
        {description && <p className="ui-switch-desc">{description}</p>}
      </div>
      <button
        id={controlId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className={`ui-switch-track${checked ? ' is-checked' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="ui-switch-thumb" aria-hidden="true" />
      </button>
    </div>
  );
}
