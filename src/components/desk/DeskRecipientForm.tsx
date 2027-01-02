'use client';

import React, { useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { getCityById, type PostalCity } from '@/lib/constants/cities';
import { FONT_MAP } from '@/lib/constants/stationery';
import {
  calculate1886Transit,
  formatDurationMinutes,
  getInitials,
  hasNonAscii,
} from '@/lib/postal/transit';
import { parsePostalAddress, POSTAL_EMAIL_DOMAIN } from '@/lib/postal/handles';
import {
  ArrowRightIcon,
  AtlasIcon,
  ChevronDownIcon,
  ClockIcon,
} from '@/components/icons/PostalIcons';
import { getStampById } from '@/lib/stamps';
import { StampSvg } from '@/components/postal/StampSvg';
import { Popover } from '@/components/ui/Popover';
import { hasNativeBottomSheets, openNativePickerSheet } from '@/lib/native-bridge';
import { InfoTip } from '@/components/ui/InfoTip';
import { LocationPostOfficeField } from '@/components/ui/LocationPostOfficeField';
import type { PostalLocationState } from '@/lib/location/use-postal-location';
import type { SharedLinkAccessMode, SharedLinkQuota } from '@/lib/postal/shared-link-types';
import type { DeskContact } from '@/types/desk';
import type { LetterFontId, StampId } from '@/types/postal';

const SealedLinkFormPanel = dynamic(
  () =>
    import('@/components/desk/sealed-link/SealedLinkFormPanel').then(
      (m) => m.SealedLinkFormPanel
    ),
  { ssr: false }
);

type TransitCalculation = ReturnType<typeof calculate1886Transit>;

const CONTACT_AVATAR_TONES = ['crimson', 'pine', 'indigo', 'ochre'] as const;

function getContactAvatarTone(seed: string): (typeof CONTACT_AVATAR_TONES)[number] {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return CONTACT_AVATAR_TONES[hash % CONTACT_AVATAR_TONES.length];
}

export interface DeskRecipientFormProps {
  stamp: StampId;
  font: LetterFontId;
  origin: PostalCity;
  dest: PostalCity | null;
  transit: TransitCalculation | null;
  standardTransit: TransitCalculation | null;
  expressPreview: TransitCalculation | null;
  arrivalLabel: string;
  canUseExpress: boolean;
  useExpress: boolean;
  isCouponReply: boolean;
  isHiddenCouponDestination: boolean;
  hasReplyToId: boolean;
  replyLabel: string | null;
  isSignedIn: boolean;
  userPoBox: string | null;
  publicSenderAddress: string;
  activeSenderDisplay: string;
  canCreateSealedLink: boolean;
  effectiveChannel: 'postal' | 'sealed_link';
  onSelectChannel: (channel: 'postal' | 'sealed_link') => void;
  contacts: DeskContact[];
  outgoingPendingAddresses: string[];
  recipientIdentifier: string;
  recipientName: string;
  anonymous: boolean;
  anonymousAlias: string;
  senderCity: string;
  isSelfRecipient: boolean;
  isMutualContact: boolean;
  addressStatus: {
    tone: 'idle' | 'checking' | 'ok' | 'warn' | 'err';
    label: string;
  };
  onRetryVerify: () => void;
  openAddressPopover: boolean;
  onToggleAddressPopover: () => void;
  onCloseAddressPopover: () => void;
  onRequestContactByAddress: (address: string) => Promise<string | null> | void;
  onSelectContact: (contact: DeskContact) => void;
  onRecipientIdentifierChange: (value: string) => void;
  onRecipientNameChange: (value: string) => void;
  onExpressDeliveryChange: (checked: boolean) => void;
  onAnonymousChange: (checked: boolean) => void;
  onAnonymousAliasChange: (value: string) => void;
  onSenderCityChange: (cityId: string) => void;
  onPreviewAtlas: () => void;
  postalLocation: PostalLocationState;
  honeypot: string;
  onHoneypotChange: (value: string) => void;
  sealedQuota: SharedLinkQuota | null;
  quotaLoading: boolean;
  quotaError: string | null;
  onRetryQuota: () => void;
  sealedRecipientLabel: string;
  onSealedRecipientLabelChange: (value: string) => void;
  sealedAccessMode: SharedLinkAccessMode;
  onSealedAccessModeChange: (mode: SharedLinkAccessMode) => void;
  sealedHoldEnabled: boolean;
  onSealedHoldEnabledChange: (enabled: boolean) => void;
  sealedUnlockLocal: string;
  onSealedUnlockLocalChange: (value: string) => void;
  minUnlockLocal: string;
  maxUnlockLocal: string;
}

export const DeskRecipientForm = React.memo(function DeskRecipientForm({
  stamp,
  font,
  origin,
  dest,
  transit,
  standardTransit,
  expressPreview,
  arrivalLabel,
  canUseExpress,
  useExpress,
  isCouponReply,
  isHiddenCouponDestination,
  hasReplyToId,
  replyLabel,
  isSignedIn,
  userPoBox,
  publicSenderAddress,
  activeSenderDisplay,
  canCreateSealedLink,
  effectiveChannel,
  onSelectChannel,
  contacts,
  outgoingPendingAddresses,
  recipientIdentifier,
  recipientName,
  anonymous,
  anonymousAlias,
  senderCity,
  isSelfRecipient,
  isMutualContact,
  addressStatus,
  onRetryVerify,
  openAddressPopover,
  onToggleAddressPopover,
  onCloseAddressPopover,
  onRequestContactByAddress,
  onSelectContact,
  onRecipientIdentifierChange,
  onRecipientNameChange,
  onExpressDeliveryChange,
  onAnonymousChange,
  onAnonymousAliasChange,
  onSenderCityChange,
  onPreviewAtlas,
  postalLocation,
  honeypot,
  onHoneypotChange,
  sealedQuota,
  quotaLoading,
  quotaError,
  onRetryQuota,
  sealedRecipientLabel,
  onSealedRecipientLabelChange,
  sealedAccessMode,
  onSealedAccessModeChange,
  sealedHoldEnabled,
  onSealedHoldEnabledChange,
  sealedUnlockLocal,
  onSealedUnlockLocalChange,
  minUnlockLocal,
  maxUnlockLocal,
}: DeskRecipientFormProps) {
  const [showRecipientName, setShowRecipientName] = useState(false);
  const [showPostalDetails, setShowPostalDetails] = useState(false);
  const [showSenderDetails, setShowSenderDetails] = useState(false);
  const [addressBookQuery, setAddressBookQuery] = useState('');
  const postalTabRef = useRef<HTMLButtonElement | null>(null);
  const sealedTabRef = useRef<HTMLButtonElement | null>(null);
  const addressTriggerRef = useRef<HTMLButtonElement | null>(null);

  const filteredContacts = useMemo(() => {
    const q = addressBookQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => {
      const cityName = getCityById(c.city).name.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.poBox.toLowerCase().includes(q) ||
        cityName.includes(q)
      );
    });
  }, [contacts, addressBookQuery]);

  const inputFontFamily = (FONT_MAP[font] ?? FONT_MAP['font-literary']).cssFamily;
  const routeReady = Boolean(
    dest && transit && (addressStatus.tone === 'ok' || isCouponReply || hasReplyToId)
  );
  const currentRecipientName = recipientName.trim();
  const senderSummary = anonymous
    ? anonymousAlias.trim()
      ? `${anonymousAlias.trim()} · Origin hidden`
      : 'Anonymous · Origin hidden'
    : [
        activeSenderDisplay || null,
        `${origin.name.split(' (')[0]} (${origin.postCode})`,
      ]
        .filter(Boolean)
        .join(' · ');

  return (
    <div className="dispatch-form-col">
      <div className="postcard-sheet">
        <div className="postcard-header">
          <div className="postcard-title-group">
            <h2 className="postcard-heading">Envelope &amp; dispatch</h2>
          </div>
          <svg className="desk-env-postmark postcard-cancel-art" viewBox="0 0 74 46" fill="none" aria-hidden="true">
            <circle cx="22" cy="23" r="19" stroke="currentColor" strokeWidth="1.2" />
            <circle cx="22" cy="23" r="14.5" stroke="currentColor" strokeWidth="0.7" strokeDasharray="2 1.5" />
            <text
              x="22"
              y="19"
              textAnchor="middle"
              fontFamily="monospace"
              fontSize="5.6"
              fontWeight="700"
              fill="currentColor"
            >
              {origin.name.split(' ')[0].slice(0, 8).toUpperCase()}
            </text>
            <text
              x="22"
              y="28.5"
              textAnchor="middle"
              fontFamily="monospace"
              fontSize="6.4"
              fontWeight="700"
              fill="currentColor"
            >
              {new Date().getFullYear()}
            </text>
            <path
              d="M41 13Q49 10 56 13T72 13M42 19Q50 16 57 19T73 19M42 25Q50 22 57 25T73 25M41 31Q49 28 56 31T72 31"
              stroke="currentColor"
              strokeWidth="1"
            />
          </svg>
          <div className="postcard-stamp-box" aria-hidden="true">
            <StampSvg stampId={stamp} size={38} />
          </div>
        </div>

        <div
          className="postcard-body dispatch-disclosure-body"
          style={
            {
              '--dispatch-stamp-tint': getStampById(stamp).color,
            } as React.CSSProperties
          }
        >
          {canCreateSealedLink && (
            <div
              className="dispatch-channel-tabs"
              data-active={effectiveChannel}
              role="tablist"
              aria-label="Dispatch method"
              onKeyDown={(e) => {
                if (
                  e.key !== 'ArrowLeft' &&
                  e.key !== 'ArrowRight' &&
                  e.key !== 'Home' &&
                  e.key !== 'End'
                ) {
                  return;
                }
                e.preventDefault();
                const nextChannel =
                  e.key === 'Home'
                    ? 'postal'
                    : e.key === 'End'
                      ? 'sealed_link'
                      : effectiveChannel === 'postal'
                        ? 'sealed_link'
                        : 'postal';
                onSelectChannel(nextChannel);
                if (nextChannel === 'postal') {
                  postalTabRef.current?.focus();
                } else {
                  sealedTabRef.current?.focus();
                }
              }}
            >
              <button
                ref={postalTabRef}
                id="dispatch-tab-postal"
                type="button"
                role="tab"
                aria-selected={effectiveChannel === 'postal'}
                aria-controls="dispatch-panel-postal"
                tabIndex={effectiveChannel === 'postal' ? 0 : -1}
                className={`dispatch-channel-tab${effectiveChannel === 'postal' ? ' is-active' : ''}`}
                onClick={() => onSelectChannel('postal')}
              >
                <span>Postal Mail</span>
              </button>
              <button
                ref={sealedTabRef}
                id="dispatch-tab-sealed-link"
                type="button"
                role="tab"
                aria-selected={effectiveChannel === 'sealed_link'}
                aria-controls="dispatch-panel-sealed-link"
                tabIndex={effectiveChannel === 'sealed_link' ? 0 : -1}
                className={`dispatch-channel-tab${effectiveChannel === 'sealed_link' ? ' is-active' : ''}`}
                onClick={() => onSelectChannel('sealed_link')}
              >
                <span>Sealed Link</span>
              </button>
            </div>
          )}

          {effectiveChannel === 'sealed_link' ? (
            <SealedLinkFormPanel
              id="dispatch-panel-sealed-link"
              labelledBy="dispatch-tab-sealed-link"
              quota={sealedQuota}
              quotaLoading={quotaLoading}
              quotaError={quotaError}
              onRetryQuota={onRetryQuota}
              recipientLabel={sealedRecipientLabel}
              onRecipientLabelChange={onSealedRecipientLabelChange}
              accessMode={sealedAccessMode}
              onAccessModeChange={onSealedAccessModeChange}
              holdEnabled={sealedHoldEnabled}
              onHoldEnabledChange={onSealedHoldEnabledChange}
              unlockLocal={sealedUnlockLocal}
              onUnlockLocalChange={onSealedUnlockLocalChange}
              minUnlockLocal={minUnlockLocal}
              maxUnlockLocal={maxUnlockLocal}
              inputFontFamily={inputFontFamily}
              userPoBox={userPoBox}
            />
          ) : (
            <div
              id="dispatch-panel-postal"
              className="dispatch-channel-panel-enter"
              role={canCreateSealedLink ? 'tabpanel' : undefined}
              aria-labelledby={canCreateSealedLink ? 'dispatch-tab-postal' : undefined}
            >
              <div className="dispatch-section dispatch-section-recipient">
                <div className="postcard-to-header">
                  {isCouponReply ? (
                    <span className="route-party-badge to-badge">To</span>
                  ) : (
                    <label htmlFor="recipientIdentifier" className="route-party-badge to-badge">
                      To
                    </label>
                  )}
                  <div className="postcard-to-actions">
                    {!isCouponReply && (
                      <button
                        type="button"
                        className="icon-btn compact-chip-btn"
                        onClick={async () => {
                          try {
                            const clip = (await navigator.clipboard.readText()).trim();
                            if (clip) onRecipientIdentifierChange(clip);
                          } catch {}
                        }}
                      >
                        <span>Paste</span>
                      </button>
                    )}
                    {isSignedIn && (
                      <div className="popover-anchor">
                        <button
                          ref={addressTriggerRef}
                          type="button"
                          className={`popover-trigger contacts-popover-trigger${openAddressPopover ? ' open' : ''}`}
                          aria-expanded={openAddressPopover}
                          onClick={() => {
                            if (hasNativeBottomSheets() && contacts.length > 0) {
                              void openNativePickerSheet({
                                title: 'Contacts',
                                searchPlaceholder: 'Search name, city, or PO Box...',
                                selectedId: recipientIdentifier.trim(),
                                searchable: true,
                                options: contacts.map((c) => ({
                                  id: c.poBox,
                                  label: c.name,
                                  subtitle: `${getCityById(c.city).name} · ${c.poBox}`,
                                })),
                              }).then((pickedPoBox) => {
                                if (!pickedPoBox) return;
                                const chosen = contacts.find((c) => c.poBox === pickedPoBox);
                                if (!chosen) return;
                                onSelectContact(chosen);
                                setShowRecipientName(false);
                                onCloseAddressPopover();
                                setAddressBookQuery('');
                              });
                              return;
                            }
                            onToggleAddressPopover();
                          }}
                        >
                          <span>Contacts</span>
                          <ChevronDownIcon className="btn-svg-ico btn-ico-xs" />
                        </button>
                        <Popover
                          open={openAddressPopover}
                          onClose={() => {
                            onCloseAddressPopover();
                            setAddressBookQuery('');
                          }}
                          title="Contacts"
                          align="right"
                          triggerRef={addressTriggerRef}
                          alwaysPopover
                          footer={(() => {
                            const rawIdent = recipientIdentifier.trim();
                            const parsedIdent = rawIdent ? parsePostalAddress(rawIdent) : null;
                            const isValidAddr =
                              parsedIdent?.kind === 'po_box' || parsedIdent?.kind === 'postal_email';
                            const normAddr = rawIdent.toLowerCase();
                            const isPendingOut = outgoingPendingAddresses.some(
                              (addr) => addr.trim().toLowerCase() === normAddr
                            );
                            const btnDisabled =
                              !isSignedIn ||
                              !isValidAddr ||
                              isSelfRecipient ||
                              isMutualContact ||
                              isPendingOut;
                            const btnLabel = !isSignedIn
                              ? 'Sign in to add contacts'
                              : isMutualContact
                                ? 'Already a contact'
                                : isPendingOut
                                  ? 'Request pending'
                                  : '+ Send contact request';
                            return (
                              <button
                                type="button"
                                id="saveCurrentContactBtn"
                                className="icon-btn desk-full-btn"
                                disabled={btnDisabled}
                                title={
                                  isMutualContact
                                    ? 'Already in your Contacts'
                                    : isPendingOut
                                      ? 'Contact request waiting for approval'
                                      : isValidAddr
                                        ? 'Send a contact request to this address'
                                        : 'Enter a valid PO Box code or @dakbaksho.org handle first'
                                }
                                onClick={() => {
                                  if (btnDisabled) return;
                                  void onRequestContactByAddress(rawIdent);
                                  onCloseAddressPopover();
                                }}
                              >
                                {btnLabel}
                              </button>
                            );
                          })()}
                        >
                          <div className="ab-popover-body">
                            {contacts.length >= 4 && (
                              <div className="ab-search-sticky">
                                <input
                                  type="search"
                                  className="panel-input ab-search-input"
                                  aria-label="Search contacts"
                                  placeholder="Search name, city, or PO Box..."
                                  value={addressBookQuery}
                                  onChange={(e) => setAddressBookQuery(e.target.value)}
                                />
                              </div>
                            )}
                            <div id="addressBookList" className="address-book-list">
                              {contacts.length === 0 ? (
                                <div className="ab-empty">
                                  No contacts yet. Enter a recipient address below and send a contact request.
                                </div>
                              ) : filteredContacts.length === 0 ? (
                                <div className="ab-empty">
                                  No matches for &ldquo;{addressBookQuery.trim()}&rdquo;.
                                </div>
                              ) : (
                                filteredContacts.map((c) => {
                                  const tone = getContactAvatarTone(`${c.name}-${c.poBox}`);
                                  const avatarInitials = getInitials(c.name);
                                  return (
                                    <button
                                      key={`${c.name}-${c.poBox}`}
                                      type="button"
                                      className="address-book-item"
                                      onClick={() => {
                                        onSelectContact(c);
                                        setShowRecipientName(false);
                                        onCloseAddressPopover();
                                        setAddressBookQuery('');
                                      }}
                                    >
                                      <span
                                        className={`ab-avatar tone-${tone}${hasNonAscii(avatarInitials) ? ' is-indic' : ''}`}
                                        aria-hidden="true"
                                      >
                                        {avatarInitials}
                                      </span>
                                      <span className="ab-main">
                                        <span className="ab-name">{c.name}</span>
                                        <span className="ab-meta">
                                          <span>{getCityById(c.city).name}</span>
                                          <span aria-hidden="true">·</span>
                                          <span className="ab-code">{c.poBox}</span>
                                        </span>
                                      </span>
                                      <ArrowRightIcon className="ab-select-arrow btn-svg-ico btn-ico-xs" />
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        </Popover>
                      </div>
                    )}
                  </div>
                </div>

                <div className="postcard-address-lines">
                  <div>
                    {isCouponReply ? (
                      <div className="anon-notice-box coupon-reply-notice" role="status">
                        <strong>Private reply.</strong> Sender identity stays hidden.
                      </div>
                    ) : (
                      <>
                        <input
                          id="recipientIdentifier"
                          type="text"
                          autoComplete="off"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          className="postcard-line-input"
                          placeholder={`BD-1000-8842A or name@${POSTAL_EMAIL_DOMAIN}`}
                          value={recipientIdentifier}
                          onChange={(e) => onRecipientIdentifierChange(e.target.value)}
                        />
                        {replyLabel && !recipientIdentifier.trim() && (
                          <div className="addr-resolve-pill tone-warn" role="status">
                            No return address — enter a PO Box or handle to reply.
                          </div>
                        )}
                        {addressStatus.tone !== 'idle' && (
                          <div className={`addr-resolve-pill tone-${addressStatus.tone} addr-status-row`} role="status">
                            <span>
                              {addressStatus.tone === 'ok' && dest
                                ? `${addressStatus.label} · ${dest.name} (${dest.postCode})`
                                : addressStatus.label}
                            </span>
                            {addressStatus.tone === 'err' && !isSelfRecipient && (
                              <button
                                type="button"
                                className="addr-retry-btn"
                                onClick={onRetryVerify}
                              >
                                Retry
                              </button>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <div className="dispatch-optional-field">
                    {!showRecipientName && (
                      <button
                        type="button"
                        className="dispatch-inline-add-btn"
                        aria-expanded={false}
                        onClick={() => setShowRecipientName(true)}
                      >
                        <span>
                          {currentRecipientName
                            ? `Recipient: ${currentRecipientName} · Edit`
                            : '+ Add recipient name'}
                        </span>
                      </button>
                    )}
                    <div
                      className={`dispatch-collapse${showRecipientName ? ' is-open' : ''}`}
                      aria-hidden={!showRecipientName}
                      inert={!showRecipientName}
                    >
                      <div className="dispatch-collapse-inner">
                        <div className="dispatch-optional-field-body">
                          <div className="field-caption-row">
                            <label htmlFor="recipientName" className="field-caption caption-flush">
                              Recipient name
                            </label>
                            <button
                              type="button"
                              className="dispatch-inline-link-btn"
                              onClick={() => setShowRecipientName(false)}
                            >
                              Done
                            </button>
                          </div>
                          <input
                            id="recipientName"
                            type="text"
                            autoComplete="off"
                            tabIndex={showRecipientName ? 0 : -1}
                            className="postcard-line-input"
                            style={{ fontFamily: inputFontFamily }}
                            value={recipientName}
                            onChange={(e) => onRecipientNameChange(e.target.value)}
                            placeholder="e.g. Rina Rahman"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div
                className={`dispatch-collapse dispatch-route-reveal${routeReady ? ' is-open' : ''}`}
                aria-hidden={!routeReady}
                inert={!routeReady}
              >
                <div className="dispatch-collapse-inner">
                  {dest && transit && (
                    <div className="dispatch-section dispatch-section-route" aria-live="polite">
                      <div className="dispatch-route-summary-bar">
                        <div className="dispatch-route-summary-copy">
                          <div className="dispatch-route-summary-main">
                            <span>{anonymous ? 'Origin hidden' : origin.name.split(' (')[0]}</span>
                            <span className="dispatch-route-arrow" aria-hidden="true"> → </span>
                            <span>{dest.name.split(' (')[0]}</span>
                            <span className="dispatch-route-dot" aria-hidden="true"> · </span>
                            <span>{formatDurationMinutes(transit.totalMinutes)}</span>
                          </div>
                          <div className="dispatch-route-summary-meta">
                            <span>{transit.carrier}</span>
                            <span aria-hidden="true">·</span>
                            <span>{transit.postage}</span>
                            <span className="postage-paid-chip">Paid</span>
                            {useExpress && <span className="dispatch-tag dispatch-tag-nowrap is-express">Express</span>}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="dispatch-disclosure-btn"
                          aria-expanded={showPostalDetails}
                          tabIndex={routeReady ? 0 : -1}
                          onClick={() => setShowPostalDetails((v) => !v)}
                        >
                          <ClockIcon className="btn-svg-ico btn-ico-xs" />
                          <span>{showPostalDetails ? 'Hide' : 'Details'}</span>
                          <ChevronDownIcon
                            className={`btn-svg-ico btn-ico-xs dispatch-disclosure-chevron${showPostalDetails ? ' is-open' : ''}`}
                          />
                        </button>
                      </div>

                      {canUseExpress && expressPreview && standardTransit && (
                        <label className={`express-toggle-row dispatch-express-flat${useExpress ? ' active' : ''}`}>
                          <div className="express-toggle-copy">
                            <span className="express-toggle-title">Express delivery · Contacts only</span>
                            <span className="express-toggle-desc">
                              Arrives in {formatDurationMinutes(expressPreview.totalMinutes)} instead of{' '}
                              {formatDurationMinutes(standardTransit.totalMinutes)}
                            </span>
                          </div>
                          <input
                            type="checkbox"
                            className="vintage-switch"
                            checked={useExpress}
                            tabIndex={routeReady ? 0 : -1}
                            onChange={(e) => onExpressDeliveryChange(e.target.checked)}
                          />
                        </label>
                      )}

                      <div
                        className={`dispatch-collapse${showPostalDetails ? ' is-open' : ''}`}
                        aria-hidden={!showPostalDetails}
                        inert={!showPostalDetails}
                      >
                        <div className="dispatch-collapse-inner">
                          <div className="dispatch-route-ledger">
                            <div className="dispatch-ledger-head">
                              <span className="field-caption-inline">
                                <span className="field-caption caption-flush">Postal Estimate</span>
                                <InfoTip
                                  align="left"
                                  label="How postage is calculated"
                                  text="Transit time, carrier, and tariff are calculated from great-circle distance using classic postal routes."
                                />
                              </span>
                              <span className={`dispatch-tag dispatch-tag-nowrap${useExpress ? ' is-express' : ''}`}>
                                {useExpress ? 'Express' : 'Auto'}
                              </span>
                            </div>
                            <div className="dispatch-row">
                              <span className="dispatch-label">Route</span>
                              <span className="dispatch-value">
                                <span id="routeStripFromCity">
                                  {anonymous ? 'Origin hidden' : `${origin.name.split(' (')[0]} (${origin.postCode})`}
                                </span>
                                {' → '}
                                <span id="routeStripToCity">
                                  {`${dest.name.split(' (')[0]} (${dest.postCode})`}
                                </span>
                              </span>
                            </div>
                            <div className="dispatch-row">
                              <span className="dispatch-label">Distance</span>
                              <span id="calcDistance" className="dispatch-value">
                                {anonymous
                                  ? 'Private Route'
                                  : `${transit.distanceKm.toLocaleString()} km (${transit.leagues} leagues)`}
                              </span>
                            </div>
                            <div className="dispatch-row">
                              <span className="dispatch-label">Carrier</span>
                              <span id="calcCarrier" className="dispatch-value">
                                {transit.carrier}
                              </span>
                            </div>
                            <div className="dispatch-row">
                              <span className="dispatch-label">Transit &amp; Arrival</span>
                              <span id="calcArrival" className="dispatch-value">
                                {`${formatDurationMinutes(transit.totalMinutes)} · ${arrivalLabel}`}
                              </span>
                            </div>
                            <div className="dispatch-row">
                              <span className="dispatch-label">Postage</span>
                              <span className="dispatch-value">
                                <span id="calcPostage">{transit.postage}</span>
                                <span className="postage-paid-chip">Paid</span>
                              </span>
                            </div>
                            <button
                              type="button"
                              id="previewOnAtlasBtn"
                              className="icon-btn desk-full-btn preview-atlas-btn"
                              disabled={anonymous || isHiddenCouponDestination}
                              tabIndex={routeReady && showPostalDetails ? 0 : -1}
                              onClick={onPreviewAtlas}
                            >
                              <AtlasIcon className="btn-svg-ico btn-ico-sm" />
                              <span>
                                {anonymous
                                  ? 'Route Atlas unavailable for anonymous mail'
                                  : isHiddenCouponDestination
                                    ? 'Route Atlas unavailable for hidden-city mail'
                                    : 'Preview on Route Atlas'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="dispatch-section dispatch-section-sender">
                <div className="dispatch-sender-bar">
                  <div className="dispatch-sender-bar-main">
                    <span className="route-party-badge">From</span>
                    <span className="dispatch-sender-summary" title={senderSummary}>
                      {senderSummary}
                    </span>
                  </div>
                  <div className="dispatch-sender-bar-actions">
                    <label className="dispatch-anon-inline-toggle">
                      <input
                        type="checkbox"
                        className="vintage-checkbox"
                        checked={anonymous}
                        onChange={(e) => onAnonymousChange(e.target.checked)}
                      />
                      <span>{isSignedIn ? 'Anonymous' : 'Hide city'}</span>
                    </label>
                    <button
                      type="button"
                      className="dispatch-disclosure-btn"
                      aria-expanded={showSenderDetails}
                      onClick={() => setShowSenderDetails((v) => !v)}
                    >
                      <span>{showSenderDetails ? 'Done' : 'Edit'}</span>
                      <ChevronDownIcon
                        className={`btn-svg-ico btn-ico-xs dispatch-disclosure-chevron${showSenderDetails ? ' is-open' : ''}`}
                      />
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  value={honeypot}
                  onChange={(e) => onHoneypotChange(e.target.value)}
                  className="sr-honeypot"
                />

                <div
                  className={`dispatch-collapse${showSenderDetails ? ' is-open' : ''}`}
                  aria-hidden={!showSenderDetails}
                  inert={!showSenderDetails}
                >
                  <div className="dispatch-collapse-inner">
                    <div className="dispatch-sender-drawer">
                      <div className="desk-anonymous-row dispatch-anon-info-row">
                        <span className="field-caption caption-flush">Sender &amp; privacy details</span>
                        <InfoTip
                          align="right"
                          label="About anonymous mail"
                          text={
                            isSignedIn
                              ? `Hides your name, @${POSTAL_EMAIL_DOMAIN} handle, and PO Box. Replies still arrive privately in your Letterbox.`
                              : 'Hides your name and origin. After posting, you will receive a private link to check for replies.'
                          }
                        />
                      </div>
                      <div className={`postcard-sender-fields${anonymous ? '' : ' is-single'}`}>
                        {anonymous ? (
                          <>
                            <div>
                              <label htmlFor="senderName" className="field-caption">
                                Pen Name (Optional)
                              </label>
                              <input
                                id="senderName"
                                type="text"
                                autoComplete="off"
                                tabIndex={showSenderDetails ? 0 : -1}
                                className="postcard-line-input"
                                style={{ fontFamily: inputFontFamily }}
                                value={anonymousAlias}
                                onChange={(e) => onAnonymousAliasChange(e.target.value)}
                                placeholder="Optional alias"
                              />
                            </div>
                            <div>
                              <div className="anon-origin-sealed-box" role="status">
                                <div className="anon-origin-sealed-head">
                                  <span className="field-caption caption-flush">
                                    Origin post office
                                  </span>
                                  <span className="anon-origin-sealed-tag">Hidden</span>
                                </div>
                                <div className="anon-origin-sealed-title">Origin hidden</div>
                                <p className="anon-origin-sealed-desc">
                                  Hidden from the recipient and envelope. Used only to estimate transit time.
                                </p>
                              </div>
                            </div>
                          </>
                        ) : (
                          <div>
                            <LocationPostOfficeField
                              label="Origin Post Office"
                              cityId={senderCity}
                              location={postalLocation}
                              onManualSelect={onSenderCityChange}
                              compact
                            />
                          </div>
                        )}
                      </div>
                      {isSignedIn && publicSenderAddress && !anonymous && (
                        <div className="addr-resolve-pill tone-ok desk-top-gap">
                          From: {publicSenderAddress}
                        </div>
                      )}
                      {!isSignedIn && (
                        <div className="guest-desk-coupon-note" role="note">
                          No account needed · After posting, you will get a private link saved on this device to track delivery and read replies.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
