'use client';

import React, { useState } from 'react';
import '@/app/styles/shared-links.css';
import { AtlasIcon, CalendarIcon, SealLinkIcon } from '@/components/icons/PostalIcons';
import {
  ArchivalDateTimePicker,
  formatReleaseLabel,
} from '@/components/ui/ArchivalDateTimePicker';
import type { SharedLinkAccessMode, SharedLinkQuota } from '@/lib/postal/shared-link-types';

export interface SealedLinkFormPanelProps {
  id?: string;
  labelledBy?: string;
  quota: SharedLinkQuota | null;
  quotaLoading: boolean;
  quotaError: string | null;
  onRetryQuota: () => void;
  recipientLabel: string;
  onRecipientLabelChange: (value: string) => void;
  accessMode: SharedLinkAccessMode;
  onAccessModeChange: (mode: SharedLinkAccessMode) => void;
  holdEnabled: boolean;
  onHoldEnabledChange: (enabled: boolean) => void;
  unlockLocal: string;
  onUnlockLocalChange: (value: string) => void;
  minUnlockLocal: string;
  maxUnlockLocal: string;
  inputFontFamily?: string;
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
  accessMode,
  onAccessModeChange,
  holdEnabled,
  onHoldEnabledChange,
  unlockLocal,
  onUnlockLocalChange,
  minUnlockLocal,
  maxUnlockLocal,
  inputFontFamily,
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
      className="dispatch-channel-panel-enter"
    >
      <div className="dispatch-section dispatch-section-recipient sealed-dispatch-section">
        <div className="postcard-to-header sealed-section-header">
          <label
            htmlFor="sealedRecipientLabelInput"
            className="route-party-badge to-badge sealed-inline-badge"
          >
            For · Optional
          </label>
          {quotaError ? (
            <span className="sealed-quota-inline is-error" role="alert">
              <span>{quotaError}</span>
              <button
                type="button"
                className="dispatch-inline-link-btn sealed-quota-retry"
                onClick={onRetryQuota}
              >
                Retry
              </button>
            </span>
          ) : quota ? (
            <span
              className={`sealed-quota-inline${!quota.canCreate ? ' is-error' : ''}`}
              aria-live="polite"
              title={
                quota.isExempt
                  ? 'Admin accounts are exempt from sealed link limits'
                  : 'Resets daily at 00:00 UTC · monthly on the 1st at 00:00 UTC'
              }
            >
              <SealLinkIcon className="btn-svg-ico btn-ico-xs" />
              <span>
                {quota.isExempt
                  ? 'Unlimited (Admin)'
                  : `${quota.remainingToday}/${quota.dailyLimit} today · ${quota.remainingThisMonth}/${quota.monthlyLimit} month`}
              </span>
            </span>
          ) : (
            <span className="sealed-quota-inline" aria-live="polite">
              {quotaLoading ? 'Checking quota…' : 'Quota unavailable'}
            </span>
          )}
        </div>

        <input
          id="sealedRecipientLabelInput"
          type="text"
          autoComplete="off"
          className="postcard-line-input"
          style={inputFontFamily ? { fontFamily: inputFontFamily } : undefined}
          maxLength={80}
          placeholder="e.g. Maya, or leave blank"
          value={recipientLabel}
          onChange={(e) => onRecipientLabelChange(e.target.value)}
        />

        <div className="sealed-options-group">
          <div className="sealed-option-block">
            <div className="sealed-hold-row">
              <div className="sealed-hold-lead">
                <CalendarIcon className="btn-svg-ico btn-ico-xs sealed-hold-ico" />
                <div className="sealed-option-copy">
                  <label htmlFor="sealedHoldToggle" className="sealed-hold-label">
                    Hold seal until
                  </label>
                  <span id="sealedHoldHint" className="sealed-option-hint">
                    {holdEnabled ? 'Locked until the chosen time' : 'Opens right away'}
                  </span>
                </div>
              </div>

              <button
                id="sealedHoldToggle"
                type="button"
                role="switch"
                aria-checked={holdEnabled}
                aria-describedby="sealedHoldHint"
                className={`ui-switch-track sealed-hold-switch${holdEnabled ? ' is-checked' : ''}`}
                onClick={() => handleToggleHold(!holdEnabled)}
              >
                <span className="ui-switch-thumb" aria-hidden="true" />
              </button>
            </div>

            {holdEnabled ? (
              <button
                type="button"
                id="sealedUnlockAtTrigger"
                className="sealed-hold-date-btn"
                onClick={() => setPickerOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={pickerOpen}
              >
                <span className="sealed-hold-date-text">
                  {releaseLabel || 'Choose date & time'}
                </span>
                <span className="sealed-hold-date-action">Edit</span>
              </button>
            ) : null}
          </div>

          <div className="sealed-hold-row">
            <div className="sealed-hold-lead">
              <AtlasIcon className="btn-svg-ico btn-ico-xs sealed-hold-ico" />
              <div className="sealed-option-copy">
                <label htmlFor="sealedPublicToggle" className="sealed-hold-label">
                  Public link
                </label>
                <span id="sealedPublicHint" className="sealed-option-hint">
                  {accessMode === 'PUBLIC'
                    ? 'Anyone with link · No replies'
                    : 'Private · One recipient can reply'}
                </span>
              </div>
            </div>

            <button
              id="sealedPublicToggle"
              type="button"
              role="switch"
              aria-checked={accessMode === 'PUBLIC'}
              aria-describedby="sealedPublicHint"
              className={`ui-switch-track sealed-hold-switch${accessMode === 'PUBLIC' ? ' is-checked' : ''}`}
              onClick={() =>
                onAccessModeChange(accessMode === 'PUBLIC' ? 'SINGLE_RECIPIENT' : 'PUBLIC')
              }
            >
              <span className="ui-switch-thumb" aria-hidden="true" />
            </button>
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
