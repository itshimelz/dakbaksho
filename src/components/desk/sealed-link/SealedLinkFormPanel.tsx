'use client';

import React, { useState } from 'react';
import { CalendarIcon, SealLinkIcon } from '@/components/icons/PostalIcons';
import {
  ArchivalDateTimePicker,
  formatReleaseLabel,
} from '@/components/ui/ArchivalDateTimePicker';
import { Button, Switch } from '@/components/ui/primitives';
import type { SharedLinkQuota } from '@/lib/postal/shared-link-types';

export interface SealedLinkFormPanelProps {
  id?: string;
  labelledBy?: string;
  quota: SharedLinkQuota | null;
  quotaLoading: boolean;
  quotaError: string | null;
  onRetryQuota: () => void;
  recipientLabel: string;
  onRecipientLabelChange: (value: string) => void;
  holdEnabled: boolean;
  onHoldEnabledChange: (enabled: boolean) => void;
  unlockLocal: string;
  onUnlockLocalChange: (value: string) => void;
  minUnlockLocal: string;
  maxUnlockLocal: string;
  userPoBox: string | null;
}

export function SealedLinkFormPanel({
  id = 'dispatch-panel-sealed-link',
  labelledBy = 'dispatch-tab-sealed-link',
  quota,
  quotaLoading,
  quotaError,
  onRetryQuota,
  recipientLabel,
  onRecipientLabelChange,
  holdEnabled,
  onHoldEnabledChange,
  unlockLocal,
  onUnlockLocalChange,
  minUnlockLocal,
  maxUnlockLocal,
}: SealedLinkFormPanelProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const releaseLabel = formatReleaseLabel(unlockLocal);

  function handleToggleHold(nextEnabled: boolean) {
    onHoldEnabledChange(nextEnabled);
    if (nextEnabled) {
      setPickerOpen(true);
    } else {
      setPickerOpen(false);
    }
  }

  return (
    <div
      id={id}
      role="tabpanel"
      aria-labelledby={labelledBy}
      className="sealed-dispatch-card dispatch-channel-panel-enter"
    >
      {quotaError ? (
        <div className="sealed-dispatch-quota is-error" role="alert">
          <span>{quotaError}</span>
          <Button variant="secondary" size="sm" onClick={onRetryQuota}>
            Retry
          </Button>
        </div>
      ) : quota ? (
        <div className="sealed-dispatch-quota" aria-live="polite">
          <span className="sealed-quota-heading">
            <SealLinkIcon className="btn-svg-ico btn-ico-xs" />
            <span>Quota</span>
          </span>
          <span className="sealed-quota-values">
            {quota.remainingToday}/{quota.dailyLimit} today · {quota.remainingThisMonth}/{quota.monthlyLimit} month
          </span>
        </div>
      ) : (
        <div className="sealed-dispatch-quota" aria-live="polite">
          <span>{quotaLoading ? 'Checking quota…' : 'Quota unavailable'}</span>
        </div>
      )}

      <div className="dispatch-section">
        <label htmlFor="sealedRecipientLabelInput" className="route-party-badge to-badge sealed-inline-badge">
          For · Optional
        </label>
        <input
          id="sealedRecipientLabelInput"
          type="text"
          className="sealed-field-input"
          maxLength={80}
          placeholder="Recipient label"
          value={recipientLabel}
          onChange={(e) => onRecipientLabelChange(e.target.value)}
        />
      </div>

      <div className="dispatch-section">
        <Switch
          id="sealedHoldToggle"
          checked={holdEnabled}
          onChange={handleToggleHold}
          label="Hold Seal Until"
          className="sealed-switch-row"
        />

        <div className={`dispatch-collapse${holdEnabled ? ' is-open' : ''}`}>
          <div className="dispatch-collapse-inner">
            <div className="sealed-hold-trigger-wrap">
              <button
                type="button"
                id="sealedUnlockAtTrigger"
                className="sealed-hold-trigger"
                onClick={() => setPickerOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={pickerOpen}
              >
                <span className="sealed-hold-trigger-left">
                  <CalendarIcon className="btn-svg-ico btn-ico-xs" />
                  <span>{releaseLabel || 'Choose date & time'}</span>
                </span>
                <span className="sealed-hold-trigger-action">Change</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <ArchivalDateTimePicker
        open={pickerOpen}
        value={unlockLocal}
        min={minUnlockLocal}
        max={maxUnlockLocal}
        onConfirm={(nextVal) => {
          onUnlockLocalChange(nextVal);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
