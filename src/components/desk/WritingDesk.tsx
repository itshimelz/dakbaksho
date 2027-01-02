'use client';

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import '@/app/styles/desk-clarity.css';
import '@/app/styles/guest-coupon.css';
import { DESK_WALKTHROUGH_STORAGE_KEY } from '@/lib/constants/walkthrough';

const DeskWalkthrough = dynamic(
  () => import('@/components/desk/DeskWalkthrough').then((mod) => mod.DeskWalkthrough),
  { ssr: false }
);

function hasSeenDeskWalkthrough(): boolean {
  try {
    return window.localStorage.getItem(DESK_WALKTHROUGH_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}
import { DeskToolbar } from '@/components/desk/DeskToolbar';
import { DeskPaperSheet } from '@/components/desk/DeskPaperSheet';
import { DeskRecipientForm } from '@/components/desk/DeskRecipientForm';
import { DeskPostcardPreview } from '@/components/desk/DeskPostcardPreview';
import { getCityById } from '@/lib/constants/cities';
import { solveBotChallenge } from '@/lib/security/bot-shield-client';
import {
  FONT_MAP,
  isSameStationeryTheme,
  MAX_LETTER_WORDS,
  type StationeryTheme,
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
import { stripInlineFormat } from '@/lib/postal/inline-format';
import { pickPostcardVariant, POSTCARD_THEMES } from '@/lib/postal/postcard-variants';
import { getDefaultPostcardNote, pickRandomPostcardNote } from '@/lib/postal/postcard-notes';
import { pickRandomPostcardNote as pickRandomDeskNote } from '@/lib/constants/random-notes';
import { usePostalPrompts } from '@/lib/queries/use-postal-prompts';
import type { RandomNoteLanguage, RandomPostcardNote } from '@/types/random-notes';
import { useSealedLinkDispatch } from '@/components/desk/sealed-link/useSealedLinkDispatch';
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
import type { AttachedMusicTrack, LetterRecord, NameVisibility } from '@/types/postal';

const SealedLinkResultModal = dynamic(
  () =>
    import('@/components/desk/sealed-link/SealedLinkResultModal').then(
      (m) => m.SealedLinkResultModal
    ),
  { ssr: false }
);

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
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const savedDefaultThemeRef = useRef(savedDefaultTheme);
  savedDefaultThemeRef.current = savedDefaultTheme;
  const verifiedAddressRef = useRef(verifiedAddress);
  verifiedAddressRef.current = verifiedAddress;
  const lastRetryNonceRef = useRef<number>(0);
  const bodyEditorRef = useRef<HTMLDivElement | null>(null);
  const lastSyncedBodyRef = useRef<string | null>(null);
  const lastValidBodyHtmlRef = useRef<string>('');

  const wordCount = useMemo(() => countWords(stripInlineFormat(draft.body)), [draft.body]);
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
  const promptLang: RandomNoteLanguage = selectedFontLang === 'bn' ? 'bn' : 'en';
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

  const deferredBody = useDeferredValue(draft.body);
  const previewBodySnippet = useMemo(() => {
    const plain = stripInlineFormat(deferredBody).replace(/\s+/g, ' ').trim();
    if (!plain) {
      return fallbackPostcardNote;
    }
    return plain.length > 170 ? `${plain.slice(0, 167).trimEnd()}…` : plain;
  }, [deferredBody, fallbackPostcardNote]);
  const previewSalutation = draft.salutation.trim()
    ? draft.salutation.trim()
    : selectedFontLang === 'bn'
      ? draft.recipientName.trim()
        ? `প্রিয় ${draft.recipientName.trim()},`
        : 'প্রিয় সুহৃদ,'
      : draft.recipientName.trim()
        ? `Dear ${draft.recipientName.trim()},`
        : 'Dear Correspondent,';
  const toolbarSealInitials = draft.anonymous
    ? activeSenderDisplay
      ? getInitials(activeSenderDisplay)
      : 'AN'
    : getInitials(draft.senderName || 'G');
  const previewSealInitials = draft.anonymous
    ? activeSenderDisplay
      ? getInitials(activeSenderDisplay)
      : 'AN'
    : getInitials(activeSenderDisplay || 'G');
  const todayLabel = useMemo(() => format1886Date(Date.now()), []);
  const arrivalLabel = useMemo(() => {
    if (!transit) return '';
    const targetMs = Date.now() + transit.durationMs;
    const d = new Date(targetMs);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${format1886Date(targetMs)} · ${hh}:${mm}`;
  }, [transit]);

  const outgoingPendingKey = outgoingPendingAddresses.join('\n');
  const stableOutgoingPendingAddresses = useMemo(
    () => (outgoingPendingKey ? outgoingPendingKey.split('\n') : []),
    [outgoingPendingKey]
  );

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

  const pickStyle = useCallback(
    (patch: Partial<DeskDraft>, sound: 'paper' | 'stamp' = 'paper') => {
      onDraftChangeRef.current(patch);
      playVintageSound(sound, soundEnabledRef.current);
    },
    []
  );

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
              { salutation: effectiveSalutation, body: draft.body, closing: effectiveClosing },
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

  const dispatchRef = useRef(handleDispatch);
  dispatchRef.current = handleDispatch;
  const createSealedLinkRef = useRef(sealedLink.handleCreateSealedLink);
  createSealedLinkRef.current = sealedLink.handleCreateSealedLink;

  const handleDispatchClick = useCallback(() => {
    void dispatchRef.current();
  }, []);

  const handleCreateSealedLinkClick = useCallback(() => {
    void createSealedLinkRef.current();
  }, []);

  const handleToggleToolbarPopover = useCallback((target: 'stationery' | 'stamp' | 'music') => {
    setOpenPopover((prev) => (prev === target ? null : target));
  }, []);

  const handleToggleAddressPopover = useCallback(() => {
    setOpenPopover((prev) => (prev === 'address' ? null : 'address'));
  }, []);

  const handleClosePopover = useCallback(() => {
    setOpenPopover(null);
  }, []);

  const handleSelectTrack = useCallback((track: AttachedMusicTrack | null) => {
    onDraftChangeRef.current({ attachedTrack: track });
  }, []);

  const handleRemoveTrack = useCallback(() => {
    onDraftChangeRef.current({ attachedTrack: null });
  }, []);

  const randomNoteStateRef = useRef({
    canInsertRandomNote,
    promptLang,
    activeRandomNoteId: activeRandomNote?.id ?? null,
    randomPromptsPool,
  });
  randomNoteStateRef.current = {
    canInsertRandomNote,
    promptLang,
    activeRandomNoteId: activeRandomNote?.id ?? null,
    randomPromptsPool,
  };

  const handleInsertRandomNote = useCallback(() => {
    const {
      canInsertRandomNote: canInsert,
      promptLang: lang,
      activeRandomNoteId,
      randomPromptsPool: pool,
    } = randomNoteStateRef.current;
    if (!canInsert) return;
    const nextNote = pickRandomDeskNote(lang, activeRandomNoteId, pool);
    setActiveRandomNote(nextNote);
    onDraftChangeRef.current({ body: nextNote.body });
  }, []);

  const handleClearBody = useCallback(() => {
    setActiveRandomNote(null);
    onDraftChangeRef.current({ body: '' });
    bodyEditorRef.current?.focus();
  }, []);

  const handleSalutationChange = useCallback((value: string) => {
    onDraftChangeRef.current({ salutation: value });
  }, []);

  const handleBodyChange = useCallback((value: string) => {
    onDraftChangeRef.current({ body: value });
  }, []);

  const handleClosingChange = useCallback((value: string) => {
    onDraftChangeRef.current({ closing: value });
  }, []);

  const draftAnonymousRef = useRef(draft.anonymous);
  draftAnonymousRef.current = draft.anonymous;

  const handleSenderSignatureChange = useCallback((value: string) => {
    if (draftAnonymousRef.current) {
      onDraftChangeRef.current({ anonymousAlias: value });
    } else {
      onDraftChangeRef.current({ senderName: value });
    }
  }, []);

  const handleApplyDefaultTheme = useCallback(() => {
    if (savedDefaultThemeRef.current) {
      pickStyle(savedDefaultThemeRef.current, 'paper');
    }
  }, [pickStyle]);

  const handleContinuePostal = useCallback(() => {
    setDispatchChannel('postal');
    setMobilePane('dispatch');
  }, []);

  const handleContinueSealedLink = useCallback(() => {
    setDispatchChannel('sealed_link');
    setMobilePane('dispatch');
  }, []);

  const handleCtrlEnterDispatch = useCallback(() => {
    setMobilePane('dispatch');
  }, []);

  const handleBackToWrite = useCallback(() => {
    setMobilePane('write');
  }, []);

  const clearSealedError = sealedLink.clearSealedError;
  const handleSelectChannel = useCallback(
    (channel: 'postal' | 'sealed_link') => {
      setDispatchChannel(channel);
      setDispatchError(null);
      clearSealedError();
    },
    [clearSealedError]
  );

  const handleRetryVerify = useCallback(() => {
    setVerifyNonce((n) => n + 1);
  }, []);

  const handleSelectContact = useCallback((contact: DeskContact) => {
    autoFilledRecipientNameRef.current = contact.name;
    onDraftChangeRef.current({
      recipientName: contact.name,
      recipientCity: contact.city,
      recipientIdentifier: contact.poBox,
    });
  }, []);

  const handleRecipientIdentifierChange = useCallback((value: string) => {
    onDraftChangeRef.current({ recipientIdentifier: value });
  }, []);

  const handleRecipientNameChange = useCallback((value: string) => {
    autoFilledRecipientNameRef.current = null;
    onDraftChangeRef.current({ recipientName: value });
  }, []);

  const handleExpressDeliveryChange = useCallback((checked: boolean) => {
    onDraftChangeRef.current({ expressDelivery: checked });
  }, []);

  const handleAnonymousChange = useCallback((checked: boolean) => {
    onDraftChangeRef.current({ anonymous: checked });
  }, []);

  const handleAnonymousAliasChange = useCallback((value: string) => {
    onDraftChangeRef.current({ anonymousAlias: value });
  }, []);

  const handleSenderCityChange = useCallback((cityId: string) => {
    onDraftChangeRef.current({ senderCity: cityId });
  }, []);

  const handleCloseWalkthrough = useCallback(() => {
    setWalkthroughOpen(false);
  }, []);

  const toolbarOpenPopover =
    openPopover === 'stationery' || openPopover === 'stamp' || openPopover === 'music'
      ? openPopover
      : null;

  const destCityLabel = dest ? `${dest.name} · ${dest.postCode}` : null;
  const transitMetaLabel = transit ? `${transit.carrier} · ${transit.postage}` : null;
  const readyLineText =
    dest && transit
      ? `${draft.anonymous ? 'Origin hidden' : origin.name.split(' (')[0]} → ${dest.name.split(' (')[0]} · ${formatDurationMinutes(transit.totalMinutes)}`
      : 'Enter a verified recipient address to post';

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
          <DeskToolbar
            paper={draft.paper}
            frame={draft.frame}
            ink={draft.ink}
            font={draft.font}
            stamp={draft.stamp}
            seal={draft.seal}
            waxColor={draft.waxColor}
            attachedTrack={draft.attachedTrack ?? null}
            sealInitials={toolbarSealInitials}
            openPopover={toolbarOpenPopover}
            canInsertRandomNote={canInsertRandomNote}
            isBodyEmpty={isBodyEmpty}
            selectedFontLang={selectedFontLang}
            onTogglePopover={handleToggleToolbarPopover}
            onClosePopover={handleClosePopover}
            onPickStyle={pickStyle}
            onSelectTrack={handleSelectTrack}
            onInsertRandomNote={handleInsertRandomNote}
            onClearBody={handleClearBody}
          />

          <DeskPaperSheet
            replyLabel={replyLabel}
            onClearReply={onClearReply}
            paper={draft.paper}
            frame={draft.frame}
            ink={draft.ink}
            font={draft.font}
            attachedTrack={draft.attachedTrack ?? null}
            onRemoveTrack={handleRemoveTrack}
            monogram={monogram}
            monogramIsIndic={monogramIsIndic}
            anonymous={draft.anonymous}
            originLabel={
              draft.anonymous
                ? 'Origin hidden · Anonymous'
                : `${origin.name}, ${origin.region}`
            }
            todayLabel={todayLabel}
            salutation={draft.salutation}
            body={draft.body}
            closing={draft.closing}
            senderSignatureValue={
              draft.anonymous ? (draft.anonymousAlias ?? '') : draft.senderName
            }
            senderSignaturePlaceholder={
              defaultSignedInSenderName || publicSenderAddress || 'Your name (optional)'
            }
            onSalutationChange={handleSalutationChange}
            onBodyChange={handleBodyChange}
            onClosingChange={handleClosingChange}
            onSenderSignatureChange={handleSenderSignatureChange}
            bodyEditorRef={bodyEditorRef}
            lastSyncedBodyRef={lastSyncedBodyRef}
            lastValidBodyHtmlRef={lastValidBodyHtmlRef}
            draftPill={draftPill}
            wordCount={wordCount}
            hasSavedDefaultTheme={Boolean(savedDefaultTheme)}
            isUsingDefaultTheme={isUsingDefaultTheme}
            onApplyDefaultTheme={handleApplyDefaultTheme}
            canInsertRandomNote={canInsertRandomNote}
            isBodyEmpty={isBodyEmpty}
            selectedFontLang={selectedFontLang}
            onInsertRandomNote={handleInsertRandomNote}
            onClearBody={handleClearBody}
            canCreateSealedLink={canCreateSealedLink}
            onContinuePostal={handleContinuePostal}
            onContinueSealedLink={handleContinueSealedLink}
            onCtrlEnterDispatch={handleCtrlEnterDispatch}
          />
        </section>

        <aside id="deskDispatchPane" className="side-panel" aria-label="Envelope Addressing and Postal Dispatch">
          <div className="dispatch-stage-grid">
            <DeskRecipientForm
              stamp={draft.stamp}
              font={draft.font}
              origin={origin}
              dest={dest}
              transit={transit}
              standardTransit={standardTransit}
              expressPreview={expressPreview}
              arrivalLabel={arrivalLabel}
              canUseExpress={canUseExpress}
              useExpress={useExpress}
              isCouponReply={isCouponReply}
              isHiddenCouponDestination={isHiddenCouponDestination}
              hasReplyToId={Boolean(draft.replyToId)}
              replyLabel={replyLabel}
              isSignedIn={isSignedIn}
              userPoBox={userPoBox}
              publicSenderAddress={publicSenderAddress}
              activeSenderDisplay={activeSenderDisplay}
              canCreateSealedLink={canCreateSealedLink}
              effectiveChannel={effectiveChannel}
              onSelectChannel={handleSelectChannel}
              contacts={contacts}
              outgoingPendingAddresses={stableOutgoingPendingAddresses}
              recipientIdentifier={draft.recipientIdentifier}
              recipientName={draft.recipientName}
              anonymous={draft.anonymous}
              anonymousAlias={draft.anonymousAlias ?? ''}
              senderCity={draft.senderCity}
              isSelfRecipient={isSelfRecipient}
              isMutualContact={isMutualContact}
              addressStatus={addressStatus}
              onRetryVerify={handleRetryVerify}
              openAddressPopover={openPopover === 'address'}
              onToggleAddressPopover={handleToggleAddressPopover}
              onCloseAddressPopover={handleClosePopover}
              onRequestContactByAddress={onRequestContactByAddress}
              onSelectContact={handleSelectContact}
              onRecipientIdentifierChange={handleRecipientIdentifierChange}
              onRecipientNameChange={handleRecipientNameChange}
              onExpressDeliveryChange={handleExpressDeliveryChange}
              onAnonymousChange={handleAnonymousChange}
              onAnonymousAliasChange={handleAnonymousAliasChange}
              onSenderCityChange={handleSenderCityChange}
              onPreviewAtlas={onPreviewAtlas}
              postalLocation={postalLocation}
              honeypot={honeypot}
              onHoneypotChange={setHoneypot}
              sealedQuota={sealedLink.sealedQuota}
              quotaLoading={sealedLink.quotaLoading}
              quotaError={sealedLink.quotaError}
              onRetryQuota={sealedLink.retryQuota}
              sealedRecipientLabel={sealedLink.sealedRecipientLabel}
              onSealedRecipientLabelChange={sealedLink.setSealedRecipientLabel}
              sealedAccessMode={sealedLink.sealedAccessMode}
              onSealedAccessModeChange={sealedLink.setSealedAccessMode}
              sealedHoldEnabled={sealedLink.sealedHoldEnabled}
              onSealedHoldEnabledChange={sealedLink.setSealedHoldEnabled}
              sealedUnlockLocal={sealedLink.sealedUnlockLocal}
              onSealedUnlockLocalChange={sealedLink.setSealedUnlockLocal}
              minUnlockLocal={sealedLink.minUnlockLocal}
              maxUnlockLocal={sealedLink.maxUnlockLocal}
            />

            <DeskPostcardPreview
              effectiveChannel={effectiveChannel}
              paper={draft.paper}
              frame={draft.frame}
              ink={draft.ink}
              font={draft.font}
              stamp={draft.stamp}
              seal={draft.seal}
              waxColor={draft.waxColor}
              attachedTrack={draft.attachedTrack ?? null}
              senderName={draft.senderName}
              senderCity={draft.senderCity}
              recipientName={draft.recipientName}
              recipientIdentifier={draft.recipientIdentifier}
              anonymous={draft.anonymous}
              useExpress={useExpress}
              previewThemeId={previewTheme.id}
              previewRubberLabel={previewRubberLabel}
              previewSealInitials={previewSealInitials}
              previewSenderText={previewSenderText}
              previewShortDate={previewShortDate}
              previewSlashDate={previewSlashDate}
              previewSalutation={previewSalutation}
              bodySnippet={previewBodySnippet}
              originCityName={origin.name}
              destCityLabel={destCityLabel}
              transitMetaLabel={transitMetaLabel}
              readyLineText={readyLineText}
              sealedSenderDisplayName={
                draft.senderName.trim() || userName || publicSenderAddress
              }
              userPoBox={userPoBox}
              sealedRecipientLabel={sealedLink.sealedRecipientLabel}
              sealedAccessMode={sealedLink.sealedAccessMode}
              sealedHoldEnabled={sealedLink.sealedHoldEnabled}
              sealedUnlockLocal={sealedLink.sealedUnlockLocal}
              sealedQuota={sealedLink.sealedQuota}
              quotaError={sealedLink.quotaError}
              sealedSubmitting={sealedLink.sealedSubmitting}
              sealedError={sealedLink.sealedError}
              submitting={submitting}
              dispatchError={dispatchError}
              isSignedIn={isSignedIn}
              turnstileSiteKey={turnstileSiteKey}
              turnstileResetKey={turnstileResetKey}
              onTurnstileToken={setTurnstileToken}
              onCreateSealedLink={handleCreateSealedLinkClick}
              onDispatch={handleDispatchClick}
              onBackToWrite={handleBackToWrite}
            />
          </div>
        </aside>
      </div>

      <SealedLinkResultModal
        result={sealedLink.sealedResult}
        recipientLabel={sealedLink.sealedResultRecipientLabel}
        onClose={sealedLink.clearSealedResult}
        onOpenSharedLinks={onOpenSharedLinks}
      />

      {walkthroughOpen && (
        <DeskWalkthrough
          open={walkthroughOpen}
          canCreateSealedLink={canCreateSealedLink}
          onPaneChange={setMobilePane}
          onClose={handleCloseWalkthrough}
        />
      )}
    </main>
  );
});
