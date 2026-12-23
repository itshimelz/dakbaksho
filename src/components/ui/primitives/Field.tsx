'use client';

import React, { useState } from 'react';

export interface FieldProps {
  label?: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  className = '',
  children,
}: FieldProps) {
  return (
    <div className={`ui-field${className ? ` ${className}` : ''}`}>
      {label && (
        <label className="ui-field-label" htmlFor={htmlFor}>
          {label}
        </label>
      )}
      {children}
      {hint && !error && <div className="ui-field-hint">{hint}</div>}
      {error && (
        <div className="ui-field-error" role="status">
          {error}
        </div>
      )}
    </div>
  );
}

export const TextInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(function TextInput({ className = '', ...rest }, ref) {
  return (
    <input
      ref={ref}
      className={`ui-input${className ? ` ${className}` : ''}`}
      {...rest}
    />
  );
});

export const TextArea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function TextArea({ className = '', ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      className={`ui-textarea${className ? ` ${className}` : ''}`}
      {...rest}
    />
  );
});

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  showLabel?: string;
  hideLabel?: string;
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput(
    {
      className = '',
      showLabel = 'Show password',
      hideLabel = 'Hide password',
      disabled,
      ...rest
    },
    ref
  ) {
    const [visible, setVisible] = useState(false);

    return (
      <div className="ui-password-wrap">
        <input
          ref={ref}
          type={visible ? 'text' : 'password'}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          disabled={disabled}
          className={`ui-input${className ? ` ${className}` : ''}`}
          {...rest}
        />
        <button
          type="button"
          className="ui-password-toggle"
          disabled={disabled}
          aria-label={visible ? hideLabel : showLabel}
          aria-pressed={visible}
          onClick={() => setVisible((prev) => !prev)}
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
    );
  }
);
