'use client';

import React, { useId, useMemo, useState } from 'react';
import { ChevronDownIcon, ClockIcon, MusicNoteIcon } from '@/components/icons/PostalIcons';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { getCityById } from '@/lib/constants/cities';
import {
  FONT_MAP,
  FRAME_MAP,
  INK_MAP,
  PAPER_MAP,
  SEAL_MAP,
  WAX_COLORS,
} from '@/lib/constants/stationery';
import type { SharedLinkListItem, SharedLinkStatus } from '@/lib/postal/shared-link-types';
import { formatCountdownParts } from '@/lib/postal/shared-link-utils';
import { getInitials } from '@/lib/postal/transit';
import { getStampById } from '@/lib/stamps';

const STATUS_LABELS: Record<SharedLinkStatus, string> = {
  LOCKED: 'Locked',
  SEALED: 'Sealed',
  OPENED: 'Opened',
  REPLIED: 'Replied',
  FROZEN: 'Paused',
  REVOKED: 'Revoked',
};

type ActivityTone = 'neutral' | 'amber' | 'crimson' | 'emerald' | 'blue' | 'muted';
type ActivityState = 'done' | 'active' | 'waiting';

interface ActivityEvent {
  id: string;
  label: string;
  badge?: string;
  meta?: string;
  tone: ActivityTone;
  state: ActivityState;
}

function formatLedgerDateTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

