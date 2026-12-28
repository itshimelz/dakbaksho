'use client';

import { useState } from 'react';
import type { AdminDbHealth } from '@/lib/admin/db-health';
import {
  useAdminDbHealthQuery,
  useAdminRefreshActions,
  type AdminPollIntervalMs,
} from '@/lib/admin/use-admin-queries';
import { RefreshIcon } from '@/components/icons/PostalIcons';
import { AdminInfoTip, AdminTooltip } from './AdminTooltip';

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const POLL_OPTIONS: ReadonlyArray<{ label: string; ms: AdminPollIntervalMs }> = [
  { label: 'Live 15s', ms: 15_000 },
  { label: '30s', ms: 30_000 },
  { label: 'Paused', ms: 0 },
];

export function AdminDbHealthClient({
  initialHealth,
}: {
  initialHealth: AdminDbHealth;
}) {
  const [pollMs, setPollMs] = useState<AdminPollIntervalMs>(15_000);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const { data: health = initialHealth, isFetching, error } = useAdminDbHealthQuery({
    initialData: initialHealth,
    pollIntervalMs: pollMs,
  });
  const { refreshDbHealth } = useAdminRefreshActions();

  async function handleRefresh() {
    setManualRefreshing(true);
    setManualError(null);
    try {
      await refreshDbHealth();
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Unable to refresh DB health.');
    } finally {
      setManualRefreshing(false);
    }
  }

  const displayError =
    manualError ?? (error instanceof Error ? error.message : null);

  return (
    <div>
      <header className="admin-page-head">
        <div>
          <p className="admin-page-eyebrow">Admin Control · Database Diagnostics</p>
          <h2 className="admin-page-title">PostgreSQL Health &amp; Index Audit</h2>
        </div>
        <div className="admin-head-actions">
          <span className={`admin-live-pill status-${health.status.toLowerCase()}`}>
            <span className={`admin-live-dot${pollMs > 0 ? ' pulsing' : ''}`} />
            {health.status} · {health.latencyMs}ms
          </span>
          <div className="admin-poll-group" role="group" aria-label="Live refresh interval">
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
            {isFetching ? 'Syncing…' : `Checked ${formatTime(health.checkedAt)}`}
          </span>
          <button
            type="button"
            className={`admin-btn${manualRefreshing ? ' is-fetching' : ''}`}
            onClick={() => void handleRefresh()}
            disabled={manualRefreshing}
            aria-busy={manualRefreshing}
          >
            <RefreshIcon className="admin-btn-ico" />
            <span>{manualRefreshing ? 'Checking…' : 'Check Now'}</span>
          </button>
        </div>
      </header>

      {displayError && (
        <div className="admin-alert" role="alert">
          {displayError}
        </div>
      )}

      {health.warnings.length > 0 && (
        <div className="admin-warn-box" role="status">
          <p className="admin-warn-title">Active Health Warnings</p>
          <ul className="admin-warn-list">
            {health.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <section className="admin-kpi-grid" aria-label="Database key metrics">
        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Ping &amp; Engine</p>
            <AdminInfoTip
              title="Round-Trip Latency"
              text="Measured via live SELECT 1 + pg_database_size query against your configured DATABASE_URL."
            />
          </div>
          <p className="admin-kpi-value">{health.latencyMs} ms</p>
          <p className="admin-kpi-sub">
            <span>{health.postgresVersion}</span>
            <span>{formatBytes(health.databaseSizeBytes)}</span>
          </p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Buffer Cache Hit</p>
            <AdminInfoTip
              title="Shared Buffer Hit Ratio"
              text="Percentage of disk block reads served directly from RAM. Healthy Postgres instances stay above 98%."
            />
          </div>
          <p className="admin-kpi-value">
            {health.cacheHitRatioPct !== null ? `${health.cacheHitRatioPct}%` : 'N/A'}
          </p>
          <p className="admin-kpi-sub">
            <span>{formatNumber(health.transactions.commits)} commits</span>
            <span>{formatNumber(health.transactions.deadlocks)} deadlocks</span>
          </p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Connections</p>
            <AdminInfoTip
              title="Active Pool Connections"
              text="Current database backends reported by pg_stat_activity (or pg_stat_database when role-restricted)."
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(health.connections.total)}</p>
          <p className="admin-kpi-sub">
            {health.connections.restricted ? (
              <span>Pooler role restricts breakdown</span>
            ) : (
              <>
                <span>{formatNumber(health.connections.active)} active</span>
                <span>{formatNumber(health.connections.idle)} idle</span>
                {health.connections.idleInTransaction > 0 && (
                  <span className="admin-health-bad">
                    {formatNumber(health.connections.idleInTransaction)} idle-in-tx
                  </span>
                )}
              </>
            )}
          </p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Sweeper &amp; Queues</p>
            <AdminInfoTip
              title="Operational Hygiene"
              text="Overdue letters should stay near 0 when the background arrival sweeper is healthy."
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(health.queues.overdueInTransit)}</p>
          <p className="admin-kpi-sub">
            <span>{formatNumber(health.queues.unprocessedOutbox)} outbox</span>
            <span>{formatNumber(health.queues.expiredSessions)} expired sessions</span>
          </p>
        </article>
      </section>

      <section className="admin-card admin-chart-card" aria-label="Counter coverage">
        <div className="admin-panel-head">
          <h3 className="admin-panel-title">Denormalized Counter Integrity</h3>
          <span className="admin-panel-meta">user_mailbox_counters vs users</span>
        </div>
        <div className="admin-kv-list">
          <div className="admin-kv-row">
            <span className="admin-kv-key">Registered Users / Counter Rows</span>
            <span className="admin-kv-val">
              {formatNumber(health.queues.usersCount)} / {formatNumber(health.queues.countersCount)}
            </span>
          </div>
          <div className="admin-kv-row">
            <span className="admin-kv-key">Transaction Rollbacks</span>
            <span className="admin-kv-val">{formatNumber(health.transactions.rollbacks)}</span>
          </div>
          <div className="admin-kv-row">
            <span className="admin-kv-key">Database Name</span>
            <span className="admin-kv-val">{health.databaseName}</span>
          </div>
        </div>
      </section>

      <section className="admin-section-grid">
        <article className="admin-card">
          <div className="admin-panel-head">
            <h3 className="admin-panel-title">Table Size &amp; Index Scan Ratio</h3>
            <AdminInfoTip
              title="Table Diagnostics"
              text="High index scan ratios mean queries hit indexes instead of sequential scans. High dead-row ratios indicate autovacuum pressure."
            />
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Table</th>
                  <th>Live / Dead</th>
                  <th>Idx %</th>
                  <th>Size</th>
                </tr>
              </thead>
              <tbody>
                {health.tables.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="admin-empty-cell">
                      No pg_stat_user_tables data available.
                    </td>
                  </tr>
                ) : (
                  health.tables.map((t, rowIdx) => (
                    <tr key={t.tableName}>
                      <td className="admin-mono admin-nowrap">{t.tableName}</td>
                      <td className="admin-mono admin-nowrap">
                        <AdminTooltip
                          title={t.tableName}
                          placement={rowIdx < 2 ? 'bottom' : 'top'}
                          rows={[
                            { label: 'Live rows', value: formatNumber(t.liveRows), tone: 'pine' },
                            {
                              label: 'Dead tuples',
                              value: `${formatNumber(t.deadRows)} (${t.deadRatioPct}%)`,
                              tone: t.deadRatioPct >= 20 ? 'crimson' : 'muted',
                            },
                            { label: 'Seq scans', value: formatNumber(t.seqScans) },
                            { label: 'Idx scans', value: formatNumber(t.idxScans), tone: 'pine' },
                          ]}
                          align="left"
                        >
                          <span
                            className={`admin-tip-trigger${t.deadRatioPct >= 20 ? ' admin-health-bad' : ''}`}
                          >
                            {formatNumber(t.liveRows)} / {formatNumber(t.deadRows)}
                          </span>
                        </AdminTooltip>
                      </td>
                      <td className="admin-mono admin-nowrap">
                        <span className="admin-idx-cell">
                          <span className="admin-idx-bar" aria-hidden="true">
                            <span
                              className={`admin-idx-bar-fill${t.idxScanRatioPct >= 75 ? ' secure' : ''}`}
                              style={{ width: `${Math.min(100, Math.max(0, t.idxScanRatioPct))}%` }}
                            />
                          </span>
                          <span
                            className={`admin-tag${t.idxScanRatioPct >= 75 ? ' secure' : ' warn'}`}
                          >
                            {t.idxScanRatioPct}%
                          </span>
                        </span>
                      </td>
                      <td className="admin-mono admin-nowrap">{formatBytes(t.totalBytes)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </article>

        <article className="admin-card">
          <div className="admin-panel-head">
            <h3 className="admin-panel-title">Top Indexes by Usage</h3>
            <AdminInfoTip
              title="Index Usage Audit"
              text="Verifies that your partial and composite indexes (letters, notifications, contacts) are actively scanned by PostgreSQL."
            />
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Index</th>
                  <th>Table</th>
                  <th>Scans</th>
                  <th>Size</th>
                </tr>
              </thead>
              <tbody>
                {health.indexes.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="admin-empty-cell">
                      No pg_stat_user_indexes data available.
                    </td>
                  </tr>
                ) : (
                  health.indexes.map((idx, rowIdx) => (
                    <tr key={idx.indexName}>
                      <td className="admin-mono admin-nowrap">
                        <AdminTooltip
                          title={idx.indexName}
                          placement={rowIdx < 2 ? 'bottom' : 'top'}
                          rows={[
                            { label: 'Table', value: idx.tableName },
                            { label: 'Index scans', value: formatNumber(idx.scans), tone: 'pine' },
                            { label: 'Tuples read', value: formatNumber(idx.tuplesRead) },
                            { label: 'Size', value: formatBytes(idx.sizeBytes) },
                          ]}
                          align="left"
                        >
                          <span className="admin-tip-trigger">{idx.indexName}</span>
                        </AdminTooltip>
                      </td>
                      <td className="admin-mono admin-nowrap">{idx.tableName}</td>
                      <td className="admin-mono admin-nowrap">{formatNumber(idx.scans)}</td>
                      <td className="admin-mono admin-nowrap">{formatBytes(idx.sizeBytes)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </article>
      </section>
    </div>
  );
}
