'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import { SEALS, SEAL_MAP, WAX_COLORS } from '@/lib/constants/stationery';
import { formatPostalEmail, POSTAL_EMAIL_DOMAIN } from '@/lib/postal/handles';
import { getReceivingPolicyMeta } from '@/lib/postal/profile-utils';
import { getInitials } from '@/lib/postal/transit';
import type { PostalLocationState } from '@/lib/location/use-postal-location';
import { ArrowLeftIcon, CheckIcon, SettingsIcon } from '@/components/icons/PostalIcons';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { ClaimHandleModal } from '@/components/profile/ProfileModals';
import { LocationPostOfficeField } from '@/components/ui/LocationPostOfficeField';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  SectionHeader,
  SegmentedControl,
  Switch,
  TextArea,
  TextInput,
  type SegmentedOption,
} from '@/components/ui/primitives';
import type { DeskUser } from '@/types/desk';
import type { NameVisibility, ReceivingPolicy, SealEmblemId } from '@/types/postal';

export interface EditProfilePayload {
  name: string;
  homeCity: string;
  bio: string;
  defaultSeal: SealEmblemId;
  defaultWaxColor: string;
  hideHandle: boolean;
  nameVisibility: NameVisibility;
  receivingPolicy: ReceivingPolicy;
  allowAnonymousMail: boolean;
}

const NAME_VISIBILITY_OPTIONS: ReadonlyArray<SegmentedOption<NameVisibility>> = [
  { value: 'EVERYONE', label: 'Everyone' },
  { value: 'CONTACTS', label: 'Contacts' },
  { value: 'ONLY_ME', label: 'Only Me' },
];

const RECEIVING_POLICY_OPTIONS: ReadonlyArray<SegmentedOption<ReceivingPolicy>> = [
  { value: 'EVERYONE', label: 'Everyone' },
  { value: 'REGISTERED_ONLY', label: 'Registered' },
  { value: 'CONTACTS_ONLY', label: 'Contacts' },
  { value: 'PAUSED', label: 'Paused' },
];

function getNameVisibilityHint(visibility: NameVisibility): string {
  if (visibility === 'EVERYONE') {
    return 'Any correspondent can see your display name on your profile, calling card, and letters.';
  }
  if (visibility === 'CONTACTS') {
    return 'Only mutual contacts see your display name; others see your PO Box code or handle.';
  }
  return 'Your display name stays private; other correspondents only see your PO Box code.';
}

