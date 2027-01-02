'use client';

import React, { startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import '@/app/styles/profile-craft.css';
import '@/app/styles/desk-clarity.css';
import '@/app/styles/guest-coupon.css';
import { useQueryClient } from '@tanstack/react-query';
import {
  clearDeskSyncEtags,
  DESK_QUERY_KEYS,
  DESK_SYNC_STALE_MS,
  fetchDeskSync,
  type DeskSyncPayload,
  type DeskSyncScope,
} from '@/lib/queries/use-desk-queries';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { OpeningCurtain } from '@/components/intro/OpeningCurtain';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { WritingDesk } from '@/components/desk/WritingDesk';
import { useReplyShareHandoff } from '@/components/desk/useReplyShareHandoff';
import { Popover } from '@/components/ui/Popover';
import { ConfirmProvider, useConfirm } from '@/components/ui/ConfirmDialog';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { DispatchBannerStack, type DispatchBannerItem } from '@/components/ui/DispatchBannerStack';
const TransitView = dynamic(
  () => import('@/components/mail/TransitView').then((m) => m.TransitView),
  { ssr: false }
);
import {
  LetterboxFilterControl,
  type LetterboxFilter,
} from '@/components/mail/LetterboxFilterControl';
import {
  TransitFilterControl,
  type TransitFilter,
} from '@/components/mail/TransitFilterControl';

const LetterGridView = dynamic(
  () => import('@/components/mail/LetterGridView').then((m) => m.LetterGridView),
  { ssr: false }
);
import { loadWorldAtlasGeometry } from '@/lib/atlas/world-data';
import { STAMPS } from '@/lib/constants/stationery';
import { buildStampCollectionMap } from '@/lib/postal/profile-utils';
import {
  isWorkspaceTab,
  pathnameToWorkspaceTab,
  WORKSPACE_TAB_PATHS,
} from '@/lib/postal/routes';

function loadAtlasModule() {
  return import('@/components/atlas/RouteAtlasCanvas')
    .then((m) => m.RouteAtlasCanvas)
    .catch(
      () =>
        new Promise<typeof import('@/components/atlas/RouteAtlasCanvas').RouteAtlasCanvas>((resolve, reject) => {
          window.setTimeout(() => {
            import('@/components/atlas/RouteAtlasCanvas')
              .then((m) => resolve(m.RouteAtlasCanvas))
              .catch(reject);
          }, 250);
        })
    );
}

const RouteAtlasCanvas = dynamic(loadAtlasModule, {
  ssr: false,
  loading: () => (
    <div className="atlas-shell">
      <div className="atlas-stage atlas-stage-state">
        <div className="atlas-overlay-badge is-static">
          Unrolling Cartographic Atlas...
        </div>
      </div>
    </div>
  ),
});

class AtlasErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="atlas-shell">
          <div className="atlas-stage atlas-stage-state is-error">
            <div className="atlas-overlay-badge is-static">
              The Route Atlas chunk went out of date after a local rebuild.
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => window.location.reload()}
            >
              Reload Dakbaksho
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ProfileView = dynamic(
  () => import('@/components/profile/ProfileView').then((m) => m.ProfileView),
  { ssr: false }
);
const EditProfileView = dynamic(
  () => import('@/components/profile/EditProfileView').then((m) => m.EditProfileView),
  { ssr: false }
);
const SharedLinksView = dynamic(
  () => import('@/components/profile/SharedLinksView').then((m) => m.SharedLinksView),
  { ssr: false }
);
const ContactsView = dynamic(
  () => import('@/components/contacts/ContactsView').then((m) => m.ContactsView),
  { ssr: false }
);
const CollectionView = dynamic(
  () => import('@/components/collection/CollectionView').then((m) => m.CollectionView),
  { ssr: false }
);
const SettingsView = dynamic(
  () => import('@/components/settings/SettingsView').then((m) => m.SettingsView),
  { ssr: false }
);
const MailStackOverlay = dynamic(
  () => import('@/components/letterbox/MailStackOverlay').then((m) => m.MailStackOverlay),
  { ssr: false }
);
const LetterReaderModal = dynamic(
  () => import('@/components/letterbox/LetterReaderModal').then((m) => m.LetterReaderModal),
  { ssr: false }
);
const UnsealRitual = dynamic(
  () => import('@/components/rituals/UnsealRitual').then((m) => m.UnsealRitual),
  { ssr: false }
);
const FoldDispatchRitual = dynamic(
  () => import('@/components/rituals/FoldDispatchRitual').then((m) => m.FoldDispatchRitual),
  { ssr: false }
);
import {
  AnonymousMailIcon,
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  AtlasIcon,
  CheckIcon,
  ClockIcon,
  ContactCheckIcon,
  ContactPendingIcon,
  KeepsakeIcon,
  LetterboxIcon,
  QuillIcon,
  SealBrokenIcon,
  SettingsIcon,
} from '@/components/icons/PostalIcons';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import { PullToRefresh, type PullToRefreshResult } from '@/components/ui/PullToRefresh';
import {
  buildGuestDeskUrl,
  clearGuestDeskToken,
  copyGuestDeskUrl,
  getGuestDeskToken,
  guestAuthHeaders,
  isValidGuestDeskToken,
  setGuestDeskToken,
} from '@/lib/postal/guest-desk';
import { signIn, signOut, signUp, useSession } from '@/lib/auth-client';
import {
  broadcastAuthEvent,
  notifyServiceWorkerAuthCleared,
  subscribeAuthEvents,
} from '@/lib/security/session-sync';
import {
  defaultDraft,
  formatClockTime,
  hasLetterArrived,
  letterBuckets,
  loadBlockedSenders,
  loadContacts,
  loadDraft,
  loadNotifications,
  loadPersistedState,
  loadPrefs,
  pruneExpiredRecalled,
  resolveSavedDefaultStationery,
  saveBlockedSenders,
  saveContacts,
  saveDraft,
  saveNotifications,
  savePersistedState,
  savePrefs,
} from '@/lib/postal/desk-state';
import { PILLAR_POSTBOX_SRC } from '@/lib/constants/assets';
import { buildCanonicalPoBoxCode } from '@/lib/postal/addressing';
import {
  isDevTestContact,
  isDevTestLetter,
  isDevTestRequestId,
  mergeDevTestContactRequests,
  mergeDevTestContacts,
  mergeDevTestLetters,
  mergeDevTestNotifications,
  mergeDevTestOutgoingRequests,
  stripDevTestLetters,
} from '@/lib/postal/dev-fixtures';
import { format1886ShortDate } from '@/lib/postal/transit';
import {
  loadGuestReadNotificationIds,
  resolveDeskNotifications,
  saveGuestReadNotificationIds,
} from '@/lib/postal/notifications';
import {
  getNativeBridge,
  hasNativeAndroidChrome,
  hasNativeBottomSheets,
  openNativeInputSheet,
  setNativeWebModalOverlay,
  syncNativeChromeState,
  syncNativeGuestToken,
  syncNativeNotices,
} from '@/lib/native-bridge';
import {
  isDestinationHidden,
  isOriginHidden,
  isRecalledWithinRetention,
  RECALLED_RETENTION_MS,
  UNDISCLOSED_ORIGIN_SLUG,
} from '@/lib/postal/addressing';
import { formatPostalEmail, POSTAL_EMAIL_DOMAIN } from '@/lib/postal/handles';
import {
  mapServerLetterToRecord,
  needsLetterBodyFetch,
  type ServerLetterRow,
} from '@/lib/postal/server-letter';
import { appendOlderLetters, mergeHeadSyncLetters } from '@/lib/postal/pagination';
import { usePostalLocation } from '@/lib/location/use-postal-location';
import { hydrateVaultKeyringForUser, lockVaultForUser } from '@/lib/security/e2ee';
import type {
  BlockedSenderEntry,
  DeskContact,
  DeskContactRequest,
  DeskDraft,
  DeskMailboxCounters,
  DeskNotification,
  DeskOutgoingContactRequest,
  DeskPrefs,
  DeskUser,
} from '@/types/desk';
import { useDeskStore } from '@/lib/stores/use-desk-store';
import { useUpdatePreferencesMutation } from '@/lib/queries/use-desk-queries';
import type { ActiveTab, LetterRecord } from '@/types/postal';

function readTabFromUrl(): ActiveTab | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('tab');
  if (isWorkspaceTab(raw)) return raw;
  return pathnameToWorkspaceTab(window.location.pathname);
}

export function PostalDeskApp({
  initialTab = 'desk',
  initialUser = null,
}: {
  initialTab?: ActiveTab;
  initialUser?: DeskUser | null;
} = {}) {
  return (
    <ConfirmProvider>
      <PostalDeskAppInner initialTab={initialTab} initialUser={initialUser} />
    </ConfirmProvider>
  );
}

