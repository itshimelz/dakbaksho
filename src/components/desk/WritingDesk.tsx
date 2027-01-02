'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import '@/app/styles/desk-clarity.css';
import '@/app/styles/guest-coupon.css';
import {
  DeskWalkthrough,
  hasSeenDeskWalkthrough,
} from '@/components/desk/DeskWalkthrough';
import { getCityById } from '@/lib/constants/cities';
import { TurnstileWidget } from '@/components/profile/TurnstileWidget';
import { solveBotChallenge } from '@/lib/security/bot-shield-client';
import {
  FONT_MAP,
  FRAMES,
  INK_MAP,
  INKS,
  isSameStationeryTheme,
  MAX_LETTER_WORDS,
  PAPERS,
  SEALS,
  type StationeryTheme,
  WAX_COLORS,
} from '@/lib/constants/stationery';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import {
  calculate1886Transit,
  format1886Date,
  format1886ShortDate,
  formatDurationMinutes,
  formatMonogram,
  getInitials,
  hasNonAscii,
} from '@/lib/postal/transit';
import {
  domToInlineMarkup,
  getFormatCommandFromKeyEvent,
  inlineMarkupToSafeHtml,
  stripInlineFormat,
} from '@/lib/postal/inline-format';
import { pickPostcardVariant, POSTCARD_THEMES } from '@/lib/postal/postcard-variants';
import { PostcardCancelWaves } from '@/components/postal/PostcardEmblem';
import { getDefaultPostcardNote, pickRandomPostcardNote } from '@/lib/postal/postcard-notes';
import { pickRandomPostcardNote as pickRandomDeskNote } from '@/lib/constants/random-notes';
import { usePostalPrompts } from '@/lib/queries/use-postal-prompts';
import type { RandomPostcardNote } from '@/types/random-notes';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  AtlasIcon,
  ChevronDownIcon,
  ClockIcon,
  CornerFiligreeSvg,
  SealLinkIcon,
  StampSealIcon,
  StationeryIcon,
} from '@/components/icons/PostalIcons';
import { getStampById } from '@/lib/stamps';
import { StampPicker } from '@/components/postal/StampPicker';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { FontPicker } from '@/components/ui/FontPicker';
import { Popover } from '@/components/ui/Popover';
import { hasNativeBottomSheets, openNativePickerSheet } from '@/lib/native-bridge';
import { useSealedLinkDispatch } from '@/components/desk/sealed-link/useSealedLinkDispatch';

const SealedLinkFormPanel = dynamic(
  () =>
    import('@/components/desk/sealed-link/SealedLinkFormPanel').then(
      (m) => m.SealedLinkFormPanel
    ),
  { ssr: false }
);
const SealedLinkPreviewCard = dynamic(
  () =>
    import('@/components/desk/sealed-link/SealedLinkPreviewCard').then(
      (m) => m.SealedLinkPreviewCard
    ),
  { ssr: false }
);
const SealedLinkResultModal = dynamic(
  () =>
    import('@/components/desk/sealed-link/SealedLinkResultModal').then(
      (m) => m.SealedLinkResultModal
    ),
  { ssr: false }
);
import { MusicPickerPopover } from '@/components/music/MusicPickerPopover';
import { LetterGramophoneBar } from '@/components/music/LetterGramophoneBar';
import { InfoTip } from '@/components/ui/InfoTip';
import { Button } from '@/components/ui/primitives';
import { LocationPostOfficeField } from '@/components/ui/LocationPostOfficeField';
import type { PostalLocationState } from '@/lib/location/use-postal-location';
import { countWords } from '@/lib/atlas/atlas-engine';
import {
  parsePostalAddress,
  POSTAL_EMAIL_DOMAIN,
} from '@/lib/postal/handles';
import {
  DEFAULT_ANONYMOUS_SENDER_NAME,
  resolveSafeCitySlug,
  UNDISCLOSED_ORIGIN_SLUG,
} from '@/lib/postal/addressing';
import { getGuestDeskToken, guestAuthHeaders } from '@/lib/postal/guest-desk';
import { encryptLetterForPair } from '@/lib/security/e2ee';
import type { DeskContact, DeskDraft } from '@/types/desk';
import type { LetterRecord, NameVisibility } from '@/types/postal';

interface ResolvedAddressData {
  displayName?: string | null;
  canonicalCode?: string | null;
  postalEmail?: string | null;
  destinationCitySlug?: string;
  acceptsAnonymous?: boolean;
  receivingPolicy?: string;
  hasPublicKey?: boolean;
  provisional?: boolean;
  isMutualContact?: boolean;
}

interface AddressCacheEntry {
  status: 'ok' | 'not_found';
  data?: ResolvedAddressData;
  verifiedAtMs: number;
}

interface DispatchChallenge {
  token: string;
  nonce: string;
  difficulty: number;
  minDwellMs: number;
}

const ADDRESS_CACHE_TTL_MS = 5 * 60 * 1000;
const PRE_DISPATCH_FRESH_WINDOW_MS = 10 * 1000;
const MAX_CACHE_ENTRIES = 50;

const addressVerifyCache = new Map<string, AddressCacheEntry>();

function setBoundedCache<T>(cache: Map<string, T>, key: string, value: T): void {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, value);
}

function findMatchingContact(
  contacts: DeskContact[],
  lookupValue: string,
  data: ResolvedAddressData
): DeskContact | null {
  const candidates = new Set(
    [lookupValue, data.canonicalCode, data.postalEmail]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim().toLowerCase())
  );
  if (candidates.size === 0) return null;
  return contacts.find((c) => candidates.has(c.poBox.trim().toLowerCase())) ?? null;
}

function formatResolvedAddressStatus(
  data: ResolvedAddressData,
  isPostalEmail: boolean,
  anonymous: boolean,
  matchedName?: string | null
): { tone: 'ok' | 'warn'; label: string } {
  if (data.receivingPolicy === 'PAUSED') {
    return { tone: 'warn', label: 'Recipient paused incoming mail' };
  }
  if (anonymous && data.acceptsAnonymous === false) {
    return {
      tone: 'warn',
      label: 'Verified · Does not accept anonymous mail',
    };
  }
  if (data.provisional) {
    return {
      tone: 'ok',
      label: `Verified @${POSTAL_EMAIL_DOMAIN} (guest hold)`,
    };
  }
  const visibleName = (isPostalEmail ? data.displayName : null) || matchedName?.trim() || null;
  const prefix = isPostalEmail
    ? visibleName
      ? `Verified handle · ${visibleName}`
      : `Verified @${POSTAL_EMAIL_DOMAIN}`
    : visibleName
      ? `Verified PO Box · ${visibleName}`
      : 'Verified PO Box · Name private';
  return {
    tone: 'ok',
    label: data.hasPublicKey ? `${prefix} · Encrypted` : prefix,
  };
}

async function fetchAddressResolution(
  lookupValue: string,
  options: { forceFresh?: boolean; signal?: AbortSignal } = {}
): Promise<{
  ok: boolean;
  status: number;
  data?: ResolvedAddressData;
  verifiedAtMs: number;
  fromCache: boolean;
  aborted?: boolean;
}> {
  if (!options.forceFresh) {
    const cached = addressVerifyCache.get(lookupValue);
    if (cached && Date.now() - cached.verifiedAtMs < ADDRESS_CACHE_TTL_MS) {
      return {
        ok: cached.status === 'ok',
        status: cached.status === 'ok' ? 200 : 404,
        data: cached.data,
        verifiedAtMs: cached.verifiedAtMs,
        fromCache: true,
      };
    }
  }

  for (let attempt = 0; attempt <= 1; attempt++) {
    try {
      const res = await fetch(
        `/api/address/resolve?address=${encodeURIComponent(lookupValue)}`,
        {
          signal: options.signal,
          cache: options.forceFresh ? 'no-store' : 'default',
        }
      );
      const nowMs = Date.now();
      if (res.ok) {
        const data = (await res.json()) as ResolvedAddressData;
        setBoundedCache(addressVerifyCache, lookupValue, {
          status: 'ok',
          data,
          verifiedAtMs: nowMs,
        });
        return {
          ok: true,
          status: 200,
          data,
          verifiedAtMs: nowMs,
          fromCache: false,
        };
      }
      if (res.status === 404) {
        setBoundedCache(addressVerifyCache, lookupValue, {
          status: 'not_found',
          verifiedAtMs: nowMs,
        });
        return {
          ok: false,
          status: 404,
          verifiedAtMs: nowMs,
          fromCache: false,
        };
      }
      if (res.status === 429) {
        return {
          ok: false,
          status: 429,
          verifiedAtMs: nowMs,
          fromCache: false,
        };
      }
      if (res.status >= 500 && attempt === 0) {
        await new Promise((r) => window.setTimeout(r, 800));
        if (options.signal?.aborted) {
          return {
            ok: false,
            status: 0,
            verifiedAtMs: Date.now(),
            fromCache: false,
            aborted: true,
          };
        }
        continue;
      }
      return {
        ok: false,
        status: res.status,
        verifiedAtMs: nowMs,
        fromCache: false,
      };
    } catch {
      if (options.signal?.aborted) {
        return {
          ok: false,
          status: 0,
          verifiedAtMs: Date.now(),
          fromCache: false,
          aborted: true,
        };
      }
      if (attempt === 0) {
        await new Promise((r) => window.setTimeout(r, 800));
        if (options.signal?.aborted) {
          return {
            ok: false,
            status: 0,
            verifiedAtMs: Date.now(),
            fromCache: false,
            aborted: true,
          };
        }
        continue;
      }
      return {
        ok: false,
        status: 0,
        verifiedAtMs: Date.now(),
        fromCache: false,
      };
    }
  }

  return {
    ok: false,
    status: 0,
    verifiedAtMs: Date.now(),
    fromCache: false,
  };
}

const CONTACT_AVATAR_TONES = ['crimson', 'pine', 'indigo', 'ochre'] as const;

function getContactAvatarTone(seed: string): (typeof CONTACT_AVATAR_TONES)[number] {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return CONTACT_AVATAR_TONES[hash % CONTACT_AVATAR_TONES.length];
}

