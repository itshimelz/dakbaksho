'use client';

import { useMemo, useState } from 'react';
import { RefreshIcon } from '@/components/icons/PostalIcons';
import { Button } from '@/components/ui/primitives';
import type {
  EmailAdminSnapshot,
  EmailDeliveryLogRow,
  EmailDeliveryStatus,
  EmailPurpose,
} from '@/lib/email/controls';
import { AdminDataTable, type AdminColumnDef } from './AdminDataTable';
import { AdminEmailComposeModal } from './AdminEmailComposeModal';

const PURPOSE_LABELS: Record<EmailPurpose, string> = {
  verification: 'Verification',
  password_reset: 'Password Reset',
  welcome: 'Welcome',
  admin_test: 'Admin Test',
  admin_announcement: 'Admin Email',
};

const STATUS_LABELS: Record<EmailDeliveryStatus, string> = {
  sent: 'Sent',
  blocked_disabled: 'Paused',
  blocked_quota: 'Daily cap',
  blocked_cooldown: 'Cooldown',
  blocked_domain: 'Blocked domain',
  blocked_missing_key: 'Missing key',
  failed: 'Failed',
};

function formatTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AdminEmailClient({
  initialSnapshot,
  adminEmail,
  canEdit,
}: {
  initialSnapshot: EmailAdminSnapshot;
  adminEmail: string;
  canEdit: boolean;
}) {
  const [snapshot, setSnapshot] = useState<EmailAdminSnapshot>(initialSnapshot);
  const [emailSendingEnabled, setEmailSendingEnabled] = useState(
    initialSnapshot.settings.emailSendingEnabled
  );
  const [verificationEnabled, setVerificationEnabled] = useState(
    initialSnapshot.settings.verificationEnabled
  );
  const [passwordResetEnabled, setPasswordResetEnabled] = useState(
    initialSnapshot.settings.passwordResetEnabled
  );
  const [welcomeEnabled, setWelcomeEnabled] = useState(initialSnapshot.settings.welcomeEnabled);
  const [requireVerifiedEmail, setRequireVerifiedEmail] = useState(
    initialSnapshot.settings.requireVerifiedEmail
  );
  const [dailySendCap, setDailySendCap] = useState(String(initialSnapshot.settings.dailySendCap));
  const [cooldownSeconds, setCooldownSeconds] = useState(
    String(initialSnapshot.settings.cooldownSeconds)
  );
  const [hourlyPerEmailCap, setHourlyPerEmailCap] = useState(
    String(initialSnapshot.settings.hourlyPerEmailCap)
  );
  const [hourlyPerIpCap, setHourlyPerIpCap] = useState(
    String(initialSnapshot.settings.hourlyPerIpCap)
  );
  const [blockedDomainsText, setBlockedDomainsText] = useState(
    initialSnapshot.settings.blockedDomains.join('\n')
  );
  const [busy, setBusy] = useState<'refresh' | 'save' | 'test' | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const syncForm = (next: EmailAdminSnapshot) => {
    setSnapshot(next);
    setEmailSendingEnabled(next.settings.emailSendingEnabled);
    setVerificationEnabled(next.settings.verificationEnabled);
    setPasswordResetEnabled(next.settings.passwordResetEnabled);
    setWelcomeEnabled(next.settings.welcomeEnabled);
    setRequireVerifiedEmail(next.settings.requireVerifiedEmail);
    setDailySendCap(String(next.settings.dailySendCap));
    setCooldownSeconds(String(next.settings.cooldownSeconds));
    setHourlyPerEmailCap(String(next.settings.hourlyPerEmailCap));
    setHourlyPerIpCap(String(next.settings.hourlyPerIpCap));
    setBlockedDomainsText(next.settings.blockedDomains.join('\n'));
  };

  const handleRefresh = async () => {
    setBusy('refresh');
    setNotice(null);
    try {
      const res = await fetch('/api/admin/email', { cache: 'no-store' });
      const data = (await res.json().catch(() => null)) as
        | { snapshot?: EmailAdminSnapshot; error?: string }
        | null;
      if (!res.ok || !data?.snapshot) {
        const fallback =
          res.status === 401 || res.status === 403
            ? 'Session expired or missing permission to view email controls.'
            : res.status === 429
              ? 'Too many refresh requests. Please wait a moment.'
              : `Could not refresh email stats (HTTP ${res.status}).`;
        setNotice({ tone: 'err', text: data?.error || fallback });
        return;
      }
      syncForm(data.snapshot);
    } catch {
      setNotice({ tone: 'err', text: 'Network error refreshing email stats.' });
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setBusy('save');
    setNotice(null);
    try {
      const res = await fetch('/api/admin/email', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emailSendingEnabled,
          verificationEnabled,
          passwordResetEnabled,
          welcomeEnabled,
          requireVerifiedEmail,
          dailySendCap: Math.max(1, Math.min(100, Number(dailySendCap) || 85)),
          cooldownSeconds: Math.max(30, Math.min(600, Number(cooldownSeconds) || 60)),
          hourlyPerEmailCap: Math.max(1, Math.min(10, Number(hourlyPerEmailCap) || 3)),
          hourlyPerIpCap: Math.max(1, Math.min(30, Number(hourlyPerIpCap) || 5)),
          blockedDomains: blockedDomainsText,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { snapshot?: EmailAdminSnapshot; error?: string }
        | null;
      if (!res.ok || !data?.snapshot) {
        const fallback =
          res.status === 401 || res.status === 403
            ? 'Session expired or missing system:write permission.'
            : res.status === 429
              ? 'Too many updates. Please wait a moment and try again.'
              : `Failed to save email controls (HTTP ${res.status}).`;
        setNotice({ tone: 'err', text: data?.error || fallback });
        return;
      }
      syncForm(data.snapshot);
      setNotice({ tone: 'ok', text: 'Email and authentication controls saved.' });
    } catch {
      setNotice({ tone: 'err', text: 'Network error saving controls.' });
    } finally {
      setBusy(null);
    }
  };

  const handleSendTest = async () => {
    if (!canEdit) return;
    setBusy('test');
    setNotice(null);
    try {
      const res = await fetch('/api/admin/email', { method: 'POST' });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string; snapshot?: EmailAdminSnapshot }
        | null;
      if (data?.snapshot) {
        syncForm(data.snapshot);
      }
      if (!res.ok) {
        const fallback =
          res.status === 401 || res.status === 403
            ? 'Session expired or missing permission to send test mail.'
            : res.status === 503
              ? 'RESEND_API_KEY is missing on this server.'
              : res.status === 429
                ? 'Cooldown or daily quota reached. Wait before sending another test email.'
                : `Could not send test email (HTTP ${res.status}).`;
        setNotice({ tone: 'err', text: data?.error || fallback });
        return;
      }
      setNotice({ tone: 'ok', text: `Test email sent to ${adminEmail}.` });
    } catch {
      setNotice({ tone: 'err', text: 'Network error sending test email.' });
    } finally {
      setBusy(null);
    }
  };

  const remainingToday = Math.max(
    0,
    snapshot.settings.dailySendCap - snapshot.todayStats.sentTotal
  );

  const columns = useMemo<AdminColumnDef<EmailDeliveryLogRow>[]>(
    () => [
      {
        id: 'time',
        header: 'Time',
        cell: ({ row }) => <span>{formatTime(row.original.createdAt)}</span>,
      },
      {
        id: 'purpose',
        header: 'Type',
        cell: ({ row }) => (
          <span>{PURPOSE_LABELS[row.original.purpose] ?? row.original.purpose}</span>
        ),
      },
      {
        id: 'recipient',
        header: 'Recipient',
        cell: ({ row }) => <code>{row.original.recipientMasked}</code>,
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`admin-status-pill ${
              row.original.status === 'sent'
                ? 'is-ok'
                : row.original.status === 'failed' ||
                    row.original.status === 'blocked_missing_key'
                  ? 'is-bad'
                  : 'is-warn'
            }`}
          >
            {STATUS_LABELS[row.original.status] ?? row.original.status}
          </span>
        ),
      },
      {
        id: 'reason',
        header: 'Notes',
        cell: ({ row }) => <span>{row.original.reason || row.original.resendId || '—'}</span>,
      },
    ],
    []
  );

  return (
    <div className="admin-page-stack">
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Email &amp; Auth Controls</h1>
          <p className="admin-page-subtitle">
            Automated no-reply mail via Resend ({snapshot.fromEmail}).
            {snapshot.replyTo ? ` Replies route to ${snapshot.replyTo}.` : ''}
          </p>
        </div>
        <div className="admin-head-actions">
          <Button
            variant="secondary"
            size="sm"
            disabled={busy !== null}
            onClick={handleRefresh}
          >
            <RefreshIcon className="admin-btn-ico" />
            <span>{busy === 'refresh' ? 'Refreshing...' : 'Refresh'}</span>
          </Button>
          {canEdit && (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy !== null || !snapshot.resendConfigured}
                onClick={handleSendTest}
              >
                <span>{busy === 'test' ? 'Sending...' : 'Send test to me'}</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={busy !== null || !snapshot.resendConfigured}
                onClick={() => setComposeOpen(true)}
              >
                <span>Compose email</span>
              </Button>
            </>
          )}
        </div>
      </header>

      {notice && (
        <div
          className={`admin-alert${notice.tone === 'ok' ? ' is-ok' : ''}`}
          role={notice.tone === 'err' ? 'alert' : 'status'}
        >
          {notice.text}
        </div>
      )}

      <section className="admin-kpi-grid" aria-label="Today's email metrics">
        <div className="admin-kpi-card">
          <div className="admin-kpi-head">
            <span className="admin-kpi-label">Sent Today (UTC)</span>
          </div>
          <div className="admin-kpi-value">
            {snapshot.todayStats.sentTotal} / {snapshot.settings.dailySendCap}
          </div>
          <div className="admin-kpi-sub">
            Verify {snapshot.todayStats.byPurpose.verification} · Reset{' '}
            {snapshot.todayStats.byPurpose.password_reset} · Welcome{' '}
            {snapshot.todayStats.byPurpose.welcome}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-head">
            <span className="admin-kpi-label">Daily Headroom</span>
          </div>
          <div className="admin-kpi-value">{remainingToday}</div>
          <div className="admin-kpi-sub">Resend free tier hard cap: 100 / day</div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-head">
            <span className="admin-kpi-label">Blocked / Failed</span>
          </div>
          <div className="admin-kpi-value">
            {snapshot.todayStats.blockedTotal + snapshot.todayStats.failedTotal}
          </div>
          <div className="admin-kpi-sub">
            Blocked {snapshot.todayStats.blockedTotal} · Failed {snapshot.todayStats.failedTotal}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-head">
            <span className="admin-kpi-label">Resend Key</span>
          </div>
          <div className="admin-kpi-value">
            {snapshot.resendConfigured ? 'Ready' : 'Missing'}
          </div>
          <div className="admin-kpi-sub">
            {snapshot.resendConfigured
              ? 'RESEND_API_KEY detected in runtime'
              : 'Set RESEND_API_KEY to enable sending'}
          </div>
        </div>
      </section>

      <section className="admin-card">
        <h2 className="admin-section-title">Sending &amp; Verification Policy</h2>
        <form className="admin-page-stack" onSubmit={handleSave}>
          <div className="admin-kv-list">
            <label className={`admin-kv-row admin-email-toggle-row${canEdit ? '' : ' is-readonly'}`}>
              <span className="admin-kv-key">Automated email sending (master switch)</span>
              <input
                type="checkbox"
                checked={emailSendingEnabled}
                disabled={!canEdit || busy !== null}
                onChange={(e) => setEmailSendingEnabled(e.target.checked)}
              />
            </label>
            <label className={`admin-kv-row admin-email-toggle-row${canEdit ? '' : ' is-readonly'}`}>
              <span className="admin-kv-key">Email verification on sign-up</span>
              <input
                type="checkbox"
                checked={verificationEnabled}
                disabled={!canEdit || busy !== null}
                onChange={(e) => setVerificationEnabled(e.target.checked)}
              />
            </label>
            <label className={`admin-kv-row admin-email-toggle-row${canEdit ? '' : ' is-readonly'}`}>
              <span className="admin-kv-key">Password reset emails</span>
              <input
                type="checkbox"
                checked={passwordResetEnabled}
                disabled={!canEdit || busy !== null}
                onChange={(e) => setPasswordResetEnabled(e.target.checked)}
              />
            </label>
            <label className={`admin-kv-row admin-email-toggle-row${canEdit ? '' : ' is-readonly'}`}>
              <span className="admin-kv-key">Welcome email after registration</span>
              <input
                type="checkbox"
                checked={welcomeEnabled}
                disabled={!canEdit || busy !== null}
                onChange={(e) => setWelcomeEnabled(e.target.checked)}
              />
            </label>
            <label className={`admin-kv-row admin-email-toggle-row${canEdit ? '' : ' is-readonly'}`}>
              <span className="admin-kv-key">
                Require verified email before sign-in (admins exempt)
              </span>
              <input
                type="checkbox"
                checked={requireVerifiedEmail}
                disabled={!canEdit || busy !== null}
                onChange={(e) => setRequireVerifiedEmail(e.target.checked)}
              />
            </label>
          </div>

          <div className="admin-email-grid">
            <label className="admin-broadcast-field">
              <span className="admin-kpi-label">Daily Send Cap (1–100)</span>
              <input
                type="number"
                min={1}
                max={100}
                className="admin-input"
                disabled={!canEdit || busy !== null}
                value={dailySendCap}
                onChange={(e) => setDailySendCap(e.target.value)}
              />
            </label>
            <label className="admin-broadcast-field">
              <span className="admin-kpi-label">Cooldown (seconds, 30–600)</span>
              <input
                type="number"
                min={30}
                max={600}
                className="admin-input"
                disabled={!canEdit || busy !== null}
                value={cooldownSeconds}
                onChange={(e) => setCooldownSeconds(e.target.value)}
              />
            </label>
            <label className="admin-broadcast-field">
              <span className="admin-kpi-label">Max / Email / Hour (1–10)</span>
              <input
                type="number"
                min={1}
                max={10}
                className="admin-input"
                disabled={!canEdit || busy !== null}
                value={hourlyPerEmailCap}
                onChange={(e) => setHourlyPerEmailCap(e.target.value)}
              />
            </label>
            <label className="admin-broadcast-field">
              <span className="admin-kpi-label">Max / IP / Hour (1–30)</span>
              <input
                type="number"
                min={1}
                max={30}
                className="admin-input"
                disabled={!canEdit || busy !== null}
                value={hourlyPerIpCap}
                onChange={(e) => setHourlyPerIpCap(e.target.value)}
              />
            </label>
          </div>

          <label className="admin-broadcast-field">
            <span className="admin-kpi-label">
              Additional Blocked Signup Domains (one per line)
            </span>
            <textarea
              rows={4}
              className="admin-input"
              placeholder={'mailinator.com\ntemp-domain.example'}
              disabled={!canEdit || busy !== null}
              value={blockedDomainsText}
              onChange={(e) => setBlockedDomainsText(e.target.value)}
            />
          </label>

          {canEdit && (
            <div className="admin-head-actions">
              <Button type="submit" variant="primary" size="sm" disabled={busy !== null}>
                <span>{busy === 'save' ? 'Saving...' : 'Save controls'}</span>
              </Button>
            </div>
          )}
        </form>
      </section>

      <section className="admin-card">
        <h2 className="admin-section-title">Recent Delivery Log</h2>
        <AdminDataTable
          data={snapshot.recentLogs}
          columns={columns}
          getRowId={(row) => row.logId}
          emptyMessage="No automated email events logged yet."
        />
      </section>

      {canEdit && (
        <AdminEmailComposeModal
          open={composeOpen}
          remainingToday={remainingToday}
          onClose={() => setComposeOpen(false)}
          onSent={(nextSnapshot, message) => {
            syncForm(nextSnapshot);
            setNotice({ tone: 'ok', text: message });
          }}
        />
      )}
    </div>
  );
}