function PostalDeskAppInner({
  initialTab = 'desk',
  initialUser = null,
}: {
  initialTab?: ActiveTab;
  initialUser?: DeskUser | null;
}) {
  const confirm = useConfirm();
  const { data: authSession, isPending: authPending, refetch: refetchSession } = useSession();
  const postalLocation = usePostalLocation();
  const postalLocationRef = useRef(postalLocation);
  postalLocationRef.current = postalLocation;
  const hydrated = useDeskStore((s) => s.hydrated);
  const setHydrated = useDeskStore((s) => s.setHydrated);
  const updatePreferencesMutation = useUpdatePreferencesMutation();
  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab);
  const [visitedTabs, setVisitedTabs] = useState<Set<ActiveTab>>(() => new Set([initialTab]));

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);
  const popstateNavRef = useRef(false);

  const [keepsakeQuery, setKeepsakeQuery] = useState('');
  const [letters, setLetters] = useState<LetterRecord[]>([]);
  const [hasMoreLetters, setHasMoreLetters] = useState(false);
  const [nextBeforeSentAt, setNextBeforeSentAt] = useState<number | null>(null);
  const [loadingMoreLetters, setLoadingMoreLetters] = useState(false);
  const hasLoadedOlderPagesRef = useRef(false);
  const paginationActorRef = useRef<string | null>(null);
  const [user, setUser] = useState<DeskUser | null>(initialUser);
  const [contacts, setContacts] = useState<DeskContact[]>([]);
  const [incomingContactRequests, setIncomingContactRequests] = useState<DeskContactRequest[]>([]);
  const [outgoingContactRequests, setOutgoingContactRequests] = useState<DeskOutgoingContactRequest[]>([]);
  const [pendingContactLetterIds, setPendingContactLetterIds] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<DeskNotification[]>([]);
  const [guestReadNotifIds, setGuestReadNotifIds] = useState<Set<string>>(() => new Set());
  const [mailboxCounters, setMailboxCounters] = useState<DeskMailboxCounters | null>(null);
  const prefs = useDeskStore((s) => s.prefs);
  const setPrefs = useDeskStore((s) => s.setPrefs);
  const [blockedSenders, setBlockedSenders] = useState<BlockedSenderEntry[]>([]);
  const [e2eeConfigured, setE2eeConfigured] = useState(false);
  const [e2eeEnabled, setE2eeEnabled] = useState(false);
  const [deviceVaultUnlocked, setDeviceVaultUnlocked] = useState(false);

  useEffect(() => {
    const uid = authSession?.user?.id;
    if (!uid) {
      setE2eeConfigured(false);
      setE2eeEnabled(false);
      setDeviceVaultUnlocked(false);
      return;
    }
    let cancelled = false;
    void hydrateVaultKeyringForUser(uid).then((ring) => {
      if (!cancelled) {
        setDeviceVaultUnlocked(ring.length > 0);
      }
    });
    void fetch('/api/users/keys', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean; e2eeEnabled?: boolean } | null) => {
        if (!cancelled && data) {
          setE2eeConfigured(Boolean(data.configured));
          setE2eeEnabled(Boolean(data.e2eeEnabled));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authSession?.user?.id]);
  const draft = useDeskStore((s) => s.draft);
  const setDraft = useDeskStore((s) => s.setDraft);
  const [eraTick, setEraTick] = useState(Date.now());

  const [stackOpen, setStackOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collectBusy, setCollectBusy] = useState(false);
  const [seenTransitIds, setSeenTransitIds] = useState<string[]>([]);
  const [dismissedContactReqIds, setDismissedContactReqIds] = useState<string[]>([]);
  const [dismissedClaimBanner, setDismissedClaimBanner] = useState(false);
  const [openClaimSignal, setOpenClaimSignal] = useState(0);
  const toast = useDeskStore((s) => s.toast);
  const setToast = useDeskStore((s) => s.setToast);
  const [hasSyncedOnce, setHasSyncedOnce] = useState(false);
  const [syncFetching, setSyncFetching] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const mutationEpochRef = useRef(0);
  const notifTriggerRef = useRef<HTMLButtonElement | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [readerLetter, setReaderLetter] = useState<LetterRecord | null>(null);
  const [unsealLetter, setUnsealLetter] = useState<LetterRecord | null>(null);
  const [bodyLoadingId, setBodyLoadingId] = useState<string | null>(null);
  const [bodyLoadErrorId, setBodyLoadErrorId] = useState<string | null>(null);
  const [ritualLetter, setRitualLetter] = useState<LetterRecord | null>(null);
  const [atlasLetterId, setAtlasLetterId] = useState<string | null>(null);
  const [issuedCoupon, setIssuedCoupon] = useState<{ token: string; url: string; recipientName?: string } | null>(null);
  const couponUrlInputRef = useRef<HTMLInputElement | null>(null);
  const [guestToken, setGuestTokenState] = useState<string | null>(null);
  const [guestDeskId, setGuestDeskId] = useState<string | null>(null);
  const pendingCouponImportRef = useRef<string | null>(null);
  const pendingToPrefillRef = useRef<string | null>(null);
  const letterBodyInFlightRef = useRef<Map<string, Promise<LetterRecord | null>>>(new Map());

  useEffect(() => {
    const state = loadPersistedState();
    setLetters(mergeDevTestLetters(state.letters));
    setContacts(mergeDevTestContacts(loadContacts()));
    setIncomingContactRequests(mergeDevTestContactRequests([]));
    setOutgoingContactRequests(mergeDevTestOutgoingRequests([]));
    setBlockedSenders(loadBlockedSenders());
    setNotifications(mergeDevTestNotifications(loadNotifications()));
    setGuestReadNotifIds(loadGuestReadNotificationIds());
    const loadedPrefs = loadPrefs();
    setPrefs(loadedPrefs);
    try {
      const rawSeen = window.localStorage.getItem('postal_desk_seen_transit_banner_v1');
      if (rawSeen) {
        const parsed = JSON.parse(rawSeen) as unknown;
        if (Array.isArray(parsed)) {
          setSeenTransitIds(parsed.filter((id): id is string => typeof id === 'string'));
        }
      }
      const rawDismissedContacts = window.localStorage.getItem('postal_desk_dismissed_contact_banner_v1');
      if (rawDismissedContacts) {
        const parsed = JSON.parse(rawDismissedContacts) as unknown;
        if (Array.isArray(parsed)) {
          setDismissedContactReqIds(parsed.filter((id): id is string => typeof id === 'string'));
        }
      }
      if (window.localStorage.getItem('postal_desk_dismissed_claim_banner_v1') === '1') {
        setDismissedClaimBanner(true);
      }
    } catch {}
    const initialDraft = loadDraft(null, loadedPrefs);
    const params = new URLSearchParams(window.location.search);
    const toParam = params.get('to')?.trim();
    const couponParam = params.get('coupon')?.trim();
    const tabParam = readTabFromUrl();
    const resolvedTo = toParam || pendingToPrefillRef.current;
    if (resolvedTo) {
      pendingToPrefillRef.current = resolvedTo;
      initialDraft.recipientIdentifier = resolvedTo;
      saveDraft(initialDraft);
      setActiveTab('desk');
      if (toParam) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('to');
        window.history.replaceState(null, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
      }
    } else if (params.get('replyShare')?.trim()) {
      setActiveTab('desk');
    } else if (tabParam) {
      setActiveTab(tabParam);
    }
    const storedGuestToken = getGuestDeskToken();
    if (storedGuestToken) {
      setGuestTokenState(storedGuestToken);
    }
    if (couponParam && isValidGuestDeskToken(couponParam)) {
      pendingCouponImportRef.current = couponParam;
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('coupon');
      window.history.replaceState(null, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
    }
    setDraft(initialDraft);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const url = new URL(window.location.href);
    const targetPath = WORKSPACE_TAB_PATHS[activeTab];
    const pathChanged = url.pathname !== targetPath;
    url.pathname = targetPath;
    url.searchParams.delete('tab');
    if (activeTab !== 'settings') {
      url.searchParams.delete('section');
    }
    url.searchParams.delete('profileTab');
    const next = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) {
      if (pathChanged && !popstateNavRef.current) {
        window.history.pushState(null, '', next);
        window.scrollTo({ top: 0, behavior: 'auto' });
      } else {
        window.history.replaceState(null, '', next);
      }
    }
    popstateNavRef.current = false;
  }, [hydrated, activeTab]);

  useEffect(() => {
    const onPopState = () => {
      popstateNavRef.current = true;
      const next = readTabFromUrl();
      setActiveTab(next ?? 'desk');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const sessionUser = authSession?.user as
      | (NonNullable<typeof authSession>['user'] & {
          poBoxCode?: string;
          handle?: string | null;
          homeCitySlug?: string;
          receivingPolicy?: DeskPrefs['receivingPolicy'];
          allowAnonymousMail?: boolean;
          hideHandle?: boolean;
          anonDailyCap?: number;
        })
      | undefined;

    if (authPending) {
      return;
    }

    if (!sessionUser) {
      setUser(null);
      return;
    }

    setUser((prev) => ({
      id: sessionUser.id,
      name: sessionUser.name || prev?.name || 'Correspondent',
      email: sessionUser.email,
      homeCity: sessionUser.homeCitySlug || prev?.homeCity || 'dhaka',
      bio: prev?.bio || 'A Dakbaksho correspondent.',
      poBox:
        sessionUser.poBoxCode ||
        prev?.poBox ||
        buildCanonicalPoBoxCode(sessionUser.homeCitySlug || 'dhaka'),
      handle: sessionUser.handle || prev?.handle || undefined,
      defaultSeal: prev?.defaultSeal || 'rose',
      defaultWaxColor: prev?.defaultWaxColor || '#7A1F1F',
      defaultPaper: prev?.defaultPaper,
      defaultFrame: prev?.defaultFrame,
      defaultInk: prev?.defaultInk,
      defaultFont: prev?.defaultFont,
      defaultStamp: prev?.defaultStamp,
      isAdmin: prev?.isAdmin,
      joinedMs: sessionUser.createdAt
        ? new Date(sessionUser.createdAt).getTime()
        : prev?.joinedMs ?? Date.now(),
    }));
  }, [authPending, authSession?.user]);

  useEffect(() => {
    return subscribeAuthEvents((eventType) => {
      if (eventType === 'SIGNED_OUT') {
        clearDeskSyncEtags();
        queryClient.clear();
        notifyServiceWorkerAuthCleared();
        setUser(null);
        setLetters([]);
        setNotifications([]);
        setContacts([]);
        setBlockedSenders([]);
        setMailboxCounters(null);
        void refetchSession();
        if (window.location.pathname !== '/' && window.location.pathname !== '/atlas') {
          window.location.assign('/login');
        }
      } else if (eventType === 'SIGNED_IN' || eventType === 'SESSIONS_REVOKED') {
        clearDeskSyncEtags();
        void refetchSession();
      }
    });
  }, [queryClient, refetchSession]);

  useEffect(() => {
    if (!hydrated || authPending || authSession?.user) return;
    try {
      if (window.sessionStorage.getItem('postal_desk_provisional_prompted_v1')) return;
    } catch {
      return;
    }

    let cancelled = false;
    void fetch('/api/users/handle')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        async (
          data: {
            mode?: string;
            handle?: string | null;
            postalEmail?: string | null;
            expiresAt?: string | null;
          } | null
        ) => {
          if (cancelled || data?.mode !== 'provisional' || !data.postalEmail) return;
          try {
            window.sessionStorage.setItem('postal_desk_provisional_prompted_v1', '1');
          } catch {}

          let expiryLabel = 'soon';
          if (data.expiresAt) {
            const diffDays = Math.max(
              1,
              Math.ceil((new Date(data.expiresAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000))
            );
            expiryLabel = `in ${diffDays} day${diffDays === 1 ? '' : 's'}`;
          }

          const shouldCreate = await confirm({
            title: 'Reserve your @dakbaksho.org handle',
            message: `You have a 7-day guest hold on "${data.postalEmail}" (expires ${expiryLabel}). Create an account to lock this handle permanently before it expires.`,
            confirmLabel: 'Create account',
            cancelLabel: 'Later',
            tone: 'primary',
          });
          if (!cancelled && shouldCreate) {
            setActiveTab('profile');
            setToast(`Create an account to permanently reserve ${data.postalEmail}`);
          }
        }
      )
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [hydrated, authPending, authSession?.user, confirm]);

  useEffect(() => {
    if (!hydrated) return;
    if (
      postalLocation.source === 'gps' ||
      postalLocation.source === 'network' ||
      postalLocation.source === 'manual'
    ) {
      setDraft((prev) =>
        prev.senderCity === postalLocation.city.id
          ? prev
          : { ...prev, senderCity: postalLocation.city.id }
      );
    }
  }, [hydrated, postalLocation.source, postalLocation.city.id]);

  useEffect(() => {
    if (!hydrated) return;
    savePersistedState({
      letters: stripDevTestLetters(letters),
      currentUserId: user?.id ?? null,
    });
  }, [hydrated, letters, user?.id]);

  useEffect(() => {
    if (!hydrated) return;
    savePrefs(prefs);
  }, [hydrated, prefs]);

  useEffect(() => {
    document.documentElement.classList.toggle('gaslamp-mode', prefs.gaslampEnabled);
    document.body.classList.toggle('gaslamp-mode', prefs.gaslampEnabled);
    return () => {
      document.documentElement.classList.remove('gaslamp-mode');
      document.body.classList.remove('gaslamp-mode');
    };
  }, [prefs.gaslampEnabled]);

  const draftLatestRef = useRef(draft);
  draftLatestRef.current = draft;

  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => saveDraft(draft), 350);
    return () => window.clearTimeout(t);
  }, [hydrated, draft]);

  useEffect(() => {
    if (!hydrated) return;
    const flush = () => saveDraft(draftLatestRef.current);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveContacts(contacts);
  }, [hydrated, contacts]);

  useEffect(() => {
    if (!hydrated) return;
    saveBlockedSenders(blockedSenders);
  }, [hydrated, blockedSenders]);

  useEffect(() => {
    if (!hydrated) return;
    saveNotifications(notifications);
  }, [hydrated, notifications]);

  const syncFromServer = useCallback(
    async (opts?: { force?: boolean; scope?: DeskSyncScope; guestTokenOverride?: string | null; importedCoupon?: boolean }): Promise<boolean> => {
      const uid = authSession?.user?.id;
      const activeGuestToken = !uid ? (opts?.guestTokenOverride ?? guestToken) : null;
      if (!uid && !activeGuestToken) return false;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

      const actorKey = uid ?? `guest:${activeGuestToken}`;
      const scope: DeskSyncScope = uid ? (opts?.scope ?? 'all') : 'live';
      const queryKey = DESK_QUERY_KEYS.sync(actorKey, scope);
      const startEpoch = mutationEpochRef.current;

      setSyncFetching(true);
      try {
        const previousData = queryClient.getQueryData<DeskSyncPayload>(queryKey);
        const data = await queryClient.fetchQuery<DeskSyncPayload>({
          queryKey,
          staleTime: opts?.force ? 0 : DESK_SYNC_STALE_MS[scope],
          queryFn: () =>
            fetchDeskSync({
              userId: actorKey,
              scope,
              guestToken: activeGuestToken,
              force: opts?.force,
              previousData,
            }),
        });
        const syncedAt = Date.now();
        setEraTick(syncedAt);
        setSyncError(null);
        setHasSyncedOnce(true);
        if (data.guestDeskId) {
          setGuestDeskId(data.guestDeskId);
        }
        if (data.notModified) {
          return true;
        }
        if (uid && scope === 'all') {
          queryClient.setQueryData<DeskSyncPayload>(DESK_QUERY_KEYS.sync(uid, 'live'), {
            scope: 'live',
            serverNowMs: data.serverNowMs,
            letters: data.letters,
            counters: data.counters,
            notifications: data.notifications,
          });
          queryClient.setQueryData<DeskSyncPayload>(DESK_QUERY_KEYS.sync(uid, 'meta'), {
            scope: 'meta',
            serverNowMs: data.serverNowMs,
            preferences: data.preferences,
            contacts: data.contacts,
            blockedSenders: data.blockedSenders,
            contactRequests: data.contactRequests,
          });
        }

          if (data.counters) {
            setMailboxCounters(data.counters);
          }

          const p = data.preferences;
          if (p) {
            setUser((prev) =>
              prev
                ? {
                    ...prev,
                    name: p.name || prev.name,
                    poBox: p.poBoxCode || prev.poBox,
                    handle: p.handle ?? prev.handle,
                    homeCity: p.homeCitySlug || prev.homeCity,
                    defaultPaper: p.defaultPaper || prev.defaultPaper,
                    defaultFrame: p.defaultFrame || prev.defaultFrame,
                    defaultInk: p.defaultInk || prev.defaultInk,
                    defaultFont: p.defaultFont || prev.defaultFont,
                    isAdmin: Boolean(p.isAdmin),
                  }
                : prev
            );
            setPrefs((prev) => ({
              ...prev,
              receivingPolicy: p.receivingPolicy ?? prev.receivingPolicy,
              allowAnonymousMail: p.allowAnonymousMail ?? prev.allowAnonymousMail,
              hideHandle: p.hideHandle ?? prev.hideHandle,
              nameVisibility: p.nameVisibility ?? prev.nameVisibility,
              anonDailyCap: p.anonDailyCap ?? prev.anonDailyCap,
              defaultPaper: p.defaultPaper ?? prev.defaultPaper,
              defaultFrame: p.defaultFrame ?? prev.defaultFrame,
              defaultInk: p.defaultInk ?? prev.defaultInk,
              defaultFont: p.defaultFont ?? prev.defaultFont,
            }));
            setDraft((prev) => ({
              ...prev,
              senderCity:
                postalLocationRef.current.source === 'gps' ||
                postalLocationRef.current.source === 'network' ||
                postalLocationRef.current.source === 'manual'
                  ? postalLocationRef.current.city.id
                  : p.homeCitySlug || prev.senderCity,
            }));
            if (!p.handle) {
              void fetch('/api/users/handle')
                .then((r) => (r.ok ? r.json() : null))
                .then(
                  (
                    h: {
                      handle?: string | null;
                      postalEmail?: string | null;
                      promotedFromGuest?: boolean;
                    } | null
                  ) => {
                    if (!h?.handle) return;
                    setUser((prev) => (prev ? { ...prev, handle: h.handle ?? prev.handle } : prev));
                    if (h.promotedFromGuest && h.postalEmail) {
                      setToast(`Permanently reserved ${h.postalEmail} to your account`);
                    }
                  }
                )
                .catch(() => {});
            }
          }

          if (Array.isArray(data.letters) && mutationEpochRef.current === startEpoch) {
            const effectiveGuestDeskId = data.guestDeskId ?? guestDeskId;
            const serverLetters = pruneExpiredRecalled(
              data.letters.map((row) => mapServerLetterToRecord(row, uid ?? '', effectiveGuestDeskId))
            );
            setLetters((prev) => {
              const preservedDev = prev.filter((l) => isDevTestLetter(l.id));
              const nonDevPrev =
                preservedDev.length > 0 ? prev.filter((l) => !isDevTestLetter(l.id)) : prev;
              const merged = mergeHeadSyncLetters(
                nonDevPrev,
                serverLetters,
                hasLoadedOlderPagesRef.current
              );
              return preservedDev.length > 0
                ? [...merged, ...preservedDev]
                : mergeDevTestLetters(merged);
            });
            if (!hasLoadedOlderPagesRef.current) {
              setHasMoreLetters(Boolean(data.hasMoreLetters));
              setNextBeforeSentAt(
                typeof data.nextBeforeSentAt === 'number' ? data.nextBeforeSentAt : null
              );
            }
            if (opts?.importedCoupon) {
              const hasArrivedReply = serverLetters.some(
                (l) => l.direction === 'incoming' && l.arrivesAtMs <= syncedAt
              );
              const hasInTransitReply = serverLetters.some(
                (l) => l.direction === 'incoming' && l.arrivesAtMs > syncedAt
              );
              if (hasArrivedReply) {
                setActiveTab('letterbox');
                setToast('Private desk restored · Replies ready in your Letterbox');
              } else {
                setActiveTab('transit');
                setToast(
                  hasInTransitReply
                    ? 'Private desk restored · A reply is on its way in In Transit'
                    : 'Private desk restored in In Transit'
                );
              }
            }
          }
          if (Array.isArray(data.notifications)) {
            setNotifications(mergeDevTestNotifications(data.notifications));
          }
          if (Array.isArray(data.blockedSenders)) {
            setBlockedSenders(data.blockedSenders);
          }
          if (data.contactRequests) {
            if (Array.isArray(data.contactRequests.incoming)) {
              setIncomingContactRequests(mergeDevTestContactRequests(data.contactRequests.incoming));
            }
            if (Array.isArray(data.contactRequests.outgoing)) {
              setOutgoingContactRequests(mergeDevTestOutgoingRequests(data.contactRequests.outgoing));
            }
            if (Array.isArray(data.contactRequests.outgoingLetterIds)) {
              setPendingContactLetterIds(data.contactRequests.outgoingLetterIds);
            }
          }
          if (Array.isArray(data.contacts)) {
            const nextContacts = mergeDevTestContacts(data.contacts);
            setContacts((prev) => {
              if (
                prev.length === nextContacts.length &&
                prev.every(
                  (c, idx) =>
                    c.name === nextContacts[idx]?.name &&
                    c.city === nextContacts[idx]?.city &&
                    c.poBox === nextContacts[idx]?.poBox
                )
              ) {
                return prev;
              }
              return nextContacts;
            });
          }
        return true;
      } catch {
        if (opts?.importedCoupon) {
          setToast('Private desk link not found or already claimed');
        } else {
          setSyncError('Could not reach the post office. Showing your saved mail.');
        }
        return false;
      } finally {
        setSyncFetching(false);
      }
    },
    [authSession?.user?.id, guestToken, guestDeskId, queryClient]
  );

  const syncInitialLoading =
    Boolean(authSession?.user?.id || guestToken) && !hasSyncedOnce && syncFetching;

  const loadMoreLetters = useCallback(async () => {
    const uid = authSession?.user?.id;
    const activeGuestToken = !uid ? guestToken : null;
    if (!hasMoreLetters || !nextBeforeSentAt || loadingMoreLetters) return;
    if (!uid && !activeGuestToken) return;
    const actorKey = uid ?? `guest:${activeGuestToken}`;
    paginationActorRef.current = actorKey;
    setLoadingMoreLetters(true);
    try {
      const data = await fetchDeskSync({
        userId: actorKey,
        scope: 'live',
        guestToken: activeGuestToken,
        force: true,
        beforeSentAt: nextBeforeSentAt,
        limit: 24,
      });
      if (paginationActorRef.current !== actorKey) return;
      const effectiveGuestDeskId = data.guestDeskId ?? guestDeskId;
      const rows = Array.isArray(data.letters) ? data.letters : [];
      if (rows.length > 0) {
        const mapped = pruneExpiredRecalled(
          rows.map((row) => mapServerLetterToRecord(row, uid ?? '', effectiveGuestDeskId))
        );
        hasLoadedOlderPagesRef.current = true;
        setLetters((prev) => appendOlderLetters(prev, mapped));
      }
      const nextCursor = typeof data.nextBeforeSentAt === 'number' ? data.nextBeforeSentAt : null;
      setHasMoreLetters(rows.length > 0 && Boolean(data.hasMoreLetters) && nextCursor !== null);
      setNextBeforeSentAt(rows.length > 0 && data.hasMoreLetters ? nextCursor : null);
    } catch {
      return;
    } finally {
      if (paginationActorRef.current === actorKey) {
        setLoadingMoreLetters(false);
      }
    }
  }, [authSession?.user?.id, guestToken, guestDeskId, hasMoreLetters, nextBeforeSentAt, loadingMoreLetters]);

  const handleManualRefresh = useCallback(() => {
    void syncFromServer({ force: true, scope: 'live' });
  }, [syncFromServer]);

  useEffect(() => {
    clearDeskSyncEtags();
    setHasSyncedOnce(false);
    setSyncError(null);
    setHasMoreLetters(false);
    setNextBeforeSentAt(null);
    setLoadingMoreLetters(false);
    hasLoadedOlderPagesRef.current = false;
    paginationActorRef.current = null;
    if (!hydrated) return;
    if (authSession?.user?.id) {
      void syncFromServer({ force: true, scope: 'all' });
      return;
    }
    const imported = pendingCouponImportRef.current;
    pendingCouponImportRef.current = null;
    if (imported) {
      setGuestDeskToken(imported);
      setGuestTokenState(imported);
      void syncFromServer({
        force: true,
        scope: 'live',
        guestTokenOverride: imported,
        importedCoupon: true,
      });
      return;
    }
    if (guestToken) {
      void syncFromServer({ force: true, scope: 'live', guestTokenOverride: guestToken });
    }
  }, [hydrated, authSession?.user?.id, guestToken, syncFromServer]);

  useEffect(() => {
    if (!hydrated) return;
    if (!authSession?.user?.id && !guestToken) return;
    if (notifOpen || activeTab === 'transit' || activeTab === 'letterbox' || activeTab === 'keepsakes') {
      void syncFromServer({ scope: 'live' });
    } else if (authSession?.user?.id && (activeTab === 'contacts' || activeTab === 'settings' || activeTab === 'profile')) {
      void syncFromServer({ scope: 'meta' });
    }
  }, [hydrated, authSession?.user?.id, guestToken, activeTab, notifOpen, syncFromServer]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => {
      void syncFromServer({ force: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setEraTick(Date.now());
        void syncFromServer({ scope: 'live' });
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    const onSwMessage = (event: MessageEvent) => {
      const msg = event.data as { type?: string; payload?: { title?: string } } | null;
      if (msg?.type !== 'POSTAL_PUSH_RECEIVED') return;
      void syncFromServer({ force: true });
      if (msg.payload?.title) {
        setToast(msg.payload.title);
      }
      if (prefs.soundEnabled) {
        playVintageSound('chime', true);
      }
    };
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    sw?.addEventListener('message', onSwMessage);
    const pollId = window.setInterval(() => {
      if ((authSession?.user?.id || guestToken) && document.visibilityState === 'visible') {
        void syncFromServer({ scope: 'live' });
      }
    }, 60000);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
      sw?.removeEventListener('message', onSwMessage);
      window.clearInterval(pollId);
    };
  }, [syncFromServer, authSession?.user?.id, guestToken, prefs.soundEnabled]);

  const savedDefaultTheme = useMemo(
    () => resolveSavedDefaultStationery(user, prefs),
    [user, prefs]
  );

  const nowEra = eraTick;
  const buckets = useMemo(() => letterBuckets(letters, nowEra), [letters, nowEra]);
  const collectedStampCount = useMemo(() => buildStampCollectionMap(letters).size, [letters]);

  const contactAddressKeys = useMemo(() => {
    const set = new Set<string>();
    for (const c of contacts) {
      const primary = c.poBox?.trim().toLowerCase();
      const box = c.poBoxCode?.trim().toLowerCase();
      const addr = c.postalAddress?.trim().toLowerCase();
      if (primary) set.add(primary);
      if (box) set.add(box);
      if (addr) set.add(addr);
    }
    return set;
  }, [contacts]);

  const pendingContactAddressKeys = useMemo(() => {
    const set = new Set<string>();
    for (const r of outgoingContactRequests) {
      const key = r.targetAddress?.trim().toLowerCase();
      if (key) set.add(key);
    }
    return set;
  }, [outgoingContactRequests]);

  const activeReaderLetter = useMemo(() => {
    if (!readerLetter) return null;
    return letters.find((l) => l.id === readerLetter.id) ?? readerLetter;
  }, [letters, readerLetter]);

  const resolveContactStateForLetter = useCallback(
    (ltr: LetterRecord | null): 'none' | 'can_request' | 'pending' | 'connected' => {
      if (!ltr || !authSession?.user || ltr.senderType === 'ANONYMOUS' || ltr.direction !== 'incoming') {
        return 'none';
      }
      const addrKey = ltr.senderPostalAddress?.trim().toLowerCase();
      if (ltr.contactStatus === 'connected' || (addrKey && contactAddressKeys.has(addrKey))) {
        return 'connected';
      }
      if (
        ltr.contactStatus === 'pending' ||
        pendingContactLetterIds.includes(ltr.id) ||
        (addrKey && pendingContactAddressKeys.has(addrKey))
      ) {
        return 'pending';
      }
      if (ltr.contactStatus === 'can_request' || ltr.canRequestContact) {
        return 'can_request';
      }
      return 'none';
    },
    [authSession?.user, contactAddressKeys, pendingContactAddressKeys, pendingContactLetterIds]
  );
  const stackVisible = stackOpen && buckets.uncollected.length > 0;

  useEffect(() => {
    if (stackOpen && buckets.uncollected.length === 0) {
      setStackOpen(false);
    }
  }, [stackOpen, buckets.uncollected.length]);



  const hasActiveTransit = buckets.inTransit.length > 0;
  const hasRecalledRetention = buckets.recalled.length > 0;
  const nextArrivalMs = useMemo(() => {
    if (buckets.inTransit.length === 0) return null;
    let earliest = Number.POSITIVE_INFINITY;
    for (const l of buckets.inTransit) {
      if (l.arrivesAtMs < earliest) earliest = l.arrivesAtMs;
    }
    return Number.isFinite(earliest) ? earliest : null;
  }, [buckets.inTransit]);

  const nextRecalledExpiryMs = useMemo(() => {
    if (buckets.recalled.length === 0) return null;
    let earliest = Number.POSITIVE_INFINITY;
    for (const l of buckets.recalled) {
      const expiresAtMs = (l.recalledAtMs ?? l.sentAtMs) + RECALLED_RETENTION_MS;
      if (expiresAtMs < earliest) earliest = expiresAtMs;
    }
    return Number.isFinite(earliest) ? earliest : null;
  }, [buckets.recalled]);

  const nextBoundaryMs = useMemo(() => {
    if (nextArrivalMs === null) return nextRecalledExpiryMs;
    if (nextRecalledExpiryMs === null) return nextArrivalMs;
    return Math.min(nextArrivalMs, nextRecalledExpiryMs);
  }, [nextArrivalMs, nextRecalledExpiryMs]);

  useEffect(() => {
    if (!hasActiveTransit && !hasRecalledRetention) return;
    const syncAtBoundary = () => {
      const now = Date.now();
      setEraTick(now);
      if (nextArrivalMs !== null && now >= nextArrivalMs) {
        void syncFromServer({ force: true });
      }
    };
    let timerId: number | null = null;
    if (nextBoundaryMs !== null) {
      const remainingMs = nextBoundaryMs - Date.now();
      const delayMs = remainingMs <= 0 ? 50 : Math.min(remainingMs + 50, 60 * 60 * 1000);
      timerId = window.setTimeout(syncAtBoundary, delayMs);
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncAtBoundary();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [hasActiveTransit, hasRecalledRetention, nextBoundaryMs, nextArrivalMs, syncFromServer]);

  const handleTrackOnAtlas = useCallback(
    (id: string) => {
      const target = letters.find((l) => l.id === id);
      if (target && (isOriginHidden(target) || isDestinationHidden(target))) {
        setToast('Route hidden on Atlas for private-city mail');
        return;
      }
      setAtlasLetterId(id);
      setActiveTab('atlas');
    },
    [letters]
  );

  const handleJumpDesk = useCallback(() => {
    setActiveTab('desk');
  }, []);

  const handleJumpLetterbox = useCallback(() => {
    setActiveTab('letterbox');
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const resolvedNotifications = useMemo(
    () =>
      resolveDeskNotifications({
        serverNotifications: notifications,
        letters,
        nowMs: nowEra,
        isSignedIn: Boolean(authSession?.user),
        guestReadIds: guestReadNotifIds,
      }),
    [notifications, letters, nowEra, authSession?.user, guestReadNotifIds]
  );

  const unreadNotifs = useMemo(
    () => resolvedNotifications.filter((n) => !n.read).length + incomingContactRequests.length,
    [resolvedNotifications, incomingContactRequests.length]
  );
  const [letterboxFilter, setLetterboxFilter] = useState<LetterboxFilter>('all');
  const [letterboxDateKey, setLetterboxDateKey] = useState<string | null>(null);
  const [transitFilter, setTransitFilter] = useState<TransitFilter>('all');

  const transitNavCounts = useMemo(() => {
    let incoming = 0;
    let outgoing = 0;
    let recalled = 0;
    for (const l of letters) {
      if (l.direction === 'outgoing' && l.deliveryState === 'RECALLED' && isRecalledWithinRetention(l, nowEra)) {
        recalled += 1;
        continue;
      }
      if (!hasLetterArrived(l, nowEra) && !l.quarantined && l.deliveryState !== 'RECALLED' && l.deliveryState !== 'QUARANTINED') {
        if (l.direction === 'incoming') incoming += 1;
        else if (l.direction === 'outgoing') outgoing += 1;
      }
    }
    return { all: incoming + outgoing, incoming, outgoing, recalled };
  }, [letters, nowEra]);

  const letterboxNavBase = useMemo(
    () =>
      buckets.inbox
        .filter((l) => l.direction === 'incoming' && !l.archived && l.collected)
        .sort((a, b) => b.arrivesAtMs - a.arrivesAtMs),
    [buckets.inbox]
  );

  const letterboxNavCounts = useMemo(() => {
    let unread = 0;
    let contactsCount = 0;
    let anonymous = 0;
    for (const l of letterboxNavBase) {
      if (!l.opened) unread += 1;
      if (resolveContactStateForLetter(l) === 'connected') contactsCount += 1;
      if (l.senderType === 'ANONYMOUS') anonymous += 1;
    }
    return {
      all: letterboxNavBase.length,
      unread,
      contacts: contactsCount,
      anonymous,
    };
  }, [letterboxNavBase, resolveContactStateForLetter]);

  const letterboxCountsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of letterboxNavBase) {
      const d = new Date(l.arrivesAtMs);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [letterboxNavBase]);

  const sealedLetterboxCount = useMemo(
    () => buckets.uncollected.length + buckets.inbox.filter((l) => !l.opened).length,
    [buckets.uncollected.length, buckets.inbox]
  );

  useEffect(() => {
    if (!hydrated || !hasNativeAndroidChrome()) return;
    document.documentElement.classList.add('android-native-chrome');
    return () => {
      document.documentElement.classList.remove('android-native-chrome');
    };
  }, [hydrated]);

  const hasModalOverlay = Boolean(unsealLetter || ritualLetter || readerLetter || stackVisible);

  useLayoutEffect(() => {
    if (!hydrated || !hasNativeAndroidChrome()) return;
    setNativeWebModalOverlay(hasModalOverlay);
  }, [hydrated, hasModalOverlay]);

  useEffect(() => {
    if (!hydrated || !hasNativeAndroidChrome()) return;
    syncNativeChromeState({
      activeTab,
      isSignedIn: Boolean(authSession?.user),
      isGuest: !authSession?.user,
      isGaslamp: Boolean(prefs.gaslampEnabled),
      inTransitCount: buckets.inTransit.length,
      sealedLetterboxCount,
      unreadNoticeCount: unreadNotifs,
      userName: user?.name ?? null,
      poBoxCode: user?.poBox ?? null,
      postalHandle: user?.handle ? formatPostalEmail(user.handle) : null,
      hideChrome: hasModalOverlay,
      soundEnabled: Boolean(prefs.soundEnabled),
      isAdmin: Boolean(user?.isAdmin),
      contactsCount: contacts.length,
      incomingContactRequestCount: incomingContactRequests.length,
      collectedStampCount,
      totalStampCount: STAMPS.length,
      keepsakesCount: buckets.keepsakes.length,
    });
  }, [
    hydrated,
    activeTab,
    authSession?.user,
    prefs.gaslampEnabled,
    prefs.soundEnabled,
    buckets.inTransit.length,
    buckets.keepsakes.length,
    sealedLetterboxCount,
    unreadNotifs,
    user?.name,
    user?.poBox,
    user?.handle,
    user?.isAdmin,
    contacts.length,
    incomingContactRequests.length,
    collectedStampCount,
    hasModalOverlay,
  ]);

  useEffect(() => {
    if (!hydrated || !hasNativeAndroidChrome()) return;
    syncNativeGuestToken(authSession?.user ? null : guestToken);
  }, [hydrated, authSession?.user, guestToken]);

  useEffect(() => {
    if (!hydrated || !hasNativeAndroidChrome()) return;
    syncNativeNotices({
      notices: resolvedNotifications.map((n) => ({
        id: n.id,
        letterId: n.letterId,
        kind: n.kind,
        title: n.title,
        message: n.message,
        timeLabel: `${format1886ShortDate(n.createdAtMs)} · ${formatClockTime(n.createdAtMs)}`,
        read: n.read,
        targetTab: n.targetTab,
        ...(n.targetPath ? { targetPath: n.targetPath } : {}),
        isAnonymous: n.isAnonymous,
        isExpress: n.isExpress,
        isServerNotification: n.isServerNotification,
      })),
      contactRequests: incomingContactRequests.map((req) => ({
        requestId: req.requestId,
        requesterName: req.requesterName,
        requesterAddress: req.requesterAddress,
      })),
    });
  }, [hydrated, resolvedNotifications, incomingContactRequests]);
  const seenTransitSet = useMemo(() => new Set(seenTransitIds), [seenTransitIds]);
  const unseenIncomingTransitIds = useMemo(
    () =>
      buckets.inTransit
        .filter((l) => l.direction === 'incoming' && !seenTransitSet.has(l.id))
        .map((l) => l.id),
    [buckets.inTransit, seenTransitSet]
  );
  const dismissIncomingTransitBanner = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setSeenTransitIds((prev) => {
      const merged = Array.from(new Set([...prev, ...ids])).slice(-200);
      try {
        window.localStorage.setItem('postal_desk_seen_transit_banner_v1', JSON.stringify(merged));
      } catch {}
      return merged;
    });
  }, []);

  useEffect(() => {
    if (!hydrated || unseenIncomingTransitIds.length === 0) return;
    if (activeTab === 'transit' || activeTab === 'atlas') {
      dismissIncomingTransitBanner(unseenIncomingTransitIds);
    }
  }, [hydrated, activeTab, unseenIncomingTransitIds, dismissIncomingTransitBanner]);

  const showIncomingAlert =
    unseenIncomingTransitIds.length > 0 && activeTab !== 'transit' && activeTab !== 'atlas';

  const dismissedContactReqSet = useMemo(
    () => new Set(dismissedContactReqIds),
    [dismissedContactReqIds]
  );
  const unseenContactReqIds = useMemo(
    () =>
      incomingContactRequests
        .filter((req) => !dismissedContactReqSet.has(req.requestId))
        .map((req) => req.requestId),
    [incomingContactRequests, dismissedContactReqSet]
  );
  const dismissContactRequestBanner = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setDismissedContactReqIds((prev) => {
      const merged = Array.from(new Set([...prev, ...ids])).slice(-200);
      try {
        window.localStorage.setItem(
          'postal_desk_dismissed_contact_banner_v1',
          JSON.stringify(merged)
        );
      } catch {}
      return merged;
    });
  }, []);

  const dismissClaimHandleBanner = useCallback(() => {
    setDismissedClaimBanner(true);
    try {
      window.localStorage.setItem('postal_desk_dismissed_claim_banner_v1', '1');
    } catch {}
  }, []);

  const showToast = useCallback((msg: string) => setToast(msg), []);

  const handleOpenDeskForReplyShare = useCallback(() => {
    setActiveTab('desk');
  }, []);

  const handleApplyReplyShareDraft = useCallback(
    (updater: (prev: DeskDraft) => DeskDraft) => {
      setDraft((prev) => {
        const next = updater(prev);
        saveDraft(next);
        return next;
      });
    },
    []
  );

  useReplyShareHandoff({
    hydrated,
    onOpenDesk: handleOpenDeskForReplyShare,
    onApplyDraft: handleApplyReplyShareDraft,
    onToast: showToast,
  });

  const handleCopyPoBox = useCallback(() => {
    const code = user?.poBox?.trim();
    if (!code) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(code)
        .then(() => showToast(`Copied PO Box ${code}`))
        .catch(() => showToast(`PO Box: ${code}`));
      return;
    }
    showToast(`PO Box: ${code}`);
  }, [user?.poBox, showToast]);

  const handlePullRefresh = useCallback(async (): Promise<PullToRefreshResult> => {
    setEraTick(Date.now());
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showToast('Offline — showing cached mailbox');
      return { message: 'Offline · Cached Mail' };
    }
    const uid = authSession?.user?.id;
    const prevLive = uid
      ? queryClient.getQueryData<DeskSyncPayload>(DESK_QUERY_KEYS.sync(uid, 'live'))
      : undefined;
    const prevIncomingIds = new Set(
      (prevLive?.letters ?? [])
        .filter((l) => l.recipientUserId === uid)
        .map((l) => l.letterId)
    );
    try {
      await Promise.allSettled([
        Promise.resolve(refetchSession()),
        syncFromServer({ force: true }),
      ]);
      setEraTick(Date.now());
      const nextLive = uid
        ? queryClient.getQueryData<DeskSyncPayload>(DESK_QUERY_KEYS.sync(uid, 'live'))
        : undefined;
      let newCount = 0;
      if (prevLive && nextLive?.letters) {
        for (const l of nextLive.letters) {
          if (l.recipientUserId === uid && !prevIncomingIds.has(l.letterId)) {
            newCount += 1;
          }
        }
      }
      return { newCount };
    } catch {
      showToast('Unable to refresh right now');
      return { message: 'Unable to Refresh' };
    }
  }, [authSession?.user?.id, queryClient, refetchSession, syncFromServer, showToast]);

  const handleCollectAll = useCallback(async () => {
    const targets = buckets.uncollected;
    if (collectBusy || targets.length === 0) return;
    const targetIdSet = new Set(targets.map((l) => l.id));
    const realTargetIds = targets.filter((l) => !isDevTestLetter(l.id)).map((l) => l.id);
    mutationEpochRef.current += 1;
    setCollectBusy(true);
    setStackOpen(false);
    setActiveTab('letterbox');
    setLetters((prev) =>
      prev.map((x) =>
        targetIdSet.has(x.id)
          ? { ...x, collected: true, deliveryState: 'COLLECTED' }
          : x
      )
    );
    try {
      if (authSession?.user && realTargetIds.length > 0) {
        const res = await fetch('/api/letters/collect-all', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ letterIds: realTargetIds }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          showToast(data.error || 'Could not collect letters right now');
          await syncFromServer({ force: true });
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          collectedCount?: number;
          collectedIds?: string[];
        };
        const confirmedIds = Array.isArray(data.collectedIds) ? data.collectedIds : [];
        if (confirmedIds.length > 0) {
          const confirmedSet = new Set(confirmedIds);
          mutationEpochRef.current += 1;
          setLetters((prev) =>
            prev.map((x) =>
              confirmedSet.has(x.id)
                ? { ...x, collected: true, deliveryState: 'COLLECTED' }
                : x
            )
          );
          playVintageSound('paper', prefs.soundEnabled);
          showToast('All letters collected');
          return;
        }
        playVintageSound('paper', prefs.soundEnabled);
        showToast('All letters collected');
        await syncFromServer({ force: true });
        return;
      }
      playVintageSound('paper', prefs.soundEnabled);
      showToast('All letters collected');
    } catch {
      showToast('Unable to collect letters right now');
      if (authSession?.user) {
        await syncFromServer({ force: true });
      }
    } finally {
      setCollectBusy(false);
    }
  }, [collectBusy, buckets.uncollected, authSession?.user, prefs.soundEnabled, showToast, syncFromServer]);

  const patchDraft = useCallback((patch: Partial<DeskDraft>) => {
    setDraft((d) => {
      const next = { ...d, ...patch };
      saveDraft(next);
      return next;
    });
  }, []);

  const handleSendContactRequestByAddress = useCallback(
    async (address: string): Promise<string | null> => {
      const trimmedAddr = address.trim();
      if (!trimmedAddr) {
        return 'Enter a PO Box code or @dakbaksho.org handle first.';
      }
      if (!authSession?.user) {
        showToast('Sign in to send a contact request');
        return 'Sign in to send a contact request.';
      }
      try {
        const res = await fetch('/api/contacts/requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address: trimmedAddr }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          status?: string;
          error?: string;
        };
        if (!res.ok) {
          const msg = data.error || 'Could not send contact request.';
          showToast(msg);
          return msg;
        }
        if (data.status === 'already_connected') {
          showToast('Already in your Contacts');
          void syncFromServer({ force: true });
          return null;
        }
        if (data.status === 'accepted') {
          showToast('Added to each other’s Contacts.');
          void syncFromServer({ force: true });
          return null;
        }
        showToast('Contact request sent');
        void syncFromServer({ force: true });
        return null;
      } catch {
        const msg = 'Unable to send contact request right now.';
        showToast(msg);
        return msg;
      }
    },
    [authSession?.user, showToast, syncFromServer]
  );

  const handleCancelContactRequest = useCallback(
    async (requestId: string) => {
      if (isDevTestRequestId(requestId)) {
        setOutgoingContactRequests((prev) => prev.filter((r) => r.requestId !== requestId));
        showToast('Contact request cancelled');
        return;
      }
      try {
        const res = await fetch('/api/contacts/requests', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requestId }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          showToast(data.error || 'Could not cancel request');
          return;
        }
        const cancelled = outgoingContactRequests.find((r) => r.requestId === requestId);
        setOutgoingContactRequests((prev) => prev.filter((r) => r.requestId !== requestId));
        if (cancelled?.letterId) {
          setPendingContactLetterIds((prev) => prev.filter((id) => id !== cancelled.letterId));
          setLetters((prev) =>
            prev.map((x) =>
              x.id === cancelled.letterId && x.contactStatus === 'pending'
                ? { ...x, contactStatus: 'can_request' }
                : x
            )
          );
        }
        showToast('Contact request cancelled');
        void syncFromServer({ force: true });
      } catch {
        showToast('Unable to cancel request right now');
      }
    },
    [outgoingContactRequests, showToast, syncFromServer]
  );

  const handleRequestContact = useCallback(
    async (letter: LetterRecord) => {
      if (!authSession?.user) {
        showToast('Sign in to send a contact request');
        return;
      }
      try {
        const res = await fetch('/api/contacts/requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ letterId: letter.id }),
        });
        const data = (await res.json().catch(() => ({}))) as { status?: string; error?: string };
        if (!res.ok) {
          showToast(data.error || 'Could not send contact request');
          return;
        }
        if (data.status === 'already_connected' || data.status === 'accepted') {
          setPendingContactLetterIds((prev) => prev.filter((id) => id !== letter.id));
          setLetters((prev) =>
            prev.map((x) => (x.id === letter.id ? { ...x, contactStatus: 'connected' } : x))
          );
          showToast(
            data.status === 'already_connected'
              ? 'Already in your Contacts'
              : 'Added to each other’s Contacts.'
          );
          void syncFromServer({ force: true });
          return;
        }
        setPendingContactLetterIds((prev) => (prev.includes(letter.id) ? prev : [...prev, letter.id]));
        setLetters((prev) =>
          prev.map((x) =>
            x.id === letter.id && x.contactStatus !== 'connected'
              ? { ...x, contactStatus: 'pending' }
              : x
          )
        );
        showToast('Contact request sent');
      } catch {
        showToast('Unable to send contact request right now');
      }
    },
    [authSession?.user, showToast, syncFromServer]
  );

  const handleRespondContactRequest = useCallback(
    async (requestId: string, action: 'accept' | 'decline') => {
      if (isDevTestRequestId(requestId)) {
        const req = incomingContactRequests.find((r) => r.requestId === requestId);
        setIncomingContactRequests((prev) => prev.filter((r) => r.requestId !== requestId));
        if (action === 'accept' && req) {
          const added: DeskContact = {
            name: req.requesterName,
            city: req.requesterCity,
            poBox: req.requesterAddress,
            poBoxCode: req.requesterAddress,
            postalAddress: null,
          };
          setContacts((prev) => [
            added,
            ...prev.filter((x) => x.poBox !== added.poBox),
          ]);
          showToast(`${added.name} added to your Contacts`);
        } else {
          showToast('Contact request declined');
        }
        return;
      }
      try {
        const res = await fetch('/api/contacts/requests', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requestId, action }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          status?: string;
          contact?: DeskContact;
          error?: string;
        };
        if (!res.ok) {
          showToast(data.error || 'Unable to process contact request');
          return;
        }
        setIncomingContactRequests((prev) => prev.filter((r) => r.requestId !== requestId));
        if (action === 'accept' && data.contact) {
          const added = data.contact;
          setContacts((prev) => [
            added,
            ...prev.filter((x) => !(x.name === added.name && x.poBox === added.poBox)),
          ]);
          showToast(`Connected with ${added.name}`);
        } else {
          showToast('Contact request declined');
        }
        void syncFromServer({ force: true });
      } catch {
        showToast('Unable to reach server right now');
      }
    },
    [showToast, syncFromServer]
  );

  useEffect(() => {
    if (!hydrated || !hasNativeAndroidChrome()) return;
    const handleNativeAction = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || typeof detail.type !== 'string') return;
      if (detail.type === 'navigate_tab' && typeof detail.tab === 'string') {
        const nextTab = detail.tab as ActiveTab;
        startTransition(() => {
          setActiveTab(nextTab);
        });
        return;
      }
      if (detail.type === 'claim_handle') {
        startTransition(() => {
          setActiveTab('profile');
        });
        setOpenClaimSignal((n) => n + 1);
        return;
      }
      if (detail.type === 'toggle_gaslamp') {
        setPrefs((p) => ({ ...p, gaslampEnabled: !p.gaslampEnabled }));
        return;
      }
      if (detail.type === 'toggle_sound') {
        setPrefs((p) => {
          const next = { ...p, soundEnabled: !p.soundEnabled };
          if (next.soundEnabled) playVintageSound('chime', true);
          return next;
        });
        return;
      }
      if (detail.type === 'mark_all_notices_read') {
        if (authSession?.user) {
          const previous = notifications;
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
          void fetch('/api/notifications', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ markAllRead: true }),
          })
            .then((res) => {
              if (!res.ok) {
                setNotifications(previous);
                showToast('Could not mark notifications read');
              }
            })
            .catch(() => {
              setNotifications(previous);
              showToast('Could not mark notifications read');
            });
        } else {
          setGuestReadNotifIds((prev) => {
            const next = new Set(prev);
            for (const item of resolvedNotifications) next.add(item.id);
            saveGuestReadNotificationIds(next);
            return next;
          });
        }
        return;
      }
      if (detail.type === 'open_notice' && typeof detail.id === 'string') {
        const noticeId = detail.id;
        const isServer = Boolean(detail.isServerNotification);
        if (isServer) {
          setNotifications((prev) =>
            prev.map((x) => (x.id === noticeId ? { ...x, read: true } : x))
          );
          if (
            authSession?.user &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(noticeId)
          ) {
            void fetch('/api/notifications', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: noticeId }),
            }).catch(() => {});
          }
        } else {
          setGuestReadNotifIds((prev) => {
            const next = new Set(prev);
            next.add(noticeId);
            saveGuestReadNotificationIds(next);
            return next;
          });
        }
        const targetPath = typeof detail.targetPath === 'string' ? detail.targetPath : '';
        if (targetPath === '/profile/shared') {
          setActiveTab('profile_shared');
        } else {
          const targetTab = typeof detail.targetTab === 'string' ? detail.targetTab : 'letterbox';
          if (targetTab === 'atlas' && typeof detail.letterId === 'string' && detail.letterId) {
            setAtlasLetterId(detail.letterId);
          }
          setActiveTab(targetTab as ActiveTab);
        }
        return;
      }
      if (
        detail.type === 'respond_contact_request' &&
        typeof detail.requestId === 'string' &&
        (detail.action === 'accept' || detail.action === 'decline')
      ) {
        void handleRespondContactRequest(detail.requestId, detail.action);
        return;
      }
      if (detail.type === 'track_letter' && typeof detail.letterId === 'string' && detail.letterId) {
        setAtlasLetterId(detail.letterId);
        startTransition(() => {
          setActiveTab('atlas');
        });
        return;
      }
      if (detail.type === 'compose_to_contact' && typeof detail.poBox === 'string') {
        const contactName = typeof detail.name === 'string' ? detail.name.trim() : '';
        const contactCity = typeof detail.city === 'string' ? detail.city : '';
        const firstName = contactName.split(/\s+/)[0] || contactName;
        patchDraft({
          recipientName: contactName,
          recipientCity: contactCity,
          recipientIdentifier: detail.poBox,
          salutation: firstName ? `My Dear ${firstName},` : '',
        });
        startTransition(() => {
          setActiveTab('desk');
        });
        return;
      }
      if (detail.type === 'open_auth') {
        window.location.assign('/login');
        return;
      }
      if (detail.type === 'sign_out') {
        void (async () => {
          const ok = await confirm({
            title: 'Sign out?',
            message: 'Sign out of your account on this device?',
            confirmLabel: 'Sign out',
            tone: 'danger',
          });
          if (!ok) return;
          await signOut().catch(() => {});
          await lockVaultForUser(authSession?.user?.id);
          setE2eeConfigured(false);
          setE2eeEnabled(false);
          setDeviceVaultUnlocked(false);
          setUser(null);
          setLetters([]);
          setNotifications([]);
          setContacts([]);
          setBlockedSenders([]);
          setIncomingContactRequests([]);
          setOutgoingContactRequests([]);
          setPendingContactLetterIds([]);
          clearDeskSyncEtags();
          queryClient.clear();
          notifyServiceWorkerAuthCleared();
          broadcastAuthEvent('SIGNED_OUT');
          await refetchSession();
          window.location.assign('/login');
        })();
      }
    };
    window.addEventListener('dakbaksho:native-action', handleNativeAction);
    return () => {
      window.removeEventListener('dakbaksho:native-action', handleNativeAction);
    };
  }, [
    hydrated,
    authSession?.user,
    notifications,
    resolvedNotifications,
    handleRespondContactRequest,
    patchDraft,
    confirm,
    queryClient,
    refetchSession,
    showToast,
  ]);

  const handleClearReply = useCallback(() => {
    setDraft((prev) => {
      const next = {
        ...prev,
        replyToId: null,
        replyViaCoupon: false,
        ...(prev.replyViaCoupon || !prev.recipientIdentifier.trim() ? { recipientCity: '' } : {}),
      };
      saveDraft(next);
      return next;
    });
  }, []);

  const handlePreviewAtlas = useCallback(() => {
    if (
      draft.anonymous ||
      !draft.recipientCity ||
      draft.senderCity === UNDISCLOSED_ORIGIN_SLUG ||
      draft.recipientCity === UNDISCLOSED_ORIGIN_SLUG
    ) {
      setToast('Route Atlas unavailable for hidden-city mail');
      return;
    }
    setAtlasLetterId('desk_draft');
    setActiveTab('atlas');
  }, [draft.anonymous, draft.senderCity, draft.recipientCity]);

  const prewarmAtlas = useCallback(() => {
    void loadWorldAtlasGeometry();
    void loadAtlasModule().catch(() => {});
  }, []);

  const draftRoute = useMemo(
    () =>
      draft.recipientCity &&
      !draft.anonymous &&
      draft.senderCity !== UNDISCLOSED_ORIGIN_SLUG &&
      draft.recipientCity !== UNDISCLOSED_ORIGIN_SLUG
        ? {
            senderCity: draft.senderCity,
            recipientCity: draft.recipientCity,
          }
        : null,
    [draft.senderCity, draft.recipientCity, draft.anonymous]
  );

  const ritualLetterRef = useRef(ritualLetter);
  ritualLetterRef.current = ritualLetter;

  const invalidateLiveSyncCache = useCallback(
    (guestTokenOverride?: string | null) => {
      const uid = authSession?.user?.id;
      const activeGuestToken = !uid ? (guestTokenOverride ?? guestToken) : null;
      const actorKey = uid ?? (activeGuestToken ? `guest:${activeGuestToken}` : null);
      clearDeskSyncEtags();
      if (!actorKey) return;
      queryClient.removeQueries({ queryKey: DESK_QUERY_KEYS.sync(actorKey, 'live') });
      queryClient.removeQueries({ queryKey: DESK_QUERY_KEYS.sync(actorKey, 'all') });
    },
    [authSession?.user?.id, guestToken, queryClient]
  );

  const handleDispatched = useCallback(
    (letter: LetterRecord) => {
      mutationEpochRef.current += 1;
      invalidateLiveSyncCache(letter.replyCoupon ?? null);
      setRitualLetter(letter);
    },
    [invalidateLiveSyncCache]
  );

  const handleRecallLetter = useCallback(
    async (letter: LetterRecord) => {
      const ok = await confirm({
        title: 'Recall Letter?',
        message: `Recall your letter to "${letter.recipientName}" before it leaves the post office?`,
        confirmLabel: 'Recall Letter',
        tone: 'danger',
      });
      if (!ok) return;
      const recalledAtMs = Date.now();
      mutationEpochRef.current += 1;
      invalidateLiveSyncCache();
      setLetters((prev) =>
        prev.map((x) =>
          x.id === letter.id ? { ...x, deliveryState: 'RECALLED', recalledAtMs } : x
        )
      );
      if (!isDevTestLetter(letter.id)) {
        void fetch(`/api/letters/${encodeURIComponent(letter.id)}/recall`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(!authSession?.user?.id ? guestAuthHeaders(guestToken) : {}),
          },
          body: JSON.stringify({ version: letter.version }),
        }).catch(() => {});
      }
      showToast('Letter recalled. Kept in Recalled for 7 days.');
    },
    [authSession?.user?.id, guestToken, confirm, showToast, invalidateLiveSyncCache]
  );

  const handleBlockSender = useCallback(
    async (letter: LetterRecord) => {
      if (!authSession?.user?.id) {
        const ok = await confirm({
          title: 'Account required to block',
          message:
            'Create a free PO Box account to permanently block senders across devices.',
          confirmLabel: 'Got it',
          tone: 'primary',
        });
        if (ok) setReaderLetter(null);
        return;
      }
      const ok = await confirm({
        title: 'Block sender?',
        message: `Block "${letter.senderName}"? Future letters from this sender will be silently blocked, and this letter will be removed.`,
        confirmLabel: 'Block sender',
        tone: 'danger',
      });
      if (!ok) return;
      const entry: BlockedSenderEntry = {
        id: crypto.randomUUID(),
        label: letter.senderName,
        poBoxCode: null,
        isAnonymous: letter.senderType === 'ANONYMOUS',
        reason: 'Blocked from letter reader',
        createdAtMs: Date.now(),
      };
      setBlockedSenders((prev) => [entry, ...prev]);
      setLetters((prev) => prev.filter((x) => x.id !== letter.id));
      setReaderLetter(null);
      if (!isDevTestLetter(letter.id)) {
        void fetch('/api/users/block', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ letterId: letter.id }),
        }).catch(() => {});
      }
      showToast(`Blocked ${letter.senderName}`);
    },
    [authSession?.user?.id, confirm, showToast]
  );

  const handleBlockPoBox = useCallback(
    async (poBoxCode: string) => {
      const ok = await confirm({
        title: 'Block PO Box?',
        message: `Block all incoming mail from PO Box "${poBoxCode}"?`,
        confirmLabel: 'Block PO Box',
        tone: 'danger',
      });
      if (!ok) return;
      const entry: BlockedSenderEntry = {
        id: crypto.randomUUID(),
        label: poBoxCode,
        poBoxCode,
        isAnonymous: false,
        reason: 'Blocked manually',
        createdAtMs: Date.now(),
      };
      setBlockedSenders((prev) => [
        entry,
        ...prev.filter((x) => x.poBoxCode !== poBoxCode),
      ]);
      void fetch('/api/users/block', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ poBoxCode }),
      }).catch(() => {});
      showToast(`Blocked PO Box ${poBoxCode}`);
    },
    [confirm, showToast]
  );

  const handleUnblockSender = useCallback(
    async (blockId: string) => {
      const target = blockedSenders.find((x) => x.id === blockId);
      const ok = await confirm({
        title: 'Unblock Correspondent?',
        message: `Allow mail from "${target?.label ?? 'this correspondent'}" again?`,
        confirmLabel: 'Unblock',
        tone: 'primary',
      });
      if (!ok) return;
      setBlockedSenders((prev) => prev.filter((x) => x.id !== blockId));
      void fetch('/api/users/block', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ blockId }),
      }).catch(() => {});
      showToast('Correspondent unblocked');
    },
    [blockedSenders, confirm, showToast]
  );

  const handleQuarantineDecision = useCallback(
    async (letter: LetterRecord, action: 'accept' | 'reject', blockSender = false) => {
      const ok = await confirm(
        action === 'accept'
          ? {
              title: 'Accept held letter?',
              message: `Move the letter from "${letter.senderName}" to your waiting stack?`,
              confirmLabel: 'Accept letter',
              tone: 'primary',
            }
          : blockSender
            ? {
                title: 'Discard letter and block sender?',
                message: `Permanently discard this letter and block "${letter.senderName}" from sending future mail?`,
                confirmLabel: 'Discard & block',
                tone: 'danger',
              }
            : {
                title: 'Discard held letter?',
                message: `Permanently discard this letter from "${letter.senderName}"? This cannot be undone.`,
                confirmLabel: 'Discard letter',
                tone: 'danger',
              }
      );
      if (!ok) return;
      mutationEpochRef.current += 1;
      invalidateLiveSyncCache();
      if (action === 'accept') {
        setLetters((prev) =>
          prev.map((x) =>
            x.id === letter.id
              ? { ...x, quarantined: false, deliveryState: 'ARRIVED_AT_POSTBOX' }
              : x
          )
        );
        showToast('Letter moved to your waiting stack');
      } else {
        setLetters((prev) => prev.filter((x) => x.id !== letter.id));
        if (blockSender) {
          setBlockedSenders((prev) => [
            {
              id: crypto.randomUUID(),
              label: letter.senderName,
              poBoxCode: null,
              isAnonymous: letter.senderType === 'ANONYMOUS',
              reason: 'Discarded from held mail',
              createdAtMs: Date.now(),
            },
            ...prev,
          ]);
        }
        showToast(blockSender ? 'Letter discarded and sender blocked' : 'Held letter discarded');
      }
      if (!isDevTestLetter(letter.id)) {
        void fetch(`/api/letters/${encodeURIComponent(letter.id)}/quarantine`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, blockSender, version: letter.version }),
        }).catch(() => {});
      }
    },
    [confirm, showToast, invalidateLiveSyncCache]
  );

  useEffect(() => {
    if (!hydrated || !authSession?.user?.id) return;
    const importedToken = pendingCouponImportRef.current;
    pendingCouponImportRef.current = null;
    const storedToken = getGuestDeskToken();
    const tokensToClaim = Array.from(
      new Set(
        [importedToken, storedToken].filter(
          (t): t is string => typeof t === 'string' && isValidGuestDeskToken(t)
        )
      )
    );
    if (tokensToClaim.length === 0) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/guest/claim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tokens: tokensToClaim }),
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { claimedSent?: number; claimedReplies?: number };
        clearGuestDeskToken();
        setGuestTokenState(null);
        setGuestDeskId(null);
        const total = (data.claimedSent ?? 0) + (data.claimedReplies ?? 0);
        if (total > 0) {
          showToast('Your Private Desk letters have been moved to your PO Box');
          void handleManualRefresh();
        } else if (importedToken) {
          showToast('Private desk link not found or already claimed');
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, authSession?.user?.id, showToast, handleManualRefresh]);

  const handleResetGuestDesk = useCallback(async () => {
    const ok = await confirm({
      title: 'Start a new Private Desk?',
      message:
        'This clears your current Private Desk link from this device. Make sure you copied your link first if you still need it.',
      confirmLabel: 'Start New Desk',
      tone: 'danger',
    });
    if (!ok) return;
    clearGuestDeskToken();
    setGuestTokenState(null);
    setGuestDeskId(null);
    setLetters((prev) => prev.filter((l) => isDevTestLetter(l.id)));
    showToast('Started a fresh Private Desk');
  }, [confirm, showToast]);

  const finishRitual = useCallback(() => {
    const letter = ritualLetterRef.current;
    if (!letter) return;
    ritualLetterRef.current = null;
    mutationEpochRef.current += 1;
    invalidateLiveSyncCache(letter.replyCoupon ?? null);
    setRitualLetter(null);
    setEraTick(Date.now());
    setLetters((prev) => (prev.some((x) => x.id === letter.id) ? prev : [letter, ...prev]));
    setDraft((d) => ({
      ...defaultDraft(user, prefs, {
        randomStyle: true,
        excludeStyle: {
          paper: letter.paper,
          frame: letter.frame,
          ink: letter.ink,
          font: letter.font,
          stamp: letter.stamp,
          seal: letter.seal,
          waxColor: letter.waxColor,
        },
      }),
      senderName: d.senderName,
      senderCity: d.senderCity,
    }));
    setActiveTab('transit');
    showToast('Letter posted');
    playVintageSound('chime', prefs.soundEnabled);
    if (letter.replyCoupon && typeof window !== 'undefined') {
      const hadExistingPass = Boolean(getGuestDeskToken());
      setGuestDeskToken(letter.replyCoupon);
      setGuestTokenState(letter.replyCoupon);
      const couponUrl = buildGuestDeskUrl(letter.replyCoupon, window.location.origin);
      if (!hadExistingPass) {
        if (hasNativeBottomSheets() && getNativeBridge()?.openInputSheet) {
          void openNativeInputSheet({
            title: 'Private Desk Link',
            subtitle: "Keep this link to read replies. Don't share it.",
            initialValue: couponUrl,
            helperText: 'Saved on this device.',
            confirmLabel: 'Copy link',
            cancelLabel: 'Done',
            readOnly: true,
          }).then((res) => {
            if (res !== null) showToast('Private desk link copied');
          });
        } else {
          setIssuedCoupon({
            token: letter.replyCoupon,
            url: couponUrl,
            recipientName: letter.recipientName,
          });
        }
      } else {
        showToast('Letter posted · Saved to your Private Desk');
      }
      void syncFromServer({ force: true, scope: 'live', guestTokenOverride: letter.replyCoupon });
    } else if (authSession?.user?.id) {
      void syncFromServer({ force: true, scope: 'live' });
    }
  }, [authSession?.user?.id, user, prefs, showToast, syncFromServer, invalidateLiveSyncCache]);

  const hydrateLetterBody = useCallback(
    (letter: LetterRecord) => {
      if (!needsLetterBodyFetch(letter) || isDevTestLetter(letter.id)) return;
      const uid = authSession?.user?.id ?? '';
      if (!uid && !guestToken) {
        setBodyLoadingId((prev) => (prev === letter.id ? null : prev));
        setBodyLoadErrorId(letter.id);
        return;
      }
      if (letterBodyInFlightRef.current.has(letter.id)) return;
      setBodyLoadingId(letter.id);
      setBodyLoadErrorId((prev) => (prev === letter.id ? null : prev));

      const req = fetch(`/api/letters/${encodeURIComponent(letter.id)}`, {
        method: 'GET',
        headers: !uid ? guestAuthHeaders(guestToken) : undefined,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { letter?: ServerLetterRow } | null) => {
          if (!data?.letter) {
            setBodyLoadErrorId(letter.id);
            return null;
          }
          setBodyLoadErrorId((prev) => (prev === letter.id ? null : prev));
          const full = mapServerLetterToRecord(data.letter, uid, guestDeskId);
          const hasServerStatus = Boolean(data.letter.senderContactStatus);
          setLetters((prev) =>
            prev.map((x) => {
              if (x.id !== full.id) return x;
              return hasServerStatus
                ? full
                : { ...full, contactStatus: x.contactStatus ?? full.contactStatus };
            })
          );
          setUnsealLetter((prev) => {
            if (!prev || prev.id !== full.id) return prev;
            return hasServerStatus
              ? full
              : { ...full, contactStatus: prev.contactStatus ?? full.contactStatus };
          });
          setReaderLetter((prev) => {
            if (!prev || prev.id !== full.id) return prev;
            return hasServerStatus
              ? full
              : { ...full, contactStatus: prev.contactStatus ?? full.contactStatus };
          });
          return full;
        })
        .catch(() => {
          setBodyLoadErrorId(letter.id);
          return null;
        })
        .finally(() => {
          letterBodyInFlightRef.current.delete(letter.id);
          setBodyLoadingId((prev) => (prev === letter.id ? null : prev));
        });

      letterBodyInFlightRef.current.set(letter.id, req);
    },
    [authSession?.user?.id, guestToken, guestDeskId]
  );

  const openLetterFlow = useCallback(
    (id: string) => {
      const letter = letters.find((l) => l.id === id);
      if (!letter) return;
      if (hasNativeAndroidChrome()) {
        setNativeWebModalOverlay(true);
      }
      if (needsLetterBodyFetch(letter)) {
        hydrateLetterBody(letter);
      }
      if (!letter.opened) {
        setUnsealLetter(letter);
        return;
      }
      setReaderLetter(letter);
    },
    [letters, hydrateLetterBody]
  );

  const onUnsealed = useCallback(
    (letter: LetterRecord) => {
      mutationEpochRef.current += 1;
      setLetters((prev) =>
        prev.map((l) => (l.id === letter.id ? { ...l, opened: true, deliveryState: 'OPENED' } : l))
      );
      setUnsealLetter(null);
      setReaderLetter({ ...letter, opened: true, deliveryState: 'OPENED' });
      playVintageSound('paper', prefs.soundEnabled);
      if (!isDevTestLetter(letter.id) && (authSession?.user?.id || guestToken)) {
        void fetch(`/api/letters/${encodeURIComponent(letter.id)}/unseal`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(!authSession?.user?.id ? guestAuthHeaders(guestToken) : {}),
          },
          body: JSON.stringify({ version: letter.version || 1 }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data: { letter?: ServerLetterRow } | null) => {
            if (data?.letter) {
              const hasServerStatus = Boolean(data.letter.senderContactStatus);
              const updated = mapServerLetterToRecord(
                data.letter,
                authSession?.user?.id ?? '',
                guestDeskId
              );
              setLetters((prev) =>
                prev.map((x) => {
                  if (x.id !== updated.id) return x;
                  return hasServerStatus
                    ? updated
                    : { ...updated, contactStatus: x.contactStatus ?? updated.contactStatus };
                })
              );
              setReaderLetter((prev) => {
                if (!prev || prev.id !== updated.id) return prev;
                return hasServerStatus
                  ? updated
                  : { ...updated, contactStatus: prev.contactStatus ?? updated.contactStatus };
              });
            }
          })
          .catch(() => {});
      }
    },
    [authSession?.user, guestToken, guestDeskId, prefs.soundEnabled]
  );

  if (!hydrated) {
    return <div className="app-shell app-shell-boot" />;
  }

  return (
    <div className={prefs.gaslampEnabled ? 'gaslamp-mode' : ''}>
      <OpeningCurtain />

      <div className="app-shell">
        <header className="masthead">
          <div className="masthead-inner">
            <Link
              href="/"
              className="brand-block"
              aria-label="Dakbaksho Home"
              onClick={(e) => {
                setNotifOpen(false);
                setMenuOpen(false);
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  setActiveTab('desk');
                }
              }}
            >
              <div className="brand-crest" aria-hidden="true">
                <img
                  className="brand-crest-art"
                  src="/assets/images/pillar-postbox.webp?v=2"
                  alt=""
                  width={40}
                  height={40}
                  decoding="async"
                />
              </div>
              <div>
                <h1 className="brand-title">Dakbaksho</h1>
              </div>
            </Link>
            <div className="clock-and-tools">
              <div className="popover-anchor">
                <button
                  ref={notifTriggerRef}
                  type="button"
                  id="notifNavBtn"
                  className={`icon-btn${notifOpen ? ' open' : ''}`}
                  aria-label="Notices"
                  aria-expanded={notifOpen}
                  aria-haspopup="dialog"
                  onMouseEnter={prewarmAtlas}
                  onFocus={prewarmAtlas}
                  onClick={() => {
                    setMenuOpen(false);
                    if (!notifOpen) {
                      setEraTick(Date.now());
                    }
                    setNotifOpen((o) => !o);
                  }}
                >
                  <svg className="btn-svg-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M10 2.8C7.1 2.8 5.2 4.9 5.2 7.8V11.8L3.4 14.2H16.6L14.8 11.8V7.8C14.8 4.9 12.9 2.8 10 2.8Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M8 15.2C8.4 16.4 9.1 17 10 17C10.9 17 11.6 16.4 12 15.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <span>Notices</span>
                  {unreadNotifs > 0 && (
                    <span id="badgeNotif" className="tab-badge alert">
                      {unreadNotifs}
                    </span>
                  )}
                </button>
                <Popover
                  open={notifOpen}
                  onClose={() => setNotifOpen(false)}
                  title="Notices"
                  align="right"
                  triggerRef={notifTriggerRef}
                  alwaysPopover
                  className="notif-popover-panel"
                  footer={
                    resolvedNotifications.some((n) => !n.read) ? (
                      <button
                        type="button"
                        id="markAllReadBtn"
                        className="icon-btn notif-mark-read-btn"
                        onClick={() => {
                          if (authSession?.user) {
                            const previous = notifications;
                            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                            void fetch('/api/notifications', {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ markAllRead: true }),
                            })
                              .then((res) => {
                                if (!res.ok) {
                                  setNotifications(previous);
                                  showToast('Could not mark notifications read');
                                }
                              })
                              .catch(() => {
                                setNotifications(previous);
                                showToast('Could not mark notifications read');
                              });
                          } else {
                            setGuestReadNotifIds((prev) => {
                              const next = new Set(prev);
                              for (const item of resolvedNotifications) next.add(item.id);
                              saveGuestReadNotificationIds(next);
                              return next;
                            });
                          }
                        }}
                      >
                        Mark all read
                      </button>
                    ) : undefined
                  }
                >
                  <div id="notifList" className="notif-list">
                    {incomingContactRequests.length > 0 && (
                      <div className="notif-requests-group">
                        {incomingContactRequests.map((req) => (
                          <div key={req.requestId} className="notif-item unread notif-request-card">
                            <span className="notif-avatar tone-contact" aria-hidden="true">
                              <ContactPendingIcon className="notif-avatar-ico" />
                              <span className="notif-avatar-badge badge-crimson">
                                <ArrowDownLeftIcon className="notif-badge-ico" />
                              </span>
                            </span>
                            <div className="notif-item-content">
                              <strong className="notif-item-title">{req.requesterName}</strong>
                              <span className="notif-item-msg">
                                {req.requesterAddress} wants to connect.
                              </span>
                              <div className="notif-request-actions">
                                <button
                                  type="button"
                                  className="icon-btn btn-crimson compact-chip-btn"
                                  onClick={() => void handleRespondContactRequest(req.requestId, 'accept')}
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn compact-chip-btn"
                                  onClick={() => void handleRespondContactRequest(req.requestId, 'decline')}
                                >
                                  Decline
                                </button>
                              </div>
                            </div>
                            <span className="notif-unread-dot" aria-hidden="true" />
                          </div>
                        ))}
                      </div>
                    )}
                    {resolvedNotifications.length === 0 && incomingContactRequests.length === 0 && (
                      <div className="empty-ledger">No notices yet.</div>
                    )}
                    {resolvedNotifications.map((n) => {
                      const isContact = n.kind === 'contact_accepted';
                      const isSealBroken =
                        n.kind === 'sealed_link_opened' || n.kind === 'sealed_link_frozen';
                      const isAnnouncement = n.kind === 'announcement';
                      const isDelivered = n.kind === 'mail_delivered';
                      const isArrived = n.kind === 'mail_arrived';
                      const isAnonymous = n.isAnonymous;
                      const isExpress = n.isExpress;
                      const avatarTone = isAnnouncement
                        ? 'tone-announcement'
                        : isContact
                          ? 'tone-contact'
                          : isSealBroken
                            ? 'tone-seal-broken'
                            : isDelivered
                              ? 'tone-delivered'
                              : isAnonymous
                                ? 'tone-anonymous'
                                : isExpress
                                  ? 'tone-express'
                                  : isArrived
                                    ? 'tone-arrived'
                                    : 'tone-transit';
                      const badgeTone = isSealBroken
                        ? 'badge-plum'
                        : isContact || isArrived || isDelivered
                          ? 'badge-pine'
                          : isExpress
                            ? 'badge-crimson'
                            : 'badge-brass';
                      return (
                        <button
                          key={n.id}
                          type="button"
                          className={`notif-item${n.read ? '' : ' unread'}${isSealBroken ? ' is-seal-broken' : ''}`}
                          onClick={() => {
                            if (n.isServerNotification) {
                              setNotifications((prev) =>
                                prev.map((x) => (x.id === n.id ? { ...x, read: true } : x))
                              );
                              if (
                                authSession?.user &&
                                /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(n.id)
                              ) {
                                void fetch('/api/notifications', {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ id: n.id }),
                                }).catch(() => {});
                              }
                            } else {
                              setGuestReadNotifIds((prev) => {
                                const next = new Set(prev);
                                next.add(n.id);
                                saveGuestReadNotificationIds(next);
                                return next;
                              });
                            }
                            if (n.targetPath === '/profile/shared') {
                              setActiveTab('profile_shared');
                            } else if (n.targetPath === '/') {
                              setActiveTab('desk');
                            } else {
                              if (n.targetTab === 'atlas' && n.letterId) {
                                setAtlasLetterId(n.letterId);
                              }
                              setActiveTab(n.targetTab);
                            }
                            setNotifOpen(false);
                          }}
                        >
                          <span className={`notif-avatar ${avatarTone}`} aria-hidden="true">
                            {isAnnouncement ? (
                              <img src={PILLAR_POSTBOX_SRC} alt="" className="notif-pillar-ico" />
                            ) : isContact ? (
                              <ContactCheckIcon className="notif-avatar-ico" />
                            ) : isSealBroken ? (
                              <SealBrokenIcon className="notif-avatar-ico" />
                            ) : isDelivered ? (
                              <LetterboxIcon className="notif-avatar-ico" />
                            ) : isAnonymous ? (
                              <AnonymousMailIcon className="notif-avatar-ico" />
                            ) : isExpress ? (
                              <AtlasIcon className="notif-avatar-ico" />
                            ) : isArrived ? (
                              <LetterboxIcon className="notif-avatar-ico" />
                            ) : (
                              <ClockIcon className="notif-avatar-ico" />
                            )}
                            {!isAnnouncement && (
                              <span className={`notif-avatar-badge ${badgeTone}`}>
                                {isContact || isDelivered ? (
                                  <CheckIcon className="notif-badge-ico" />
                                ) : isSealBroken ? (
                                  <ArrowUpRightIcon className="notif-badge-ico" />
                                ) : isArrived ? (
                                  <ArrowDownLeftIcon className="notif-badge-ico" />
                                ) : isAnonymous || isExpress ? (
                                  <ClockIcon className="notif-badge-ico" />
                                ) : (
                                  <ArrowDownLeftIcon className="notif-badge-ico" />
                                )}
                              </span>
                            )}
                          </span>
                          <div className="notif-item-content">
                            <strong className="notif-item-title">{n.title}</strong>
                            <span className="notif-item-msg">{n.message}</span>
                            <span className="notif-item-time">
                              {format1886ShortDate(n.createdAtMs)} · {formatClockTime(n.createdAtMs)}
                            </span>
                          </div>
                          {!n.read && <span className="notif-unread-dot" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                </Popover>
              </div>
              <div className="popover-anchor">
                <button
                  ref={menuTriggerRef}
                  type="button"
                  id="deskMenuBtn"
                  className={`icon-btn${menuOpen ? ' open' : ''}`}
                  aria-label="Menu"
                  aria-expanded={menuOpen}
                  aria-haspopup="dialog"
                  onClick={() => {
                    setNotifOpen(false);
                    setMenuOpen((o) => !o);
                  }}
                >
                  <svg className="btn-svg-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M3.5 5.5H16.5M3.5 10H16.5M3.5 14.5H16.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </button>
                <Popover
                  open={menuOpen}
                  onClose={() => setMenuOpen(false)}
                  title="Menu"
                  align="right"
                  triggerRef={menuTriggerRef}
                >
                  <div className="desk-menu-list" role="menu" aria-label="Menu">
                    <span className="desk-menu-group-label" role="presentation">Account</span>
                    {user ? (
                      <button
                        type="button"
                        id="profileNavBtn"
                        role="menuitem"
                        className={`desk-menu-item${activeTab === 'profile' || activeTab === 'profile_edit' || activeTab === 'profile_shared' ? ' active' : ''}`}
                        onClick={() => {
                          setActiveTab('profile');
                          setMenuOpen(false);
                        }}
                      >
                        <svg className="btn-svg-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                          <circle cx="10" cy="6.8" r="3.2" stroke="currentColor" strokeWidth="1.5" />
                          <path d="M3.8 16.5C4.5 13.4 6.9 11.8 10 11.8C13.1 11.8 15.5 13.4 16.2 16.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        </svg>
                        <span id="profileNavLabel">{user.name}</span>
                      </button>
                    ) : (
                      <Link
                        href="/login"
                        id="profileNavBtn"
                        role="menuitem"
                        className="desk-menu-item"
                        onClick={() => setMenuOpen(false)}
                      >
                        <svg className="btn-svg-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                          <circle cx="10" cy="6.8" r="3.2" stroke="currentColor" strokeWidth="1.5" />
                          <path d="M3.8 16.5C4.5 13.4 6.9 11.8 10 11.8C13.1 11.8 15.5 13.4 16.2 16.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        </svg>
                        <span id="profileNavLabel">Sign in or register</span>
                      </Link>
                    )}
                    {user && (
                      <>
                        <div className="desk-menu-divider" />
                        <span className="desk-menu-group-label" role="presentation">Archive &amp; Contacts</span>
                        <button
                          type="button"
                          id="contactsNavBtn"
                          role="menuitem"
                          className={`desk-menu-item${activeTab === 'contacts' ? ' active' : ''}`}
                          onClick={() => {
                            setActiveTab('contacts');
                            setMenuOpen(false);
                          }}
                        >
                          <svg className="btn-svg-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                            <circle cx="7.5" cy="6.8" r="2.6" stroke="currentColor" strokeWidth="1.5" />
                            <path d="M2.8 15.8C3.4 13.2 5.2 11.8 7.5 11.8C9.8 11.8 11.6 13.2 12.2 15.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                            <circle cx="13.8" cy="7.4" r="2" stroke="currentColor" strokeWidth="1.4" />
                            <path d="M13.5 11.8C15.3 12 16.7 13.2 17.2 15.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                          </svg>
                          <span>Contacts</span>
                          {incomingContactRequests.length > 0 ? (
                            <span
                              className="subtab-count alert"
                              aria-label={`${incomingContactRequests.length} incoming contact requests`}
                            >
                              {incomingContactRequests.length}
                            </span>
                          ) : (
                            <span className="subtab-count">
                              {contacts.length}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          id="sealedLinksNavBtn"
                          role="menuitem"
                          className={`desk-menu-item${activeTab === 'profile_shared' ? ' active' : ''}`}
                          onClick={() => {
                            setActiveTab('profile_shared');
                            setMenuOpen(false);
                          }}
                        >
                          <svg className="btn-svg-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                            <path d="M8.5 11.5L11.5 8.5M7.2 13.8L5.6 15.4C4.5 16.5 2.7 16.5 1.6 15.4C0.5 14.3 0.5 12.5 1.6 11.4L4.2 8.8C5.3 7.7 7.1 7.7 8.2 8.8M12.8 6.2L14.4 4.6C15.5 3.5 17.3 3.5 18.4 4.6C19.5 5.7 19.5 7.5 18.4 8.6L15.8 11.2C14.7 12.3 12.9 12.3 11.8 11.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                          <span>Sealed Links</span>
                        </button>
                        <button
                          type="button"
                          id="collectionNavBtn"
                          role="menuitem"
                          className={`desk-menu-item${activeTab === 'collection' ? ' active' : ''}`}
                          onClick={() => {
                            setActiveTab('collection');
                            setMenuOpen(false);
                          }}
                        >
                          <svg className="btn-svg-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                            <rect x="3.2" y="3.2" width="13.6" height="13.6" rx="1.6" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.2 1.6" />
                            <rect x="6" y="6" width="8" height="8" rx="0.8" stroke="currentColor" strokeWidth="1.4" />
                          </svg>
                          <span>Collection</span>
                          <span className="subtab-count">
                            {collectedStampCount}/{STAMPS.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          id="keepsakesNavBtn"
                          role="menuitem"
                          className={`desk-menu-item${activeTab === 'keepsakes' ? ' active' : ''}`}
                          onClick={() => {
                            setActiveTab('keepsakes');
                            setMenuOpen(false);
                          }}
                        >
                          <KeepsakeIcon className="btn-svg-ico" />
                          <span>Keepsakes</span>
                          {buckets.keepsakes.length > 0 && (
                            <span
                              id="badgeKeepsakes"
                              className="subtab-count"
                            >
                              {buckets.keepsakes.length}
                            </span>
                          )}
                        </button>
                      </>
                    )}
                    {user && !user.handle && (
                      <button
                        type="button"
                        role="menuitem"
                        className="desk-menu-item"
                        onClick={() => {
                          setActiveTab('profile');
                          setOpenClaimSignal((n) => n + 1);
                          setMenuOpen(false);
                        }}
                      >
                        <QuillIcon className="btn-svg-ico" />
                        <span>Claim handle</span>
                      </button>
                    )}
                    <button
                      type="button"
                      id="settingsNavBtn"
                      role="menuitem"
                      className={`desk-menu-item${activeTab === 'settings' ? ' active' : ''}`}
                      onClick={() => {
                        setActiveTab('settings');
                        setMenuOpen(false);
                      }}
                    >
                      <SettingsIcon />
                      <span id="settingsNavLabel">Settings</span>
                    </button>
                    {user?.isAdmin && (
                      <Link
                        href="/admin"
                        id="adminNavBtn"
                        role="menuitem"
                        className="desk-menu-item"
                        onClick={() => setMenuOpen(false)}
                      >
                        <svg className="btn-svg-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                          <path d="M10 2.6L16.2 5.2V9.8C16.2 13.6 13.6 16.5 10 17.6C6.4 16.5 3.8 13.6 3.8 9.8V5.2L10 2.6Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                          <path d="M7.6 10.2L9.3 11.9L12.6 8.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <span>Admin Stats</span>
                        <span className="subtab-count">
                          ADMIN
                        </span>
                      </Link>
                    )}
                  </div>
                </Popover>
              </div>
            </div>
          </div>
        </header>

        {(activeTab === 'desk' || activeTab === 'transit' || activeTab === 'letterbox' || activeTab === 'atlas') && (
        <nav className="nav-bar" aria-label="Primary navigation">
          <button
            type="button"
            className={`nav-tab${activeTab === 'desk' ? ' active' : ''}`}
            aria-label="Desk"
            aria-current={activeTab === 'desk' ? 'page' : undefined}
            title="Desk"
            onClick={() => setActiveTab('desk')}
          >
            <span className="nav-tab-icon" aria-hidden="true">
              {activeTab === 'desk' ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.24 12.24a6 6 0 0 0-8.48-8.48L5 10.5V19h8.5z" fill="currentColor" />
                  <path d="M16 8L3 21" stroke="currentColor" />
                  <path d="M17.5 15H9" stroke="var(--bg-card)" strokeWidth="1.6" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.24 12.24a6 6 0 0 0-8.48-8.48L5 10.5V19h8.5z" />
                  <path d="M16 8L3 21" />
                  <path d="M17.5 15H9" />
                </svg>
              )}
            </span>
            <span className="nav-tab-label" data-short="Desk">Desk</span>
          </button>
          <button
            type="button"
            className={`nav-tab${activeTab === 'transit' ? ' active' : ''}`}
            aria-label="In Transit"
            aria-current={activeTab === 'transit' ? 'page' : undefined}
            title="In Transit"
            onClick={() => setActiveTab('transit')}
          >
            <span className="nav-tab-icon" aria-hidden="true">
              {activeTab === 'transit' ? (
                <svg viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="9" fill="currentColor" />
                  <path d="M12 7v5l3.5 2" stroke="var(--bg-card)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3.5 2" />
                </svg>
              )}
            </span>
            <span className="nav-tab-label" data-short="Transit">In Transit</span>
            {buckets.inTransit.length > 0 && (
              <span id="badgeTransit" className="tab-badge">
                {buckets.inTransit.length}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`nav-tab${activeTab === 'letterbox' ? ' active' : ''}`}
            aria-label="Letterbox"
            aria-current={activeTab === 'letterbox' ? 'page' : undefined}
            title="Letterbox"
            onClick={() => setActiveTab('letterbox')}
          >
            <span className="nav-tab-icon" aria-hidden="true">
              {activeTab === 'letterbox' ? (
                <svg viewBox="0 0 24 24" fill="none">
                  <rect x="3" y="6" width="18" height="12" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                  <path d="M3 6.5L12 13l9-6.5" stroke="var(--bg-card)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6h18v12H3z" />
                  <path d="M3 6.5L12 13l9-6.5" />
                </svg>
              )}
            </span>
            <span className="nav-tab-label" data-short="Letterbox">Letterbox</span>
            {sealedLetterboxCount > 0 && (
              <span id="badgeLetterbox" className="tab-badge alert">
                {sealedLetterboxCount}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`nav-tab${activeTab === 'atlas' ? ' active' : ''}`}
            aria-label="Route Atlas"
            aria-current={activeTab === 'atlas' ? 'page' : undefined}
            title="Route Atlas"
            onMouseEnter={prewarmAtlas}
            onFocus={prewarmAtlas}
            onClick={() => setActiveTab('atlas')}
          >
            <span className="nav-tab-icon" aria-hidden="true">
              {activeTab === 'atlas' ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.22" />
                  <path d="M3 12h18" />
                  <path d="M12 3c2.5 3 3.8 6 3.8 9s-1.3 6-3.8 9" />
                  <path d="M12 3c-2.5 3-3.8 6-3.8 9s1.3 6 3.8 9" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M3 12h18" />
                  <path d="M12 3c2.5 3 3.8 6 3.8 9s-1.3 6-3.8 9" />
                  <path d="M12 3c-2.5 3-3.8 6-3.8 9s1.3 6 3.8 9" />
                </svg>
              )}
            </span>
            <span className="nav-tab-label" data-short="Atlas">Route Atlas</span>
          </button>
          {activeTab === 'transit' && (transitNavCounts.all > 0 || transitNavCounts.recalled > 0) && (
            <div className="nav-bar-right">
              <TransitFilterControl
                filter={transitFilter}
                onFilterChange={setTransitFilter}
                counts={transitNavCounts}
              />
            </div>
          )}
          {activeTab === 'letterbox' && letterboxNavBase.length > 0 && (
            <div className="nav-bar-right">
              <LetterboxFilterControl
                filter={letterboxFilter}
                onFilterChange={setLetterboxFilter}
                counts={letterboxNavCounts}
                selectedDateKey={letterboxDateKey}
                onDateChange={setLetterboxDateKey}
                letterCountsByDate={letterboxCountsByDate}
                defaultMonthMs={letterboxNavBase[0]?.arrivesAtMs}
              />
            </div>
          )}
        </nav>
        )}

        <PullToRefresh
          onRefresh={handlePullRefresh}
          disabled={
            activeTab === 'atlas' ||
            stackOpen ||
            notifOpen ||
            menuOpen ||
            !!readerLetter ||
            !!unsealLetter ||
            !!ritualLetter
          }
        >
        {visitedTabs.has('desk') && (
          <div className={`view-panel${activeTab === 'desk' ? ' active' : ''}`} hidden={activeTab !== 'desk'}>
            <WritingDesk
              senderE2eeEnabled={e2eeEnabled}
              draft={draft}
              onDraftChange={patchDraft}
              contacts={contacts}
              onRequestContactByAddress={handleSendContactRequestByAddress}
              outgoingPendingAddresses={outgoingContactRequests.map((r) => r.targetAddress)}
              soundEnabled={prefs.soundEnabled}
              replyLabel={
                draft.replyToId
                  ? `Replying to ${draft.recipientName.trim() || draft.recipientIdentifier.trim() || 'correspondent'}`
                  : null
              }
              onClearReply={handleClearReply}
              isSignedIn={Boolean(user)}
              userPostalEmail={user?.handle ? formatPostalEmail(user.handle) : null}
              userEmail={user?.email ?? null}
              userPoBox={user?.poBox ?? null}
              userName={user?.name ?? null}
              hideHandle={prefs.hideHandle}
              nameVisibility={prefs.nameVisibility}
              savedDefaultTheme={savedDefaultTheme}
              postalLocation={postalLocation}
              onPreviewAtlas={handlePreviewAtlas}
              onRequestDispatch={handleDispatched}
              onOpenSharedLinks={() => setActiveTab('profile_shared')}
            />
          </div>
        )}

        {visitedTabs.has('transit') && (
          <section
            id="view-transit"
            className={`view-panel${activeTab === 'transit' ? ' active' : ''}`}
            hidden={activeTab !== 'transit'}
            aria-label="Letters In Transit"
          >
            <TransitView
              letters={letters}
              eraMs={nowEra}
              isVisible={activeTab === 'transit'}
              loading={syncInitialLoading}
              refreshing={syncFetching}
              error={syncError}
              onRetry={
                authSession?.user || guestToken ? handleManualRefresh : undefined
              }
              onTrack={handleTrackOnAtlas}
              onRecall={handleRecallLetter}
              onJumpDesk={handleJumpDesk}
              onCopyPoBox={user?.poBox ? handleCopyPoBox : undefined}
              isSignedIn={Boolean(authSession?.user)}
              guestPassUrl={
                !authSession?.user && guestToken ? buildGuestDeskUrl(guestToken) : null
              }
              onCopyGuestCoupon={async (url) => {
                const copied = await copyGuestDeskUrl(url);
                if (copied) {
                  showToast('Private desk link copied');
                } else if (guestToken) {
                  setIssuedCoupon({ token: guestToken, url });
                  showToast('Select and copy your private desk link below');
                }
                return copied;
              }}
              onResetGuestDesk={handleResetGuestDesk}
              filter={transitFilter}
              onFilterChange={setTransitFilter}
            />
          </section>
        )}

        {visitedTabs.has('letterbox') && (
          <section
            id="view-letterbox"
            className={`view-panel${activeTab === 'letterbox' ? ' active' : ''}`}
            hidden={activeTab !== 'letterbox'}
            aria-label="Delivered Letterbox"
          >
            <LetterGridView
              letters={buckets.inbox}
              mode="letterbox"
              eraMs={nowEra}
              letterboxFilter={letterboxFilter}
              onLetterboxFilterChange={setLetterboxFilter}
              selectedDateKey={letterboxDateKey}
              onSelectedDateKeyChange={setLetterboxDateKey}
              loading={syncInitialLoading}
              refreshing={syncFetching}
              error={syncError}
              onRetry={authSession?.user || guestToken ? handleManualRefresh : undefined}
              hasMore={hasMoreLetters}
              loadingMore={loadingMoreLetters}
              onLoadMore={loadMoreLetters}
              getContactState={resolveContactStateForLetter}
              onOpen={openLetterFlow}
              onWriteLetter={handleJumpDesk}
              onCopyPoBox={user?.poBox ? handleCopyPoBox : undefined}
              guestPassUrl={
                !authSession?.user && guestToken ? buildGuestDeskUrl(guestToken) : null
              }
              onCopyGuestCoupon={async (url) => {
                const copied = await copyGuestDeskUrl(url);
                if (copied) {
                  showToast('Private desk link copied');
                } else if (guestToken) {
                  setIssuedCoupon({ token: guestToken, url });
                  showToast('Select and copy your private desk link below');
                }
                return copied;
              }}
              onResetGuestDesk={handleResetGuestDesk}
            />
          </section>
        )}

        {visitedTabs.has('keepsakes') && (
          <section
            id="view-keepsakes"
            className={`view-panel${activeTab === 'keepsakes' ? ' active' : ''}`}
            hidden={activeTab !== 'keepsakes'}
            aria-label="Keepsake Archive"
          >
            <LetterGridView
              letters={buckets.keepsakes}
              mode="keepsakes"
              eraMs={nowEra}
              initialQuery={keepsakeQuery}
              loading={syncInitialLoading}
              refreshing={syncFetching}
              error={syncError}
              onRetry={authSession?.user || guestToken ? handleManualRefresh : undefined}
              hasMore={hasMoreLetters}
              loadingMore={loadingMoreLetters}
              onLoadMore={loadMoreLetters}
              getContactState={resolveContactStateForLetter}
              onOpen={openLetterFlow}
              onWriteLetter={handleJumpDesk}
              onOpenLetterbox={handleJumpLetterbox}
              onBackToProfile={() => setActiveTab('profile')}
            />
          </section>
        )}

        {activeTab === 'atlas' && (
          <section id="view-atlas" className="view-panel active" aria-label="Dakbaksho Route Atlas">
            <AtlasErrorBoundary>
              <RouteAtlasCanvas
                letters={letters}
                selectedLetterId={atlasLetterId}
                draftRoute={draftRoute}
                gaslampEnabled={prefs.gaslampEnabled}
                onSelectLetter={setAtlasLetterId}
              />
            </AtlasErrorBoundary>
          </section>
        )}

        {activeTab === 'profile' && (
          <section id="view-profile" className="view-panel active" aria-label="Correspondent Profile">
            <ProfileView
              user={user}
              letters={letters}
              mailboxCounters={mailboxCounters}
              contactsCount={contacts.length}
              openClaimSignal={openClaimSignal}
              hideHandle={prefs.hideHandle}
              receivingPolicy={prefs.receivingPolicy}
              allowAnonymousMail={prefs.allowAnonymousMail}
              nameVisibility={prefs.nameVisibility}
              defaultStationery={savedDefaultTheme}
              e2eeActive={e2eeEnabled}
              postalLocation={postalLocation}
              onChangeReceivingPolicy={(nextPolicy) => {
                setPrefs((prev) => ({ ...prev, receivingPolicy: nextPolicy }));
                if (user) {
                  updatePreferencesMutation.mutate({ receivingPolicy: nextPolicy });
                }
                showToast(
                  nextPolicy === 'PAUSED'
                    ? 'Incoming mail paused'
                    : nextPolicy === 'CONTACTS_ONLY'
                      ? 'Receiving policy: Mutual contacts only'
                      : 'Receiving policy: Open to everyone'
                );
              }}
              onToggleHideHandle={(nextHidden) => {
                setPrefs((prev) => ({ ...prev, hideHandle: nextHidden }));
                if (user) {
                  updatePreferencesMutation.mutate({ hideHandle: nextHidden });
                }
                showToast(
                  nextHidden
                    ? 'Handle hidden. Only your PO Box can receive mail.'
                    : 'Handle visible. Both your PO Box and @dakbaksho.org can receive mail.'
                );
              }}
              onSignIn={async (email, password) => {
                if (!email.trim() || !password) {
                  return 'Enter your registry email and password.';
                }
                try {
                  const res = await signIn.email({
                    email: email.trim().toLowerCase(),
                    password,
                  });
                  if (res.error) {
                    if (res.error.code === 'INVALID_EMAIL_OR_PASSWORD') {
                      return 'Email or password does not match. Check capitalization and try again.';
                    }
                    return res.error.message || 'Email or password does not match. Check capitalization and try again.';
                  }
                  await refetchSession();
                  showToast('Signed in to your PO Box');
                  return null;
                } catch {
                  return 'Unable to reach the server. Please check your connection and try again.';
                }
              }}
              onSignUp={async (data) => {
                if (!data.name.trim() || !data.email.trim()) {
                  return 'Provide your name and email address.';
                }
                if (data.password.length < 10 || data.password.length > 128) {
                  return 'Password must be between 10 and 128 characters.';
                }
                try {
                  const res = await signUp.email(
                    {
                      email: data.email.trim().toLowerCase(),
                      password: data.password,
                      name: data.name.trim(),
                      homeCitySlug: data.homeCity || 'dhaka',
                    } as Parameters<typeof signUp.email>[0],
                    {
                      headers: {
                        'x-postal-hp': data.honeypot ?? '',
                        'x-postal-challenge': data.challengeToken ?? '',
                        'x-postal-solution': data.challengeSolution ?? '',
                        ...(data.turnstileToken ? { 'x-turnstile-token': data.turnstileToken } : {}),
                      },
                    }
                  );
                  if (res.error) {
                    return res.error.message || 'Could not create account.';
                  }
                  await refetchSession();
                  showToast('Account created and signed in');
                  return null;
                } catch {
                  return 'Unable to reach the server. Please check your connection and try again.';
                }
              }}
              onSaveProfile={async (patch) => {
                if (!user) return;
                const ok = await confirm({
                  title: 'Save Profile Changes?',
                  message: `Update your postal profile details for "${patch.name}"?`,
                  confirmLabel: 'Save Profile',
                  tone: 'primary',
                });
                if (!ok) return;
                setUser((prev) => (prev ? { ...prev, ...patch } : prev));
                if (patch.name || patch.homeCity) {
                  void fetch('/api/users/preferences', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      ...(patch.name ? { name: patch.name } : {}),
                      ...(patch.homeCity ? { homeCitySlug: patch.homeCity } : {}),
                    }),
                  })
                    .then((res) => (res.ok ? res.json() : null))
                    .then((data: { preferences?: { poBoxCode?: string; name?: string; homeCitySlug?: string } } | null) => {
                      if (data?.preferences) {
                        setUser((prev) =>
                          prev
                            ? {
                                ...prev,
                                name: data.preferences?.name || prev.name,
                                poBox: data.preferences?.poBoxCode || prev.poBox,
                                homeCity: data.preferences?.homeCitySlug || prev.homeCity,
                              }
                            : prev
                        );
                      }
                    })
                    .catch(() => {});
                }
                showToast('Profile updated');
              }}
              onEditProfile={() => setActiveTab('profile_edit')}
              onOpenSharedLinks={() => setActiveTab('profile_shared')}
              onOpenContacts={() => setActiveTab('contacts')}
              onOpenSettings={() => setActiveTab('settings')}
              onToast={showToast}
            />
          </section>
        )}

        {activeTab === 'profile_shared' && (
          <section id="view-profile-shared" className="view-panel active" aria-label="Sealed Share Links">
            <SharedLinksView
              user={user}
              onBackToProfile={() => setActiveTab('profile')}
              onOpenDesk={() => setActiveTab('desk')}
              onToast={showToast}
            />
          </section>
        )}

        {activeTab === 'profile_edit' && (
          <section id="view-profile-edit" className="view-panel active" aria-label="Edit Correspondent Profile">
            <EditProfileView
              user={user}
              hideHandle={prefs.hideHandle}
              nameVisibility={prefs.nameVisibility}
              receivingPolicy={prefs.receivingPolicy}
              allowAnonymousMail={prefs.allowAnonymousMail}
              postalLocation={postalLocation}
              onClaimedHandle={(handle) => {
                setUser((prev) => (prev ? { ...prev, handle } : prev));
              }}
              onSave={async (payload) => {
                if (!user) return;
                setUser((prev) =>
                  prev
                    ? {
                        ...prev,
                        name: payload.name,
                        homeCity: payload.homeCity,
                        bio: payload.bio,
                        defaultSeal: payload.defaultSeal,
                        defaultWaxColor: payload.defaultWaxColor,
                      }
                    : prev
                );
                setPrefs((prev) => ({
                  ...prev,
                  hideHandle: payload.hideHandle,
                  nameVisibility: payload.nameVisibility,
                  receivingPolicy: payload.receivingPolicy,
                  allowAnonymousMail: payload.allowAnonymousMail,
                  defaultSeal: payload.defaultSeal,
                  defaultWaxColor: payload.defaultWaxColor,
                }));
                patchDraft({
                  seal: payload.defaultSeal,
                  waxColor: payload.defaultWaxColor,
                });
                try {
                  const data = await updatePreferencesMutation.mutateAsync({
                    name: payload.name,
                    homeCitySlug: payload.homeCity,
                    hideHandle: payload.hideHandle,
                    nameVisibility: payload.nameVisibility,
                    receivingPolicy: payload.receivingPolicy,
                    allowAnonymousMail: payload.allowAnonymousMail,
                  });
                  if (data?.preferences) {
                    setUser((prev) =>
                      prev
                        ? {
                            ...prev,
                            name: data.preferences?.name || prev.name,
                            poBox: data.preferences?.poBoxCode || prev.poBox,
                            homeCity: data.preferences?.homeCitySlug || prev.homeCity,
                          }
                        : prev
                    );
                  }
                } catch {}
                showToast('Profile and privacy settings saved');
                setActiveTab('profile');
              }}
              onBack={() => setActiveTab('profile')}
              onOpenSettings={() => setActiveTab('settings')}
              onToast={showToast}
            />
          </section>
        )}

        {activeTab === 'contacts' && (
          <section id="view-contacts" className="view-panel active" aria-label="Contacts and Requests">
            <ContactsView
              user={user}
              letters={letters}
              contacts={contacts}
              contactRequests={incomingContactRequests}
              outgoingContactRequests={outgoingContactRequests}
              onRespondContactRequest={handleRespondContactRequest}
              onSendContactRequestByAddress={handleSendContactRequestByAddress}
              onCancelContactRequest={handleCancelContactRequest}
              onViewContactLetters={(contact) => {
                setKeepsakeQuery(contact.name);
                setActiveTab('keepsakes');
              }}
              onDeleteContact={async (c) => {
                const ok = await confirm({
                  title: 'Remove contact?',
                  message: `Remove "${c.name}" (${c.poBox}) from your Contacts?`,
                  confirmLabel: 'Remove contact',
                  tone: 'danger',
                });
                if (!ok) return;
                const removedKeys = new Set(
                  [c.poBox, c.poBoxCode, c.postalAddress]
                    .map((v) => v?.trim().toLowerCase())
                    .filter((v): v is string => Boolean(v))
                );
                setContacts((prev) => prev.filter((x) => !(x.name === c.name && x.city === c.city && x.poBox === c.poBox)));
                if (removedKeys.size > 0) {
                  setLetters((prev) =>
                    prev.map((ltr) => {
                      const addr = ltr.senderPostalAddress?.trim().toLowerCase();
                      if (
                        ltr.direction === 'incoming' &&
                        ltr.contactStatus === 'connected' &&
                        addr &&
                        removedKeys.has(addr)
                      ) {
                        return { ...ltr, contactStatus: ltr.canRequestContact ? 'can_request' : 'none' };
                      }
                      return ltr;
                    })
                  );
                }
                if (authSession?.user && !isDevTestContact(c.poBox)) {
                  void fetch('/api/contacts', {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(c),
                  })
                    .then(() => syncFromServer({ force: true }))
                    .catch(() => {});
                }
                showToast('Contact removed');
              }}
              onComposeToContact={(c) => {
                patchDraft({
                  recipientName: c.name,
                  recipientCity: c.city,
                  recipientIdentifier: c.poBox,
                  salutation: `My Dear ${c.name.split(' ')[0]},`,
                });
                setActiveTab('desk');
              }}
              onOpenProfile={() => setActiveTab('profile')}
              onToast={showToast}
            />
          </section>
        )}

        {activeTab === 'collection' && (
          <section id="view-collection" className="view-panel active" aria-label="Philatelist Collection">
            <CollectionView
              user={user}
              letters={letters}
              onOpenProfile={() => setActiveTab('profile')}
            />
          </section>
        )}

        {activeTab === 'settings' && (
          <section id="view-settings" className="view-panel active" aria-label="Dakbaksho Settings">
            <SettingsView
              currentUserId={authSession?.user?.id ?? null}
              e2eeConfigured={e2eeConfigured}
              e2eeEnabled={e2eeEnabled}
              deviceVaultUnlocked={deviceVaultUnlocked}
              onE2eeStateChange={(next) => {
                setE2eeConfigured(next.configured);
                setE2eeEnabled(next.enabled);
                setDeviceVaultUnlocked(next.deviceUnlocked);
              }}
              user={user}
              prefs={prefs}
              letters={letters}
              quarantinedLetters={buckets.quarantined}
              blockedSenders={blockedSenders}
              unreadCount={notifications.filter((n) => !n.read).length}
              onUpdatePrefs={(patch) => {
                setPrefs((prev) => {
                  const next = { ...prev, ...patch };
                  if (patch.soundEnabled && !prev.soundEnabled) {
                    playVintageSound('chime', true);
                  }
                  return next;
                });
                const serverPatch: Record<string, unknown> = {};
                if (patch.receivingPolicy !== undefined) {
                  serverPatch.receivingPolicy = patch.receivingPolicy;
                  serverPatch.allowAnonymousMail = patch.receivingPolicy === 'EVERYONE';
                } else if (patch.allowAnonymousMail !== undefined) {
                  serverPatch.allowAnonymousMail = patch.allowAnonymousMail;
                }
                if (patch.hideHandle !== undefined) serverPatch.hideHandle = patch.hideHandle;
                if (patch.nameVisibility !== undefined) serverPatch.nameVisibility = patch.nameVisibility;
                if (patch.anonDailyCap !== undefined) serverPatch.anonDailyCap = patch.anonDailyCap;
                if (Object.keys(serverPatch).length > 0) {
                  void fetch('/api/users/preferences', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(serverPatch),
                  })
                    .then((res) => {
                      if (!res.ok) showToast('Could not save settings to server.');
                    })
                    .catch(() => showToast('Network error while saving settings.'));
                }
              }}
              onBlockPoBox={handleBlockPoBox}
              onUnblockSender={handleUnblockSender}
              onQuarantineDecision={handleQuarantineDecision}
              onSaveDefaults={(patch) => {
                setPrefs((prev) => ({
                  ...prev,
                  defaultPaper: patch.defaultPaper,
                  defaultFrame: patch.defaultFrame,
                  defaultInk: patch.defaultInk,
                  defaultFont: patch.defaultFont,
                  defaultStamp: patch.defaultStamp,
                  defaultSeal: patch.defaultSeal,
                  defaultWaxColor: patch.defaultWaxColor,
                }));
                if (user) {
                  setUser((prev) => (prev ? { ...prev, ...patch } : prev));
                  void fetch('/api/users/preferences', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      defaultPaper: patch.defaultPaper,
                      defaultFrame: patch.defaultFrame,
                      defaultInk: patch.defaultInk,
                      defaultFont: patch.defaultFont,
                    }),
                  }).catch(() => {});
                }
                patchDraft({
                  paper: patch.defaultPaper,
                  frame: patch.defaultFrame,
                  ink: patch.defaultInk,
                  font: patch.defaultFont,
                  stamp: patch.defaultStamp,
                  seal: patch.defaultSeal,
                  waxColor: patch.defaultWaxColor,
                });
              }}
              onClearNotifications={async () => {
                const ok = await confirm({
                  title: 'Clear All Notices?',
                  message: 'Delete all postal notifications from your ledger?',
                  confirmLabel: 'Clear Notices',
                  tone: 'danger',
                });
                if (!ok) return;
                setNotifications([]);
                if (authSession?.user) {
                  void fetch('/api/notifications', { method: 'DELETE' }).catch(() => {});
                }
                showToast('Notices cleared');
              }}
              onSignOut={async () => {
                const ok = await confirm({
                  title: 'Sign out?',
                  message: 'Sign out of your account on this device?',
                  confirmLabel: 'Sign out',
                  tone: 'danger',
                });
                if (!ok) return;
                await signOut().catch(() => {});
                await lockVaultForUser(authSession?.user?.id);
                setE2eeConfigured(false);
                setE2eeEnabled(false);
                setDeviceVaultUnlocked(false);
                setUser(null);
                setLetters([]);
                setNotifications([]);
                setContacts([]);
                setBlockedSenders([]);
                setIncomingContactRequests([]);
                setOutgoingContactRequests([]);
                setPendingContactLetterIds([]);
                clearDeskSyncEtags();
                queryClient.clear();
                notifyServiceWorkerAuthCleared();
                broadcastAuthEvent('SIGNED_OUT');
                await refetchSession();
                window.location.assign('/login');
              }}
              onOpenProfile={() => setActiveTab('profile')}
              onToast={showToast}
            />
          </section>
        )}
        </PullToRefresh>
        {activeTab !== 'atlas' ? <SiteFooter /> : null}
      </div>

      {buckets.uncollected.length > 0 && (
        <button
          type="button"
          id="arrivalMailboxBtn"
          className="arrival-mailbox-btn visible"
          aria-label="Collect newly arrived letters from the waiting stack"
          onClick={() => setStackOpen(true)}
        >
          <span id="arrivalMailboxBadge" className="arrival-mailbox-badge">
            {buckets.uncollected.length} new · Collect
          </span>
          <img
            className="arrival-pillar-art"
            src={PILLAR_POSTBOX_SRC}
            alt="Collect incoming mail"
          />
        </button>
      )}

      <MailStackOverlay
        open={stackVisible}
        letters={buckets.uncollected}
        collectBusy={collectBusy}
        onClose={() => setStackOpen(false)}
        onCollectOne={(ltr) => {
          mutationEpochRef.current += 1;
          const remaining = buckets.uncollected.length - 1;
          setLetters((prev) =>
            prev.map((x) => (x.id === ltr.id ? { ...x, collected: true, deliveryState: 'COLLECTED' } : x))
          );
          if (remaining <= 0) setStackOpen(false);
          setActiveTab('letterbox');
          playVintageSound('paper', prefs.soundEnabled);
          showToast('Letter collected into Letterbox');
          if (authSession?.user?.id && !isDevTestLetter(ltr.id)) {
            const uid = authSession.user.id;
            void fetch(`/api/letters/${encodeURIComponent(ltr.id)}/collect`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ version: ltr.version || 1 }),
            })
              .then(async (res) => {
                if (!res.ok) {
                  const err = (await res.json().catch(() => ({}))) as { error?: string };
                  showToast(err.error || 'Could not collect letter right now');
                  await syncFromServer({ force: true });
                  return;
                }
                const data = (await res.json().catch(() => ({}))) as { letter?: ServerLetterRow };
                if (data?.letter) {
                  mutationEpochRef.current += 1;
                  const hasServerStatus = Boolean(data.letter.senderContactStatus);
                  const updated = mapServerLetterToRecord(data.letter, uid);
                  setLetters((prev) =>
                    prev.map((x) => {
                      if (x.id !== updated.id) return x;
                      return hasServerStatus
                        ? updated
                        : { ...updated, contactStatus: x.contactStatus ?? updated.contactStatus };
                    })
                  );
                }
              })
              .catch(() => {
                showToast('Unable to collect letter right now');
                void syncFromServer({ force: true });
              });
          }
        }}
        onCycleNext={() =>
          setLetters((prev) => {
            const firstIdx = prev.findIndex(
              (l) =>
                l.direction === 'incoming' &&
                hasLetterArrived(l, nowEra) &&
                !l.collected &&
                !l.archived
            );
            if (firstIdx === -1) return prev;
            const copy = [...prev];
            const [item] = copy.splice(firstIdx, 1);
            copy.push(item);
            return copy;
          })
        }
        onCollectAll={handleCollectAll}
      />

      <UnsealRitual
        open={!!unsealLetter}
        letter={unsealLetter}
        soundEnabled={prefs.soundEnabled}
        onCancel={() => setUnsealLetter(null)}
        onUnsealed={onUnsealed}
      />

      <FoldDispatchRitual
        open={!!ritualLetter}
        letter={ritualLetter}
        soundEnabled={prefs.soundEnabled}
        onComplete={finishRitual}
      />

      <LetterReaderModal
        currentUserId={authSession?.user?.id ?? null}
        onVaultUnlocked={() => setDeviceVaultUnlocked(true)}
        letter={activeReaderLetter}
        bodyLoading={Boolean(activeReaderLetter && bodyLoadingId === activeReaderLetter.id)}
        bodyLoadError={Boolean(activeReaderLetter && bodyLoadErrorId === activeReaderLetter.id)}
        onRetryBody={activeReaderLetter ? () => hydrateLetterBody(activeReaderLetter) : undefined}
        onClose={() => {
          setBodyLoadingId(null);
          setBodyLoadErrorId(null);
          setReaderLetter(null);
        }}
        contactState={resolveContactStateForLetter(activeReaderLetter)}
        onRequestContact={handleRequestContact}
        onReply={(ltr) => {
          setReaderLetter(null);
          setStackOpen(false);
          setUnsealLetter(null);
          setMenuOpen(false);
          setNotifOpen(false);

          const hasHandleOrBox = Boolean(ltr.senderPostalAddress);
          const useCoupon = !hasHandleOrBox && Boolean(ltr.hasReplyCoupon);
          const safeReplyCity =
            ltr.senderCity && ltr.senderCity !== UNDISCLOSED_ORIGIN_SLUG
              ? ltr.senderCity
              : '';
          setDraft((d) => ({
            ...d,
            recipientName: ltr.senderName,
            recipientCity: safeReplyCity,
            recipientIdentifier: hasHandleOrBox ? (ltr.senderPostalAddress ?? '') : '',
            salutation: `My Dear ${ltr.senderName.split(' ')[0]},`,
            replyToId: ltr.id,
            replyViaCoupon: useCoupon,
            body: '',
          }));
          setActiveTab('desk');
          if (typeof window !== 'undefined') {
            window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
          }
        }}
        onToggleArchive={async (ltr) => {
          const ok = await confirm({
            title: ltr.archived ? 'Return to Letterbox?' : 'Move to Keepsakes?',
            message: ltr.archived
              ? 'Move this letter from Keepsakes back to your Letterbox?'
              : 'Move this letter from your Letterbox to Keepsakes for safekeeping?',
            confirmLabel: ltr.archived ? 'Return to Letterbox' : 'Move to Keepsakes',
            tone: 'primary',
          });
          if (!ok) return;
          mutationEpochRef.current += 1;
          setLetters((prev) =>
            prev.map((x) =>
              x.id === ltr.id
                ? {
                    ...x,
                    archived: !x.archived,
                    deliveryState: !x.archived ? 'ARCHIVED' : 'OPENED',
                  }
                : x
            )
          );
          setReaderLetter(null);
          showToast(ltr.archived ? 'Returned to Letterbox' : 'Moved to Keepsakes');
          if (!isDevTestLetter(ltr.id) && (authSession?.user?.id || guestToken)) {
            const uid = authSession?.user?.id ?? '';
            void fetch(`/api/letters/${encodeURIComponent(ltr.id)}/archive`, {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                ...(!uid ? guestAuthHeaders(guestToken) : {}),
              },
              body: JSON.stringify({ archived: !ltr.archived, version: ltr.version || 1 }),
            })
              .then((res) => (res.ok ? res.json() : null))
              .then((data: { letter?: ServerLetterRow } | null) => {
                if (data?.letter) {
                  const hasServerStatus = Boolean(data.letter.senderContactStatus);
                  const updated = mapServerLetterToRecord(data.letter, uid, guestDeskId);
                  setLetters((prev) =>
                    prev.map((x) => {
                      if (x.id !== updated.id) return x;
                      return hasServerStatus
                        ? updated
                        : { ...updated, contactStatus: x.contactStatus ?? updated.contactStatus };
                    })
                  );
                }
              })
              .catch(() => {});
          }
        }}
        onBlockSender={handleBlockSender}
      />

      <div id="toastBar" className={`toast-bar${toast ? ' visible' : ''}`}>
        {toast}
      </div>

      <ModalSheet
        open={Boolean(issuedCoupon)}
        onClose={() => setIssuedCoupon(null)}
        title="Private Desk Link"
        subtitle="Keep this link to read replies. Don't share it."
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setIssuedCoupon(null)}
            >
              Done
            </button>
            <button
              type="button"
              className="icon-btn btn-crimson"
              onClick={async () => {
                if (!issuedCoupon) return;
                const copied = await copyGuestDeskUrl(issuedCoupon.url);
                if (copied) {
                  showToast('Private desk link copied');
                } else {
                  couponUrlInputRef.current?.focus();
                  couponUrlInputRef.current?.select();
                  showToast('Select and copy the link above');
                }
              }}
            >
              Copy link
            </button>
          </>
        }
      >
        {issuedCoupon && (
          <div className="coupon-voucher-box">
            <input
              ref={couponUrlInputRef}
              type="text"
              readOnly
              value={issuedCoupon.url}
              aria-label="Private desk link"
              className="coupon-url-text"
              style={{ width: '100%', outline: 'none', boxSizing: 'border-box' }}
              onFocus={(e) => e.currentTarget.select()}
              onClick={(e) => e.currentTarget.select()}
            />
            <p className="coupon-saved-note">Saved on this device.</p>
          </div>
        )}
      </ModalSheet>

      <DispatchBannerStack
        items={(() => {
          if (!hydrated) return [];
          const items: DispatchBannerItem[] = [];
          if (showIncomingAlert) {
            items.push({
              id: 'incoming-transit',
              tone: 'transit',
              tag: 'In transit',
              message:
                unseenIncomingTransitIds.length === 1
                  ? 'A letter is on its way to you.'
                  : `${unseenIncomingTransitIds.length} letters are on their way to you.`,
              actions: [
                {
                  label: 'Track',
                  onClick: () => {
                    dismissIncomingTransitBanner(unseenIncomingTransitIds);
                    setActiveTab('transit');
                  },
                },
                {
                  label: 'Atlas',
                  primary: true,
                  onPrefetch: prewarmAtlas,
                  onClick: () => {
                    dismissIncomingTransitBanner(unseenIncomingTransitIds);
                    setActiveTab('atlas');
                  },
                },
              ],
              onDismiss: () => dismissIncomingTransitBanner(unseenIncomingTransitIds),
            });
          }
          if (unseenContactReqIds.length > 0) {
            items.push({
              id: 'contact-requests',
              tone: 'contact',
              tag: 'Contact',
              message:
                unseenContactReqIds.length === 1
                  ? '1 contact request waiting.'
                  : `${unseenContactReqIds.length} contact requests waiting.`,
              actions: [
                {
                  label: 'Open',
                  primary: true,
                  onClick: () => {
                    dismissContactRequestBanner(unseenContactReqIds);
                    setActiveTab('contacts');
                  },
                },
              ],
              onDismiss: () => dismissContactRequestBanner(unseenContactReqIds),
            });
          }
          if (user && !user.handle && !dismissedClaimBanner) {
            items.push({
              id: 'claim-handle',
              tone: 'info',
              tag: 'Handle',
              message: `Claim your @${POSTAL_EMAIL_DOMAIN} handle.`,
              actions: [
                {
                  label: 'Claim',
                  primary: true,
                  onClick: () => {
                    dismissClaimHandleBanner();
                    setActiveTab('profile');
                    setOpenClaimSignal((n) => n + 1);
                  },
                },
              ],
              onDismiss: dismissClaimHandleBanner,
            });
          }
          return items;
        })()}
        onDismissAll={() => {
          if (showIncomingAlert) dismissIncomingTransitBanner(unseenIncomingTransitIds);
          if (unseenContactReqIds.length > 0) dismissContactRequestBanner(unseenContactReqIds);
          if (user && !user.handle && !dismissedClaimBanner) dismissClaimHandleBanner();
        }}
      />
    </div>
  );
}
