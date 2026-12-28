'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CloseIcon,
  RefreshIcon,
} from '@/components/icons/PostalIcons';
import type {
  AdminAtlasSnapshot,
  AdminCityItem,
  AdminCountryItem,
  AdminGpoItem,
  AdminStampItem,
} from '@/lib/admin/atlas-types';
import {
  useAdminAtlasQuery,
  useToggleAtlasActiveMutation,
} from '@/lib/admin/use-admin-queries';
import { AdminDataTable, type AdminColumnDef } from './AdminDataTable';
import { AdminInfoTip } from './AdminTooltip';

type AtlasTab = 'cities' | 'gpos' | 'countries' | 'stamps';

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

function formatOfficeTier(tier: string): string {
  return tier
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function AdminAtlasClient({
  initialSnapshot,
  canWrite,
}: {
  initialSnapshot: AdminAtlasSnapshot;
  canWrite: boolean;
}) {
  const [activeTab, setActiveTab] = useState<AtlasTab>('cities');
  const [search, setSearch] = useState('');
  const [hubFilter, setHubFilter] = useState<'ALL' | 'HUBS' | 'NO_GPO'>('ALL');
  const [seriesFilter, setSeriesFilter] = useState<'ALL' | 'classic' | 'bangladesh-districts'>('ALL');
  const [transportFilter, setTransportFilter] = useState<'ALL' | 'STEAMER' | 'RAILWAY' | 'INACTIVE'>('ALL');
  const [selectedStampId, setSelectedStampId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const {
    data: snapshot = initialSnapshot,
    isFetching,
    error,
    refetch,
  } = useAdminAtlasQuery({ initialData: initialSnapshot });

  const toggleMutation = useToggleAtlasActiveMutation();

  const busyKey = toggleMutation.isPending
    ? toggleMutation.variables?.kind === 'country'
      ? `country:${toggleMutation.variables.countryCode}`
      : toggleMutation.variables?.kind === 'gpo'
        ? `gpo:${toggleMutation.variables.gpoId}`
        : null
    : null;

  const displayBanner =
    banner ?? (error instanceof Error ? { tone: 'err' as const, text: error.message } : null);

  async function toggleCountry(item: AdminCountryItem) {
    if (!canWrite || toggleMutation.isPending) return;
    setBanner(null);
    try {
      await toggleMutation.mutateAsync({
        kind: 'country',
        countryCode: item.countryCode,
        isActive: !item.isActive,
      });
      setBanner({
        tone: 'ok',
        text: `${item.name} is now ${!item.isActive ? 'active' : 'inactive'}.`,
      });
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not update country.',
      });
    }
  }

  async function toggleGpo(item: AdminGpoItem) {
    if (!canWrite || toggleMutation.isPending) return;
    setBanner(null);
    try {
      await toggleMutation.mutateAsync({
        kind: 'gpo',
        gpoId: item.gpoId,
        isActive: !item.isActive,
      });
      setBanner({
        tone: 'ok',
        text: `${item.officeName} is now ${!item.isActive ? 'active' : 'inactive'}.`,
      });
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not update GPO office.',
      });
    }
  }

  const normalizedQuery = search.trim().toLowerCase();

  const filteredCities = useMemo(() => {
    return snapshot.cities.filter((city) => {
      if (hubFilter === 'HUBS' && !city.isMajorHub) return false;
      if (hubFilter === 'NO_GPO' && city.gpoCount > 0) return false;
      if (normalizedQuery) {
        const hay = `${city.name} ${city.slug} ${city.regionName} ${city.countryCode} ${city.primaryPostCode} ${city.historicalAlias ?? ''}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [snapshot.cities, hubFilter, normalizedQuery]);

  const filteredGpos = useMemo(() => {
    return snapshot.gpoOffices.filter((gpo) => {
      if (transportFilter === 'STEAMER' && !gpo.supportsSteamer) return false;
      if (transportFilter === 'RAILWAY' && !gpo.supportsRailway) return false;
      if (transportFilter === 'INACTIVE' && gpo.isActive) return false;
      if (normalizedQuery) {
        const hay = `${gpo.officeName} ${gpo.gpoCode} ${gpo.cityName} ${gpo.countryCode} ${gpo.postalCode}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [snapshot.gpoOffices, transportFilter, normalizedQuery]);

  const filteredCountries = useMemo(() => {
    if (!normalizedQuery) return snapshot.countries;
    return snapshot.countries.filter((c) => {
      const hay = `${c.name} ${c.countryCode} ${c.historicalName ?? ''} ${c.landmassGroup} ${c.currencyLabel}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [snapshot.countries, normalizedQuery]);

  const filteredStamps = useMemo(() => {
    return snapshot.stamps.filter((stamp) => {
      if (seriesFilter !== 'ALL' && stamp.series !== seriesFilter) return false;
      if (normalizedQuery) {
        const hay = `${stamp.id} ${stamp.label} ${stamp.sub} ${stamp.district ?? ''} ${stamp.division ?? ''}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [snapshot.stamps, seriesFilter, normalizedQuery]);

  const selectedStampIndex = useMemo(() => {
    if (!selectedStampId) return -1;
    return filteredStamps.findIndex((s) => s.id === selectedStampId);
  }, [filteredStamps, selectedStampId]);

  const selectedStamp = useMemo(() => {
    if (!selectedStampId) return null;
    if (selectedStampIndex >= 0) return filteredStamps[selectedStampIndex];
    return snapshot.stamps.find((s) => s.id === selectedStampId) ?? null;
  }, [selectedStampId, selectedStampIndex, filteredStamps, snapshot.stamps]);

  const canStepPrev = selectedStampIndex > 0;
  const canStepNext = selectedStampIndex >= 0 && selectedStampIndex < filteredStamps.length - 1;
  const isLightboxOpen = selectedStamp !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isLightboxOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      document.body.style.overflow = previousOverflow;
      if (dialog.open) {
        dialog.close();
      }
    };
  }, [isLightboxOpen]);

  useEffect(() => {
    if (!isLightboxOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'ArrowLeft' && selectedStampIndex > 0) {
        event.preventDefault();
        setSelectedStampId(filteredStamps[selectedStampIndex - 1].id);
      } else if (
        event.key === 'ArrowRight' &&
        selectedStampIndex >= 0 &&
        selectedStampIndex < filteredStamps.length - 1
      ) {
        event.preventDefault();
        setSelectedStampId(filteredStamps[selectedStampIndex + 1].id);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLightboxOpen, selectedStampIndex, filteredStamps]);

  const cityColumns = useMemo<AdminColumnDef<AdminCityItem>[]>(
    () => [
      {
        id: 'name',
        accessorFn: (row) => row.name,
        header: 'City / Station',
        cell: ({ row }) => (
          <div className="admin-mod-term-cell">
            <span className="admin-user-name-row">
              <strong>{row.original.name}</strong>
              {row.original.isMajorHub && <span className="admin-tag secure">Major Hub</span>}
            </span>
            <span className="admin-mod-note">
              {row.original.regionName} · {row.original.countryCode}
              {row.original.historicalAlias ? ` · formerly ${row.original.historicalAlias}` : ''}
            </span>
          </div>
        ),
      },
      {
        id: 'primaryPostCode',
        accessorFn: (row) => row.primaryPostCode,
        header: 'Post Code',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{row.original.primaryPostCode}</span>
        ),
      },
      {
        id: 'lodTier',
        accessorFn: (row) => row.lodTier,
        header: 'LOD Tier',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">Tier {row.original.lodTier}</span>
        ),
      },
      {
        id: 'gpoCount',
        accessorFn: (row) => row.gpoCount,
        header: 'GPO Offices',
        cell: ({ row }) => {
          const c = row.original;
          return (
            <span
              className={`admin-mono admin-nowrap${c.gpoCount === 0 ? ' admin-health-bad' : ''}`}
            >
              {c.activeGpoCount} / {c.gpoCount} active
            </span>
          );
        },
      },
      {
        id: 'userCount',
        accessorFn: (row) => row.userCount,
        header: 'Users',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{formatNumber(row.original.userCount)}</span>
        ),
      },
      {
        id: 'sentLetterCount',
        accessorFn: (row) => row.sentLetterCount,
        header: 'Sent Mail',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            {formatNumber(row.original.sentLetterCount)}
          </span>
        ),
      },
    ],
    []
  );

  const gpoColumns = useMemo<AdminColumnDef<AdminGpoItem>[]>(
    () => [
      {
        id: 'officeName',
        accessorFn: (row) => row.officeName,
        header: 'Post Office',
        cell: ({ row }) => (
          <div className="admin-mod-term-cell">
            <strong>{row.original.officeName}</strong>
            <span className="admin-mod-note admin-mono">{row.original.gpoCode}</span>
          </div>
        ),
      },
      {
        id: 'cityName',
        accessorFn: (row) => row.cityName,
        header: 'City / Country',
        cell: ({ row }) => (
          <span className="admin-nowrap">
            {row.original.cityName} ({row.original.countryCode})
          </span>
        ),
      },
      {
        id: 'officeTier',
        accessorFn: (row) => row.officeTier,
        header: 'Tier',
        cell: ({ row }) => (
          <span className="admin-tag">{formatOfficeTier(row.original.officeTier)}</span>
        ),
      },
      {
        id: 'transport',
        accessorFn: (row) => (row.supportsSteamer ? 2 : 0) + (row.supportsRailway ? 1 : 0),
        header: 'Routes',
        cell: ({ row }) => (
          <span className="admin-user-name-row">
            {row.original.supportsRailway && <span className="admin-tag">Rail</span>}
            {row.original.supportsSteamer && <span className="admin-tag secure">Steamer</span>}
            {!row.original.supportsRailway && !row.original.supportsSteamer && (
              <span className="admin-mod-note">Local</span>
            )}
          </span>
        ),
      },
      {
        id: 'dailyCapacity',
        accessorFn: (row) => row.dailyCapacity,
        header: 'Daily Cap',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            {formatNumber(row.original.dailyCapacity)}
          </span>
        ),
      },
      {
        id: 'isActive',
        accessorFn: (row) => (row.isActive ? 1 : 0),
        header: 'Status',
        cell: ({ row }) => {
          const item = row.original;
          const rowBusy = busyKey === `gpo:${item.gpoId}`;
          return (
            <button
              type="button"
              className={`admin-mod-pill is-clickable ${
                item.isActive ? 'tone-active' : 'tone-paused'
              }`}
              disabled={!canWrite || rowBusy}
              onClick={() => void toggleGpo(item)}
              title={canWrite ? 'Click to toggle GPO active status' : 'Read-only access'}
            >
              {rowBusy ? 'Saving…' : item.isActive ? 'Active' : 'Inactive'}
            </button>
          );
        },
      },
    ],
    [canWrite, busyKey]
  );

  const countryColumns = useMemo<AdminColumnDef<AdminCountryItem>[]>(
    () => [
      {
        id: 'name',
        accessorFn: (row) => row.name,
        header: 'Country',
        cell: ({ row }) => (
          <div className="admin-mod-term-cell">
            <span className="admin-user-name-row">
              <strong>{row.original.name}</strong>
              <span className="admin-tag admin-mono">{row.original.countryCode}</span>
            </span>
            {row.original.historicalName && (
              <span className="admin-mod-note">{row.original.historicalName}</span>
            )}
          </div>
        ),
      },
      {
        id: 'landmassGroup',
        accessorFn: (row) => row.landmassGroup,
        header: 'Landmass',
        cell: ({ row }) => <span className="admin-nowrap">{row.original.landmassGroup}</span>,
      },
      {
        id: 'currencyLabel',
        accessorFn: (row) => row.currencyLabel,
        header: 'Tariff Unit',
        cell: ({ row }) => <span className="admin-nowrap">{row.original.currencyLabel}</span>,
      },
      {
        id: 'cityCount',
        accessorFn: (row) => row.cityCount,
        header: 'Cities',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{formatNumber(row.original.cityCount)}</span>
        ),
      },
      {
        id: 'gpoCount',
        accessorFn: (row) => row.gpoCount,
        header: 'GPO Offices',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{formatNumber(row.original.gpoCount)}</span>
        ),
      },
      {
        id: 'isActive',
        accessorFn: (row) => (row.isActive ? 1 : 0),
        header: 'Status',
        cell: ({ row }) => {
          const item = row.original;
          const rowBusy = busyKey === `country:${item.countryCode}`;
          return (
            <button
              type="button"
              className={`admin-mod-pill is-clickable ${
                item.isActive ? 'tone-active' : 'tone-paused'
              }`}
              disabled={!canWrite || rowBusy}
              onClick={() => void toggleCountry(item)}
              title={canWrite ? 'Click to toggle country active status' : 'Read-only access'}
            >
              {rowBusy ? 'Saving…' : item.isActive ? 'Active' : 'Inactive'}
            </button>
          );
        },
      },
    ],
    [canWrite, busyKey]
  );

  const stampColumns = useMemo<AdminColumnDef<AdminStampItem>[]>(
    () => [
      {
        id: 'label',
        accessorFn: (row) => row.label,
        header: 'Stamp',
        cell: ({ row }) => {
          const stamp = row.original;
          return (
            <button
              type="button"
              className="admin-stamp-trigger"
              onClick={() => setSelectedStampId(stamp.id)}
              aria-label={`View ${stamp.label} stamp full size`}
            >
              <span
                className="admin-stamp-thumb"
                style={{
                  borderColor: stamp.color,
                  width: 44,
                  height: 54,
                  minWidth: 44,
                  maxWidth: 44,
                  maxHeight: 54,
                }}
              >
                <img
                  src={stamp.assetSrc}
                  alt=""
                  width={36}
                  height={46}
                  style={{
                    width: '100%',
                    height: '100%',
                    maxWidth: '100%',
                    maxHeight: '100%',
                    objectFit: 'contain',
                    display: 'block',
                  }}
                  loading="lazy"
                />
              </span>
              <span className="admin-mod-term-cell">
                <strong className="admin-stamp-name">{stamp.label}</strong>
                <span className="admin-mod-note">
                  {stamp.sub}
                  {stamp.division ? ` · ${stamp.division}` : ''}
                </span>
              </span>
            </button>
          );
        },
      },
      {
        id: 'series',
        accessorFn: (row) => row.series,
        header: 'Series',
        cell: ({ row }) => (
          <span className={`admin-tag${row.original.series === 'bangladesh-districts' ? ' secure' : ''}`}>
            {row.original.series === 'bangladesh-districts' ? 'Bangladesh' : 'Classic 1886'}
          </span>
        ),
      },
      {
        id: 'denomination',
        accessorFn: (row) => row.denomination,
        header: 'Tariff',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{row.original.denomination}</span>
        ),
      },
      {
        id: 'asset',
        accessorFn: (row) => (row.assetPresent === false ? 0 : 1),
        header: 'Asset',
        cell: ({ row }) => {
          const present = row.original.assetPresent;
          return (
            <span
              className={`admin-tag${present === false ? ' warn' : present === true ? ' secure' : ''}`}
            >
              {present === true ? 'Verified' : present === false ? 'Missing' : 'Bundled'}
            </span>
          );
        },
      },
      {
        id: 'collectorsCount',
        accessorFn: (row) => row.collectorsCount,
        header: 'Collectors',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            {formatNumber(row.original.collectorsCount)}
          </span>
        ),
      },
      {
        id: 'totalCollections',
        accessorFn: (row) => row.totalCollections,
        header: 'Total Collected',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            {formatNumber(row.original.totalCollections)}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="admin-page-eyebrow">Admin Control · Postal Atlas</p>
          <h2 className="admin-page-title">Stamps, Cities &amp; GPO Directory</h2>
        </div>
        <div className="admin-head-actions">
          {!canWrite && <span className="admin-tag warn">Read-Only</span>}
          <button
            type="button"
            className={`admin-btn${isFetching ? ' is-fetching' : ''}`}
            disabled={isFetching || toggleMutation.isPending}
            aria-busy={isFetching}
            onClick={() => {
              setBanner(null);
              void refetch();
            }}
          >
            <RefreshIcon className="admin-btn-ico" />
            <span>{isFetching ? 'Refreshing…' : 'Refresh'}</span>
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

      {snapshot.warnings.length > 0 && (
        <div className="admin-warn-box" role="status">
          <p className="admin-warn-title">Atlas Integrity Warnings</p>
          <ul className="admin-warn-list">
            {snapshot.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <section className="admin-kpi-grid" aria-label="Atlas summary">
        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Countries</p>
            <AdminInfoTip
              title="Postal Territories"
              text="Active vs total countries configured in the countries table."
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(snapshot.summary.countriesTotal)}</p>
          <p className="admin-kpi-sub">{formatNumber(snapshot.summary.countriesActive)} active</p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Cities &amp; Stations</p>
            <AdminInfoTip
              title="Atlas Nodes"
              text="All postal cities and upazila stations registered for routing and PO Box allocation."
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(snapshot.summary.citiesTotal)}</p>
          <p className="admin-kpi-sub">
            {formatNumber(snapshot.summary.majorHubsCount)} major hubs
          </p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">GPO Offices</p>
            <AdminInfoTip
              title="Post Office Ledger"
              text="General, District, and Upazila post offices powering route legs and carriers."
            />
          </div>
          <p className="admin-kpi-value">{formatNumber(snapshot.summary.gpoTotal)}</p>
          <p className="admin-kpi-sub">{formatNumber(snapshot.summary.gpoActive)} active</p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Stamps Collected</p>
            <AdminInfoTip
              title="Philatelist Ledger"
              text="Joins the static stamp registry with user_philatelist_ledger collection totals."
            />
          </div>
          <p className="admin-kpi-value">
            {formatNumber(snapshot.summary.totalStampCollections)}
          </p>
          <p className="admin-kpi-sub">
            {snapshot.summary.stampsCollectedDistinct} / {snapshot.summary.stampsRegistered} issues collected
          </p>
        </article>
      </section>

      <section className="admin-card" aria-label="Atlas directory tables">
        <div className="admin-panel-head">
          <div className="admin-mod-mode-tabs admin-atlas-tabs" role="tablist" aria-label="Atlas views">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cities'}
              className={`admin-mod-tab${activeTab === 'cities' ? ' is-active' : ''}`}
              onClick={() => setActiveTab('cities')}
            >
              Cities ({snapshot.cities.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'gpos'}
              className={`admin-mod-tab${activeTab === 'gpos' ? ' is-active' : ''}`}
              onClick={() => setActiveTab('gpos')}
            >
              GPO Offices ({snapshot.gpoOffices.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'countries'}
              className={`admin-mod-tab${activeTab === 'countries' ? ' is-active' : ''}`}
              onClick={() => setActiveTab('countries')}
            >
              Countries ({snapshot.countries.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'stamps'}
              className={`admin-mod-tab${activeTab === 'stamps' ? ' is-active' : ''}`}
              onClick={() => setActiveTab('stamps')}
            >
              Stamps ({snapshot.stamps.length})
            </button>
          </div>

          <div className="admin-mod-filters">
            <input
              type="search"
              className="admin-mod-input admin-mod-search"
              aria-label="Search current atlas view"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeTab === 'cities'
                  ? 'Search cities...'
                  : activeTab === 'gpos'
                    ? 'Search GPOs...'
                    : activeTab === 'countries'
                      ? 'Search countries...'
                      : 'Search stamps...'
              }
            />
            {activeTab === 'cities' && (
              <select
                className="admin-mod-select"
                aria-label="Filter cities"
                value={hubFilter}
                onChange={(e) => setHubFilter(e.target.value as 'ALL' | 'HUBS' | 'NO_GPO')}
              >
                <option value="ALL">All Cities</option>
                <option value="HUBS">Major Hubs Only</option>
                <option value="NO_GPO">Missing GPO</option>
              </select>
            )}
            {activeTab === 'gpos' && (
              <select
                className="admin-mod-select"
                aria-label="Filter GPO offices"
                value={transportFilter}
                onChange={(e) =>
                  setTransportFilter(
                    e.target.value as 'ALL' | 'STEAMER' | 'RAILWAY' | 'INACTIVE'
                  )
                }
              >
                <option value="ALL">All Offices</option>
                <option value="STEAMER">Steamer Capable</option>
                <option value="RAILWAY">Railway Capable</option>
                <option value="INACTIVE">Inactive Only</option>
              </select>
            )}
            {activeTab === 'stamps' && (
              <select
                className="admin-mod-select"
                aria-label="Filter stamp series"
                value={seriesFilter}
                onChange={(e) =>
                  setSeriesFilter(e.target.value as 'ALL' | 'classic' | 'bangladesh-districts')
                }
              >
                <option value="ALL">All Series</option>
                <option value="classic">Classic 1886</option>
                <option value="bangladesh-districts">Bangladesh Districts</option>
              </select>
            )}
          </div>
        </div>

        {activeTab === 'cities' && (
          <AdminDataTable
            data={filteredCities}
            columns={cityColumns}
            getRowId={(c) => c.cityId}
            initialSorting={[{ id: 'userCount', desc: true }]}
            isFetching={isFetching}
            ariaLabel="Postal cities and hubs table"
            emptyMessage="No cities match your search or filter."
          />
        )}

        {activeTab === 'gpos' && (
          <AdminDataTable
            data={filteredGpos}
            columns={gpoColumns}
            getRowId={(g) => g.gpoId}
            getRowClassName={(g) => (g.isActive ? undefined : 'admin-mod-row-paused')}
            isFetching={isFetching}
            ariaLabel="GPO post offices table"
            emptyMessage="No GPO offices match your search or filter."
          />
        )}

        {activeTab === 'countries' && (
          <AdminDataTable
            data={filteredCountries}
            columns={countryColumns}
            getRowId={(c) => c.countryCode}
            getRowClassName={(c) => (c.isActive ? undefined : 'admin-mod-row-paused')}
            isFetching={isFetching}
            ariaLabel="Countries table"
            emptyMessage="No countries match your search."
          />
        )}

        {activeTab === 'stamps' && (
          <AdminDataTable
            data={filteredStamps}
            columns={stampColumns}
            getRowId={(s) => s.id}
            initialSorting={[{ id: 'totalCollections', desc: true }]}
            isFetching={isFetching}
            ariaLabel="Stamps registry and collection ledger"
            emptyMessage="No stamps match your search or series filter."
          />
        )}
      </section>

      <dialog
        ref={dialogRef}
        className="admin-lightbox-dialog"
        aria-labelledby="admin-stamp-lightbox-title"
        onCancel={(event) => {
          event.preventDefault();
          setSelectedStampId(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            setSelectedStampId(null);
          }
        }}
      >
        {selectedStamp && (
          <div className="admin-lightbox-card">
            <header className="admin-lightbox-head">
              <div className="admin-lightbox-head-copy">
                <div className="admin-lightbox-eyebrow-row">
                  <span
                    className={`admin-tag${selectedStamp.series === 'bangladesh-districts' ? ' secure' : ''}`}
                  >
                    {selectedStamp.series === 'bangladesh-districts'
                      ? 'Bangladesh Districts'
                      : 'Classic 1886'}
                  </span>
                  <span className="admin-mono admin-lightbox-id">{selectedStamp.id}</span>
                </div>
                <h3 id="admin-stamp-lightbox-title" className="admin-lightbox-title">
                  {selectedStamp.label}
                </h3>
                <p className="admin-lightbox-sub">
                  {selectedStamp.sub}
                  {selectedStamp.division ? ` · ${selectedStamp.division}` : ''}
                </p>
              </div>
              <button
                type="button"
                className="admin-btn admin-btn-ghost admin-lightbox-close"
                aria-label="Close stamp preview"
                onClick={() => setSelectedStampId(null)}
              >
                <CloseIcon className="admin-btn-ico" />
                <span>Close</span>
              </button>
            </header>

            <div className="admin-lightbox-body">
              <div
                className="admin-lightbox-stage"
                style={{ borderColor: selectedStamp.color }}
              >
                <img
                  src={selectedStamp.assetSrc}
                  alt={selectedStamp.label}
                  width={selectedStamp.assetWidth}
                  height={selectedStamp.assetHeight}
                  className="admin-lightbox-img"
                />
                {selectedStamp.assetPresent === false && (
                  <p className="admin-lightbox-missing" role="status">
                    Asset file missing under public/.
                  </p>
                )}
              </div>

              <div className="admin-lightbox-meta">
                <div className="admin-kv-list">
                  <div className="admin-kv-row">
                    <span className="admin-kv-key">Tariff</span>
                    <span className="admin-kv-val">{selectedStamp.denomination}</span>
                  </div>
                  {selectedStamp.district && (
                    <div className="admin-kv-row">
                      <span className="admin-kv-key">District</span>
                      <span className="admin-kv-val">{selectedStamp.district}</span>
                    </div>
                  )}
                  {selectedStamp.division && (
                    <div className="admin-kv-row">
                      <span className="admin-kv-key">Division</span>
                      <span className="admin-kv-val">{selectedStamp.division}</span>
                    </div>
                  )}
                  <div className="admin-kv-row">
                    <span className="admin-kv-key">Asset Status</span>
                    <span className="admin-kv-val">
                      <span
                        className={`admin-tag${
                          selectedStamp.assetPresent === false
                            ? ' warn'
                            : selectedStamp.assetPresent === true
                              ? ' secure'
                              : ''
                        }`}
                      >
                        {selectedStamp.assetPresent === true
                          ? 'Verified'
                          : selectedStamp.assetPresent === false
                            ? 'Missing'
                            : 'Bundled'}
                      </span>
                    </span>
                  </div>
                  <div className="admin-kv-row">
                    <span className="admin-kv-key">Dimensions</span>
                    <span className="admin-kv-val">
                      {selectedStamp.assetWidth} × {selectedStamp.assetHeight} px
                    </span>
                  </div>
                  <div className="admin-kv-row">
                    <span className="admin-kv-key">Ink Color</span>
                    <span className="admin-kv-val admin-lightbox-color">
                      <span
                        className="admin-lightbox-swatch"
                        style={{ backgroundColor: selectedStamp.color }}
                        aria-hidden="true"
                      />
                      <span>{selectedStamp.color}</span>
                    </span>
                  </div>
                  <div className="admin-kv-row">
                    <span className="admin-kv-key">Collectors</span>
                    <span className="admin-kv-val">
                      {formatNumber(selectedStamp.collectorsCount)}
                    </span>
                  </div>
                  <div className="admin-kv-row">
                    <span className="admin-kv-key">Total Collected</span>
                    <span className="admin-kv-val">
                      {formatNumber(selectedStamp.totalCollections)}
                    </span>
                  </div>
                </div>

                <div className="admin-lightbox-path">
                  <code className="admin-mono">{selectedStamp.assetSrc}</code>
                  <a
                    href={selectedStamp.assetSrc}
                    target="_blank"
                    rel="noreferrer"
                    className="admin-btn admin-btn-sm"
                  >
                    <span>Open</span>
                    <ArrowUpRightIcon className="admin-btn-ico" />
                  </a>
                </div>
              </div>
            </div>

            {filteredStamps.length > 1 && selectedStampIndex >= 0 && (
              <footer className="admin-lightbox-foot">
                <button
                  type="button"
                  className="admin-btn"
                  disabled={!canStepPrev}
                  onClick={() => setSelectedStampId(filteredStamps[selectedStampIndex - 1].id)}
                >
                  <ArrowLeftIcon className="admin-btn-ico" />
                  <span>Previous</span>
                </button>
                <span className="admin-mono admin-lightbox-counter">
                  {selectedStampIndex + 1} / {filteredStamps.length}
                </span>
                <button
                  type="button"
                  className="admin-btn"
                  disabled={!canStepNext}
                  onClick={() => setSelectedStampId(filteredStamps[selectedStampIndex + 1].id)}
                >
                  <span>Next</span>
                  <ArrowRightIcon className="admin-btn-ico" />
                </button>
              </footer>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
