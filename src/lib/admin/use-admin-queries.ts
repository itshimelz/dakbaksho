'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  ModerationCategory,
  ModerationDecision,
  ModerationMatchMode,
  ModerationScope,
  ModerationSeverity,
  ModerationTarget,
} from '@/lib/security/moderation';
import type { ModerationTermRecord } from '@/lib/security/moderation-store';
import type {
  RandomNoteKind,
  RandomNoteLanguage,
  RandomNoteMood,
} from '@/types/random-notes';
import type { AdminAtlasSnapshot } from './atlas-types';
import type { AdminDbHealth } from './db-health';
import type { AdminInsightsSnapshot } from './insights-types';
import type { AdminPromptRecord } from './prompt-types';
import type { AdminQueueSnapshot } from './queues';
import type { AdminReleaseSnapshot } from './release-types';
import type { AdminOverviewStats } from './stats';
import type {
  AdminUserE2eeFilter,
  AdminUserSort,
  AdminUserStatusFilter,
  AdminUserVerifiedFilter,
  ListAdminUsersResult,
} from './users';

export interface AdminUsersQueryParams {
  search: string;
  status: AdminUserStatusFilter;
  e2ee: AdminUserE2eeFilter;
  verified: AdminUserVerifiedFilter;
  sort: AdminUserSort;
  limit: number;
  offset: number;
}

export const DEFAULT_ADMIN_USERS_PARAMS: AdminUsersQueryParams = {
  search: '',
  status: 'ALL',
  e2ee: 'ALL',
  verified: 'ALL',
  sort: 'newest',
  limit: 25,
  offset: 0,
};

export const ADMIN_QUERY_KEYS = {
  overview: ['admin', 'overview'] as const,
  insights: ['admin', 'insights'] as const,
  dbHealth: ['admin', 'db-health'] as const,
  queues: ['admin', 'queues'] as const,
  usersRoot: ['admin', 'users'] as const,
  users: (params: AdminUsersQueryParams) => ['admin', 'users', params] as const,
  moderation: ['admin', 'moderation'] as const,
  prompts: ['admin', 'prompts'] as const,
  releases: ['admin', 'releases'] as const,
  atlas: ['admin', 'atlas'] as const,
};

export type AdminPollIntervalMs = 0 | 15_000 | 30_000 | 60_000;

async function readJsonError(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return body?.error || fallback;
}

export async function fetchAdminOverview(options?: {
  fresh?: boolean;
  signal?: AbortSignal;
}): Promise<AdminOverviewStats> {
  const url = options?.fresh ? '/api/admin/overview?fresh=1' : '/api/admin/overview';
  const res = await fetch(url, { cache: 'no-store', signal: options?.signal });
  if (!res.ok) {
    throw new Error(await readJsonError(res, `Overview request failed (${res.status})`));
  }
  const data = (await res.json()) as { stats: AdminOverviewStats };
  return data.stats;
}

export async function fetchAdminDbHealth(options?: {
  fresh?: boolean;
  signal?: AbortSignal;
}): Promise<AdminDbHealth> {
  const url = options?.fresh ? '/api/admin/db-health?fresh=1' : '/api/admin/db-health';
  const res = await fetch(url, { cache: 'no-store', signal: options?.signal });
  const body = (await res.json().catch(() => null)) as
    | { health?: AdminDbHealth; error?: string }
    | null;
  if (body?.health) {
    return body.health;
  }
  throw new Error(body?.error || `DB health request failed (${res.status})`);
}

export async function fetchAdminQueues(options?: {
  signal?: AbortSignal;
}): Promise<AdminQueueSnapshot> {
  const res = await fetch('/api/admin/queues', {
    cache: 'no-store',
    signal: options?.signal,
  });
  if (!res.ok) {
    throw new Error(await readJsonError(res, `Queue request failed (${res.status})`));
  }
  const body = (await res.json()) as { snapshot: AdminQueueSnapshot };
  return body.snapshot;
}

export async function fetchAdminUsers(
  params: AdminUsersQueryParams,
  options?: { signal?: AbortSignal }
): Promise<ListAdminUsersResult> {
  const searchParams = new URLSearchParams({
    status: params.status,
    e2ee: params.e2ee,
    verified: params.verified,
    sort: params.sort,
    limit: String(params.limit),
    offset: String(params.offset),
  });
  const trimmed = params.search.trim();
  if (trimmed) {
    searchParams.set('search', trimmed);
  }
  const res = await fetch(`/api/admin/users?${searchParams.toString()}`, {
    cache: 'no-store',
    signal: options?.signal,
  });
  if (!res.ok) {
    throw new Error(await readJsonError(res, `Directory request failed (${res.status})`));
  }
  const body = (await res.json()) as Partial<ListAdminUsersResult>;
  if (!Array.isArray(body.users) || !body.summary) {
    throw new Error('Malformed directory response.');
  }
  return {
    users: body.users,
    total: body.total ?? body.users.length,
    limit: body.limit ?? params.limit,
    offset: body.offset ?? params.offset,
    summary: body.summary,
  };
}

