'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@/components/icons/PostalIcons';
import { Button, Field, TextInput } from '@/components/ui/primitives';
import '@/app/(auth)/auth.css';

interface VerifyEmailViewProps {
  initialEmail?: string;
  initialVerified?: boolean;
  errorCode?: string | null;
}

export function VerifyEmailView({
  initialEmail = '',
  initialVerified = false,
  errorCode = null,
}: VerifyEmailViewProps) {
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [status, setStatus] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    errorCode
      ? {
          tone: 'err',
          text: 'That verification link is invalid or has expired. Enter your email to request a new one.',
        }
      : initialVerified
        ? {
            tone: 'ok',
            text: 'Your email address is verified. Your Dakbaksho PO Box is ready to use.',
          }
        : null
  );

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const id = window.setInterval(() => {
      setCooldownSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownSec]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setStatus({ tone: 'err', text: 'Enter a valid email address.' });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch('/api/auth/send-verification-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleaned,
          callbackURL: '/verify-email',
        }),
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        const fallback =
          res.status === 429
            ? 'Too many verification requests. Please wait a minute and try again.'
            : res.status >= 500
              ? 'Email service is temporarily unavailable. Please try again shortly.'
              : 'Unable to send verification email right now.';
        setStatus({
          tone: 'err',
          text: data?.message || fallback,
        });
        return;
      }
      setCooldownSec(60);
      setStatus({
        tone: 'ok',
        text: 'If an unverified account matches this email, a fresh verification link is on its way.',
      });
    } catch {
      setStatus({ tone: 'err', text: 'Network error. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div id="authSection" className="auth-shell auth-shell-v2">
      <div className="registry-inner">
        <div className="auth-mode-intro">
          <h2 className="auth-mode-heading">
            {initialVerified && !errorCode ? 'Email verified' : 'Verify your email'}
          </h2>
        </div>

        {status && (
          <div
            className={`addr-resolve-pill auth-status-pill auth-status-animated tone-${status.tone}`}
            role={status.tone === 'err' ? 'alert' : 'status'}
          >
            {status.text}
          </div>
        )}

        {initialVerified && !errorCode ? (
          <div className="auth-form-stack">
            <Link href="/profile" className="auth-inline-action-link">
              <Button variant="primary" size="lg" fullWidth className="auth-submit-btn">
                <span>Open your desk</span>
                <ArrowRightIcon className="btn-svg-ico btn-ico-sm auth-submit-arrow" />
              </Button>
            </Link>
          </div>
        ) : (
          <form className="auth-form-stack" onSubmit={handleResend}>
            <p className="auth-helper-copy">
              Verification links expire after 24 hours. Enter your account email to receive a new
              confirmation link.
            </p>
            <Field label="Email" htmlFor="verifyResendEmail" className="auth-field">
              <TextInput
                id="verifyResendEmail"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="name@example.com"
                required
                disabled={busy}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={busy || cooldownSec > 0}
              className="auth-submit-btn"
            >
              <span>
                {busy
                  ? 'Sending link...'
                  : cooldownSec > 0
                    ? `Wait ${cooldownSec}s`
                    : 'Send verification link'}
              </span>
              {!busy && cooldownSec === 0 && (
                <ArrowRightIcon className="btn-svg-ico btn-ico-sm auth-submit-arrow" />
              )}
            </Button>
            <div className="auth-sublink-row">
              <Link href="/login" className="auth-text-link">
                Back to sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
