'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button } from '@/components/ui/primitives';
import type { ActiveSessionDevice } from '@/app/api/users/sessions/route';
import { broadcastAuthEvent } from '@/lib/security/session-sync';

const SESSIONS_QUERY_KEY = ['user', 'active-sessions'] as const;

function formatRelativeTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  const diffMs = Date.now() - parsed.getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60_000));
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function ActiveSessionsCard({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);

  const {
    data: sessions = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<ActiveSessionDevice[]>({
    queryKey: SESSIONS_QUERY_KEY,
    queryFn: async () => {
      const res = await fetch('/api/users/sessions', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error('Could not load active sessions.');
      }
      const data = (await res.json()) as { sessions?: ActiveSessionDevice[] };
      return Array.isArray(data.sessions) ? data.sessions : [];
    },
    staleTime: 30_000,
  });

  const revokeMutation = useMutation({
    mutationFn: async (payload: { sessionId?: string; revokeOthers?: boolean }) => {
      const res = await fetch('/api/users/sessions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error('Could not revoke session.');
      }
      return payload;
    },
    onSuccess: (payload) => {
      void queryClient.invalidateQueries({ queryKey: SESSIONS_QUERY_KEY });
      broadcastAuthEvent('SESSIONS_REVOKED');
      onToast(
        payload.revokeOthers
          ? 'Signed out all other devices.'
          : 'Device session revoked.'
      );
    },
    onError: () => {
      onToast('Could not revoke that device right now.');
    },
    onSettled: () => {
      setBusyId(null);
    },
  });

  const otherCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="setting-action-row sessions-section">
      <div className="sessions-head">
        <div className="setting-copy">
          <div className="setting-title">Active Devices &amp; Sessions</div>
          <div className="setting-desc">
            {isLoading
              ? 'Loading signed-in devices…'
              : isError
                ? 'Could not load signed-in devices right now.'
                : `${sessions.length} active session${sessions.length === 1 ? '' : 's'} across mobile, web app, and desktop.`}
          </div>
        </div>
        {!isLoading && !isError && otherCount > 0 && (
          <Button
            variant="secondary"
            size="sm"
            disabled={revokeMutation.isPending}
            onClick={() => {
              setBusyId('others');
              revokeMutation.mutate({ revokeOthers: true });
            }}
          >
            {busyId === 'others' ? 'Signing out…' : `Sign out ${otherCount} other`}
          </Button>
        )}
        {isError && (
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        )}
      </div>

      {!isLoading && !isError && sessions.length === 0 && (
        <p className="sessions-status">No active sessions found for this account.</p>
      )}

      {!isLoading && !isError && sessions.length > 0 && (
        <div className="sessions-list" role="list" aria-label="Signed-in devices">
          {sessions.map((device) => (
            <div key={device.id} className="session-device-row" role="listitem">
              <div className="session-device-meta">
                <div className="session-device-title">
                  <span>{device.deviceLabel}</span>
                  {device.isCurrent && <Badge tone="success">This device</Badge>}
                </div>
                <div className="session-device-sub">
                  {device.ipMasked} · Active {formatRelativeTime(device.updatedAt)}
                </div>
              </div>
              {!device.isCurrent && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="session-revoke-btn"
                  disabled={revokeMutation.isPending}
                  onClick={() => {
                    setBusyId(device.id);
                    revokeMutation.mutate({ sessionId: device.id });
                  }}
                >
                  {busyId === device.id ? 'Revoking…' : 'Revoke'}
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
