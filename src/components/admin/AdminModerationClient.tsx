'use client';

import { useMemo, useState, type FormEvent } from 'react';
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
  const [terms, setTerms] = useState<ModerationTermRecord[]>(initialTerms);
  const [statusMessage, setStatusMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);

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
  const [testing, setTesting] = useState(false);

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

  async function refreshTerms() {
    setBusy(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/admin/moderation', { cache: 'no-store' });
      const data = (await res.json()) as { terms?: ModerationTermRecord[]; error?: string };
      if (!res.ok) {
        setStatusMessage({ tone: 'err', text: data.error || 'Could not load filter rules.' });
        return;
      }
      setTerms(data.terms ?? []);
    } catch {
      setStatusMessage({ tone: 'err', text: 'Network error while refreshing filter rules.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canWrite || busy) return;
    setStatusMessage(null);

    if (entryMode === 'single') {
      const trimmed = termInput.trim();
      if (trimmed.length < 2) {
        setStatusMessage({ tone: 'err', text: 'Enter at least 2 characters.' });
        return;
      }
      setBusy(true);
      try {
        const res = await fetch('/api/admin/moderation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create',
            term: trimmed,
            category,
            matchMode,
            scope,
            severity,
            notes: notes.trim() || undefined,
          }),
        });
        const data = (await res.json()) as { term?: ModerationTermRecord; error?: string };
        if (!res.ok || !data.term) {
          setStatusMessage({ tone: 'err', text: data.error || 'Could not add word.' });
          return;
        }
        setTerms((prev) => [data.term!, ...prev]);
        setTermInput('');
        setNotes('');
        setStatusMessage({ tone: 'ok', text: `Added "${data.term.term}" to the active safety filter.` });
      } catch {
        setStatusMessage({ tone: 'err', text: 'Network error while saving term.' });
      } finally {
        setBusy(false);
      }
      return;
    }

    const rawBulk = bulkInput.trim();
    if (rawBulk.length < 2) {
      setStatusMessage({ tone: 'err', text: 'Paste at least one word or phrase.' });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bulk',
          rawTerms: rawBulk,
          category,
          matchMode,
          scope,
          severity,
          notes: notes.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        inserted?: number;
        skipped?: number;
        terms?: ModerationTermRecord[];
        error?: string;
      };
      if (!res.ok) {
        setStatusMessage({ tone: 'err', text: data.error || 'Bulk import failed.' });
        return;
      }
      if (data.terms) setTerms(data.terms);
      setBulkInput('');
      setNotes('');
      setStatusMessage({
        tone: 'ok',
        text: `Added ${data.inserted ?? 0} new rule(s)${data.skipped ? ` (${data.skipped} duplicates skipped)` : ''}.`,
      });
    } catch {
      setStatusMessage({ tone: 'err', text: 'Network error during bulk import.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSeedDefaults() {
    if (!canWrite || busy) return;
    setBusy(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/admin/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed_defaults' }),
      });
      const data = (await res.json()) as {
        inserted?: number;
        totalSeeds?: number;
        terms?: ModerationTermRecord[];
        error?: string;
      };
      if (!res.ok) {
        setStatusMessage({ tone: 'err', text: data.error || 'Could not seed starter pack.' });
        return;
      }
      if (data.terms) setTerms(data.terms);
      setStatusMessage({
        tone: 'ok',
        text:
          (data.inserted ?? 0) > 0
            ? `Loaded ${data.inserted} starter Bengali & safety rules into the database.`
            : 'All starter safety rules are already present.',
      });
    } catch {
      setStatusMessage({ tone: 'err', text: 'Network error while loading starter pack.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(item: ModerationTermRecord) {
    if (!canWrite || busy) return;
    setBusy(true);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/admin/moderation/${encodeURIComponent(item.termId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      const data = (await res.json()) as { term?: ModerationTermRecord; error?: string };
      if (!res.ok || !data.term) {
        setStatusMessage({ tone: 'err', text: data.error || 'Could not update rule.' });
        return;
      }
      setTerms((prev) => prev.map((t) => (t.termId === item.termId ? data.term! : t)));
    } catch {
      setStatusMessage({ tone: 'err', text: 'Network error while updating rule.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleSeverity(item: ModerationTermRecord) {
    if (!canWrite || busy) return;
    const nextSeverity: ModerationSeverity = item.severity === 'BLOCK' ? 'QUARANTINE' : 'BLOCK';
    setBusy(true);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/admin/moderation/${encodeURIComponent(item.termId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ severity: nextSeverity }),
      });
      const data = (await res.json()) as { term?: ModerationTermRecord; error?: string };
      if (!res.ok || !data.term) {
        setStatusMessage({ tone: 'err', text: data.error || 'Could not change severity.' });
        return;
      }
      setTerms((prev) => prev.map((t) => (t.termId === item.termId ? data.term! : t)));
    } catch {
      setStatusMessage({ tone: 'err', text: 'Network error while updating severity.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item: ModerationTermRecord) {
    if (!canWrite || busy) return;
    setBusy(true);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/admin/moderation/${encodeURIComponent(item.termId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setStatusMessage({ tone: 'err', text: data.error || 'Could not delete rule.' });
        return;
      }
      setTerms((prev) => prev.filter((t) => t.termId !== item.termId));
      setStatusMessage({ tone: 'ok', text: `Removed "${item.term}".` });
    } catch {
      setStatusMessage({ tone: 'err', text: 'Network error while deleting rule.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleRunTest(e: FormEvent) {
    e.preventDefault();
    if (!testText.trim() || testing) return;
    setTesting(true);
    try {
      const res = await fetch('/api/admin/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test',
          text: testText,
          target: testTarget,
        }),
      });
      const data = (await res.json()) as { decision?: ModerationDecision; error?: string };
      if (res.ok && data.decision) {
        setTestResult(data.decision);
      }
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="admin-page-eyebrow">Community Protection</p>
          <h2 className="admin-page-title">Safety &amp; Word Filter</h2>
        </div>
        <div className="admin-head-actions">
          {canWrite && (
            <button
              type="button"
              className="admin-btn admin-btn-primary"
              onClick={handleSeedDefaults}
              disabled={busy || migrationRequired}
            >
              Load Starter Safety Pack
            </button>
          )}
          <button
            type="button"
            className="admin-btn"
            onClick={refreshTerms}
            disabled={busy || migrationRequired}
          >
            Refresh
          </button>
        </div>
      </header>

      {migrationRequired && (
        <div className="admin-mod-banner is-error">
          Database table <code>content_moderation_terms</code> has not been created yet. Run
          migration <code>drizzle/0016_content_moderation_terms.sql</code> on Postgres. Until then,
          the built-in starter safety pack is protecting names and letters automatically.
        </div>
      )}

      {statusMessage && (
        <div
          className={`admin-mod-banner ${statusMessage.tone === 'err' ? 'is-error' : 'is-ok'}`}
          role="status"
        >
          {statusMessage.text}
        </div>
      )}

      <section className="admin-kpi-grid" aria-label="Safety filter summary">
        <div className="admin-kpi-card">
          <span className="admin-kpi-label">Total Filter Rules</span>
          <strong className="admin-kpi-value">{stats.total}</strong>
          <span className="admin-kpi-sub">Bengali, Banglish &amp; English</span>
        </div>
        <div className="admin-kpi-card">
          <span className="admin-kpi-label">Active Rules</span>
          <strong className="admin-kpi-value">{stats.active}</strong>
          <span className="admin-kpi-sub">Enforced in real time</span>
        </div>
        <div className="admin-kpi-card">
          <span className="admin-kpi-label">Name &amp; Handle Guards</span>
          <strong className="admin-kpi-value">{stats.nameRules}</strong>
          <span className="admin-kpi-sub">Signup, profile, handles &amp; sender</span>
        </div>
        <div className="admin-kpi-card">
          <span className="admin-kpi-label">Letter Body Guards</span>
          <strong className="admin-kpi-value">{stats.letterRules}</strong>
          <span className="admin-kpi-sub">Salutation, body &amp; closing</span>
        </div>
      </section>

      <section className="admin-mod-grid">
        <div className="admin-panel">
          <div className="admin-panel-head">
            <div>
              <h3 className="admin-panel-title">Add Blocked Word, Slang or Phrase</h3>
              <p className="admin-mod-hint">
                Automatically normalizes Bengali spelling variants, zero-width characters,
                leetspeak (e.g. m4gi), and spaced letters (k.h.a.n.k.i).
              </p>
            </div>
            <div className="admin-mod-mode-tabs">
              <button
                type="button"
                className={`admin-mod-tab${entryMode === 'single' ? ' is-active' : ''}`}
                onClick={() => setEntryMode('single')}
              >
                Single
              </button>
              <button
                type="button"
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
                  disabled={!canWrite || busy || migrationRequired}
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
                  disabled={!canWrite || busy || migrationRequired}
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
                  disabled={!canWrite || busy}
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
                  disabled={!canWrite || busy}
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
                  disabled={!canWrite || busy}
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
                  disabled={!canWrite || busy}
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
                disabled={!canWrite || busy}
              />
            </label>

            <div className="admin-mod-actions">
              <button
                type="submit"
                className="admin-btn admin-btn-primary"
                disabled={!canWrite || busy || migrationRequired}
              >
                {entryMode === 'single' ? 'Add Filter Rule' : 'Import All Rules'}
              </button>
            </div>
          </form>
        </div>

        <div className="admin-panel">
          <div className="admin-panel-head">
            <div>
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
              <button type="submit" className="admin-btn" disabled={testing || !testText.trim()}>
                {testing ? 'Checking...' : 'Run Filter Check'}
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
        </div>
      </section>

      <section className="admin-panel admin-mod-table-panel">
        <div className="admin-panel-head">
          <div>
            <h3 className="admin-panel-title">Active Filter Ledger ({filteredTerms.length})</h3>
          </div>
          <div className="admin-mod-filters">
            <input
              type="search"
              className="admin-mod-input admin-mod-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search words..."
            />
            <select
              className="admin-mod-select"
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
              value={filterActive}
              onChange={(e) => setFilterActive(e.target.value as 'ALL' | 'ACTIVE' | 'PAUSED')}
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
            </select>
          </div>
        </div>

        {filteredTerms.length === 0 ? (
          <p className="admin-mod-empty">
            {terms.length === 0
              ? 'No filter rules stored yet. Click "Load Starter Safety Pack" above or add your first word.'
              : 'No rules match the current search or filters.'}
          </p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Word / Phrase</th>
                  <th>Category</th>
                  <th>Match</th>
                  <th>Scope</th>
                  <th>Action</th>
                  <th>Status</th>
                  {canWrite && <th>Manage</th>}
                </tr>
              </thead>
              <tbody>
                {filteredTerms.map((item) => (
                  <tr key={item.termId} className={item.isActive ? '' : 'admin-mod-row-paused'}>
                    <td>
                      <div className="admin-mod-term-cell">
                        <strong>{item.term}</strong>
                        {item.notes && <span className="admin-mod-note">{item.notes}</span>}
                      </div>
                    </td>
                    <td>
                      <span className="admin-mod-pill">{CATEGORY_LABELS[item.category]}</span>
                    </td>
                    <td>{MATCH_MODE_LABELS[item.matchMode]}</td>
                    <td>{SCOPE_LABELS[item.scope]}</td>
                    <td>
                      <button
                        type="button"
                        className={`admin-mod-pill is-clickable ${
                          item.severity === 'BLOCK' ? 'tone-block' : 'tone-quarantine'
                        }`}
                        disabled={!canWrite || busy}
                        onClick={() => handleToggleSeverity(item)}
                        title="Click to toggle between Block and Quarantine"
                      >
                        {SEVERITY_LABELS[item.severity]}
                      </button>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`admin-mod-pill is-clickable ${
                          item.isActive ? 'tone-active' : 'tone-paused'
                        }`}
                        disabled={!canWrite || busy}
                        onClick={() => handleToggleActive(item)}
                      >
                        {item.isActive ? 'Active' : 'Paused'}
                      </button>
                    </td>
                    {canWrite && (
                      <td>
                        <button
                          type="button"
                          className="admin-mod-del-btn"
                          disabled={busy}
                          onClick={() => handleDelete(item)}
                        >
                          Remove
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
