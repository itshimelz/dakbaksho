'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { AdminOverviewStats } from '@/lib/admin/stats';
import {
  useAdminDbHealthQuery,
  useAdminOverviewQuery,
  useAdminRefreshActions,
  type AdminPollIntervalMs,
} from '@/lib/admin/use-admin-queries';
import { RefreshIcon } from '@/components/icons/PostalIcons';
import { AdminCopyValue } from './AdminCopyValue';
import { AdminDataTable, type AdminColumnDef } from './AdminDataTable';
import { AdminInfoTip, AdminTooltip } from './AdminTooltip';
import { AdminSealedQuotaCard } from './AdminSealedQuotaCard';

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

function formatPct(part: number, total: number): string {
  if (total <= 0) return '0%';
  return `${Math.round((part / total) * 100)}%`;
}

function formatShortDay(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[1]}/${parts[2]}`;
}

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatCityLabel(slug: string): string {
  return slug
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatCarrierLabel(mode: string): string {
  return mode
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const POLL_OPTIONS: ReadonlyArray<{ label: string; ms: AdminPollIntervalMs }> = [
  { label: 'Live 15s', ms: 15_000 },
  { label: '30s', ms: 30_000 },
  { label: '60s', ms: 60_000 },
  { label: 'Paused', ms: 0 },
];

export function AdminOverviewClient({
  initialStats,
  canViewHealth,
}: {
  initialStats: AdminOverviewStats;
  canViewHealth: boolean;
}) {
  const [pollMs, setPollMs] = useState<AdminPollIntervalMs>(30_000);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(
    Math.max(0, initialStats.dailyActivity.length - 1)
  );

  const {
    data: stats = initialStats,
    isFetching,
    error,
  } = useAdminOverviewQuery({
    initialData: initialStats,
    pollIntervalMs: pollMs,
  });

  const { data: liveDbHealth } = useAdminDbHealthQuery({
    pollIntervalMs: pollMs,
    enabled: canViewHealth,
  });

  const { refreshOverview, refreshDbHealth } = useAdminRefreshActions();

  async function handleRefresh() {
    setManualRefreshing(true);
    setManualError(null);
    try {
      await Promise.all([
        refreshOverview(),
        canViewHealth ? refreshDbHealth().catch(() => null) : Promise.resolve(null),
      ]);
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Unable to refresh overview stats.');
    } finally {
      setManualRefreshing(false);
    }
  }

  const displayError =
    manualError ?? (error instanceof Error ? error.message : null);

  const { maxDailyLetters, maxDailyUsers, maxHourlyLetters, maxCarrierCount } = useMemo(
    () => ({
      maxDailyLetters: Math.max(1, ...stats.dailyActivity.map((d) => d.lettersSent)),
      maxDailyUsers: Math.max(1, ...stats.dailyActivity.map((d) => d.newUsers)),
      maxHourlyLetters: Math.max(1, ...stats.hourlyPulse.map((h) => h.lettersSent)),
      maxCarrierCount: Math.max(1, ...stats.carriers.map((c) => c.count)),
    }),
    [stats.dailyActivity, stats.hourlyPulse, stats.carriers]
  );

  const selectedDay =
    stats.dailyActivity[selectedDayIdx] ?? stats.dailyActivity[stats.dailyActivity.length - 1];

  const pipelineRows = useMemo(
    () => [
      {
        label: 'In Transit / Queued',
        value: stats.mail.inTransit,
        tone: 'ochre',
        tip: 'Letters currently travelling between post offices.',
      },
      {
        label: 'Waiting at Postbox',
        value: stats.mail.waitingPickup,
        tone: 'crimson',
        tip: 'Arrived letters awaiting collection by the recipient.',
      },
      {
        label: 'Collected & Opened',
        value: stats.mail.opened,
        tone: 'pine',
        tip: 'Letters collected from the postbox or opened.',
      },
      {
        label: 'Keepsake Archive',
        value: stats.mail.archived,
        tone: '',
        tip: 'Letters saved to a correspondent’s permanent keepsake archive.',
      },
      {
        label: 'Pending Claim (Email)',
        value: stats.mail.pendingClaim,
        tone: 'ochre',
        tip: 'Letters sent to an email address not yet registered on Dakbaksho.',
      },
      {
        label: 'Quarantined / Recalled',
        value: stats.mail.quarantined + stats.mail.recalled,
        tone: 'crimson',
        tip: `${formatNumber(stats.mail.quarantined)} quarantined (blocked/policy) · ${formatNumber(stats.mail.recalled)} recalled within 5m.`,
      },
    ],
    [stats.mail]
  );
  const pipelineMax = useMemo(
    () => Math.max(1, ...pipelineRows.map((row) => row.value)),
    [pipelineRows]
  );

  const recentUserColumns = useMemo<AdminColumnDef<AdminOverviewStats['recentUsers'][number]>[]>(
    () => [
      {
        id: 'name',
        accessorFn: (row) => row.name,
        header: 'Name',
        cell: ({ row }) => row.original.name,
      },
      {
        id: 'poBoxCode',
        accessorFn: (row) => row.poBoxCode,
        header: 'PO Box / Handle',
        cell: ({ row }) => (
          <span className="admin-copy-pair admin-mono admin-nowrap">
            <AdminCopyValue value={row.original.poBoxCode} label="PO Box" />
            {row.original.handle && (
              <>
                <span className="admin-copy-sep" aria-hidden="true">·</span>
                <AdminCopyValue value={`@${row.original.handle}`} label="handle" />
              </>
            )}
          </span>
        ),
      },
      {
        id: 'homeCitySlug',
        accessorFn: (row) => row.homeCitySlug,
        header: 'Hub',
        cell: ({ row }) => (
          <span className="admin-nowrap">{formatCityLabel(row.original.homeCitySlug)}</span>
        ),
      },
      {
        id: 'e2eeEnabled',
        accessorFn: (row) => (row.e2eeEnabled ? 1 : 0),
        header: 'Vault',
        cell: ({ row }) => (
          <span className={`admin-tag${row.original.e2eeEnabled ? ' secure' : ''}`}>
            {row.original.e2eeEnabled ? 'E2EE' : 'Standard'}
          </span>
        ),
      },
      {
        id: 'mail',
        accessorFn: (row) => row.sentCount + row.receivedCount,
        header: 'Sent / Recv',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            {formatNumber(row.original.sentCount)} / {formatNumber(row.original.receivedCount)}
          </span>
        ),
      },
      {
        id: 'createdAt',
        accessorFn: (row) => row.createdAt,
        header: 'Joined',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{formatDateTime(row.original.createdAt)}</span>
        ),
      },
    ],
    []
  );

  const dbStatusLabel = liveDbHealth
    ? `${liveDbHealth.status} · ${liveDbHealth.latencyMs}ms`
    : stats.system.dbOk
      ? `HEALTHY · ${stats.system.dbLatencyMs}ms`
      : 'DEGRADED';
  const dbStatusTone = liveDbHealth
    ? liveDbHealth.status.toLowerCase()
    : stats.system.dbOk
      ? 'healthy'
      : 'down';

  return (
    <div>
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">User Activity &amp; Postal Analytics</h1>
        </div>
        <div className="admin-head-actions">
          {canViewHealth ? (
            <Link href="/admin/health" className={`admin-live-pill status-${dbStatusTone}`}>
              <span className={`admin-live-dot${pollMs > 0 ? ' pulsing' : ''}`} />
              DB {dbStatusLabel}
            </Link>
          ) : (
            <span className={`admin-live-pill status-${dbStatusTone}`}>
              <span className={`admin-live-dot${pollMs > 0 ? ' pulsing' : ''}`} />
              {pollMs > 0 ? 'LIVE' : 'PAUSED'}
            </span>
          )}
          <div className="admin-poll-group" role="group" aria-label="Live polling interval">
            {POLL_OPTIONS.map((opt) => (
              <button
                key={opt.ms}
                type="button"
                className={`admin-poll-btn${pollMs === opt.ms ? ' active' : ''}`}
                onClick={() => setPollMs(opt.ms)}
                aria-pressed={pollMs === opt.ms}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <span className="admin-updated-at" aria-live="polite">
            {isFetching ? 'Syncing…' : `Synced ${formatDateTime(stats.generatedAt)}`}
          </span>
          <button
            type="button"
            className={`admin-btn${manualRefreshing ? ' is-fetching' : ''}`}
            onClick={() => void handleRefresh()}
            disabled={manualRefreshing}
            aria-busy={manualRefreshing}
          >
            <RefreshIcon className="admin-btn-ico" />
            <span>{manualRefreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>
      </header>

      {displayError && (
        <div className="admin-alert" role="alert">
          {displayError}
        </div>
      )}

      <section className="admin-kpi-grid" aria-label="Key metrics">
        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Total Correspondents</p>
            <AdminInfoTip
              title="Registered Accounts"
              text={`Total accounts in users table. +${formatNumber(stats.users.new30d)} joined in the last 30 days.`}
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(stats.users.total)}</p>
          <p className="admin-kpi-sub">
            <span className="admin-kpi-delta">+{formatNumber(stats.users.new24h)} (24h)</span>
            <span>+{formatNumber(stats.users.new7d)} (7d)</span>
          </p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Active Users (DAU)</p>
            <AdminInfoTip
              title="Active Correspondents"
              text="Distinct users with an active session update or dispatched letter within the last 24h / 7d."
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(stats.users.activeUsers24h)}</p>
          <p className="admin-kpi-sub">
            <span>{formatNumber(stats.users.activeUsers7d)} WAU</span>
            <span>{formatNumber(stats.users.activeSessions)} live sessions</span>
          </p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Letters Dispatched</p>
            <AdminInfoTip
              title="Non-Recalled Letters"
              text={`All letters excluding recalled drafts. ${formatNumber(stats.mail.replyLetters)} are replies (${stats.engagement.replyRatePct}%).`}
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(stats.mail.totalLetters)}</p>
          <p className="admin-kpi-sub">
            <span className="admin-kpi-delta">+{formatNumber(stats.mail.sent24h)} (24h)</span>
            <span>+{formatNumber(stats.mail.sent7d)} (7d)</span>
          </p>
        </article>

        <article className={`admin-card${stats.mail.overdueInTransit > 0 ? ' is-attention' : ''}`}>
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Active Mail Queue</p>
            <AdminInfoTip
              title="Transit & Pickup Stack"
              text={`Letters currently moving or waiting at a postbox. Overdue awaiting sweeper: ${formatNumber(stats.mail.overdueInTransit)}.`}
            />
          </div>
          <p className="admin-kpi-value">
            {formatNumber(stats.mail.inTransit + stats.mail.waitingPickup)}
          </p>
          <p className="admin-kpi-sub">
            <span>{formatNumber(stats.mail.inTransit)} in transit</span>
            <span>{formatNumber(stats.mail.waitingPickup)} waiting</span>
            {stats.mail.overdueInTransit > 0 && (
              <span className="admin-health-bad">
                {formatNumber(stats.mail.overdueInTransit)} overdue
              </span>
            )}
          </p>
        </article>
      </section>

      <section className="admin-engagement-strip" aria-label="Engagement & adoption metrics">
        <AdminTooltip
          title="DAU / WAU Stickiness"
          text="Share of weekly active users who were also active in the last 24 hours."
          align="left"
        >
          <div className="admin-eng-card">
            <span className="admin-mini-label">DAU / WAU</span>
            <strong className="admin-eng-val">{stats.engagement.dauWauStickinessPct}%</strong>
          </div>
        </AdminTooltip>
        <AdminTooltip
          title="Delivery Completion"
          text="Percentage of dispatched letters that have been collected, opened, or archived as keepsakes."
        >
          <div className="admin-eng-card">
            <span className="admin-mini-label">Opened / Archived</span>
            <strong className="admin-eng-val">{stats.engagement.deliveryCompletionPct}%</strong>
          </div>
        </AdminTooltip>
        <AdminTooltip
          title="Conversation Reply Rate"
          text="Percentage of dispatched letters sent as direct replies to an earlier letter."
        >
          <div className="admin-eng-card">
            <span className="admin-mini-label">Reply Rate</span>
            <strong className="admin-eng-val">{stats.engagement.replyRatePct}%</strong>
          </div>
        </AdminTooltip>
        <AdminTooltip
          title="Contact Acceptance"
          text={`Accepted vs total responded contact requests (${formatNumber(stats.social.acceptedContactRequests)} accepted, ${formatNumber(stats.social.declinedContactRequests)} declined).`}
        >
          <div className="admin-eng-card">
            <span className="admin-mini-label">Contact Accept</span>
            <strong className="admin-eng-val">{stats.engagement.contactAcceptRatePct}%</strong>
          </div>
        </AdminTooltip>
        <AdminTooltip
          title="E2EE Vault Adoption"
          text={`${formatNumber(stats.users.e2eeEnabled)} of ${formatNumber(stats.users.total)} correspondents enabled end-to-end encryption.`}
        >
          <div className="admin-eng-card">
            <span className="admin-mini-label">E2EE Vaults</span>
            <strong className="admin-eng-val">{stats.engagement.e2eeUserAdoptionPct}%</strong>
          </div>
        </AdminTooltip>
        <AdminTooltip
          title="Handle Claim Rate"
          text={`${formatNumber(stats.users.withHandle)} of ${formatNumber(stats.users.total)} users claimed a custom @dakbaksho.org handle.`}
          align="right"
        >
          <div className="admin-eng-card">
            <span className="admin-mini-label">Handles Claimed</span>
            <strong className="admin-eng-val">{stats.engagement.handleClaimRatePct}%</strong>
          </div>
        </AdminTooltip>
      </section>

      <section className="admin-section-grid">
        <article className="admin-card">
          <div className="admin-panel-head">
            <h2 className="admin-panel-title">Last {stats.windowDays} Days (UTC)</h2>
            <div className="admin-chart-legend">
              <span>
                <i className="admin-legend-dot letters" />
                Letters
              </span>
              <span>
                <i className="admin-legend-dot users" />
                Users
              </span>
            </div>
          </div>

          <div className="admin-bars" role="group" aria-label={`Daily activity for the last ${stats.windowDays} days`}>
            {stats.dailyActivity.map((day, idx) => {
              const letterHeight = Math.max(
                day.lettersSent > 0 ? 8 : 2,
                Math.round((day.lettersSent / maxDailyLetters) * 100)
              );
              const userHeight = Math.max(
                day.newUsers > 0 ? 8 : 2,
                Math.round((day.newUsers / maxDailyUsers) * 100)
              );
              const align = idx < 3 ? 'left' : idx > 10 ? 'right' : 'center';
              return (
                <AdminTooltip
                  key={day.date}
                  title={day.date}
                  align={align}
                  rows={[
                    { label: 'Letters', value: formatNumber(day.lettersSent), tone: 'crimson' },
                    { label: 'New Users', value: formatNumber(day.newUsers), tone: 'pine' },
                    { label: 'Anonymous', value: formatNumber(day.anonymousLetters), tone: 'ochre' },
                    { label: 'E2EE', value: formatNumber(day.encryptedLetters), tone: 'muted' },
                  ]}
                >
                  <button
                    type="button"
                    className={`admin-bar-col${idx === selectedDayIdx ? ' selected' : ''}`}
                    onClick={() => setSelectedDayIdx(idx)}
                    onMouseEnter={() => setSelectedDayIdx(idx)}
                    onFocus={() => setSelectedDayIdx(idx)}
                    aria-pressed={idx === selectedDayIdx}
                    aria-label={`${day.date}: ${formatNumber(day.lettersSent)} letters, ${formatNumber(day.newUsers)} new users`}
                  >
                    <span className="admin-bar-pair">
                      <span className="admin-bar letters" style={{ height: `${letterHeight}%` }} />
                      <span className="admin-bar users" style={{ height: `${userHeight}%` }} />
                    </span>
                    <span className="admin-bar-day">{formatShortDay(day.date)}</span>
                  </button>
                </AdminTooltip>
              );
            })}
          </div>

          {selectedDay && (
            <div className="admin-chart-footer">
              <span>
                Day: <strong>{selectedDay.date}</strong>
              </span>
              <span>
                <strong>{formatNumber(selectedDay.lettersSent)}</strong> letters ·{' '}
                <strong>{formatNumber(selectedDay.newUsers)}</strong> signups
              </span>
            </div>
          )}
        </article>

        <article className="admin-card">
          <div className="admin-panel-head">
            <h2 className="admin-panel-title">24-Hour Live Pulse (UTC)</h2>
            <AdminInfoTip
              title="Hourly Traffic"
              text="Letters dispatched and accounts registered in each UTC hour over the last 24 hours."
            />
          </div>

          <div className="admin-pulse-bars" role="group" aria-label="Hourly activity over the last 24 hours">
            {stats.hourlyPulse.map((slot, idx) => {
              const heightPct = Math.max(
                slot.lettersSent > 0 ? 10 : 3,
                Math.round((slot.lettersSent / maxHourlyLetters) * 100)
              );
              const align = idx < 5 ? 'left' : idx > 18 ? 'right' : 'center';
              return (
                <AdminTooltip
                  key={slot.isoHour}
                  title={`${slot.hourLabel} UTC`}
                  align={align}
                  rows={[
                    { label: 'Letters sent', value: formatNumber(slot.lettersSent), tone: 'crimson' },
                    { label: 'New users', value: formatNumber(slot.newUsers), tone: 'pine' },
                  ]}
                >
                  <button
                    type="button"
                    className="admin-pulse-col"
                    aria-label={`${slot.hourLabel} UTC: ${formatNumber(slot.lettersSent)} letters sent, ${formatNumber(slot.newUsers)} new users`}
                  >
                    <span className="admin-pulse-track">
                      <span
                        className={`admin-pulse-fill${slot.lettersSent > 0 ? ' active' : ''}`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </span>
                    <span className="admin-pulse-label">
                      {idx % 6 === 0 || idx === stats.hourlyPulse.length - 1
                        ? slot.hourLabel.slice(0, 2)
                        : ''}
                    </span>
                  </button>
                </AdminTooltip>
              );
            })}
          </div>

          <div className="admin-stat-strip">
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Avg Transit</span>
              <span className="admin-mini-val">{formatNumber(stats.mail.avgTransitHours)}h</span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Avg Distance</span>
              <span className="admin-mini-val">{formatNumber(stats.mail.avgDistanceKm)} km</span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Avg Length</span>
              <span className="admin-mini-val">{formatNumber(stats.mail.avgWordCount)} words</span>
            </div>
          </div>
        </article>
      </section>

      <section className="admin-section-grid">
        <article className="admin-card">
          <div className="admin-panel-head">
            <h2 className="admin-panel-title">Mail Pipeline &amp; Privacy</h2>
            <span className="admin-panel-meta">
              {formatNumber(stats.mail.totalDistanceKm)} km carried
            </span>
          </div>

          <div className="admin-meter-list">
            {pipelineRows.map((row) => {
              const pct = Math.round((row.value / pipelineMax) * 100);
              return (
                <div key={row.label} className="admin-meter-row">
                  <div className="admin-meter-labels">
                    <AdminTooltip title={row.label} text={row.tip} align="left">
                      <span className="admin-tip-trigger">{row.label}</span>
                    </AdminTooltip>
                    <span className="admin-meter-count">{formatNumber(row.value)}</span>
                  </div>
                  <div className="admin-meter-track">
                    <div
                      className={`admin-meter-fill${row.tone ? ` ${row.tone}` : ''}`}
                      style={{ width: `${row.value > 0 ? Math.max(4, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="admin-stat-strip">
            <div className="admin-mini-stat">
              <span className="admin-mini-label">E2EE Mail</span>
              <span className="admin-mini-val">
                {formatPct(stats.mail.encryptedLetters, stats.mail.totalLetters)}
              </span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Anonymous</span>
              <span className="admin-mini-val">
                {formatPct(stats.mail.anonymousLetters, stats.mail.totalLetters)}
              </span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Verified Email</span>
              <span className="admin-mini-val">
                {formatPct(stats.users.verifiedEmail, stats.users.total)}
              </span>
            </div>
          </div>
        </article>

        <article className="admin-card">
          <div className="admin-panel-head">
            <h2 className="admin-panel-title">Carriers, Social &amp; System</h2>
            {canViewHealth ? (
              <Link href="/admin/health" className="admin-inline-link">
                Open DB Audit →
              </Link>
            ) : (
              <span className="admin-panel-meta">Live Snapshot</span>
            )}
          </div>

          <div className="admin-kv-list">
            <div className="admin-kv-row">
              <span className="admin-kv-key">PostgreSQL Status</span>
              <span className={stats.system.dbOk ? 'admin-health-ok' : 'admin-health-bad'}>
                {dbStatusLabel}
              </span>
            </div>
            {liveDbHealth?.cacheHitRatioPct !== undefined && liveDbHealth.cacheHitRatioPct !== null && (
              <div className="admin-kv-row">
                <span className="admin-kv-key">Buffer Cache Hit Ratio</span>
                <span className="admin-kv-val">{liveDbHealth.cacheHitRatioPct}%</span>
              </div>
            )}
            <div className="admin-kv-row">
              <span className="admin-kv-key">Unprocessed Outbox Events</span>
              <span className="admin-kv-val">{formatNumber(stats.system.unprocessedOutbox)}</span>
            </div>
            <div className="admin-kv-row">
              <span className="admin-kv-key">Saved Contacts · Pending Reqs</span>
              <span className="admin-kv-val">
                {formatNumber(stats.social.totalContacts)} ·{' '}
                {formatNumber(stats.social.pendingContactRequests)}
              </span>
            </div>
            <div className="admin-kv-row">
              <span className="admin-kv-key">Blocked Pairs · Push Subs</span>
              <span className="admin-kv-val">
                {formatNumber(stats.social.blockedPairs)} ·{' '}
                {formatNumber(stats.social.pushSubscriptions)}
              </span>
            </div>
            <div className="admin-kv-row">
              <span className="admin-kv-key">RBAC Configured Admins</span>
              <span className="admin-kv-val">{formatNumber(stats.system.configuredAdmins)}</span>
            </div>
          </div>

          {stats.carriers.length > 0 && (
            <div className="admin-subblock">
              <p className="admin-subblock-title">Carrier Modes</p>
              <div className="admin-meter-list">
                {stats.carriers.map((c) => (
                  <div key={c.carrierMode} className="admin-meter-row">
                    <div className="admin-meter-labels">
                      <AdminTooltip
                        title={formatCarrierLabel(c.carrierMode)}
                        rows={[
                          { label: 'Letters', value: formatNumber(c.count), tone: 'crimson' },
                          { label: 'Avg Transit', value: `${c.avgHours}h` },
                          { label: 'Avg Distance', value: `${formatNumber(c.avgDistanceKm)} km` },
                        ]}
                        align="left"
                      >
                        <span className="admin-tip-trigger">
                          {formatCarrierLabel(c.carrierMode)}
                        </span>
                      </AdminTooltip>
                      <span className="admin-meter-count">{formatNumber(c.count)}</span>
                    </div>
                    <div className="admin-meter-track">
                      <div
                        className="admin-meter-fill pine"
                        style={{
                          width: `${Math.max(4, Math.round((c.count / maxCarrierCount) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {stats.topCities.length > 0 && (
            <div className="admin-city-chips" aria-label="Top postal hubs">
              {stats.topCities.map((hub) => (
                <span key={hub.citySlug} className="admin-city-chip">
                  <span>{formatCityLabel(hub.citySlug)}</span>
                  <strong>{formatNumber(hub.userCount)}</strong>
                </span>
              ))}
            </div>
          )}
        </article>
      </section>

      <AdminSealedQuotaCard />

      <section className="admin-card" aria-label="Recent registrations">
        <div className="admin-panel-head">
          <h2 className="admin-panel-title">Recent Correspondents</h2>
          <div className="admin-head-actions">
            <span className="admin-panel-meta">Latest {stats.recentUsers.length} accounts</span>
            <Link href="/admin/insights" className="admin-inline-link">
              User Insights →
            </Link>
          </div>
        </div>

        <AdminDataTable
          data={stats.recentUsers}
          columns={recentUserColumns}
          getRowId={(u) => u.id}
          initialSorting={[{ id: 'createdAt', desc: true }]}
          isFetching={isFetching}
          ariaLabel="Recent correspondents"
          emptyMessage="No registered correspondents yet."
        />
      </section>
    </div>
  );
}
