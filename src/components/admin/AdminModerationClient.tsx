'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { RefreshIcon } from '@/components/icons/PostalIcons';
import {
  useAdminModerationQuery,
  useBulkModerationMutation,
  useCreateModerationTermMutation,
  useDeleteModerationTermMutation,
  useSeedModerationDefaultsMutation,
  useTestModerationMutation,
  useUpdateModerationTermMutation,
} from '@/lib/admin/use-admin-queries';
import {
  MODERATION_CATEGORIES,
  MODERATION_MATCH_MODES,
  MODERATION_SCOPES,
  MODERATION_SEVERITIES,
  type ModerationCategory,
  type ModerationDecision,
  type ModerationMatchMode,
  type ModerationScope,
  type ModerationSeverity,
  type ModerationTarget,
} from '@/lib/security/moderation';
import type { ModerationTermRecord } from '@/lib/security/moderation-store';
import { AdminDataTable, type AdminColumnDef } from './AdminDataTable';
import { AdminInfoTip } from './AdminTooltip';

const CATEGORY_LABELS: Record<ModerationCategory, string> = {
  BENGALI_GALI: 'Bengali Gali',
  BANGLISH_GALI: 'Banglish Gali',
  SEXUAL_HARASSMENT: 'Sexual Harassment',
  SLANG: 'Slang & Profanity',
  HATE_THREAT: 'Hate & Threats',
  CUSTOM: 'Custom Rule',
};

const MATCH_MODE_LABELS: Record<ModerationMatchMode, string> = {
  WORD: 'Whole Word',
  SUBSTRING: 'Anywhere (Substring)',
  PHRASE: 'Phrase',
};

const SCOPE_LABELS: Record<ModerationScope, string> = {
  ALL: 'Names & Letters',
  NAMES_ONLY: 'Names & Handles Only',
  LETTERS_ONLY: 'Letters Only',
};

const SEVERITY_LABELS: Record<ModerationSeverity, string> = {
  BLOCK: 'Block',
  QUARANTINE: 'Quarantine',
};

