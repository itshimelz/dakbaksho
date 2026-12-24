'use client';

import React, { useEffect, useState } from 'react';
import { POSTAL_EMAIL_DOMAIN, validateHandle } from '@/lib/postal/handles';
import { SettingsIcon } from '@/components/icons/PostalIcons';
import { LocationPostOfficeField } from '@/components/ui/LocationPostOfficeField';
import type { PostalLocationState } from '@/lib/location/use-postal-location';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Button, Field, TextArea, TextInput } from '@/components/ui/primitives';
import type { DeskUser } from '@/types/desk';

export function ClaimHandleModal({
  open,
  onClose,
  onSaveProfile,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  onSaveProfile: (patch: Partial<DeskUser>) => void;
  onToast: (msg: string) => void;
}) {
  const confirm = useConfirm();
  const [claimInput, setClaimInput] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimMsg, setClaimMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (open) setClaimMsg(null);
  }, [open]);

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Claim postal handle"
      subtitle={`Choose a permanent @${POSTAL_EMAIL_DOMAIN} address. Once locked, it cannot be changed.`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="claimHandleModalForm"
            variant="primary"
            size="sm"
            disabled={claimBusy}
          >
            {claimBusy ? 'Locking...' : 'Lock handle'}
          </Button>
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
              onClose();
              onToast(`Permanent address ${check.postalEmail} locked`);
            } else if (res.status === 401) {
              setClaimMsg({
                tone: 'err',
                text: 'Your session expired. Please sign in again to lock your permanent handle.',
              });
            } else {
              const data = (await res.json().catch(() => ({}))) as { error?: string };
              setClaimMsg({ tone: 'err', text: data.error ?? 'Could not claim handle.' });
            }
          } catch {
            setClaimMsg({
              tone: 'err',
              text: 'Unable to reach the postal server. Check your connection and try again.',
            });
          } finally {
            setClaimBusy(false);
          }
        }}
      >
        <Field
          label="Desired Handle"
          htmlFor="claimHandleInput"
          hint="Letters, numbers, dots, and hyphens only."
        >
          <div className="handle-input-row">
            <TextInput
              id="claimHandleInput"
              type="text"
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
        </Field>
        {claimMsg && (
          <div
            id="claimHandleFeedback"
            className={`addr-resolve-pill tone-${claimMsg.tone}`}
            role="status"
          >
            {claimMsg.text}
          </div>
        )}
      </form>
    </ModalSheet>
  );
}

export function EditProfileModal({
  open,
  user,
  cityName,
  postalLocation,
  onClose,
  onOpenSettings,
  onSaveProfile,
}: {
  open: boolean;
  user: DeskUser;
  cityName: string;
  postalLocation: PostalLocationState;
  onClose: () => void;
  onOpenSettings: () => void;
  onSaveProfile: (patch: Partial<DeskUser>) => void;
}) {
  const [editName, setEditName] = useState(user.name);
  const [editCity, setEditCity] = useState(user.homeCity);
  const [editBio, setEditBio] = useState(user.bio);

  useEffect(() => {
    setEditName(user.name);
    setEditCity(user.homeCity);
    setEditBio(user.bio);
  }, [user]);

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Edit Profile"
      subtitle={cityName}
      size="md"
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<SettingsIcon />}
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
          >
            Settings
          </Button>
          <Button type="submit" form="profileEditForm" variant="primary" size="sm">
            Save changes
          </Button>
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
          onClose();
        }}
      >
        <div className="form-grid-2">
          <Field label="Display Name" htmlFor="editProfileName">
            <TextInput
              id="editProfileName"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
          </Field>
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
        <Field label="Short Bio" htmlFor="editProfileBio">
          <TextArea
            id="editProfileBio"
            rows={2}
            placeholder="A brief note about you (optional)"
            value={editBio}
            onChange={(e) => setEditBio(e.target.value)}
          />
        </Field>
        <div className="profile-readonly-field" id="profileDisplayEmail">
          <span className="field-caption">Account email (private)</span>
          <div className="profile-readonly-value">{user.email}</div>
        </div>
      </form>
    </ModalSheet>
  );
}
