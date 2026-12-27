'use client';

import { useIsFetching, useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  BlockedSenderEntry,
  DeskContact,
  DeskContactRequest,
  DeskMailboxCounters,
  DeskNotification,
  DeskOutgoingContactRequest,
  DeskPrefs,
  DeskUser,
} from '@/types/desk';
import type { ServerLetterRow } from '@/lib/postal/server-letter';

export type DeskSyncScope = 'all' | 'live' | 'meta';

export const DESK_QUERY_KEYS = {
  letters: ['desk', 'letters'] as const,
  contacts: ['desk', 'contacts'] as const,
  contactRequests: ['desk', 'contact-requests'] as const,
  notifications: ['desk', 'notifications'] as const,
  preferences: ['desk', 'preferences'] as const,
  sync: (userId: string, scope: DeskSyncScope) => ['desk', 'sync', userId, scope] as const,
};

export const DESK_SYNC_STALE_MS: Record<DeskSyncScope, number> = {
  live: 15_000,
  meta: 5 * 60_000,
  all: 15_000,
};

export interface DeskSyncPayload {
  actorScope?: 'ACCOUNT' | 'GUEST';
  guestDeskId?: string;
  scope?: DeskSyncScope;
  serverNowMs?: number;
  notModified?: boolean;
  preferences?: {
    name?: string;
    poBoxCode?: string;
    handle?: string | null;
    homeCitySlug?: string;
    receivingPolicy?: DeskPrefs['receivingPolicy'];
    allowAnonymousMail?: boolean;
    hideHandle?: boolean;
    nameVisibility?: DeskPrefs['nameVisibility'];
    anonDailyCap?: number;
    defaultPaper?: DeskUser['defaultPaper'];
    defaultFrame?: DeskUser['defaultFrame'];
    defaultInk?: DeskUser['defaultInk'];
    defaultFont?: DeskUser['defaultFont'];
    isAdmin?: boolean;
  } | null;
  letters?: ServerLetterRow[];
  hasMoreLetters?: boolean;
  nextBeforeSentAt?: number | null;
  counters?: DeskMailboxCounters;
  notifications?: DeskNotification[];
  contacts?: DeskContact[];
  blockedSenders?: BlockedSenderEntry[];
  contactRequests?: {
    incoming?: DeskContactRequest[];
    outgoing?: DeskOutgoingContactRequest[];
    outgoingLetterIds?: string[];
  };
}

const syncEtagByScope = new Map<string, string>();

export function clearDeskSyncEtags(): void {
  syncEtagByScope.clear();
}

export async function fetchDeskSync(params: {
  userId: string;
  scope: DeskSyncScope;
  guestToken?: string | null;
  force?: boolean;
  previousData?: DeskSyncPayload;
  beforeSentAt?: number;
  limit?: number;
}): Promise<DeskSyncPayload> {
  const isPaginated = typeof params.beforeSentAt === 'number' && params.beforeSentAt > 0;
  const etagKey = `${params.userId}:${params.scope}`;
  const headers: Record<string, string> = {};
  const priorEtag = syncEtagByScope.get(etagKey);
  if (!isPaginated && !params.force && priorEtag) {
    headers['If-None-Match'] = priorEtag;
  }
  if (params.guestToken) {
    headers['x-guest-desk-token'] = params.guestToken;
  }

  const search = new URLSearchParams();
  if (params.scope !== 'all') {
    search.set('scope', params.scope);
  }
  if (isPaginated) {
    search.set('beforeSentAt', String(params.beforeSentAt));
    search.set('limit', String(params.limit ?? 24));
  } else if (typeof params.limit === 'number' && params.limit > 0) {
    search.set('limit', String(params.limit));
  }
  const qs = search.toString();
  const url = qs ? `/api/sync?${qs}` : '/api/sync';
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12_000);
  let res: Response;
  try {
    res = await fetch(url, { cache: 'no-store', headers, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }

  if (res.status === 304) {
    const serverNowHeader = Number(res.headers.get('x-server-now-ms'));
    return {
      ...params.previousData,
      scope: params.scope,
      serverNowMs: Number.isFinite(serverNowHeader) && serverNowHeader > 0 ? serverNowHeader : Date.now(),
      notModified: true,
    };
  }

  if (!res.ok) {
    throw new Error(`Sync failed (${res.status})`);
  }

  const nextEtag = res.headers.get('etag');
  if (!isPaginated && nextEtag) {
    syncEtagByScope.set(etagKey, nextEtag);
  }

  const data = (await res.json()) as DeskSyncPayload;
  return { ...data, scope: params.scope, notModified: false };
}

export interface ServerPreferencesResponse {
  preferences?: {
    name?: string;
    poBoxCode?: string;
    handle?: string | null;
    homeCitySlug?: string;
    receivingPolicy?: DeskPrefs['receivingPolicy'];
    allowAnonymousMail?: boolean;
    hideHandle?: boolean;
    nameVisibility?: DeskPrefs['nameVisibility'];
    anonDailyCap?: number;
    defaultPaper?: DeskPrefs['defaultPaper'];
    defaultFrame?: DeskPrefs['defaultFrame'];
    defaultInk?: DeskPrefs['defaultInk'];
    defaultFont?: DeskPrefs['defaultFont'];
  };
}

export interface UpdatePreferencesPayload {
  name?: string;
  homeCitySlug?: string;
  receivingPolicy?: DeskPrefs['receivingPolicy'];
  allowAnonymousMail?: boolean;
  hideHandle?: boolean;
  nameVisibility?: DeskPrefs['nameVisibility'];
  anonDailyCap?: number;
  defaultPaper?: DeskPrefs['defaultPaper'];
  defaultFrame?: DeskPrefs['defaultFrame'];
  defaultInk?: DeskPrefs['defaultInk'];
  defaultFont?: DeskPrefs['defaultFont'];
  rotatePoBox?: boolean;
}

export function usePreferencesQuery(enabled: boolean) {
  return useQuery<ServerPreferencesResponse | null>({
    queryKey: DESK_QUERY_KEYS.preferences,
    enabled,
    queryFn: async () => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 10_000);
      try {
        const res = await fetch('/api/users/preferences', { signal: controller.signal });
        if (!res.ok) return null;
        return (await res.json()) as ServerPreferencesResponse;
      } finally {
        window.clearTimeout(timer);
      }
    },
    staleTime: 2 * 60_000,
  });
}

export function useUpdatePreferencesMutation() {
  const queryClient = useQueryClient();
  return useMutation<ServerPreferencesResponse | null, Error, UpdatePreferencesPayload>({
    mutationFn: async (payload) => {
      const res = await fetch('/api/users/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return null;
      return (await res.json()) as ServerPreferencesResponse;
    },
    onSuccess: (data) => {
      if (data?.preferences) {
        queryClient.setQueryData(DESK_QUERY_KEYS.preferences, data);
      } else {
        void queryClient.invalidateQueries({ queryKey: DESK_QUERY_KEYS.preferences });
      }
    },
  });
}

export function useDeskSyncActivity() {
  const fetching = useIsFetching({ queryKey: ['desk'] });
  const mutating = useIsMutating();
  return {
    isFetching: fetching > 0,
    isMutating: mutating > 0,
    isBusy: fetching > 0 || mutating > 0,
  };
}
