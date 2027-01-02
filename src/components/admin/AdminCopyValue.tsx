'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckIcon, CopyIcon } from '@/components/icons/PostalIcons';

async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function AdminCopyValue({
  value,
  displayValue,
  label,
  className = '',
}: {
  value: string;
  displayValue?: string;
  label: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    const ok = await copyToClipboard(value);
    if (!ok) return;
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 1600);
  }

  const ariaLabel = copied ? `Copied ${label}` : `Copy ${label} ${value}`;

  return (
    <span className={`admin-copy-item${className ? ` ${className}` : ''}`}>
      <span className="admin-copy-text">{displayValue ?? value}</span>
      <button
        type="button"
        className={`admin-copy-btn${copied ? ' is-copied' : ''}`}
        onClick={(event) => void handleCopy(event)}
        aria-label={ariaLabel}
        title={copied ? `Copied ${label}` : `Copy ${label}`}
      >
        {copied ? (
          <CheckIcon className="admin-copy-ico" />
        ) : (
          <CopyIcon className="admin-copy-ico" />
        )}
      </button>
    </span>
  );
}
