'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { RefreshIcon } from '@/components/icons/PostalIcons';
import {
  PROMPT_KINDS,
  PROMPT_LANGS,
  PROMPT_MOODS,
  type AdminPromptRecord,
} from '@/lib/admin/prompt-types';
import {
  useAdminPromptsQuery,
  useBulkCreatePromptsMutation,
  useCreatePromptMutation,
  useDeletePromptMutation,
  useSeedPromptsMutation,
  useUpdatePromptMutation,
} from '@/lib/admin/use-admin-queries';
import type {
  RandomNoteKind,
  RandomNoteLanguage,
  RandomNoteMood,
} from '@/types/random-notes';
import { AdminDataTable, type AdminColumnDef } from './AdminDataTable';
import { AdminInfoTip } from './AdminTooltip';

const LANG_LABELS: Record<RandomNoteLanguage, string> = {
  en: 'English',
  bn: 'Bengali',
};

const KIND_LABELS: Record<RandomNoteKind, string> = {
  note: 'Postcard Note',
  question: 'Question',
};

const MOOD_LABELS: Record<RandomNoteMood, string> = {
  warm: 'Warm',
  nostalgic: 'Nostalgic',
  rainy: 'Rainy',
  travel: 'Travel',
  evening: 'Evening',
  cheerful: 'Cheerful',
  curious: 'Curious',
};

