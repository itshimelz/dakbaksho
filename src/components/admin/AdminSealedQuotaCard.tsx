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
        title: 'Reset All Sealed Link Limits?',
        message:
          'Reset daily and monthly sealed link limits for ALL users immediately? Existing sealed links will remain untouched.',
        confirmLabel: 'Reset All Limits',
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
          <h3 className="admin-panel-title">Sealed Link Limits &amp; On-Demand Reset</h3>
          <p className="admin-panel-meta" style={{ marginTop: 4 }}>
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
          className={feedback.tone === 'error' ? 'admin-alert' : 'admin-kv-row'}
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          style={
            feedback.tone === 'ok'
              ? {
                  marginBottom: 12,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid rgba(46, 125, 82, 0.35)',
                  background: 'rgba(46, 125, 82, 0.08)',
                }
              : { marginBottom: 12 }
          }
        >
          {feedback.text}
        </div>
      ) : null}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          alignItems: 'center',
          marginBottom: recentResets.length > 0 ? 12 : 0,
        }}
      >
        <input
          type="text"
          value={targetQuery}
          onChange={(e) => setTargetQuery(e.target.value)}
          placeholder="User ID, email, PO Box, or @handle"
          aria-label="Target user for single-user quota reset"
          style={{
            flex: '1 1 220px',
            minHeight: 36,
            padding: '6px 10px',
            borderRadius: 6,
            border: '1px solid rgba(128, 112, 92, 0.35)',
            background: 'transparent',
            color: 'inherit',
            fontSize: 13,
          }}
        />
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Optional audit note"
          aria-label="Optional reason for quota reset"
          maxLength={240}
          style={{
            flex: '1 1 180px',
            minHeight: 36,
            padding: '6px 10px',
            borderRadius: 6,
            border: '1px solid rgba(128, 112, 92, 0.35)',
            background: 'transparent',
            color: 'inherit',
            fontSize: 13,
          }}
        />
        <button
          type="button"
          className="admin-btn"
          disabled={submitting !== null}
          onClick={() => void runReset('USER')}
        >
          {submitting === 'USER' ? 'Resetting…' : 'Reset User Limit'}
        </button>
        <button
          type="button"
          className="admin-btn"
          disabled={submitting !== null}
          onClick={() => void runReset('ALL')}
          style={{
            borderColor: 'rgba(139, 38, 53, 0.55)',
          }}
        >
          {submitting === 'ALL' ? 'Resetting All…' : 'Reset All Users'}
        </button>
      </div>

      {recentResets.length > 0 ? (
        <div className="admin-kv-list" aria-label="Recent quota resets">
          {recentResets.slice(0, 3).map((entry) => (
            <div key={entry.resetId} className="admin-kv-row">
              <span className="admin-kv-key">
                {entry.scope === 'ALL' ? 'All Users Reset' : `User Reset (${entry.targetUserId})`}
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
