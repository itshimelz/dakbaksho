'use client';

import React, { useEffect, useState } from 'react';
import { onlineManager, useIsFetching, useIsMutating } from '@tanstack/react-query';
import { Button } from '@/components/ui/primitives';

export function SkeletonLine({
  width = '100%',
  height = 12,
  className = '',
}: {
  width?: string | number;
  height?: number;
  className?: string;
}) {
  return (
    <span
      className={`async-skeleton-line${className ? ` ${className}` : ''}`}
      style={{
        width: typeof width === 'number' ? `${width}px` : width,
        height: `${height}px`,
      }}
      aria-hidden="true"
    />
  );
}

export function SkeletonCard({
  lines = 3,
  className = '',
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div
      className={`async-skeleton-card${className ? ` ${className}` : ''}`}
      aria-hidden="true"
    >
      <div className="async-skeleton-card-head">
        <SkeletonLine width="38%" height={11} />
        <SkeletonLine width={44} height={18} />
      </div>
      <div className="async-skeleton-card-body">
        {Array.from({ length: lines }, (_, idx) => (
          <SkeletonLine
            key={idx}
            width={idx === lines - 1 ? '62%' : idx === 0 ? '88%' : '100%'}
            height={idx === 0 ? 15 : 11}
          />
        ))}
      </div>
    </div>
  );
}

export function SkeletonEnvelopeGrid({
  count = 6,
  className = '',
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      className={`envelope-grid async-skeleton-grid${className ? ` ${className}` : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Loading mail"
    >
      {Array.from({ length: count }, (_, idx) => (
        <div key={idx} className="async-skeleton-envelope" aria-hidden="true">
          <div className="async-skeleton-envelope-top">
            <span className="async-skeleton-circle" />
            <div className="async-skeleton-meta">
              <SkeletonLine width="56%" height={10} />
              <SkeletonLine width="36%" height={9} />
            </div>
            <span className="async-skeleton-stamp" />
          </div>
          <div className="async-skeleton-envelope-mid">
            <SkeletonLine width="74%" height={16} />
            <SkeletonLine width="92%" height={11} />
            <SkeletonLine width="64%" height={11} />
          </div>
          <div className="async-skeleton-envelope-foot">
            <SkeletonLine width="42%" height={10} />
            <SkeletonLine width="24%" height={10} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TopSyncBar({ active }: { active?: boolean }) {
  const fetchingCount = useIsFetching();
  const mutatingCount = useIsMutating();
  const isBusy = Boolean(active) || fetchingCount > 0 || mutatingCount > 0;

  return (
    <div
      className={`async-top-sync-bar${isBusy ? ' is-active' : ''}`}
      role="progressbar"
      aria-label="Syncing with server"
      aria-hidden={!isBusy}
    >
      <span className="async-top-sync-bar-fill" />
    </div>
  );
}

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const syncStatus = () => {
      const nextOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      setOffline(!nextOnline);
      onlineManager.setOnline(nextOnline);
    };

    syncStatus();
    window.addEventListener('online', syncStatus);
    window.addEventListener('offline', syncStatus);
    return () => {
      window.removeEventListener('online', syncStatus);
      window.removeEventListener('offline', syncStatus);
    };
  }, []);

  if (!offline) return null;

  return (
    <div className="async-offline-banner" role="status" aria-live="polite">
      <span className="async-offline-dot" aria-hidden="true" />
      <span>Offline — showing saved mail. Changes will sync once reconnected.</span>
    </div>
  );
}

export function InlineErrorBanner({
  message,
  onRetry,
  retrying = false,
  className = '',
}: {
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`async-inline-error${className ? ` ${className}` : ''}`}
      role="alert"
    >
      <div className="async-inline-error-copy">
        <span className="async-inline-error-tag">Sync interrupted</span>
        <span className="async-inline-error-msg">{message}</span>
      </div>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          disabled={retrying}
        >
          {retrying ? 'Retrying…' : 'Retry'}
        </Button>
      )}
    </div>
  );
}

export function RefreshButton({
  isFetching,
  onRefresh,
  label = 'Refresh',
  className = '',
}: {
  isFetching: boolean;
  onRefresh: () => void;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={`async-refresh-btn${isFetching ? ' is-fetching' : ''}${className ? ` ${className}` : ''}`}
      onClick={onRefresh}
      disabled={isFetching}
      aria-label={isFetching ? 'Refreshing' : label}
      title={isFetching ? 'Refreshing…' : label}
    >
      <svg
        className="async-refresh-ico"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <polyline points="21 3 21 9 15 9" />
      </svg>
      <span className="async-refresh-label">{isFetching ? 'Syncing' : label}</span>
    </button>
  );
}
