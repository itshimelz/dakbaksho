'use client';

import React, { useMemo } from 'react';
import '@/app/styles/shared-links.css';
import { PostcardEmblem } from '@/components/postal/PostcardEmblem';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { FONT_MAP, INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import { POSTCARD_THEMES } from '@/lib/postal/postcard-variants';
import type { SharedLinkAccessMode } from '@/lib/postal/shared-link-types';
import type { DeskDraft } from '@/types/desk';

export interface SealedLinkPreviewCardProps {
  draft: DeskDraft;
  senderDisplayName: string;
  senderPoBox: string | null;
  originCityName: string;
  sealInitials: string;
  recipientLabel: string;
  accessMode: SharedLinkAccessMode;
  holdEnabled: boolean;
  unlockLocal: string;
}

export function SealedLinkPreviewCard({
  draft,
  senderDisplayName,
  senderPoBox,
  originCityName,
  sealInitials,
  recipientLabel,
  accessMode,
  holdEnabled,
  unlockLocal,
}: SealedLinkPreviewCardProps) {
  const theme =
    draft.frame === 'frame-airmail'
      ? POSTCARD_THEMES['airmail-frame']
      : POSTCARD_THEMES['ivory-post'];
  const letterFont = (FONT_MAP[draft.font] ?? FONT_MAP['font-literary']).cssFamily;
  const inkHex = INK_MAP[draft.ink]?.hex ?? '#2B1F17';
  const paperMeta = PAPER_MAP[draft.paper];
  const trimmedRecipient = recipientLabel.trim();
  const displaySender = senderDisplayName.trim() || 'Correspondent';
  const cityShort = originCityName.split(' (')[0];

  const formattedHold = useMemo(() => {
    if (!holdEnabled || !unlockLocal) return null;
    const parsedMs = new Date(unlockLocal).getTime();
    if (!Number.isFinite(parsedMs)) return null;
    try {
      return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(parsedMs));
    } catch {
      return new Date(parsedMs).toLocaleString();
    }
  }, [holdEnabled, unlockLocal]);

  return (
    <div className="dispatch-preview-wrap dispatch-channel-panel-enter">
      <div className="dispatch-preview-caption">
        <span>Preview</span>
        <span className="dispatch-preview-badge">
          {accessMode === 'PUBLIC'
            ? formattedHold
              ? 'Public · Timed'
              : 'Public'
            : formattedHold
              ? 'Time-locked'
              : 'Private'}
        </span>
      </div>

      <article
        className={`sealed-preview-envelope ${draft.paper} ${draft.frame} ${draft.ink} ${draft.font}`}
        aria-label="Sealed envelope preview"
        style={
          {
            '--letter-font': letterFont,
            '--pc-ink-color': inkHex,
            '--sealed-paper-bg': paperMeta?.bgHex ?? '#F5EFE0',
            '--sealed-paper-gaslamp': paperMeta?.gaslampHex ?? '#E6D6B7',
            '--sealed-paper-tex': paperMeta ? `url('${paperMeta.textureUrl}')` : 'none',
          } as React.CSSProperties
        }
      >
        <svg
          className="sealed-preview-folds"
          viewBox="0 0 440 268"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polygon points="0,0 214,126 0,268" className="sealed-preview-wing" />
          <polygon points="440,0 226,126 440,268" className="sealed-preview-wing" />
          <path
            d="M 0,268 L 194,114 Q 220,102 246,114 L 440,268 Z"
            className="sealed-preview-pocket"
          />
          <path
            d="M 0,0 L 440,0 L 238,118 Q 220,131 202,118 Z"
            className="sealed-preview-flap"
          />
          <line x1="0" y1="0" x2="214" y2="126" className="sealed-preview-seam" />
          <line x1="440" y1="0" x2="226" y2="126" className="sealed-preview-seam" />
          <path
            d="M 0,268 L 194,114 Q 220,102 246,114 L 440,268"
            className="sealed-preview-seam"
          />
          <path
            d="M 0,0 L 202,118 Q 220,131 238,118 L 440,0"
            className="sealed-preview-flap-seam"
          />
        </svg>

        <div className="sealed-preview-flap-top">
          <div className="sealed-preview-brand">
            <PostcardEmblem emblem={theme.emblem} />
            <span className="sealed-preview-wordmark">{theme.headerLabel}</span>
            {draft.attachedTrack ? (
              <span
                className="env-music-pill"
                title={`Attached song: ${draft.attachedTrack.title} — ${draft.attachedTrack.artist}`}
                aria-label={`Includes song ${draft.attachedTrack.title}`}
              >
                ♪
              </span>
            ) : null}
          </div>
          {formattedHold ? (
            <span className="sealed-preview-hold-chip">Time-Locked</span>
          ) : null}
        </div>

        <div className="sealed-preview-seal" aria-hidden="true">
          <WaxSealSvg
            sealId={draft.seal}
            initials={sealInitials}
            size={50}
            color={draft.waxColor || '#7A1F1F'}
          />
        </div>

        <div className="sealed-preview-pocket-body">
          <h3 className="sealed-preview-recipient">
            {trimmedRecipient
              ? `For ${trimmedRecipient}`
              : accessMode === 'PUBLIC'
                ? 'Anyone with the link'
                : 'Private recipient'}
          </h3>
          <div className="sealed-preview-sender">
            {`From ${displaySender}${senderPoBox ? ` · ${senderPoBox}` : ''} · ${cityShort}`}
          </div>
          {formattedHold ? (
            <div className="sealed-preview-unlock">{`Unlocks ${formattedHold}`}</div>
          ) : null}
        </div>

        <div className="sealed-preview-stamp" aria-hidden="true">
          <StampSvg stampId={draft.stamp} size={34} />
        </div>

        <div className={`sealed-preview-frame-overlay ${draft.frame}`} aria-hidden="true" />
      </article>
    </div>
  );
}
