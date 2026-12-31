'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import { FONT_MAP, MAX_LETTER_WORDS } from '@/lib/constants/stationery';
import { resolveSafeCitySlug } from '@/lib/postal/addressing';
import {
  SHARED_LINK_MAX_HOLD_MS,
  SHARED_LINK_MIN_HOLD_MS,
  type CreateSharedLetterResponse,
  type SharedLinkAccessMode,
  type SharedLinkQuota,
} from '@/lib/postal/shared-link-types';
import { buildShareUrl, isHoldTimestampValid } from '@/lib/postal/shared-link-utils';
import type { DeskDraft } from '@/types/desk';

function generateClientDispatchId(): string | null {
  if (typeof crypto === 'undefined') return null;
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto.getRandomValues !== 'function') {
    return null;
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function formatDatetimeLocalValue(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function computeHoldBounds(): { minUnlockLocal: string; maxUnlockLocal: string } {
  const nowMs = Date.now();
  const minMs = Math.ceil((nowMs + SHARED_LINK_MIN_HOLD_MS) / 60_000) * 60_000;
  const maxMs = Math.floor((nowMs + SHARED_LINK_MAX_HOLD_MS - 60_000) / 60_000) * 60_000;
  return {
    minUnlockLocal: formatDatetimeLocalValue(minMs),
    maxUnlockLocal: formatDatetimeLocalValue(maxMs),
  };
}

function getLanguageDefaults(fontId: DeskDraft['font']): {
  salutation: string;
  closing: string;
} {
  const isBn = FONT_MAP[fontId]?.lang === 'bn';
  return {
    salutation: isBn ? 'প্রিয় সুহৃদ,' : 'Dear Friend,',
    closing: isBn ? 'ইতি আপনার,' : 'Yours faithfully,',
  };
}

function getSealedErrorFallback(status: number): string {
  if (status === 401 || status === 403) {
    return 'Please sign in again to create a sealed share link.';
  }
  if (status === 409) {
    return 'This sealed link request was already submitted. Please try sealing again.';
  }
  if (status === 422) {
    return 'This letter could not be sealed. Please check its contents and hold time.';
  }
  if (status === 429) {
    return 'Sealed link limit reached. Please wait before creating another link.';
  }
  if (status >= 500) {
    return 'Postal server is temporarily unavailable. Please try again.';
  }
  return 'Could not create sealed share link.';
}

export interface UseSealedLinkDispatchParams {
  canCreateSealedLink: boolean;
  effectiveChannel: 'postal' | 'sealed_link';
  draft: DeskDraft;
  wordCount: number;
  userName: string | null;
  soundEnabled: boolean;
  honeypot?: string;
  getFormLoadedAtMs?: () => number;
  turnstileToken?: string | null;
  onDraftChange: (patch: Partial<DeskDraft>) => void;
  onRequireWritePane: () => void;
  onResetBodyEditor: () => void;
  onResetTurnstile?: () => void;
}

export function useSealedLinkDispatch({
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
  onRequireWritePane,
  onResetBodyEditor,
  onResetTurnstile,
}: UseSealedLinkDispatchParams) {
  const [sealedRecipientLabel, setRecipientLabelState] = useState('');
  const [sealedAccessMode, setAccessModeState] = useState<SharedLinkAccessMode>('SINGLE_RECIPIENT');
  const [sealedHoldEnabled, setHoldEnabledState] = useState(false);
  const [sealedUnlockLocal, setUnlockLocalState] = useState('');
  const [sealedQuota, setSealedQuota] = useState<SharedLinkQuota | null>(null);
  const [quotaLoading, setQuotaLoading] = useState(false);
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [quotaRetryNonce, setQuotaRetryNonce] = useState(0);
  const [sealedSubmitting, setSealedSubmitting] = useState(false);
  const [sealedError, setSealedError] = useState<string | null>(null);
  const [sealedResult, setSealedResult] = useState<CreateSharedLetterResponse | null>(null);
  const [sealedResultRecipientLabel, setSealedResultRecipientLabel] = useState<string | null>(null);
  const [holdBounds, setHoldBounds] = useState(() => computeHoldBounds());
  const quotaRefreshAfterCreateRef = useRef(false);

  const retryQuota = useCallback(() => {
    setQuotaRetryNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!canCreateSealedLink || effectiveChannel !== 'sealed_link') return;
    const controller = new AbortController();
    let active = true;
    setQuotaLoading(true);
    setQuotaError(null);

    fetch('/api/letters/share/quota', {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP_${res.status}`);
        }
        const data = (await res.json()) as SharedLinkQuota;
        if (!data || typeof data.canCreate !== 'boolean') {
          throw new Error('INVALID_QUOTA');
        }
        if (active) {
          setSealedQuota(data);
          setQuotaError(null);
        }
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        if (!quotaRefreshAfterCreateRef.current) {
          setSealedQuota(null);
        }
        setQuotaError('Could not load your sealed link quota. Please retry.');
      })
      .finally(() => {
        quotaRefreshAfterCreateRef.current = false;
        if (active) {
          setQuotaLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [canCreateSealedLink, effectiveChannel, quotaRetryNonce]);

  useEffect(() => {
    setSealedError(null);
  }, [draft.body, effectiveChannel]);

  const setSealedRecipientLabel = useCallback((value: string) => {
    setRecipientLabelState(value);
    setSealedError(null);
  }, []);

  const setSealedAccessMode = useCallback((mode: SharedLinkAccessMode) => {
    setAccessModeState(mode);
    setSealedError(null);
  }, []);

  const setSealedHoldEnabled = useCallback((enabled: boolean) => {
    setHoldEnabledState(enabled);
    if (enabled) {
      setHoldBounds(computeHoldBounds());
    } else {
      setUnlockLocalState('');
    }
    setSealedError(null);
  }, []);

  const setSealedUnlockLocal = useCallback((value: string) => {
    setUnlockLocalState(value);
    setSealedError(null);
  }, []);

  const clearSealedResult = useCallback(() => {
    setSealedResult(null);
    setSealedResultRecipientLabel(null);
  }, []);

  const clearSealedError = useCallback(() => {
    setSealedError(null);
  }, []);

  const handleCreateSealedLink = useCallback(async () => {
    if (sealedSubmitting || !canCreateSealedLink) return;
    setSealedError(null);

    if (!sealedQuota) {
      setSealedError(quotaError || 'Sealed link quota is still loading. Please wait or retry.');
      return;
    }
    if (!sealedQuota.canCreate) {
      setSealedError('You have reached your sealed link limit for now.');
      return;
    }
    if (!draft.body.trim()) {
      setSealedError('Please write your letter before sealing a link.');
      onRequireWritePane();
      return;
    }
    if (wordCount > MAX_LETTER_WORDS) {
      setSealedError(`Letters may not exceed ${MAX_LETTER_WORDS} words.`);
      onRequireWritePane();
      return;
    }

    let unlockAtIso: string | null = null;
    if (sealedHoldEnabled) {
      if (!sealedUnlockLocal) {
        setSealedError('Choose a date and time for Hold Seal Until, or turn it off.');
        return;
      }
      const nowMs = Date.now();
      const parsedMs = new Date(sealedUnlockLocal).getTime();
      if (!Number.isFinite(parsedMs)) {
        setSealedError('Choose a valid date and time for Hold Seal Until.');
        return;
      }
      const holdCheck = isHoldTimestampValid(parsedMs, nowMs);
      if (!holdCheck.ok) {
        if (holdCheck.reason === 'TOO_SOON') {
          setSealedError('Hold Seal Until must be at least 5 minutes in the future.');
        } else if (holdCheck.reason === 'TOO_FAR') {
          setSealedError('Hold Seal Until cannot be more than 366 days in the future.');
        } else {
          setSealedError('Choose a valid date and time for Hold Seal Until.');
        }
        return;
      }
      unlockAtIso = new Date(parsedMs).toISOString();
    }

    const clientDispatchId = generateClientDispatchId();
    if (!clientDispatchId) {
      setSealedError('This browser cannot securely generate a sealed link ID. Please update your browser.');
      return;
    }

    setSealedSubmitting(true);
    try {
      const defaults = getLanguageDefaults(draft.font);
      const safeSenderCity = resolveSafeCitySlug(draft.senderCity);
      const trimmedRecipientLabel = sealedRecipientLabel.trim();

      const payload: Record<string, unknown> = {
        clientDispatchId,
        senderName: draft.senderName.trim() || userName || '',
        senderCity: safeSenderCity,
        recipientLabel: trimmedRecipientLabel,
        accessMode: sealedAccessMode,
        unlockAt: unlockAtIso,
        stationery: {
          paper: draft.paper,
          frame: draft.frame,
          ink: draft.ink,
          font: draft.font,
          stamp: draft.stamp,
          seal: draft.seal,
          waxColor: draft.waxColor,
          attachedTrack: draft.attachedTrack ?? null,
        },
        salutation: draft.salutation.trim() || defaults.salutation,
        body: draft.body,
        closing: draft.closing.trim() || defaults.closing,
      };

      if (honeypot) {
        payload.honeypot = honeypot;
      }
      const formLoadedAtMs = getFormLoadedAtMs?.();
      if (typeof formLoadedAtMs === 'number' && Number.isFinite(formLoadedAtMs) && formLoadedAtMs > 0) {
        payload.formLoadedAtMs = Math.floor(formLoadedAtMs);
      }
      if (turnstileToken) {
        payload.turnstileToken = turnstileToken;
      }

      const res = await fetch('/api/letters/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<CreateSharedLetterResponse> & {
        error?: string;
        quota?: SharedLinkQuota;
      };

      if (!res.ok) {
        if (data.quota) {
          setSealedQuota(data.quota);
          setQuotaError(null);
        } else if (res.status === 429) {
          quotaRefreshAfterCreateRef.current = true;
          retryQuota();
        }
        setSealedError(
          typeof data.error === 'string' && data.error.trim()
            ? data.error
            : getSealedErrorFallback(res.status)
        );
        return;
      }

      if (!data.slug || !data.letterId) {
        setSealedError('Unexpected server response while creating sealed share link.');
        return;
      }

      const normalizedResult: CreateSharedLetterResponse = {
        letterId: data.letterId,
        slug: data.slug,
        sharePath: data.sharePath || `/l/${data.slug}`,
        shareUrl: data.shareUrl || buildShareUrl(data.slug),
        accessMode: data.accessMode === 'PUBLIC' ? 'PUBLIC' : sealedAccessMode,
        unlockAt: data.unlockAt ?? unlockAtIso,
        unlockAtMs:
          typeof data.unlockAtMs === 'number'
            ? data.unlockAtMs
            : unlockAtIso
              ? new Date(unlockAtIso).getTime()
              : null,
        quota: data.quota ?? sealedQuota,
      };

      if (data.quota) {
        setSealedQuota(data.quota);
        setQuotaError(null);
      } else {
        quotaRefreshAfterCreateRef.current = true;
        retryQuota();
      }

      setSealedResultRecipientLabel(trimmedRecipientLabel || null);
      setSealedResult(normalizedResult);
      setRecipientLabelState('');
      setAccessModeState('SINGLE_RECIPIENT');
      setHoldEnabledState(false);
      setUnlockLocalState('');
      setHoldBounds(computeHoldBounds());
      onDraftChange({
        salutation: '',
        body: '',
        closing: '',
        attachedTrack: null,
      });
      onResetBodyEditor();
      playVintageSound('stamp', soundEnabled);
    } catch {
      setSealedError('Network error while creating sealed share link.');
    } finally {
      setSealedSubmitting(false);
      onResetTurnstile?.();
    }
  }, [
    sealedSubmitting,
    canCreateSealedLink,
    sealedQuota,
    quotaError,
    draft,
    wordCount,
    sealedHoldEnabled,
    sealedUnlockLocal,
    sealedRecipientLabel,
    sealedAccessMode,
    userName,
    honeypot,
    getFormLoadedAtMs,
    turnstileToken,
    soundEnabled,
    onDraftChange,
    onRequireWritePane,
    onResetBodyEditor,
    onResetTurnstile,
    retryQuota,
  ]);

  return {
    sealedRecipientLabel,
    setSealedRecipientLabel,
    sealedAccessMode,
    setSealedAccessMode,
    sealedHoldEnabled,
    setSealedHoldEnabled,
    sealedUnlockLocal,
    setSealedUnlockLocal,
    minUnlockLocal: holdBounds.minUnlockLocal,
    maxUnlockLocal: holdBounds.maxUnlockLocal,
    sealedQuota,
    quotaLoading,
    quotaError,
    retryQuota,
    sealedSubmitting,
    sealedError,
    clearSealedError,
    sealedResult,
    sealedResultRecipientLabel,
    clearSealedResult,
    handleCreateSealedLink,
  };
}
