'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import {
  FONT_MAP,
  INK_MAP,
  PAPER_MAP,
  SEAL_MAP,
  type StationeryTheme,
} from '@/lib/constants/stationery';
import { format1886Date, getInitials } from '@/lib/postal/transit';
import { formatPostalEmail, POSTAL_EMAIL_DOMAIN } from '@/lib/postal/handles';

import {
  buildPostmarkPassport,
  getPostalRank,
  getReceivingPolicyMeta,
} from '@/lib/postal/profile-utils';
import { CheckIcon, CopyIcon, QuillIcon } from '@/components/icons/PostalIcons';
import type { PostalLocationState } from '@/lib/location/use-postal-location';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { AuthGateCard } from '@/components/profile/AuthGateCard';
import { CallingCardModal } from '@/components/profile/CallingCardModal';
import { ClaimHandleModal } from '@/components/profile/ProfileModals';
import { Badge, Button } from '@/components/ui/primitives';
import type { DeskMailboxCounters, DeskUser } from '@/types/desk';
import type { LetterRecord, NameVisibility, ReceivingPolicy } from '@/types/postal';

type ActiveProfileModal = null | 'claim_handle' | 'calling_card';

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
  mailboxCounters = null,
  contactsCount = 0,
  hideHandle = false,
  receivingPolicy = 'EVERYONE',
  allowAnonymousMail = true,
  nameVisibility = 'ONLY_ME',
  defaultStationery,
  e2eeActive = false,
  postalLocation,
  onToggleHideHandle: _onToggleHideHandle,
  onChangeReceivingPolicy,
  onSignIn,
  onSignUp,
  onSaveProfile,
  openClaimSignal = 0,
  onEditProfile,
  onOpenContacts,
  onOpenSettings,
  onToast,
}: {
  user: DeskUser | null;
  letters: LetterRecord[];
  mailboxCounters?: DeskMailboxCounters | null;
  contactsCount?: number;
  hideHandle?: boolean;
  receivingPolicy?: ReceivingPolicy;
  allowAnonymousMail?: boolean;
  nameVisibility?: NameVisibility;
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
  onEditProfile: () => void;
  onOpenContacts?: () => void;
  onOpenSettings: () => void;
  onToast: (msg: string) => void;
}) {
  const [copiedPoBox, setCopiedPoBox] = useState(false);
  const [copiedHandle, setCopiedHandle] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveProfileModal>(null);
  const [checklistDismissed, setChecklistDismissed] = useState(false);

  const checklistStorageKey = user ? `dakbaksho_profile_checklist_v1:${user.poBox}` : null;

  useEffect(() => {
    if (openClaimSignal > 0) {
      setActiveModal('claim_handle');
    }
  }, [openClaimSignal]);

  useEffect(() => {
    if (!checklistStorageKey || typeof window === 'undefined') return;
    try {
      setChecklistDismissed(window.localStorage.getItem(checklistStorageKey) === '1');
    } catch {}
  }, [checklistStorageKey]);

  const postmarkPassport = useMemo(() => buildPostmarkPassport(letters), [letters]);

  const stats = useMemo(() => {
    const localSent = letters.filter((l) => l.direction === 'outgoing').length;
    const localReceived = letters.filter((l) => l.direction === 'incoming').length;
    const localKeepsakes = letters.filter((l) => l.direction === 'incoming' && l.archived).length;
    const localKm = letters.reduce((sum, l) => sum + (l.distanceKm || 0), 0);
    return {
      sent: mailboxCounters ? Math.max(mailboxCounters.sentCount, localSent) : localSent,
      received: mailboxCounters ? Math.max(mailboxCounters.receivedCount, localReceived) : localReceived,
      keepsakes: mailboxCounters ? Math.max(mailboxCounters.keepsakeCount, localKeepsakes) : localKeepsakes,
      km: mailboxCounters ? Math.max(mailboxCounters.totalDistanceKm, localKm) : localKm,
      cities: postmarkPassport.length,
    };
  }, [letters, mailboxCounters, postmarkPassport.length]);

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
      <AuthGateCard
        postalLocation={postalLocation}
        onSignIn={onSignIn}
        onSignUp={onSignUp}
      />
    );
  }

  const city = getCityById(user.homeCity);
  const fullHandle = user.handle ? formatPostalEmail(user.handle) : null;
  const postmarkDate = formatPostmarkShortDate(user.joinedMs);
  const kitPaperLabel = defaultStationery ? PAPER_MAP[defaultStationery.paper]?.label || 'Cream Laid' : null;
  const kitInkLabel = defaultStationery ? INK_MAP[defaultStationery.ink]?.label || 'Sepia' : null;
  const kitFontLabel = defaultStationery ? FONT_MAP[defaultStationery.font]?.label || 'Literary' : null;
  const kitSealLabel = SEAL_MAP[user.defaultSeal]?.label || 'Monogram';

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
                <Badge
                  tone="accent"
                  size="sm"
                  className="social-rank-tag"
                  title={postalRank.nextLabel ? `Next rank: ${postalRank.nextLabel}` : 'Highest postal rank achieved'}
                >
                  {postalRank.title}
                </Badge>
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
                      <span>{copiedHandle ? 'Copied' : fullHandle}</span>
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
            <Button
              variant="secondary"
              size="md"
              className="social-action-btn"
              aria-label="Edit Profile"
              leftIcon={<QuillIcon className="btn-svg-ico" />}
              onClick={onEditProfile}
            >
              Edit Profile
            </Button>
            <Button
              variant="primary"
              size="md"
              className="social-action-btn"
              title="Open your shareable Postal Calling Card with QR code"
              leftIcon={<CopyIcon className="btn-svg-ico" />}
              onClick={() => setActiveModal('calling_card')}
            >
              Calling Card
            </Button>
            {onOpenContacts && (
              <Button
                variant="secondary"
                size="md"
                className="social-action-btn"
                onClick={onOpenContacts}
              >
                Contacts
              </Button>
            )}
            {!user.handle && (
              <Button
                variant="secondary"
                size="md"
                className="social-action-btn"
                onClick={() => setActiveModal('claim_handle')}
              >
                Claim Handle
              </Button>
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
                    setActiveModal('claim_handle');
                  }
                }}
              >
                <span>{user.handle ? '✓' : '1.'} Claim @{POSTAL_EMAIL_DOMAIN}</span>
              </button>
              <button
                type="button"
                className={`profile-check-step${user.bio ? ' done' : ''}`}
                onClick={onEditProfile}
              >
                <span>{user.bio ? '✓' : '2.'} Add a short bio</span>
              </button>
              <button
                type="button"
                className="profile-check-step"
                onClick={() => setActiveModal('calling_card')}
              >
                <span>3. Share calling card</span>
              </button>
            </div>
            <Button
              variant="ghost"
              size="sm"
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
            </Button>
          </div>
        )}
      </div>

      <ClaimHandleModal
        open={activeModal === 'claim_handle' && !user.handle}
        onClose={() => setActiveModal(null)}
        onSaveProfile={onSaveProfile}
        onToast={onToast}
      />


      <CallingCardModal
        open={activeModal === 'calling_card'}
        onClose={() => setActiveModal(null)}
        user={user}
        hideHandle={hideHandle}
        receivingPolicy={receivingPolicy}
        allowAnonymousMail={allowAnonymousMail}
        nameVisibility={nameVisibility}
        e2eeActive={e2eeActive}
        stampId={defaultStationery?.stamp}
        rank={postalRank}
        onToast={onToast}
      />
    </div>
  );
});
