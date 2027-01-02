'use client';

import { useEffect, useState } from 'react';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import {
  SHARED_LINK_DAILY_LIMIT,
  SHARED_LINK_MONTHLY_LIMIT,
} from '@/lib/postal/shared-link-types';

interface QuotaResetEntry {
  resetId: string;
  scope: 'ALL' | 'USER';
  targetUserId: string | null;
  resetByUserId: string | null;
  reason: string | null;
  resetAtMs: number;
}

function formatUtcTimestamp(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
      timeZoneName: 'short',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString();
  }
}

export function AdminSealedQuotaCard() {
  const confirm = useConfirm();
  const [latestGlobalResetAtMs, setLatestGlobalResetAtMs] = useState<number | null>(null);
  const [recentResets, setRecentResets] = useState<QuotaResetEntry[]>([]);
  const [targetQuery, setTargetQuery] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState<'ALL' | 'USER' | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  async function loadHistory() {
    try {
      const res = await fetch('/api/admin/shared-links/reset-quota', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!res.ok) return;
      const data = await res.json();
      setLatestGlobalResetAtMs(
        typeof data.latestGlobalResetAtMs === 'number' ? data.latestGlobalResetAtMs : null
      );
      if (Array.isArray(data.recentResets)) {
        setRecentResets(data.recentResets);
      }
    } catch {
      return;
    }
  }

  useEffect(() => {
    void loadHistory();
  }, []);

  async function runReset(scope: 'ALL' | 'USER') {
    if (scope === 'ALL') {
      const confirmed = await confirm({
        title: 'Reset all sealed link limits?',
        message:
          'Reset daily and monthly sealed link limits for all users immediately? Existing sealed links will remain untouched.',
        confirmLabel: 'Reset all limits',
        tone: 'danger',
      });
      if (!confirmed) return;
    } else if (!targetQuery.trim()) {
      setFeedback({
        tone: 'error',
        text: 'Enter a user ID, email, PO Box, or @handle to reset a specific correspondent.',
      });
      return;
    }

    setSubmitting(scope);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/shared-links/reset-quota', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          scope,
          targetQuery: scope === 'USER' ? targetQuery.trim() : undefined,
          reason: reason.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          tone: 'error',
          text: data.error || 'Unable to reset sealed link limits.',
        });
        return;
      }

      if (scope === 'ALL') {
        setFeedback({
          tone: 'ok',
          text: `All users' sealed link limits reset at ${formatUtcTimestamp(data.resetAtMs)}.`,
        });
      } else {
        setTargetQuery('');
        setFeedback({
          tone: 'ok',
          text: `Sealed link limits reset for ${data.targetLabel || data.targetUserId} at ${formatUtcTimestamp(data.resetAtMs)}.`,
        });
      }
      setReason('');
      await loadHistory();
    } catch {
      setFeedback({
        tone: 'error',
        text: 'Network error while resetting sealed link limits.',
      });
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <section className="admin-card" aria-label="Sealed link quota controls">
      <div className="admin-panel-head">
        <div>
          <h2 className="admin-panel-title">Sealed Link Limits &amp; On-Demand Reset</h2>
          <p className="admin-panel-meta admin-quota-meta">
            Standard cap: {SHARED_LINK_DAILY_LIMIT}/day · {SHARED_LINK_MONTHLY_LIMIT}/month · Auto-resets
            00:00 UTC (daily &amp; 1st of month) · Admins exempt
          </p>
        </div>
        {latestGlobalResetAtMs ? (
          <span className="admin-panel-meta">
            Last global reset: {formatUtcTimestamp(latestGlobalResetAtMs)}
          </span>
        ) : null}
      </div>

      {feedback ? (
        <div
          className={`admin-alert admin-quota-feedback${feedback.tone === 'ok' ? ' is-ok' : ''}`}
          role={feedback.tone === 'error' ? 'alert' : 'status'}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="admin-quota-form">
        <label className="admin-quota-field">
          <span className="admin-mini-label">Correspondent</span>
          <input
            type="text"
            className="admin-input"
            value={targetQuery}
            onChange={(e) => setTargetQuery(e.target.value)}
            placeholder="User ID, email, PO Box, or @handle"
          />
        </label>
        <label className="admin-quota-field">
          <span className="admin-mini-label">Audit Note (optional)</span>
          <input
            type="text"
            className="admin-input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for manual reset"
            maxLength={240}
          />
        </label>
        <button
          type="button"
          className="admin-btn"
          disabled={submitting !== null}
          onClick={() => void runReset('USER')}
        >
          {submitting === 'USER' ? 'Resetting…' : 'Reset user limit'}
        </button>
        <button
          type="button"
          className="admin-btn admin-btn-danger"
          disabled={submitting !== null}
          onClick={() => void runReset('ALL')}
        >
          {submitting === 'ALL' ? 'Resetting all…' : 'Reset all users'}
        </button>
      </div>

      {recentResets.length > 0 ? (
        <div className="admin-kv-list admin-quota-history" aria-label="Recent quota resets">
          {recentResets.slice(0, 3).map((entry) => (
            <div key={entry.resetId} className="admin-kv-row">
              <span className="admin-kv-key">
                {entry.scope === 'ALL' ? 'All users reset' : `User reset (${entry.targetUserId})`}
                {entry.reason ? ` — ${entry.reason}` : ''}
              </span>
              <span className="admin-kv-val">{formatUtcTimestamp(entry.resetAtMs)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
