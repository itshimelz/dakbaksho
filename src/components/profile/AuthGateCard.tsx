'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import '@/app/styles/desk-clarity.css';
import { solveBotChallenge } from '@/lib/security/bot-shield-client';
import { LocationPostOfficeField } from '@/components/ui/LocationPostOfficeField';
import type { PostalLocationState } from '@/lib/location/use-postal-location';
import { TurnstileWidget } from '@/components/profile/TurnstileWidget';
import {
  describeEmailBlockReason,
  isBlockedTestOrDisposableEmail,
} from '@/lib/security/email-policy';
import {
  ArrowRightIcon,
  ChevronDownIcon,
  QuillIcon,
} from '@/components/icons/PostalIcons';
import {
  Button,
  Field,
  PasswordInput,
  TextArea,
  TextInput,
} from '@/components/ui/primitives';
import '@/app/(auth)/auth.css';

export interface AuthGateCardProps {
  initialMode?: 'login' | 'signup';
  onModeChange?: (mode: 'login' | 'signup') => void;
  postalLocation: PostalLocationState;
  onSignIn: (email: string, password: string) => Promise<string | null>;
  onSignUp: (data: {
    name: string;
    email: string;
    password: string;
    bio: string;
    homeCity: string;
    honeypot?: string;
    challengeToken?: string;
    challengeSolution?: string;
    turnstileToken?: string;
  }) => Promise<string | null>;
}

