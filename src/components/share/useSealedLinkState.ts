'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import type {
  OpenSealedLinkResponse,
  PublicSealedLinkPayload,
} from '@/lib/postal/shared-link-types';

export type ViewerStage = 'LOCKED_COUNTDOWN' | 'SEALED' | 'OPENED';
export type SealedLinkViewStatus = 'ok' | 'revoked' | 'claimed' | 'frozen' | 'missing';

const SEALED_SOUND_KEY = 'dakbaksho_sealed_sound_v1';
const RETRY_BACKOFF_MS = [2000, 4000, 8000, 15000] as const;

export function useSealedLinkState(
  initialStatus: SealedLinkViewStatus,
  initialPayload: PublicSealedLinkPayload | null
) {
  const [linkStatus, setLinkStatus] = useState<SealedLinkViewStatus>(initialStatus);
  const [payload, setPayload] = useState<PublicSealedLinkPayload | null>(initialPayload);
  const [stage, setStage] = useState<ViewerStage>(() => {
    if (!initialPayload) return 'SEALED';
    return initialPayload.locked ? 'LOCKED_COUNTDOWN' : 'SEALED';
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSenderPreview, setIsSenderPreview] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [serverSkewMs, setServerSkewMs] = useState<number>(() =>
    initialPayload ? Date.now() - initialPayload.serverNowMs : 0
  );

  const serverSkewMsRef = useRef<number>(serverSkewMs);
  const retryAttemptRef = useRef<number>(0);
  const retryTimerRef = useRef<number | null>(null);
  const refreshInFlightRef = useRef<boolean>(false);
  const openingInFlightRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SEALED_SOUND_KEY, next ? '1' : '0');
      } catch {}
      if (next) {
        playVintageSound('paper', true);
      }
      return next;
    });
  }, []);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const refreshUnlockedPayload = useCallback(
    async (slug: string) => {
      if (refreshInFlightRef.current || !mountedRef.current) return;
      refreshInFlightRef.current = true;
      clearRetryTimer();

      const scheduleRetry = () => {
        if (!mountedRef.current) return;
        const idx = Math.min(retryAttemptRef.current, RETRY_BACKOFF_MS.length - 1);
        const waitMs = RETRY_BACKOFF_MS[idx];
        retryAttemptRef.current += 1;
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          void refreshUnlockedPayload(slug);
        }, waitMs);
      };

      try {
        const res = await fetch(`/api/share/${encodeURIComponent(slug)}`, {
          cache: 'no-store',
        });
        if (!mountedRef.current) return;

        if (res.status === 410) {
          setLinkStatus('revoked');
          return;
        }
        if (res.status === 423) {
          setLinkStatus('frozen');
          return;
        }
        if (res.status === 403) {
          setLinkStatus('claimed');
          return;
        }
        if (res.status === 404) {
          setLinkStatus('missing');
          return;
        }
        if (!res.ok) {
          scheduleRetry();
          return;
        }

        const fresh = (await res.json()) as PublicSealedLinkPayload;
        if (!mountedRef.current) return;

        const nextSkewMs = Date.now() - fresh.serverNowMs;
        serverSkewMsRef.current = nextSkewMs;
        setServerSkewMs(nextSkewMs);
        setPayload(fresh);

        if (!fresh.locked) {
          retryAttemptRef.current = 0;
          setErrorMsg(null);
          setStage((prev) => (prev === 'LOCKED_COUNTDOWN' ? 'SEALED' : prev));
          return;
        }

        const freshRemaining = fresh.unlockAtMs
          ? Math.max(0, fresh.unlockAtMs - fresh.serverNowMs)
          : 0;
        if (freshRemaining <= 0) {
          scheduleRetry();
        } else {
          retryAttemptRef.current = 0;
        }
      } catch {
        scheduleRetry();
      } finally {
        refreshInFlightRef.current = false;
      }
    },
    [clearRetryTimer]
  );

  useEffect(() => {
    if (linkStatus !== 'ok' || stage !== 'LOCKED_COUNTDOWN' || !payload?.unlockAtMs) {
      clearRetryTimer();
      return;
    }

    const unlockAtMs = payload.unlockAtMs;
    const slug = payload.slug;
    let timerId: number | null = null;
    let cancelled = false;

    const clearUnlockTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const scheduleOrUnlock = () => {
      if (cancelled) return;
      clearUnlockTimer();
      const rem = unlockAtMs - (Date.now() - serverSkewMsRef.current);
      if (rem <= 0) {
        if (!refreshInFlightRef.current && retryTimerRef.current === null) {
          void refreshUnlockedPayload(slug).then(() => {
            if (!cancelled && retryTimerRef.current === null) {
              scheduleOrUnlock();
            }
          });
        }
        return;
      }
      timerId = window.setTimeout(
        scheduleOrUnlock,
        Math.min(rem + 50, 60 * 60 * 1000)
      );
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        scheduleOrUnlock();
      }
    };

    scheduleOrUnlock();
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      clearUnlockTimer();
      clearRetryTimer();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [linkStatus, stage, payload?.unlockAtMs, payload?.slug, refreshUnlockedPayload, clearRetryTimer]);

  const requestOpen = useCallback(async (): Promise<PublicSealedLinkPayload | null> => {
    if (!payload || linkStatus !== 'ok' || stage !== 'SEALED' || openingInFlightRef.current) {
      return null;
    }

    openingInFlightRef.current = true;
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/share/${encodeURIComponent(payload.slug)}/open`, {
        method: 'POST',
        cache: 'no-store',
      });
      if (!mountedRef.current) {
        return null;
      }

      if (res.status === 410) {
        setLinkStatus('revoked');
        return null;
      }

      if (res.status === 423) {
        setLinkStatus('frozen');
        return null;
      }

      if (res.status === 404) {
        setLinkStatus('missing');
        return null;
      }

      if (res.status === 403) {
        const body = (await res.json().catch(() => ({}))) as {
          code?: string;
          error?: string;
          claimed?: boolean;
          unlockAtMs?: number;
          serverNowMs?: number;
        };
        if (body.code === 'ALREADY_CLAIMED' || body.claimed) {
          setLinkStatus('claimed');
          return null;
        }
        if (typeof body.serverNowMs === 'number') {
          const nextSkewMs = Date.now() - body.serverNowMs;
          serverSkewMsRef.current = nextSkewMs;
          setServerSkewMs(nextSkewMs);
        }
        if (body.code === 'LOCKED' || typeof body.unlockAtMs === 'number') {
          const nextUnlockMs =
            typeof body.unlockAtMs === 'number' ? body.unlockAtMs : payload.unlockAtMs;
          const serverNow =
            typeof body.serverNowMs === 'number'
              ? body.serverNowMs
              : Date.now() - serverSkewMsRef.current;
          setPayload((prev) =>
            prev
              ? {
                  ...prev,
                  locked: true,
                  unlockAtMs: nextUnlockMs,
                  serverNowMs: serverNow,
                }
              : prev
          );
          setStage('LOCKED_COUNTDOWN');
          setErrorMsg(null);
          return null;
        }
        setErrorMsg(body.error || 'This sealed letter cannot be opened right now.');
        return null;
      }

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(body.error || 'Could not break the seal right now. Please tap to retry.');
        return null;
      }

      const openData = (await res.json()) as OpenSealedLinkResponse;
      if (!mountedRef.current) {
        return null;
      }

      const nextSkewMs = Date.now() - openData.serverNowMs;
      serverSkewMsRef.current = nextSkewMs;
      setServerSkewMs(nextSkewMs);
      setIsSenderPreview(Boolean(openData.senderPreview));
      const hydrated: PublicSealedLinkPayload = {
        ...payload,
        accessMode: openData.accessMode ?? payload.accessMode,
        locked: false,
        alreadyOpened:
          (openData.accessMode ?? payload.accessMode) === 'PUBLIC'
            ? false
            : !openData.firstOpen || payload.alreadyOpened,
        letterId: openData.letterId,
        salutation: openData.salutation,
        bodyText: openData.bodyText,
        closing: openData.closing,
        openedAtMs: openData.openedAtMs,
        serverNowMs: openData.serverNowMs,
        stationery: {
          ...payload.stationery,
          attachedTrack: openData.attachedTrack,
        },
      };
      setPayload(hydrated);
      return hydrated;
    } catch {
      if (mountedRef.current) {
        setErrorMsg('Connection lost while breaking the seal. Please check your network and try again.');
      }
      return null;
    } finally {
      openingInFlightRef.current = false;
    }
  }, [payload, linkStatus, stage]);

  const completeOpen = useCallback(() => {
    setStage('OPENED');
  }, []);

  const clearError = useCallback(() => {
    setErrorMsg(null);
  }, []);

  return {
    linkStatus,
    payload,
    stage,
    errorMsg,
    isSenderPreview,
    soundEnabled,
    serverSkewMs,
    toggleSound,
    requestOpen,
    completeOpen,
    clearError,
  };
}
