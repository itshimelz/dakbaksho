'use client';

import { create } from 'zustand';
import {
  defaultDraft,
  defaultPrefs,
  saveDraft,
  savePrefs,
} from '@/lib/postal/desk-state';
import type { DeskDraft, DeskPrefs } from '@/types/desk';

type StateUpdater<T> = T | ((prev: T) => T);

export interface DeskStoreState {
  draft: DeskDraft;
  prefs: DeskPrefs;
  focusMode: boolean;
  toast: string | null;
  hydrated: boolean;
  setHydrated: (value: boolean) => void;
  setDraft: (updater: StateUpdater<DeskDraft>) => void;
  patchDraft: (patch: Partial<DeskDraft>) => void;
  resetDraft: (next?: Partial<DeskDraft>) => void;
  setPrefs: (updater: StateUpdater<DeskPrefs>) => void;
  patchPrefs: (patch: Partial<DeskPrefs>) => void;
  setFocusMode: (updater: StateUpdater<boolean>) => void;
  setToast: (value: string | null) => void;
}

export const useDeskStore = create<DeskStoreState>((set) => ({
  draft: defaultDraft(null, null, { randomStyle: false }),
  prefs: defaultPrefs(),
  focusMode: false,
  toast: null,
  hydrated: false,

  setHydrated: (value) => set({ hydrated: value }),

  setDraft: (updater) =>
    set((state) => ({
      draft: typeof updater === 'function' ? updater(state.draft) : updater,
    })),

  patchDraft: (patch) =>
    set((state) => ({
      draft: { ...state.draft, ...patch },
    })),

  resetDraft: (next) =>
    set(() => {
      const fresh = { ...defaultDraft(null, null, { randomStyle: false }), ...next };
      saveDraft(fresh);
      return { draft: fresh };
    }),

  setPrefs: (updater) =>
    set((state) => {
      const nextPrefs = typeof updater === 'function' ? updater(state.prefs) : updater;
      if (state.hydrated) {
        savePrefs(nextPrefs);
      }
      return { prefs: nextPrefs };
    }),

  patchPrefs: (patch) =>
    set((state) => {
      const nextPrefs = { ...state.prefs, ...patch };
      if (state.hydrated) {
        savePrefs(nextPrefs);
      }
      return { prefs: nextPrefs };
    }),

  setFocusMode: (updater) =>
    set((state) => ({
      focusMode: typeof updater === 'function' ? updater(state.focusMode) : updater,
    })),

  setToast: (value) => set({ toast: value }),
}));