export async function fetchAdminModeration(options?: {
  signal?: AbortSignal;
}): Promise<ModerationTermRecord[]> {
  const res = await fetch('/api/admin/moderation', {
    cache: 'no-store',
    signal: options?.signal,
  });
  if (!res.ok) {
    throw new Error(await readJsonError(res, `Filter rules request failed (${res.status})`));
  }
  const body = (await res.json()) as { terms?: ModerationTermRecord[] };
  return body.terms ?? [];
}

export async function fetchAdminPrompts(options?: {
  signal?: AbortSignal;
}): Promise<AdminPromptRecord[]> {
  const res = await fetch('/api/admin/prompts', {
    cache: 'no-store',
    signal: options?.signal,
  });
  if (!res.ok) {
    throw new Error(await readJsonError(res, `Prompts request failed (${res.status})`));
  }
  const body = (await res.json()) as { prompts?: AdminPromptRecord[] };
  return body.prompts ?? [];
}

export async function fetchAdminReleases(options?: {
  signal?: AbortSignal;
}): Promise<AdminReleaseSnapshot> {
  const res = await fetch('/api/admin/releases', {
    cache: 'no-store',
    signal: options?.signal,
  });
  if (!res.ok) {
    throw new Error(await readJsonError(res, `Release snapshot failed (${res.status})`));
  }
  const body = (await res.json()) as { snapshot: AdminReleaseSnapshot };
  return body.snapshot;
}

export async function fetchAdminAtlas(options?: {
  signal?: AbortSignal;
}): Promise<AdminAtlasSnapshot> {
  const res = await fetch('/api/admin/atlas', {
    cache: 'no-store',
    signal: options?.signal,
  });
  if (!res.ok) {
    throw new Error(await readJsonError(res, `Atlas snapshot failed (${res.status})`));
  }
  const body = (await res.json()) as { snapshot: AdminAtlasSnapshot };
  return body.snapshot;
}

export async function fetchAdminInsights(options?: {
  fresh?: boolean;
  signal?: AbortSignal;
}): Promise<AdminInsightsSnapshot> {
  const url = options?.fresh ? '/api/admin/insights?fresh=1' : '/api/admin/insights';
  const res = await fetch(url, {
    cache: 'no-store',
    signal: options?.signal,
  });
  if (!res.ok) {
    throw new Error(await readJsonError(res, `User insights failed (${res.status})`));
  }
  const body = (await res.json()) as { snapshot: AdminInsightsSnapshot };
  return body.snapshot;
}

export function useAdminOverviewQuery(params: {
  initialData: AdminOverviewStats;
  pollIntervalMs: AdminPollIntervalMs;
}) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.overview,
    queryFn: ({ signal }) => fetchAdminOverview({ signal }),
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
    queryFn: ({ signal }) => fetchAdminDbHealth({ signal }),
    initialData: params.initialData,
    enabled: params.enabled ?? true,
    staleTime: 8_000,
    refetchInterval: params.pollIntervalMs || false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useAdminQueuesQuery(params: {
  initialData: AdminQueueSnapshot;
  pollIntervalMs: AdminPollIntervalMs;
}) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.queues,
    queryFn: ({ signal }) => fetchAdminQueues({ signal }),
    initialData: params.initialData,
    staleTime: 8_000,
    refetchInterval: params.pollIntervalMs || false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useAdminUsersQuery(params: {
  filters: AdminUsersQueryParams;
  initialData?: ListAdminUsersResult;
  isDefaultFilters: boolean;
}) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.users(params.filters),
    queryFn: ({ signal }) => fetchAdminUsers(params.filters, { signal }),
    initialData: params.isDefaultFilters ? params.initialData : undefined,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });
}

export function useAdminModerationQuery(params: {
  initialData: ModerationTermRecord[];
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.moderation,
    queryFn: ({ signal }) => fetchAdminModeration({ signal }),
    initialData: params.initialData,
    enabled: params.enabled ?? true,
    staleTime: 20_000,
    refetchOnWindowFocus: true,
  });
}

