'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminDbHealth } from './db-health';
import type { AdminOverviewStats } from './stats';

export const ADMIN_QUERY_KEYS = {
  overview: ['admin', 'overview'] as const,
  dbHealth: ['admin', 'db-health'] as const,
};

export type AdminPollIntervalMs = 0 | 15_000 | 30_000 | 60_000;

export async function fetchAdminOverview(options?: {
  fresh?: boolean;
}): Promise<AdminOverviewStats> {
  const url = options?.fresh ? '/api/admin/overview?fresh=1' : '/api/admin/overview';
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Overview request failed (${res.status})`);
  }
  const data = (await res.json()) as { stats: AdminOverviewStats };
  return data.stats;
}

export async function fetchAdminDbHealth(options?: {
  fresh?: boolean;
}): Promise<AdminDbHealth> {
  const url = options?.fresh ? '/api/admin/db-health?fresh=1' : '/api/admin/db-health';
  const res = await fetch(url, { cache: 'no-store' });
  const body = (await res.json().catch(() => null)) as
    | { health?: AdminDbHealth; error?: string }
    | null;
  if (body?.health) {
    return body.health;
  }
  throw new Error(body?.error || `DB health request failed (${res.status})`);
}

export function useAdminOverviewQuery(params: {
  initialData: AdminOverviewStats;
  pollIntervalMs: AdminPollIntervalMs;
}) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.overview,
    queryFn: () => fetchAdminOverview(),
    initialData: params.initialData,
    staleTime: 10_000,
    refetchInterval: params.pollIntervalMs || false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useAdminDbHealthQuery(params: {
  initialData?: AdminDbHealth;
  pollIntervalMs: AdminPollIntervalMs;
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.dbHealth,
    queryFn: () => fetchAdminDbHealth(),
    initialData: params.initialData,
    enabled: params.enabled ?? true,
    staleTime: 8_000,
    refetchInterval: params.pollIntervalMs || false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useAdminRefreshActions() {
  const queryClient = useQueryClient();

  async function refreshOverview(): Promise<AdminOverviewStats> {
    const fresh = await fetchAdminOverview({ fresh: true });
    queryClient.setQueryData(ADMIN_QUERY_KEYS.overview, fresh);
    return fresh;
  }

  async function refreshDbHealth(): Promise<AdminDbHealth> {
    const fresh = await fetchAdminDbHealth({ fresh: true });
    queryClient.setQueryData(ADMIN_QUERY_KEYS.dbHealth, fresh);
    return fresh;
  }

  return { refreshOverview, refreshDbHealth };
}
