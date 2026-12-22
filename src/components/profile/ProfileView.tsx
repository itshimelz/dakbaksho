'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import {
  FONT_MAP,
  INK_MAP,
  PAPER_MAP,
  SEAL_MAP,
  type StationeryTheme,
} from '@/lib/constants/stationery';
import { format1886Date, getInitials } from '@/lib/postal/transit';
import { POSTAL_EMAIL_DOMAIN, validateHandle } from '@/lib/postal/handles';
import {
  buildPostmarkPassport,
  getPostalRank,
  getReceivingPolicyMeta,
} from '@/lib/postal/profile-utils';
import { solveBotChallenge } from '@/lib/security/bot-shield-client';
import { CheckIcon, CopyIcon, QuillIcon, SettingsIcon } from '@/components/icons/PostalIcons';
import { LocationPostOfficeField } from '@/components/ui/LocationPostOfficeField';
import type { PostalLocationState } from '@/lib/location/use-postal-location';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { TurnstileWidget } from '@/components/profile/TurnstileWidget';
import { CallingCardModal } from '@/components/profile/CallingCardModal';
import type { DeskUser } from '@/types/desk';
import type { LetterRecord, ReceivingPolicy } from '@/types/postal';

type ActiveProfileModal = null | 'edit_profile' | 'claim_handle' | 'calling_card';