export function useAdminPromptsQuery(params: {
  initialData: AdminPromptRecord[];
}) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.prompts,
    queryFn: ({ signal }) => fetchAdminPrompts({ signal }),
    initialData: params.initialData,
    staleTime: 20_000,
    refetchOnWindowFocus: true,
  });
}

export function useAdminReleasesQuery(params: {
  initialData: AdminReleaseSnapshot;
}) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.releases,
    queryFn: ({ signal }) => fetchAdminReleases({ signal }),
    initialData: params.initialData,
    staleTime: 20_000,
    refetchOnWindowFocus: true,
  });
}

export function useAdminAtlasQuery(params: {
  initialData: AdminAtlasSnapshot;
}) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.atlas,
    queryFn: ({ signal }) => fetchAdminAtlas({ signal }),
    initialData: params.initialData,
    staleTime: 20_000,
    refetchOnWindowFocus: true,
  });
}

export function useAdminInsightsQuery(params: {
  initialData: AdminInsightsSnapshot;
}) {
  return useQuery({
    queryKey: ADMIN_QUERY_KEYS.insights,
    queryFn: ({ signal }) => fetchAdminInsights({ signal }),
    initialData: params.initialData,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });
}

export type AdminAtlasTogglePayload =
  | { kind: 'country'; countryCode: string; isActive: boolean }
  | { kind: 'gpo'; gpoId: string; isActive: boolean };

export function useToggleAtlasActiveMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: AdminAtlasTogglePayload) => {
      const res = await fetch('/api/admin/atlas', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Could not update atlas status.'));
      }
      const body = (await res.json()) as { snapshot: AdminAtlasSnapshot };
      return body.snapshot;
    },
    onSuccess: (snapshot) => {
      queryClient.setQueryData(ADMIN_QUERY_KEYS.atlas, snapshot);
    },
  });
}

export function useCreatePromptMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      slug?: string;
      lang: RandomNoteLanguage;
      kind: RandomNoteKind;
      mood: RandomNoteMood;
      body: string;
    }) => {
      const res = await fetch('/api/admin/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', ...input }),
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Could not create prompt.'));
      }
      const body = (await res.json()) as { prompt?: AdminPromptRecord };
      if (!body.prompt) throw new Error('Could not create prompt.');
      return body.prompt;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<AdminPromptRecord[]>(
        ADMIN_QUERY_KEYS.prompts,
        (prev) => (prev ? [created, ...prev] : [created])
      );
    },
  });
}

export function useBulkCreatePromptsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      rawLines: string;
      lang: RandomNoteLanguage;
      kind: RandomNoteKind;
      mood: RandomNoteMood;
    }) => {
      const res = await fetch('/api/admin/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'bulk', ...input }),
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Bulk prompt import failed.'));
      }
      return (await res.json()) as {
        inserted?: number;
        skipped?: number;
        prompts?: AdminPromptRecord[];
      };
    },
    onSuccess: (data) => {
      if (data.prompts) {
        queryClient.setQueryData(ADMIN_QUERY_KEYS.prompts, data.prompts);
      }
    },
  });
}

export function useSeedPromptsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/admin/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed_defaults' }),
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Could not seed starter prompts.'));
      }
      return (await res.json()) as {
        inserted?: number;
        totalSeeds?: number;
        prompts?: AdminPromptRecord[];
      };
    },
    onSuccess: (data) => {
      if (data.prompts) {
        queryClient.setQueryData(ADMIN_QUERY_KEYS.prompts, data.prompts);
      }
    },
  });
}

export function useUpdatePromptMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      promptId: string;
      patch: {
        slug?: string;
        lang?: RandomNoteLanguage;
        kind?: RandomNoteKind;
        mood?: RandomNoteMood;
        body?: string;
        isActive?: boolean;
      };
    }) => {
      const res = await fetch(`/api/admin/prompts/${encodeURIComponent(input.promptId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input.patch),
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Could not update prompt.'));
      }
      const body = (await res.json()) as { prompt?: AdminPromptRecord };
      if (!body.prompt) throw new Error('Could not update prompt.');
      return body.prompt;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<AdminPromptRecord[]>(
        ADMIN_QUERY_KEYS.prompts,
        (prev) => prev?.map((p) => (p.promptId === updated.promptId ? updated : p)) ?? [updated]
      );
    },
  });
}

export function useDeletePromptMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (promptId: string) => {
      const res = await fetch(`/api/admin/prompts/${encodeURIComponent(promptId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Could not delete prompt.'));
      }
      return promptId;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<AdminPromptRecord[]>(
        ADMIN_QUERY_KEYS.prompts,
        (prev) => prev?.filter((p) => p.promptId !== deletedId) ?? []
      );
    },
  });
}

