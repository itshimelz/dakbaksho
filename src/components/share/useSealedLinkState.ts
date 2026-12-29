'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import type {
  OpenSealedLinkResponse,
  PublicSealedLinkPayload,
} from '@/lib/postal/shared-link-types';

export type ViewerStage = 'LOCKED_COUNTDOWN' | 'SEALED' | 'OPENING' | 'OPENED';
export type EnvelopePhase = 'idle' | 'crack' | 'flap' | 'slide' | 'unfold';
export type SealedLinkViewStatus = 'ok' | 'revoked' | 'claimed' | 'frozen' | 'missing';

const PREFS_STORAGE_KEY = 'vintage_post_1886_prefs_v1';
const SEALED_SOUND_KEY = 'dakbaksho_sealed_sound_v1';
const RETRY_BACKOFF_MS = [2000, 4000, 8000, 15000] as const;

function readInitialSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const localOverride = window.localStorage.getItem(SEALED_SOUND_KEY);
    if (localOverride === '0') return false;
    if (localOverride === '1') return true;
    const rawPrefs = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!rawPrefs) return true;
    const parsed = JSON.parse(rawPrefs) as { soundEnabled?: unknown };
    if (typeof parsed.soundEnabled === 'boolean') {
      return parsed.soundEnabled;
    }
  } catch {}
  return true;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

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
  const [envelopePhase, setEnvelopePhase] = useState<EnvelopePhase>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    if (!initialPayload?.unlockAtMs || !initialPayload.locked) return 0;
    return Math.max(0, initialPayload.unlockAtMs - initialPayload.serverNowMs);
  });

  const serverSkewMsRef = useRef<number>(
    initialPayload ? Date.now() - initialPayload.serverNowMs : 0
  );
  const retryAttemptRef = useRef<number>(0);
  const retryTimerRef = useRef<number | null>(null);
  const refreshInFlightRef = useRef<boolean>(false);
  const openingInFlightRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    setSoundEnabled(readInitialSoundEnabled());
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

        serverSkewMsRef.current = Date.now() - fresh.serverNowMs;
        setPayload(fresh);

        if (!fresh.locked) {
          retryAttemptRef.current = 0;
          setRemainingMs(0);
          setErrorMsg(null);
          setStage((prev) => (prev === 'LOCKED_COUNTDOWN' ? 'SEALED' : prev));
          return;
        }

        const freshRemaining = fresh.unlockAtMs
          ? Math.max(0, fresh.unlockAtMs - fresh.serverNowMs)
          : 0;
        setRemainingMs(freshRemaining);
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

    const tick = () => {
      const nowServerMs = Date.now() - serverSkewMsRef.current;
      const rem = Math.max(0, unlockAtMs - nowServerMs);
      setRemainingMs(rem);
      if (rem <= 0 && !refreshInFlightRef.current && retryTimerRef.current === null) {
        void refreshUnlockedPayload(slug);
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearInterval(id);
      clearRetryTimer();
    };
  }, [linkStatus, stage, payload?.unlockAtMs, payload?.slug, refreshUnlockedPayload, clearRetryTimer]);

  const breakSeal = useCallback(async () => {
    if (!payload || linkStatus !== 'ok' || stage !== 'SEALED' || openingInFlightRef.current) {
      return;
    }

    openingInFlightRef.current = true;
    setErrorMsg(null);
    setStage('OPENING');
    setEnvelopePhase('crack');

    const reduced = prefersReducedMotion();
    playVintageSound('crack', soundEnabled);

    const flapPromise = reduced
      ? Promise.resolve()
      : delay(240).then(async () => {
          if (mountedRef.current && openingInFlightRef.current) {
            setEnvelopePhase('flap');
          }
          await delay(560);
        });

    let openData: OpenSealedLinkResponse | null = null;
    try {
      const res = await fetch(`/api/share/${encodeURIComponent(payload.slug)}/open`, {
        method: 'POST',
        cache: 'no-store',
      });
      if (!mountedRef.current) return;

      if (res.status === 410) {
        setEnvelopePhase('idle');
        setLinkStatus('revoked');
        return;
      }

      if (res.status === 423) {
        setEnvelopePhase('idle');
        setLinkStatus('frozen');
        return;
      }

      if (res.status === 404) {
        setEnvelopePhase('idle');
        setLinkStatus('missing');
        return;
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
          setEnvelopePhase('idle');
          setLinkStatus('claimed');
          return;
        }
        if (typeof body.serverNowMs === 'number') {
          serverSkewMsRef.current = Date.now() - body.serverNowMs;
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
          setRemainingMs(nextUnlockMs ? Math.max(0, nextUnlockMs - serverNow) : 0);
          setEnvelopePhase('idle');
          setStage('LOCKED_COUNTDOWN');
          setErrorMsg(null);
          return;
        }
        setEnvelopePhase('idle');
        setStage('SEALED');
        setErrorMsg(body.error || 'This sealed letter cannot be opened right now.');
        return;
      }

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setEnvelopePhase('idle');
        setStage('SEALED');
        setErrorMsg(body.error || 'Could not break the seal right now. Please tap to retry.');
        return;
      }

      openData = (await res.json()) as OpenSealedLinkResponse;
    } catch {
      if (!mountedRef.current) return;
      setEnvelopePhase('idle');
      setStage('SEALED');
      setErrorMsg('Connection lost while breaking the seal. Please check your network and try again.');
      return;
    } finally {
      if (!openData) {
        openingInFlightRef.current = false;
      }
    }

    await flapPromise;
    if (!mountedRef.current || !openData) {
      openingInFlightRef.current = false;
      return;
    }

    serverSkewMsRef.current = Date.now() - openData.serverNowMs;
    setPayload((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        locked: false,
        alreadyOpened: !openData.firstOpen || prev.alreadyOpened,
        letterId: openData.letterId,
        salutation: openData.salutation,
        bodyText: openData.bodyText,
        closing: openData.closing,
        openedAtMs: openData.openedAtMs,
        serverNowMs: openData.serverNowMs,
        stationery: {
          ...prev.stationery,
          attachedTrack: openData.attachedTrack,
        },
      };
    });

    playVintageSound('paper', soundEnabled);

    if (!reduced) {
      setEnvelopePhase('slide');
      await delay(600);
      if (!mountedRef.current) {
        openingInFlightRef.current = false;
        return;
      }
      setEnvelopePhase('unfold');
      await delay(580);
      if (!mountedRef.current) {
        openingInFlightRef.current = false;
        return;
      }
    }

    setEnvelopePhase('idle');
    setStage('OPENED');
    openingInFlightRef.current = false;
  }, [payload, linkStatus, stage, soundEnabled]);

  const clearError = useCallback(() => {
    setErrorMsg(null);
  }, []);

  return {
    linkStatus,
    payload,
    stage,
    envelopePhase,
    errorMsg,
    soundEnabled,
    remainingMs,
    toggleSound,
    breakSeal,
    clearError,
  };
}