function formatPostmarkShortDate(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '01.01.86';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}.${mm}.${yy}`;
}

export const ProfileView = React.memo(function ProfileView({
  user,
  letters,
  contactsCount = 0,
  hideHandle = false,
  receivingPolicy = 'EVERYONE',
  defaultStationery,
  e2eeActive = false,
  postalLocation,
  onToggleHideHandle: _onToggleHideHandle,
  onChangeReceivingPolicy,
  onSignIn,
  onSignUp,
  onSaveProfile,
  openClaimSignal = 0,
  onOpenContacts,
  onOpenSettings,
  onToast,
}: {
  user: DeskUser | null;
  letters: LetterRecord[];
  contactsCount?: number;
  hideHandle?: boolean;
  receivingPolicy?: ReceivingPolicy;
  defaultStationery?: StationeryTheme;
  e2eeActive?: boolean;
  postalLocation: PostalLocationState;
  onToggleHideHandle?: (nextHidden: boolean) => void;
  onChangeReceivingPolicy?: (next: ReceivingPolicy) => void;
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
  onSaveProfile: (patch: Partial<DeskUser>) => void;
  openClaimSignal?: number;
  onOpenContacts?: () => void;
  onOpenSettings: () => void;
  onToast: (msg: string) => void;
}) {
  const confirm = useConfirm();
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authBusy, setAuthBusy] = useState(false);
  const [authStatus, setAuthStatus] = useState<{ tone: 'info' | 'ok' | 'err'; text: string } | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showSignupConfirmPassword, setShowSignupConfirmPassword] = useState(false);
  const [signupBio, setSignupBio] = useState('');
  const [signupCity, setSignupCity] = useState(postalLocation.city.id);

  useEffect(() => {
    setSignupCity(postalLocation.city.id);
  }, [postalLocation.city.id]);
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
  const challengeReqRef = useRef<number>(0); const [turnstileToken, setTurnstileToken] = useState<string | null>(null);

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
    if (user || authMode !== 'signup') return;
    void loadSignupChallenge();
  }, [user, authMode, loadSignupChallenge]);

  useEffect(() => {
    if (openClaimSignal > 0) {
      setClaimMsg(null);
      setActiveModal('claim_handle');
    }
  }, [openClaimSignal]);

  const [copiedPoBox, setCopiedPoBox] = useState(false);
  const [copiedHandle, setCopiedHandle] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveProfileModal>(null);
  const [claimInput, setClaimInput] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimMsg, setClaimMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [editName, setEditName] = useState(user?.name || '');
  const [editCity, setEditCity] = useState(user?.homeCity || 'dhaka');
  const [editBio, setEditBio] = useState(user?.bio || '');
  const [checklistDismissed, setChecklistDismissed] = useState(false);

  const checklistStorageKey = user ? `dakbaksho_profile_checklist_v1:${user.poBox}` : null;

  useEffect(() => {
    if (!checklistStorageKey || typeof window === 'undefined') return;
    try {
      setChecklistDismissed(window.localStorage.getItem(checklistStorageKey) === '1');
    } catch {}
  }, [checklistStorageKey]);

  React.useEffect(() => {
    if (!user) return;
    setEditName(user.name);
    setEditCity(user.homeCity);
    setEditBio(user.bio);
  }, [user]);

  const postmarkPassport = useMemo(() => buildPostmarkPassport(letters), [letters]);

  const stats = useMemo(() => {
    const sent = letters.filter((l) => l.direction === 'outgoing').length;
    const received = letters.filter((l) => l.direction === 'incoming').length;
    const keepsakes = letters.filter((l) => l.direction === 'incoming' && l.archived).length;
    const km = letters.reduce((sum, l) => sum + (l.distanceKm || 0), 0);
    return { sent, received, keepsakes, km, cities: postmarkPassport.length };
  }, [letters, postmarkPassport.length]);

  const postalRank = useMemo(
    () => getPostalRank(stats.sent + stats.received, stats.km),
    [stats.sent, stats.received, stats.km]
  );

  const policyMeta = useMemo(
    () => getReceivingPolicyMeta(receivingPolicy),
    [receivingPolicy]
  );

  if (!user) {
    return (
      <div id="authSection" className="auth-shell">
        <div className="registry-inner">
          <div className="auth-tabs auth-segmented" role="radiogroup" aria-label="Account action">
            <button
              type="button"
              id="tabLoginBtn"
              className={`auth-tab-btn${authMode === 'login' ? ' active' : ''}`}
              data-auth-mode="login"
              role="radio"
              aria-checked={authMode === 'login'}
              disabled={authBusy}
              onClick={() => {
                setAuthMode('login');
                setAuthStatus(null);
                setShowLoginPassword(false);
                setShowSignupPassword(false);
                setShowSignupConfirmPassword(false);
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              id="tabSignupBtn"
              className={`auth-tab-btn${authMode === 'signup' ? ' active' : ''}`}
              data-auth-mode="signup"
              role="radio"
              aria-checked={authMode === 'signup'}
              disabled={authBusy}
              onClick={() => {
                setAuthMode('signup');
                setAuthStatus(null);
                setShowLoginPassword(false);
                setShowSignupPassword(false);
                setShowSignupConfirmPassword(false);
              }}
            >
              Create account
            </button>
          </div>

          {authStatus && (
            <div
              id="authErrorBox"
              className={`addr-resolve-pill tone-${authStatus.tone === 'info' ? 'warn' : authStatus.tone}`}
              style={{ marginBottom: 12, padding: '8px 10px', fontSize: '0.82rem' }}
              role={authStatus.tone === 'err' ? 'alert' : 'status'}
            >
              {authStatus.text}
            </div>
          )}

          {authMode === 'login' ? (
            <form
              id="loginForm"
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
              <div className="auth-field">
                <label className="field-caption" htmlFor="loginEmail">
                  Account email
                </label>
                <input
                  id="loginEmail"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  disabled={authBusy}
                  className="panel-input"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                />
              </div>
              <div className="auth-field">
                <label className="field-caption" htmlFor="loginPassword">
                  Password
                </label>
                <div className="auth-password-wrap">
                  <input
                    id="loginPassword"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    disabled={authBusy}
                    className="panel-input"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showLoginPassword}
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                  >
                    {showLoginPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
              <TurnstileWidget siteKey={signupChallenge?.turnstileSiteKey ?? null} onToken={setTurnstileToken} /><button type="submit" className="primary-dispatch-btn" disabled={authBusy}>
                {authBusy ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          ) : (
            <form
              id="signupForm"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!signupName.trim() || !signupEmail.trim()) {
                  setAuthStatus({
                    tone: 'err',
                    text: 'Provide your full name and email address.',
                  });
                  return;
                }
                if (signupPassword.length < 10) {
                  setAuthStatus({
                    tone: 'err',
                    text: 'Password must be at least 10 characters.',
                  });
                  return;
                }
                if (signupPassword.length > 128) {
                  setAuthStatus({
                    tone: 'err',
                    text: 'Password must be 128 characters or fewer.',
                  });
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
                    challengeSolution: activeChallenge?.solution ?? undefined, turnstileToken: turnstileToken ?? undefined,
                  });
                  if (err) {
                    setAuthStatus({ tone: 'err', text: err });
                    void loadSignupChallenge();
                  } else {
                    setAuthStatus({ tone: 'ok', text: 'Account created! Preparing your Dakbaksho...' });
                  }
                } catch {
                  setAuthStatus({ tone: 'err', text: 'Unable to create account right now. Please try again.' });
                  void loadSignupChallenge();
                } finally {
                  setAuthBusy(false);
                }
              }}
            >
              <div className="auth-field">
                <label className="field-caption" htmlFor="signupName">
                  Full Name
                </label>
                <input id="signupName" required disabled={authBusy} autoComplete="name" className="panel-input" value={signupName} onChange={(e) => setSignupName(e.target.value)} />
              </div>
              <div className="auth-field">
                <label className="field-caption" htmlFor="signupEmail">
                  Account email
                </label>
                <input
                  id="signupEmail"
                  type="email"
                  required
                  disabled={authBusy}
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="panel-input"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                />
              </div>
              <div className="auth-field">
                <label className="field-caption" htmlFor="signupPassword">
                  Password (10–128 characters)
                </label>
                <div className="auth-password-wrap">
                  <input
                    id="signupPassword"
                    type={showSignupPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    minLength={10}
                    maxLength={128}
                    required
                    disabled={authBusy}
                    className="panel-input"
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showSignupPassword}
                    onClick={() => setShowSignupPassword((prev) => !prev)}
                  >
                    {showSignupPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
              <div className="auth-field">
                <label className="field-caption" htmlFor="signupConfirmPassword">
                  Confirm Password
                </label>
                <div className="auth-password-wrap">
                  <input
                    id="signupConfirmPassword"
                    type={showSignupConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    minLength={10}
                    maxLength={128}
                    required
                    disabled={authBusy}
                    className="panel-input"
                    value={signupConfirmPassword}
                    onChange={(e) => setSignupConfirmPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    aria-label={showSignupConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    aria-pressed={showSignupConfirmPassword}
                    onClick={() => setShowSignupConfirmPassword((prev) => !prev)}
                  >
                    {showSignupConfirmPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                {signupConfirmPassword.length > 0 && signupPassword !== signupConfirmPassword && (
                  <div className="addr-resolve-pill tone-err" role="status" style={{ marginTop: 6 }}>
                    Passwords do not match.
                  </div>
                )}
              </div>
              <div className="auth-field">
                <LocationPostOfficeField
                  label="Home Post Office (Auto-Detected)"
                  cityId={signupCity}
                  location={postalLocation}
                  onManualSelect={(cityId) => setSignupCity(cityId)}
                />
              </div>
              <div className="auth-field">
                <label className="field-caption" htmlFor="signupBio">
                  Brief Biography
                </label>
                <textarea id="signupBio" disabled={authBusy} className="panel-input" rows={3} value={signupBio} onChange={(e) => setSignupBio(e.target.value)} />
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
              <TurnstileWidget siteKey={signupChallenge?.turnstileSiteKey ?? null} onToken={setTurnstileToken} /><button type="submit" className="primary-dispatch-btn" disabled={authBusy}>
                {authBusy ? 'Creating account...' : 'Create account'}
              </button>
              <p className="auth-shield-note">Protected against automated sign-ups.</p>
            </form>
          )}
        </div>
      </div>
    );
  }

  const city = getCityById(user.homeCity);
  const fullHandle = user.handle ? `${user.handle}@${POSTAL_EMAIL_DOMAIN}` : null;

  async function handleCopyPoBox() {
    if (!user) return;
    try {
      await navigator.clipboard.writeText(user.poBox);
      setCopiedPoBox(true);
      onToast(`Copied ${user.poBox}`);
      window.setTimeout(() => setCopiedPoBox(false), 1800);
    } catch {
      onToast(user.poBox);
    }
  }

  async function handleCopyHandle() {
    if (!fullHandle) return;
    try {
      await navigator.clipboard.writeText(fullHandle);
      setCopiedHandle(true);
      onToast(`Copied ${fullHandle}`);
      window.setTimeout(() => setCopiedHandle(false), 1800);
    } catch {
      onToast(fullHandle);
    }
  }

  const postmarkDate = formatPostmarkShortDate(user.joinedMs);
  const kitPaperLabel = defaultStationery ? PAPER_MAP[defaultStationery.paper]?.label || 'Cream Laid' : null;
  const kitInkLabel = defaultStationery ? INK_MAP[defaultStationery.ink]?.label || 'Sepia' : null;
  const kitFontLabel = defaultStationery ? FONT_MAP[defaultStationery.font]?.label || 'Literary' : null;
  const kitSealLabel = SEAL_MAP[user.defaultSeal]?.label || 'Monogram';

  return (
    <div id="profileSection" className="profile-shell">
      <div className="profile-overview-stack">
        <article
          className="registry-card social-profile-sheet"
          style={{ '--profile-accent': user.defaultWaxColor || '#7A1F1F' } as React.CSSProperties}
        >
          <div className="social-profile-hero">
            <div className="social-stamp-wrap">
              <div id="profileSealDisplay" className="social-stamp-frame">
                <div className="social-stamp-mat">
                  <WaxSealSvg
                    sealId={user.defaultSeal}
                    initials={getInitials(user.name)}
                    size={72}
                    color={user.defaultWaxColor}
                  />
                </div>
              </div>
              <div className="social-stamp-postmark" aria-hidden="true">
                <span className="social-postmark-date">{postmarkDate}</span>
              </div>
            </div>

            <div className="social-identity-header">
              <div className="social-name-row">
                <h2 id="profileDisplayName" className="social-profile-name">
                  {user.name}
                </h2>
                <span
                  className="social-rank-tag"
                  title={postalRank.nextLabel ? `Next rank: ${postalRank.nextLabel}` : 'Highest postal rank achieved'}
                >
                  {postalRank.title}
                </span>
              </div>

              <div className="social-address-row">
                {fullHandle && !hideHandle && (
                  <>
                    <button
                      type="button"
                      className="social-address-link"
                      title={`Copy handle (${fullHandle})`}
                      onClick={() => void handleCopyHandle()}
                    >
                      <span>{copiedHandle ? 'Copied' : `@${fullHandle}`}</span>
                      {copiedHandle ? (
                        <CheckIcon className="pobox-copy-ico" />
                      ) : (
                        <CopyIcon className="pobox-copy-ico" />
                      )}
                    </button>
                    <span className="social-meta-sep" aria-hidden="true">·</span>
                  </>
                )}
                <button
                  type="button"
                  className="social-address-link"
                  aria-label="Copy PO Box code"
                  title={`Copy PO Box (${user.poBox})`}
                  onClick={() => void handleCopyPoBox()}
                >
                  <span>{copiedPoBox ? 'Copied' : user.poBox}</span>
                  {copiedPoBox ? (
                    <CheckIcon className="pobox-copy-ico" />
                  ) : (
                    <CopyIcon className="pobox-copy-ico" />
                  )}
                </button>
              </div>

              <div className="social-meta-line">
                <span id="profileDisplayCity">{city.name}</span>
                <span className="social-meta-sep" aria-hidden="true">·</span>
                <span id="profileDisplayJoined">Joined {format1886Date(user.joinedMs)}</span>
              </div>
            </div>

            <div className="social-identity-details">
              {user.bio && (
                <p id="profileDisplayBio" className="social-profile-bio">
                  {user.bio}
                </p>
              )}

              <div className="social-status-links">
                <button
                  type="button"
                  className={`social-inline-link tone-${policyMeta.tone}`}
                  title={`${policyMeta.description} Click to switch receiving availability.`}
                  onClick={() => {
                    if (!onChangeReceivingPolicy) {
                      onOpenSettings();
                      return;
                    }
                    const order: ReceivingPolicy[] = ['EVERYONE', 'CONTACTS_ONLY', 'PAUSED'];
                    const next = order[(order.indexOf(receivingPolicy) + 1) % order.length];
                    onChangeReceivingPolicy(next);
                  }}
                >
                  <span className="social-status-dot" aria-hidden="true" />
                  <span className="social-inline-link-text">{policyMeta.label}</span>
                </button>

                {e2eeActive && (
                  <button
                    type="button"
                    className="social-inline-link"
                    title="Your mailbox uses end-to-end encryption. Open Settings to manage keys."
                    onClick={onOpenSettings}
                  >
                    <span className="social-inline-link-text">E2EE Active</span>
                  </button>
                )}

                {defaultStationery && (
                  <button
                    type="button"
                    className="social-inline-link"
                    title={`Default stationery: ${kitPaperLabel}, ${kitInkLabel}, ${kitFontLabel}, ${kitSealLabel}. Click to customize.`}
                    onClick={onOpenSettings}
                  >
                    <span
                      className="social-kit-swatch"
                      style={{ backgroundColor: user.defaultWaxColor || '#86201D' }}
                      aria-hidden="true"
                    />
                    <span className="social-inline-link-text">
                      {kitPaperLabel} · {kitInkLabel} · {kitSealLabel}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="social-action-bar" role="toolbar" aria-label="Profile actions">
            <button
              type="button"
              className="social-action-btn"
              aria-label="Edit Profile"
              onClick={() => setActiveModal('edit_profile')}
            >
              <QuillIcon className="btn-svg-ico" />
              <span>Edit Profile</span>
            </button>
            <button
              type="button"
              className="social-action-btn social-action-primary"
              title="Open your shareable 4:5 Postal Calling Card with QR code"
              onClick={() => setActiveModal('calling_card')}
            >
              <CopyIcon className="btn-svg-ico" />
              <span>Calling Card</span>
            </button>
            {onOpenContacts && (
              <button
                type="button"
                className="social-action-btn"
                onClick={onOpenContacts}
              >
                <span>Contacts</span>
              </button>
            )}
            {!user.handle && (
              <button
                type="button"
                className="social-action-btn"
                onClick={() => {
                  setClaimMsg(null);
                  setActiveModal('claim_handle');
                }}
              >
                <span>Claim Handle</span>
              </button>
            )}
          </div>

          <div className="social-stats-row" aria-label="Correspondence statistics">
            <div className="social-stat-col">
              <span className="social-stat-label">Sent</span>
              <span id="statSent" className="social-stat-val">{stats.sent}</span>
            </div>
            <div className="social-stat-col">
              <span className="social-stat-label">Received</span>
              <span id="statReceived" className="social-stat-val">{stats.received}</span>
            </div>
            {onOpenContacts ? (
              <button
                type="button"
                className="social-stat-col social-stat-interactive"
                onClick={onOpenContacts}
              >
                <span className="social-stat-label">Contacts</span>
                <span id="statContacts" className="social-stat-val">{contactsCount}</span>
              </button>
            ) : (
              <div className="social-stat-col">
                <span className="social-stat-label">Contacts</span>
                <span id="statContacts" className="social-stat-val">{contactsCount}</span>
              </div>
            )}
            <div className="social-stat-col">
              <span className="social-stat-label">Keepsakes</span>
              <span id="statKeepsakes" className="social-stat-val">{stats.keepsakes}</span>
            </div>
            <div className="social-stat-col">
              <span className="social-stat-label">Cities</span>
              <span id="statCities" className="social-stat-val">{stats.cities}</span>
            </div>
            <div className="social-stat-col">
              <span className="social-stat-label">Distance</span>
              <span id="statKm" className="social-stat-val">
                {stats.km.toLocaleString()}
                <span className="social-stat-unit">km</span>
              </span>
            </div>
          </div>
        </article>

        {!checklistDismissed && (!user.handle || !user.bio) && (
          <div className="profile-checklist-bar" role="region" aria-label="Complete your profile">
            <div className="profile-checklist-steps">
              <button
                type="button"
                className={`profile-check-step${user.handle ? ' done' : ''}`}
                onClick={() => {
                  if (!user.handle) {
                    setClaimMsg(null);
                    setActiveModal('claim_handle');
                  }
                }}
              >
                <span>{user.handle ? '✓' : '1.'} Claim @{POSTAL_EMAIL_DOMAIN}</span>
              </button>
              <button
                type="button"
                className={`profile-check-step${user.bio ? ' done' : ''}`}
                onClick={() => setActiveModal('edit_profile')}
              >
                <span>{user.bio ? '✓' : '2.'} Add a short bio</span>
              </button>
              <button
                type="button"
                className="profile-check-step"
                onClick={() => setActiveModal('calling_card')}
              >
                <span>3. Share 4:5 calling card</span>
              </button>
            </div>
            <button
              type="button"
              className="profile-checklist-dismiss"
              onClick={() => {
                setChecklistDismissed(true);
                if (checklistStorageKey && typeof window !== 'undefined') {
                  try {
                    window.localStorage.setItem(checklistStorageKey, '1');
                  } catch {}
                }
              }}
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      <ModalSheet
        open={activeModal === 'claim_handle' && !user.handle}
        onClose={() => setActiveModal(null)}
        title="Claim postal handle"
        subtitle={`Choose a permanent @${POSTAL_EMAIL_DOMAIN} address. Once locked, it cannot be changed.`}
        size="sm"
        footer={
          <>
            <button type="button" className="icon-btn" onClick={() => setActiveModal(null)}>
              Cancel
            </button>
            <button type="submit" form="claimHandleModalForm" className="icon-btn btn-crimson" disabled={claimBusy}>
              {claimBusy ? 'Locking...' : 'Lock handle'}
            </button>
          </>
        }
      >
        <form
          id="claimHandleModalForm"
          className="modal-sheet-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const check = validateHandle(claimInput, { isGuest: false });
            if (!check.valid || !check.handle) {
              setClaimMsg({ tone: 'err', text: check.error ?? 'Invalid handle.' });
              return;
            }
            const ok = await confirm({
              title: 'Claim permanent handle?',
              message: `Lock "${check.postalEmail}" as your permanent address? Once claimed, it cannot be renamed.`,
              confirmLabel: 'Lock handle',
              tone: 'danger',
            });
            if (!ok) return;
            setClaimBusy(true);
            setClaimMsg(null);
            try {
              const res = await fetch('/api/users/handle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ handle: check.handle }),
              });
              if (res.ok) {
                onSaveProfile({ handle: check.handle });
                setClaimInput('');
                setActiveModal(null);
                onToast(`Permanent address ${check.postalEmail} locked`);
              } else if (res.status === 401) {
                onSaveProfile({ handle: check.handle });
                setClaimInput('');
                setActiveModal(null);
                onToast(`Saved local address ${check.postalEmail}`);
              } else {
                const data = (await res.json()) as { error?: string };
                setClaimMsg({ tone: 'err', text: data.error ?? 'Could not claim handle.' });
              }
            } catch {
              onSaveProfile({ handle: check.handle });
              setClaimInput('');
              setActiveModal(null);
              onToast(`Saved ${check.postalEmail}`);
            } finally {
              setClaimBusy(false);
            }
          }}
        >
          <div>
            <label htmlFor="claimHandleInput" className="field-caption">
              Desired Handle
            </label>
            <div className="handle-input-row">
              <input
                id="claimHandleInput"
                type="text"
                className="panel-input"
                value={claimInput}
                onChange={(e) => {
                  setClaimInput(e.target.value);
                  if (claimMsg) setClaimMsg(null);
                }}
                placeholder="your-name"
                aria-invalid={claimMsg?.tone === 'err'}
                aria-describedby={claimMsg ? 'claimHandleFeedback' : 'claimHandleHint'}
                spellCheck={false}
              />
              <span className="handle-domain-suffix">@{POSTAL_EMAIL_DOMAIN}</span>
            </div>
            <div id="claimHandleHint" className="field-caption profile-address-hint">
              Letters, numbers, dots, and hyphens only.
            </div>
          </div>
          {claimMsg && (
            <div id="claimHandleFeedback" className={`addr-resolve-pill tone-${claimMsg.tone}`} role="status">
              {claimMsg.text}
            </div>
          )}
        </form>
      </ModalSheet>

      <ModalSheet
        open={activeModal === 'edit_profile'}
        onClose={() => setActiveModal(null)}
        title="Edit Profile"
        subtitle={city.name}
        size="md"
        footer={
          <>
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                setActiveModal(null);
                onOpenSettings();
              }}
            >
              <SettingsIcon />
              <span>Settings</span>
            </button>
            <button type="submit" form="profileEditForm" className="icon-btn btn-crimson">
              Save changes
            </button>
          </>
        }
      >
        <form
          id="profileEditForm"
          className="modal-sheet-form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            onSaveProfile({
              name: editName.trim() || user.name,
              homeCity: editCity,
              bio: editBio.trim(),
            });
            setActiveModal(null);
          }}
        >
          <div className="form-grid-2">
            <div>
              <label className="field-caption" htmlFor="editProfileName">
                Display Name
              </label>
              <input
                id="editProfileName"
                className="panel-input"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="profile-dropdown-wrap">
              <LocationPostOfficeField
                label="Home Post Office"
                cityId={editCity}
                location={postalLocation}
                actionLabel="Update to Current GPS"
                onUseDetected={(detected) => setEditCity(detected.id)}
                onManualSelect={(cityId) => setEditCity(cityId)}
                compact
              />
            </div>
          </div>
          <div>
            <label className="field-caption" htmlFor="editProfileBio">
              Short Bio
            </label>
            <textarea
              id="editProfileBio"
              className="panel-input"
              rows={2}
              placeholder="A brief note about you (optional)"
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
            />
          </div>
          <div className="profile-readonly-field" id="profileDisplayEmail">
            <span className="field-caption">Account email (private)</span>
            <div className="profile-readonly-value">{user.email}</div>
          </div>
        </form>
      </ModalSheet>

      <CallingCardModal
        open={activeModal === 'calling_card'}
        onClose={() => setActiveModal(null)}
        user={user}
        hideHandle={hideHandle}
        receivingPolicy={receivingPolicy}
        rank={postalRank}
        onToast={onToast}
      />
    </div>
  );
});
