'use client';

import React, { useDeferredValue, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { FONT_MAP, INK_MAP } from '@/lib/constants/stationery';
import { hasNonAscii } from '@/lib/postal/transit';
import { PostcardCancelWaves } from '@/components/postal/PostcardEmblem';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { ArrowLeftIcon, SealLinkIcon, StampSealIcon } from '@/components/icons/PostalIcons';
import { Button } from '@/components/ui/primitives';
import { TurnstileWidget } from '@/components/profile/TurnstileWidget';
import type { SharedLinkAccessMode, SharedLinkQuota } from '@/lib/postal/shared-link-types';
import type { DeskDraft } from '@/types/desk';
import type {
  AttachedMusicTrack,
  FrameStyleId,
  InkColorId,
  LetterFontId,
  PaperStockId,
  PostcardVariantId,
  SealEmblemId,
  StampId,
} from '@/types/postal';

const SealedLinkPreviewCard = dynamic(
  () =>
    import('@/components/desk/sealed-link/SealedLinkPreviewCard').then(
      (m) => m.SealedLinkPreviewCard
    ),
  { ssr: false }
);

export interface DeskPostcardPreviewProps {
  effectiveChannel: 'postal' | 'sealed_link';
  paper: PaperStockId;
  frame: FrameStyleId;
  ink: InkColorId;
  font: LetterFontId;
  stamp: StampId;
  seal: SealEmblemId;
  waxColor: string;
  attachedTrack: AttachedMusicTrack | null;
  senderName: string;
  senderCity: string;
  recipientName: string;
  recipientIdentifier: string;
  anonymous: boolean;
  useExpress: boolean;
  previewThemeId: PostcardVariantId;
  previewRubberLabel: string;
  previewSealInitials: string;
  previewSenderText: string;
  previewShortDate: string;
  previewSlashDate: string;
  previewSalutation: string;
  bodySnippet: string;
  originCityName: string;
  destCityLabel: string | null;
  transitMetaLabel: string | null;
  readyLineText: string;
  sealedSenderDisplayName: string;
  userPoBox: string | null;
  sealedRecipientLabel: string;
  sealedAccessMode: SharedLinkAccessMode;
  sealedHoldEnabled: boolean;
  sealedUnlockLocal: string;
  sealedQuota: SharedLinkQuota | null;
  quotaError: string | null;
  sealedSubmitting: boolean;
  sealedError: string | null;
  submitting: boolean;
  dispatchError: string | null;
  isSignedIn: boolean;
  turnstileSiteKey: string | null;
  turnstileResetKey: number;
  onTurnstileToken: (token: string | null) => void;
  onCreateSealedLink: () => void;
  onDispatch: () => void;
  onBackToWrite: () => void;
}

export const DeskPostcardPreview = React.memo(function DeskPostcardPreview({
  effectiveChannel,
  paper,
  frame,
  ink,
  font,
  stamp,
  seal,
  waxColor,
  attachedTrack,
  senderName,
  senderCity,
  recipientName,
  recipientIdentifier,
  anonymous,
  useExpress,
  previewThemeId,
  previewRubberLabel,
  previewSealInitials,
  previewSenderText,
  previewShortDate,
  previewSlashDate,
  previewSalutation,
  bodySnippet,
  originCityName,
  destCityLabel,
  transitMetaLabel,
  readyLineText,
  sealedSenderDisplayName,
  userPoBox,
  sealedRecipientLabel,
  sealedAccessMode,
  sealedHoldEnabled,
  sealedUnlockLocal,
  sealedQuota,
  quotaError,
  sealedSubmitting,
  sealedError,
  submitting,
  dispatchError,
  isSignedIn,
  turnstileSiteKey,
  turnstileResetKey,
  onTurnstileToken,
  onCreateSealedLink,
  onDispatch,
  onBackToWrite,
}: DeskPostcardPreviewProps) {
  const deferredBodySnippet = useDeferredValue(bodySnippet);

  const sealedPreviewDraft = useMemo<DeskDraft>(
    () => ({
      senderName,
      senderCity,
      recipientName,
      recipientCity: '',
      recipientIdentifier,
      anonymous,
      salutation: '',
      body: '',
      closing: '',
      paper,
      frame,
      ink,
      font,
      stamp,
      seal,
      waxColor,
      replyToId: null,
      attachedTrack,
    }),
    [
      senderName,
      senderCity,
      recipientName,
      recipientIdentifier,
      anonymous,
      paper,
      frame,
      ink,
      font,
      stamp,
      seal,
      waxColor,
      attachedTrack,
    ]
  );

  const activeError = effectiveChannel === 'sealed_link' ? sealedError : dispatchError;

  return (
    <div className="dispatch-preview-col">
      {effectiveChannel === 'sealed_link' ? (
        <SealedLinkPreviewCard
          draft={sealedPreviewDraft}
          senderDisplayName={sealedSenderDisplayName}
          senderPoBox={userPoBox}
          originCityName={originCityName}
          sealInitials={previewSealInitials}
          recipientLabel={sealedRecipientLabel}
          accessMode={sealedAccessMode}
          holdEnabled={sealedHoldEnabled}
          unlockLocal={sealedUnlockLocal}
        />
      ) : (
        <div className="dispatch-preview-wrap dispatch-channel-panel-enter">
          <div className="dispatch-preview-caption">
            <span>Preview</span>
            {(useExpress || anonymous) && (
              <span className={`dispatch-preview-badge${useExpress ? ' is-express' : ''}`}>
                {useExpress ? 'Express' : 'Anonymous'}
              </span>
            )}
          </div>

          <article
            className={`desk-postcard-preview postcard-card pc-ref-layout pc-theme-${previewThemeId} pc-paper-${paper} pc-ink-${ink}`}
            style={
              {
                '--letter-font': (FONT_MAP[font] ?? FONT_MAP['font-literary']).cssFamily,
                '--pc-ink-color': INK_MAP[ink]?.hex ?? '#2B1F17',
                '--pc-wax-color': waxColor || '#8C2D23',
              } as React.CSSProperties
            }
            aria-label="Live envelope preview"
            data-pc-theme={previewThemeId}
            data-pc-paper={paper}
            data-pc-ink={ink}
          >
            <div className="pc-ref-top">
              <div id="previewSealSlot" className="pc-ref-seal">
                <WaxSealSvg
                  sealId={seal}
                  initials={previewSealInitials}
                  size={44}
                  color={waxColor}
                />
              </div>

              <div className="pc-ref-title-block">
                <div className="pc-ref-title">POST CARD</div>
                <div className="pc-ref-subtitle">
                  {useExpress
                    ? 'Express dispatch on its way today.'
                    : anonymous
                      ? 'A sealed note sent with origin hidden.'
                      : 'Sending mail your way on this lovely day.'}
                </div>
              </div>

              <div className="pc-ref-postage">
                <div className="postmark-circle pc-postmark pc-ref-postmark">
                  <span id="postmarkCityLabel">
                    {anonymous ? 'PRIVATE' : originCityName.split(' ')[0]}
                  </span>
                  <span>{previewShortDate}</span>
                </div>
                <div id="previewStampSlot" className="pc-ref-stamp-main">
                  <StampSvg stampId={stamp} size={36} />
                </div>
                <div className="pc-ref-waves" aria-hidden="true">
                  <PostcardCancelWaves />
                </div>
              </div>
            </div>

            <div className="pc-ref-body">
              <div className="pc-ref-address-col">
                <div className="pc-ref-section-label">ADDRESS</div>

                <div className="pc-ref-field">
                  <span className="pc-ref-field-key">To:</span>
                  <span
                    id="previewToName"
                    className={`pc-ref-field-val${
                      recipientName && hasNonAscii(recipientName) ? ' is-indic' : ''
                    }`}
                  >
                    {recipientName.trim() || recipientIdentifier.trim() || 'Recipient'}
                  </span>
                </div>

                <div className="pc-ref-field">
                  <span className="pc-ref-field-key">From:</span>
                  <span
                    id="previewReturnName"
                    className={`pc-ref-field-val${hasNonAscii(previewSenderText) ? ' is-indic' : ''}`}
                  >
                    {previewSenderText}
                  </span>
                </div>

                <div className="pc-ref-field">
                  <span className="pc-ref-field-key">Date:</span>
                  <span className="pc-ref-field-val is-date">{previewSlashDate}</span>
                </div>

                {destCityLabel && (
                  <div id="previewToCity" className="pc-ref-meta-line">
                    {destCityLabel}
                  </div>
                )}
                {transitMetaLabel && (
                  <div id="previewReturnCity" className="pc-ref-meta-line is-muted">
                    {transitMetaLabel}
                  </div>
                )}
              </div>

              <div className="pc-ref-message-col">
                <div className={`pc-ref-salutation${hasNonAscii(previewSalutation) ? ' is-indic' : ''}`}>
                  {previewSalutation}
                </div>
                <p className={`pc-ref-message-text${hasNonAscii(deferredBodySnippet) ? ' is-indic' : ''}`}>
                  {deferredBodySnippet}
                </p>
                <svg
                  className="pc-ref-flourish"
                  viewBox="0 0 180 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M6 12C48 7 122 5 168 6C116 11 58 14 26 16C76 16 132 14 174 13"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.72"
                  />
                </svg>
              </div>
            </div>

            <div className="pc-ref-footer">
              <span className="pc-ref-carrier-tag" id="previewCarrierTag">
                {useExpress ? 'EXPRESS' : anonymous ? 'ANONYMOUS' : previewRubberLabel}
              </span>
              {attachedTrack && (
                <div
                  className="pc-ref-song-badge"
                  title={`Attached music: ${attachedTrack.title} — ${attachedTrack.artist}`}
                >
                  <span className="pc-ref-song-note" aria-hidden="true">♪</span>
                  <span className="pc-ref-song-title">
                    {attachedTrack.title}
                  </span>
                </div>
              )}
            </div>
          </article>
        </div>
      )}

      <div className="dispatch-actions-stack">
        {activeError ? (
          <div className="addr-resolve-pill tone-err dispatch-error-pill" role="alert">
            {activeError}
          </div>
        ) : effectiveChannel === 'sealed_link' ? null : (
          <div className="dispatch-ready-line">
            {readyLineText}
          </div>
        )}

        {effectiveChannel === 'sealed_link' ? (
          <Button
            id="createSealedLinkBtn"
            variant="wax"
            size="lg"
            fullWidth
            className="primary-dispatch-btn"
            loading={sealedSubmitting}
            loadingText="Sealing link..."
            disabled={!sealedQuota?.canCreate}
            leftIcon={<SealLinkIcon className="btn-svg-ico btn-ico-sm" />}
            onClick={onCreateSealedLink}
          >
            {quotaError
              ? 'Quota unavailable'
              : !sealedQuota
                ? 'Checking quota...'
                : !sealedQuota.canCreate
                  ? 'Sealed link limit reached'
                  : 'Seal & create link'}
          </Button>
        ) : (
          <Button
            id="dispatchBtn"
            variant="wax"
            size="lg"
            fullWidth
            className="primary-dispatch-btn"
            loading={submitting}
            loadingText="Sealing & posting..."
            leftIcon={<StampSealIcon className="btn-svg-ico btn-ico-sm" />}
            onClick={onDispatch}
          >
            Fold, seal &amp; dispatch
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          fullWidth
          className="dispatch-back-btn"
          leftIcon={<ArrowLeftIcon className="btn-svg-ico btn-ico-sm" />}
          onClick={onBackToWrite}
        >
          Back to letter
        </Button>
        {!isSignedIn && (
          <TurnstileWidget
            siteKey={turnstileSiteKey}
            onToken={onTurnstileToken}
            resetKey={turnstileResetKey}
          />
        )}
      </div>
    </div>
  );
});
