'use client';

import { useMemo, useState } from 'react';
import { RefreshIcon } from '@/components/icons/PostalIcons';
import type { AdminDbHealth, DbIndexHealth, DbTableHealth } from '@/lib/admin/db-health';
import type {
  AdminOutboxItem,
  AdminOverdueLetterItem,
  AdminQueueSnapshot,
} from '@/lib/admin/queues';
import {
  useAdminDbHealthQuery,
  useAdminQueuesQuery,
  useAdminRefreshActions,
  useQueueActionMutation,
  type AdminPollIntervalMs,
  type AdminQueueActionPayload,
} from '@/lib/admin/use-admin-queries';
import { AdminDataTable, type AdminColumnDef } from './AdminDataTable';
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

function formatAgeMinutes(mins: number): string {
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

function formatCityLabel(slug: string): string {
  return slug
    .split('-')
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
  { label: 'Paused', ms: 0 },
];

export function AdminDbHealthClient({
  initialHealth,
  initialQueues,
  canWrite,
}: {
  initialHealth: AdminDbHealth;
  initialQueues: AdminQueueSnapshot;
  canWrite: boolean;
}) {
  const [pollMs, setPollMs] = useState<AdminPollIntervalMs>(15_000);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [queueBanner, setQueueBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [confirmBulk, setConfirmBulk] = useState<'prune_sessions' | 'mark_all_outbox' | null>(null);

  const {
    data: health = initialHealth,
    isFetching,
    error,
  } = useAdminDbHealthQuery({
    initialData: initialHealth,
    pollIntervalMs: pollMs,
  });

  const {
    data: queues = initialQueues,
    isFetching: queueFetching,
    error: queueError,
  } = useAdminQueuesQuery({
    initialData: initialQueues,
    pollIntervalMs: pollMs,
  });

  const { refreshDbHealth, refreshQueues } = useAdminRefreshActions();
  const queueMutation = useQueueActionMutation();

  const activeQueueAction = queueMutation.isPending
    ? queueMutation.variables?.action === 'mark_outbox_processed'
      ? `outbox:${queueMutation.variables.eventId}`
      : queueMutation.variables?.action ?? null
    : null;

  async function handleRefresh() {
    setManualRefreshing(true);
    setManualError(null);
    try {
      await Promise.all([refreshDbHealth(), refreshQueues()]);
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Unable to refresh DB health.');
    } finally {
      setManualRefreshing(false);
    }
  }

  async function handleRefreshQueuesOnly() {
    setQueueBanner(null);
    try {
      await refreshQueues();
    } catch (err) {
      setQueueBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not refresh queues.',
      });
    }
  }

  async function runQueueAction(payload: AdminQueueActionPayload) {
    if (!canWrite || queueMutation.isPending) return;
    setConfirmBulk(null);
    setQueueBanner(null);
    try {
      const result = await queueMutation.mutateAsync(payload);
      setQueueBanner({ tone: 'ok', text: result.message || 'Action completed.' });
    } catch (err) {
      setQueueBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Queue action failed.',
      });
    }
  }

  const overdueColumns = useMemo<AdminColumnDef<AdminOverdueLetterItem>[]>(
    () => [
      {
        id: 'deliveryState',
        accessorFn: (row) => row.deliveryState,
        header: 'State',
        cell: ({ row }) => <span className="admin-tag warn">{row.original.deliveryState}</span>,
      },
      {
        id: 'route',
        accessorFn: (row) => `${row.senderCitySlug}-${row.recipientCitySlug}`,
        header: 'Route',
        cell: ({ row }) => (
          <span className="admin-nowrap">
            {formatCityLabel(row.original.senderCitySlug)} →{' '}
            {formatCityLabel(row.original.recipientCitySlug)}
          </span>
        ),
      },
      {
        id: 'carrier',
        accessorFn: (row) => row.carrierMode,
        header: 'Carrier',
        cell: ({ row }) => (
          <span className="admin-nowrap">{formatCarrierLabel(row.original.carrierMode)}</span>
        ),
      },
      {
        id: 'overdueMinutes',
        accessorFn: (row) => row.overdueMinutes,
        header: 'Overdue',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap admin-health-bad">
            {formatAgeMinutes(row.original.overdueMinutes)}
          </span>
        ),
      },
    ],
    []
  );

  const outboxColumns = useMemo<AdminColumnDef<AdminOutboxItem>[]>(() => {
    const base: AdminColumnDef<AdminOutboxItem>[] = [
      {
        id: 'eventId',
        accessorFn: (row) => row.eventId,
        header: 'Event',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            #{row.original.eventId} · {row.original.eventType}
          </span>
        ),
      },
      {
        id: 'aggregateType',
        accessorFn: (row) => row.aggregateType,
        header: 'Aggregate',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{row.original.aggregateType}</span>
        ),
      },
      {
        id: 'ageMinutes',
        accessorFn: (row) => row.ageMinutes,
        header: 'Age',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            {formatAgeMinutes(row.original.ageMinutes)}
          </span>
        ),
      },
    ];

    if (canWrite) {
      base.push({
        id: 'action',
        enableSorting: false,
        header: 'Action',
        cell: ({ row }) => {
          const event = row.original;
          const rowKey = `outbox:${event.eventId}`;
          return (
            <button
              type="button"
              className="admin-btn admin-btn-ghost admin-btn-sm"
              disabled={activeQueueAction !== null}
              onClick={() =>
                void runQueueAction({ action: 'mark_outbox_processed', eventId: event.eventId })
              }
            >
              {activeQueueAction === rowKey ? 'Marking…' : 'Mark Done'}
            </button>
          );
        },
      });
    }

    return base;
  }, [canWrite, activeQueueAction]);

  const tableColumns = useMemo<AdminColumnDef<DbTableHealth>[]>(
    () => [
      {
        id: 'tableName',
        accessorFn: (row) => row.tableName,
        header: 'Table',
        cell: ({ row }) => <span className="admin-mono admin-nowrap">{row.original.tableName}</span>,
      },
      {
        id: 'liveRows',
        accessorFn: (row) => row.liveRows,
        header: 'Live / Dead',
        cell: ({ row }) => {
          const t = row.original;
          return (
            <span className="admin-mono admin-nowrap">
              <AdminTooltip
                title={t.tableName}
                placement={row.index < 2 ? 'bottom' : 'top'}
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
            </span>
          );
        },
      },
      {
        id: 'idxScanRatioPct',
        accessorFn: (row) => row.idxScanRatioPct,
        header: 'Idx %',
        cell: ({ row }) => {
          const ratio = row.original.idxScanRatioPct;
          return (
            <span className="admin-mono admin-nowrap admin-idx-cell">
              <span className="admin-idx-bar" aria-hidden="true">
                <span
                  className={`admin-idx-bar-fill${ratio >= 75 ? ' secure' : ''}`}
                  style={{ width: `${Math.min(100, Math.max(0, ratio))}%` }}
                />
              </span>
              <span className={`admin-tag${ratio >= 75 ? ' secure' : ' warn'}`}>{ratio}%</span>
            </span>
          );
        },
      },
      {
        id: 'totalBytes',
        accessorFn: (row) => row.totalBytes,
        header: 'Size',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{formatBytes(row.original.totalBytes)}</span>
        ),
      },
    ],
    []
  );

  const indexColumns = useMemo<AdminColumnDef<DbIndexHealth>[]>(
    () => [
      {
        id: 'indexName',
        accessorFn: (row) => row.indexName,
        header: 'Index',
        cell: ({ row }) => {
          const idx = row.original;
          return (
            <span className="admin-mono admin-nowrap">
              <AdminTooltip
                title={idx.indexName}
                placement={row.index < 2 ? 'bottom' : 'top'}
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
            </span>
          );
        },
      },
      {
        id: 'tableName',
        accessorFn: (row) => row.tableName,
        header: 'Table',
        cell: ({ row }) => <span className="admin-mono admin-nowrap">{row.original.tableName}</span>,
      },
      {
        id: 'scans',
        accessorFn: (row) => row.scans,
        header: 'Scans',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{formatNumber(row.original.scans)}</span>
        ),
      },
      {
        id: 'sizeBytes',
        accessorFn: (row) => row.sizeBytes,
        header: 'Size',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{formatBytes(row.original.sizeBytes)}</span>
        ),
      },
    ],
    []
  );

  const displayError =
    manualError ?? (error instanceof Error ? error.message : null);
  const displayQueueBanner =
    queueBanner ?? (queueError instanceof Error ? { tone: 'err' as const, text: queueError.message } : null);

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="admin-page-eyebrow">Admin Control · Database Diagnostics</p>
          <h2 className="admin-page-title">PostgreSQL Health &amp; Queue Controls</h2>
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

        <article className={`admin-card${queues.counts.overdueLetters > 0 ? ' is-attention' : ''}`}>
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Sweeper &amp; Queues</p>
            <AdminInfoTip
              title="Operational Hygiene"
              text="Overdue letters should stay near 0 when the background arrival sweeper is healthy."
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(queues.counts.overdueLetters)}</p>
          <p className="admin-kpi-sub">
            <span>{formatNumber(queues.counts.unprocessedOutbox)} outbox</span>
            <span>{formatNumber(queues.counts.expiredSessions)} expired sessions</span>
          </p>
        </article>
      </section>

      <section className="admin-card admin-chart-card" aria-label="Outbox and sweeper controls">
        <div className="admin-panel-head">
          <div className="admin-panel-head-copy">
            <h3 className="admin-panel-title">Outbox &amp; Sweeper Controls</h3>
            <p className="admin-mod-hint">
              Trigger due mail arrivals, prune expired sessions, and acknowledge stuck outbox events.
              {queues.counts.recalledCleanupReady > 0
                ? ` ${formatNumber(queues.counts.recalledCleanupReady)} recalled draft(s) ready for cleanup on next sweep.`
                : ''}
            </p>
          </div>
          <div className="admin-head-actions">
            {!canWrite && <span className="admin-tag warn">Read-Only</span>}
            {canWrite && (
              <>
                <button
                  type="button"
                  className={`admin-btn admin-btn-primary${activeQueueAction === 'run_sweeper' ? ' is-fetching' : ''}`}
                  disabled={activeQueueAction !== null}
                  aria-busy={activeQueueAction === 'run_sweeper'}
                  onClick={() => void runQueueAction({ action: 'run_sweeper' })}
                >
                  {activeQueueAction === 'run_sweeper' ? 'Running Sweeper…' : 'Run Arrival Sweeper'}
                </button>
                {confirmBulk === 'prune_sessions' ? (
                  <span className="admin-mod-manage-group">
                    <button
                      type="button"
                      className="admin-mod-del-btn is-confirm"
                      disabled={activeQueueAction !== null}
                      onClick={() => void runQueueAction({ action: 'prune_sessions' })}
                    >
                      Confirm Prune ({formatNumber(queues.counts.expiredSessions)})
                    </button>
                    <button
                      type="button"
                      className="admin-mod-del-btn is-cancel"
                      disabled={activeQueueAction !== null}
                      onClick={() => setConfirmBulk(null)}
                    >
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="admin-btn"
                    disabled={activeQueueAction !== null || queues.counts.expiredSessions === 0}
                    onClick={() => setConfirmBulk('prune_sessions')}
                  >
                    Prune Sessions ({formatNumber(queues.counts.expiredSessions)})
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              className={`admin-btn admin-btn-ghost${queueFetching ? ' is-fetching' : ''}`}
              disabled={queueFetching || activeQueueAction !== null}
              aria-busy={queueFetching}
              onClick={() => void handleRefreshQueuesOnly()}
            >
              <RefreshIcon className="admin-btn-ico" />
              <span>{queueFetching ? 'Refreshing…' : 'Refresh Queues'}</span>
            </button>
          </div>
        </div>

        {displayQueueBanner && (
          <div
            className={`admin-mod-banner ${displayQueueBanner.tone === 'err' ? 'is-error' : 'is-ok'}`}
            role={displayQueueBanner.tone === 'err' ? 'alert' : 'status'}
          >
            {displayQueueBanner.text}
          </div>
        )}

        <div className="admin-queue-grid">
          <div className="admin-queue-pane">
            <div className="admin-queue-subhead">
              <h4 className="admin-subblock-title">
                Overdue Letters ({formatNumber(queues.counts.overdueLetters)})
              </h4>
              <span className="admin-panel-meta">Metadata only · oldest 30</span>
            </div>
            <AdminDataTable
              data={queues.overdueLetters}
              columns={overdueColumns}
              getRowId={(letter) => letter.letterId}
              initialSorting={[{ id: 'overdueMinutes', desc: true }]}
              isFetching={queueFetching}
              dense
              ariaLabel="Overdue letters metadata"
              emptyMessage="All dispatched mail is on schedule."
            />
          </div>

          <div className="admin-queue-pane">
            <div className="admin-queue-subhead">
              <h4 className="admin-subblock-title">
                Unprocessed Outbox ({formatNumber(queues.counts.unprocessedOutbox)})
              </h4>
              {canWrite && queues.counts.unprocessedOutbox > 0 ? (
                confirmBulk === 'mark_all_outbox' ? (
                  <span className="admin-mod-manage-group">
                    <button
                      type="button"
                      className="admin-mod-del-btn is-confirm"
                      disabled={activeQueueAction !== null}
                      onClick={() => void runQueueAction({ action: 'mark_all_outbox_processed' })}
                    >
                      Confirm All
                    </button>
                    <button
                      type="button"
                      className="admin-mod-del-btn is-cancel"
                      disabled={activeQueueAction !== null}
                      onClick={() => setConfirmBulk(null)}
                    >
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="admin-btn admin-btn-ghost admin-btn-sm"
                    disabled={activeQueueAction !== null}
                    onClick={() => setConfirmBulk('mark_all_outbox')}
                  >
                    Acknowledge All
                  </button>
                )
              ) : (
                <span className="admin-panel-meta">Oldest 30</span>
              )}
            </div>
            <AdminDataTable
              data={queues.outbox}
              columns={outboxColumns}
              getRowId={(event) => String(event.eventId)}
              initialSorting={[{ id: 'ageMinutes', desc: true }]}
              isFetching={queueFetching}
              dense
              ariaLabel="Unprocessed outbox events"
              emptyMessage="Outbox is completely drained."
            />
          </div>
        </div>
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
          <AdminDataTable
            data={health.tables}
            columns={tableColumns}
            getRowId={(row) => row.tableName}
            initialSorting={[{ id: 'totalBytes', desc: true }]}
            isFetching={isFetching}
            ariaLabel="PostgreSQL table diagnostics"
            emptyMessage="No pg_stat_user_tables data available."
          />
        </article>

        <article className="admin-card">
          <div className="admin-panel-head">
            <h3 className="admin-panel-title">Top Indexes by Usage</h3>
            <AdminInfoTip
              title="Index Usage Audit"
              text="Verifies that your partial and composite indexes (letters, notifications, contacts) are actively scanned by PostgreSQL."
            />
          </div>
          <AdminDataTable
            data={health.indexes}
            columns={indexColumns}
            getRowId={(row) => row.indexName}
            initialSorting={[{ id: 'scans', desc: true }]}
            isFetching={isFetching}
            ariaLabel="PostgreSQL index usage"
            emptyMessage="No pg_stat_user_indexes data available."
          />
        </article>
      </section>
    </div>
  );
}
