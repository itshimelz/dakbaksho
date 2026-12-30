'use client';

import React from 'react';
import '@/app/styles/letterbox-envelope.css';
import '@/app/styles/pull-to-refresh.css';
import { getCityById } from '@/lib/constants/cities';
import { FONT_MAP, INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import { ContactCheckIcon, ContactPendingIcon } from '@/components/icons/PostalIcons';
import {
  isDefaultAnonymousSenderName,
  isDestinationHidden,
  isOriginHidden,
} from '@/lib/postal/addressing';
import { pickPostcardVariant } from '@/lib/postal/postcard-variants';
import {
  format1886ShortDate,
  formatDurationMs,
  getInitials,
} from '@/lib/postal/transit';
import type { LetterRecord } from '@/types/postal';
import { PostcardCancelWaves, PostcardEmblem } from '@/components/postal/PostcardEmblem';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import type { EnvelopeContactState } from './EnvelopeCard';

export function getPostmarkTiltDeg(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return (Math.abs(hash) % 15) - 7;
}

export const LetterboxEnvelopeCard = React.memo(function LetterboxEnvelopeCard({
  letter,
  mode,
  contactState,
  onOpen,
  isNew = false,
  rubberTextOverride,
  statusTextOverride,
  interactive = true,
  showStackEdge = true,
}: {
  letter: LetterRecord;
  mode: 'letterbox' | 'keepsakes';
  contactState?: EnvelopeContactState;
  onOpen?: (id: string) => void;
  isNew?: boolean;
  rubberTextOverride?: string;
  statusTextOverride?: string;
  interactive?: boolean;
  showStackEdge?: boolean;
}) {
  const originHidden = isOriginHidden(letter);
  const destHidden = isDestinationHidden(letter);
  const origin = getCityById(letter.senderCity);
  const dest = getCityById(letter.recipientCity);
  const waxCol = letter.waxColor || '#7A1F1F';
  const isOpened = mode === 'keepsakes' || Boolean(letter.opened);
  const isIncoming = letter.direction === 'incoming';
  const initials =
    letter.senderType === 'ANONYMOUS' && isDefaultAnonymousSenderName(letter.senderName)
      ? 'AN'
      : getInitials(letter.senderName);
  const postmarkDate = format1886ShortDate(letter.arrivesAtMs);

  const theme = pickPostcardVariant(letter, mode);
  const isExpressLetter = letter.postage.toLowerCase().includes('express');
  const rubberText =
    rubberTextOverride ??
    (mode === 'keepsakes'
      ? 'KEEPSAKE'
      : isExpressLetter
        ? 'EXPRESS'
        : isOpened
          ? theme.rubberStamp
          : 'SEALED');

  const primaryName = isIncoming ? letter.senderName : letter.recipientName;
  const directionLabel = isIncoming ? 'From' : 'To';
  const originShort = origin.name.split(' (')[0];
  const destShort = dest.name.split(' (')[0];
  const postmarkCity = originHidden
    ? 'PRIVATE'
    : originShort.split(' ')[0].slice(0, 8);
  const postmarkShortDate = postmarkDate.replace(/\s+(\d{4})$/, '');
  const postmarkTiltDeg = getPostmarkTiltDeg(letter.id);

  const paperMeta = PAPER_MAP[letter.paper];
  const inkHex = INK_MAP[letter.ink]?.hex ?? '#2B1F17';
  const letterFont = (FONT_MAP[letter.font] ?? FONT_MAP['font-literary']).cssFamily;
  const frameClass = letter.frame || 'frame-plain';

  const handleActivate = () => {
    if (interactive && onOpen) onOpen(letter.id);
  };

  return (
    <article
      className={`lbe-envelope ${letter.paper} ${frameClass} ${isOpened ? 'is-opened' : 'is-sealed'} ${mode === 'keepsakes' ? 'is-keepsake' : 'is-letterbox'}${showStackEdge ? '' : ' is-stack-flat'}${isNew ? ' dakbaksho-card-enter' : ''}`}
      style={
        {
          '--letter-font': letterFont,
          '--lbe-ink-color': inkHex,
          '--lbe-paper-bg': paperMeta?.bgHex ?? '#F5EFE0',
          '--lbe-paper-gaslamp': paperMeta?.gaslampHex ?? '#E6D6B7',
          '--lbe-paper-tex': paperMeta ? `url('${paperMeta.textureUrl}')` : 'none',
          '--pc-postmark-tilt': `${postmarkTiltDeg}deg`,
        } as React.CSSProperties
      }
      tabIndex={interactive ? 0 : undefined}
      role={interactive ? 'button' : undefined}
      onClick={interactive ? handleActivate : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleActivate();
              }
            }
          : undefined
      }
      data-opened={isOpened ? 'true' : 'false'}
      data-pc-theme={theme.id}
    >
      <div className="lbe-surface">
        <svg
          className="lbe-folds"
          viewBox="0 0 440 280"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polygon points="0,0 214,110 0,280" className="lbe-wing" />
          <polygon points="440,0 226,110 440,280" className="lbe-wing" />
          <path d="M 0,280 L 194,102 Q 220,90 246,102 L 440,280 Z" className="lbe-pocket" />
          <path d="M 0,0 L 440,0 L 238,104 Q 220,116 202,104 Z" className="lbe-flap" />
          <line x1="0" y1="0" x2="214" y2="110" className="lbe-seam" />
          <line x1="440" y1="0" x2="226" y2="110" className="lbe-seam" />
          <path d="M 0,280 L 194,102 Q 220,90 246,102 L 440,280" className="lbe-seam" />
          <path d="M 0,0 L 202,104 Q 220,116 238,104 L 440,0" className="lbe-flap-seam" />
        </svg>

        <div className="lbe-flap-header">
          <div className="lbe-brand-col">
            <div className="lbe-header-row">
              <PostcardEmblem emblem={theme.emblem} />
              <span className="lbe-wordmark">{theme.headerLabel}</span>
            </div>
            <span
              className={`pc-rubber-stamp lbe-rubber-stamp tone-${theme.stampTone}${
                rubberText === 'APPROVED' ? ' is-round' : ''
              }`}
            >
              {rubberText}
            </span>
          </div>

          <div className="lbe-postage-col">
            <PostcardCancelWaves />
            <div className="postmark-circle lbe-postmark">
              <span>{postmarkCity}</span>
              <span>{postmarkShortDate}</span>
            </div>
            <div className="lbe-stamp-slot">
              <StampSvg stampId={letter.stamp} size={34} />
            </div>
          </div>
        </div>

        <div className="lbe-seal-band" aria-hidden="true">
          {isOpened ? (
            <div className="lbe-wax-halves">
              <div className="lbe-wax-half lbe-wax-half-left">
                <WaxSealSvg sealId={letter.seal} initials={initials} size={42} color={waxCol} />
              </div>
              <div className="lbe-wax-half lbe-wax-half-right">
                <WaxSealSvg sealId={letter.seal} initials={initials} size={42} color={waxCol} />
              </div>
            </div>
          ) : (
            <div className="lbe-wax-intact">
              <WaxSealSvg sealId={letter.seal} initials={initials} size={44} color={waxCol} />
            </div>
          )}
        </div>

        <div className="lbe-pocket-body">
          <div className="lbe-eyebrow-row">
            <span className="lbe-direction">{directionLabel}</span>
            <span className="lbe-meta-sep" aria-hidden="true">·</span>
            <span className="lbe-carrier">{letter.carrier}</span>
            {letter.attachedTrack ? (
              <span
                className="env-music-pill lbe-music-pill"
                title={`Attached song: ${letter.attachedTrack.title} — ${letter.attachedTrack.artist}`}
                aria-label={`Includes song ${letter.attachedTrack.title}`}
              >
                ♪
              </span>
            ) : null}
            {isIncoming && (contactState === 'connected' || contactState === 'pending') ? (
              <span
                className={`env-contact-pill lbe-contact-pill ${contactState === 'connected' ? 'is-connected' : 'is-pending'}`}
                title={contactState === 'connected' ? 'In contacts' : 'Contact request sent'}
                aria-label={contactState === 'connected' ? 'In contacts' : 'Contact request sent'}
                role="img"
              >
                {contactState === 'connected' ? (
                  <ContactCheckIcon className="env-contact-ico" />
                ) : (
                  <ContactPendingIcon className="env-contact-ico" />
                )}
              </span>
            ) : null}
          </div>

          <h3 className="lbe-primary-name">{primaryName}</h3>

          <div className="lbe-route">
            {originHidden && destHidden
              ? 'Origin hidden → Private destination'
              : originHidden
                ? `Origin hidden → ${destShort}`
                : destHidden
                  ? `${originShort} → Private destination`
                  : `${originShort} → ${destShort} · ${letter.distanceKm.toLocaleString()} km`}
          </div>
        </div>

        <div className="lbe-footer">
          <span className={`lbe-status${isOpened ? ' is-opened' : ' is-sealed'}`}>
            {!isOpened ? (
              <span
                className="lbe-status-dot"
                style={{ backgroundColor: waxCol }}
                aria-hidden="true"
              />
            ) : null}
            {statusTextOverride ??
              (mode === 'keepsakes'
                ? 'In Keepsakes'
                : isOpened
                  ? 'Opened · Read again'
                  : 'Break seal & open')}
          </span>
          <span className="lbe-duration">
            {mode === 'keepsakes'
              ? format1886ShortDate(letter.sentAtMs)
              : formatDurationMs(letter.arrivesAtMs - letter.sentAtMs)}
          </span>
        </div>

        <div className={`lbe-frame-overlay ${frameClass}`} aria-hidden="true" />
      </div>
    </article>
  );
});
