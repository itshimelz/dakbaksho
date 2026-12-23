'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DeskPrefs } from '@/types/desk';

export const DESK_QUERY_KEYS = {
  letters: ['desk', 'letters'] as const,
  contacts: ['desk', 'contacts'] as const,
  contactRequests: ['desk', 'contact-requests'] as const,
  notifications: ['desk', 'notifications'] as const,
  preferences: ['desk', 'preferences'] as const,
};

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
      const res = await fetch('/api/users/preferences');
      if (!res.ok) return null;
      return (await res.json()) as ServerPreferencesResponse;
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
