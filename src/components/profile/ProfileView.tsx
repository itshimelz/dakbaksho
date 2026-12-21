'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import { STAMPS } from '@/lib/constants/stationery';
import { format1886Date, getInitials } from '@/lib/postal/transit';
import { formatPostalEmail, POSTAL_EMAIL_DOMAIN, validateHandle } from '@/lib/postal/handles';
import { solveBotChallenge } from '@/lib/security/bot-shield-client';
import { CheckIcon, CloseIcon, CopyIcon, SettingsIcon } from '@/components/icons/PostalIcons';
import { LocationPostOfficeField } from '@/components/ui/LocationPostOfficeField';
import type { PostalLocationState } from '@/lib/location/use-postal-location';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg'; import { TurnstileWidget } from '@/components/profile/TurnstileWidget';
import type {
  DeskContact,
  DeskContactRequest,
  DeskOutgoingContactRequest,
  DeskUser,
} from '@/types/desk';
import type { LetterRecord } from '@/types/postal';

type ProfileSubTab = 'collection' | 'contacts';

type ActiveProfileModal = null | 'add_friend' | 'edit_profile' | 'claim_handle';

type FriendAvatarTone = 'crimson' | 'pine' | 'indigo' | 'ochre';

const FRIEND_AVATAR_TONES: readonly FriendAvatarTone[] = ['crimson', 'pine', 'indigo', 'ochre'];

function getFriendAvatarTone(seed: string): FriendAvatarTone {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return FRIEND_AVATAR_TONES[hash % FRIEND_AVATAR_TONES.length];
}

