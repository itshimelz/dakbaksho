'use client';

import React from 'react';
import { ArrowUpRightIcon, CheckIcon, CopyIcon } from '@/components/icons/PostalIcons';
import { LetterGramophoneBar } from '@/components/music/LetterGramophoneBar';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { FormattedLetterText } from '@/components/ui/FormattedLetterText';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Button } from '@/components/ui/primitives';
import { getCityById } from '@/lib/constants/cities';
import type { SharedLinkListItem } from '@/lib/postal/shared-link-types';
import { format1886Date, getInitials } from '@/lib/postal/transit';
import { SharedLinkDetailsPanel } from './SharedLinkDetailsPanel';
import { resolveAbsoluteShareUrl } from './useSharedLinks';

export interface SharedLinkPreviewModalProps {
  item: SharedLinkListItem | null;
  nowMs: number;
  copied: boolean;
  onClose: () => void;
  onCopy: (item: SharedLinkListItem) => void;
}

export function SharedLinkPreviewModal({
  item,
  nowMs,
  copied,
  onClose,
  onCopy,
}: SharedLinkPreviewModalProps) {
  if (!item) return null;

  const cityName = getCityById(item.senderCitySlug)?.name || item.senderCitySlug;
  const shortCity = cityName.split(' (')[0];
  const senderAddress = item.senderPostalAddress || item.senderPoBoxCode;
  const shareUrl = resolveAbsoluteShareUrl(item);
  const title = item.recipientLabel
    ? `Sealed letter for ${item.recipientLabel}`
    : 'Sealed letter';
  const targetLabel = item.recipientLabel
    ? item.recipientLabel
    : item.salutation || 'sealed letter';

  return (
    <ModalSheet
      open={Boolean(item)}
      onClose={onClose}
      title={title}
      subtitle={
        senderAddress
          ? `From ${item.senderDisplayName} · ${senderAddress} · ${shortCity}`
          : `From ${item.senderDisplayName} · ${shortCity}`
      }
      size="lg"
    >
      <div key={item.linkId} className="shared-preview-modal-body">
        <div className="sealed-created-url-box shared-preview-url-bar">
          <span className="shared-preview-url-text">
            {shareUrl}
            {item.status === 'REVOKED' ? ' (Revoked)' : ''}
          </span>
          <div className="shared-preview-url-actions">
            <a
              className="ui-btn ui-btn--secondary ui-btn--sm shared-links-ctrl-btn shared-preview-link-btn"
              href={item.sharePath}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open link for ${targetLabel}`}
            >
              <span className="ui-btn-icon" aria-hidden="true">
                <ArrowUpRightIcon className="btn-svg-ico btn-ico-sm" />
              </span>
              Open link
            </a>
            <Button
              variant="secondary"
              size="sm"
              className="shared-links-ctrl-btn"
              aria-label={`Copy link for ${targetLabel}`}
              leftIcon={
                copied ? (
                  <CheckIcon className="btn-svg-ico btn-ico-sm" />
                ) : (
                  <CopyIcon className="btn-svg-ico btn-ico-sm" />
                )
              }
              onClick={() => onCopy(item)}
            >
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
        </div>

        <SharedLinkDetailsPanel item={item} nowMs={nowMs} />

        <div className="letter-sheet-frame shared-preview-letter-wrap">
          {item.stationery.attachedTrack ? (
            <LetterGramophoneBar
              track={item.stationery.attachedTrack}
              compact
              attached
              paperStock={item.stationery.paper}
            />
          ) : null}
          <article
            className={`letter-sheet reader-clean-sheet ${item.stationery.paper} ${item.stationery.frame} ${item.stationery.ink} ${item.stationery.font}`}
          >
            <div className="reader-clean-dateline">
              <span>
                {item.senderPoBoxCode ? `${cityName} · ${item.senderPoBoxCode}` : cityName}
              </span>
              <span>{format1886Date(item.sentAtMs)}</span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div className="reader-salutation reader-clean-salutation">
                <FormattedLetterText text={item.salutation || 'Dear Friend,'} />
              </div>
              <div style={{ flexShrink: 0 }} aria-hidden="true">
                <StampSvg stampId={item.stationery.stamp} size={42} />
              </div>
            </div>

            <div className="reader-body-text reader-clean-body">
              {(item.bodyText || '').split(/\n{2,}/).map((para, idx) => (
                <p key={idx}>
                  <FormattedLetterText text={para} />
                </p>
              ))}
            </div>

            <div className="reader-clean-signoff">
              <div className="reader-clean-seal" aria-hidden="true">
                <WaxSealSvg
                  sealId={item.stationery.seal}
                  initials={getInitials(item.senderDisplayName)}
                  size={36}
                  color={item.stationery.waxColor}
                />
              </div>
              <div className="reader-clean-signature">
                <div className="reader-closing">
                  <FormattedLetterText text={item.closing || 'Yours faithfully,'} />
                </div>
                <div className="signature-preview">{item.senderDisplayName}</div>
                {item.senderPoBoxCode ? (
                  <div style={{ fontFamily: 'var(--font-stamp)', fontSize: '0.68rem', opacity: 0.72 }}>
                    {item.senderPoBoxCode}
                  </div>
                ) : null}
              </div>
            </div>
          </article>
        </div>
      </div>
    </ModalSheet>
  );
}
