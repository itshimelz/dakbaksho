'use client';

import { useMemo, useState } from 'react';
import { RefreshIcon } from '@/components/icons/PostalIcons';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Button } from '@/components/ui/primitives';
import type {
  AdminBroadcastSnapshot,
  BroadcastAudience,
  BroadcastCategory,
  BroadcastHistoryRow,
  SendBroadcastResult,
} from '@/lib/admin/broadcasts';
import { AdminDataTable, type AdminColumnDef } from './AdminDataTable';

interface BroadcastTemplate {
  id: string;
  label: string;
  category: BroadcastCategory;
  title: string;
  body: string;
  url: string;
}

const TEMPLATES: readonly BroadcastTemplate[] = [
  {
    id: 'update',
    label: 'New Changes',
    category: 'update',
    title: 'Fresh Updates on Dakbaksho',
    body: 'We just rolled out new stationery, smoother sealed letters, and fresh polish. Come take a look.',
    url: '/',
  },
  {
    id: 'stationery',
    label: 'New Stamps & Paper',
    category: 'update',
    title: 'New Stamps & Stationery Arrived',
    body: 'Fresh postal stamps and letter papers are now stocked at your desk. Try them on your next letter.',
    url: '/collection',
  },
  {
    id: 'sealed-links',
    label: 'Sealed Links',
    category: 'update',
    title: 'Send a Wax-Sealed Link Anywhere',
    body: 'Create a private 1-to-1 sealed link, hold it until a special date, and share it with anyone.',
    url: '/profile/shared',
  },
  {
    id: 'android-update',
    label: 'Android App Update',
    category: 'update',
    title: 'New Dakbaksho Android Update',
    body: 'A smoother, faster native Android update is ready. Open Settings to check for updates.',
    url: '/settings',
  },
  {
    id: 'event',
    label: 'Event / Occasion',
    category: 'event',
    title: 'Special Postal Edition on Dakbaksho',
    body: 'Celebrate the occasion with a wax-sealed letter to someone you care about.',
    url: '/',
  },
  {
    id: 'new-year',
    label: 'New Year Wishes',
    category: 'congratulations',
    title: 'Happy New Year from Dakbaksho',
    body: 'Wishing you a warm year ahead. Seal a note for someone who made last year brighter.',
    url: '/',
  },
  {
    id: 'eid',
    label: 'Eid Mubarak',
    category: 'congratulations',
    title: 'Eid Mubarak from Dakbaksho',
    body: 'Sending warm wishes to you and your loved ones. Post a heartfelt Eid letter from your desk today.',
    url: '/',
  },
  {
    id: 'boishakh',
    label: 'Pohela Boishakh',
    category: 'congratulations',
    title: 'Shubho Noboborsho from Dakbaksho',
    body: 'Celebrate the Bengali New Year with a keepsake letter sealed in crimson wax.',
    url: '/',
  },
  {
    id: 'weekend-prompt',
    label: 'Weekend Prompt',
    category: 'event',
    title: 'A Quiet Moment to Write',
    body: 'Slow down this weekend and drop a thoughtful letter to someone who hasn’t heard from you in a while.',
    url: '/',
  },
  {
    id: 'congrats',
    label: 'Congratulations',
    category: 'congratulations',
    title: 'Warm Wishes from Dakbaksho',
    body: 'Wishing you joy and memorable moments ahead. Send a keepsake note from your desk today.',
    url: '/',
  },
  {
    id: 'maintenance',
    label: 'Maintenance Notice',
    category: 'general',
    title: 'Brief Post Office Maintenance',
    body: 'Dakbaksho will undergo a short maintenance window shortly. Drafts and letters remain safe.',
    url: '/',
  },
];

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminBroadcastsClient({
  initialSnapshot,
  canSend,
}: {
  initialSnapshot: AdminBroadcastSnapshot;
  canSend: boolean;
}) {
  const confirm = useConfirm();
  const [snapshot, setSnapshot] = useState<AdminBroadcastSnapshot>(initialSnapshot);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [category, setCategory] = useState<BroadcastCategory>('event');
  const [audience, setAudience] = useState<BroadcastAudience>('self');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('/');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const selectedAudience = useMemo(
    () => snapshot.audiences.find((a) => a.id === audience) ?? snapshot.audiences[0],
    [snapshot.audiences, audience]
  );

  const selfAudience = useMemo(
    () => snapshot.audiences.find((a) => a.id === 'self'),
    [snapshot.audiences]
  );

  const allAudience = useMemo(
    () => snapshot.audiences.find((a) => a.id === 'all'),
    [snapshot.audiences]
  );

  const historyColumns = useMemo<AdminColumnDef<BroadcastHistoryRow>[]>(
    () => [
      {
        id: 'createdAt',
        accessorFn: (row) => row.createdAt,
        header: 'Sent At',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            {formatDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'category',
        accessorFn: (row) => row.category,
        header: 'Type',
        cell: ({ row }) => (
          <span className="admin-role-pill">{row.original.category}</span>
        ),
      },
      {
        id: 'title',
        accessorFn: (row) => row.title,
        header: 'Notification',
        cell: ({ row }) => (
          <div>
            <strong>{row.original.title}</strong>
            {row.original.body ? (
              <div className="admin-mod-note">{row.original.body}</div>
            ) : null}
          </div>
        ),
      },
      {
        id: 'audience',
        accessorFn: (row) => row.audience,
        header: 'Audience',
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">{row.original.audience}</span>
        ),
      },
      {
        id: 'sent',
        accessorFn: (row) => row.sent,
        header: 'Delivered',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="admin-mono admin-nowrap">
            {formatNumber(row.original.sent)} / {formatNumber(row.original.totalTargets)}
            {row.original.expiredPruned > 0
              ? ` (${row.original.expiredPruned} pruned)`
              : ''}
          </span>
        ),
      },
    ],
    []
  );

  async function handleRefresh() {
    setRefreshing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/broadcasts', { cache: 'no-store' });
      const data = (await res.json()) as { snapshot?: AdminBroadcastSnapshot; error?: string };
      if (!res.ok || !data.snapshot) {
        setFeedback({ tone: 'err', text: data.error || 'Unable to refresh broadcast stats.' });
        return;
      }
      setSnapshot(data.snapshot);
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while refreshing broadcast stats.' });
    } finally {
      setRefreshing(false);
    }
  }

  async function dispatchBroadcast(targetAudience: BroadcastAudience) {
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (cleanTitle.length < 3 || cleanTitle.length > 90) {
      setFeedback({ tone: 'err', text: 'Title must be between 3 and 90 characters.' });
      return;
    }
    if (cleanBody.length < 5 || cleanBody.length > 240) {
      setFeedback({ tone: 'err', text: 'Message body must be between 5 and 240 characters.' });
      return;
    }

    const audMeta = snapshot.audiences.find((a) => a.id === targetAudience);
    if (!audMeta || audMeta.subscriptions === 0) {
      setFeedback({
        tone: 'err',
        text:
          targetAudience === 'self'
            ? 'No push subscription found for your account. Enable push in Settings first.'
            : 'No push subscribers match the selected audience.',
      });
      return;
    }

    if (targetAudience !== 'self') {
      const confirmed = await confirm({
        title: 'Send Push Broadcast?',
        message: `Send "${cleanTitle}" to ${formatNumber(audMeta.uniqueUsers)} users (${formatNumber(
          audMeta.subscriptions
        )} devices) in "${audMeta.label}"?`,
        confirmLabel: 'Send Broadcast',
        tone: 'primary',
      });
      if (!confirmed) return;
    }

    setSending(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/broadcasts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cleanTitle,
          body: cleanBody,
          category,
          audience: targetAudience,
          url: url.trim() || '/',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        result?: SendBroadcastResult;
        snapshot?: AdminBroadcastSnapshot;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.result) {
        setFeedback({ tone: 'err', text: data.error || 'Failed to send push notification.' });
        return;
      }
      if (data.snapshot) {
        setSnapshot(data.snapshot);
      }
      setFeedback({
        tone: 'ok',
        text: `Delivered to ${formatNumber(data.result.sent)} of ${formatNumber(
          data.result.totalTargets
        )} devices (${formatNumber(data.result.uniqueUsers)} users)${
          data.result.expiredPruned > 0
            ? ` · ${data.result.expiredPruned} expired subscriptions pruned.`
            : '.'
        }`,
      });
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while sending push broadcast.' });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-header">
        <div>
          <p className="admin-eyebrow">Postmaster Dispatch</p>
          <h2 className="admin-title">Push Broadcasts</h2>
          <p className="admin-subtitle">
            Send occasional announcements, feature updates, and celebratory notes to subscribed
            Web Push and Android FCM devices.
          </p>
        </div>
        <div className="admin-header-actions">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            <RefreshIcon className="btn-svg-ico btn-ico-xs" />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </Button>
        </div>
      </header>

      <section className="admin-kpi-grid" aria-label="Push delivery readiness">
        <article className="admin-card admin-kpi">
          <div className="admin-kpi-label">Reachable Devices</div>
          <div className="admin-kpi-value">{formatNumber(allAudience?.subscriptions ?? 0)}</div>
          <div className="admin-kpi-sub">
            {formatNumber(allAudience?.uniqueUsers ?? 0)} unique subscribed users
          </div>
        </article>

        <article className="admin-card admin-kpi">
          <div className="admin-kpi-label">Web Push (VAPID)</div>
          <div className="admin-kpi-value">
            {snapshot.vapidConfigured ? 'Ready' : 'Not Configured'}
          </div>
          <div className="admin-kpi-sub">
            {formatNumber(
              snapshot.audiences.find((a) => a.id === 'web')?.subscriptions ?? 0
            )}{' '}
            browser subscriptions
          </div>
        </article>

        <article className="admin-card admin-kpi">
          <div className="admin-kpi-label">Android Push (FCM)</div>
          <div className="admin-kpi-value">
            {snapshot.fcmConfigured ? 'Ready' : 'Not Configured'}
          </div>
          <div className="admin-kpi-sub">
            {formatNumber(
              snapshot.audiences.find((a) => a.id === 'android')?.subscriptions ?? 0
            )}{' '}
            Android app tokens
          </div>
        </article>

        <article className="admin-card admin-kpi">
          <div className="admin-kpi-label">Your Test Devices</div>
          <div className="admin-kpi-value">{formatNumber(selfAudience?.subscriptions ?? 0)}</div>
          <div className="admin-kpi-sub">Always test on yourself before broadcasting</div>
        </article>
      </section>

      <section className="admin-panel-grid" aria-label="Compose push notification">
        <article className="admin-card">
          <div className="admin-panel-head">
            <h3 className="admin-panel-title">Compose Announcement</h3>
            <span className="admin-panel-meta">
              {snapshot.pushConfigured ? 'Live delivery enabled' : 'Push keys missing'}
            </span>
          </div>

          <div className="admin-broadcast-templates">
            {TEMPLATES.map((tpl) => (
              <Button
                key={tpl.id}
                variant="tonal"
                size="sm"
                onClick={() => {
                  setCategory(tpl.category);
                  setTitle(tpl.title);
                  setBody(tpl.body);
                  setUrl(tpl.url);
                }}
              >
                {tpl.label}
              </Button>
            ))}
          </div>

          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="admin-mini-label">Category</span>
                <select
                  className="admin-input"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BroadcastCategory)}
                >
                  <option value="event">Event / Occasion</option>
                  <option value="update">New Changes / Update</option>
                  <option value="congratulations">Congratulations</option>
                  <option value="general">General Notice</option>
                </select>
              </label>

              <label style={{ display: 'grid', gap: 4 }}>
                <span className="admin-mini-label">Target Audience</span>
                <select
                  className="admin-input"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as BroadcastAudience)}
                >
                  {snapshot.audiences.map((aud) => (
                    <option key={aud.id} value={aud.id}>
                      {aud.label} ({formatNumber(aud.uniqueUsers)} users ·{' '}
                      {formatNumber(aud.subscriptions)} devices)
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label style={{ display: 'grid', gap: 4 }}>
              <span className="admin-mini-label">
                Notification Title ({title.trim().length}/90)
              </span>
              <input
                type="text"
                className="admin-input"
                maxLength={90}
                placeholder="e.g. Eid Mubarak from Dakbaksho"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>

            <label style={{ display: 'grid', gap: 4 }}>
              <span className="admin-mini-label">
                Message Body ({body.trim().length}/240)
              </span>
              <textarea
                className="admin-input"
                rows={3}
                maxLength={240}
                placeholder="Write a concise, warm message..."
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </label>

            <label style={{ display: 'grid', gap: 4 }}>
              <span className="admin-mini-label">Tap Destination Path (internal route)</span>
              <input
                type="text"
                className="admin-input"
                placeholder="/ or /letterbox or /atlas"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </label>

            {feedback ? (
              <div
                role="status"
                className={feedback.tone === 'err' ? 'admin-health-err' : 'admin-health-ok'}
                style={{ fontSize: '0.88rem', padding: '8px 10px', border: '1px solid currentColor' }}
              >
                {feedback.text}
              </div>
            ) : null}

            <div className="admin-broadcast-actions">
              <Button
                variant="outline"
                size="sm"
                disabled={!canSend || sending || !snapshot.pushConfigured}
                onClick={() => dispatchBroadcast('self')}
              >
                Send Test to Myself
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!canSend || sending || !snapshot.pushConfigured}
                onClick={() => dispatchBroadcast(audience)}
              >
                {sending
                  ? 'Sending…'
                  : audience === 'self'
                    ? 'Send to My Devices'
                    : `Broadcast to ${formatNumber(selectedAudience?.uniqueUsers ?? 0)} Users`}
              </Button>
            </div>
          </div>
        </article>

        <article className="admin-card">
          <div className="admin-panel-head">
            <h3 className="admin-panel-title">Live Notification Preview</h3>
            <span className="admin-panel-meta">{category}</span>
          </div>

          <div
            style={{
              padding: '14px 16px',
              border: '1px solid var(--admin-rule)',
              borderRadius: 6,
              background: 'var(--admin-bg)',
              display: 'grid',
              gap: 6,
              marginBottom: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', opacity: 0.7 }}>
              <span className="admin-mono">DAKBAKSHO · NOW</span>
              <span className="admin-mono">{url.trim() || '/'}</span>
            </div>
            <strong style={{ fontSize: '0.96rem' }}>
              {title.trim() || 'Your notification title appears here'}
            </strong>
            <span style={{ fontSize: '0.86rem', lineHeight: 1.45, opacity: 0.88 }}>
              {body.trim() || 'Write a short message for your subscribers.'}
            </span>
          </div>

          <p className="admin-subblock-title">Selected Segment Details</p>
          {selectedAudience ? (
            <div className="admin-kv-list">
              <div className="admin-kv-row">
                <span className="admin-kv-key">Segment</span>
                <span className="admin-kv-val">{selectedAudience.label}</span>
              </div>
              <div className="admin-kv-row">
                <span className="admin-kv-key">Unique Users</span>
                <span className="admin-kv-val">{formatNumber(selectedAudience.uniqueUsers)}</span>
              </div>
              <div className="admin-kv-row">
                <span className="admin-kv-key">Target Devices</span>
                <span className="admin-kv-val">{formatNumber(selectedAudience.subscriptions)}</span>
              </div>
              <div className="admin-kv-row">
                <span className="admin-kv-key">Description</span>
                <span className="admin-kv-val">{selectedAudience.description}</span>
              </div>
            </div>
          ) : null}
        </article>
      </section>

      <section className="admin-card" aria-label="Recent push broadcasts">
        <div className="admin-panel-head">
          <h3 className="admin-panel-title">Recent Push Broadcasts</h3>
          <span className="admin-panel-meta">Last 15 Dispatches</span>
        </div>

        <AdminDataTable
          data={snapshot.recentBroadcasts}
          columns={historyColumns}
          getRowId={(row) => row.id}
          initialSorting={[{ id: 'createdAt', desc: true }]}
          ariaLabel="Recent push broadcasts table"
          emptyMessage="No custom push broadcasts have been sent yet."
        />
      </section>
    </div>
  );
}
