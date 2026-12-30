'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import '@/app/styles/desk-clarity.css';
import { solveBotChallenge } from '@/lib/security/bot-shield-client';
import { LocationPostOfficeField } from '@/components/ui/LocationPostOfficeField';
import type { PostalLocationState } from '@/lib/location/use-postal-location';
import { TurnstileWidget } from '@/components/profile/TurnstileWidget';
import {
  ArrowRightIcon,
  ChevronDownIcon,
  LetterboxIcon,
  QuillIcon,
  ShieldLockIcon,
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
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(initialMode);
  const [authBusy, setAuthBusy] = useState(false);
  const [authStatus, setAuthStatus] = useState<{ tone: 'info' | 'ok' | 'err'; text: string } | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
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

  const switchMode = (next: 'login' | 'signup') => {
    if (authBusy || next === authMode) return;
    setAuthMode(next);
    setAuthStatus(null);
    onModeChange?.(next);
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
            <LetterboxIcon className="btn-svg-ico btn-ico-sm" />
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
            <QuillIcon className="btn-svg-ico btn-ico-sm" />
            <span>Create account</span>
          </button>
        </div>

        <div className="auth-mode-intro" key={`intro-${authMode}`}>
          <h2 className="auth-mode-heading">
            {authMode === 'login' ? 'Open your Postbox' : 'Register your PO Box'}
          </h2>
          <p className="auth-mode-lead">
            {authMode === 'login'
              ? 'Sign in with your email and password to sync your letters and keepsakes.'
              : 'Set up your permanent postal identity in under a minute.'}
          </p>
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
                  } else {
                    setAuthStatus({ tone: 'ok', text: 'Signed in. Opening your account...' });
                  }
                } catch {
                  setAuthStatus({ tone: 'err', text: 'Unable to sign in right now. Please try again.' });
                } finally {
                  setAuthBusy(false);
                }
              }}
            >
              <Field label="Account email" htmlFor="loginEmail" className="auth-field">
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
                  placeholder="Enter your password"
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
                    setAuthStatus({ tone: 'err', text: err });
                    setTurnstileToken(null);
                    setTurnstileResetKey((k) => k + 1);
                    void loadSignupChallenge();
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
                <Field label="Account email" htmlFor="signupEmail" className="auth-field">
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
                <Field label="Password (10–128 chars)" htmlFor="signupPassword" className="auth-field">
                  <PasswordInput
                    id="signupPassword"
                    autoComplete="new-password"
                    minLength={10}
                    maxLength={128}
                    placeholder="At least 10 characters"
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
                    placeholder="Re-enter password"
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
                  label="Home Post Office (Auto-Detected)"
                  cityId={signupCity}
                  location={postalLocation}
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
                    <span>{bioOpen ? 'Hide brief biography' : 'Add brief biography (optional)'}</span>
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
                <span>{authBusy ? 'Creating account...' : 'Create account'}</span>
                {!authBusy && <ArrowRightIcon className="btn-svg-ico btn-ico-sm auth-submit-arrow" />}
              </Button>
              <p className="auth-shield-note">
                <ShieldLockIcon className="btn-svg-ico btn-ico-sm" />
                <span>Protected against automated sign-ups.</span>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
