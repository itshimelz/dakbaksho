'use client';

import React, { useMemo, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import { SEALS, STAMPS, WAX_COLORS } from '@/lib/constants/stationery';
import { format1886Date, getInitials } from '@/lib/postal/transit';
import { SearchableCitySelect } from '@/components/ui/SearchableCitySelect';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import type { DeskUser } from '@/types/desk';
import type { LetterRecord, SealEmblemId } from '@/types/postal';

export function ProfileView({
  user,
  letters,
  onSignIn,
  onSignUp,
  onDemoLogin,
  onSignOut,
  onSaveProfile,
  onJumpDesk,
}: {
  user: DeskUser | null;
  letters: LetterRecord[];
  onSignIn: (email: string, password: string) => string | null;
  onSignUp: (data: {
    name: string;
    email: string;
    password: string;
    bio: string;
    homeCity: string;
  }) => string | null;
  onDemoLogin: () => void;
  onSignOut: () => void;
  onSaveProfile: (patch: Partial<DeskUser>) => void;
  onJumpDesk: () => void;
}) {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [error, setError] = useState('');
  const [loginEmail, setLoginEmail] = useState('e.rahman@1886post.org');
  const [loginPassword, setLoginPassword] = useState('1886');
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupBio, setSignupBio] = useState('');
  const [signupCity, setSignupCity] = useState('dhaka');

  const [editName, setEditName] = useState(user?.name || '');
  const [editCity, setEditCity] = useState(user?.homeCity || 'dhaka');
  const [editBio, setEditBio] = useState(user?.bio || '');
  const [editSeal, setEditSeal] = useState<SealEmblemId>(user?.defaultSeal || 'rose');
  const [editWax, setEditWax] = useState(user?.defaultWaxColor || '#7A1F1F');

  React.useEffect(() => {
    if (!user) return;
    setEditName(user.name);
    setEditCity(user.homeCity);
    setEditBio(user.bio);
    setEditSeal(user.defaultSeal);
    setEditWax(user.defaultWaxColor);
  }, [user]);

  const stats = useMemo(() => {
    const sent = letters.filter((l) => l.direction === 'outgoing').length;
    const received = letters.filter((l) => l.direction === 'incoming').length;
    const keepsakes = letters.filter((l) => l.archived).length;
    const km = letters.reduce((sum, l) => sum + (l.distanceKm || 0), 0);
    return { sent, received, keepsakes, km };
  }, [letters]);

  const collectedStamps = useMemo(() => {
    const set = new Set(letters.map((l) => l.stamp));
    return set;
  }, [letters]);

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
              onClick={() => setAuthMode('login')}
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
              onClick={() => setAuthMode('signup')}
            >
              Register PO Box
            </button>
          </div>

          {error && (
            <div id="authErrorBox" className="auth-error visible">
              {error}
            </div>
          )}

          {authMode === 'login' ? (
            <form
              id="loginForm"
              onSubmit={(e) => {
                e.preventDefault();
                const err = onSignIn(loginEmail, loginPassword);
                setError(err || '');
              }}
            >
              <div className="auth-field">
                <label className="field-caption" htmlFor="loginEmail">
                  Registry Email
                </label>
                <input
                  id="loginEmail"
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
                  className="panel-input"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                />
              </div>
              <button type="submit" className="primary-dispatch-btn">
                Open My PO Box
              </button>
              <div className="auth-divider">or</div>
              <button type="button" id="demoLoginBtn" className="icon-btn" style={{ width: '100%', justifyContent: 'center' }} onClick={onDemoLogin}>
                Enter as Demo Correspondent (E. Rahman)
              </button>
            </form>
          ) : (
            <form
              id="signupForm"
              onSubmit={(e) => {
                e.preventDefault();
                const err = onSignUp({
                  name: signupName,
                  email: signupEmail,
                  password: signupPassword,
                  bio: signupBio,
                  homeCity: signupCity,
                });
                setError(err || '');
              }}
            >
              <div className="auth-field">
                <label className="field-caption" htmlFor="signupName">
                  Full Name
                </label>
                <input id="signupName" className="panel-input" value={signupName} onChange={(e) => setSignupName(e.target.value)} />
              </div>
              <div className="auth-field">
                <label className="field-caption" htmlFor="signupEmail">
                  Email
                </label>
                <input id="signupEmail" className="panel-input" value={signupEmail} onChange={(e) => setSignupEmail(e.target.value)} />
              </div>
              <div className="auth-field">
                <label className="field-caption" htmlFor="signupPassword">
                  Password
                </label>
                <input
                  id="signupPassword"
                  type="password"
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
                <textarea id="signupBio" className="panel-input" rows={3} value={signupBio} onChange={(e) => setSignupBio(e.target.value)} />
              </div>
              <button type="submit" className="primary-dispatch-btn">
                Register 1886 PO Box
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const city = getCityById(user.homeCity);

  return (
    <>
      <div className="folio-banner folio-banner-compact">
        <div className="folio-banner-media folio-banner-media-transparent">
          <img
            src="/assets/images/philatelic-album-cutout.webp"
            alt="Open 1886 leather-bound postage stamp album with brass stamp tongs and hand-cancel postmark stamper"
            className="folio-banner-img folio-img-cutout"
          />
        </div>
        <div className="folio-banner-copy">
          <div className="folio-banner-kicker">Plate V · Imperial &amp; Bengal Postal Registry</div>
          <h2 className="folio-banner-title">Correspondent Dossier &amp; Stamp Album</h2>
          <p className="folio-banner-desc">
            Manage your registered 1886 Post Office Box, personal wax seal emblem, and philatelic stamp collection across {stats.km.toLocaleString()} km of dispatches.
          </p>
          <div className="folio-banner-meta">
            <span>{user.poBox}</span>
            <span>·</span>
            <span>{collectedStamps.size} / {STAMPS.length} Stamps Collected</span>
          </div>
        </div>
      </div>

      <div id="profileSection" className="profile-grid">
        <div className="registry-card">
          <div className="registry-inner">
            <div className="dossier-header">
              <div id="profileSealDisplay">
                <WaxSealSvg sealId={user.defaultSeal} initials={getInitials(user.name)} size={54} color={user.defaultWaxColor} />
              </div>
              <div>
                <div id="profileDisplayName" className="dossier-name">
                  {user.name}
                </div>
                <div id="profilePoBox" className="dossier-pobox">
                  {user.poBox}
                </div>
              </div>
            </div>
            <p id="profileDisplayBio" className="dossier-bio">
              {user.bio}
            </p>
            <div className="dispatch-slip">
              <div className="dispatch-row">
                <span className="dispatch-label">Email</span>
                <span id="profileDisplayEmail" className="dispatch-value">
                  {user.email}
                </span>
              </div>
              <div className="dispatch-row">
                <span className="dispatch-label">Home City</span>
                <span id="profileDisplayCity" className="dispatch-value">
                  {city.name}
                </span>
              </div>
              <div className="dispatch-row">
                <span className="dispatch-label">Coordinates</span>
                <span id="profileDisplayCoords" className="dispatch-value">
                  {city.lat.toFixed(2)}°, {city.lng.toFixed(2)}°
                </span>
              </div>
              <div className="dispatch-row">
                <span className="dispatch-label">Joined</span>
                <span id="profileDisplayJoined" className="dispatch-value">
                  {format1886Date(user.joinedMs)}
                </span>
              </div>
            </div>
            <div className="profile-stats-grid">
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
                <div className="field-caption">Km Travelled</div>
              </div>
            </div>
            <div className="profile-actions-row">
              <button type="button" className="icon-btn" style={{ flex: 1, justifyContent: 'center' }} onClick={onJumpDesk}>
                Go to Writing Desk
              </button>
              <button
                type="button"
                id="signOutBtn"
                className="icon-btn"
                style={{ flex: 1, justifyContent: 'center', borderColor: 'var(--wax-red)', color: 'var(--wax-red)' }}
                onClick={onSignOut}
              >
                Sign Out / Switch
              </button>
            </div>
          </div>
        </div>

        <div className="registry-card">
          <form
            id="profileEditForm"
            className="registry-inner"
            onSubmit={(e) => {
              e.preventDefault();
              onSaveProfile({
                name: editName,
                homeCity: editCity,
                bio: editBio,
                defaultSeal: editSeal,
                defaultWaxColor: editWax,
              });
            }}
          >
            <h3 className="section-heading">Edit Correspondent Details</h3>
            <div className="form-grid-2" style={{ marginBottom: 12 }}>
              <div>
                <label className="field-caption" htmlFor="editProfileName">
                  Correspondent Name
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
                Calling / Bio
              </label>
              <input
                id="editProfileBio"
                className="panel-input"
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
              />
            </div>
            <div className="auth-field">
              <span className="field-caption">Default Wax Seal Emblem</span>
              <div id="profileSealPicker" className="seal-grid">
                {SEALS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`seal-btn${editSeal === s.id ? ' active' : ''}`}
                    onClick={() => setEditSeal(s.id)}
                  >
                    <WaxSealSvg
                      sealId={s.id}
                      initials={getInitials(editName || user.name)}
                      size={32}
                      color={editWax}
                    />
                    <span className="stamp-caption">{s.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="auth-field">
              <span className="field-caption">Default Wax Color</span>
              <div id="profileWaxPicker" className="swatch-row">
                {WAX_COLORS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className={`choice-chip${editWax === w.id ? ' active' : ''}`}
                    onClick={() => setEditWax(w.id)}
                  >
                    <span className="color-dot" style={{ backgroundColor: w.id }} />
                    {w.label}
                  </button>
                ))}
              </div>
            </div>
            <button type="submit" className="primary-dispatch-btn">
              Save Registry Changes
            </button>
          </form>
        </div>
      </div>

      <div id="albumSection" className="album-card">
        <div className="section-heading">
          <span>Philatelist Stamp &amp; Postmark Album</span>
          <span id="albumProgressBadge" className="word-count">
            {collectedStamps.size} / {STAMPS.length} stamps
          </span>
        </div>
        <div id="stampAlbumGrid" className="album-grid">
          {STAMPS.map((s) => (
            <div key={s.id} className={`album-stamp${collectedStamps.has(s.id) ? ' collected' : ''}`}>
              <StampSvg stampId={s.id} size={42} />
              <span>{s.label}</span>
              <span className="field-caption">{s.sub}</span>
            </div>
          ))}
        </div>
        <div id="postmarkAlbumStrip" className="postmark-strip">
          {Array.from(new Set(letters.map((l) => l.senderCity)))
            .slice(0, 12)
            .map((cityId) => (
              <span key={cityId} className="postmark-chip">
                {getCityById(cityId).name.split(' ')[0].toUpperCase()} · 1886
              </span>
            ))}
        </div>
      </div>
    </>
  );
}