export function AuthGateCard({
  initialMode = 'login',
  onModeChange,
  postalLocation,
  onSignIn,
  onSignUp,
}: AuthGateCardProps) {
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'forgot'>(initialMode);
  const [authBusy, setAuthBusy] = useState(false);
  const [authStatus, setAuthStatus] = useState<{ tone: 'info' | 'ok' | 'err'; text: string } | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotCooldown, setForgotCooldown] = useState(0);
  const [showResendVerify, setShowResendVerify] = useState(false);
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [signupBio, setSignupBio] = useState('');
  const [bioOpen, setBioOpen] = useState(false);
  const [signupCity, setSignupCity] = useState(postalLocation.city.id);
  const [signupHoneypot, setSignupHoneypot] = useState('');
  const [signupChallenge, setSignupChallenge] = useState<{
    token: string;
    nonce: string;
    difficulty: number;
    solution: string | null;
    turnstileSiteKey: string | null;
    issuedAtMs: number;
    expiresAtMs: number;
  } | null>(null);
  const challengeReqRef = useRef<number>(0);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  useEffect(() => {
    setSignupCity(postalLocation.city.id);
  }, [postalLocation.city.id]);

  const loadSignupChallenge = useCallback(async () => {
    const reqId = ++challengeReqRef.current;
    try {
      const res = await fetch('/api/security/challenge?purpose=signup', { cache: 'no-store' });
      if (!res.ok) return null;
      const issuedAtMs = Date.now();
      const data = (await res.json()) as {
        token: string;
        nonce: string;
        difficulty: number;
        expiresAt?: number;
        turnstileSiteKey?: string | null;
      };
      const expiresAtMs =
        typeof data.expiresAt === 'number' && Number.isFinite(data.expiresAt)
          ? data.expiresAt
          : issuedAtMs + 9 * 60 * 1000;
      const base = {
        token: data.token,
        nonce: data.nonce,
        difficulty: data.difficulty,
        solution: null as string | null,
        turnstileSiteKey: data.turnstileSiteKey ?? null,
        issuedAtMs,
        expiresAtMs,
      };
      if (challengeReqRef.current === reqId) {
        setSignupChallenge(base);
      }
      const solution = await solveBotChallenge(data.nonce, data.difficulty);
      const solved = { ...base, solution };
      if (challengeReqRef.current === reqId) {
        setSignupChallenge(solved);
      }
      return solved;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (authMode !== 'signup') return;
    void loadSignupChallenge();
  }, [authMode, loadSignupChallenge]);

  useEffect(() => {
    if (forgotCooldown <= 0) return;
    const id = window.setInterval(() => {
      setForgotCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [forgotCooldown]);

  const switchMode = (next: 'login' | 'signup' | 'forgot') => {
    if (authBusy || next === authMode) return;
    setAuthMode(next);
    setAuthStatus(null);
    setShowResendVerify(false);
    if (next === 'forgot' && loginEmail.trim()) {
      setForgotEmail(loginEmail.trim());
    }
    if (next === 'login' || next === 'signup') {
      onModeChange?.(next);
    }
  };

  const handleResendVerification = async () => {
    const email = loginEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      setAuthStatus({ tone: 'err', text: 'Enter your email address first.' });
      return;
    }
    setAuthBusy(true);
    setAuthStatus({ tone: 'info', text: 'Sending verification link...' });
    try {
      const res = await fetch('/api/auth/send-verification-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, callbackURL: '/verify-email' }),
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        setAuthStatus({
          tone: 'err',
          text: data?.message || 'Could not send verification link right now.',
        });
        return;
      }
      setAuthStatus({
        tone: 'ok',
        text: 'Verification link sent. Please check your inbox and spam folder.',
      });
      setShowResendVerify(false);
    } catch {
      setAuthStatus({ tone: 'err', text: 'Network error. Please try again.' });
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div id="authSection" className="auth-shell auth-shell-v2">
      <div className="registry-inner">
        <div
          className={`auth-mode-tabs${authMode === 'signup' ? ' is-signup' : ''}`}
          role="tablist"
          aria-label="Account action"
        >
          <span className="auth-mode-indicator" aria-hidden="true" />
          <button
            id="tabLoginBtn"
            type="button"
            role="tab"
            aria-selected={authMode === 'login'}
            disabled={authBusy}
            className={`auth-mode-tab${authMode === 'login' ? ' is-active' : ''}`}
            onClick={() => switchMode('login')}
          >
            <span>Sign in</span>
          </button>
          <button
            id="tabSignupBtn"
            type="button"
            role="tab"
            aria-selected={authMode === 'signup'}
            disabled={authBusy}
            className={`auth-mode-tab${authMode === 'signup' ? ' is-active' : ''}`}
            onClick={() => switchMode('signup')}
          >
            <span>Create account</span>
          </button>
        </div>

        <div className="auth-mode-intro" key={`intro-${authMode}`}>
          <h2 className="auth-mode-heading">
            {authMode === 'login'
              ? 'Open your Postbox'
              : authMode === 'signup'
                ? 'Claim your PO Box'
                : 'Reset your password'}
          </h2>
        </div>

        {authStatus && (
          <div
            id="authErrorBox"
            className={`addr-resolve-pill auth-status-pill auth-status-animated tone-${authStatus.tone === 'info' ? 'warn' : authStatus.tone}`}
            role={authStatus.tone === 'err' ? 'alert' : 'status'}
          >
            {authStatus.text}
          </div>
        )}

        <div className="auth-form-stage" key={authMode}>
          {authMode === 'login' ? (
            <form
              id="loginForm"
              className="auth-form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!loginEmail.trim() || !loginPassword) {
                  setAuthStatus({ tone: 'err', text: 'Enter your email and password.' });
                  return;
                }
                setAuthStatus({ tone: 'info', text: 'Signing in...' });
                setAuthBusy(true);
                try {
                  const err = await onSignIn(loginEmail, loginPassword);
                  if (err) {
                    setAuthStatus({ tone: 'err', text: err });
                    setShowResendVerify(/verify your (email|address)|email not verified/i.test(err));
                  } else {
                    setShowResendVerify(false);
                    setAuthStatus({ tone: 'ok', text: 'Signed in. Opening your account...' });
                  }
                } catch {
                  setAuthStatus({ tone: 'err', text: 'Unable to sign in right now. Please try again.' });
                } finally {
                  setAuthBusy(false);
                }
              }}
            >
              <Field label="Email" htmlFor="loginEmail" className="auth-field">
                <TextInput
                  id="loginEmail"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="name@example.com"
                  required
                  disabled={authBusy}
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                />
              </Field>
              <Field label="Password" htmlFor="loginPassword" className="auth-field">
                <PasswordInput
                  id="loginPassword"
                  autoComplete="current-password"
                  placeholder="Your password"
                  required
                  disabled={authBusy}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                />
              </Field>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                disabled={authBusy}
                className="auth-submit-btn"
              >
                <span>{authBusy ? 'Signing in...' : 'Sign in'}</span>
                {!authBusy && <ArrowRightIcon className="btn-svg-ico btn-ico-sm auth-submit-arrow" />}
              </Button>
              <div className="auth-sublink-row">
                <button
                  type="button"
                  className="auth-text-link"
                  disabled={authBusy}
                  onClick={() => switchMode('forgot')}
                >
                  Forgot password?
                </button>
                {showResendVerify && (
                  <button
                    type="button"
                    className="auth-text-link"
                    disabled={authBusy}
                    onClick={handleResendVerification}
                  >
                    Resend verification
                  </button>
                )}
              </div>
            </form>
          ) : authMode === 'forgot' ? (
            <form
              id="forgotPasswordForm"
              className="auth-form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const cleaned = forgotEmail.trim().toLowerCase();
                if (!cleaned || !cleaned.includes('@')) {
                  setAuthStatus({ tone: 'err', text: 'Enter a valid email address.' });
                  return;
                }
                setAuthBusy(true);
                setAuthStatus({ tone: 'info', text: 'Requesting reset link...' });
                try {
                  const res = await fetch('/api/auth/request-password-reset', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      email: cleaned,
                      redirectTo: '/reset-password',
                    }),
                  });
                  const data = (await res.json().catch(() => null)) as { message?: string } | null;
                  if (!res.ok) {
                    setAuthStatus({
                      tone: 'err',
                      text: data?.message || 'Unable to send reset link right now.',
                    });
                    return;
                  }
                  setForgotCooldown(60);
                  setAuthStatus({
                    tone: 'ok',
                    text: 'If an account exists with this email, a reset link has been sent.',
                  });
                } catch {
                  setAuthStatus({ tone: 'err', text: 'Network error. Please try again.' });
                } finally {
                  setAuthBusy(false);
                }
              }}
            >
              <p className="auth-helper-copy">
                Enter the email connected to your PO Box. We&rsquo;ll send a single-use reset link
                that expires in 1 hour.
              </p>
              <Field label="Email" htmlFor="forgotEmail" className="auth-field">
                <TextInput
                  id="forgotEmail"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="name@example.com"
                  required
                  disabled={authBusy}
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                />
              </Field>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                disabled={authBusy || forgotCooldown > 0}
                className="auth-submit-btn"
              >
                <span>
                  {authBusy
                    ? 'Sending link...'
                    : forgotCooldown > 0
                      ? `Wait ${forgotCooldown}s`
                      : 'Send reset link'}
                </span>
                {!authBusy && forgotCooldown === 0 && (
                  <ArrowRightIcon className="btn-svg-ico btn-ico-sm auth-submit-arrow" />
                )}
              </Button>
              <div className="auth-sublink-row">
                <button
                  type="button"
                  className="auth-text-link"
                  disabled={authBusy}
                  onClick={() => switchMode('login')}
                >
                  Back to sign in
                </button>
              </div>
            </form>
          ) : (
            <form
              id="signupForm"
              className="auth-form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!signupName.trim() || !signupEmail.trim()) {
                  setAuthStatus({ tone: 'err', text: 'Provide your full name and email address.' });
                  return;
                }
                const emailPolicy = isBlockedTestOrDisposableEmail(signupEmail);
                if (emailPolicy.blocked) {
                  setAuthStatus({ tone: 'err', text: describeEmailBlockReason(emailPolicy.reason) });
                  return;
                }
                if (signupPassword.length < 10) {
                  setAuthStatus({ tone: 'err', text: 'Password must be at least 10 characters.' });
                  return;
                }
                if (signupPassword.length > 128) {
                  setAuthStatus({ tone: 'err', text: 'Password must be 128 characters or fewer.' });
                  return;
                }
                if (signupPassword !== signupConfirmPassword) {
                  setAuthStatus({
                    tone: 'err',
                    text: 'Passwords do not match. Please re-enter the same password in both fields.',
                  });
                  return;
                }
                setAuthStatus({ tone: 'info', text: 'Creating your account...' });
                setAuthBusy(true);
                try {
                  let activeChallenge = signupChallenge;
                  if (
                    !activeChallenge?.token ||
                    !activeChallenge.solution ||
                    Date.now() > activeChallenge.expiresAtMs
                  ) {
                    activeChallenge = await loadSignupChallenge();
                  }
                  if (activeChallenge) {
                    const elapsedMs = Date.now() - activeChallenge.issuedAtMs;
                    if (elapsedMs < 1600) {
                      await new Promise((resolve) => window.setTimeout(resolve, 1600 - elapsedMs));
                    }
                  }
                  const err = await onSignUp({
                    name: signupName,
                    email: signupEmail,
                    password: signupPassword,
                    bio: signupBio,
                    homeCity: signupCity,
                    honeypot: signupHoneypot,
                    challengeToken: activeChallenge?.token,
                    challengeSolution: activeChallenge?.solution ?? undefined,
                    turnstileToken: turnstileToken ?? undefined,
                  });
                  if (err) {
                    const needsVerifyAfterSignup =
                      err.toLowerCase().includes('account created') &&
                      /verify your (email|address)|email not verified/i.test(err);
                    if (needsVerifyAfterSignup) {
                      setLoginEmail(signupEmail.trim().toLowerCase());
                      setAuthMode('login');
                      setShowResendVerify(true);
                      setAuthStatus({ tone: 'ok', text: err });
                    } else {
                      setAuthStatus({ tone: 'err', text: err });
                      setTurnstileToken(null);
                      setTurnstileResetKey((k) => k + 1);
                      void loadSignupChallenge();
                    }
                  } else {
                    setAuthStatus({ tone: 'ok', text: 'Account created! Preparing your Dakbaksho...' });
                  }
                } catch {
                  setAuthStatus({ tone: 'err', text: 'Unable to create account right now. Please try again.' });
                  setTurnstileToken(null);
                  setTurnstileResetKey((k) => k + 1);
                  void loadSignupChallenge();
                } finally {
                  setAuthBusy(false);
                }
              }}
            >
              <div className="auth-field-grid">
                <Field label="Full Name" htmlFor="signupName" className="auth-field">
                  <TextInput
                    id="signupName"
                    required
                    disabled={authBusy}
                    autoComplete="name"
                    placeholder="Your name"
                    value={signupName}
                    onChange={(e) => setSignupName(e.target.value)}
                  />
                </Field>
                <Field label="Email" htmlFor="signupEmail" className="auth-field">
                  <TextInput
                    id="signupEmail"
                    type="email"
                    required
                    disabled={authBusy}
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="name@example.com"
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                  />
                </Field>
              </div>

              <div className="auth-field-grid">
                <Field label="Password" htmlFor="signupPassword" className="auth-field">
                  <PasswordInput
                    id="signupPassword"
                    autoComplete="new-password"
                    minLength={10}
                    maxLength={128}
                    placeholder="10+ characters"
                    required
                    disabled={authBusy}
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                  />
                </Field>
                <Field
                  label="Confirm Password"
                  htmlFor="signupConfirmPassword"
                  className="auth-field"
                  error={
                    signupConfirmPassword.length > 0 && signupPassword !== signupConfirmPassword
                      ? 'Passwords do not match.'
                      : undefined
                  }
                >
                  <PasswordInput
                    id="signupConfirmPassword"
                    autoComplete="new-password"
                    minLength={10}
                    maxLength={128}
                    placeholder="Repeat password"
                    required
                    disabled={authBusy}
                    showLabel="Show confirm password"
                    hideLabel="Hide confirm password"
                    value={signupConfirmPassword}
                    onChange={(e) => setSignupConfirmPassword(e.target.value)}
                  />
                </Field>
              </div>

              <div className="auth-po-group">
                <LocationPostOfficeField
                  label="Home Post Office"
                  cityId={signupCity}
                  location={postalLocation}
                  compact
                  onManualSelect={(cityId) => setSignupCity(cityId)}
                />
              </div>

              <div className="auth-bio-disclosure">
                <button
                  type="button"
                  className={`auth-bio-toggle${bioOpen ? ' is-open' : ''}`}
                  aria-expanded={bioOpen}
                  onClick={() => setBioOpen((v) => !v)}
                >
                  <span className="auth-bio-toggle-label">
                    <QuillIcon className="btn-svg-ico btn-ico-sm" />
                    <span>{bioOpen ? 'Hide bio' : 'Add bio (optional)'}</span>
                  </span>
                  <ChevronDownIcon className="btn-svg-ico btn-ico-sm auth-bio-chevron" />
                </button>
                <div className={`smooth-collapse${bioOpen ? ' is-open' : ''}`} aria-hidden={!bioOpen}>
                  <div className="smooth-collapse-inner">
                    <Field label="Brief Biography" htmlFor="signupBio" className="auth-field auth-bio-field">
                      <TextArea
                        id="signupBio"
                        disabled={authBusy}
                        rows={3}
                        placeholder="A short note shown on your postal calling card..."
                        value={signupBio}
                        onChange={(e) => setSignupBio(e.target.value)}
                      />
                    </Field>
                  </div>
                </div>
              </div>

              <div className="hp-field" aria-hidden="true">
                <label htmlFor="signupWebsite">Reference</label>
                <input
                  id="signupWebsite"
                  name="postal_hp_ref"
                  type="text"
                  tabIndex={-1}
                  autoComplete="one-time-code"
                  value={signupHoneypot}
                  onChange={(e) => setSignupHoneypot(e.target.value)}
                />
              </div>
              <TurnstileWidget
                siteKey={signupChallenge?.turnstileSiteKey ?? null}
                onToken={setTurnstileToken}
                resetKey={turnstileResetKey}
              />
              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                disabled={authBusy}
                className="auth-submit-btn"
              >
                <span>{authBusy ? 'Claiming PO Box...' : 'Claim PO Box'}</span>
                {!authBusy && <ArrowRightIcon className="btn-svg-ico btn-ico-sm auth-submit-arrow" />}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