function formatElapsedCompact(rawMs: number): string {
  const totalSec = Math.max(0, Math.floor(rawMs / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const totalMin = Math.floor(totalSec / 60);
  const remSec = totalSec % 60;
  if (totalMin < 60) {
    return remSec > 0 ? `${totalMin}m ${remSec}s` : `${totalMin}m`;
  }
  const totalHr = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  if (totalHr < 24) {
    return remMin > 0 ? `${totalHr}h ${remMin}m` : `${totalHr}h`;
  }
  const days = Math.floor(totalHr / 24);
  const remHr = totalHr % 24;
  return remHr > 0 ? `${days}d ${remHr}h` : `${days}d`;
}

function resolveWaxColorLabel(hex: string): string {
  const normalized = hex.trim().toLowerCase();
  const match = WAX_COLORS.find((w) => w.id.toLowerCase() === normalized);
  return match ? match.label : hex.toUpperCase();
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function formatOpenInsightLocation(
  city: string | null,
  countryCode: string | null,
  deviceType: string
): string {
  const locationParts = [city, countryCode].filter(Boolean);
  const deviceLabel =
    deviceType === 'mobile'
      ? 'Mobile'
      : deviceType === 'tablet'
        ? 'Tablet'
        : deviceType === 'desktop'
          ? 'Desktop'
          : 'Device';
  return locationParts.length > 0
    ? `${locationParts.join(', ')} · ${deviceLabel}`
    : deviceLabel;
}

function buildActivityEvents(
  item: SharedLinkListItem,
  cityName: string,
  nowMs: number,
  isLockedNow: boolean
): ActivityEvent[] {
  const sealedMeta = item.senderPoBoxCode
    ? `${formatLedgerDateTime(item.sentAtMs)} · ${cityName} · ${item.senderPoBoxCode}`
    : `${formatLedgerDateTime(item.sentAtMs)} · ${cityName}`;

  const events: ActivityEvent[] = [
    {
      id: 'sealed',
      label: 'Sealed',
      meta: sealedMeta,
      tone: 'neutral',
      state: 'done',
    },
  ];

  if (typeof item.unlockAtMs === 'number') {
    if (isLockedNow && item.revokedAtMs === null) {
      events.push({
        id: 'hold',
        label: 'Hold until',
        badge: formatCountdownParts(item.unlockAtMs - nowMs).compact,
        meta: formatLedgerDateTime(item.unlockAtMs),
        tone: 'amber',
        state: 'active',
      });
    } else {
      events.push({
        id: 'released',
        label: 'Seal released',
        meta: formatLedgerDateTime(item.unlockAtMs),
        tone: 'amber',
        state: 'done',
      });
    }
  }

  if (typeof item.openedAtMs === 'number') {
    const referenceMs =
      typeof item.unlockAtMs === 'number' && item.unlockAtMs <= item.openedAtMs
        ? item.unlockAtMs
        : item.sentAtMs;
    events.push({
      id: 'opened',
      label: 'First opened',
      badge: `+${formatElapsedCompact(item.openedAtMs - referenceMs)}`,
      meta: formatLedgerDateTime(item.openedAtMs),
      tone: 'emerald',
      state: 'done',
    });
  }

  if (item.openCount > 1) {
    const extraViews = item.openCount - 1;
    events.push({
      id: 'reopened',
      label: 'Re-opened',
      badge: `+${extraViews} ${extraViews === 1 ? 'view' : 'views'}`,
      meta: `${item.openCount} total`,
      tone: 'emerald',
      state: 'done',
    });
  }

  if (item.replyCount > 0) {
    events.push({
      id: 'replied',
      label: item.replyCount === 1 ? 'Reply dispatched' : 'Replies dispatched',
      badge: `${item.replyCount} ${item.replyCount === 1 ? 'reply' : 'replies'}`,
      meta:
        typeof item.latestReplyAtMs === 'number'
          ? formatLedgerDateTime(item.latestReplyAtMs)
          : undefined,
      tone: 'blue',
      state: 'done',
    });
  }

  if (typeof item.revokedAtMs === 'number') {
    events.push({
      id: 'revoked',
      label: 'Revoked',
      meta: formatLedgerDateTime(item.revokedAtMs),
      tone: 'muted',
      state: 'done',
    });
  } else if (item.openedAtMs === null && !isLockedNow) {
    events.push({
      id: 'awaiting',
      label: 'Awaiting open',
      badge: formatElapsedCompact(nowMs - (item.unlockAtMs ?? item.sentAtMs)),
      tone: 'crimson',
      state: 'waiting',
    });
  }

  return events;
}

export interface SharedLinkDetailsPanelProps {
  item: SharedLinkListItem;
  nowMs: number;
}

export function SharedLinkDetailsPanel({ item, nowMs }: SharedLinkDetailsPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();

  const isLockedNow =
    item.status === 'LOCKED' &&
    typeof item.unlockAtMs === 'number' &&
    item.unlockAtMs > nowMs;
  const effectiveStatus: SharedLinkStatus =
    item.status === 'LOCKED' && !isLockedNow ? 'SEALED' : item.status;

  const cityName = getCityById(item.senderCitySlug)?.name || item.senderCitySlug;
  const paperMeta = PAPER_MAP[item.stationery.paper];
  const frameMeta = FRAME_MAP[item.stationery.frame];
  const inkMeta = INK_MAP[item.stationery.ink];
  const fontMeta = FONT_MAP[item.stationery.font];
  const sealMeta = SEAL_MAP[item.stationery.seal];
  const stampMeta = getStampById(item.stationery.stamp);
  const waxHex = item.stationery.waxColor || '#7A1F1F';
  const waxLabel = resolveWaxColorLabel(waxHex);
  const wordCount = useMemo(() => countWords(item.bodyText || ''), [item.bodyText]);
  const sealInitials = getInitials(item.senderDisplayName || 'Dakbaksho');

  const timingMetric = useMemo(() => {
    if (typeof item.openedAtMs === 'number') {
      const refMs =
        typeof item.unlockAtMs === 'number' && item.unlockAtMs <= item.openedAtMs
          ? item.unlockAtMs
          : item.sentAtMs;
      return {
        label: 'To open',
        value: formatElapsedCompact(item.openedAtMs - refMs),
      };
    }
    if (isLockedNow && typeof item.unlockAtMs === 'number') {
      return {
        label: 'Opens in',
        value: formatCountdownParts(item.unlockAtMs - nowMs).compact,
      };
    }
    if (typeof item.revokedAtMs === 'number') {
      return {
        label: 'Span',
        value: formatElapsedCompact(item.revokedAtMs - item.sentAtMs),
      };
    }
    const baseMs = typeof item.unlockAtMs === 'number' ? item.unlockAtMs : item.sentAtMs;
    return {
      label: 'Age',
      value: formatElapsedCompact(nowMs - baseMs),
    };
  }, [item.openedAtMs, item.unlockAtMs, item.sentAtMs, item.revokedAtMs, isLockedNow, nowMs]);

  const events = useMemo(
    () => buildActivityEvents(item, cityName, nowMs, isLockedNow),
    [item, cityName, nowMs, isLockedNow]
  );

  const attachedTrack = item.stationery.attachedTrack ?? null;

  return (
    <div className={`shared-detail-accordion${expanded ? ' is-open' : ''}`}>
      <button
        type="button"
        className="shared-detail-toggle"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <div className="shared-detail-toggle-summary">
          <span className={`shared-link-status-badge status-${effectiveStatus}`}>
            {effectiveStatus === 'LOCKED' ? <ClockIcon className="btn-svg-ico btn-ico-xs" /> : null}
            <span>{STATUS_LABELS[effectiveStatus]}</span>
          </span>
          <span className="shared-detail-toggle-metrics">
            <span>{`${item.openCount} ${item.openCount === 1 ? 'open' : 'opens'}`}</span>
            <span className="shared-links-dot" aria-hidden="true">·</span>
            <span>
              {item.accessMode === 'PUBLIC'
                ? 'Public · No replies'
                : `${item.replyCount} ${item.replyCount === 1 ? 'reply' : 'replies'}`}
            </span>
            <span className="shared-links-dot" aria-hidden="true">·</span>
            <span>{timingMetric.value}</span>
          </span>
        </div>
        <span className="shared-detail-toggle-cta">
          <span>{expanded ? 'Hide' : 'Stats'}</span>
          <ChevronDownIcon className="btn-svg-ico btn-ico-sm shared-detail-chevron" />
        </span>
      </button>

      <div id={panelId} className="shared-detail-collapse" aria-hidden={!expanded}>
        <div className="shared-detail-collapse-inner">
          <div className="shared-detail-metrics-strip" role="region" aria-label="Sealed link statistics">
            <div className="shared-detail-stat">
              <span className="shared-detail-stat-label">Opens</span>
              <strong className="shared-detail-stat-value">
                {typeof item.uniqueOpenCount === 'number' && item.uniqueOpenCount > 0 && item.uniqueOpenCount !== item.openCount
                  ? `${item.openCount} (${item.uniqueOpenCount}u)`
                  : item.openCount}
              </strong>
            </div>
            <div className="shared-detail-stat">
              <span className="shared-detail-stat-label">
                {item.accessMode === 'PUBLIC' ? 'Access' : 'Replies'}
              </span>
              <strong className="shared-detail-stat-value">
                {item.accessMode === 'PUBLIC' ? 'Public' : item.replyCount}
              </strong>
            </div>
            <div className="shared-detail-stat">
              <span className="shared-detail-stat-label">{timingMetric.label}</span>
              <strong className="shared-detail-stat-value is-mono">{timingMetric.value}</strong>
            </div>
            <div className="shared-detail-stat">
              <span className="shared-detail-stat-label">Length</span>
              <strong className="shared-detail-stat-value is-mono">{`${wordCount}w`}</strong>
            </div>
          </div>

          <div className="shared-detail-grid">
            <section className="shared-detail-card" aria-label="Receiver activity timeline">
              <div className="shared-detail-card-head">
                <span className="shared-detail-card-title">Activity</span>
                <span className="shared-detail-card-meta">
                  {`${events.length} ${events.length === 1 ? 'entry' : 'entries'}`}
                </span>
              </div>

              <ol className="shared-activity-timeline">
                {events.map((ev, idx) => (
                  <li
                    key={ev.id}
                    className={`shared-activity-item tone-${ev.tone} state-${ev.state}`}
                    style={{ '--ev-idx': idx } as React.CSSProperties}
                  >
                    <span className="shared-activity-dot" aria-hidden="true" />
                    <div className="shared-activity-copy">
                      <div className="shared-activity-row">
                        <span className="shared-activity-label">{ev.label}</span>
                        {ev.badge ? (
                          <span className={`shared-activity-pill tone-${ev.tone}`}>{ev.badge}</span>
                        ) : null}
                      </div>
                      {ev.meta ? (
                        <span className="shared-activity-time">{ev.meta}</span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>

              {item.recentOpens && item.recentOpens.length > 0 ? (
                <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(128, 112, 92, 0.2)' }}>
                  <div className="shared-detail-card-head" style={{ marginBottom: 6 }}>
                    <span className="shared-detail-card-title">Open Insights</span>
                    <span className="shared-detail-card-meta">
                      {`${item.uniqueOpenCount ?? 1} unique`}
                    </span>
                  </div>
                  <ol className="shared-activity-timeline">
                    {item.recentOpens.slice(0, 5).map((openEv, idx) => (
                      <li
                        key={`${openEv.openedAtMs}-${idx}`}
                        className="shared-activity-item tone-emerald state-done"
                      >
                        <span className="shared-activity-dot" aria-hidden="true" />
                        <div className="shared-activity-copy">
                          <div className="shared-activity-row">
                            <span className="shared-activity-label">
                              {formatOpenInsightLocation(
                                openEv.city,
                                openEv.countryCode,
                                openEv.deviceType
                              )}
                            </span>
                            {openEv.isFirstOpen ? (
                              <span className="shared-activity-pill tone-emerald">First</span>
                            ) : null}
                          </div>
                          <span className="shared-activity-time">
                            {formatLedgerDateTime(openEv.openedAtMs)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
            </section>

            <section className="shared-detail-card" aria-label="Envelope details">
              <div className="shared-detail-card-head">
                <span className="shared-detail-card-title">Envelope</span>
              </div>

              <dl className="shared-spec-list">
                <div className="shared-spec-row">
                  <dt>Paper</dt>
                  <dd>
                    <span
                      className="shared-spec-paper-chip"
                      style={
                        {
                          '--chip-bg': paperMeta?.bgHex ?? '#F5EFE0',
                          '--chip-gaslamp-bg': paperMeta?.gaslampHex ?? '#E6D6B7',
                          '--chip-tex': paperMeta ? `url('${paperMeta.textureUrl}')` : 'none',
                        } as React.CSSProperties
                      }
                      aria-hidden="true"
                    />
                    <span>{paperMeta?.label ?? item.stationery.paper}</span>
                  </dd>
                </div>

                <div className="shared-spec-row">
                  <dt>Border</dt>
                  <dd>
                    <span>{frameMeta?.label ?? item.stationery.frame}</span>
                  </dd>
                </div>

                <div className="shared-spec-row">
                  <dt>Ink</dt>
                  <dd>
                    <span
                      className="shared-spec-color-dot"
                      style={{ backgroundColor: inkMeta?.hex ?? '#2B1F17' }}
                      aria-hidden="true"
                    />
                    <span>{inkMeta?.label ?? item.stationery.ink}</span>
                  </dd>
                </div>

                <div className="shared-spec-row">
                  <dt>Type</dt>
                  <dd>
                    <span>{fontMeta?.label ?? item.stationery.font}</span>
                  </dd>
                </div>

                <div className="shared-spec-row">
                  <dt>Stamp</dt>
                  <dd>
                    <span className="shared-spec-stamp-mini" aria-hidden="true">
                      <StampSvg stampId={item.stationery.stamp} size={16} />
                    </span>
                    <span>{stampMeta.label}</span>
                  </dd>
                </div>

                <div className="shared-spec-row">
                  <dt>Seal</dt>
                  <dd>
                    <span className="shared-spec-seal-mini" aria-hidden="true">
                      <WaxSealSvg
                        sealId={item.stationery.seal}
                        initials={sealInitials}
                        size={15}
                        color={waxHex}
                      />
                    </span>
                    <span>{`${sealMeta?.label ?? item.stationery.seal} · ${waxLabel}`}</span>
                  </dd>
                </div>

                {attachedTrack ? (
                  <div className="shared-spec-row">
                    <dt>Music</dt>
                    <dd>
                      <MusicNoteIcon className="btn-svg-ico btn-ico-xs" />
                      <span className="shared-spec-ellipsis">{attachedTrack.title}</span>
                    </dd>
                  </div>
                ) : null}
              </dl>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