export const WritingDesk = React.memo(function WritingDesk({
  draft,
  onDraftChange,
  contacts,
  onRequestContactByAddress,
  outgoingPendingAddresses = [],
  soundEnabled,
  replyLabel,
  onClearReply,
  isSignedIn = false,
  userPostalEmail = null,
  userEmail = null,
  userPoBox = null,
  userName = null,
  hideHandle = false,
  nameVisibility = 'ONLY_ME',
  savedDefaultTheme,
  postalLocation,
  onPreviewAtlas,
  onRequestDispatch,
  onOpenSharedLinks,
  senderE2eeEnabled = false,
}: {
  draft: DeskDraft;
  onDraftChange: (patch: Partial<DeskDraft>) => void;
  contacts: DeskContact[];
  onRequestContactByAddress: (address: string) => Promise<string | null> | void;
  outgoingPendingAddresses?: string[];
  soundEnabled: boolean;
  replyLabel: string | null;
  onClearReply: () => void;
  isSignedIn?: boolean;
  userPostalEmail?: string | null;
  userEmail?: string | null;
  userPoBox?: string | null;
  userName?: string | null;
  hideHandle?: boolean;
  nameVisibility?: NameVisibility;
  savedDefaultTheme?: StationeryTheme;
  postalLocation: PostalLocationState;
  onPreviewAtlas: () => void;
  onRequestDispatch: (letter: LetterRecord) => void;
  onOpenSharedLinks?: () => void;
  senderE2eeEnabled?: boolean;
}) {
  const [openPopover, setOpenPopover] = useState<'stationery' | 'stamp' | 'music' | 'address' | null>(null);
  const [mobilePane, setMobilePane] = useState<'write' | 'dispatch'>('write');
  const [dispatchChannel, setDispatchChannel] = useState<'postal' | 'sealed_link'>('postal');
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const postalTabRef = useRef<HTMLButtonElement | null>(null);
  const sealedTabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (hasSeenDeskWalkthrough()) {
      document.documentElement.removeAttribute('data-walkthrough-pending');
      return;
    }
    document.documentElement.setAttribute('data-walkthrough-pending', '1');
    let cancelled = false;
    let attempts = 0;
    let timerId = 0;

    const tryStart = () => {
      if (cancelled) return;
      if (document.documentElement.hasAttribute('data-intro-pending') && attempts < 14) {
        attempts += 1;
        timerId = window.setTimeout(tryStart, 250);
        return;
      }
      if (document.querySelector('[aria-modal="true"]')) {
        document.documentElement.removeAttribute('data-walkthrough-pending');
        return;
      }
      setWalkthroughOpen(true);
    };

    timerId = window.setTimeout(tryStart, 700);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      document.documentElement.removeAttribute('data-walkthrough-pending');
    };
  }, []);

  const canCreateSealedLink = isSignedIn && !draft.replyToId;
  const effectiveChannel: 'postal' | 'sealed_link' =
    canCreateSealedLink ? dispatchChannel : 'postal';

  useEffect(() => {
    if (!canCreateSealedLink && dispatchChannel !== 'postal') {
      setDispatchChannel('postal');
    }
  }, [canCreateSealedLink, dispatchChannel]);
  const deskRootRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    function handleDeskArrowNav(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (openPopover !== null) return;

      const root = deskRootRef.current;
      if (!root || root.closest('[hidden]')) return;
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;

      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable ||
          target.closest('[contenteditable="true"], [role="textbox"], [role="slider"], [role="listbox"], [role="tablist"]')
        ) {
          return;
        }
      }

      if (event.key === 'ArrowRight' && mobilePane === 'write') {
        event.preventDefault();
        setMobilePane('dispatch');
      } else if (event.key === 'ArrowLeft' && mobilePane === 'dispatch') {
        event.preventDefault();
        setMobilePane('write');
      }
    }

    window.addEventListener('keydown', handleDeskArrowNav);
    return () => window.removeEventListener('keydown', handleDeskArrowNav);
  }, [mobilePane, openPopover]);
  const [draftPill, setDraftPill] = useState('Draft Saved');
  const [submitting, setSubmitting] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [verifyNonce, setVerifyNonce] = useState(0);
  const [addressStatus, setAddressStatus] = useState<{
    tone: 'idle' | 'checking' | 'ok' | 'warn' | 'err';
    label: string;
  }>({ tone: 'idle', label: '' });
  const [showRecipientName, setShowRecipientName] = useState(false);
  const [showPostalDetails, setShowPostalDetails] = useState(false);
  const [showSenderDetails, setShowSenderDetails] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const dispatchChallengeRef = useRef<DispatchChallenge | null>(null);
  const challengeFetchedAtRef = useRef<number>(0);
  const challengeInFlightRef = useRef<Promise<DispatchChallenge | null> | null>(null);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchDispatchChallenge = useCallback(async (): Promise<DispatchChallenge | null> => {
    if (challengeInFlightRef.current) {
      return challengeInFlightRef.current;
    }

    const request = (async () => {
      try {
        const res = await fetch('/api/security/challenge?purpose=dispatch', {
          cache: 'no-store',
        });
        if (!res.ok) {
          return null;
        }
        const d = (await res.json().catch(() => null)) as {
          token?: unknown;
          nonce?: unknown;
          difficulty?: unknown;
          minDwellMs?: unknown;
          turnstileSiteKey?: unknown;
        } | null;
        if (
          !mountedRef.current ||
          !d ||
          typeof d.token !== 'string' ||
          typeof d.nonce !== 'string' ||
          typeof d.difficulty !== 'number' ||
          !Number.isFinite(d.difficulty) ||
          typeof d.minDwellMs !== 'number' ||
          !Number.isFinite(d.minDwellMs)
        ) {
          return null;
        }
        const challenge: DispatchChallenge = {
          token: d.token,
          nonce: d.nonce,
          difficulty: d.difficulty,
          minDwellMs: d.minDwellMs,
        };
        dispatchChallengeRef.current = challenge;
        challengeFetchedAtRef.current = Date.now();
        setTurnstileSiteKey(typeof d.turnstileSiteKey === 'string' ? d.turnstileSiteKey : null);
        return challenge;
      } catch {
        return null;
      } finally {
        challengeInFlightRef.current = null;
      }
    })();

    challengeInFlightRef.current = request;
    return request;
  }, []);

  useEffect(() => {
    if (isSignedIn) return;

    const CHALLENGE_REFRESH_MIN_AGE_MS = 4 * 60 * 1000;
    const CHALLENGE_POLL_INTERVAL_MS = 5 * 60 * 1000;

    const refreshIfVisible = (minAgeMs: number) => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (!dispatchChallengeRef.current || Date.now() - challengeFetchedAtRef.current >= minAgeMs) {
        void fetchDispatchChallenge();
      }
    };

    refreshIfVisible(0);
    const id = window.setInterval(
      () => refreshIfVisible(CHALLENGE_REFRESH_MIN_AGE_MS),
      CHALLENGE_POLL_INTERVAL_MS
    );
    const onActive = () => refreshIfVisible(CHALLENGE_REFRESH_MIN_AGE_MS);
    document.addEventListener('visibilitychange', onActive);
    window.addEventListener('focus', onActive);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onActive);
      window.removeEventListener('focus', onActive);
    };
  }, [isSignedIn, fetchDispatchChallenge]);
  const [isMutualContact, setIsMutualContact] = useState(false);
  const [addressBookQuery, setAddressBookQuery] = useState('');
  const [verifiedAddress, setVerifiedAddress] = useState<{
    lookupValue: string;
    isPostalEmail: boolean;
    data: ResolvedAddressData;
    verifiedAtMs: number;
  } | null>(null);
  const formLoadedAtRef = useRef<number>(Date.now());
  const autoFilledRecipientNameRef = useRef<string | null>(null);
  const contactsRef = useRef(contacts);
  contactsRef.current = contacts;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const onDraftChangeRef = useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;
  const verifiedAddressRef = useRef(verifiedAddress);
  verifiedAddressRef.current = verifiedAddress;
  const lastRetryNonceRef = useRef<number>(0);
  const stationeryTriggerRef = useRef<HTMLButtonElement | null>(null);
  const stampTriggerRef = useRef<HTMLButtonElement | null>(null);
  const addressTriggerRef = useRef<HTMLButtonElement | null>(null);
  const bodyEditorRef = useRef<HTMLDivElement | null>(null);
  const lastSyncedBodyRef = useRef<string | null>(null);
  const lastValidBodyHtmlRef = useRef<string>('');

  const wordCount = useMemo(() => countWords(stripInlineFormat(draft.body)), [draft.body]);

  useEffect(() => {
    const el = bodyEditorRef.current;
    if (!el) return;
    if (lastSyncedBodyRef.current === draft.body) return;
    const html = inlineMarkupToSafeHtml(draft.body);
    el.innerHTML = html;
    lastSyncedBodyRef.current = draft.body;
    lastValidBodyHtmlRef.current = html;
  }, [draft.body]);
  const wordRatio = Math.min(1, wordCount / MAX_LETTER_WORDS);
  const wordRingCircumference = 2 * Math.PI * 6.5;
  const wordRingDashOffset = wordRingCircumference * (1 - wordRatio);
  const wordLimitState =
    wordCount >= MAX_LETTER_WORDS
      ? ' at-limit'
      : wordCount >= Math.floor(MAX_LETTER_WORDS * 0.9)
        ? ' near-limit'
        : '';
  const wordRingState =
    wordCount >= Math.floor(MAX_LETTER_WORDS * 0.95)
      ? ' is-danger'
      : wordCount >= Math.floor(MAX_LETTER_WORDS * 0.75)
        ? ' is-warn'
        : ' is-ok';
  const isCouponReply = Boolean(draft.replyViaCoupon && draft.replyToId);
  const canUseExpress =
    isMutualContact && !draft.anonymous && !isCouponReply && Boolean(draft.recipientCity);
  const useExpress = canUseExpress && Boolean(draft.expressDelivery);
  const previewSenderCity = resolveSafeCitySlug(draft.senderCity);
  const hasVisibleRecipientCity =
    Boolean(draft.recipientCity) &&
    draft.recipientCity !== UNDISCLOSED_ORIGIN_SLUG;
  const isHiddenCouponDestination = isCouponReply && !hasVisibleRecipientCity;
  const standardTransit = useMemo(
    () =>
      hasVisibleRecipientCity
        ? calculate1886Transit(previewSenderCity, resolveSafeCitySlug(draft.recipientCity, previewSenderCity))
        : null,
    [hasVisibleRecipientCity, previewSenderCity, draft.recipientCity]
  );
  const expressPreview = useMemo(
    () =>
      canUseExpress && hasVisibleRecipientCity
        ? calculate1886Transit(previewSenderCity, resolveSafeCitySlug(draft.recipientCity, previewSenderCity), {
            express: true,
          })
        : null,
    [canUseExpress, hasVisibleRecipientCity, previewSenderCity, draft.recipientCity]
  );
  const transit = useExpress && expressPreview ? expressPreview : standardTransit;
  const origin = getCityById(previewSenderCity);
  const dest = hasVisibleRecipientCity ? getCityById(draft.recipientCity) : null;
  const isUsingDefaultTheme = Boolean(
    savedDefaultTheme && isSameStationeryTheme(draft, savedDefaultTheme)
  );
  const publicSenderAddress =
    userPostalEmail && !hideHandle ? userPostalEmail : userPoBox || '';
  const defaultSignedInSenderName =
    isSignedIn && nameVisibility !== 'ONLY_ME' && userName?.trim()
      ? userName.trim()
      : '';
  const activeSenderDisplay = draft.anonymous
    ? (draft.anonymousAlias?.trim() || '')
    : draft.senderName.trim() || defaultSignedInSenderName || publicSenderAddress;
  const rawMonogramSource = draft.anonymous
    ? activeSenderDisplay || 'A C'
    : activeSenderDisplay || 'C';
  const monogramLabel = /^[A-Z]{2}-\d{4}-[A-Z0-9]+$/i.test(rawMonogramSource)
    ? rawMonogramSource.slice(0, 2).toUpperCase()
    : formatMonogram(rawMonogramSource).replace(/^([A-Z])\.$/, '$1');
  const monogramIsIndic = hasNonAscii(monogramLabel);
  const monogram = `${monogramLabel} · ${new Date().getFullYear()}`;
  const previewTheme = useMemo(() => {
    if (useExpress) return POSTCARD_THEMES['express-ribbon'];
    return pickPostcardVariant(
      {
        id: draft.recipientIdentifier.trim() || draft.recipientCity || draft.senderCity || 'desk-preview',
        direction: 'outgoing',
        senderType: draft.anonymous ? 'ANONYMOUS' : 'USER',
        carrier: transit?.carrier ?? 'Horse Mail Coach',
        distanceKm: transit?.distanceKm ?? 0,
        express: useExpress,
      },
      'transit'
    );
  }, [
    useExpress,
    draft.recipientIdentifier,
    draft.recipientCity,
    draft.senderCity,
    draft.anonymous,
    transit?.carrier,
    transit?.distanceKm,
  ]);
  const previewRubberLabel = useExpress
    ? 'EXPRESS'
    : draft.anonymous
      ? 'ANONYMOUS'
      : previewTheme.rubberStamp;
  const previewSenderText = draft.anonymous
    ? activeSenderDisplay || 'Anonymous Dispatch'
    : activeSenderDisplay || 'Correspondent';
  const previewShortDate = useMemo(() => format1886ShortDate(Date.now()), []);
  const previewSlashDate = useMemo(() => {
    const now = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dd = now.getDate();
    const mmm = months[now.getMonth()];
    const yy = String(now.getFullYear()).slice(-2);
    return `${dd} ${mmm}, ${yy}`;
  }, []);
  const selectedFontMeta = FONT_MAP[draft.font] ?? FONT_MAP['font-literary'];
  const selectedFontLang = selectedFontMeta.lang;
  const [fallbackPostcardNote, setFallbackPostcardNote] = useState<string>(() =>
    getDefaultPostcardNote(selectedFontLang)
  );
  const [activeRandomNote, setActiveRandomNote] = useState<RandomPostcardNote | null>(null);

  const handleRequireWritePane = useCallback(() => {
    setMobilePane('write');
  }, []);

  const handleResetBodyEditor = useCallback(() => {
    if (bodyEditorRef.current) {
      bodyEditorRef.current.innerHTML = '';
    }
    lastSyncedBodyRef.current = '';
    lastValidBodyHtmlRef.current = '';
    setActiveRandomNote(null);
  }, []);

  const getFormLoadedAtMs = useCallback(() => formLoadedAtRef.current, []);

  const handleResetTurnstile = useCallback(() => {
    if (!isSignedIn) {
      setTurnstileToken(null);
      setTurnstileResetKey((k) => k + 1);
    }
  }, [isSignedIn]);

  const sealedLink = useSealedLinkDispatch({
    canCreateSealedLink,
    effectiveChannel,
    draft,
    wordCount,
    userName,
    soundEnabled,
    honeypot,
    getFormLoadedAtMs,
    turnstileToken,
    onDraftChange,
    onRequireWritePane: handleRequireWritePane,
    onResetBodyEditor: handleResetBodyEditor,
    onResetTurnstile: handleResetTurnstile,
  });
  const promptLang = selectedFontLang === 'bn' ? 'bn' : 'en';
  const { data: randomPromptsPool } = usePostalPrompts(promptLang);

  const trimmedPlainBody = stripInlineFormat(draft.body).trim();
  const isBodyEmpty = trimmedPlainBody.length === 0;
  const isUnmodifiedRandomNote =
    !isBodyEmpty &&
    activeRandomNote !== null &&
    trimmedPlainBody === stripInlineFormat(activeRandomNote.body).trim();
  const canInsertRandomNote = isBodyEmpty || isUnmodifiedRandomNote;

  useEffect(() => {
    setFallbackPostcardNote((prev) => pickRandomPostcardNote(selectedFontLang, prev));
  }, [selectedFontLang]);

  const previewBodySnippet = useMemo(() => {
    const plain = stripInlineFormat(draft.body).replace(/\s+/g, ' ').trim();
    if (!plain) {
      return fallbackPostcardNote;
    }
    return plain.length > 170 ? `${plain.slice(0, 167).trimEnd()}…` : plain;
  }, [draft.body, fallbackPostcardNote]);
  const previewSalutation = draft.salutation.trim()
    ? draft.salutation.trim()
    : selectedFontLang === 'bn'
      ? draft.recipientName.trim()
        ? `প্রিয় ${draft.recipientName.trim()},`
        : 'প্রিয় সুহৃদ,'
      : draft.recipientName.trim()
        ? `Dear ${draft.recipientName.trim()},`
        : 'Dear Correspondent,';
  const previewSealInitials = draft.anonymous
    ? activeSenderDisplay
      ? getInitials(activeSenderDisplay)
      : 'AN'
    : getInitials(activeSenderDisplay || 'G');
  const filteredContacts = useMemo(() => {
    const q = addressBookQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => {
      const cityName = getCityById(c.city).name.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.poBox.toLowerCase().includes(q) ||
        cityName.includes(q)
      );
    });
  }, [contacts, addressBookQuery]);
  const todayLabel = useMemo(() => format1886Date(Date.now()), []);
  const arrivalLabel = useMemo(() => {
    if (!transit) return '';
    const targetMs = Date.now() + transit.durationMs;
    const d = new Date(targetMs);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${format1886Date(targetMs)} · ${hh}:${mm}`;
  }, [transit]);

  useEffect(() => {
    setDraftPill('Drafting...');
    const t = setTimeout(() => setDraftPill('Draft Saved'), 700);
    return () => clearTimeout(t);
  }, [draft]);

  const isSelfRecipient = useMemo(() => {
    const raw = draft.recipientIdentifier.trim();
    if (!raw) return false;
    const parsed = parsePostalAddress(raw);
    if (parsed.kind === 'external_email' && userEmail) {
      return parsed.email.toLowerCase() === userEmail.trim().toLowerCase();
    }
    if (parsed.kind === 'postal_email' && userPostalEmail) {
      return parsed.address.toLowerCase() === userPostalEmail.trim().toLowerCase();
    }
    if (parsed.kind === 'po_box' && userPoBox) {
      return parsed.code.toUpperCase() === userPoBox.trim().toUpperCase();
    }
    return false;
  }, [draft.recipientIdentifier, userEmail, userPostalEmail, userPoBox]);

  const applyResolvedAddress = (
    lookupValue: string,
    isPostalEmail: boolean,
    data: ResolvedAddressData,
    verifiedAtMs: number
  ) => {
    const currentDraft = draftRef.current;
    const nextVerified = { lookupValue, isPostalEmail, data, verifiedAtMs };
    verifiedAddressRef.current = nextVerified;
    setVerifiedAddress(nextVerified);

    const mutual = Boolean(data.isMutualContact);
    setIsMutualContact(mutual);

    const draftPatch: Partial<DeskDraft> = {};
    if (!mutual && currentDraft.expressDelivery) {
      draftPatch.expressDelivery = false;
    }
    if (data.destinationCitySlug && data.destinationCitySlug !== currentDraft.recipientCity) {
      draftPatch.recipientCity = data.destinationCitySlug;
    }
    const matchedContact = findMatchingContact(contactsRef.current, lookupValue, data);
    const resolvedName = (isPostalEmail ? data.displayName : null) || matchedContact?.name || null;
    if (resolvedName) {
      const currentName = currentDraft.recipientName.trim();
      if (!currentName || currentName === autoFilledRecipientNameRef.current) {
        if (resolvedName !== currentDraft.recipientName) {
          draftPatch.recipientName = resolvedName;
        }
        autoFilledRecipientNameRef.current = resolvedName;
      }
    } else if (
      autoFilledRecipientNameRef.current &&
      currentDraft.recipientName.trim() === autoFilledRecipientNameRef.current
    ) {
      draftPatch.recipientName = '';
      autoFilledRecipientNameRef.current = null;
    }
    if (Object.keys(draftPatch).length > 0) {
      onDraftChangeRef.current(draftPatch);
    }
    setAddressStatus(
      formatResolvedAddressStatus(data, isPostalEmail, currentDraft.anonymous, resolvedName)
    );
  };

  useEffect(() => {
    const currentDraft = draftRef.current;
    const raw = draft.recipientIdentifier.trim();
    const isForceRetry = verifyNonce !== lastRetryNonceRef.current;
    lastRetryNonceRef.current = verifyNonce;

    if (!raw) {
      verifiedAddressRef.current = null;
      setVerifiedAddress(null);
      setIsMutualContact(false);
      setAddressStatus({ tone: 'idle', label: '' });
      if (!currentDraft.replyToId && !currentDraft.replyViaCoupon && currentDraft.recipientCity) {
        onDraftChangeRef.current({ recipientCity: '', expressDelivery: false });
      } else if (currentDraft.expressDelivery) {
        onDraftChangeRef.current({ expressDelivery: false });
      }
      return;
    }

    if (isSelfRecipient) {
      verifiedAddressRef.current = null;
      setVerifiedAddress(null);
      setIsMutualContact(false);
      if (currentDraft.expressDelivery) onDraftChangeRef.current({ expressDelivery: false });
      setAddressStatus({
        tone: 'err',
        label: 'You cannot send mail to your own handle or PO Box.',
      });
      return;
    }

    const parsed = parsePostalAddress(raw);
    if (parsed.kind === 'external_email') {
      verifiedAddressRef.current = null;
      setVerifiedAddress(null);
      setIsMutualContact(false);
      if (currentDraft.expressDelivery) onDraftChangeRef.current({ expressDelivery: false });
      setAddressStatus({
        tone: 'warn',
        label: `Enter a verified PO Box or @${POSTAL_EMAIL_DOMAIN} handle.`,
      });
      return;
    }
    if (parsed.kind === 'invalid') {
      verifiedAddressRef.current = null;
      setVerifiedAddress(null);
      setIsMutualContact(false);
      if (currentDraft.expressDelivery) onDraftChangeRef.current({ expressDelivery: false });
      setAddressStatus({
        tone: 'warn',
        label: parsed.error,
      });
      return;
    }

    const lookupValue = parsed.kind === 'postal_email' ? parsed.address : parsed.code;
    const isPostalEmail = parsed.kind === 'postal_email';

    if (!isForceRetry && verifiedAddressRef.current?.lookupValue === lookupValue) {
      return;
    }

    if (!isForceRetry) {
      const cached = addressVerifyCache.get(lookupValue);
      if (cached && Date.now() - cached.verifiedAtMs < ADDRESS_CACHE_TTL_MS) {
        if (cached.status === 'ok' && cached.data) {
          applyResolvedAddress(lookupValue, isPostalEmail, cached.data, cached.verifiedAtMs);
        } else {
          verifiedAddressRef.current = null;
          setVerifiedAddress(null);
          setIsMutualContact(false);
          if (draftRef.current.expressDelivery) {
            onDraftChangeRef.current({ expressDelivery: false });
          }
          setAddressStatus({
            tone: 'err',
            label: isPostalEmail ? `@${POSTAL_EMAIL_DOMAIN} Address Not Found` : 'PO Box Not Found',
          });
        }
        return;
      }
    }

    if (verifiedAddressRef.current && verifiedAddressRef.current.lookupValue !== lookupValue) {
      verifiedAddressRef.current = null;
      setVerifiedAddress(null);
      setIsMutualContact(false);
    }

    const controller = new AbortController();
    setAddressStatus({
      tone: 'checking',
      label: isPostalEmail ? `Verifying @${POSTAL_EMAIL_DOMAIN}...` : 'Verifying PO Box...',
    });
    const timer = window.setTimeout(async () => {
      const result = await fetchAddressResolution(lookupValue, {
        forceFresh: isForceRetry,
        signal: controller.signal,
      });
      if (result.aborted || controller.signal.aborted) return;

      if (result.ok && result.data) {
        applyResolvedAddress(lookupValue, isPostalEmail, result.data, result.verifiedAtMs);
        return;
      }
      if (result.status === 404) {
        verifiedAddressRef.current = null;
        setVerifiedAddress(null);
        setIsMutualContact(false);
        if (draftRef.current.expressDelivery) {
          onDraftChangeRef.current({ expressDelivery: false });
        }
        setAddressStatus({
          tone: 'err',
          label: isPostalEmail ? `@${POSTAL_EMAIL_DOMAIN} Address Not Found` : 'PO Box Not Found',
        });
        return;
      }
      if (result.status === 429) {
        setAddressStatus({
          tone: 'err',
          label: 'Too many checks right now. Please wait a few seconds and retry.',
        });
        return;
      }
      setIsMutualContact(false);
      setAddressStatus({
        tone: 'err',
        label: 'Unable to verify recipient address right now.',
      });
    }, 450);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draft.recipientIdentifier, isSelfRecipient, verifyNonce]);

  useEffect(() => {
    if (!verifiedAddress) return;
    const matchedContact = findMatchingContact(
      contactsRef.current,
      verifiedAddress.lookupValue,
      verifiedAddress.data
    );
    const resolvedName =
      (verifiedAddress.isPostalEmail ? verifiedAddress.data.displayName : null) ||
      matchedContact?.name ||
      null;
    setAddressStatus(
      formatResolvedAddressStatus(
        verifiedAddress.data,
        verifiedAddress.isPostalEmail,
        draft.anonymous,
        resolvedName
      )
    );
  }, [draft.anonymous, verifiedAddress]);

  function pickStyle(patch: Partial<DeskDraft>, sound: 'paper' | 'stamp' = 'paper') {
    onDraftChange(patch);
    playVintageSound(sound, soundEnabled);
  }

  useEffect(() => {
    setDispatchError(null);
  }, [draft.body, draft.recipientIdentifier, draft.anonymous, draft.replyViaCoupon]);

  async function handleDispatch() {
    if (submitting) return;
    setDispatchError(null);

    if (!draft.body.trim()) {
      setDispatchError('Please write your letter before dispatching.');
      setMobilePane('write');
      return;
    }
    if (wordCount > MAX_LETTER_WORDS) {
      setDispatchError(`Letters may not exceed ${MAX_LETTER_WORDS} words.`);
      setMobilePane('write');
      return;
    }

    const safeSenderCity = resolveSafeCitySlug(draft.senderCity);
    let resolvedRecipientCity = resolveSafeCitySlug(draft.recipientCity, safeSenderCity);
    let resolvedUseExpress = useExpress;

    if (!isCouponReply) {
      const ident = draft.recipientIdentifier.trim();
      if (!ident) {
        setDispatchError(`Please enter a recipient PO Box code or @${POSTAL_EMAIL_DOMAIN} handle.`);
        return;
      }
      if (isSelfRecipient) {
        setDispatchError('You cannot send mail to your own handle or PO Box.');
        return;
      }
      const parsedIdent = parsePostalAddress(ident);
      if (parsedIdent.kind === 'external_email') {
        setDispatchError(`Enter a verified PO Box or @${POSTAL_EMAIL_DOMAIN} handle.`);
        return;
      }
      if (parsedIdent.kind === 'invalid') {
        setDispatchError(parsedIdent.error);
        return;
      }

      const lookupValue =
        parsedIdent.kind === 'postal_email' ? parsedIdent.address : parsedIdent.code;
      const isPostalEmail = parsedIdent.kind === 'postal_email';
      const currentVerified = verifiedAddressRef.current;
      const isRecentlyVerified =
        currentVerified?.lookupValue === lookupValue &&
        Date.now() - currentVerified.verifiedAtMs < PRE_DISPATCH_FRESH_WINDOW_MS;

      setSubmitting(true);
      if (!isRecentlyVerified) {
        setAddressStatus({
          tone: 'checking',
          label: 'Confirming recipient address...',
        });
        const fresh = await fetchAddressResolution(lookupValue, { forceFresh: true });
        if (fresh.status === 404) {
          verifiedAddressRef.current = null;
          setVerifiedAddress(null);
          setIsMutualContact(false);
          if (draftRef.current.expressDelivery) {
            onDraftChangeRef.current({ expressDelivery: false });
          }
          const notFoundMsg = isPostalEmail
            ? `@${POSTAL_EMAIL_DOMAIN} Address Not Found`
            : 'PO Box Not Found';
          setAddressStatus({ tone: 'err', label: notFoundMsg });
          setDispatchError(notFoundMsg);
          setSubmitting(false);
          return;
        }
        if (!fresh.ok || !fresh.data) {
          const errMsg =
            fresh.status === 429
              ? 'Too many checks right now. Please wait a few seconds and retry.'
              : 'Unable to confirm recipient address right now. Please retry.';
          setAddressStatus({ tone: 'err', label: errMsg });
          setDispatchError(errMsg);
          setSubmitting(false);
          return;
        }

        applyResolvedAddress(lookupValue, isPostalEmail, fresh.data, fresh.verifiedAtMs);
        if (fresh.data.receivingPolicy === 'PAUSED') {
          setDispatchError('This correspondent has paused incoming mail.');
          setSubmitting(false);
          return;
        }
        resolvedRecipientCity =
          fresh.data.destinationCitySlug || draft.recipientCity || draft.senderCity;
        if (draft.expressDelivery && !fresh.data.isMutualContact) {
          resolvedUseExpress = false;
          onDraftChangeRef.current({ expressDelivery: false });
        }
      } else if (currentVerified) {
        if (currentVerified.data.receivingPolicy === 'PAUSED') {
          setDispatchError('This correspondent has paused incoming mail.');
          setSubmitting(false);
          return;
        }
        resolvedRecipientCity =
          currentVerified.data.destinationCitySlug || draft.recipientCity || draft.senderCity;
        if (draft.expressDelivery && !currentVerified.data.isMutualContact) {
          resolvedUseExpress = false;
        }
      }
    } else {
      setSubmitting(true);
    }

    const effectiveSenderName = draft.anonymous
      ? (draft.anonymousAlias?.trim() || DEFAULT_ANONYMOUS_SENDER_NAME)
      : draft.senderName.trim() ||
        defaultSignedInSenderName ||
        (userPostalEmail && !hideHandle ? userPostalEmail : '') ||
        (isSignedIn
          ? userPoBox || 'A Correspondent'
          : 'A Guest Correspondent');
    const effectiveRecipientName =
      draft.recipientName.trim() ||
      draft.recipientIdentifier.trim() ||
      'Correspondent';
    const isBn = FONT_MAP[draft.font]?.lang === 'bn';
    const knownRecipientName = draft.recipientName.trim();
    const effectiveSalutation =
      draft.salutation.trim() ||
      (isBn
        ? knownRecipientName
          ? `প্রিয় ${knownRecipientName},`
          : 'প্রিয় সুহৃদ,'
        : knownRecipientName
          ? `Dear ${knownRecipientName},`
          : 'Dear Correspondent,');
    const effectiveClosing = draft.closing.trim() || (isBn ? 'ইতি আপনার,' : 'Yours faithfully,');
    const clientDispatchId = crypto.randomUUID();
    const now = Date.now();
    const effectiveRecipientCity = resolveSafeCitySlug(resolvedRecipientCity, safeSenderCity);
    const effectiveTransit = calculate1886Transit(safeSenderCity, effectiveRecipientCity, {
      express: resolvedUseExpress,
    });
    const dispatchedPostcardVariant = resolvedUseExpress
      ? 'express-ribbon'
      : previewTheme.id === 'express-ribbon'
        ? pickPostcardVariant(
            {
              id: clientDispatchId,
              direction: 'outgoing',
              senderType: draft.anonymous ? 'ANONYMOUS' : 'USER',
              carrier: effectiveTransit.carrier,
              distanceKm: effectiveTransit.distanceKm,
              express: false,
            },
            'transit'
          ).id
        : previewTheme.id;
    const letter: LetterRecord = {
      id: clientDispatchId,
      direction: 'outgoing',
      senderType: draft.anonymous ? 'ANONYMOUS' : 'USER',
      senderName: effectiveSenderName,
      senderCity: draft.anonymous ? UNDISCLOSED_ORIGIN_SLUG : safeSenderCity,
      recipientName: effectiveRecipientName,
      recipientCity: isHiddenCouponDestination ? UNDISCLOSED_ORIGIN_SLUG : effectiveRecipientCity,
      recipientPoBoxCode: draft.recipientIdentifier || undefined,
      salutation: effectiveSalutation,
      body: draft.body, 
      closing: effectiveClosing,
      paper: draft.paper,
      frame: draft.frame,
      ink: draft.ink,
      font: draft.font,
      stamp: draft.stamp,
      seal: draft.seal,
      waxColor: draft.waxColor,
      postcardVariant: dispatchedPostcardVariant,
      attachedTrack: draft.attachedTrack ?? null,
      sentAtMs: now,
      arrivesAtMs: now + effectiveTransit.durationMs,
      distanceKm: draft.anonymous ? 0 : effectiveTransit.distanceKm,
      leagues: draft.anonymous ? 0 : effectiveTransit.leagues,
      carrier: effectiveTransit.carrier,
      totalHours: effectiveTransit.totalHours,
      postage: effectiveTransit.postage,
      opened: false,
      archived: false,
      collected: true,
      deliveryState: 'QUEUED',
      version: 1,
      replyToId: draft.replyToId,
    };

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    try {
      const ident = draft.recipientIdentifier.trim();
      const parsedRecipient = ident ? parsePostalAddress(ident) : null;
      let activeChallenge: DispatchChallenge | null = null;
      let challengeSolution: string | undefined;
      if (!isSignedIn) {
        activeChallenge = dispatchChallengeRef.current;
        if (!activeChallenge || Date.now() - challengeFetchedAtRef.current >= 8 * 60 * 1000) {
          activeChallenge = await fetchDispatchChallenge();
        }
        challengeSolution = activeChallenge
          ? await solveBotChallenge(activeChallenge.nonce, activeChallenge.difficulty)
          : undefined;
      }
      const basePayload = {
        clientDispatchId,
        anonymous: draft.anonymous,
        senderName: draft.anonymous ? (draft.anonymousAlias?.trim() ?? '') : letter.senderName,
        senderCity: safeSenderCity,
        ...(!isSignedIn
          ? {
              honeypot,
              formLoadedAtMs: formLoadedAtRef.current,
              challengeToken: activeChallenge?.token,
              challengeSolution,
              turnstileToken: turnstileToken ?? undefined,
              ...(getGuestDeskToken()
                ? { guestCouponToken: getGuestDeskToken()! }
                : {}),
            }
          : {}),
        recipientIdentifier: isCouponReply ? undefined : ident || undefined,
        replyToLetterId: draft.replyToId ?? null,
        replyViaCoupon: isCouponReply,
        expressDelivery: resolvedUseExpress,
        recipientName: effectiveRecipientName,
        recipientCity: isHiddenCouponDestination
          ? UNDISCLOSED_ORIGIN_SLUG
          : effectiveRecipientCity,
        stationery: {
          paper: draft.paper,
          frame: draft.frame,
          ink: draft.ink,
          font: draft.font,
          stamp: draft.stamp,
          seal: draft.seal,
          waxColor: draft.waxColor,
          postcardVariant: dispatchedPostcardVariant,
          ...(draft.attachedTrack ? { attachedTrack: draft.attachedTrack } : {}),
        },
      };

      let requestBody: Record<string, unknown> = {
        ...basePayload,
        encryptionVersion: 0,
        salutation: effectiveSalutation,
        body: draft.body, 
        closing: effectiveClosing,
      };

      if (
        senderE2eeEnabled &&
        parsedRecipient &&
        (parsedRecipient.kind === 'po_box' || parsedRecipient.kind === 'postal_email') &&
        typeof window !== 'undefined' &&
        window.crypto?.subtle
      ) {
        const keyLookup =
          parsedRecipient.kind === 'postal_email'
            ? parsedRecipient.address
            : parsedRecipient.code;
        const pubRes = await fetch(
          `/api/users/public-key?address=${encodeURIComponent(keyLookup)}`,
          { signal: controller.signal }
        );
        if (pubRes.ok) {
          const { publicKeyJwk: recipientPub } = (await pubRes.json()) as {
            publicKeyJwk?: JsonWebKey;
          };
          if (recipientPub) {
            let senderPub: JsonWebKey | null = null;
            if (!draft.anonymous) {
              const meRes = await fetch('/api/users/keys', { signal: controller.signal });
              if (meRes.ok) {
                const meData = (await meRes.json()) as { publicKeyJwk?: JsonWebKey };
                senderPub = meData.publicKeyJwk ?? null;
              }
            }
            const envelope = await encryptLetterForPair(
              { salutation: effectiveSalutation, body: draft.body,  closing: effectiveClosing },
              recipientPub,
              senderPub
            );
            requestBody = {
              ...basePayload,
              ...envelope,
              wordCount,
            };
          }
        }
      }

      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `dsp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const res = await fetch('/api/letters/dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
          ...(!isSignedIn ? guestAuthHeaders(getGuestDeskToken()) : {}),
        },
        signal: controller.signal,
        body: JSON.stringify(requestBody),
      });
      if (!res.ok) {
        const contentType = res.headers.get('content-type') || '';
        const errData = contentType.includes('application/json')
          ? ((await res.json().catch(() => ({}))) as { error?: string })
          : {};
        const fallback =
          res.status === 404
            ? 'Recipient PO Box or handle does not exist yet.'
            : res.status === 429
              ? 'Too many letters sent. Please wait a moment and try again.'
              : res.status >= 500
                ? 'Postal server is temporarily unavailable. Please try again.'
                : `Unable to dispatch letter (HTTP ${res.status}).`;
        const msg = errData.error || fallback;
        if (res.status === 404) {
          setAddressStatus({ tone: 'err', label: msg });
        }
        setDispatchError(msg);
        return;
      }

      const dispatchData = (await res.json().catch(() => ({}))) as {
        letterId?: string | null;
        replyCoupon?: string | null;
        sentAt?: string | null;
        arrivesAt?: string | null;
        carrier?: string | null;
        postage?: string | null;
        distanceKm?: number | null;
        destinationCitySlug?: string | null;
      };
      const serverSentAtMs = dispatchData.sentAt
        ? new Date(dispatchData.sentAt).getTime()
        : NaN;
      const serverArrivesAtMs = dispatchData.arrivesAt
        ? new Date(dispatchData.arrivesAt).getTime()
        : NaN;
      setDispatchError(null);
      onRequestDispatch({
        ...letter,
        id: dispatchData.letterId || letter.id,
        replyCoupon: dispatchData.replyCoupon ?? null,
        sentAtMs: Number.isFinite(serverSentAtMs) ? serverSentAtMs : letter.sentAtMs,
        arrivesAtMs: Number.isFinite(serverArrivesAtMs) ? serverArrivesAtMs : letter.arrivesAtMs,
        carrier:
          dispatchData.carrier === 'City Foot Post' ||
          dispatchData.carrier === 'Horse Mail Coach' ||
          dispatchData.carrier === 'Steam Railway Post' ||
          dispatchData.carrier === 'Ocean Mail Steamer'
            ? dispatchData.carrier
            : letter.carrier,
        postage: dispatchData.postage || letter.postage,
        distanceKm:
          typeof dispatchData.distanceKm === 'number'
            ? dispatchData.distanceKm
            : letter.distanceKm,
        recipientCity: dispatchData.destinationCitySlug || letter.recipientCity,
      });
    } catch {
      setDispatchError('Unable to reach the postal server. Please try again.');
    } finally {
      window.clearTimeout(timeoutId);
      setSubmitting(false);
      if (!isSignedIn) {
        dispatchChallengeRef.current = null;
        challengeFetchedAtRef.current = 0;
        setTurnstileToken(null);
        setTurnstileResetKey((k) => k + 1);
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          void fetchDispatchChallenge();
        }
      }
    }
  }

  return (
    <main ref={deskRootRef} id="view-desk" className="view-panel active view-panel-contents">
      <nav
        id="deskMobileSubtabs"
        className={`desk-stepper${mobilePane === 'dispatch' ? ' is-step-2' : ''}`}
        aria-label="Compose steps"
      >
        <ol className="desk-stepper-list">
          <li
            className={`desk-step-item${
              mobilePane === 'write' ? ' is-active' : ' is-complete'
            }`}
          >
            <button
              type="button"
              className="desk-step-btn"
              data-desk-pane="write"
              aria-current={mobilePane === 'write' ? 'step' : undefined}
              title="Write letter (←)"
              onClick={() => setMobilePane('write')}
            >
              <span className="desk-step-node" aria-hidden="true">
                {mobilePane === 'dispatch' ? '✓' : '1'}
              </span>
              <span className="desk-step-copy">
                <span className="desk-step-title">Write letter</span>
              </span>
            </button>
          </li>
          <li className="desk-step-connector" aria-hidden="true">
            <span className="desk-step-track" />
          </li>
          <li
            className={`desk-step-item${
              mobilePane === 'dispatch' ? ' is-active' : ' is-upcoming'
            }`}
          >
            <button
              type="button"
              className="desk-step-btn"
              data-desk-pane="dispatch"
              aria-current={mobilePane === 'dispatch' ? 'step' : undefined}
              title="Address & dispatch (→)"
              onClick={() => setMobilePane('dispatch')}
            >
              <span className="desk-step-node" aria-hidden="true">
                2
              </span>
              <span className="desk-step-copy">
                <span className="desk-step-title">Address &amp; dispatch</span>
              </span>
            </button>
          </li>
        </ol>
      </nav>

      <div id="deskGrid" className="desk-grid" data-mobile-pane={mobilePane}>
        <section id="deskWritePane" aria-label="Letter Composition Desk">
          <div className="desk-toolbar">
            <div className="popover-group">
              <div className="popover-anchor">
                <button
                  ref={stationeryTriggerRef}
                  type="button"
                  className={`popover-trigger${openPopover === 'stationery' ? ' open' : ''}`}
                  aria-expanded={openPopover === 'stationery'}
                  onClick={() => setOpenPopover(openPopover === 'stationery' ? null : 'stationery')}
                >
                  <StationeryIcon className="btn-svg-ico btn-ico-sm" />
                  <span>Paper</span>
                  <ChevronDownIcon className="btn-svg-ico btn-ico-xs" />
                </button>
                <Popover
                  open={openPopover === 'stationery'}
                  onClose={() => setOpenPopover(null)}
                  title="Stationery & script"
                  triggerRef={stationeryTriggerRef}
                  alwaysPopover
                >
                  <div className="style-popover-stack">
                    <div className="popover-section style-group-box">
                      <span className="field-caption">Paper stock</span>
                      <div className="style-swatch-grid">
                        {PAPERS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            className={`choice-chip style-chip-preview${draft.paper === p.id ? ' active' : ''}`}
                            aria-pressed={draft.paper === p.id}
                            onClick={() => pickStyle({ paper: p.id })}
                          >
                            <span className={`mini-paper-swatch preview-${p.id}`} aria-hidden="true" />
                            <span className="style-chip-label">{p.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="popover-section style-group-box">
                      <span className="field-caption">Border style</span>
                      <div className="style-swatch-grid">
                        {FRAMES.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            className={`choice-chip style-chip-preview${draft.frame === f.id ? ' active' : ''}`}
                            aria-pressed={draft.frame === f.id}
                            onClick={() => pickStyle({ frame: f.id })}
                          >
                            <span className={`mini-frame-swatch preview-${f.id}`} aria-hidden="true" />
                            <span className="style-chip-label">{f.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="popover-section style-group-box">
                      <span className="field-caption">Fountain ink</span>
                      <div className="style-swatch-grid">
                        {INKS.map((i) => (
                          <button
                            key={i.id}
                            type="button"
                            className={`choice-chip style-chip-preview${draft.ink === i.id ? ' active' : ''}`}
                            aria-pressed={draft.ink === i.id}
                            onClick={() => pickStyle({ ink: i.id })}
                          >
                            <span
                              className="mini-ink-swatch"
                              style={{ backgroundColor: i.hex }}
                              aria-hidden="true"
                            >
                              Aa
                            </span>
                            <span className="style-chip-label">{i.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="popover-section style-group-box">
                      <span className="field-caption">Letter script (English &amp; বাংলা)</span>
                      <FontPicker
                        compact
                        value={draft.font}
                        onChange={(font) => pickStyle({ font })}
                      />
                    </div>
                  </div>
                </Popover>
              </div>

              <div className="popover-anchor">
                <button
                  ref={stampTriggerRef}
                  type="button"
                  className={`popover-trigger${openPopover === 'stamp' ? ' open' : ''}`}
                  aria-expanded={openPopover === 'stamp'}
                  onClick={() => setOpenPopover(openPopover === 'stamp' ? null : 'stamp')}
                >
                  <StampSealIcon className="btn-svg-ico btn-ico-sm" />
                  <span>Stamp</span>
                  <ChevronDownIcon className="btn-svg-ico btn-ico-xs" />
                </button>
                <Popover
                  open={openPopover === 'stamp'}
                  onClose={() => setOpenPopover(null)}
                  title="Stamp & wax seal"
                  triggerRef={stampTriggerRef}
                  alwaysPopover
                >
                  <div className="style-popover-stack">
                    <div className="style-live-strip" aria-label="Selected stamp and wax seal preview">
                      <span className="style-live-label">Preview</span>
                      <div className="style-live-marks">
                        <StampSvg stampId={draft.stamp} size={32} />
                        <WaxSealSvg
                          sealId={draft.seal}
                          initials={
                            draft.anonymous
                              ? activeSenderDisplay
                                ? getInitials(activeSenderDisplay)
                                : 'AN'
                              : getInitials(draft.senderName || 'G')
                          }
                          size={30}
                          color={draft.waxColor}
                        />
                      </div>
                    </div>
                    <div className="popover-section style-group-box">
                      <span className="field-caption">Stamp</span>
                      <StampPicker
                        value={draft.stamp}
                        onSelect={(stamp) => pickStyle({ stamp }, 'stamp')}
                      />
                    </div>
                    <div className="popover-section style-group-box">
                      <span className="field-caption">Wax seal emblem</span>
                      <div className="seal-grid">
                        {SEALS.map((se) => (
                          <button
                            key={se.id}
                            type="button"
                            className={`seal-btn${draft.seal === se.id ? ' active' : ''}`}
                            aria-pressed={draft.seal === se.id}
                            onClick={() => pickStyle({ seal: se.id }, 'stamp')}
                          >
                            <WaxSealSvg
                              sealId={se.id}
                              initials={
                                draft.anonymous
                                  ? activeSenderDisplay
                                    ? getInitials(activeSenderDisplay)
                                    : 'AN'
                                  : getInitials(draft.senderName || 'G')
                              }
                              size={28}
                              color={draft.waxColor}
                            />
                            <span className="stamp-caption">{se.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="popover-section style-group-box">
                      <span className="field-caption">Sealing wax color</span>
                      <div className="style-swatch-grid">
                        {WAX_COLORS.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            className={`choice-chip style-chip-preview${draft.waxColor === w.id ? ' active' : ''}`}
                            aria-pressed={draft.waxColor === w.id}
                            onClick={() => pickStyle({ waxColor: w.id }, 'stamp')}
                          >
                            <span
                              className="mini-wax-swatch"
                              style={{ backgroundColor: w.id }}
                              aria-hidden="true"
                            />
                            <span className="style-chip-label">{w.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </Popover>
              </div>

              <MusicPickerPopover
                open={openPopover === 'music'}
                onToggle={() => setOpenPopover(openPopover === 'music' ? null : 'music')}
                onClose={() => setOpenPopover(null)}
                selectedTrack={draft.attachedTrack ?? null}
                onSelectTrack={(track) => onDraftChange({ attachedTrack: track })}
              />
            </div>
            {(canInsertRandomNote || !isBodyEmpty) && (
              <div className="desk-toolbar-utils">
                {canInsertRandomNote && (
                  <button
                    type="button"
                    className="desk-tool-btn"
                    title={
                      selectedFontLang === 'bn'
                        ? 'Insert a random short Bengali postcard note'
                        : 'Insert a random short English postcard note'
                    }
                    onClick={() => {
                      if (!canInsertRandomNote) return;
                      const nextNote = pickRandomDeskNote(
                        promptLang,
                        activeRandomNote?.id ?? null,
                        randomPromptsPool
                      );
                      setActiveRandomNote(nextNote);
                      onDraftChange({ body: nextNote.body });
                    }}
                  >
                    Random
                  </button>
                )}
                {!isBodyEmpty && (
                  <button
                    type="button"
                    className="desk-tool-btn desk-tool-btn--clear"
                    onClick={() => {
                      setActiveRandomNote(null);
                      onDraftChange({ body: '' });
                      bodyEditorRef.current?.focus();
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            )}
          </div>

          {replyLabel && (
            <div id="replyContextBar" className="reply-context-bar visible" role="status">
              <span id="replyContextLabel" className="reply-context-label">{replyLabel}</span>
              <Button
                variant="ghost"
                size="xs"
                id="clearReplyContextBtn"
                className="reply-context-clear-btn"
                onClick={onClearReply}
              >
                Clear
              </Button>
            </div>
          )}

          <div className="letter-sheet-frame">
            {draft.attachedTrack && (
              <LetterGramophoneBar
                track={draft.attachedTrack}
                compact
                attached
                paperStock={draft.paper}
                onRemove={() => onDraftChange({ attachedTrack: null })}
              />
            )}
            <div
              id="letterSheet"
              className={`letter-sheet ${draft.paper} ${draft.frame} ${draft.ink} ${draft.font}`}
            >
              <div className="sheet-corner-ornament tl" aria-hidden="true">
                <CornerFiligreeSvg />
              </div>
              <div className="sheet-corner-ornament tr" aria-hidden="true">
                <CornerFiligreeSvg />
              </div>
              <div className="sheet-corner-ornament bl" aria-hidden="true">
                <CornerFiligreeSvg />
              </div>
              <div className="sheet-corner-ornament br" aria-hidden="true">
                <CornerFiligreeSvg />
              </div>
              <img
                className="letter-watermark-art"
                src="/assets/images/brass-posthorn-crest.webp"
                alt=""
                aria-hidden="true"
              />
              <div className="letter-crease-top" aria-hidden="true" />
              <div className="letter-crease-bottom" aria-hidden="true" />

              <div className="letterhead-crest">
                <span
                  id="letterheadMonogram"
                  className={`letterhead-monogram${monogramIsIndic ? ' letterhead-monogram--indic' : ''}`}
                >
                  {monogram}
                </span>
              </div>

              <div className="letter-dateline">
                <span id="sheetOriginPreview" className="sheet-origin-label">
                  {draft.anonymous
                    ? 'Origin hidden · Anonymous'
                    : `${origin.name}, ${origin.region}`}
                </span>
                <span id="sheetDatePreview" className="sheet-date-label">
                  {todayLabel}
                </span>
              </div>

              <div>
                <label htmlFor="letterSalutation" className="sr-only">
                  Salutation
                </label>
                <input
                  id="letterSalutation"
                  type="text"
                  className="vintage-input salutation-input"
                  value={draft.salutation}
                  onChange={(e) => onDraftChange({ salutation: e.target.value })}
                  placeholder={FONT_MAP[draft.font]?.lang === 'bn' ? 'প্রিয় সুহৃদ,' : 'My Dearest Friend,'}
                />
              </div>

              <div className="letter-body-field">
                <label htmlFor="letterBody" className="sr-only">
                  Correspondence
                </label>
                <div
                  id="letterBody"
                  ref={bodyEditorRef}
                  role="textbox"
                  aria-multiline="true"
                  aria-label="Correspondence"
                  contentEditable
                  suppressContentEditableWarning
                  className="vintage-textarea letter-rich-editor"
                  data-placeholder={
                    FONT_MAP[draft.font]?.lang === 'bn'
                      ? 'এখানে আপনার চিঠি লিখুন...'
                      : 'Write your letter here...'
                  }
                  data-empty={!stripInlineFormat(draft.body) ? 'true' : 'false'}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && stripInlineFormat(draft.body).trim()) {
                      e.preventDefault();
                      setMobilePane('dispatch');
                      return;
                    }
                    const cmd = getFormatCommandFromKeyEvent(e);
                    if (cmd) {
                      e.preventDefault();
                      document.execCommand(cmd, false);
                      const el = bodyEditorRef.current;
                      if (el) {
                        const next = domToInlineMarkup(el);
                        lastSyncedBodyRef.current = next;
                        lastValidBodyHtmlRef.current = el.innerHTML;
                        onDraftChange({ body: next });
                      }
                    }
                  }}
                  onBeforeInput={(e) => {
                    const inputType = (e.nativeEvent as InputEvent).inputType;
                    if (inputType === 'createLink' || inputType === 'insertImage') {
                      e.preventDefault();
                    }
                  }}
                  onPaste={(e) => {
                    e.preventDefault();
                    const plain = e.clipboardData.getData('text/plain');
                    if (!plain) return;
                    document.execCommand('insertText', false, plain);
                  }}
                  onInput={(e) => {
                    const el = e.currentTarget;
                    const next = domToInlineMarkup(el);
                    if (countWords(stripInlineFormat(next)) > MAX_LETTER_WORDS) {
                      el.innerHTML = lastValidBodyHtmlRef.current;
                      return;
                    }
                    lastSyncedBodyRef.current = next;
                    lastValidBodyHtmlRef.current = el.innerHTML;
                    onDraftChange({ body: next });
                  }}
                />
              </div>

              <div className="letter-signoff-block">
                <div className="signoff-right">
                  <label htmlFor="letterClosing" className="sr-only">
                    Closing
                  </label>
                  <input
                    id="letterClosing"
                    type="text"
                    className="vintage-input closing-input"
                    value={draft.closing}
                    onChange={(e) => onDraftChange({ closing: e.target.value })}
                    placeholder={FONT_MAP[draft.font]?.lang === 'bn' ? 'ইতি আপনার,' : 'Yours faithfully,'}
                  />
                  <input
                    id="signaturePreview"
                    type="text"
                    autoComplete="off"
                    maxLength={80}
                    aria-label={draft.anonymous ? 'Pen name signature' : 'Sender signature'}
                    className="vintage-input signature-preview signature-inline-input"
                    value={draft.anonymous ? (draft.anonymousAlias ?? '') : draft.senderName}
                    onChange={(e) =>
                      draft.anonymous
                        ? onDraftChange({ anonymousAlias: e.target.value })
                        : onDraftChange({ senderName: e.target.value })
                    }
                    placeholder={
                      draft.anonymous
                        ? DEFAULT_ANONYMOUS_SENDER_NAME
                        : defaultSignedInSenderName || publicSenderAddress || 'Your name (optional)'
                    }
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="desk-sheet-statusbar">
            <div className="desk-status-meta">
              <span id="draftStatusPill" className="draft-pill">
                {draftPill}
              </span>
              <span className="desk-status-sep" aria-hidden="true">·</span>
              <div className="word-limit-wrap desk-status-words">
                <svg
                  className={`word-limit-ring${wordRingState}${wordCount === 0 ? ' is-empty' : ''}`}
                  viewBox="0 0 18 18"
                  width="16"
                  height="16"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle
                    className="word-limit-ring-track"
                    cx="9"
                    cy="9"
                    r="6.5"
                    strokeWidth="2.2"
                  />
                  <circle
                    id="wordLimitFill"
                    className="word-limit-ring-fill"
                    cx="9"
                    cy="9"
                    r="6.5"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeDasharray={wordRingCircumference.toFixed(2)}
                    strokeDashoffset={wordRingDashOffset.toFixed(2)}
                    transform="rotate(-90 9 9)"
                  />
                </svg>
                <div id="wordCountDisplay" className={`word-count${wordLimitState}`}>
                  {wordCount} / {MAX_LETTER_WORDS} words
                  {wordCount > 0 && (
                    <span className="word-read-time">
                      {` · ~${Math.max(1, Math.ceil(wordCount / 180))} min read`}
                    </span>
                  )}
                </div>
              </div>
            </div>
            {savedDefaultTheme && (
              <div className="desk-status-actions">
                <button
                  type="button"
                  id="useDefaultThemeBtn"
                  className={`desk-default-chip${isUsingDefaultTheme ? ' is-default' : ''}`}
                  aria-pressed={isUsingDefaultTheme}
                  disabled={isUsingDefaultTheme}
                  onClick={() => pickStyle(savedDefaultTheme, 'paper')}
                >
                  {isUsingDefaultTheme ? 'Default style' : 'Use default'}
                </button>
              </div>
            )}
          </div>

          <div className="desk-step1-actions">
            <Button
              id="mobileGoDispatchBtn"
              variant="wax"
              size="lg"
              className="mobile-next-dispatch-btn"
              rightIcon={<ArrowRightIcon className="btn-svg-ico btn-ico-sm" />}
              onClick={() => {
                setDispatchChannel('postal');
                setMobilePane('dispatch');
              }}
            >
              Continue to dispatch
            </Button>
            {canCreateSealedLink && (
              <Button
                id="mobileSealLinkBtn"
                variant="outline"
                size="lg"
                className="desk-seal-link-trigger"
                onClick={() => {
                  setDispatchChannel('sealed_link');
                  setMobilePane('dispatch');
                }}
              >
                Seal link
              </Button>
            )}
          </div>
        </section>

        <aside id="deskDispatchPane" className="side-panel" aria-label="Envelope Addressing and Postal Dispatch">
          <div className="dispatch-stage-grid">
            <div className="dispatch-form-col">
              <div className="postcard-sheet">
            <div className="postcard-header">
              <div className="postcard-title-group">
                <h2 className="postcard-heading">Envelope &amp; dispatch</h2>
              </div>
              <svg className="desk-env-postmark postcard-cancel-art" viewBox="0 0 74 46" fill="none" aria-hidden="true">
                <circle cx="22" cy="23" r="19" stroke="currentColor" strokeWidth="1.2" />
                <circle cx="22" cy="23" r="14.5" stroke="currentColor" strokeWidth="0.7" strokeDasharray="2 1.5" />
                <text
                  x="22"
                  y="19"
                  textAnchor="middle"
                  fontFamily="monospace"
                  fontSize="5.6"
                  fontWeight="700"
                  fill="currentColor"
                >
                  {origin.name.split(' ')[0].slice(0, 8).toUpperCase()}
                </text>
                <text
                  x="22"
                  y="28.5"
                  textAnchor="middle"
                  fontFamily="monospace"
                  fontSize="6.4"
                  fontWeight="700"
                  fill="currentColor"
                >
                  {new Date().getFullYear()}
                </text>
                <path
                  d="M41 13Q49 10 56 13T72 13M42 19Q50 16 57 19T73 19M42 25Q50 22 57 25T73 25M41 31Q49 28 56 31T72 31"
                  stroke="currentColor"
                  strokeWidth="1"
                />
              </svg>
              <div className="postcard-stamp-box" aria-hidden="true">
                <StampSvg stampId={draft.stamp} size={38} />
              </div>
            </div>

            <div
              className="postcard-body dispatch-disclosure-body"
              style={
                {
                  '--dispatch-stamp-tint': getStampById(draft.stamp).color,
                } as React.CSSProperties
              }
            >
              {canCreateSealedLink && (
                <div
                  className="dispatch-channel-tabs"
                  data-active={effectiveChannel}
                  role="tablist"
                  aria-label="Dispatch method"
                  onKeyDown={(e) => {
                    if (
                      e.key !== 'ArrowLeft' &&
                      e.key !== 'ArrowRight' &&
                      e.key !== 'Home' &&
                      e.key !== 'End'
                    ) {
                      return;
                    }
                    e.preventDefault();
                    const nextChannel =
                      e.key === 'Home'
                        ? 'postal'
                        : e.key === 'End'
                          ? 'sealed_link'
                          : effectiveChannel === 'postal'
                            ? 'sealed_link'
                            : 'postal';
                    setDispatchChannel(nextChannel);
                    setDispatchError(null);
                    sealedLink.clearSealedError();
                    if (nextChannel === 'postal') {
                      postalTabRef.current?.focus();
                    } else {
                      sealedTabRef.current?.focus();
                    }
                  }}
                >
                  <button
                    ref={postalTabRef}
                    id="dispatch-tab-postal"
                    type="button"
                    role="tab"
                    aria-selected={effectiveChannel === 'postal'}
                    aria-controls="dispatch-panel-postal"
                    tabIndex={effectiveChannel === 'postal' ? 0 : -1}
                    className={`dispatch-channel-tab${effectiveChannel === 'postal' ? ' is-active' : ''}`}
                    onClick={() => {
                      setDispatchChannel('postal');
                      setDispatchError(null);
                      sealedLink.clearSealedError();
                    }}
                  >
                    <span>Postal Mail</span>
                  </button>
                  <button
                    ref={sealedTabRef}
                    id="dispatch-tab-sealed-link"
                    type="button"
                    role="tab"
                    aria-selected={effectiveChannel === 'sealed_link'}
                    aria-controls="dispatch-panel-sealed-link"
                    tabIndex={effectiveChannel === 'sealed_link' ? 0 : -1}
                    className={`dispatch-channel-tab${effectiveChannel === 'sealed_link' ? ' is-active' : ''}`}
                    onClick={() => {
                      setDispatchChannel('sealed_link');
                      setDispatchError(null);
                      sealedLink.clearSealedError();
                    }}
                  >
                    <span>Sealed Link</span>
                  </button>
                </div>
              )}

              {effectiveChannel === 'sealed_link' ? (
                <SealedLinkFormPanel
                  id="dispatch-panel-sealed-link"
                  labelledBy="dispatch-tab-sealed-link"
                  quota={sealedLink.sealedQuota}
                  quotaLoading={sealedLink.quotaLoading}
                  quotaError={sealedLink.quotaError}
                  onRetryQuota={sealedLink.retryQuota}
                  recipientLabel={sealedLink.sealedRecipientLabel}
                  onRecipientLabelChange={sealedLink.setSealedRecipientLabel}
                  accessMode={sealedLink.sealedAccessMode}
                  onAccessModeChange={sealedLink.setSealedAccessMode}
                  holdEnabled={sealedLink.sealedHoldEnabled}
                  onHoldEnabledChange={sealedLink.setSealedHoldEnabled}
                  unlockLocal={sealedLink.sealedUnlockLocal}
                  onUnlockLocalChange={sealedLink.setSealedUnlockLocal}
                  minUnlockLocal={sealedLink.minUnlockLocal}
                  maxUnlockLocal={sealedLink.maxUnlockLocal}
                  inputFontFamily={(FONT_MAP[draft.font] ?? FONT_MAP['font-literary']).cssFamily}
                  userPoBox={userPoBox}
                />
              ) : (
                <div
                  id="dispatch-panel-postal"
                  className="dispatch-channel-panel-enter"
                  role={canCreateSealedLink ? 'tabpanel' : undefined}
                  aria-labelledby={canCreateSealedLink ? 'dispatch-tab-postal' : undefined}
                >
              <div className="dispatch-section dispatch-section-recipient">
                <div className="postcard-to-header">
                  {isCouponReply ? (
                    <span className="route-party-badge to-badge">To</span>
                  ) : (
                    <label htmlFor="recipientIdentifier" className="route-party-badge to-badge">
                      To
                    </label>
                  )}
                  <div className="postcard-to-actions">
                    {!isCouponReply && (
                      <button
                        type="button"
                        className="icon-btn compact-chip-btn"
                        onClick={async () => {
                          try {
                            const clip = (await navigator.clipboard.readText()).trim();
                            if (clip) onDraftChange({ recipientIdentifier: clip });
                          } catch {}
                        }}
                      >
                        <span>Paste</span>
                      </button>
                    )}
                    {isSignedIn && (
                    <div className="popover-anchor">
                    <button
                      ref={addressTriggerRef}
                      type="button"
                      className={`popover-trigger contacts-popover-trigger${openPopover === 'address' ? ' open' : ''}`}
                      aria-expanded={openPopover === 'address'}
                      onClick={() => {
                        if (hasNativeBottomSheets() && contacts.length > 0) {
                          void openNativePickerSheet({
                            title: 'Contacts',
                            searchPlaceholder: 'Search name, city, or PO Box...',
                            selectedId: draft.recipientIdentifier.trim(),
                            searchable: true,
                            options: contacts.map((c) => ({
                              id: c.poBox,
                              label: c.name,
                              subtitle: `${getCityById(c.city).name} · ${c.poBox}`,
                            })),
                          }).then((pickedPoBox) => {
                            if (!pickedPoBox) return;
                            const chosen = contacts.find((c) => c.poBox === pickedPoBox);
                            if (!chosen) return;
                            autoFilledRecipientNameRef.current = chosen.name;
                            onDraftChange({
                              recipientName: chosen.name,
                              recipientCity: chosen.city,
                              recipientIdentifier: chosen.poBox,
                            });
                            setShowRecipientName(false);
                            setOpenPopover(null);
                            setAddressBookQuery('');
                          });
                          return;
                        }
                        setOpenPopover(openPopover === 'address' ? null : 'address');
                      }}
                    >
                      <span>Contacts</span>
                      <ChevronDownIcon className="btn-svg-ico btn-ico-xs" />
                    </button>
                    <Popover
                      open={openPopover === 'address'}
                      onClose={() => {
                        setOpenPopover(null);
                        setAddressBookQuery('');
                      }}
                      title="Contacts"
                      align="right"
                      triggerRef={addressTriggerRef}
                      alwaysPopover
                      footer={(() => {
                        const rawIdent = draft.recipientIdentifier.trim();
                        const parsedIdent = rawIdent ? parsePostalAddress(rawIdent) : null;
                        const isValidAddr =
                          parsedIdent?.kind === 'po_box' || parsedIdent?.kind === 'postal_email';
                        const normAddr = rawIdent.toLowerCase();
                        const isPendingOut = outgoingPendingAddresses.some(
                          (addr) => addr.trim().toLowerCase() === normAddr
                        );
                        const btnDisabled =
                          !isSignedIn ||
                          !isValidAddr ||
                          isSelfRecipient ||
                          isMutualContact ||
                          isPendingOut;
                        const btnLabel = !isSignedIn
                          ? 'Sign in to add contacts'
                          : isMutualContact
                            ? 'Already a contact'
                            : isPendingOut
                              ? 'Request pending'
                              : '+ Send contact request';
                        return (
                          <button
                            type="button"
                            id="saveCurrentContactBtn"
                            className="icon-btn desk-full-btn"
                            disabled={btnDisabled}
                            title={
                              isMutualContact
                                ? 'Already in your Contacts'
                                : isPendingOut
                                  ? 'Contact request waiting for approval'
                                  : isValidAddr
                                    ? 'Send a contact request to this address'
                                    : 'Enter a valid PO Box code or @dakbaksho.org handle first'
                            }
                            onClick={() => {
                              if (btnDisabled) return;
                              void onRequestContactByAddress(rawIdent);
                              setOpenPopover(null);
                            }}
                          >
                            {btnLabel}
                          </button>
                        );
                      })()}
                    >
                      <div className="ab-popover-body">
                        {contacts.length >= 4 && (
                          <div className="ab-search-sticky">
                            <input
                              type="search"
                              className="panel-input ab-search-input"
                              aria-label="Search contacts"
                              placeholder="Search name, city, or PO Box..."
                              value={addressBookQuery}
                              onChange={(e) => setAddressBookQuery(e.target.value)}
                            />
                          </div>
                        )}
                        <div id="addressBookList" className="address-book-list">
                        {contacts.length === 0 ? (
                          <div className="ab-empty">
                            No contacts yet. Enter a recipient address below and send a contact request.
                          </div>
                        ) : filteredContacts.length === 0 ? (
                          <div className="ab-empty">
                            No matches for &ldquo;{addressBookQuery.trim()}&rdquo;.
                          </div>
                        ) : (
                          filteredContacts.map((c) => {
                            const tone = getContactAvatarTone(`${c.name}-${c.poBox}`);
                            const avatarInitials = getInitials(c.name);
                            return (
                              <button
                                key={`${c.name}-${c.poBox}`}
                                type="button"
                                className="address-book-item"
                                onClick={() => {
                                  autoFilledRecipientNameRef.current = c.name;
                                  onDraftChange({
                                    recipientName: c.name,
                                    recipientCity: c.city,
                                    recipientIdentifier: c.poBox,
                                  });
                                  setShowRecipientName(false);
                                  setOpenPopover(null);
                                  setAddressBookQuery('');
                                }}
                              >
                                <span
                                  className={`ab-avatar tone-${tone}${hasNonAscii(avatarInitials) ? ' is-indic' : ''}`}
                                  aria-hidden="true"
                                >
                                  {avatarInitials}
                                </span>
                                <span className="ab-main">
                                  <span className="ab-name">{c.name}</span>
                                  <span className="ab-meta">
                                    <span>{getCityById(c.city).name}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="ab-code">{c.poBox}</span>
                                  </span>
                                </span>
                                <ArrowRightIcon className="ab-select-arrow btn-svg-ico btn-ico-xs" />
                              </button>
                            );
                          })
                        )}
                        </div>
                      </div>
                    </Popover>
                    </div>
                    )}
                  </div>
                </div>

                <div className="postcard-address-lines">
                  <div>
                    {isCouponReply ? (
                      <div className="anon-notice-box coupon-reply-notice" role="status">
                        <strong>Private reply.</strong> Sender identity stays hidden.
                      </div>
                    ) : (
                      <>
                        <input
                          id="recipientIdentifier"
                          type="text"
                          autoComplete="off"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          className="postcard-line-input"
                          placeholder={`BD-1000-8842A or name@${POSTAL_EMAIL_DOMAIN}`}
                          value={draft.recipientIdentifier}
                          onChange={(e) => onDraftChange({ recipientIdentifier: e.target.value })}
                        />
                        {replyLabel && !draft.recipientIdentifier.trim() && (
                          <div className="addr-resolve-pill tone-warn" role="status">
                            No return address — enter a PO Box or handle to reply.
                          </div>
                        )}
                        {addressStatus.tone !== 'idle' && (
                          <div className={`addr-resolve-pill tone-${addressStatus.tone} addr-status-row`} role="status">
                            <span>
                              {addressStatus.tone === 'ok' && dest
                                ? `${addressStatus.label} · ${dest.name} (${dest.postCode})`
                                : addressStatus.label}
                            </span>
                            {addressStatus.tone === 'err' && !isSelfRecipient && (
                              <button
                                type="button"
                                className="addr-retry-btn"
                                onClick={() => setVerifyNonce((n) => n + 1)}
                              >
                                Retry
                              </button>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {(() => {
                    const recipientNameOpen = showRecipientName;
                    const currentRecipientName = draft.recipientName.trim();
                    return (
                      <div className="dispatch-optional-field">
                        {!recipientNameOpen && (
                          <button
                            type="button"
                            className="dispatch-inline-add-btn"
                            aria-expanded={false}
                            onClick={() => setShowRecipientName(true)}
                          >
                            <span>
                              {currentRecipientName
                                ? `Recipient: ${currentRecipientName} · Edit`
                                : '+ Add recipient name'}
                            </span>
                          </button>
                        )}
                        <div
                          className={`dispatch-collapse${recipientNameOpen ? ' is-open' : ''}`}
                          aria-hidden={!recipientNameOpen}
                        >
                          <div className="dispatch-collapse-inner">
                            <div className="dispatch-optional-field-body">
                              <div className="field-caption-row">
                                <label htmlFor="recipientName" className="field-caption caption-flush">
                                  Recipient name
                                </label>
                                <button
                                  type="button"
                                  className="dispatch-inline-link-btn"
                                  onClick={() => setShowRecipientName(false)}
                                >
                                  Done
                                </button>
                              </div>
                              <input
                                id="recipientName"
                                type="text"
                                autoComplete="off"
                                tabIndex={recipientNameOpen ? 0 : -1}
                                className="postcard-line-input"
                                style={{
                                  fontFamily: (FONT_MAP[draft.font] ?? FONT_MAP['font-literary']).cssFamily,
                                }}
                                value={draft.recipientName}
                                onChange={(e) => {
                                  autoFilledRecipientNameRef.current = null;
                                  onDraftChange({ recipientName: e.target.value });
                                }}
                                placeholder="e.g. Rina Rahman"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {(() => {
                const routeReady = Boolean(
                  dest && transit && (addressStatus.tone === 'ok' || isCouponReply || Boolean(draft.replyToId))
                );
                return (
                  <div
                    className={`dispatch-collapse dispatch-route-reveal${routeReady ? ' is-open' : ''}`}
                    aria-hidden={!routeReady}
                  >
                    <div className="dispatch-collapse-inner">
                      {dest && transit && (
                        <div className="dispatch-section dispatch-section-route" aria-live="polite">
                          <div className="dispatch-route-summary-bar">
                            <div className="dispatch-route-summary-copy">
                              <div className="dispatch-route-summary-main">
                                <span>{draft.anonymous ? 'Origin hidden' : origin.name.split(' (')[0]}</span>
                                <span className="dispatch-route-arrow" aria-hidden="true"> → </span>
                                <span>{dest.name.split(' (')[0]}</span>
                                <span className="dispatch-route-dot" aria-hidden="true"> · </span>
                                <span>{formatDurationMinutes(transit.totalMinutes)}</span>
                              </div>
                              <div className="dispatch-route-summary-meta">
                                <span>{transit.carrier}</span>
                                <span aria-hidden="true">·</span>
                                <span>{transit.postage}</span>
                                <span className="postage-paid-chip">Paid</span>
                                {useExpress && <span className="dispatch-tag dispatch-tag-nowrap is-express">Express</span>}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="dispatch-disclosure-btn"
                              aria-expanded={showPostalDetails}
                              tabIndex={routeReady ? 0 : -1}
                              onClick={() => setShowPostalDetails((v) => !v)}
                            >
                              <ClockIcon className="btn-svg-ico btn-ico-xs" />
                              <span>{showPostalDetails ? 'Hide' : 'Details'}</span>
                              <ChevronDownIcon
                                className={`btn-svg-ico btn-ico-xs dispatch-disclosure-chevron${showPostalDetails ? ' is-open' : ''}`}
                              />
                            </button>
                          </div>

                          {canUseExpress && expressPreview && standardTransit && (
                            <label className={`express-toggle-row dispatch-express-flat${useExpress ? ' active' : ''}`}>
                              <div className="express-toggle-copy">
                                <span className="express-toggle-title">Express delivery · Contacts only</span>
                                <span className="express-toggle-desc">
                                  Arrives in {formatDurationMinutes(expressPreview.totalMinutes)} instead of{' '}
                                  {formatDurationMinutes(standardTransit.totalMinutes)}
                                </span>
                              </div>
                              <input
                                type="checkbox"
                                className="vintage-switch"
                                checked={useExpress}
                                tabIndex={routeReady ? 0 : -1}
                                onChange={(e) => onDraftChange({ expressDelivery: e.target.checked })}
                              />
                            </label>
                          )}

                          <div
                            className={`dispatch-collapse${showPostalDetails ? ' is-open' : ''}`}
                            aria-hidden={!showPostalDetails}
                          >
                            <div className="dispatch-collapse-inner">
                              <div className="dispatch-route-ledger">
                                <div className="dispatch-ledger-head">
                                  <span className="field-caption-inline">
                                    <span className="field-caption caption-flush">Postal Estimate</span>
                                    <InfoTip
                                      align="left"
                                      label="How postage is calculated"
                                      text="Transit time, carrier, and tariff are calculated from great-circle distance using classic postal routes."
                                    />
                                  </span>
                                  <span className={`dispatch-tag dispatch-tag-nowrap${useExpress ? ' is-express' : ''}`}>
                                    {useExpress ? 'Express' : 'Auto'}
                                  </span>
                                </div>
                                <div className="dispatch-row">
                                  <span className="dispatch-label">Route</span>
                                  <span className="dispatch-value">
                                    <span id="routeStripFromCity">
                                      {draft.anonymous ? 'Origin hidden' : `${origin.name.split(' (')[0]} (${origin.postCode})`}
                                    </span>
                                    {' → '}
                                    <span id="routeStripToCity">
                                      {`${dest.name.split(' (')[0]} (${dest.postCode})`}
                                    </span>
                                  </span>
                                </div>
                                <div className="dispatch-row">
                                  <span className="dispatch-label">Distance</span>
                                  <span id="calcDistance" className="dispatch-value">
                                    {draft.anonymous
                                      ? 'Private Route'
                                      : `${transit.distanceKm.toLocaleString()} km (${transit.leagues} leagues)`}
                                  </span>
                                </div>
                                <div className="dispatch-row">
                                  <span className="dispatch-label">Carrier</span>
                                  <span id="calcCarrier" className="dispatch-value">
                                    {transit.carrier}
                                  </span>
                                </div>
                                <div className="dispatch-row">
                                  <span className="dispatch-label">Transit &amp; Arrival</span>
                                  <span id="calcArrival" className="dispatch-value">
                                    {`${formatDurationMinutes(transit.totalMinutes)} · ${arrivalLabel}`}
                                  </span>
                                </div>
                                <div className="dispatch-row">
                                  <span className="dispatch-label">Postage</span>
                                  <span className="dispatch-value">
                                    <span id="calcPostage">{transit.postage}</span>
                                    <span className="postage-paid-chip">Paid</span>
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  id="previewOnAtlasBtn"
                                  className="icon-btn desk-full-btn preview-atlas-btn"
                                  disabled={draft.anonymous || isHiddenCouponDestination}
                                  tabIndex={routeReady && showPostalDetails ? 0 : -1}
                                  onClick={onPreviewAtlas}
                                >
                                  <AtlasIcon className="btn-svg-ico btn-ico-sm" />
                                  <span>
                                    {draft.anonymous
                                      ? 'Route Atlas unavailable for anonymous mail'
                                      : isHiddenCouponDestination
                                        ? 'Route Atlas unavailable for hidden-city mail'
                                        : 'Preview on Route Atlas'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const senderExpanded = showSenderDetails;
                const senderSummary = draft.anonymous
                  ? draft.anonymousAlias?.trim()
                    ? `${draft.anonymousAlias.trim()} · Origin hidden`
                    : 'Anonymous · Origin hidden'
                  : [
                      activeSenderDisplay || null,
                      `${origin.name.split(' (')[0]} (${origin.postCode})`,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                return (
                  <div className="dispatch-section dispatch-section-sender">
                    <div className="dispatch-sender-bar">
                      <div className="dispatch-sender-bar-main">
                        <span className="route-party-badge">From</span>
                        <span className="dispatch-sender-summary" title={senderSummary}>
                          {senderSummary}
                        </span>
                      </div>
                      <div className="dispatch-sender-bar-actions">
                        <label className="dispatch-anon-inline-toggle">
                          <input
                            type="checkbox"
                            className="vintage-checkbox"
                            checked={draft.anonymous}
                            onChange={(e) => onDraftChange({ anonymous: e.target.checked })}
                          />
                          <span>{isSignedIn ? 'Anonymous' : 'Hide city'}</span>
                        </label>
                        <button
                          type="button"
                          className="dispatch-disclosure-btn"
                          aria-expanded={senderExpanded}
                          onClick={() => setShowSenderDetails((v) => !v)}
                        >
                          <span>{senderExpanded ? 'Done' : 'Edit'}</span>
                          <ChevronDownIcon
                            className={`btn-svg-ico btn-ico-xs dispatch-disclosure-chevron${senderExpanded ? ' is-open' : ''}`}
                          />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      aria-hidden="true"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                      className="sr-honeypot"
                    />

                    <div
                      className={`dispatch-collapse${senderExpanded ? ' is-open' : ''}`}
                      aria-hidden={!senderExpanded}
                    >
                      <div className="dispatch-collapse-inner">
                        <div className="dispatch-sender-drawer">
                          <div className="desk-anonymous-row dispatch-anon-info-row">
                            <span className="field-caption caption-flush">Sender &amp; privacy details</span>
                            <InfoTip
                              align="right"
                              label="About anonymous mail"
                              text={
                                isSignedIn
                                  ? `Hides your name, @${POSTAL_EMAIL_DOMAIN} handle, and PO Box. Replies still arrive privately in your Letterbox.`
                                  : 'Hides your name and origin. After posting, you will receive a private link to check for replies.'
                              }
                            />
                          </div>
                          <div className={`postcard-sender-fields${draft.anonymous ? '' : ' is-single'}`}>
                            {draft.anonymous ? (
                              <>
                                <div>
                                  <label htmlFor="senderName" className="field-caption">
                                    Pen Name (Optional)
                                  </label>
                                  <input
                                    id="senderName"
                                    type="text"
                                    autoComplete="off"
                                    tabIndex={senderExpanded ? 0 : -1}
                                    className="postcard-line-input"
                                    style={{
                                      fontFamily: (FONT_MAP[draft.font] ?? FONT_MAP['font-literary']).cssFamily,
                                    }}
                                    value={draft.anonymousAlias ?? ''}
                                    onChange={(e) => onDraftChange({ anonymousAlias: e.target.value })}
                                    placeholder="Optional alias"
                                  />
                                </div>
                                <div>
                                  <div className="anon-origin-sealed-box" role="status">
                                    <div className="anon-origin-sealed-head">
                                      <span className="field-caption caption-flush">
                                        Origin post office
                                      </span>
                                      <span className="anon-origin-sealed-tag">Hidden</span>
                                    </div>
                                    <div className="anon-origin-sealed-title">Origin hidden</div>
                                    <p className="anon-origin-sealed-desc">
                                      Hidden from the recipient and envelope. Used only to estimate transit time.
                                    </p>
                                  </div>
                                </div>
                              </>
                            ) : (
                              <div>
                                <LocationPostOfficeField
                                  label="Origin Post Office"
                                  cityId={draft.senderCity}
                                  location={postalLocation}
                                  onManualSelect={(cityId) => onDraftChange({ senderCity: cityId })}
                                  compact
                                />
                              </div>
                            )}
                          </div>
                          {isSignedIn && publicSenderAddress && !draft.anonymous && (
                            <div className="addr-resolve-pill tone-ok desk-top-gap">
                              From: {publicSenderAddress}
                            </div>
                          )}
                          {!isSignedIn && (
                            <div className="guest-desk-coupon-note" role="note">
                              No account needed · After posting, you will get a private link saved on this device to track delivery and read replies.
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
                </div>
              )}
            </div>
          </div>
            </div>

            <div className="dispatch-preview-col">
              {effectiveChannel === 'sealed_link' ? (
                <SealedLinkPreviewCard
                  draft={draft}
                  senderDisplayName={draft.senderName.trim() || userName || publicSenderAddress}
                  senderPoBox={userPoBox}
                  originCityName={origin.name}
                  sealInitials={previewSealInitials}
                  recipientLabel={sealedLink.sealedRecipientLabel}
                  accessMode={sealedLink.sealedAccessMode}
                  holdEnabled={sealedLink.sealedHoldEnabled}
                  unlockLocal={sealedLink.sealedUnlockLocal}
                />
              ) : (
              <div className="dispatch-preview-wrap dispatch-channel-panel-enter">
                <div className="dispatch-preview-caption">
                  <span>Preview</span>
                  {(useExpress || draft.anonymous) && (
                    <span className={`dispatch-preview-badge${useExpress ? ' is-express' : ''}`}>
                      {useExpress ? 'Express' : 'Anonymous'}
                    </span>
                  )}
                </div>

                <article
                  className={`desk-postcard-preview postcard-card pc-ref-layout pc-theme-${previewTheme.id} pc-paper-${draft.paper} pc-ink-${draft.ink}`}
                  style={
                    {
                      '--letter-font': (FONT_MAP[draft.font] ?? FONT_MAP['font-literary']).cssFamily,
                      '--pc-ink-color': INK_MAP[draft.ink]?.hex ?? '#2B1F17',
                      '--pc-wax-color': draft.waxColor || '#8C2D23',
                    } as React.CSSProperties
                  }
                  aria-label="Live envelope preview"
                  data-pc-theme={previewTheme.id}
                  data-pc-paper={draft.paper}
                  data-pc-ink={draft.ink}
                >
                  <div className="pc-ref-top">
                    <div id="previewSealSlot" className="pc-ref-seal">
                      <WaxSealSvg
                        sealId={draft.seal}
                        initials={previewSealInitials}
                        size={44}
                        color={draft.waxColor}
                      />
                    </div>

                    <div className="pc-ref-title-block">
                      <div className="pc-ref-title">POST CARD</div>
                      <div className="pc-ref-subtitle">
                        {useExpress
                          ? 'Express dispatch on its way today.'
                          : draft.anonymous
                            ? 'A sealed note sent with origin hidden.'
                            : 'Sending mail your way on this lovely day.'}
                      </div>
                    </div>

                    <div className="pc-ref-postage">
                      <div className="postmark-circle pc-postmark pc-ref-postmark">
                        <span id="postmarkCityLabel">
                          {draft.anonymous ? 'PRIVATE' : origin.name.split(' ')[0]}
                        </span>
                        <span>{previewShortDate}</span>
                      </div>
                      <div id="previewStampSlot" className="pc-ref-stamp-main">
                        <StampSvg stampId={draft.stamp} size={36} />
                      </div>
                      <div className="pc-ref-waves" aria-hidden="true">
                        <PostcardCancelWaves />
                      </div>
                    </div>
                  </div>

                  <div className="pc-ref-body">
                    <div className="pc-ref-address-col">
                      <div className="pc-ref-section-label">ADDRESS</div>

                      <div className="pc-ref-field">
                        <span className="pc-ref-field-key">To:</span>
                        <span
                          id="previewToName"
                          className={`pc-ref-field-val${
                            draft.recipientName && hasNonAscii(draft.recipientName) ? ' is-indic' : ''
                          }`}
                        >
                          {draft.recipientName.trim() || draft.recipientIdentifier.trim() || 'Recipient'}
                        </span>
                      </div>

                      <div className="pc-ref-field">
                        <span className="pc-ref-field-key">From:</span>
                        <span
                          id="previewReturnName"
                          className={`pc-ref-field-val${hasNonAscii(previewSenderText) ? ' is-indic' : ''}`}
                        >
                          {previewSenderText}
                        </span>
                      </div>

                      <div className="pc-ref-field">
                        <span className="pc-ref-field-key">Date:</span>
                        <span className="pc-ref-field-val is-date">{previewSlashDate}</span>
                      </div>

                      {dest && (
                        <div id="previewToCity" className="pc-ref-meta-line">
                          {dest.name} · {dest.postCode}
                        </div>
                      )}
                      {transit && (
                        <div id="previewReturnCity" className="pc-ref-meta-line is-muted">
                          {transit.carrier} · {transit.postage}
                        </div>
                      )}
                    </div>

                    <div className="pc-ref-message-col">
                      <div className={`pc-ref-salutation${hasNonAscii(previewSalutation) ? ' is-indic' : ''}`}>
                        {previewSalutation}
                      </div>
                      <p className={`pc-ref-message-text${hasNonAscii(previewBodySnippet) ? ' is-indic' : ''}`}>
                        {previewBodySnippet}
                      </p>
                      <svg
                        className="pc-ref-flourish"
                        viewBox="0 0 180 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M6 12C48 7 122 5 168 6C116 11 58 14 26 16C76 16 132 14 174 13"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity="0.72"
                        />
                      </svg>
                    </div>
                  </div>

                  <div className="pc-ref-footer">
                    <span className="pc-ref-carrier-tag" id="previewCarrierTag">
                      {useExpress ? 'EXPRESS' : draft.anonymous ? 'ANONYMOUS' : previewRubberLabel}
                    </span>
                    {draft.attachedTrack && (
                      <div
                        className="pc-ref-song-badge"
                        title={`Attached music: ${draft.attachedTrack.title} — ${draft.attachedTrack.artist}`}
                      >
                        <span className="pc-ref-song-note" aria-hidden="true">♪</span>
                        <span className="pc-ref-song-title">
                          {draft.attachedTrack.title}
                        </span>
                      </div>
                    )}
                  </div>
                </article>
              </div>
              )}

              <div className="dispatch-actions-stack">
                {(effectiveChannel === 'sealed_link' ? sealedLink.sealedError : dispatchError) ? (
                  <div className="addr-resolve-pill tone-err dispatch-error-pill" role="alert">
                    {effectiveChannel === 'sealed_link' ? sealedLink.sealedError : dispatchError}
                  </div>
                ) : effectiveChannel === 'sealed_link' ? null : (
                  <div className="dispatch-ready-line">
                    {dest && transit
                      ? `${draft.anonymous ? 'Origin hidden' : origin.name.split(' (')[0]} → ${dest.name.split(' (')[0]} · ${formatDurationMinutes(transit.totalMinutes)}`
                      : 'Enter a verified recipient address to post'}
                  </div>
                )}

                {effectiveChannel === 'sealed_link' ? (
                  <Button
                    id="createSealedLinkBtn"
                    variant="wax"
                    size="lg"
                    fullWidth
                    className="primary-dispatch-btn"
                    loading={sealedLink.sealedSubmitting}
                    loadingText="Sealing link..."
                    disabled={!sealedLink.sealedQuota?.canCreate}
                    leftIcon={<SealLinkIcon className="btn-svg-ico btn-ico-sm" />}
                    onClick={() => {
                      void sealedLink.handleCreateSealedLink();
                    }}
                  >
                    {sealedLink.quotaError
                      ? 'Quota unavailable'
                      : !sealedLink.sealedQuota
                        ? 'Checking quota...'
                        : !sealedLink.sealedQuota.canCreate
                          ? 'Sealed link limit reached'
                          : 'Seal & create link'}
                  </Button>
                ) : (
                  <Button
                    id="dispatchBtn"
                    variant="wax"
                    size="lg"
                    fullWidth
                    className="primary-dispatch-btn"
                    loading={submitting}
                    loadingText="Sealing & posting..."
                    leftIcon={<StampSealIcon className="btn-svg-ico btn-ico-sm" />}
                    onClick={() => {
                      void handleDispatch();
                    }}
                  >
                    Fold, seal &amp; dispatch
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                    fullWidth
                  className="dispatch-back-btn"
                  leftIcon={<ArrowLeftIcon className="btn-svg-ico btn-ico-sm" />}
                  onClick={() => setMobilePane('write')}
                >
                  Back to letter
                </Button>
                {!isSignedIn && (
                  <TurnstileWidget
                    siteKey={turnstileSiteKey}
                    onToken={setTurnstileToken}
                    resetKey={turnstileResetKey}
                  />
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>

      <SealedLinkResultModal
        result={sealedLink.sealedResult}
        recipientLabel={sealedLink.sealedResultRecipientLabel}
        onClose={sealedLink.clearSealedResult}
        onOpenSharedLinks={onOpenSharedLinks}
      />

      <DeskWalkthrough
        open={walkthroughOpen}
        canCreateSealedLink={canCreateSealedLink}
        onPaneChange={setMobilePane}
        onClose={() => setWalkthroughOpen(false)}
      />
    </main>
  );
});
