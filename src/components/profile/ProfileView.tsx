'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import { STAMPS } from '@/lib/constants/stationery';
import { format1886Date, getInitials } from '@/lib/postal/transit';
import { formatPostalEmail, POSTAL_EMAIL_DOMAIN, validateHandle } from '@/lib/postal/handles';
import { CheckIcon, CopyIcon, QuillIcon, SettingsIcon } from '@/components/icons/PostalIcons';
import { SearchableCitySelect } from '@/components/ui/SearchableCitySelect';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import type { DeskContact, DeskContactRequest, DeskUser } from '@/types/desk';
import type { LetterRecord } from '@/types/postal';

type ProfileSubTab = 'collection' | 'contacts' | 'identity';

export function ProfileView({
  user,
  letters,
  contacts,
  contactRequests = [],
  onRespondContactRequest,
  hideHandle = false,
  onToggleHideHandle,
  onSignIn,
  onSignUp,
  onSaveProfile,
  onAddContact,
  onDeleteContact,
  onComposeToContact,
  onJumpDesk,
  onOpenSettings,
  onToast,
}: {
  user: DeskUser | null;
  letters: LetterRecord[];
  contacts: DeskContact[];
  contactRequests?: DeskContactRequest[];
  onRespondContactRequest?: (requestId: string, action: 'accept' | 'decline') => Promise<void> | void;
  hideHandle?: boolean;
  onToggleHideHandle?: (nextHidden: boolean) => void;
  onSignIn: (email: string, password: string) => Promise<string | null>;
  onSignUp: (data: {
    name: string;
    email: string;
    password: string;
    bio: string;
    homeCity: string;
  }) => Promise<string | null>;
  onSaveProfile: (patch: Partial<DeskUser>) => void;
  onAddContact: (contact: DeskContact) => void;
  onDeleteContact: (contact: DeskContact) => void;
  onComposeToContact: (contact: DeskContact) => void;
  onJumpDesk: () => void;
  onOpenSettings: () => void;
  onToast: (msg: string) => void;
}) {
  const confirm = useConfirm();
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authBusy, setAuthBusy] = useState(false);
  const [authStatus, setAuthStatus] = useState<{ tone: 'info' | 'ok' | 'err'; text: string } | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupBio, setSignupBio] = useState('');
  const [signupCity, setSignupCity] = useState('dhaka');

  const [subTab, setSubTab] = useState<ProfileSubTab>(() => {
    if (typeof window === 'undefined') return 'collection';
    const t = new URLSearchParams(window.location.search).get('profileTab');
    if (t === 'collection' || t === 'contacts' || t === 'identity') return t;
    return 'collection';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (subTab === 'collection') {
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
  const [claimInput, setClaimInput] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimMsg, setClaimMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [editName, setEditName] = useState(user?.name || '');
  const [editCity, setEditCity] = useState(user?.homeCity || 'dhaka');
  const [editBio, setEditBio] = useState(user?.bio || '');

  const [contactSearch, setContactSearch] = useState('');
  const [newContactName, setNewContactName] = useState('');
  const [newContactCity, setNewContactCity] = useState('dhaka');
  const [newContactPoBox, setNewContactPoBox] = useState('');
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
              }}
            >
              Sign In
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
              }}
            >
              Register PO Box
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
                setAuthStatus({ tone: 'info', text: 'Signing in to your PO Box...' });
                setAuthBusy(true);
                try {
                  const err = await onSignIn(loginEmail, loginPassword);
                  if (err) {
                    setAuthStatus({ tone: 'err', text: err });
                  } else {
                    setAuthStatus({ tone: 'ok', text: 'Signed in. Opening your 1886 Postal Desk...' });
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
                  Registry Email
                </label>
                <input
                  id="loginEmail"
                  type="email"
                  autoComplete="email"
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
                <input
                  id="loginPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                  disabled={authBusy}
                  className="panel-input"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                />
              </div>
              <button type="submit" className="primary-dispatch-btn" disabled={authBusy}>
                {authBusy ? 'Signing In...' : 'Open My PO Box'}
              </button>
            </form>
          ) : (
            <form
              id="signupForm"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!signupName.trim() || !signupEmail.trim() || signupPassword.length < 10) {
                  setAuthStatus({
                    tone: 'err',
                    text: 'Provide your full name, email, and a password of at least 10 characters.',
                  });
                  return;
                }
                setAuthStatus({ tone: 'info', text: 'Creating your account and assigning your PO Box...' });
                setAuthBusy(true);
                try {
                  const err = await onSignUp({
                    name: signupName,
                    email: signupEmail,
                    password: signupPassword,
                    bio: signupBio,
                    homeCity: signupCity,
                  });
                  if (err) {
                    setAuthStatus({ tone: 'err', text: err });
                  } else {
                    setAuthStatus({ tone: 'ok', text: 'Account created! Preparing your 1886 Postal Desk...' });
                  }
                } catch {
                  setAuthStatus({ tone: 'err', text: 'Unable to create account right now. Please try again.' });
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
                  Email
                </label>
                <input id="signupEmail" type="email" required disabled={authBusy} autoComplete="email" className="panel-input" value={signupEmail} onChange={(e) => setSignupEmail(e.target.value)} />
              </div>
              <div className="auth-field">
                <label className="field-caption" htmlFor="signupPassword">
                  Password (min 10 characters)
                </label>
                <input
                  id="signupPassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required
                  disabled={authBusy}
                  className="panel-input"
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                />
              </div>
              <div className="auth-field profile-dropdown-wrap">
                <span className="field-caption">Home Post Office</span>
                <SearchableCitySelect value={signupCity} onChange={setSignupCity} label="Home Post Office" />
              </div>
              <div className="auth-field">
                <label className="field-caption" htmlFor="signupBio">
                  Brief Biography
                </label>
                <textarea id="signupBio" disabled={authBusy} className="panel-input" rows={3} value={signupBio} onChange={(e) => setSignupBio(e.target.value)} />
              </div>
              <button type="submit" className="primary-dispatch-btn" disabled={authBusy}>
                {authBusy ? 'Creating Account...' : 'Register 1886 PO Box'}
              </button>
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
                <div className="profile-name-row">
                  <h2 id="profileDisplayName" className="dossier-name">
                    {user.name}
                  </h2>
                  <div style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <button
                      type="button"
                      id="profilePoBox"
                      className="pobox-copy-btn"
                      title="Copy PO Box code"
                      onClick={handleCopyPoBox}
                    >
                      <span>{user.poBox}</span>
                      {copiedPoBox ? <CheckIcon className="pobox-copy-ico" /> : <CopyIcon className="pobox-copy-ico" />}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ padding: '4px 8px', fontSize: '0.62rem' }}
                      title="Copy direct compose link for your PO Box"
                      onClick={() => {
                        const target = user.handle && !hideHandle ? formatPostalEmail(user.handle) : user.poBox;
                        const link = `${window.location.origin}/?to=${encodeURIComponent(target)}`;
                        void navigator.clipboard?.writeText(link);
                        onToast(`Copied direct link for ${target}`);
                      }}
                    >
                      Share Link
                    </button>
                  </div>
                  {user.handle && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <button
                        type="button"
                        className="pobox-copy-btn"
                        style={hideHandle ? { opacity: 0.65, textDecoration: 'line-through' } : undefined}
                        title={
                          hideHandle
                            ? `Hidden from others (PO Box only) · Click to copy @${POSTAL_EMAIL_DOMAIN}`
                            : `Copy @${POSTAL_EMAIL_DOMAIN} address`
                        }
                        onClick={() => {
                          const addr = formatPostalEmail(user.handle!);
                          void navigator.clipboard?.writeText(addr);
                          setCopiedPostalEmail(true);
                          onToast(`Copied ${addr}`);
                          window.setTimeout(() => setCopiedPostalEmail(false), 1800);
                        }}
                      >
                        <span>{formatPostalEmail(user.handle)}</span>
                        {copiedPostalEmail ? <CheckIcon className="pobox-copy-ico" /> : <CopyIcon className="pobox-copy-ico" />}
                      </button>
                      {onToggleHideHandle && (
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ padding: '4px 8px', fontSize: '0.62rem' }}
                          aria-pressed={hideHandle}
                          onClick={() => onToggleHideHandle(!hideHandle)}
                        >
                          {hideHandle ? 'Hidden · PO Box Only' : 'Handle Visible'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {!user.handle && (
                  <form
                    className="claim-handle-inline"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const check = validateHandle(claimInput, { isGuest: false });
                      if (!check.valid || !check.handle) {
                        setClaimMsg({ tone: 'err', text: check.error ?? 'Invalid handle.' });
                        return;
                      }
                      const ok = await confirm({
                        title: 'Claim Permanent Handle?',
                        message: `Lock "${check.postalEmail}" as your permanent 1886 Postal Desk address? Once claimed, it cannot be renamed.`,
                        confirmLabel: 'Lock Forever',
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
                          onToast(`Permanent address ${check.postalEmail} locked`);
                        } else if (res.status === 401) {
                          onSaveProfile({ handle: check.handle });
                          setClaimInput('');
                          onToast(`Saved local address ${check.postalEmail}`);
                        } else {
                          const data = (await res.json()) as { error?: string };
                          setClaimMsg({ tone: 'err', text: data.error ?? 'Could not claim handle.' });
                        }
                      } catch {
                        onSaveProfile({ handle: check.handle });
                        setClaimInput('');
                        onToast(`Saved ${check.postalEmail}`);
                      } finally {
                        setClaimBusy(false);
                      }
                    }}
                  >
                    <div className="handle-input-row">
                      <input
                        type="text"
                        className="panel-input"
                        value={claimInput}
                        onChange={(e) => setClaimInput(e.target.value)}
                        placeholder="claim-your-handle"
                        aria-label={`Claim permanent @${POSTAL_EMAIL_DOMAIN} address`}
                        spellCheck={false}
                      />
                      <span className="handle-domain-suffix">@{POSTAL_EMAIL_DOMAIN}</span>
                      <button type="submit" className="icon-btn btn-crimson" disabled={claimBusy}>
                        <span>{claimBusy ? 'Locking...' : 'Lock Forever'}</span>
                      </button>
                    </div>
                    <div className="field-caption" style={{ marginTop: 4 }}>
                      Permanent once locked — cannot be renamed.
                    </div>
                    {claimMsg && (
                      <div className={`addr-resolve-pill tone-${claimMsg.tone}`} role="status">
                        {claimMsg.text}
                      </div>
                    )}
                  </form>
                )}
                <div className="profile-meta-line">
                  <span id="profileDisplayCity">{city.name}</span>
                  <span aria-hidden="true">·</span>
                  <span id="profileDisplayEmail">{user.email}</span>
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

            <div className="profile-hero-actions">
              <button type="button" className="icon-btn btn-crimson" onClick={onJumpDesk}>
                <QuillIcon />
                <span>Write</span>
              </button>
              <button type="button" className="icon-btn" onClick={onOpenSettings}>
                <SettingsIcon />
                <span>Settings</span>
              </button>
            </div>
          </div>

          <div className="profile-stats-grid profile-stats-strip">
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
              <div className="field-caption">Km</div>
            </div>
          </div>
        </div>
      </div>

      <div className="profile-subtabs" role="tablist" aria-label="Profile Sections">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'collection'}
          className={`profile-subtab${subTab === 'collection' ? ' active' : ''}`}
          onClick={() => setSubTab('collection')}
        >
          <span>Stamps &amp; Postmarks</span>
          <span className="subtab-count">
            {collectedStamps.size}/{STAMPS.length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'contacts'}
          className={`profile-subtab${subTab === 'contacts' ? ' active' : ''}`}
          onClick={() => setSubTab('contacts')}
        >
          <span>Address Book</span>
          <span className={`subtab-count${contactRequests.length > 0 ? ' alert' : ''}`}>
            {contactRequests.length > 0 ? `${contacts.length} · +${contactRequests.length}` : contacts.length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'identity'}
          className={`profile-subtab${subTab === 'identity' ? ' active' : ''}`}
          onClick={() => setSubTab('identity')}
        >
          <span>Edit Profile</span>
        </button>
      </div>

      {subTab === 'collection' && (
        <div id="albumSection" className="album-card profile-panel-card">
          <div className="section-heading">
            <span>Philatelist Stamp Album</span>
            <span id="albumProgressBadge" className="word-count">
              {collectedStamps.size} / {STAMPS.length} collected
            </span>
          </div>
          <div id="stampAlbumGrid" className="album-grid">
            {STAMPS.map((s) => (
              <div key={s.id} className={`album-stamp${collectedStamps.has(s.id) ? ' collected' : ''}`}>
                <StampSvg stampId={s.id} size={40} />
                <span className="album-stamp-title">{s.label}</span>
                <span className="field-caption">{s.sub}</span>
              </div>
            ))}
          </div>
          {postmarkCities.length > 0 && (
            <div className="postmark-section">
              <div className="field-caption" style={{ marginBottom: 6 }}>
                Postmark Passport
              </div>
              <div id="postmarkAlbumStrip" className="postmark-strip">
                {postmarkCities.map((cityId) => (
                  <span key={cityId} className="postmark-chip">
                    {getCityById(cityId).name.split(' ')[0].toUpperCase()} · {new Date().getFullYear()}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'contacts' && (
        <div className="registry-card profile-panel-card">
          <div className="registry-inner">
            {contactRequests.length > 0 && onRespondContactRequest && (
              <div className="contact-requests-box">
                <div className="section-heading" style={{ marginBottom: 8 }}>
                  <span>Pending Contact Requests</span>
                  <span className="word-count">{contactRequests.length} waiting</span>
                </div>
                <div className="address-book-list" style={{ marginBottom: 14 }}>
                  {contactRequests.map((req) => (
                    <div key={req.requestId} className="contact-row contact-request-row">
                      <div className="contact-row-main">
                        <div className="contact-row-name">{req.requesterName}</div>
                        <div className="contact-row-meta">
                          <span>{getCityById(req.requesterCity).name}</span>
                          <span aria-hidden="true">·</span>
                          <span className="contact-row-pobox">{req.requesterAddress}</span>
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
                </div>
              </div>
            )}

            <div className="section-heading">
              <span>Saved Correspondents</span>
              <span className="word-count">{contacts.length} saved</span>
            </div>

            <div className="address-book-search">
              <input
                type="search"
                className="panel-input"
                placeholder="Search by name, city, or PO Box..."
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
              />
            </div>

            <div className="address-book-list">
              {filteredContacts.length === 0 ? (
                <div className="empty-ledger">No matching correspondents.</div>
              ) : (
                filteredContacts.map((c) => {
                  const cCity = getCityById(c.city);
                  return (
                    <div key={`${c.name}-${c.city}-${c.poBox}`} className="contact-row">
                      <div className="contact-row-main">
                        <div className="contact-row-name">{c.name}</div>
                        <div className="contact-row-meta">
                          <span>{cCity.name}</span>
                          {c.poBox && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="contact-row-pobox">{c.poBox}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="contact-row-actions">
                        <button
                          type="button"
                          className="icon-btn contact-write-btn"
                          onClick={() => onComposeToContact(c)}
                        >
                          Write
                        </button>
                        <button
                          type="button"
                          className="popover-close"
                          aria-label={`Remove ${c.name}`}
                          onClick={() => onDeleteContact(c)}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              className="add-contact-form"
              onSubmit={(e) => {
                e.preventDefault();
                const name = newContactName.trim();
                const addr = newContactPoBox.trim();
                if (!name) {
                  setNewContactError('Enter the correspondent name.');
                  return;
                }
                if (!addr) {
                  setNewContactError('Enter a valid PO Box code or @1886post.org handle.');
                  return;
                }
                setNewContactError(null);
                onAddContact({
                  name,
                  city: newContactCity,
                  poBox: addr.includes('@') ? addr.toLowerCase() : addr.toUpperCase(),
                });
                setNewContactName('');
                setNewContactPoBox('');
              }}
            >
              <div className="field-caption" style={{ marginBottom: 6 }}>
                Add Correspondent
              </div>
              <div className="add-contact-grid">
                <input
                  className="panel-input"
                  placeholder="Full name"
                  value={newContactName}
                  onChange={(e) => {
                    setNewContactName(e.target.value);
                    if (newContactError) setNewContactError(null);
                  }}
                />
                <div className="profile-dropdown-wrap">
                  <SearchableCitySelect
                    value={newContactCity}
                    onChange={setNewContactCity}
                    label="Correspondent City"
                  />
                </div>
                <input
                  className="panel-input"
                  placeholder="PO Box or @1886post.org handle"
                  value={newContactPoBox}
                  onChange={(e) => {
                    setNewContactPoBox(e.target.value);
                    if (newContactError) setNewContactError(null);
                  }}
                />
                <button type="submit" className="icon-btn btn-crimson" style={{ justifyContent: 'center' }}>
                  Add
                </button>
              </div>
              {newContactError && (
                <div className="addr-resolve-pill tone-error" role="status" style={{ marginTop: 6 }}>
                  {newContactError}
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {subTab === 'identity' && (
        <div className="registry-card profile-panel-card">
          <form
            id="profileEditForm"
            className="registry-inner"
            onSubmit={(e) => {
              e.preventDefault();
              onSaveProfile({
                name: editName.trim() || user.name,
                homeCity: editCity,
                bio: editBio.trim(),
              });
            }}
          >
            <div className="section-heading">
              <span>Correspondent Identity</span>
              <span className="word-count" id="profileDisplayCoords">
                {city.lat.toFixed(2)}°, {city.lng.toFixed(2)}°
              </span>
            </div>
            <div className="form-grid-2" style={{ marginBottom: 10 }}>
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
                <span className="field-caption">Home Post Office</span>
                <SearchableCitySelect value={editCity} onChange={setEditCity} label="Home Post Office" />
              </div>
            </div>
            <div className="auth-field">
              <label className="field-caption" htmlFor="editProfileBio">
                Short Bio
              </label>
              <textarea
                id="editProfileBio"
                className="panel-input"
                rows={2}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
              />
            </div>
            <div className="profile-edit-footer">
              <button type="submit" className="primary-dispatch-btn">
                Save Identity
              </button>
              <button type="button" className="icon-btn" onClick={onOpenSettings}>
                <SettingsIcon />
                <span>Default Stationery &amp; Seal →</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
