'use client';

import { useEffect, useMemo, useState } from 'react';
import { RefreshIcon } from '@/components/icons/PostalIcons';
import {
  useAdminUserActionMutation,
  useAdminUsersQuery,
  type AdminUsersQueryParams,
} from '@/lib/admin/use-admin-queries';
import type {
  AdminUserE2eeFilter,
  AdminUserRecord,
  AdminUserSort,
  AdminUserStatusFilter,
  AdminUserVerifiedFilter,
  ListAdminUsersResult,
} from '@/lib/admin/users';
import { AdminCopyValue } from './AdminCopyValue';
import { AdminDataTable, type AdminColumnDef } from './AdminDataTable';
import { AdminInfoTip } from './AdminTooltip';

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCityLabel(slug: string): string {
  return slug
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatPolicyLabel(policy: string): string {
  return policy
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const PAGE_SIZE = 25;

export function AdminUsersClient({
  initialData,
  canWrite,
  viewerId,
}: {
  initialData: ListAdminUsersResult;
  canWrite: boolean;
  viewerId: string;
}) {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AdminUserStatusFilter>('ALL');
  const [e2eeFilter, setE2eeFilter] = useState<AdminUserE2eeFilter>('ALL');
  const [verifiedFilter, setVerifiedFilter] = useState<AdminUserVerifiedFilter>('ALL');
  const [sortMode, setSortMode] = useState<AdminUserSort>('newest');
  const [offset, setOffset] = useState(0);

  const [pendingAction, setPendingAction] = useState<{
    userId: string;
    kind: 'revoke' | 'suspend' | 'restore';
  } | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setOffset(0);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const filters = useMemo<AdminUsersQueryParams>(
    () => ({
      search: debouncedSearch,
      status: statusFilter,
      e2ee: e2eeFilter,
      verified: verifiedFilter,
      sort: sortMode,
      limit: PAGE_SIZE,
      offset,
    }),
    [debouncedSearch, statusFilter, e2eeFilter, verifiedFilter, sortMode, offset]
  );

  const isDefaultFilters =
    filters.search === '' &&
    filters.status === 'ALL' &&
    filters.e2ee === 'ALL' &&
    filters.verified === 'ALL' &&
    filters.sort === 'newest' &&
    filters.offset === 0;

  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    statusFilter !== 'ALL' ||
    e2eeFilter !== 'ALL' ||
    verifiedFilter !== 'ALL' ||
    sortMode !== 'newest';

  const { data = initialData, isFetching, error, refetch } = useAdminUsersQuery({
    filters,
    initialData,
    isDefaultFilters,
  });

  const userMutation = useAdminUserActionMutation();

  const busyUserId = userMutation.isPending ? userMutation.variables?.userId ?? null : null;
  const displayBanner =
    banner ?? (error instanceof Error ? { tone: 'err' as const, text: error.message } : null);

  function clearFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('ALL');
    setE2eeFilter('ALL');
    setVerifiedFilter('ALL');
    setSortMode('newest');
    setOffset(0);
  }

  async function executeUserAction(user: AdminUserRecord, kind: 'revoke' | 'suspend' | 'restore') {
    if (!canWrite || userMutation.isPending) return;
    setPendingAction(null);
    setBanner(null);
    try {
      const result = await userMutation.mutateAsync({ userId: user.id, kind });
      if (kind === 'revoke') {
        setBanner({
          tone: 'ok',
          text: `Revoked ${result.revokedCount ?? 0} active session(s) for ${user.name}.`,
        });
      } else {
        const nowActive = (result.status ?? (kind === 'suspend' ? 'SUSPENDED' : 'ACTIVE')) === 'ACTIVE';
        setBanner({
          tone: 'ok',
          text: nowActive
            ? `Restored ${user.name} (${user.poBoxCode}) to active status.`
            : `Suspended ${user.name} and revoked ${result.revokedCount ?? 0} active session(s).`,
        });
      }
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Action failed.',
      });
    }
  }

  const columns = useMemo<AdminColumnDef<AdminUserRecord>[]>(() => {
    const base: AdminColumnDef<AdminUserRecord>[] = [
      {
        id: 'name',
        accessorFn: (row) => row.name,
        header: 'Correspondent',
        cell: ({ row }) => {
          const user = row.original;
          const isSelf = user.id === viewerId;
          return (
            <div className="admin-mod-term-cell">
              <span className="admin-user-name-row">
                <strong>{user.name}</strong>
                {isSelf && <span className="admin-tag">You</span>}
                {!user.emailVerified && <span className="admin-tag warn">Unverified</span>}
              </span>
              <AdminCopyValue
                value={user.email}
                label="email"
                className="admin-mod-note"
              />
            </div>
          );
        },
      },
      {
        id: 'poBoxCode',
        accessorFn: (row) => row.poBoxCode,
        header: 'PO Box / Handle',
        cell: ({ row }) => {
          const user = row.original;
          return (
            <div className="admin-mod-term-cell admin-mono admin-nowrap">
              <AdminCopyValue value={user.poBoxCode} label="PO Box" />
              <span className="admin-copy-pair admin-mod-note">
                {user.handle ? (
                  <AdminCopyValue value={`@${user.handle}`} label="handle" />
                ) : (
                  <span>No handle</span>
                )}
                {user.aliasCount > 0 && (
                  <>
                    <span className="admin-copy-sep" aria-hidden="true">·</span>
                    <span>{user.aliasCount} alias</span>
                  </>
                )}
              </span>
            </div>
          );
        },
      },
      {
        id: 'hub',
        accessorFn: (row) => row.homeCitySlug,
        header: 'Hub',
        cell: ({ row }) => (
          <span className="admin-nowrap">{formatCityLabel(row.original.homeCitySlug)}</span>
        ),
      },
      {
        id: 'vault',
        accessorFn: (row) => (row.e2eeEnabled ? 1 : 0),
        header: 'Vault & Policy',
        cell: ({ row }) => {
          const user = row.original;
          return (
            <div className="admin-mod-term-cell admin-nowrap">
              <span className={`admin-tag${user.e2eeEnabled ? ' secure' : ''}`}>
                {user.e2eeEnabled ? 'E2EE' : 'Standard'}
              </span>
              <span className="admin-mod-note">{formatPolicyLabel(user.receivingPolicy)}</span>
            </div>
          );
        },
      },
      {
        id: 'mail',
        accessorFn: (row) => row.sentCount + row.receivedCount,
        header: 'Mail',
        cell: ({ row }) => {
          const user = row.original;
          return (
            <div className="admin-mod-term-cell admin-mono admin-nowrap">
              <span>
                {formatNumber(user.sentCount)} / {formatNumber(user.receivedCount)}
              </span>
              <span className="admin-mod-note">
                {formatNumber(user.inTransitCount)} transit · {formatNumber(user.keepsakeCount)} saved
              </span>
            </div>
          );
        },
      },
      {
        id: 'sessions',
        accessorFn: (row) => row.activeSessions,
        header: 'Sessions & Flags',
        cell: ({ row }) => {
          const user = row.original;
          return (
            <div className="admin-mod-term-cell admin-mono admin-nowrap">
              <span>
                {formatNumber(user.activeSessions)} live · {formatDateTime(user.lastActiveAt)}
              </span>
              {user.blockedByCount > 0 ? (
                <span className="admin-health-bad">
                  Blocked by {formatNumber(user.blockedByCount)}
                </span>
              ) : (
                <span className="admin-mod-note">Joined {formatDateTime(user.createdAt)}</span>
              )}
            </div>
          );
        },
      },
      {
        id: 'status',
        accessorFn: (row) => row.status,
        header: 'Status',
        cell: ({ row }) => {
          const isActive = row.original.status === 'ACTIVE';
          return (
            <span className={`admin-mod-pill ${isActive ? 'tone-active' : 'tone-block'}`}>
              {isActive ? 'Active' : 'Suspended'}
            </span>
          );
        },
      },
    ];

    if (canWrite) {
      base.push({
        id: 'manage',
        enableSorting: false,
        header: 'Manage',
        cell: ({ row }) => {
          const user = row.original;
          const isSelf = user.id === viewerId;
          const isActive = user.status === 'ACTIVE';
          const rowBusy = busyUserId === user.id;
          const confirming = pendingAction?.userId === user.id ? pendingAction.kind : null;

          if (isSelf) {
            return <span className="admin-mod-note">Protected</span>;
          }
          if (confirming) {
            return (
              <span className="admin-mod-manage-group">
                <button
                  type="button"
                  className="admin-mod-del-btn is-confirm"
                  disabled={rowBusy}
                  onClick={() => void executeUserAction(user, confirming)}
                >
                  {rowBusy
                    ? 'Working…'
                    : confirming === 'revoke'
                      ? 'Confirm Revoke'
                      : confirming === 'suspend'
                        ? 'Confirm Suspend'
                        : 'Confirm Restore'}
                </button>
                <button
                  type="button"
                  className="admin-mod-del-btn is-cancel"
                  disabled={rowBusy}
                  onClick={() => setPendingAction(null)}
                >
                  Cancel
                </button>
              </span>
            );
          }
          return (
            <span className="admin-mod-manage-group">
              {user.activeSessions > 0 && (
                <button
                  type="button"
                  className="admin-btn admin-btn-ghost admin-btn-sm"
                  disabled={rowBusy}
                  onClick={() => setPendingAction({ userId: user.id, kind: 'revoke' })}
                >
                  Revoke
                </button>
              )}
              <button
                type="button"
                className={`admin-mod-del-btn${isActive ? '' : ' is-cancel'}`}
                disabled={rowBusy}
                onClick={() =>
                  setPendingAction({
                    userId: user.id,
                    kind: isActive ? 'suspend' : 'restore',
                  })
                }
              >
                {isActive ? 'Suspend' : 'Restore'}
              </button>
            </span>
          );
        },
      });
    }

    return base;
  }, [canWrite, viewerId, busyUserId, pendingAction]);

  const rangeStart = data.total === 0 ? 0 : data.offset + 1;
  const rangeEnd = Math.min(data.total, data.offset + data.users.length);
  const canPrev = data.offset > 0 && !isFetching;
  const canNext = data.offset + data.users.length < data.total && !isFetching;

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Correspondents Directory</h1>
        </div>
        <div className="admin-head-actions">
          {!canWrite && <span className="admin-tag warn">Read-Only</span>}
          <button
            type="button"
            className={`admin-btn${isFetching ? ' is-fetching' : ''}`}
            onClick={() => {
              setBanner(null);
              void refetch();
            }}
            disabled={isFetching}
            aria-busy={isFetching}
          >
            <RefreshIcon className="admin-btn-ico" />
            <span>{isFetching ? 'Syncing…' : 'Refresh'}</span>
          </button>
        </div>
      </header>

      {displayBanner && (
        <div
          className={`admin-mod-banner ${displayBanner.tone === 'err' ? 'is-error' : 'is-ok'}`}
          role={displayBanner.tone === 'err' ? 'alert' : 'status'}
        >
          {displayBanner.text}
        </div>
      )}

      <section className="admin-kpi-grid" aria-label="Correspondent summary">
        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Registered Accounts</p>
            <AdminInfoTip
              title="Directory Total"
              text={`All rows in the users table. ${formatNumber(data.summary.activeGuestDesks)} unclaimed guest desks exist separately.`}
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(data.summary.totalUsers)}</p>
          <p className="admin-kpi-sub">{formatNumber(data.summary.activeGuestDesks)} guest desks</p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Verified Email</p>
            <AdminInfoTip
              title="Email Verification"
              text="Accounts that have completed email verification."
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(data.summary.verifiedUsers)}</p>
          <p className="admin-kpi-sub">
            {data.summary.totalUsers > 0
              ? `${Math.round((data.summary.verifiedUsers / data.summary.totalUsers) * 100)}% of accounts`
              : '0% of accounts'}
          </p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">E2EE Vaults</p>
            <AdminInfoTip
              title="Encrypted Accounts"
              text="Correspondents with end-to-end encryption enabled for their mailbox."
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(data.summary.e2eeUsers)}</p>
          <p className="admin-kpi-sub">
            {data.summary.totalUsers > 0
              ? `${Math.round((data.summary.e2eeUsers / data.summary.totalUsers) * 100)}% adoption`
              : '0% adoption'}
          </p>
        </article>

        <article className={`admin-card${data.summary.suspendedUsers > 0 ? ' is-attention' : ''}`}>
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Suspended Accounts</p>
            <AdminInfoTip
              title="Restricted Accounts"
              text="Suspended accounts have active sessions revoked and are excluded from public lookup and calling cards."
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(data.summary.suspendedUsers)}</p>
          <p className="admin-kpi-sub">
            {data.summary.suspendedUsers === 0 ? 'All accounts active' : 'Excluded from lookup'}
          </p>
        </article>
      </section>

      <section className="admin-card" aria-label="Correspondents ledger">
        <div className="admin-panel-head">
          <div className="admin-panel-head-copy">
            <h2 className="admin-panel-title">Directory Ledger ({formatNumber(data.total)})</h2>
          </div>
          <div className="admin-mod-filters">
            <input
              type="search"
              className="admin-mod-input admin-mod-search"
              aria-label="Search correspondents by name, email, PO Box, or handle"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Name, email, PO Box..."
            />
            <select
              className="admin-mod-select"
              aria-label="Filter by account status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as AdminUserStatusFilter);
                setOffset(0);
              }}
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
            <select
              className="admin-mod-select"
              aria-label="Filter by E2EE vault status"
              value={e2eeFilter}
              onChange={(e) => {
                setE2eeFilter(e.target.value as AdminUserE2eeFilter);
                setOffset(0);
              }}
            >
              <option value="ALL">All Vaults</option>
              <option value="ENABLED">E2EE Enabled</option>
              <option value="STANDARD">Standard</option>
            </select>
            <select
              className="admin-mod-select"
              aria-label="Filter by email verification"
              value={verifiedFilter}
              onChange={(e) => {
                setVerifiedFilter(e.target.value as AdminUserVerifiedFilter);
                setOffset(0);
              }}
            >
              <option value="ALL">All Email</option>
              <option value="VERIFIED">Verified</option>
              <option value="UNVERIFIED">Unverified</option>
            </select>
            <select
              className="admin-mod-select"
              aria-label="Sort correspondents"
              value={sortMode}
              onChange={(e) => {
                setSortMode(e.target.value as AdminUserSort);
                setOffset(0);
              }}
            >
              <option value="newest">Newest Joined</option>
              <option value="active">Recently Active</option>
              <option value="sent">Most Sent</option>
              <option value="received">Most Received</option>
              <option value="blocked">Most Blocked</option>
            </select>
          </div>
        </div>

        <AdminDataTable
          data={data.users}
          columns={columns}
          getRowId={(user) => user.id}
          getRowClassName={(user) => (user.status === 'ACTIVE' ? undefined : 'admin-mod-row-paused')}
          isFetching={isFetching}
          ariaLabel="Correspondents directory table"
          emptyMessage={
            hasActiveFilters
              ? 'No correspondents match the current search or filters.'
              : 'No registered correspondents yet.'
          }
          emptyAction={
            hasActiveFilters ? (
              <button type="button" className="admin-btn admin-btn-sm" onClick={clearFilters}>
                Clear filters
              </button>
            ) : undefined
          }
        />

        {data.users.length > 0 && (
          <div className="admin-pagination">
            <span className="admin-panel-meta">
              Showing {formatNumber(rangeStart)}–{formatNumber(rangeEnd)} of{' '}
              {formatNumber(data.total)}
            </span>
            <div className="admin-mod-manage-group">
              <button
                type="button"
                className="admin-btn admin-btn-sm"
                disabled={!canPrev}
                onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
              >
                Previous
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-sm"
                disabled={!canNext}
                onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