export function AdminModerationClient({
  initialTerms,
  canWrite,
  migrationRequired,
}: {
  initialTerms: ModerationTermRecord[];
  canWrite: boolean;
  migrationRequired: boolean;
}) {
  const [statusMessage, setStatusMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [entryMode, setEntryMode] = useState<'single' | 'bulk'>('single');
  const [termInput, setTermInput] = useState('');
  const [bulkInput, setBulkInput] = useState('');
  const [category, setCategory] = useState<ModerationCategory>('BENGALI_GALI');
  const [matchMode, setMatchMode] = useState<ModerationMatchMode>('SUBSTRING');
  const [scope, setScope] = useState<ModerationScope>('ALL');
  const [severity, setSeverity] = useState<ModerationSeverity>('BLOCK');
  const [notes, setNotes] = useState('');

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState<'ALL' | ModerationCategory>('ALL');
  const [filterScope, setFilterScope] = useState<'ALL_SCOPES' | ModerationScope>('ALL_SCOPES');
  const [filterActive, setFilterActive] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL');

  const [testText, setTestText] = useState('');
  const [testTarget, setTestTarget] = useState<ModerationTarget>('NAMES');
  const [testResult, setTestResult] = useState<ModerationDecision | null>(null);

  const {
    data: terms = initialTerms,
    isFetching: refreshing,
    error: queryError,
    refetch,
  } = useAdminModerationQuery({
    initialData: initialTerms,
    enabled: !migrationRequired,
  });

  const createMutation = useCreateModerationTermMutation();
  const bulkMutation = useBulkModerationMutation();
  const seedMutation = useSeedModerationDefaultsMutation();
  const updateMutation = useUpdateModerationTermMutation();
  const deleteMutation = useDeleteModerationTermMutation();
  const testMutation = useTestModerationMutation();

  const saving = createMutation.isPending || bulkMutation.isPending;
  const seeding = seedMutation.isPending;
  const testing = testMutation.isPending;
  const globalBusy = refreshing || saving || seeding;
  const busyTermId = updateMutation.isPending
    ? updateMutation.variables?.termId ?? null
    : deleteMutation.isPending
      ? deleteMutation.variables ?? null
      : null;

  const displayBanner =
    statusMessage ??
    (queryError instanceof Error ? { tone: 'err' as const, text: queryError.message } : null);

  const hasActiveFilters =
    search.trim().length > 0 ||
    filterCategory !== 'ALL' ||
    filterScope !== 'ALL_SCOPES' ||
    filterActive !== 'ALL';

  const stats = useMemo(() => {
    const active = terms.filter((t) => t.isActive);
    const nameRules = active.filter((t) => t.scope === 'ALL' || t.scope === 'NAMES_ONLY');
    const letterRules = active.filter((t) => t.scope === 'ALL' || t.scope === 'LETTERS_ONLY');
    return {
      total: terms.length,
      active: active.length,
      nameRules: nameRules.length,
      letterRules: letterRules.length,
    };
  }, [terms]);

  const filteredTerms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return terms.filter((item) => {
      if (filterCategory !== 'ALL' && item.category !== filterCategory) return false;
      if (filterScope !== 'ALL_SCOPES' && item.scope !== filterScope) return false;
      if (filterActive === 'ACTIVE' && !item.isActive) return false;
      if (filterActive === 'PAUSED' && item.isActive) return false;
      if (q) {
        const hay = `${item.term} ${item.normalizedTerm} ${item.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [terms, search, filterCategory, filterScope, filterActive]);

  function clearFilters() {
    setSearch('');
    setFilterCategory('ALL');
    setFilterScope('ALL_SCOPES');
    setFilterActive('ALL');
  }

  async function handleAddSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canWrite || globalBusy || migrationRequired) return;
    setStatusMessage(null);

    if (entryMode === 'single') {
      const trimmed = termInput.trim();
      if (trimmed.length < 2) {
        setStatusMessage({ tone: 'err', text: 'Enter at least 2 characters.' });
        return;
      }
      try {
        const created = await createMutation.mutateAsync({
          term: trimmed,
          category,
          matchMode,
          scope,
          severity,
          notes: notes.trim() || undefined,
        });
        setTermInput('');
        setNotes('');
        setStatusMessage({
          tone: 'ok',
          text: `Added "${created.term}" to the active safety filter.`,
        });
      } catch (err) {
        setStatusMessage({
          tone: 'err',
          text: err instanceof Error ? err.message : 'Could not add word.',
        });
      }
      return;
    }

    const rawBulk = bulkInput.trim();
    if (rawBulk.length < 2) {
      setStatusMessage({ tone: 'err', text: 'Paste at least one word or phrase.' });
      return;
    }
    try {
      const data = await bulkMutation.mutateAsync({
        rawTerms: rawBulk,
        category,
        matchMode,
        scope,
        severity,
        notes: notes.trim() || undefined,
      });
      setBulkInput('');
      setNotes('');
      setStatusMessage({
        tone: 'ok',
        text: `Added ${data.inserted ?? 0} new rule(s)${data.skipped ? ` (${data.skipped} duplicates skipped)` : ''}.`,
      });
    } catch (err) {
      setStatusMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Bulk import failed.',
      });
    }
  }

  async function handleSeedDefaults() {
    if (!canWrite || globalBusy || migrationRequired) return;
    setStatusMessage(null);
    try {
      const data = await seedMutation.mutateAsync();
      setStatusMessage({
        tone: 'ok',
        text:
          (data.inserted ?? 0) > 0
            ? `Loaded ${data.inserted} starter Bengali & safety rules into the database.`
            : 'All starter safety rules are already present.',
      });
    } catch (err) {
      setStatusMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not seed starter pack.',
      });
    }
  }

  async function handleToggleActive(item: ModerationTermRecord) {
    if (!canWrite || busyTermId !== null) return;
    setStatusMessage(null);
    try {
      await updateMutation.mutateAsync({
        termId: item.termId,
        patch: { isActive: !item.isActive },
      });
    } catch (err) {
      setStatusMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not update rule.',
      });
    }
  }

  async function handleToggleSeverity(item: ModerationTermRecord) {
    if (!canWrite || busyTermId !== null) return;
    setStatusMessage(null);
    try {
      await updateMutation.mutateAsync({
        termId: item.termId,
        patch: { severity: item.severity === 'BLOCK' ? 'QUARANTINE' : 'BLOCK' },
      });
    } catch (err) {
      setStatusMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not change severity.',
      });
    }
  }

  async function handleDelete(item: ModerationTermRecord) {
    if (!canWrite || busyTermId !== null) return;
    setConfirmDeleteId(null);
    setStatusMessage(null);
    try {
      await deleteMutation.mutateAsync(item.termId);
      setStatusMessage({ tone: 'ok', text: `Removed "${item.term}".` });
    } catch (err) {
      setStatusMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not delete rule.',
      });
    }
  }

  async function handleRunTest(e: FormEvent) {
    e.preventDefault();
    if (!testText.trim() || testing) return;
    setStatusMessage(null);
    try {
      const decision = await testMutation.mutateAsync({
        text: testText,
        target: testTarget,
      });
      setTestResult(decision);
    } catch (err) {
      setStatusMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not run filter check.',
      });
    }
  }

  const columns = useMemo<AdminColumnDef<ModerationTermRecord>[]>(() => {
    const base: AdminColumnDef<ModerationTermRecord>[] = [
      {
        id: 'term',
        accessorFn: (row) => row.term,
        header: 'Word / Phrase',
        cell: ({ row }) => (
          <div className="admin-mod-term-cell">
            <strong>{row.original.term}</strong>
            {row.original.notes && <span className="admin-mod-note">{row.original.notes}</span>}
          </div>
        ),
      },
      {
        id: 'category',
        accessorFn: (row) => CATEGORY_LABELS[row.category],
        header: 'Category',
        cell: ({ row }) => (
          <span className="admin-mod-pill">{CATEGORY_LABELS[row.original.category]}</span>
        ),
      },
      {
        id: 'matchMode',
        accessorFn: (row) => MATCH_MODE_LABELS[row.matchMode],
        header: 'Match',
        cell: ({ row }) => (
          <span className="admin-nowrap">{MATCH_MODE_LABELS[row.original.matchMode]}</span>
        ),
      },
      {
        id: 'scope',
        accessorFn: (row) => SCOPE_LABELS[row.scope],
        header: 'Scope',
        cell: ({ row }) => (
          <span className="admin-nowrap">{SCOPE_LABELS[row.original.scope]}</span>
        ),
      },
      {
        id: 'severity',
        accessorFn: (row) => row.severity,
        header: 'Action',
        cell: ({ row }) => {
          const item = row.original;
          const rowBusy = busyTermId === item.termId;
          return (
            <button
              type="button"
              className={`admin-mod-pill is-clickable ${
                item.severity === 'BLOCK' ? 'tone-block' : 'tone-quarantine'
              }`}
              disabled={!canWrite || rowBusy}
              onClick={() => void handleToggleSeverity(item)}
              title="Click to toggle between Block and Quarantine"
            >
              {SEVERITY_LABELS[item.severity]}
            </button>
          );
        },
      },
      {
        id: 'isActive',
        accessorFn: (row) => (row.isActive ? 1 : 0),
        header: 'Status',
        cell: ({ row }) => {
          const item = row.original;
          const rowBusy = busyTermId === item.termId;
          return (
            <button
              type="button"
              className={`admin-mod-pill is-clickable ${
                item.isActive ? 'tone-active' : 'tone-paused'
              }`}
              disabled={!canWrite || rowBusy}
              onClick={() => void handleToggleActive(item)}
              title="Click to pause or resume this rule"
            >
              {item.isActive ? 'Active' : 'Paused'}
            </button>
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
          const item = row.original;
          const rowBusy = busyTermId === item.termId;
          const confirmingDelete = confirmDeleteId === item.termId;
          return confirmingDelete ? (
            <span className="admin-mod-manage-group">
              <button
                type="button"
                className="admin-mod-del-btn is-confirm"
                disabled={rowBusy}
                onClick={() => void handleDelete(item)}
              >
                {rowBusy ? 'Removing…' : 'Confirm'}
              </button>
              <button
                type="button"
                className="admin-mod-del-btn is-cancel"
                disabled={rowBusy}
                onClick={() => setConfirmDeleteId(null)}
              >
                Cancel
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="admin-mod-del-btn"
              disabled={rowBusy}
              onClick={() => setConfirmDeleteId(item.termId)}
            >
              Remove
            </button>
          );
        },
      });
    }

    return base;
  }, [canWrite, busyTermId, confirmDeleteId]);

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="admin-page-eyebrow">Admin Control · Community Protection</p>
          <h2 className="admin-page-title">Safety &amp; Word Filter</h2>
        </div>
        <div className="admin-head-actions">
          {!canWrite && <span className="admin-tag warn">Read-Only</span>}
          {canWrite && (
            <button
              type="button"
              className={`admin-btn admin-btn-primary${seeding ? ' is-fetching' : ''}`}
              onClick={() => void handleSeedDefaults()}
              disabled={globalBusy || migrationRequired}
              aria-busy={seeding}
            >
              {seeding ? 'Loading Pack…' : 'Load Starter Safety Pack'}
            </button>
          )}
          <button
            type="button"
            className={`admin-btn${refreshing ? ' is-fetching' : ''}`}
            onClick={() => {
              setStatusMessage(null);
              void refetch();
            }}
            disabled={globalBusy || migrationRequired}
            aria-busy={refreshing}
          >
            <RefreshIcon className="admin-btn-ico" />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>
      </header>

      {migrationRequired && (
        <div className="admin-mod-banner is-error" role="alert">
          Database table <code>content_moderation_terms</code> has not been created yet. Run
          migration <code>drizzle/0016_content_moderation_terms.sql</code> on Postgres. Until then,
          the built-in starter safety pack is protecting names and letters automatically.
        </div>
      )}

      {displayBanner && (
        <div
          className={`admin-mod-banner ${displayBanner.tone === 'err' ? 'is-error' : 'is-ok'}`}
          role={displayBanner.tone === 'err' ? 'alert' : 'status'}
        >
          {displayBanner.text}
        </div>
      )}

      <section className="admin-kpi-grid" aria-label="Safety filter summary">
        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Total Filter Rules</p>
            <AdminInfoTip
              title="Rule Catalog"
              text="Total moderation rules stored in Postgres across Bengali, Banglish, and English."
            />
          </div>
          <p className="admin-kpi-value">{stats.total}</p>
          <p className="admin-kpi-sub">Bengali, Banglish &amp; English</p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Active Rules</p>
            <AdminInfoTip
              title="Enforced Rules"
              text="Paused rules remain stored in the ledger for reference without blocking traffic."
            />
          </div>
          <p className="admin-kpi-value">{stats.active}</p>
          <p className="admin-kpi-sub">Enforced in real time</p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Name &amp; Handle Guards</p>
            <AdminInfoTip
              title="Identity Coverage"
              text="Active rules scoped to ALL or NAMES_ONLY, checked on signup, profiles, handles, and sender names."
            />
          </div>
          <p className="admin-kpi-value">{stats.nameRules}</p>
          <p className="admin-kpi-sub">Signup, profile, handles &amp; sender</p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Letter Body Guards</p>
            <AdminInfoTip
              title="Mail Coverage"
              text="Active rules scoped to ALL or LETTERS_ONLY, checked across salutation, body, and closing."
            />
          </div>
          <p className="admin-kpi-value">{stats.letterRules}</p>
          <p className="admin-kpi-sub">Salutation, body &amp; closing</p>
        </article>
      </section>

      <section className="admin-mod-grid">
        <article className="admin-card">
          <div className="admin-panel-head">
            <div className="admin-panel-head-copy">
              <h3 className="admin-panel-title">Add Blocked Word, Slang or Phrase</h3>
              <p className="admin-mod-hint">
                Automatically normalizes Bengali spelling variants, zero-width characters,
                leetspeak (e.g. m4gi), and spaced letters (k.h.a.n.k.i).
              </p>
            </div>
            <div className="admin-mod-mode-tabs" role="tablist" aria-label="Entry mode">
              <button
                type="button"
                role="tab"
                aria-selected={entryMode === 'single'}
                className={`admin-mod-tab${entryMode === 'single' ? ' is-active' : ''}`}
                onClick={() => setEntryMode('single')}
              >
                Single
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={entryMode === 'bulk'}
                className={`admin-mod-tab${entryMode === 'bulk' ? ' is-active' : ''}`}
                onClick={() => setEntryMode('bulk')}
              >
                Bulk Paste
              </button>
            </div>
          </div>

          <form className="admin-mod-form" onSubmit={handleAddSubmit}>
            {entryMode === 'single' ? (
              <label className="admin-mod-field">
                <span className="admin-mod-label">Word or Phrase (Bengali / Banglish / English)</span>
                <input
                  type="text"
                  className="admin-mod-input"
                  value={termInput}
                  onChange={(e) => setTermInput(e.target.value)}
                  placeholder="e.g. মাগি, khanki, send nudes"
                  disabled={!canWrite || globalBusy || migrationRequired}
                  required
                />
              </label>
            ) : (
              <label className="admin-mod-field">
                <span className="admin-mod-label">Words or Phrases (one per line or comma-separated)</span>
                <textarea
                  className="admin-mod-textarea"
                  rows={4}
                  value={bulkInput}
                  onChange={(e) => setBulkInput(e.target.value)}
                  placeholder={'মাগি\nখানকি\nkhanki\nsend nudes'}
                  disabled={!canWrite || globalBusy || migrationRequired}
                  required
                />
              </label>
            )}

            <div className="admin-mod-row">
              <label className="admin-mod-field">
                <span className="admin-mod-label">Category</span>
                <select
                  className="admin-mod-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ModerationCategory)}
                  disabled={!canWrite || globalBusy}
                >
                  {MODERATION_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="admin-mod-field">
                <span className="admin-mod-label">Match Mode</span>
                <select
                  className="admin-mod-select"
                  value={matchMode}
                  onChange={(e) => setMatchMode(e.target.value as ModerationMatchMode)}
                  disabled={!canWrite || globalBusy}
                >
                  {MODERATION_MATCH_MODES.map((m) => (
                    <option key={m} value={m}>
                      {MATCH_MODE_LABELS[m]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="admin-mod-row">
              <label className="admin-mod-field">
                <span className="admin-mod-label">Applies To</span>
                <select
                  className="admin-mod-select"
                  value={scope}
                  onChange={(e) => setScope(e.target.value as ModerationScope)}
                  disabled={!canWrite || globalBusy}
                >
                  {MODERATION_SCOPES.map((s) => (
                    <option key={s} value={s}>
                      {SCOPE_LABELS[s]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="admin-mod-field">
                <span className="admin-mod-label">Action</span>
                <select
                  className="admin-mod-select"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as ModerationSeverity)}
                  disabled={!canWrite || globalBusy}
                >
                  {MODERATION_SEVERITIES.map((sev) => (
                    <option key={sev} value={sev}>
                      {SEVERITY_LABELS[sev]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="admin-mod-field">
              <span className="admin-mod-label">Admin Note (optional)</span>
              <input
                type="text"
                className="admin-mod-input"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Context or reason for adding"
                disabled={!canWrite || globalBusy}
              />
            </label>

            <div className="admin-mod-actions">
              <button
                type="submit"
                className={`admin-btn admin-btn-primary${saving ? ' is-fetching' : ''}`}
                disabled={!canWrite || globalBusy || migrationRequired}
                aria-busy={saving}
              >
                {saving
                  ? entryMode === 'single'
                    ? 'Adding Rule…'
                    : 'Importing…'
                  : entryMode === 'single'
                    ? 'Add Filter Rule'
                    : 'Import All Rules'}
              </button>
            </div>
          </form>
        </article>

        <article className="admin-card">
          <div className="admin-panel-head">
            <div className="admin-panel-head-copy">
              <h3 className="admin-panel-title">Live Filter Tester</h3>
              <p className="admin-mod-hint">
                Verify any Bengali name, Banglish handle, or letter snippet against all active rules.
              </p>
            </div>
          </div>

          <form className="admin-mod-form" onSubmit={handleRunTest}>
            <label className="admin-mod-field">
              <span className="admin-mod-label">Test Context</span>
              <select
                className="admin-mod-select"
                value={testTarget}
                onChange={(e) => setTestTarget(e.target.value as ModerationTarget)}
              >
                <option value="NAMES">Name / Handle Field</option>
                <option value="LETTERS">Letter Content</option>
              </select>
            </label>

            <label className="admin-mod-field">
              <span className="admin-mod-label">Sample Input</span>
              <textarea
                className="admin-mod-textarea"
                rows={4}
                value={testText}
                onChange={(e) => setTestText(e.target.value)}
                placeholder="Type a name or sentence to test..."
              />
            </label>

            <div className="admin-mod-actions">
              {testResult && (
                <button
                  type="button"
                  className="admin-btn admin-btn-ghost"
                  onClick={() => {
                    setTestText('');
                    setTestResult(null);
                  }}
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                className={`admin-btn${testing ? ' is-fetching' : ''}`}
                disabled={testing || !testText.trim()}
                aria-busy={testing}
              >
                {testing ? 'Checking…' : 'Run Filter Check'}
              </button>
            </div>
          </form>

          {testResult && (
            <div
              className={`admin-mod-test-result ${
                testResult.allowed
                  ? 'is-allow'
                  : testResult.action === 'QUARANTINE'
                    ? 'is-quarantine'
                    : 'is-block'
              }`}
              aria-live="polite"
            >
              <strong>
                {testResult.allowed
                  ? 'ALLOWED — No rules triggered'
                  : testResult.action === 'QUARANTINE'
                    ? 'QUARANTINED — Held silently from recipient'
                    : 'BLOCKED — Rejected immediately'}
              </strong>
              {testResult.matches.length > 0 && (
                <ul className="admin-mod-match-list">
                  {testResult.matches.map((m, i) => (
                    <li key={`${m.normalizedTerm}-${i}`}>
                      Matched <strong>{m.term}</strong> ({CATEGORY_LABELS[m.category]} ·{' '}
                      {MATCH_MODE_LABELS[m.matchMode]})
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </article>
      </section>

      <section className="admin-card admin-mod-table-panel" aria-label="Active filter ledger">
        <div className="admin-panel-head">
          <div className="admin-panel-head-copy">
            <h3 className="admin-panel-title">Active Filter Ledger ({filteredTerms.length})</h3>
          </div>
          <div className="admin-mod-filters">
            <input
              type="search"
              className="admin-mod-input admin-mod-search"
              aria-label="Search filter rules"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search words..."
            />
            <select
              className="admin-mod-select"
              aria-label="Filter by category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as 'ALL' | ModerationCategory)}
            >
              <option value="ALL">All Categories</option>
              {MODERATION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
            <select
              className="admin-mod-select"
              aria-label="Filter by scope"
              value={filterScope}
              onChange={(e) => setFilterScope(e.target.value as 'ALL_SCOPES' | ModerationScope)}
            >
              <option value="ALL_SCOPES">All Scopes</option>
              {MODERATION_SCOPES.map((s) => (
                <option key={s} value={s}>
                  {SCOPE_LABELS[s]}
                </option>
              ))}
            </select>
            <select
              className="admin-mod-select"
              aria-label="Filter by status"
              value={filterActive}
              onChange={(e) => setFilterActive(e.target.value as 'ALL' | 'ACTIVE' | 'PAUSED')}
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
            </select>
          </div>
        </div>

        <AdminDataTable
          data={filteredTerms}
          columns={columns}
          getRowId={(item) => item.termId}
          getRowClassName={(item) => (item.isActive ? undefined : 'admin-mod-row-paused')}
          isFetching={refreshing}
          ariaLabel="Active moderation filter rules"
          emptyMessage={
            terms.length === 0
              ? 'No filter rules stored yet. Load the starter safety pack above or add your first word.'
              : 'No rules match the current search or filters.'
          }
          emptyAction={
            hasActiveFilters && terms.length > 0 ? (
              <button type="button" className="admin-btn admin-btn-sm" onClick={clearFilters}>
                Clear filters
              </button>
            ) : undefined
          }
        />
      </section>
    </div>
  );
}