export function AdminPromptsClient({
  initialPrompts,
  canWrite,
}: {
  initialPrompts: AdminPromptRecord[];
  canWrite: boolean;
}) {
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [entryMode, setEntryMode] = useState<'single' | 'bulk'>('single');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [slugInput, setSlugInput] = useState('');
  const [bodyInput, setBodyInput] = useState('');
  const [bulkInput, setBulkInput] = useState('');
  const [lang, setLang] = useState<RandomNoteLanguage>('en');
  const [kind, setKind] = useState<RandomNoteKind>('note');
  const [mood, setMood] = useState<RandomNoteMood>('warm');

  const [search, setSearch] = useState('');
  const [filterLang, setFilterLang] = useState<'ALL' | RandomNoteLanguage>('ALL');
  const [filterKind, setFilterKind] = useState<'ALL' | RandomNoteKind>('ALL');
  const [filterMood, setFilterMood] = useState<'ALL' | RandomNoteMood>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL');

  const {
    data: prompts = initialPrompts,
    isFetching: refreshing,
    error: queryError,
    refetch,
  } = useAdminPromptsQuery({ initialData: initialPrompts });

  const createMutation = useCreatePromptMutation();
  const bulkMutation = useBulkCreatePromptsMutation();
  const seedMutation = useSeedPromptsMutation();
  const updateMutation = useUpdatePromptMutation();
  const deleteMutation = useDeletePromptMutation();

  const saving = createMutation.isPending || bulkMutation.isPending || (editingId !== null && updateMutation.isPending);
  const seeding = seedMutation.isPending;
  const globalBusy = refreshing || saving || seeding;
  const busyPromptId = updateMutation.isPending
    ? updateMutation.variables?.promptId ?? null
    : deleteMutation.isPending
      ? deleteMutation.variables ?? null
      : null;

  const displayBanner =
    banner ??
    (queryError instanceof Error ? { tone: 'err' as const, text: queryError.message } : null);

  const hasActiveFilters =
    search.trim().length > 0 ||
    filterLang !== 'ALL' ||
    filterKind !== 'ALL' ||
    filterMood !== 'ALL' ||
    filterStatus !== 'ALL';

  const stats = useMemo(() => {
    let active = 0;
    let bn = 0;
    let en = 0;
    const moods = new Set<RandomNoteMood>();
    for (const p of prompts) {
      if (p.isActive) active += 1;
      if (p.lang === 'bn') bn += 1;
      else en += 1;
      moods.add(p.mood);
    }
    return { total: prompts.length, active, bn, en, moodCount: moods.size };
  }, [prompts]);

  const filteredPrompts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prompts.filter((p) => {
      if (filterLang !== 'ALL' && p.lang !== filterLang) return false;
      if (filterKind !== 'ALL' && p.kind !== filterKind) return false;
      if (filterMood !== 'ALL' && p.mood !== filterMood) return false;
      if (filterStatus === 'ACTIVE' && !p.isActive) return false;
      if (filterStatus === 'PAUSED' && p.isActive) return false;
      if (q) {
        const hay = `${p.body} ${p.slug} ${p.mood} ${p.kind}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [prompts, search, filterLang, filterKind, filterMood, filterStatus]);

  function resetForm() {
    setEditingId(null);
    setSlugInput('');
    setBodyInput('');
    setBulkInput('');
  }

  function startEdit(prompt: AdminPromptRecord) {
    setBanner(null);
    setEntryMode('single');
    setEditingId(prompt.promptId);
    setSlugInput(prompt.slug);
    setBodyInput(prompt.body);
    setLang(prompt.lang);
    setKind(prompt.kind);
    setMood(prompt.mood);
  }

  function clearFilters() {
    setSearch('');
    setFilterLang('ALL');
    setFilterKind('ALL');
    setFilterMood('ALL');
    setFilterStatus('ALL');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canWrite || globalBusy) return;
    setBanner(null);

    if (editingId) {
      const trimmedBody = bodyInput.trim();
      if (trimmedBody.length < 4) {
        setBanner({ tone: 'err', text: 'Prompt text must be at least 4 characters.' });
        return;
      }
      try {
        const updated = await updateMutation.mutateAsync({
          promptId: editingId,
          patch: {
            slug: slugInput.trim() || undefined,
            lang,
            kind,
            mood,
            body: trimmedBody,
          },
        });
        resetForm();
        setBanner({ tone: 'ok', text: `Updated prompt "${updated.slug}".` });
      } catch (err) {
        setBanner({
          tone: 'err',
          text: err instanceof Error ? err.message : 'Could not update prompt.',
        });
      }
      return;
    }

    if (entryMode === 'single') {
      const trimmedBody = bodyInput.trim();
      if (trimmedBody.length < 4) {
        setBanner({ tone: 'err', text: 'Prompt text must be at least 4 characters.' });
        return;
      }
      try {
        const created = await createMutation.mutateAsync({
          slug: slugInput.trim() || undefined,
          lang,
          kind,
          mood,
          body: trimmedBody,
        });
        resetForm();
        setBanner({ tone: 'ok', text: `Added prompt "${created.slug}".` });
      } catch (err) {
        setBanner({
          tone: 'err',
          text: err instanceof Error ? err.message : 'Could not add prompt.',
        });
      }
      return;
    }

    const rawLines = bulkInput.trim();
    if (rawLines.length < 4) {
      setBanner({ tone: 'err', text: 'Paste at least one prompt line.' });
      return;
    }
    try {
      const res = await bulkMutation.mutateAsync({ rawLines, lang, kind, mood });
      resetForm();
      setBanner({
        tone: 'ok',
        text: `Imported ${res.inserted ?? 0} prompt(s)${res.skipped ? ` (${res.skipped} skipped)` : ''}.`,
      });
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Bulk import failed.',
      });
    }
  }

  async function handleSeedDefaults() {
    if (!canWrite || globalBusy) return;
    setBanner(null);
    try {
      const res = await seedMutation.mutateAsync();
      setBanner({
        tone: 'ok',
        text:
          (res.inserted ?? 0) > 0
            ? `Seeded ${res.inserted} starter prompt(s) into Postgres.`
            : 'All starter prompts are already present.',
      });
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not seed starter prompts.',
      });
    }
  }

  async function handleToggleActive(prompt: AdminPromptRecord) {
    if (!canWrite || busyPromptId !== null) return;
    setBanner(null);
    try {
      await updateMutation.mutateAsync({
        promptId: prompt.promptId,
        patch: { isActive: !prompt.isActive },
      });
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not toggle prompt status.',
      });
    }
  }

  async function handleDelete(prompt: AdminPromptRecord) {
    if (!canWrite || busyPromptId !== null) return;
    setConfirmDeleteId(null);
    setBanner(null);
    try {
      await deleteMutation.mutateAsync(prompt.promptId);
      if (editingId === prompt.promptId) resetForm();
      setBanner({ tone: 'ok', text: `Deleted prompt "${prompt.slug}".` });
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not delete prompt.',
      });
    }
  }

  const columns = useMemo<AdminColumnDef<AdminPromptRecord>[]>(() => {
    const base: AdminColumnDef<AdminPromptRecord>[] = [
      {
        id: 'body',
        accessorFn: (row) => row.body,
        header: 'Prompt Copy',
        cell: ({ row }) => (
          <div className="admin-mod-term-cell">
            <span>{row.original.body}</span>
            <span className="admin-mod-note admin-mono">{row.original.slug}</span>
          </div>
        ),
      },
      {
        id: 'lang',
        accessorFn: (row) => LANG_LABELS[row.lang],
        header: 'Language',
        cell: ({ row }) => (
          <span className="admin-tag">{LANG_LABELS[row.original.lang]}</span>
        ),
      },
      {
        id: 'kind',
        accessorFn: (row) => KIND_LABELS[row.kind],
        header: 'Kind',
        cell: ({ row }) => (
          <span className="admin-nowrap">{KIND_LABELS[row.original.kind]}</span>
        ),
      },
      {
        id: 'mood',
        accessorFn: (row) => MOOD_LABELS[row.mood],
        header: 'Mood',
        cell: ({ row }) => (
          <span className="admin-mod-pill">{MOOD_LABELS[row.original.mood]}</span>
        ),
      },
      {
        id: 'isActive',
        accessorFn: (row) => (row.isActive ? 1 : 0),
        header: 'Status',
        cell: ({ row }) => {
          const item = row.original;
          const rowBusy = busyPromptId === item.promptId;
          return (
            <button
              type="button"
              className={`admin-mod-pill is-clickable ${
                item.isActive ? 'tone-active' : 'tone-paused'
              }`}
              disabled={!canWrite || rowBusy}
              onClick={() => void handleToggleActive(item)}
              title="Click to toggle active status"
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
          const rowBusy = busyPromptId === item.promptId;
          const confirmingDelete = confirmDeleteId === item.promptId;
          if (confirmingDelete) {
            return (
              <span className="admin-mod-manage-group">
                <button
                  type="button"
                  className="admin-mod-del-btn is-confirm"
                  disabled={rowBusy}
                  onClick={() => void handleDelete(item)}
                >
                  {rowBusy ? 'Deleting…' : 'Confirm'}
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
            );
          }
          return (
            <span className="admin-mod-manage-group">
              <button
                type="button"
                className="admin-btn admin-btn-ghost admin-btn-sm"
                disabled={rowBusy}
                onClick={() => startEdit(item)}
              >
                Edit
              </button>
              <button
                type="button"
                className="admin-mod-del-btn"
                disabled={rowBusy}
                onClick={() => setConfirmDeleteId(item.promptId)}
              >
                Remove
              </button>
            </span>
          );
        },
      });
    }

    return base;
  }, [canWrite, busyPromptId, confirmDeleteId]);

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="admin-page-eyebrow">Admin Control · Product Content</p>
          <h2 className="admin-page-title">Postal Prompts Editor</h2>
        </div>
        <div className="admin-head-actions">
          {!canWrite && <span className="admin-tag warn">Read-Only</span>}
          {canWrite && (
            <button
              type="button"
              className={`admin-btn admin-btn-primary${seeding ? ' is-fetching' : ''}`}
              disabled={globalBusy}
              aria-busy={seeding}
              onClick={() => void handleSeedDefaults()}
            >
              {seeding ? 'Seeding…' : 'Seed Starter Prompts'}
            </button>
          )}
          <button
            type="button"
            className={`admin-btn${refreshing ? ' is-fetching' : ''}`}
            disabled={globalBusy}
            aria-busy={refreshing}
            onClick={() => {
              setBanner(null);
              void refetch();
            }}
          >
            <RefreshIcon className="admin-btn-ico" />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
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

      <section className="admin-kpi-grid" aria-label="Prompt catalog summary">
        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Total Prompts</p>
            <AdminInfoTip
              title="Database Catalog"
              text="All postcard notes and writing questions stored in postal_prompts."
            />
          </div>
          <p className="admin-kpi-value">{stats.total}</p>
          <p className="admin-kpi-sub">Served via /api/prompts</p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Active Prompts</p>
            <AdminInfoTip
              title="Live Rotation"
              text="Only active prompts appear to correspondents. Paused prompts stay in the ledger."
            />
          </div>
          <p className="admin-kpi-value">{stats.active}</p>
          <p className="admin-kpi-sub">In live desk rotation</p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Bengali / English</p>
            <AdminInfoTip
              title="Language Balance"
              text="Distribution across Bengali (bn) and English (en) prompt pools."
            />
          </div>
          <p className="admin-kpi-value">
            {stats.bn} / {stats.en}
          </p>
          <p className="admin-kpi-sub">Bengali vs English</p>
        </article>

        <article className="admin-card">
          <div className="admin-kpi-head">
            <p className="admin-kpi-label">Moods Covered</p>
            <AdminInfoTip
              title="Mood Variety"
              text={`Out of ${PROMPT_MOODS.length} supported moods (warm, nostalgic, rainy, travel, evening, cheerful, curious).`}
            />
          </div>
          <p className="admin-kpi-value">
            {stats.moodCount} / {PROMPT_MOODS.length}
          </p>
          <p className="admin-kpi-sub">Editorial tone tags</p>
        </article>
      </section>

      {canWrite && (
        <section className="admin-card admin-chart-card" aria-label="Prompt editor form">
          <div className="admin-panel-head">
            <div className="admin-panel-head-copy">
              <h3 className="admin-panel-title">
                {editingId ? 'Edit Prompt' : 'Add Postal Prompt or Question'}
              </h3>
              <p className="admin-mod-hint">
                Public clients cache prompt lists for 5 minutes (<code>max-age=300</code>).
              </p>
            </div>
            {!editingId && (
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
            )}
          </div>

          <form className="admin-mod-form" onSubmit={handleSubmit}>
            <div className="admin-mod-row">
              <label className="admin-mod-field">
                <span className="admin-mod-label">Language</span>
                <select
                  className="admin-mod-select"
                  value={lang}
                  onChange={(e) => setLang(e.target.value as RandomNoteLanguage)}
                  disabled={globalBusy}
                >
                  {PROMPT_LANGS.map((code) => (
                    <option key={code} value={code}>
                      {LANG_LABELS[code]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="admin-mod-field">
                <span className="admin-mod-label">Kind</span>
                <select
                  className="admin-mod-select"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as RandomNoteKind)}
                  disabled={globalBusy}
                >
                  {PROMPT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="admin-mod-row">
              <label className="admin-mod-field">
                <span className="admin-mod-label">Mood</span>
                <select
                  className="admin-mod-select"
                  value={mood}
                  onChange={(e) => setMood(e.target.value as RandomNoteMood)}
                  disabled={globalBusy}
                >
                  {PROMPT_MOODS.map((m) => (
                    <option key={m} value={m}>
                      {MOOD_LABELS[m]}
                    </option>
                  ))}
                </select>
              </label>

              {(editingId || entryMode === 'single') && (
                <label className="admin-mod-field">
                  <span className="admin-mod-label">Slug (optional)</span>
                  <input
                    type="text"
                    className="admin-mod-input admin-mono"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="Auto-generated if left blank"
                    disabled={globalBusy}
                  />
                </label>
              )}
            </div>

            {editingId || entryMode === 'single' ? (
              <label className="admin-mod-field">
                <span className="admin-mod-label">Prompt Body (4–500 characters)</span>
                <textarea
                  className="admin-mod-textarea"
                  rows={3}
                  value={bodyInput}
                  onChange={(e) => setBodyInput(e.target.value)}
                  placeholder="Write a warm postcard note or thoughtful writing question..."
                  disabled={globalBusy}
                  required
                />
              </label>
            ) : (
              <label className="admin-mod-field">
                <span className="admin-mod-label">Bulk Prompts (one prompt per line)</span>
                <textarea
                  className="admin-mod-textarea"
                  rows={4}
                  value={bulkInput}
                  onChange={(e) => setBulkInput(e.target.value)}
                  placeholder={'Tell me about the rainiest afternoon you remember.\nWhat small kindness stayed with you this week?'}
                  disabled={globalBusy}
                  required
                />
              </label>
            )}

            <div className="admin-mod-actions">
              {(editingId || bodyInput || bulkInput || slugInput) && (
                <button
                  type="button"
                  className="admin-btn admin-btn-ghost"
                  onClick={resetForm}
                  disabled={globalBusy}
                >
                  {editingId ? 'Cancel Edit' : 'Clear'}
                </button>
              )}
              <button
                type="submit"
                className={`admin-btn admin-btn-primary${saving ? ' is-fetching' : ''}`}
                disabled={globalBusy}
                aria-busy={saving}
              >
                {saving
                  ? editingId
                    ? 'Saving…'
                    : entryMode === 'single'
                      ? 'Adding…'
                      : 'Importing…'
                  : editingId
                    ? 'Save Changes'
                    : entryMode === 'single'
                      ? 'Add Prompt'
                      : 'Import Prompts'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="admin-card" aria-label="Prompts ledger">
        <div className="admin-panel-head">
          <div className="admin-panel-head-copy">
            <h3 className="admin-panel-title">Prompt Ledger ({filteredPrompts.length})</h3>
          </div>
          <div className="admin-mod-filters">
            <input
              type="search"
              className="admin-mod-input admin-mod-search"
              aria-label="Search prompts"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search copy or slug..."
            />
            <select
              className="admin-mod-select"
              aria-label="Filter by language"
              value={filterLang}
              onChange={(e) => setFilterLang(e.target.value as 'ALL' | RandomNoteLanguage)}
            >
              <option value="ALL">All Languages</option>
              {PROMPT_LANGS.map((code) => (
                <option key={code} value={code}>
                  {LANG_LABELS[code]}
                </option>
              ))}
            </select>
            <select
              className="admin-mod-select"
              aria-label="Filter by kind"
              value={filterKind}
              onChange={(e) => setFilterKind(e.target.value as 'ALL' | RandomNoteKind)}
            >
              <option value="ALL">All Kinds</option>
              {PROMPT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
            <select
              className="admin-mod-select"
              aria-label="Filter by mood"
              value={filterMood}
              onChange={(e) => setFilterMood(e.target.value as 'ALL' | RandomNoteMood)}
            >
              <option value="ALL">All Moods</option>
              {PROMPT_MOODS.map((m) => (
                <option key={m} value={m}>
                  {MOOD_LABELS[m]}
                </option>
              ))}
            </select>
            <select
              className="admin-mod-select"
              aria-label="Filter by status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'ALL' | 'ACTIVE' | 'PAUSED')}
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
            </select>
          </div>
        </div>

        <AdminDataTable
          data={filteredPrompts}
          columns={columns}
          getRowId={(item) => item.promptId}
          getRowClassName={(item) => (item.isActive ? undefined : 'admin-mod-row-paused')}
          isFetching={refreshing}
          ariaLabel="Postal prompts ledger table"
          emptyMessage={
            prompts.length === 0
              ? 'No prompts stored in Postgres yet. Seed the starter pack above or add your first prompt.'
              : 'No prompts match the current search or filters.'
          }
          emptyAction={
            hasActiveFilters && prompts.length > 0 ? (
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
