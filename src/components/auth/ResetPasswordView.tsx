'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@/components/icons/PostalIcons';
import { Button, Field, PasswordInput } from '@/components/ui/primitives';
import '@/app/(auth)/auth.css';

interface ResetPasswordViewProps {
  token: string | null;
  errorCode: string | null;
}

export function ResetPasswordView({ token, errorCode }: ResetPasswordViewProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [status, setStatus] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    errorCode
      ? {
          tone: 'err',
          text: 'This reset link has expired or is no longer valid. Request a fresh link from sign in.',
        }
      : null
  );

  const missingToken = !token || Boolean(errorCode);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (newPassword.length < 10) {
      setStatus({ tone: 'err', text: 'Password must be at least 10 characters.' });
      return;
    }
    if (newPassword.length > 128) {
      setStatus({ tone: 'err', text: 'Password must be 128 characters or fewer.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus({ tone: 'err', text: 'Passwords do not match.' });
      return;
    }

    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword, token }),
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        const fallback =
          res.status === 429
            ? 'Too many reset attempts. Please wait a moment and try again.'
            : res.status >= 500
              ? 'Password reset service is temporarily unavailable. Please try again shortly.'
              : 'Could not reset password. Your link may have expired—please request a new one.';
        setStatus({
          tone: 'err',
          text: data?.message || fallback,
        });
        return;
      }
      setDone(true);
      setStatus({ tone: 'ok', text: 'Password updated. You can now sign in with your new password.' });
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
            {done ? 'Password updated' : 'Set a new password'}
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

        {done ? (
          <div className="auth-form-stack">
            <Link href="/login" className="auth-inline-action-link">
              <Button variant="primary" size="lg" fullWidth className="auth-submit-btn">
                <span>Go to sign in</span>
                <ArrowRightIcon className="btn-svg-ico btn-ico-sm auth-submit-arrow" />
              </Button>
            </Link>
          </div>
        ) : missingToken ? (
          <div className="auth-form-stack">
            <p className="auth-helper-copy">
              Password reset links expire after 1 hour for your security. Return to sign in and
              use &ldquo;Forgot password?&rdquo; to receive a fresh link.
            </p>
            <Link href="/login" className="auth-inline-action-link">
              <Button variant="primary" size="lg" fullWidth className="auth-submit-btn">
                <span>Back to sign in</span>
                <ArrowRightIcon className="btn-svg-ico btn-ico-sm auth-submit-arrow" />
              </Button>
            </Link>
          </div>
        ) : (
          <form className="auth-form-stack" onSubmit={handleSubmit}>
            <Field label="New Password" htmlFor="resetNewPassword" className="auth-field">
              <PasswordInput
                id="resetNewPassword"
                autoComplete="new-password"
                minLength={10}
                maxLength={128}
                placeholder="10+ characters"
                required
                disabled={busy}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </Field>
            <Field
              label="Confirm Password"
              htmlFor="resetConfirmPassword"
              className="auth-field"
              error={
                confirmPassword.length > 0 && newPassword !== confirmPassword
                  ? 'Passwords do not match.'
                  : undefined
              }
            >
              <PasswordInput
                id="resetConfirmPassword"
                autoComplete="new-password"
                minLength={10}
                maxLength={128}
                placeholder="Repeat new password"
                required
                disabled={busy}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </Field>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={busy}
              className="auth-submit-btn"
            >
              <span>{busy ? 'Updating password...' : 'Update password'}</span>
              {!busy && <ArrowRightIcon className="btn-svg-ico btn-ico-sm auth-submit-arrow" />}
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