export const EditProfileView = React.memo(function EditProfileView({
  user,
  hideHandle,
  nameVisibility,
  receivingPolicy,
  allowAnonymousMail,
  postalLocation,
  onSave,
  onClaimedHandle,
  onBack,
  onOpenSettings,
  onToast,
}: {
  user: DeskUser | null;
  hideHandle: boolean;
  nameVisibility: NameVisibility;
  receivingPolicy: ReceivingPolicy;
  allowAnonymousMail: boolean;
  postalLocation: PostalLocationState;
  onSave: (payload: EditProfilePayload) => Promise<void> | void;
  onClaimedHandle: (handle: string) => void;
  onBack: () => void;
  onOpenSettings: () => void;
  onToast: (msg: string) => void;
}) {
  const [name, setName] = useState(user?.name ?? '');
  const [homeCity, setHomeCity] = useState(user?.homeCity ?? 'dhaka');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [seal, setSeal] = useState<SealEmblemId>(user?.defaultSeal ?? 'rose');
  const [waxColor, setWaxColor] = useState(user?.defaultWaxColor ?? '#7A1F1F');
  const [nextHideHandle, setNextHideHandle] = useState(hideHandle);
  const [nextNameVisibility, setNextNameVisibility] = useState<NameVisibility>(nameVisibility);
  const [nextReceivingPolicy, setNextReceivingPolicy] = useState<ReceivingPolicy>(receivingPolicy);
  const [nextAllowAnon, setNextAllowAnon] = useState(allowAnonymousMail);
  const [saving, setSaving] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setHomeCity(user.homeCity);
    setBio(user.bio);
    setSeal(user.defaultSeal);
    setWaxColor(user.defaultWaxColor);
  }, [user]);

  useEffect(() => {
    setNextHideHandle(hideHandle);
    setNextNameVisibility(nameVisibility);
    setNextReceivingPolicy(receivingPolicy);
    setNextAllowAnon(allowAnonymousMail);
  }, [hideHandle, nameVisibility, receivingPolicy, allowAnonymousMail]);

  const previewCity = useMemo(() => getCityById(homeCity), [homeCity]);
  const policyMeta = useMemo(
    () => getReceivingPolicyMeta(nextReceivingPolicy),
    [nextReceivingPolicy]
  );

  const isDirty = useMemo(() => {
    if (!user) return false;
    return (
      name.trim() !== user.name ||
      homeCity !== user.homeCity ||
      bio.trim() !== user.bio ||
      seal !== user.defaultSeal ||
      waxColor !== user.defaultWaxColor ||
      nextHideHandle !== hideHandle ||
      nextNameVisibility !== nameVisibility ||
      nextReceivingPolicy !== receivingPolicy ||
      nextAllowAnon !== allowAnonymousMail
    );
  }, [
    user,
    name,
    homeCity,
    bio,
    seal,
    waxColor,
    nextHideHandle,
    nextNameVisibility,
    nextReceivingPolicy,
    nextAllowAnon,
    hideHandle,
    nameVisibility,
    receivingPolicy,
    allowAnonymousMail,
  ]);

  if (!user) {
    return (
      <div className="edit-profile-shell">
        <Card variant="sheet" padding="lg">
          <EmptyState
            title="Sign in to edit your profile"
            description="Sign in or register a postal box to update your display name, handle privacy, and signature wax seal."
            action={
              <Button variant="primary" size="md" onClick={onBack}>
                Go to Profile
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  const fullHandle = user.handle ? formatPostalEmail(user.handle) : null;
  const previewName = name.trim() || user.name;
  const previewSealLabel = SEAL_MAP[seal]?.label ?? 'Rose';

  function handleReset() {
    if (!user) return;
    setName(user.name);
    setHomeCity(user.homeCity);
    setBio(user.bio);
    setSeal(user.defaultSeal);
    setWaxColor(user.defaultWaxColor);
    setNextHideHandle(hideHandle);
    setNextNameVisibility(nameVisibility);
    setNextReceivingPolicy(receivingPolicy);
    setNextAllowAnon(allowAnonymousMail);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || saving) return;
    setSaving(true);
    try {
      await onSave({
        name: name.trim() || user.name,
        homeCity,
        bio: bio.trim(),
        defaultSeal: seal,
        defaultWaxColor: waxColor,
        hideHandle: nextHideHandle,
        nameVisibility: nextNameVisibility,
        receivingPolicy: nextReceivingPolicy,
        allowAnonymousMail: nextAllowAnon,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div id="editProfileSection" className="edit-profile-shell">
      <div className="edit-profile-topbar">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<ArrowLeftIcon className="btn-svg-ico" />}
          onClick={onBack}
        >
          Back to Profile
        </Button>
        <div className="edit-profile-topbar-right">
          {isDirty && (
            <Badge tone="accent" size="sm">
              Unsaved changes
            </Badge>
          )}
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<SettingsIcon className="btn-svg-ico" />}
            onClick={onOpenSettings}
          >
            All Settings
          </Button>
        </div>
      </div>

      <div className="edit-profile-layout">
        <aside className="edit-profile-preview-col" aria-label="Live profile preview">
          <Card
            as="article"
            variant="sheet"
            padding="md"
            className="edit-profile-preview-card"
            style={{ '--profile-accent': waxColor } as React.CSSProperties}
          >
            <div className="edit-preview-kicker-row">
              <span className="edit-preview-kicker">Live Preview</span>
              <Badge tone={policyMeta.tone === 'open' ? 'success' : policyMeta.tone === 'paused' ? 'danger' : 'accent'} size="sm">
                {policyMeta.label}
              </Badge>
            </div>

            <div className="edit-preview-hero">
              <div className="edit-preview-stamp">
                <div className="edit-preview-stamp-mat">
                  <WaxSealSvg
                    sealId={seal}
                    initials={getInitials(previewName)}
                    size={58}
                    color={waxColor}
                  />
                </div>
              </div>
              <div className="edit-preview-identity">
                <h2 className="edit-preview-name">{previewName}</h2>
                <div className="edit-preview-addr">
                  {fullHandle && !nextHideHandle && (
                    <>
                      <span>{fullHandle}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>{user.poBox}</span>
                </div>
                <div className="edit-preview-meta">
                  <span>{previewCity.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{previewSealLabel} Seal</span>
                </div>
              </div>
            </div>

            {bio.trim() ? (
              <p className="edit-preview-bio">{bio.trim()}</p>
            ) : (
              <p className="edit-preview-bio is-empty">No bio set yet.</p>
            )}

            <div className="edit-preview-badges">
              <Badge tone="neutral" size="sm">
                Name: {NAME_VISIBILITY_OPTIONS.find((o) => o.value === nextNameVisibility)?.label}
              </Badge>
              {fullHandle && nextHideHandle && (
                <Badge tone="neutral" size="sm">
                  Handle Hidden
                </Badge>
              )}
              <Badge tone="neutral" size="sm">
                {nextAllowAnon ? 'Anonymous Mail On' : 'Anonymous Mail Off'}
              </Badge>
            </div>

            <div className="edit-preview-private-email">
              <span className="field-caption">Account Email (Private)</span>
              <div className="edit-preview-email-val">{user.email}</div>
            </div>
          </Card>
        </aside>

        <form
          id="editProfilePageForm"
          className="edit-profile-form-col"
          onSubmit={(e) => void handleSubmit(e)}
        >
          <Card as="section" variant="sheet" padding="md" className="edit-profile-section">
            <SectionHeader
              kicker="Identity"
              title="Correspondent Details"
              meta={previewCity.name}
            />
            <div className="edit-profile-fields">
              <div className="form-grid-2">
                <Field
                  label="Display Name"
                  htmlFor="editPageName"
                  hint="How correspondents see your name on envelopes and letters."
                >
                  <TextInput
                    id="editPageName"
                    value={name}
                    maxLength={64}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your correspondent name"
                  />
                </Field>
                <div className="profile-dropdown-wrap">
                  <LocationPostOfficeField
                    label="Home Post Office"
                    cityId={homeCity}
                    location={postalLocation}
                    actionLabel="Update to Current GPS"
                    onUseDetected={(detected) => setHomeCity(detected.id)}
                    onManualSelect={(cityId) => setHomeCity(cityId)}
                    compact
                  />
                </div>
              </div>

              <Field
                label="Short Bio"
                htmlFor="editPageBio"
                hint={`${bio.length}/200 characters`}
              >
                <TextArea
                  id="editPageBio"
                  rows={3}
                  maxLength={200}
                  placeholder="A brief note about you for your profile and calling card (optional)"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </Field>
            </div>
          </Card>

          <Card as="section" variant="sheet" padding="md" className="edit-profile-section">
            <SectionHeader
              kicker="Addressing & Privacy"
              title="Postal Handle & Visibility"
            />
            <div className="edit-profile-fields">
              {fullHandle ? (
                <div className="edit-handle-box">
                  <div className="edit-handle-head">
                    <div className="edit-handle-copy">
                      <span className="field-caption">Postal Handle</span>
                      <div className="edit-handle-value">{fullHandle}</div>
                    </div>
                    <Badge tone="neutral" size="sm">
                      Permanent
                    </Badge>
                  </div>
                  <Switch
                    id="editPageHideHandle"
                    checked={nextHideHandle}
                    onChange={setNextHideHandle}
                    label="Hide Postal Handle"
                    description="Hide your @dakbaksho.org handle from your profile, calling card, and lookup. Only your PO Box code will accept mail."
                  />
                </div>
              ) : (
                <div className="edit-handle-unclaimed">
                  <div className="edit-handle-unclaimed-copy">
                    <span className="edit-handle-unclaimed-title">No postal handle claimed yet</span>
                    <p className="edit-handle-unclaimed-desc">
                      Reserve a permanent @{POSTAL_EMAIL_DOMAIN} address so friends can write to you without your PO Box code.
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setClaimOpen(true)}
                  >
                    Claim Handle
                  </Button>
                </div>
              )}

              <Field
                label="Name Visibility"
                hint={getNameVisibilityHint(nextNameVisibility)}
              >
                <SegmentedControl
                  ariaLabel="Name visibility"
                  options={NAME_VISIBILITY_OPTIONS}
                  value={nextNameVisibility}
                  onChange={setNextNameVisibility}
                  fullWidth
                />
              </Field>
            </div>
          </Card>

          <Card as="section" variant="sheet" padding="md" className="edit-profile-section">
            <SectionHeader
              kicker="Letterbox Rules"
              title="Incoming Mail Preferences"
            />
            <div className="edit-profile-fields">
              <Field
                label="Who Can Send You Mail"
                hint={policyMeta.description}
              >
                <SegmentedControl
                  ariaLabel="Who can send you mail"
                  options={RECEIVING_POLICY_OPTIONS}
                  value={nextReceivingPolicy}
                  onChange={setNextReceivingPolicy}
                  fullWidth
                  className="edit-policy-segmented"
                />
              </Field>

              <Switch
                id="editPageAllowAnon"
                checked={nextAllowAnon}
                onChange={setNextAllowAnon}
                label="Allow Anonymous Mail"
                description="Accept letters where the sender hides their identity and origin post office. Daily cap and blocks can be adjusted in All Settings."
              />
            </div>
          </Card>

          <Card as="section" variant="sheet" padding="md" className="edit-profile-section">
            <SectionHeader
              kicker="Stationery Crest"
              title="Signature Wax Seal"
              meta={previewSealLabel}
            />
            <div className="edit-profile-fields">
              <Field label="Seal Emblem">
                <div className="edit-seal-grid" role="group" aria-label="Signature wax seal emblem">
                  {SEALS.map((item) => {
                    const active = seal === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`edit-seal-option${active ? ' is-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => setSeal(item.id)}
                      >
                        <WaxSealSvg
                          sealId={item.id}
                          initials={getInitials(previewName)}
                          size={34}
                          color={waxColor}
                        />
                        <span className="edit-seal-label">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </Field>

              <Field label="Wax Color">
                <div className="edit-wax-row" role="group" aria-label="Signature wax color">
                  {WAX_COLORS.map((swatch) => {
                    const active = waxColor.toLowerCase() === swatch.id.toLowerCase();
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        className={`edit-wax-option${active ? ' is-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => setWaxColor(swatch.id)}
                      >
                        <span
                          className="edit-wax-dot"
                          style={{ backgroundColor: swatch.id }}
                          aria-hidden="true"
                        />
                        <span>{swatch.label}</span>
                      </button>
                    );
                  })}
                </div>
              </Field>
            </div>
          </Card>

          <div className="edit-profile-actions">
            <div className="edit-profile-actions-left">
              <Button
                variant="ghost"
                size="md"
                disabled={!isDirty || saving}
                onClick={handleReset}
              >
                Reset
              </Button>
            </div>
            <div className="edit-profile-actions-right">
              <Button
                variant="secondary"
                size="md"
                disabled={saving}
                onClick={onBack}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={!isDirty || saving}
                leftIcon={<CheckIcon className="btn-svg-ico" />}
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </div>
        </form>
      </div>

      <ClaimHandleModal
        open={claimOpen && !user.handle}
        onClose={() => setClaimOpen(false)}
        onSaveProfile={(patch) => {
          if (patch.handle) {
            onClaimedHandle(patch.handle);
          }
        }}
        onToast={onToast}
      />
    </div>
  );
});
