'use client';

import React, { useMemo, useState } from 'react';
import '@/app/styles/shared-links.css';
import { ArrowLeftIcon, SealLinkIcon } from '@/components/icons/PostalIcons';
import { Button } from '@/components/ui/primitives';
import { SkeletonLine } from '@/components/ui/AsyncPrimitives';
import type { SharedLinkListItem } from '@/lib/postal/shared-link-types';
import type { DeskUser } from '@/types/desk';
import { RevokeSharedLinkModal } from './shared/RevokeSharedLinkModal';
import { SharedLinkPreviewModal } from './shared/SharedLinkPreviewModal';
import { SharedLinkRow } from './shared/SharedLinkRow';
import { useSharedLinks } from './shared/useSharedLinks';

type StatusFilter = 'all' | 'active' | 'opened' | 'replied' | 'revoked';

function resolveEffectiveStatus(item: SharedLinkListItem, nowMs: number) {
  if (item.status === 'LOCKED' && (!item.unlockAtMs || item.unlockAtMs <= nowMs)) {
    return 'SEALED' as const;
  }
  return item.status;
}

interface SharedLinksViewProps {
  user: DeskUser | null;
  onBackToProfile: () => void;
  onOpenDesk: () => void;
  onToast?: (msg: string) => void;
}

export function SharedLinksView({ user, onBackToProfile, onOpenDesk, onToast }: SharedLinksViewProps) {
  const s = useSharedLinks(user?.id, onToast);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [previewSlug, setPreviewSlug] = useState<string | null>(null);
  const [revokeSlug, setRevokeSlug] = useState<string | null>(null);

  const counts = useMemo(() => {
    const out = { all: s.items.length, active: 0, opened: 0, replied: 0, revoked: 0 };
    for (const item of s.items) {
      const status = resolveEffectiveStatus(item, s.nowMs);
      if (status === 'LOCKED' || status === 'SEALED' || status === 'FROZEN') out.active += 1;
      else if (status === 'OPENED') out.opened += 1;
      else if (status === 'REPLIED') out.replied += 1;
      else if (status === 'REVOKED') out.revoked += 1;
    }
    return out;
  }, [s.items, s.nowMs]);

  const filteredItems = useMemo(() => {
    if (filter === 'all') return s.items;
    return s.items.filter((item) => {
      const status = resolveEffectiveStatus(item, s.nowMs);
      if (filter === 'active') return status === 'LOCKED' || status === 'SEALED' || status === 'FROZEN';
      if (filter === 'opened') return status === 'OPENED';
      if (filter === 'replied') return status === 'REPLIED';
      return status === 'REVOKED';
    });
  }, [s.items, s.nowMs, filter]);

  if (!user) {
    return (
      <div className="shared-links-page">
        <div className="shared-links-ledger">
          <div className="shared-links-empty-inner">
            <h1 className="shared-links-title">Sealed Links</h1>
            <p className="shared-links-subtitle">Sign in to view sealed links.</p>
          </div>
        </div>
      </div>
    );
  }

  const previewItem = previewSlug ? s.items.find((r) => r.slug === previewSlug) ?? null : null;
  const revokeItem = revokeSlug ? s.items.find((r) => r.slug === revokeSlug) ?? null : null;

  const filterOptions: ReadonlyArray<{ id: StatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'active', label: 'Sealed', count: counts.active },
    { id: 'opened', label: 'Opened', count: counts.opened },
    { id: 'replied', label: 'Replied', count: counts.replied },
    { id: 'revoked', label: 'Revoked', count: counts.revoked },
  ];

  return (
    <div className="shared-links-page">
      <header className="shared-links-bar">
        <Button
          variant="secondary"
          size="sm"
          className="shared-links-ctrl-btn shared-links-back-btn"
          aria-label="Back to Profile"
          leftIcon={<ArrowLeftIcon className="btn-svg-ico btn-ico-sm" />}
          onClick={onBackToProfile}
        >
          <span className="shared-links-back-label">Profile</span>
        </Button>

        <div className="shared-links-heading-group">
          <h1 className="shared-links-title">Sealed Links</h1>
          {s.quota ? (
            <div
              className="shared-links-quota-inline"
              aria-label="Sealed link quota"
              title={
                s.quota.isExempt
                  ? 'Admin accounts are exempt from sealed link limits'
                  : 'Resets daily at 00:00 UTC · monthly on the 1st at 00:00 UTC'
              }
            >
              {s.quota.isExempt ? (
                <span>Unlimited (Admin)</span>
              ) : (
                <>
                  <span>{s.quota.remainingToday}/{s.quota.dailyLimit} today</span>
                  <span className="shared-links-dot" aria-hidden="true">·</span>
                  <span>{s.quota.remainingThisMonth}/{s.quota.monthlyLimit} month</span>
                  <span className="shared-links-dot" aria-hidden="true">·</span>
                  <span>Resets 00:00 UTC</span>
                </>
              )}
            </div>
          ) : null}
        </div>

        <Button
          variant="primary"
          size="sm"
          className="shared-links-ctrl-btn shared-links-new-btn"
          leftIcon={<SealLinkIcon className="btn-svg-ico btn-ico-sm" />}
          onClick={onOpenDesk}
        >
          New Link
        </Button>
      </header>

      {s.statusFeedback ? (
        <div
          className={`shared-links-feedback${s.statusFeedback.tone === 'error' ? ' is-error' : ''}`}
          role={s.statusFeedback.tone === 'error' ? 'alert' : 'status'}
        >
          {s.statusFeedback.message}
        </div>
      ) : null}

      <section className="shared-links-ledger" aria-label="Sealed links list">
        {!s.loading && !s.error && s.items.length > 0 ? (
          <div className="shared-links-filters" role="tablist" aria-label="Filter sealed links">
            {filterOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={filter === opt.id}
                className={`shared-links-filter-tab${filter === opt.id ? ' is-active' : ''}`}
                onClick={() => setFilter(opt.id)}
              >
                <span>{opt.label}</span>
                <span className="shared-links-filter-count">{opt.count}</span>
              </button>
            ))}
          </div>
        ) : null}

        {s.loading ? (
          <div className="shared-links-skeleton-list" aria-busy="true" aria-label="Loading sealed links">
            {Array.from({ length: 3 }, (_, idx) => (
              <div key={idx} className="skel-ledger-row">
                <div className="skel-stack skel-grow">
                  <SkeletonLine width="42%" height={14} />
                  <SkeletonLine width="64%" height={10} />
                </div>
                <div className="skel-row">
                  <SkeletonLine width={72} height={28} />
                  <SkeletonLine width={64} height={28} />
                </div>
              </div>
            ))}
          </div>
        ) : s.error ? (
          <div className="shared-links-empty-inner">
            <p className="shared-link-error-text" role="alert">{s.error}</p>
            <Button
              variant="secondary"
              size="sm"
              className="shared-links-ctrl-btn"
              onClick={() => void s.loadLinks()}
            >
              Retry
            </Button>
          </div>
        ) : s.items.length === 0 ? (
          <div className="shared-links-empty-inner">
            <div className="shared-links-empty-mark" aria-hidden="true">
              <SealLinkIcon className="btn-svg-ico" />
            </div>
            <h2 className="shared-link-row-title">No sealed links yet</h2>
            <Button
              variant="primary"
              size="md"
              className="shared-links-ctrl-btn"
              onClick={onOpenDesk}
            >
              Open Writing Desk
            </Button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="shared-links-empty-inner">
            <p className="shared-links-subtitle">No links in this view.</p>
            <Button
              variant="secondary"
              size="sm"
              className="shared-links-ctrl-btn"
              onClick={() => setFilter('all')}
            >
              Show All
            </Button>
          </div>
        ) : (
          <div className="shared-links-rows">
            {filteredItems.map((item, idx) => (
              <SharedLinkRow
                key={item.linkId}
                item={item}
                index={idx}
                nowMs={s.nowMs}
                copied={s.copiedSlug === item.slug}
                revoking={s.revokingSlug === item.slug}
                unfreezing={s.unfreezingSlug === item.slug}
                onPreview={(row) => setPreviewSlug(row.slug)}
                onCopy={(row) => void s.copyLink(row)}
                onShare={(row) => void s.shareLink(row)}
                onUnfreeze={(row) => void s.unfreezeLink(row)}
                onRequestRevoke={(row) => {
                  s.clearRevokeError();
                  setRevokeSlug(row.slug);
                }}
              />
            ))}
          </div>
        )}

        {s.nextCursor ? (
          <div className="shared-links-more-row">
            <Button
              variant="secondary"
              size="sm"
              className="shared-links-ctrl-btn"
              disabled={s.loadingMore}
              onClick={() => void s.loadMore()}
            >
              {s.loadingMore ? 'Loading…' : 'Load more'}
            </Button>
          </div>
        ) : null}
      </section>

      <SharedLinkPreviewModal
        item={previewItem}
        nowMs={s.nowMs}
        copied={Boolean(previewItem && s.copiedSlug === previewItem.slug)}
        onClose={() => setPreviewSlug(null)}
        onCopy={(row) => void s.copyLink(row)}
      />
      <RevokeSharedLinkModal
        item={revokeItem}
        pending={Boolean(revokeItem && s.revokingSlug === revokeItem.slug)}
        error={s.revokeError}
        onCancel={() => {
          if (s.revokingSlug) return;
          s.clearRevokeError();
          setRevokeSlug(null);
        }}
        onConfirm={(row) => {
          void s.confirmRevoke(row).then((ok) => {
            if (ok) setRevokeSlug(null);
          });
        }}
      />
    </div>
  );
}
