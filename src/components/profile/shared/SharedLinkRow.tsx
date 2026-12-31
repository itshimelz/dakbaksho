'use client';

import React from 'react';
import {
  CheckIcon,
  ClockIcon,
  CopyIcon,
  ShareIcon,
} from '@/components/icons/PostalIcons';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { Button } from '@/components/ui/primitives';
import { PAPER_MAP } from '@/lib/constants/stationery';
import type { SharedLinkListItem, SharedLinkStatus } from '@/lib/postal/shared-link-types';
import { formatCountdownParts } from '@/lib/postal/shared-link-utils';
import { getInitials } from '@/lib/postal/transit';

const STATUS_LABELS: Record<SharedLinkStatus, string> = {
  LOCKED: 'Locked',
  SEALED: 'Sealed',
  OPENED: 'Opened',
  REPLIED: 'Replied',
  FROZEN: 'Paused',
  REVOKED: 'Revoked',
};

function formatShortTimestamp(ms: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export interface SharedLinkRowProps {
  item: SharedLinkListItem;
  index?: number;
  nowMs: number;
  copied: boolean;
  revoking: boolean;
  unfreezing?: boolean;
  onPreview: (item: SharedLinkListItem) => void;
  onCopy: (item: SharedLinkListItem) => void;
  onShare: (item: SharedLinkListItem) => void;
  onUnfreeze?: (item: SharedLinkListItem) => void;
  onRequestRevoke: (item: SharedLinkListItem) => void;
}

export function SharedLinkRow({
  item,
  index = 0,
  nowMs,
  copied,
  revoking,
  unfreezing = false,
  onPreview,
  onCopy,
  onShare,
  onUnfreeze,
  onRequestRevoke,
}: SharedLinkRowProps) {
  const isLockedNow =
    item.status === 'LOCKED' &&
    typeof item.unlockAtMs === 'number' &&
    item.unlockAtMs > nowMs;
  const effectiveStatus: SharedLinkStatus =
    item.status === 'LOCKED' && !isLockedNow ? 'SEALED' : item.status;
  const remaining =
    isLockedNow && typeof item.unlockAtMs === 'number'
      ? formatCountdownParts(item.unlockAtMs - nowMs).compact
      : null;

  const targetLabel = item.recipientLabel
    ? item.recipientLabel
    : item.salutation || 'sealed letter';

  const paperMeta = PAPER_MAP[item.stationery.paper];
  const frameClass = item.stationery.frame || 'frame-classic';
  const sealInitials = getInitials(item.senderDisplayName || 'Dakbaksho');
  const isOpenedOrReplied =
    effectiveStatus === 'OPENED' || effectiveStatus === 'REPLIED';
  const isPublic = item.accessMode === 'PUBLIC';
  const activityParts: string[] = [];
  if (item.openCount > 0) activityParts.push(`${item.openCount}×`);
  if (!isPublic && item.replyCount > 0) {
    activityParts.push(`${item.replyCount} ${item.replyCount === 1 ? 'reply' : 'replies'}`);
  }

  return (
    <article
      className={`shared-link-ledger-row${effectiveStatus === 'REVOKED' ? ' is-revoked' : ''}`}
      style={{ '--row-idx': Math.min(index, 6) } as React.CSSProperties}
    >
      <div className="shared-link-row-main">
        <button
          type="button"
          className={`shared-link-mini-env ${frameClass} ${item.stationery.paper}${isOpenedOrReplied ? ' is-opened' : ''}${effectiveStatus === 'LOCKED' ? ' is-locked' : ''}`}
          style={
            {
              '--swatch-bg': paperMeta?.bgHex ?? '#F5EFE0',
              '--swatch-gaslamp-bg': paperMeta?.gaslampHex ?? '#E6D6B7',
              '--swatch-tex': paperMeta ? `url('${paperMeta.textureUrl}')` : 'none',
            } as React.CSSProperties
          }
          aria-label={`View letter for ${targetLabel}`}
          onClick={() => onPreview(item)}
        >
          <svg
            className="mini-env-folds"
            viewBox="0 0 80 54"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <polygon points="0,0 32,27 0,54" className="mini-env-wing" />
            <polygon points="80,0 48,27 80,54" className="mini-env-wing" />
            <path d="M0,54 L34,28 Q40,24 46,28 L80,54 Z" className="mini-env-pocket" />
            <line x1="0" y1="0" x2="32" y2="27" className="mini-env-seam" />
            <line x1="80" y1="0" x2="48" y2="27" className="mini-env-seam" />
            <path d="M0,54 L34,28 Q40,24 46,28 L80,54" className="mini-env-seam" />
            {isOpenedOrReplied ? (
              <path
                d="M0,0 L80,0 L80,10 L69,13 L58,9 L47,13 L36,9 L24,13 L12,9 L0,12 Z"
                className="mini-env-rip"
              />
            ) : (
              <>
                <path
                  d="M0,0 L80,0 L45,27 Q40,31 35,27 Z"
                  className="mini-env-flap"
                />
                <path
                  d="M0,0 L35,27 Q40,31 45,27 L80,0"
                  className="mini-env-flap-seam"
                />
              </>
            )}
          </svg>
          <span
            className={`mini-env-seal${isOpenedOrReplied ? ' is-broken' : ''}`}
            aria-hidden="true"
          >
            <WaxSealSvg
              sealId={item.stationery.seal}
              initials={sealInitials}
              size={22}
              color={item.stationery.waxColor || '#7A1F1F'}
            />
          </span>
        </button>

        <div className="shared-link-row-info">
          <div className="shared-link-row-head">
            <strong className="shared-link-row-title">
              {item.recipientLabel ? `For ${item.recipientLabel}` : item.salutation || 'Sealed Letter'}
            </strong>
            <span className={`shared-link-status-badge status-${effectiveStatus}`}>
              {effectiveStatus === 'LOCKED' ? <ClockIcon className="btn-svg-ico btn-ico-xs" /> : null}
              <span>
                {effectiveStatus === 'LOCKED' && remaining
                  ? `${STATUS_LABELS.LOCKED} · ${remaining}`
                  : STATUS_LABELS[effectiveStatus]}
              </span>
            </span>
            {isPublic ? (
              <span className="shared-link-status-badge status-OPENED">Public</span>
            ) : null}
          </div>
          <div className="shared-link-row-meta">
            <span className="shared-link-meta-date">{formatShortTimestamp(item.sentAtMs)}</span>
            {activityParts.length > 0 ? (
              <span className="shared-link-meta-sub">{activityParts.join(' · ')}</span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="shared-link-row-end">
        <div className="shared-link-row-stamp" aria-hidden="true">
          <StampSvg stampId={item.stationery.stamp} size={34} />
        </div>

        <div className="shared-link-row-actions">
          <Button
            variant="secondary"
            size="sm"
            className="shared-links-ctrl-btn"
            aria-label={`View letter for ${targetLabel}`}
            onClick={() => onPreview(item)}
          >
            View
          </Button>
          {effectiveStatus === 'FROZEN' && onUnfreeze ? (
            <Button
              variant="primary"
              size="sm"
              className="shared-links-ctrl-btn"
              disabled={unfreezing}
              aria-label={`Resume link for ${targetLabel}`}
              onClick={() => onUnfreeze(item)}
            >
              {unfreezing ? 'Resuming…' : 'Resume'}
            </Button>
          ) : null}
          {effectiveStatus !== 'REVOKED' ? (
            <>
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
                {copied ? 'Copied' : 'Copy'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="shared-links-ctrl-btn"
                aria-label={`Share link for ${targetLabel}`}
                leftIcon={<ShareIcon className="btn-svg-ico btn-ico-sm" />}
                onClick={() => onShare(item)}
              >
                Share
              </Button>
              <button
                type="button"
                className="shared-link-revoke-btn"
                aria-label={`Revoke link for ${targetLabel}`}
                disabled={revoking}
                onClick={() => onRequestRevoke(item)}
              >
                {revoking ? 'Revoking…' : 'Revoke'}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </article>
  );
}