export function ProfileView({
  user,
  letters,
  contacts,
  contactRequests = [],
  outgoingContactRequests = [],
  onRespondContactRequest,
  onSendContactRequestByAddress,
  onCancelContactRequest,
  hideHandle = false,
  postalLocation,
  onToggleHideHandle,
  onSignIn,
  onSignUp,
  onSaveProfile,
  onDeleteContact,
  onComposeToContact,
  onOpenSettings,
  onToast,
}: {
  user: DeskUser | null;
  letters: LetterRecord[];
  contacts: DeskContact[];
  contactRequests?: DeskContactRequest[];
  outgoingContactRequests?: DeskOutgoingContactRequest[];
  onRespondContactRequest?: (requestId: string, action: 'accept' | 'decline') => Promise<void> | void;
  onSendContactRequestByAddress?: (address: string) => Promise<string | null>;
  onCancelContactRequest?: (requestId: string) => Promise<void> | void;
  hideHandle?: boolean;
  postalLocation: PostalLocationState;
  onToggleHideHandle?: (nextHidden: boolean) => void;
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
  onDeleteContact: (contact: DeskContact) => void;
  onComposeToContact: (contact: DeskContact) => void;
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

  const [subTab, setSubTab] = useState<ProfileSubTab>(() => {
    if (typeof window === 'undefined') return 'contacts';
    const t = new URLSearchParams(window.location.search).get('profileTab');
    if (t === 'collection' || t === 'contacts') return t;
    return 'contacts';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (subTab === 'contacts') {
      url.searchParams.delete('profileTab');
    } else {
      url.searchParams.set('profileTab', subTab);
    }
    const next = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) {
      window.history.replaceState(null, '', next);
    }
  }, [subTab]);
  const [copiedPoBox, setCopiedPoBox] = useState(false);
  const [copiedPostalEmail, setCopiedPostalEmail] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [copiedFriendAddr, setCopiedFriendAddr] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveProfileModal>(null);
  const [claimInput, setClaimInput] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimMsg, setClaimMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [editName, setEditName] = useState(user?.name || '');
  const [editCity, setEditCity] = useState(user?.homeCity || 'dhaka');
  const [editBio, setEditBio] = useState(user?.bio || '');

  const [contactSearch, setContactSearch] = useState('');
  const [requestAddress, setRequestAddress] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [newContactError, setNewContactError] = useState<string | null>(null);

  React.useEffect(() => {
    if (!user) return;
    setEditName(user.name);
    setEditCity(user.homeCity);
    setEditBio(user.bio);
  }, [user]);

  const stats = useMemo(() => {
    const sent = letters.filter((l) => l.direction === 'outgoing').length;
    const received = letters.filter((l) => l.direction === 'incoming').length;
    const keepsakes = letters.filter((l) => l.direction === 'incoming' && l.archived).length;
    const km = letters.reduce((sum, l) => sum + (l.distanceKm || 0), 0);
    return { sent, received, keepsakes, km };
  }, [letters]);

  const collectedStamps = useMemo(() => new Set(letters.map((l) => l.stamp)), [letters]);

  const postmarkCities = useMemo(
    () => Array.from(new Set(letters.map((l) => l.senderCity))).slice(0, 12),
    [letters]
  );

  const letterCountByAddress = useMemo(() => {
    const counts = new Map<string, number>();
    const bump = (raw?: string | null) => {
      if (!raw) return;
      const key = raw.trim().toLowerCase();
      if (!key) return;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    };
    for (const ltr of letters) {
      if (ltr.direction === 'incoming') {
        if (ltr.senderType !== 'ANONYMOUS') {
          bump(ltr.senderPostalAddress);
        }
      } else {
        bump(ltr.recipientPoBoxCode);
        bump(ltr.recipientPostalAddress);
      }
    }
    return counts;
  }, [letters]);

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => {
      const cityName = getCityById(c.city).name.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.poBox.toLowerCase().includes(q) ||
        cityName.includes(q)
      );
    });
  }, [contacts, contactSearch]);

  if (!user) {
    return (
      <div id="authSection" className="auth-shell">
        <div className="registry-inner">
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              id="tabLoginBtn"
              className={`auth-tab-btn${authMode === 'login' ? ' active' : ''}`}
              data-auth-mode="login"
              role="tab"
              aria-selected={authMode === 'login'}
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
              role="tab"
              aria-selected={authMode === 'signup'}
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

  async function handleCopyPostalEmail() {
    if (!user?.handle) return;
    const addr = formatPostalEmail(user.handle);
    try {
      await navigator.clipboard.writeText(addr);
      setCopiedPostalEmail(true);
      onToast(`Copied ${addr}`);
      window.setTimeout(() => setCopiedPostalEmail(false), 1800);
    } catch {
      onToast(addr);
    }
  }

  async function handleShareAddress() {
    if (!user) return;
    const target = user.handle && !hideHandle ? formatPostalEmail(user.handle) : user.poBox;
    const link = `${window.location.origin}/?to=${encodeURIComponent(target)}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedShareLink(true);
      onToast(`Copied direct link for ${target}`);
      window.setTimeout(() => setCopiedShareLink(false), 1800);
    } catch {
      onToast(link);
    }
  }

  async function handleCopyFriendAddress(addr: string) {
    try {
      await navigator.clipboard.writeText(addr);
      setCopiedFriendAddr(addr);
      onToast(`Copied ${addr}`);
      window.setTimeout(() => {
        setCopiedFriendAddr((cur) => (cur === addr ? null : cur));
      }, 1800);
    } catch {
      onToast(addr);
    }
  }

  return (
    <div id="profileSection" className="profile-shell">
      <div className="registry-card profile-hero-card">
        <div className="registry-inner profile-hero-inner">
          <div className="profile-hero-top">
            <div className="profile-hero-identity">
              <div id="profileSealDisplay" className="profile-seal-wrap">
                <WaxSealSvg
                  sealId={user.defaultSeal}
                  initials={getInitials(user.name)}
                  size={56}
                  color={user.defaultWaxColor}
                />
              </div>
              <div className="profile-hero-meta">
                <h2 id="profileDisplayName" className="dossier-name">
                  {user.name}
                </h2>
                <div className="profile-meta-line">
                  <span id="profileDisplayCity">{city.name}</span>
                  <span aria-hidden="true">·</span>
                  <span id="profileDisplayJoined">Joined {format1886Date(user.joinedMs)}</span>
                </div>
                {user.bio && (
                  <p id="profileDisplayBio" className="dossier-bio profile-hero-bio">
                    {user.bio}
                  </p>
                )}
              </div>
            </div>

            <div className="profile-hero-actions three-actions">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setActiveModal('edit_profile')}
              >
                <span>Edit Profile</span>
              </button>
              <button
                type="button"
                className="icon-btn btn-crimson"
                title="Copy a direct compose link for your postal address"
                onClick={() => void handleShareAddress()}
              >
                {copiedShareLink ? <CheckIcon className="btn-svg-ico" /> : <CopyIcon className="btn-svg-ico" />}
                <span>{copiedShareLink ? 'Copied' : 'Share'}</span>
              </button>
              <button type="button" className="icon-btn" onClick={onOpenSettings}>
                <SettingsIcon />
                <span>Settings</span>
              </button>
            </div>
          </div>

          <div className="profile-address-grid" aria-label="Your postal addresses">
            <div className="profile-address-slot">
              <div className="profile-address-head">
                <span className="profile-address-label">PO Box</span>
                <span className="profile-address-status active">Always deliverable</span>
              </div>
              <div className="profile-address-value" id="profilePoBox">
                {user.poBox}
              </div>
              <div className="profile-address-actions">
                <button
                  type="button"
                  className="icon-btn compact-chip-btn"
                  aria-label="Copy PO Box code"
                  onClick={() => void handleCopyPoBox()}
                >
                  {copiedPoBox ? <CheckIcon className="pobox-copy-ico" /> : <CopyIcon className="pobox-copy-ico" />}
                  <span>{copiedPoBox ? 'Copied' : 'Copy PO Box'}</span>
                </button>
              </div>
            </div>

            <div className="profile-address-slot">
              {user.handle ? (
                <>
                  <div className="profile-address-head">
                    <span className="profile-address-label">Postal handle</span>
                    <span className={`profile-address-status${hideHandle ? ' muted' : ' active'}`}>
                      {hideHandle ? 'Hidden · PO Box only' : 'Visible'}
                    </span>
                  </div>
                  <div className={`profile-address-value${hideHandle ? ' is-hidden' : ''}`}>
                    {formatPostalEmail(user.handle)}
                  </div>
                  <div className="profile-address-actions">
                    <button
                      type="button"
                      className="icon-btn compact-chip-btn"
                      aria-label={`Copy @${POSTAL_EMAIL_DOMAIN} handle`}
                      onClick={() => void handleCopyPostalEmail()}
                    >
                      {copiedPostalEmail ? <CheckIcon className="pobox-copy-ico" /> : <CopyIcon className="pobox-copy-ico" />}
                      <span>{copiedPostalEmail ? 'Copied' : 'Copy handle'}</span>
                    </button>
                    {onToggleHideHandle && (
                      <button
                        type="button"
                        className="icon-btn compact-chip-btn"
                        aria-pressed={hideHandle}
                        onClick={() => onToggleHideHandle(!hideHandle)}
                      >
                        {hideHandle ? 'Show handle' : 'Hide handle'}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="profile-address-head">
                    <span className="profile-address-label">Postal handle</span>
                    <span className="profile-address-status muted">Not claimed</span>
                  </div>
                  <div className="profile-address-value is-hidden">
                    name@{POSTAL_EMAIL_DOMAIN}
                  </div>
                  <div className="profile-address-actions">
                    <button
                      type="button"
                      className="icon-btn btn-crimson compact-chip-btn"
                      onClick={() => {
                        setClaimMsg(null);
                        setActiveModal('claim_handle');
                      }}
                    >
                      Claim handle
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="profile-stats-grid profile-stats-strip" aria-label="Correspondence statistics">
            <div className="stat-cell">
              <div id="statSent" className="stat-num">
                {stats.sent}
              </div>
              <div className="field-caption">Sent</div>
            </div>
            <div className="stat-cell">
              <div id="statReceived" className="stat-num">
                {stats.received}
              </div>
              <div className="field-caption">Received</div>
            </div>
            <div className="stat-cell">
              <div id="statKeepsakes" className="stat-num">
                {stats.keepsakes}
              </div>
              <div className="field-caption">Keepsakes</div>
            </div>
            <div className="stat-cell">
              <div id="statKm" className="stat-num">
                {stats.km.toLocaleString()}
              </div>
              <div className="field-caption">Distance (km)</div>
            </div>
          </div>
        </div>
      </div>

      {subTab !== 'contacts' && contactRequests.length > 0 && (
        <div className="contact-req-banner" role="status">
          <span>
            {contactRequests.length} incoming contact {contactRequests.length === 1 ? 'request' : 'requests'} waiting
          </span>
          <button
            type="button"
            className="icon-btn btn-crimson compact-chip-btn"
            onClick={() => setSubTab('contacts')}
          >
            Review requests
          </button>
        </div>
      )}

      <div className="profile-subtabs two-tabs" role="tablist" aria-label="Profile sections">
        <button
          id="profile-tab-contacts"
          type="button"
          role="tab"
          aria-selected={subTab === 'contacts'}
          aria-controls="profile-panel-contacts"
          className={`profile-subtab${subTab === 'contacts' ? ' active' : ''}`}
          onClick={() => setSubTab('contacts')}
        >
          <span>Contacts</span>
          <span className="subtab-count">{contacts.length}</span>
          {contactRequests.length > 0 && (
            <span className="subtab-count alert" aria-label={`${contactRequests.length} pending requests`}>
              +{contactRequests.length}
            </span>
          )}
        </button>
        <button
          id="profile-tab-collection"
          type="button"
          role="tab"
          aria-selected={subTab === 'collection'}
          aria-controls="profile-panel-collection"
          className={`profile-subtab${subTab === 'collection' ? ' active' : ''}`}
          onClick={() => setSubTab('collection')}
        >
          <span>Stamps</span>
          <span className="subtab-count">
            {collectedStamps.size}/{STAMPS.length}
          </span>
        </button>
      </div>

      {subTab === 'contacts' && (
        <div
          key="contacts"
          id="profile-panel-contacts"
          role="tabpanel"
          aria-labelledby="profile-tab-contacts"
          className="registry-card profile-panel-card settings-tab-panel"
        >
          <div className="registry-inner">
            <div className="contact-requests-box">
              <div className="section-heading profile-section-head">
                <div>
                  <span>Contact requests</span>
                  <span className="word-count profile-head-count">
                    {contactRequests.length > 0 || outgoingContactRequests.length > 0
                      ? `${contactRequests.length} incoming · ${outgoingContactRequests.length} sent`
                      : 'None pending'}
                  </span>
                </div>
                <button
                  type="button"
                  className="icon-btn btn-crimson compact-chip-btn"
                  onClick={() => {
                    setNewContactError(null);
                    setActiveModal('add_friend');
                  }}
                >
                  Send request
                </button>
              </div>

              {contactRequests.length === 0 && outgoingContactRequests.length === 0 ? (
                <p className="profile-requests-empty">
                  Incoming and sent requests appear here. People are added to Contacts below only after both sides approve.
                </p>
              ) : (
                <div className="friend-request-list">
                  {onRespondContactRequest &&
                    contactRequests.map((req) => (
                      <div key={req.requestId} className="friend-request-card">
                        <div
                          className={`friend-avatar tone-${getFriendAvatarTone(`${req.requesterName}-${req.requesterAddress}`)}`}
                          aria-hidden="true"
                        >
                          {getInitials(req.requesterName)}
                        </div>
                        <div className="friend-card-info">
                          <div className="friend-name-row">
                            <span className="friend-name">{req.requesterName}</span>
                            <span className="req-direction-tag incoming">Incoming</span>
                          </div>
                          <div className="friend-meta">
                            <span>{getCityById(req.requesterCity).name}</span>
                            <span aria-hidden="true">·</span>
                            <span className="contact-row-pobox">
                              {req.requesterAddress.includes('@') ? 'Handle' : 'PO Box'}: {req.requesterAddress}
                            </span>
                          </div>
                        </div>
                        <div className="contact-row-actions">
                          <button
                            type="button"
                            className="icon-btn btn-crimson compact-chip-btn"
                            onClick={() => void onRespondContactRequest(req.requestId, 'accept')}
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            className="icon-btn compact-chip-btn"
                            onClick={() => void onRespondContactRequest(req.requestId, 'decline')}
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}

                  {onCancelContactRequest &&
                    outgoingContactRequests.map((req) => (
                      <div key={req.requestId} className="friend-request-card">
                        <div
                          className={`friend-avatar tone-${getFriendAvatarTone(`${req.targetName}-${req.targetAddress}`)}`}
                          aria-hidden="true"
                        >
                          {getInitials(req.targetName)}
                        </div>
                        <div className="friend-card-info">
                          <div className="friend-name-row">
                            <span className="friend-name">{req.targetName}</span>
                            <span className="req-direction-tag outgoing">Sent · Pending</span>
                          </div>
                          <div className="friend-meta">
                            <span>{getCityById(req.targetCity).name}</span>
                            <span aria-hidden="true">·</span>
                            <span className="contact-row-pobox">
                              {req.targetAddress.includes('@') ? 'Handle' : 'PO Box'}: {req.targetAddress}
                            </span>
                          </div>
                        </div>
                        <div className="contact-row-actions">
                          <button
                            type="button"
                            className="icon-btn compact-chip-btn"
                            onClick={() => void onCancelContactRequest(req.requestId)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="section-heading profile-section-head">
              <div>
                <span>Contacts</span>
                <span className="word-count profile-head-count">{contacts.length} mutual</span>
              </div>
            </div>

            {contacts.length > 0 && (
              <div className="address-book-search">
                <input
                  type="search"
                  className="panel-input"
                  aria-label="Search contacts"
                  placeholder="Search contacts by name, city, or address..."
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                />
              </div>
            )}

            {contacts.length === 0 ? (
              <div className="profile-empty-state">
                <div className="profile-empty-title">No contacts yet</div>
                <p className="profile-empty-desc">
                  Send a contact request using a PO Box or handle, or accept one from a notice.
                </p>
                <button
                  type="button"
                  className="icon-btn btn-crimson compact-chip-btn"
                  onClick={() => {
                    setNewContactError(null);
                    setActiveModal('add_friend');
                  }}
                >
                  + Add contact
                </button>
              </div>
            ) : filteredContacts.length === 0 ? (
              <div className="profile-empty-state">
                <div className="profile-empty-title">No matching contacts</div>
                <p className="profile-empty-desc">No contacts match &ldquo;{contactSearch.trim()}&rdquo;.</p>
                <button
                  type="button"
                  className="icon-btn compact-chip-btn"
                  onClick={() => setContactSearch('')}
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="friend-grid">
                {filteredContacts.map((c) => {
                  const cCity = getCityById(c.city);
                  const letterCount = letterCountByAddress.get(c.poBox.trim().toLowerCase()) ?? 0;
                  const tone = getFriendAvatarTone(`${c.name}-${c.poBox}`);
                  const isCopied = copiedFriendAddr === c.poBox;
                  return (
                    <article key={`${c.name}-${c.city}-${c.poBox}`} className="friend-card">
                      <div className="friend-card-top">
                        <div className={`friend-avatar tone-${tone}`} aria-hidden="true">
                          {getInitials(c.name)}
                        </div>
                        <div className="friend-card-info">
                          <div className="friend-name">{c.name}</div>
                          <div className="friend-meta">
                            <span>{cCity.name}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {letterCount > 0
                                ? `${letterCount} letter${letterCount === 1 ? '' : 's'}`
                                : 'Connected'}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="icon-btn contact-remove-btn"
                          aria-label={`Remove ${c.name}`}
                          onClick={() => onDeleteContact(c)}
                        >
                          <CloseIcon className="btn-svg-ico btn-ico-xs" />
                        </button>
                      </div>
                      <div className="friend-card-footer">
                        {c.poBox ? (
                          <button
                            type="button"
                            className="friend-addr-chip"
                            aria-label={`Copy ${c.name}'s postal address`}
                            onClick={() => void handleCopyFriendAddress(c.poBox)}
                          >
                            <span className="friend-addr-text">
                              {isCopied
                                ? 'Copied!'
                                : `${c.poBox.includes('@') ? 'Handle' : 'PO Box'}: ${c.poBox}`}
                            </span>
                            {isCopied ? (
                              <CheckIcon className="pobox-copy-ico" />
                            ) : (
                              <CopyIcon className="pobox-copy-ico" />
                            )}
                          </button>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          className="icon-btn btn-crimson friend-write-btn"
                          onClick={() => onComposeToContact(c)}
                        >
                          Write Letter
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'collection' && (
        <div
          key="collection"
          id="profile-panel-collection"
          role="tabpanel"
          aria-labelledby="profile-tab-collection"
          className="album-card profile-panel-card settings-tab-panel"
        >
          <div id="albumSection">
            <div className="section-heading">
              <span>Philatelist Stamp Album</span>
              <span id="albumProgressBadge" className="word-count">
                {collectedStamps.size} / {STAMPS.length} collected
              </span>
            </div>
            <div id="stampAlbumGrid" className="album-grid">
              {STAMPS.map((s) => {
                const collected = collectedStamps.has(s.id);
                return (
                  <div key={s.id} className={`album-stamp${collected ? ' collected' : ''}`}>
                    <StampSvg stampId={s.id} size={40} />
                    <span className="album-stamp-title">{s.label}</span>
                    <span className="field-caption">{collected ? s.sub : 'Uncollected'}</span>
                  </div>
                );
              })}
            </div>
            <div className="postmark-section">
              <div className="field-caption profile-postmark-label">
                Postmark Passport
              </div>
              {postmarkCities.length > 0 ? (
                <div id="postmarkAlbumStrip" className="postmark-strip">
                  {postmarkCities.map((cityId) => (
                    <span key={cityId} className="postmark-chip">
                      {getCityById(cityId).name.split(' ')[0].toUpperCase()} · {new Date().getFullYear()}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="profile-empty-inline">
                  Postmarks from cities you exchange letters with will appear here.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <ModalSheet
        open={activeModal === 'add_friend'}
        onClose={() => {
          if (!requestBusy) setActiveModal(null);
        }}
        title="Send contact request"
        subtitle={`Enter a PO Box or @${POSTAL_EMAIL_DOMAIN} handle. They will receive a notice and must accept before you are added to each other's Contacts.`}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="icon-btn"
              disabled={requestBusy}
              onClick={() => setActiveModal(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="addFriendModalForm"
              className="icon-btn btn-crimson"
              disabled={requestBusy}
            >
              {requestBusy ? 'Sending...' : 'Send request'}
            </button>
          </>
        }
      >
        <form
          id="addFriendModalForm"
          className="modal-sheet-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const addr = requestAddress.trim();
            if (!addr) {
              setNewContactError(`Enter a valid PO Box code or @${POSTAL_EMAIL_DOMAIN} handle.`);
              return;
            }
            if (!onSendContactRequestByAddress) return;
            setNewContactError(null);
            setRequestBusy(true);
            try {
              const err = await onSendContactRequestByAddress(addr);
              if (err) {
                setNewContactError(err);
                return;
              }
              setRequestAddress('');
              setActiveModal(null);
            } finally {
              setRequestBusy(false);
            }
          }}
        >
          <div>
            <label htmlFor="addContactPoBox" className="field-caption">
              PO Box or @{POSTAL_EMAIL_DOMAIN}
            </label>
            <input
              id="addContactPoBox"
              className="panel-input"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={requestBusy}
              placeholder={`BD-1000-8842A or name@${POSTAL_EMAIL_DOMAIN}`}
              value={requestAddress}
              aria-invalid={Boolean(newContactError)}
              aria-describedby={newContactError ? 'addContactError' : undefined}
              onChange={(e) => {
                setRequestAddress(e.target.value);
                if (newContactError) setNewContactError(null);
              }}
            />
          </div>
          {newContactError && (
            <div id="addContactError" className="addr-resolve-pill tone-err" role="alert">
              {newContactError}
            </div>
          )}
        </form>
      </ModalSheet>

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
    </div>
  );
}
