'use client';

import { useMemo, useState } from 'react';
import { RefreshIcon } from '@/components/icons/PostalIcons';
import type {
  AdminCohortRow,
  AdminInsightsSnapshot,
  AdminSealedDailyStat,
} from '@/lib/admin/insights-types';
import {
  useAdminInsightsQuery,
  useAdminRefreshActions,
} from '@/lib/admin/use-admin-queries';
import { AdminDataTable, type AdminColumnDef } from './AdminDataTable';
import { AdminInfoTip } from './AdminTooltip';

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

function formatHours(value: number | null): string {
  if (value === null) return '—';
  if (value < 1) return `${Math.max(1, Math.round(value * 60))}m`;
  if (value >= 48) return `${(value / 24).toFixed(1)}d`;
  return `${value.toFixed(1)}h`;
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

export function AdminInsightsClient({
  initialSnapshot,
}: {
  initialSnapshot: AdminInsightsSnapshot;
}) {
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const {
    data: snapshot = initialSnapshot,
    isFetching,
    error,
  } = useAdminInsightsQuery({ initialData: initialSnapshot });

  const { refreshInsights } = useAdminRefreshActions();

  async function handleRefresh() {
    setManualRefreshing(true);
    setManualError(null);
    try {
      await refreshInsights();
    } catch (err) {
      setManualError(
        err instanceof Error ? err.message : 'Unable to refresh user insights.'
      );
    } finally {
      setManualRefreshing(false);
    }
  }

  const displayError =
    manualError ?? (error instanceof Error ? error.message : null);

  const bucketMax = useMemo(
    () => Math.max(1, ...snapshot.retention.activityBuckets.map((b) => b.users)),
    [snapshot.retention.activityBuckets]
  );

  const providerMax = useMemo(
    () => Math.max(1, ...snapshot.devices.providers.map((p) => p.users)),
    [snapshot.devices.providers]
  );

  const sessionPlatformMax = useMemo(
    () => Math.max(1, ...snapshot.devices.sessionPlatforms.map((p) => p.count)),
    [snapshot.devices.sessionPlatforms]
  );

  const pushPlatformMax = useMemo(
    () => Math.max(1, ...snapshot.devices.pushPlatforms.map((p) => p.count)),
    [snapshot.devices.pushPlatforms]
  );

  const cohortColumns = useMemo<AdminColumnDef<AdminCohortRow>[]>(
    () => [
      {
        id: 'weekStart',
        accessorFn: (row) => row.weekStart,
        header: 'Signup Week (UTC)',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{row.original.weekStart}</span>
        ),
      },
      {
        id: 'signups',
        accessorFn: (row) => row.signups,
        header: 'Signups',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            {formatNumber(row.original.signups)}
          </span>
        ),
      },
      {
        id: 'week1',
        accessorFn: (row) => row.week1Pct ?? -1,
        header: 'Week +1 Active',
        meta: { align: 'right' },
        cell: ({ row }) => {
          const item = row.original;
          if (item.week1Pct === null) {
            return <span className="admin-mod-note">Pending</span>;
          }
          return (
            <span className="admin-mono admin-nowrap">
              {item.week1Pct}% ({formatNumber(item.activeWeek1)})
            </span>
          );
        },
      },
      {
        id: 'week2',
        accessorFn: (row) => row.week2Pct ?? -1,
        header: 'Week +2 Active',
        meta: { align: 'right' },
        cell: ({ row }) => {
          const item = row.original;
          if (item.week2Pct === null) {
            return <span className="admin-mod-note">Pending</span>;
          }
          return (
            <span className="admin-mono admin-nowrap">
              {item.week2Pct}% ({formatNumber(item.activeWeek2)})
            </span>
          );
        },
      },
    ],
    []
  );

  const { funnel, retention, devices, sealed } = snapshot;

  const sealedDeviceMax = useMemo(
    () => Math.max(1, ...sealed.deviceMix.map((d) => d.count)),
    [sealed.deviceMix]
  );

  const sealedCountryMax = useMemo(
    () => Math.max(1, ...sealed.topCountries.map((c) => c.count)),
    [sealed.topCountries]
  );

  const sealedDailyColumns = useMemo<AdminColumnDef<AdminSealedDailyStat>[]>(
    () => [
      {
        id: 'day',
        accessorFn: (row) => row.day,
        header: 'UTC Day',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{row.original.day}</span>
        ),
      },
      {
        id: 'created',
        accessorFn: (row) => row.created,
        header: 'Sealed',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            {formatNumber(row.original.created)}
          </span>
        ),
      },
      {
        id: 'opens',
        accessorFn: (row) => row.opens,
        header: 'Opens',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            {formatNumber(row.original.opens)}
          </span>
        ),
      },
      {
        id: 'uniqueVisitors',
        accessorFn: (row) => row.uniqueVisitors,
        header: 'Unique',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            {formatNumber(row.original.uniqueVisitors)}
          </span>
        ),
      },
    ],
    []
  );

  const funnelRows = [
    {
      label: 'Registered Accounts',
      count: funnel.totalUsers,
      pct: 100,
      tone: '',
    },
    {
      label: 'Sent ≥ 1 Letter (Activated)',
      count: funnel.sentAtLeastOne,
      pct: funnel.sentActivationPct,
      tone: 'pine',
    },
    {
      label: 'Received ≥ 1 Letter',
      count: funnel.receivedAtLeastOne,
      pct: funnel.receivedPct,
      tone: 'ochre',
    },
    {
      label: 'Sent & Received (Two-Way)',
      count: funnel.bidirectionalUsers,
      pct: funnel.bidirectionalPct,
      tone: 'crimson',
    },
  ];

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="admin-page-eyebrow">Admin Control · User Insights</p>
          <h2 className="admin-page-title">Activation, Retention &amp; Platforms</h2>
        </div>
        <div className="admin-head-actions">
          <span className="admin-updated-at" aria-live="polite">
            {isFetching ? 'Syncing…' : `Synced ${formatDateTime(snapshot.generatedAt)}`}
          </span>
          <button
            type="button"
            className={`admin-btn${manualRefreshing ? ' is-fetching' : ''}`}
            disabled={manualRefreshing}
            aria-busy={manualRefreshing}
            onClick={() => void handleRefresh()}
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

      <section className="admin-kpi-grid" aria-label="Activation and retention highlights">
        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">First-Letter Activation</p>
            <AdminInfoTip
              title="Activation Rate"
              text="Share of registered correspondents who have dispatched at least one letter."
            />
          </div>
          <p className="admin-kpi-value">{funnel.sentActivationPct}%</p>
          <p className="admin-kpi-sub">
            <span>
              {formatNumber(funnel.sentAtLeastOne)} / {formatNumber(funnel.totalUsers)} users
            </span>
          </p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Monthly Active (MAU)</p>
            <AdminInfoTip
              title="30-Day Active Users"
              text="Distinct users with a session update or sent letter in the past 30 days."
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(retention.activeUsers30d)}</p>
          <p className="admin-kpi-sub">
            <span>{retention.dauMauPct}% DAU/MAU</span>
            <span>{retention.wauMauPct}% WAU/MAU</span>
          </p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Guest Conversion</p>
            <AdminInfoTip
              title="Guest Desk Claims"
              text="Share of guest desks later claimed into a permanent registered account."
            />
          </div>
          <p className="admin-kpi-value">{funnel.guestConversionPct}%</p>
          <p className="admin-kpi-sub">
            <span>
              {formatNumber(funnel.claimedGuestDesks)} / {formatNumber(funnel.totalGuestDesks)} claimed
            </span>
          </p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Unique Push Reach</p>
            <AdminInfoTip
              title="Reachable Users"
              text="Distinct users with at least one registered push subscription (not raw device rows)."
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(devices.pushUniqueUsers)}</p>
          <p className="admin-kpi-sub">
            <span>{devices.pushReachOfTotalPct}% of all</span>
            <span>{devices.pushReachOfMauPct}% of MAU</span>
          </p>
        </article>
      </section>

      <section className="admin-section-grid">
        <article className="admin-card">
          <div className="admin-panel-head">
            <h3 className="admin-panel-title">Activation &amp; Guest Funnel</h3>
            <span className="admin-panel-meta">All-Time Cohort</span>
          </div>

          <div className="admin-meter-list">
            {funnelRows.map((row) => (
              <div key={row.label} className="admin-meter-row">
                <div className="admin-meter-labels">
                  <span>{row.label}</span>
                  <span className="admin-meter-count">
                    {formatNumber(row.count)} ({row.pct}%)
                  </span>
                </div>
                <div className="admin-meter-track">
                  <div
                    className={`admin-meter-fill${row.tone ? ` ${row.tone}` : ''}`}
                    style={{ width: `${row.count > 0 ? Math.max(4, row.pct) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="admin-stat-strip">
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Median 1st Letter</span>
              <span className="admin-mini-val">
                {formatHours(funnel.medianHoursToFirstLetter)}
              </span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Avg 1st Letter</span>
              <span className="admin-mini-val">
                {formatHours(funnel.avgHoursToFirstLetter)}
              </span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Active Guests 7d</span>
              <span className="admin-mini-val">
                {formatNumber(funnel.unclaimedActiveGuestDesks7d)}
              </span>
            </div>
          </div>

          <div className="admin-subblock">
            <p className="admin-subblock-title">Guest Desk Activity</p>
            <div className="admin-kv-list">
              <div className="admin-kv-row">
                <span className="admin-kv-key">Seen in last 24h</span>
                <span className="admin-kv-val">{formatNumber(funnel.activeGuestDesks24h)}</span>
              </div>
              <div className="admin-kv-row">
                <span className="admin-kv-key">Seen in last 7d</span>
                <span className="admin-kv-val">{formatNumber(funnel.activeGuestDesks7d)}</span>
              </div>
              <div className="admin-kv-row">
                <span className="admin-kv-key">Unclaimed &amp; active (7d)</span>
                <span className="admin-kv-val">
                  {formatNumber(funnel.unclaimedActiveGuestDesks7d)}
                </span>
              </div>
            </div>
          </div>
        </article>

        <article className="admin-card">
          <div className="admin-panel-head">
            <h3 className="admin-panel-title">Engagement Depth &amp; Backlog</h3>
            <span className="admin-panel-meta">
              {formatNumber(retention.activeUsers24h)} DAU · {formatNumber(retention.activeUsers7d)} WAU
            </span>
          </div>

          <div className="admin-meter-list">
            {retention.activityBuckets.map((bucket) => (
              <div key={bucket.bucket} className="admin-meter-row">
                <div className="admin-meter-labels">
                  <span>{bucket.label}</span>
                  <span className="admin-meter-count">
                    {formatNumber(bucket.users)} ({bucket.pct}%)
                  </span>
                </div>
                <div className="admin-meter-track">
                  <div
                    className={`admin-meter-fill${
                      bucket.bucket === '0'
                        ? ' ochre'
                        : bucket.bucket === '11+'
                          ? ' pine'
                          : bucket.bucket === '3-10'
                            ? ' crimson'
                            : ''
                    }`}
                    style={{
                      width: `${
                        bucket.users > 0
                          ? Math.max(4, Math.round((bucket.users / bucketMax) * 100))
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="admin-stat-strip">
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Dormant 14d+</span>
              <span className="admin-mini-val">{formatNumber(retention.dormant14d)}</span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Dormant 30d+</span>
              <span className="admin-mini-val">{formatNumber(retention.dormant30d)}</span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">DAU / WAU</span>
              <span className="admin-mini-val">{retention.dauWauPct}%</span>
            </div>
          </div>

          <div className="admin-subblock">
            <p className="admin-subblock-title">Mailbox Backlog (Unopened State)</p>
            <div className="admin-kv-list">
              <div className="admin-kv-row">
                <span className="admin-kv-key">Uncollected at postbox</span>
                <span className="admin-kv-val">
                  {formatNumber(retention.backlog.totalUncollected)} ({formatNumber(retention.backlog.usersWithUncollected)} users)
                </span>
              </div>
              <div className="admin-kv-row">
                <span className="admin-kv-key">Unread inbox letters</span>
                <span className="admin-kv-val">
                  {formatNumber(retention.backlog.totalUnreadInbox)} ({formatNumber(retention.backlog.usersWithUnreadInbox)} users)
                </span>
              </div>
              <div className="admin-kv-row">
                <span className="admin-kv-key">Unread notifications</span>
                <span className="admin-kv-val">
                  {formatNumber(retention.backlog.totalUnreadNotif)} ({formatNumber(retention.backlog.usersWithUnreadNotif)} users)
                </span>
              </div>
            </div>
          </div>
        </article>
      </section>

      <section className="admin-section-grid">
        <article className="admin-card">
          <div className="admin-panel-head">
            <h3 className="admin-panel-title">Sign-In Providers &amp; Devices</h3>
            <span className="admin-panel-meta">
              {formatNumber(devices.activeSessionsTotal)} active sessions
            </span>
          </div>

          {devices.providers.length === 0 ? (
            <p className="admin-mod-empty">No linked auth accounts found.</p>
          ) : (
            <div className="admin-meter-list">
              {devices.providers.map((provider) => (
                <div key={provider.providerId} className="admin-meter-row">
                  <div className="admin-meter-labels">
                    <span>{provider.label}</span>
                    <span className="admin-meter-count">
                      {formatNumber(provider.users)} users ({provider.pct}%)
                    </span>
                  </div>
                  <div className="admin-meter-track">
                    <div
                      className="admin-meter-fill pine"
                      style={{
                        width: `${Math.max(4, Math.round((provider.users / providerMax) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="admin-stat-strip">
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Multi-Provider</span>
              <span className="admin-mini-val">
                {formatNumber(devices.multiProviderUsers)}
              </span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Multi-Device</span>
              <span className="admin-mini-val">
                {formatNumber(devices.multiDeviceUsers)}
              </span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Session Users</span>
              <span className="admin-mini-val">
                {formatNumber(devices.activeSessionUsers)}
              </span>
            </div>
          </div>

          {devices.usersWithoutAccountRow > 0 && (
            <div className="admin-subblock">
              <div className="admin-kv-row">
                <span className="admin-kv-key">Users missing account row</span>
                <span className="admin-kv-val admin-health-warn">
                  {formatNumber(devices.usersWithoutAccountRow)}
                </span>
              </div>
            </div>
          )}
        </article>

        <article className="admin-card">
          <div className="admin-panel-head">
            <h3 className="admin-panel-title">Platform Mix &amp; Push Reach</h3>
            <span className="admin-panel-meta">
              {formatNumber(devices.pushSubscriptionsTotal)} push subs
            </span>
          </div>

          <p className="admin-subblock-title">Active Sessions by Platform</p>
          {devices.sessionPlatforms.length === 0 ? (
            <p className="admin-mod-empty">No active sessions right now.</p>
          ) : (
            <div className="admin-meter-list">
              {devices.sessionPlatforms.map((platform) => (
                <div key={platform.platform} className="admin-meter-row">
                  <div className="admin-meter-labels">
                    <span>{platform.label}</span>
                    <span className="admin-meter-count">
                      {formatNumber(platform.count)} ({platform.pct}%)
                    </span>
                  </div>
                  <div className="admin-meter-track">
                    <div
                      className="admin-meter-fill ochre"
                      style={{
                        width: `${Math.max(4, Math.round((platform.count / sessionPlatformMax) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="admin-subblock">
            <p className="admin-subblock-title">Push Subscriptions by Platform</p>
            {devices.pushPlatforms.length === 0 ? (
              <p className="admin-mod-empty">No push subscriptions registered yet.</p>
            ) : (
              <div className="admin-meter-list">
                {devices.pushPlatforms.map((platform) => (
                  <div key={platform.platform} className="admin-meter-row">
                    <div className="admin-meter-labels">
                      <span>{platform.label}</span>
                      <span className="admin-meter-count">
                        {formatNumber(platform.count)} ({platform.pct}%)
                      </span>
                    </div>
                    <div className="admin-meter-track">
                      <div
                        className="admin-meter-fill crimson"
                        style={{
                          width: `${Math.max(4, Math.round((platform.count / pushPlatformMax) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </article>
      </section>

      <section className="admin-card" aria-label="Weekly signup cohort retention">
        <div className="admin-panel-head">
          <h3 className="admin-panel-title">Weekly Signup Cohort Retention</h3>
          <span className="admin-panel-meta">Last 8 UTC Weeks</span>
        </div>

        <AdminDataTable
          data={retention.cohorts}
          columns={cohortColumns}
          getRowId={(c) => c.weekStart}
          initialSorting={[{ id: 'weekStart', desc: true }]}
          isFetching={isFetching}
          ariaLabel="Weekly signup cohort retention table"
          emptyMessage="No signup cohorts recorded in the last 8 weeks."
        />
      </section>

      <section className="admin-kpi-grid" aria-label="Sealed letters summary">
        <article className="admin-card admin-kpi">
          <div className="admin-kpi-label">
            Sealed Letters
            <AdminInfoTip text="Total shareable sealed links created across all accounts." />
          </div>
          <div className="admin-kpi-value">{formatNumber(sealed.totalLinks)}</div>
          <div className="admin-kpi-sub">
            +{formatNumber(sealed.created24h)} (24h) · +{formatNumber(sealed.created7d)} (7d)
          </div>
        </article>

        <article className="admin-card admin-kpi">
          <div className="admin-kpi-label">
            Sealed Open Rate
            <AdminInfoTip text="Percentage of sealed links opened at least once." />
          </div>
          <div className="admin-kpi-value">{sealed.openRatePct}%</div>
          <div className="admin-kpi-sub">
            {formatNumber(sealed.openedLinks)} opened · {formatNumber(sealed.uniqueSenders)} senders
          </div>
        </article>

        <article className="admin-card admin-kpi">
          <div className="admin-kpi-label">
            Total Link Opens
            <AdminInfoTip text="All recorded opens and distinct visitors across sealed links." />
          </div>
          <div className="admin-kpi-value">{formatNumber(sealed.totalOpens)}</div>
          <div className="admin-kpi-sub">
            {formatNumber(sealed.uniqueVisitors)} unique · +{formatNumber(sealed.opens24h)} (24h)
          </div>
        </article>

        <article className="admin-card admin-kpi">
          <div className="admin-kpi-label">
            Median Time to Open
            <AdminInfoTip text="Median elapsed time from sealing a link until its first open." />
          </div>
          <div className="admin-kpi-value">{formatHours(sealed.medianHoursToOpen)}</div>
          <div className="admin-kpi-sub">
            Avg {formatHours(sealed.avgHoursToOpen)} · {formatNumber(sealed.created30d)} in 30d
          </div>
        </article>
      </section>

      <section className="admin-panel-grid" aria-label="Sealed letters breakdown">
        <article className="admin-card">
          <div className="admin-panel-head">
            <h3 className="admin-panel-title">Sealed Link Access &amp; Lifecycle</h3>
            <span className="admin-panel-meta">
              {formatNumber(sealed.totalLinks)} total
            </span>
          </div>

          <div className="admin-mini-grid">
            <div className="admin-mini-stat">
              <span className="admin-mini-label">1-to-1 Private</span>
              <span className="admin-mini-val">{formatNumber(sealed.singleRecipientLinks)}</span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Public Links</span>
              <span className="admin-mini-val">{formatNumber(sealed.publicLinks)}</span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Claimed</span>
              <span className="admin-mini-val">{formatNumber(sealed.claimedLinks)}</span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Scheduled Locked</span>
              <span className="admin-mini-val">{formatNumber(sealed.scheduledLockedLinks)}</span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Revoked</span>
              <span className="admin-mini-val">{formatNumber(sealed.revokedLinks)}</span>
            </div>
            <div className="admin-mini-stat">
              <span className="admin-mini-label">Frozen</span>
              <span className="admin-mini-val">{formatNumber(sealed.frozenLinks)}</span>
            </div>
          </div>

          <div className="admin-subblock">
            <p className="admin-subblock-title">Last 7 Days (UTC)</p>
            <AdminDataTable
              data={sealed.dailySeries}
              columns={sealedDailyColumns}
              getRowId={(r) => r.day}
              initialSorting={[{ id: 'day', desc: true }]}
              isFetching={isFetching}
              ariaLabel="Sealed links daily activity"
              emptyMessage="No sealed link activity in the last 7 days."
            />
          </div>
        </article>

        <article className="admin-card">
          <div className="admin-panel-head">
            <h3 className="admin-panel-title">Sealed Reader Devices &amp; Regions</h3>
            <span className="admin-panel-meta">
              {formatNumber(sealed.opens7d)} opens (7d)
            </span>
          </div>

          <p className="admin-subblock-title">Opens by Device Type</p>
          {sealed.deviceMix.length === 0 ? (
            <p className="admin-mod-empty">No sealed link opens recorded yet.</p>
          ) : (
            <div className="admin-meter-list">
              {sealed.deviceMix.map((device) => (
                <div key={device.key} className="admin-meter-row">
                  <div className="admin-meter-labels">
                    <span>{device.label}</span>
                    <span className="admin-meter-count">
                      {formatNumber(device.count)} ({device.pct}%)
                    </span>
                  </div>
                  <div className="admin-meter-track">
                    <div
                      className="admin-meter-fill ochre"
                      style={{
                        width: `${Math.max(4, Math.round((device.count / sealedDeviceMax) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="admin-subblock">
            <p className="admin-subblock-title">Top Reader Countries</p>
            {sealed.topCountries.length === 0 ? (
              <p className="admin-mod-empty">No country metadata recorded yet.</p>
            ) : (
              <div className="admin-meter-list">
                {sealed.topCountries.map((country) => (
                  <div key={country.key} className="admin-meter-row">
                    <div className="admin-meter-labels">
                      <span>{country.label}</span>
                      <span className="admin-meter-count">
                        {formatNumber(country.count)} ({country.pct}%)
                      </span>
                    </div>
                    <div className="admin-meter-track">
                      <div
                        className="admin-meter-fill crimson"
                        style={{
                          width: `${Math.max(4, Math.round((country.count / sealedCountryMax) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