export type AdminQueueActionPayload =
  | { action: 'run_sweeper' }
  | { action: 'prune_sessions' }
  | { action: 'mark_outbox_processed'; eventId: number }
  | { action: 'mark_all_outbox_processed' };

export function useQueueActionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: AdminQueueActionPayload) => {
      const res = await fetch('/api/admin/queues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Queue action failed.'));
      }
      return (await res.json()) as {
        ok: boolean;
        message: string;
        snapshot: AdminQueueSnapshot;
        health: AdminDbHealth;
      };
    },
    onSuccess: (result) => {
      queryClient.setQueryData(ADMIN_QUERY_KEYS.queues, result.snapshot);
      queryClient.setQueryData(ADMIN_QUERY_KEYS.dbHealth, result.health);
      void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.overview });
    },
  });
}

export function useAdminUserActionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      userId: string;
      kind: 'revoke' | 'suspend' | 'restore';
    }) => {
      const payload =
        input.kind === 'revoke'
          ? { action: 'revoke_sessions' }
          : { action: 'set_status', status: input.kind === 'suspend' ? 'SUSPENDED' : 'ACTIVE' };
      const res = await fetch(`/api/admin/users/${encodeURIComponent(input.userId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Correspondent action failed.'));
      }
      return (await res.json()) as {
        ok: boolean;
        userId: string;
        status?: string;
        revokedCount?: number;
      };
    },
    onSuccess: (result, variables) => {
      queryClient.setQueriesData<ListAdminUsersResult>(
        { queryKey: ADMIN_QUERY_KEYS.usersRoot },
        (prev) => {
          if (!prev) return prev;
          const target = prev.users.find((u) => u.id === variables.userId);
          if (!target) return prev;
          if (variables.kind === 'revoke') {
            return {
              ...prev,
              users: prev.users.map((u) =>
                u.id === variables.userId ? { ...u, activeSessions: 0 } : u
              ),
            };
          }
          const nextStatus = result.status ?? (variables.kind === 'suspend' ? 'SUSPENDED' : 'ACTIVE');
          const wasActive = target.status === 'ACTIVE';
          const nowActive = nextStatus === 'ACTIVE';
          return {
            ...prev,
            summary: {
              ...prev.summary,
              suspendedUsers:
                wasActive && !nowActive
                  ? prev.summary.suspendedUsers + 1
                  : !wasActive && nowActive
                    ? Math.max(0, prev.summary.suspendedUsers - 1)
                    : prev.summary.suspendedUsers,
            },
            users: prev.users.map((u) =>
              u.id === variables.userId
                ? {
                    ...u,
                    status: nextStatus,
                    activeSessions: nowActive ? u.activeSessions : 0,
                  }
                : u
            ),
          };
        }
      );
      void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.overview });
    },
  });
}

export function useCreateModerationTermMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      term: string;
      category: ModerationCategory;
      matchMode: ModerationMatchMode;
      scope: ModerationScope;
      severity: ModerationSeverity;
      notes?: string;
    }) => {
      const res = await fetch('/api/admin/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', ...input }),
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Could not add word.'));
      }
      const body = (await res.json()) as { term?: ModerationTermRecord };
      if (!body.term) throw new Error('Could not add word.');
      return body.term;
    },
    onSuccess: (created) => {
      queryClient.setQueryData<ModerationTermRecord[]>(
        ADMIN_QUERY_KEYS.moderation,
        (prev) => (prev ? [created, ...prev] : [created])
      );
    },
  });
}

export function useBulkModerationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      rawTerms: string;
      category: ModerationCategory;
      matchMode: ModerationMatchMode;
      scope: ModerationScope;
      severity: ModerationSeverity;
      notes?: string;
    }) => {
      const res = await fetch('/api/admin/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'bulk', ...input }),
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Bulk import failed.'));
      }
      return (await res.json()) as {
        inserted?: number;
        skipped?: number;
        terms?: ModerationTermRecord[];
      };
    },
    onSuccess: (data) => {
      if (data.terms) {
        queryClient.setQueryData(ADMIN_QUERY_KEYS.moderation, data.terms);
      }
    },
  });
}

export function useSeedModerationDefaultsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/admin/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed_defaults' }),
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Could not seed starter pack.'));
      }
      return (await res.json()) as {
        inserted?: number;
        totalSeeds?: number;
        terms?: ModerationTermRecord[];
      };
    },
    onSuccess: (data) => {
      if (data.terms) {
        queryClient.setQueryData(ADMIN_QUERY_KEYS.moderation, data.terms);
      }
    },
  });
}

export function useUpdateModerationTermMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      termId: string;
      patch: { isActive?: boolean; severity?: ModerationSeverity };
    }) => {
      const res = await fetch(`/api/admin/moderation/${encodeURIComponent(input.termId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input.patch),
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Could not update rule.'));
      }
      const body = (await res.json()) as { term?: ModerationTermRecord };
      if (!body.term) throw new Error('Could not update rule.');
      return body.term;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<ModerationTermRecord[]>(
        ADMIN_QUERY_KEYS.moderation,
        (prev) => prev?.map((t) => (t.termId === updated.termId ? updated : t)) ?? [updated]
      );
    },
  });
}

export function useDeleteModerationTermMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (termId: string) => {
      const res = await fetch(`/api/admin/moderation/${encodeURIComponent(termId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Could not delete rule.'));
      }
      return termId;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<ModerationTermRecord[]>(
        ADMIN_QUERY_KEYS.moderation,
        (prev) => prev?.filter((t) => t.termId !== deletedId) ?? []
      );
    },
  });
}

export function useTestModerationMutation() {
  return useMutation({
    mutationFn: async (input: { text: string; target: ModerationTarget }) => {
      const res = await fetch('/api/admin/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test', ...input }),
      });
      if (!res.ok) {
        throw new Error(await readJsonError(res, 'Could not run filter check.'));
      }
      const body = (await res.json()) as { decision?: ModerationDecision };
      if (!body.decision) throw new Error('Could not run filter check.');
      return body.decision;
    },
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

  async function refreshQueues(): Promise<AdminQueueSnapshot> {
    const fresh = await fetchAdminQueues();
    queryClient.setQueryData(ADMIN_QUERY_KEYS.queues, fresh);
    return fresh;
  }

  async function refreshInsights(): Promise<AdminInsightsSnapshot> {
    const fresh = await fetchAdminInsights({ fresh: true });
    queryClient.setQueryData(ADMIN_QUERY_KEYS.insights, fresh);
    return fresh;
  }

  return { refreshOverview, refreshDbHealth, refreshQueues, refreshInsights };
}

export function useAdminPrefetch() {
  const queryClient = useQueryClient();

  return function prefetchRoute(href: string) {
    if (href === '/admin') {
      void queryClient.prefetchQuery({
        queryKey: ADMIN_QUERY_KEYS.overview,
        queryFn: ({ signal }) => fetchAdminOverview({ signal }),
        staleTime: 10_000,
      });
    } else if (href === '/admin/insights') {
      void queryClient.prefetchQuery({
        queryKey: ADMIN_QUERY_KEYS.insights,
        queryFn: ({ signal }) => fetchAdminInsights({ signal }),
        staleTime: 15_000,
      });
    } else if (href === '/admin/users') {
      void queryClient.prefetchQuery({
        queryKey: ADMIN_QUERY_KEYS.users(DEFAULT_ADMIN_USERS_PARAMS),
        queryFn: ({ signal }) => fetchAdminUsers(DEFAULT_ADMIN_USERS_PARAMS, { signal }),
        staleTime: 15_000,
      });
    } else if (href === '/admin/moderation') {
      void queryClient.prefetchQuery({
        queryKey: ADMIN_QUERY_KEYS.moderation,
        queryFn: ({ signal }) => fetchAdminModeration({ signal }),
        staleTime: 20_000,
      });
    } else if (href === '/admin/prompts') {
      void queryClient.prefetchQuery({
        queryKey: ADMIN_QUERY_KEYS.prompts,
        queryFn: ({ signal }) => fetchAdminPrompts({ signal }),
        staleTime: 20_000,
      });
    } else if (href === '/admin/releases') {
      void queryClient.prefetchQuery({
        queryKey: ADMIN_QUERY_KEYS.releases,
        queryFn: ({ signal }) => fetchAdminReleases({ signal }),
        staleTime: 20_000,
      });
    } else if (href === '/admin/atlas') {
      void queryClient.prefetchQuery({
        queryKey: ADMIN_QUERY_KEYS.atlas,
        queryFn: ({ signal }) => fetchAdminAtlas({ signal }),
        staleTime: 20_000,
      });
    } else if (href === '/admin/health') {
      void Promise.all([
        queryClient.prefetchQuery({
          queryKey: ADMIN_QUERY_KEYS.dbHealth,
          queryFn: ({ signal }) => fetchAdminDbHealth({ signal }),
          staleTime: 8_000,
        }),
        queryClient.prefetchQuery({
          queryKey: ADMIN_QUERY_KEYS.queues,
          queryFn: ({ signal }) => fetchAdminQueues({ signal }),
          staleTime: 8_000,
        }),
      ]);
    }
  };
}
