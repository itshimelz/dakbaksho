'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { VolumeOffIcon, VolumeOnIcon } from '@/components/icons/PostalIcons';
import { UnsealRitual } from '@/components/rituals/UnsealRitual';
import { SealedCountdown } from '@/components/share/SealedCountdown';
import { SealedErrorView } from '@/components/share/SealedErrorView';
import { SealedLedgerBackdrop } from '@/components/share/SealedLedgerBackdrop';
import {
  useSealedLinkState,
  type SealedLinkViewStatus,
} from '@/components/share/useSealedLinkState';
import { getCityById } from '@/lib/constants/cities';
import type { PublicSealedLinkPayload } from '@/lib/postal/shared-link-types';
import { format1886Date } from '@/lib/postal/transit';
import type { LetterRecord } from '@/types/postal';

const loadSealedLetterView = () =>
  import('@/components/share/SealedLetterView').then((mod) => mod.SealedLetterView);

const SealedLetterView = dynamic(loadSealedLetterView, {
  ssr: false,
  loading: () => null,
});

interface SealedLinkViewerProps {
  initialState: SealedLinkViewStatus;
  initialPayload: PublicSealedLinkPayload | null;
}

function formatUtcDateLabel(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

function resolveNewYearEdition(serverNowMs: number): number | null {
  const now = new Date(serverNowMs);
  const month = now.getUTCMonth();
  const day = now.getUTCDate();
  if (month === 11 && day >= 28) return now.getUTCFullYear() + 1;
  if (month === 0 && day <= 7) return now.getUTCFullYear();
  return null;
}

function toEnvelopeRecord(data: PublicSealedLinkPayload): LetterRecord {
  return {
    id: data.slug,
    direction: 'incoming',
    senderType: 'USER',
    senderName: data.senderDisplayName,
    senderCity: data.senderCitySlug,
    recipientName: data.recipientLabel || 'Dear Reader',
    recipientCity: data.senderCitySlug,
    senderPostalAddress: data.senderPostalAddress || data.senderPoBoxCode || undefined,
    salutation: data.salutation ?? '',
    body: data.bodyText ?? '',
    closing: data.closing ?? 'Yours faithfully,',
    bodyLoaded: Boolean(data.bodyText),
    paper: data.stationery.paper,
    frame: data.stationery.frame,
    ink: data.stationery.ink,
    font: data.stationery.font,
    stamp: data.stationery.stamp,
    seal: data.stationery.seal,
    waxColor: data.stationery.waxColor,
    postcardVariant: data.stationery.postcardVariant,
    attachedTrack: data.stationery.attachedTrack ?? null,
    sentAtMs: data.sentAtMs,
    arrivesAtMs: data.sentAtMs,
    distanceKm: 0,
    leagues: 0,
    carrier: 'City Foot Post',
    totalHours: 0,
    postage: 'Sealed Dispatch',
    opened: data.alreadyOpened,
    archived: false,
    collected: false,
    deliveryState: 'SHARED_LINK',
    version: 1,
  };
}

export function SealedLinkViewer({
  initialState,
  initialPayload,
}: SealedLinkViewerProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const root = document.documentElement;
    root.classList.add('sealed-viewer-route');
    return () => {
      root.classList.remove('sealed-viewer-route');
    };
  }, []);

  const {
    linkStatus,
    payload,
    stage,
    errorMsg,
    isSenderPreview,
    soundEnabled,
    remainingMs,
    toggleSound,
    requestOpen,
    completeOpen,
  } = useSealedLinkState(initialState, initialPayload);

  const senderCityLabel = useMemo(() => {
    if (!payload) return '';
    const city = getCityById(payload.senderCitySlug);
    return city ? `${city.name}${city.country ? `, ${city.country}` : ''}` : payload.senderCitySlug;
  }, [payload]);

  const senderInitials = useMemo(() => {
    const raw = payload?.senderDisplayName || 'Dakbaksho';
    const parts = raw.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'DB';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [payload?.senderDisplayName]);

  const envelopeRecord = useMemo(
    () => (payload ? toEnvelopeRecord(payload) : null),
    [payload]
  );

  const handleBeforeUnseal = useCallback(async () => {
    void loadSealedLetterView();
    const hydrated = await requestOpen();
    if (!hydrated) return null;
    return toEnvelopeRecord(hydrated);
  }, [requestOpen]);

  const handleNoopCancel = useCallback(() => {}, []);

  if (linkStatus === 'revoked') {
    return <SealedErrorView variant="revoked" />;
  }

  if (linkStatus === 'claimed') {
    return <SealedErrorView variant="claimed" />;
  }

  if (linkStatus === 'frozen') {
    return <SealedErrorView variant="frozen" />;
  }

  if (linkStatus === 'missing' || !payload || !envelopeRecord) {
    return <SealedErrorView variant="missing" />;
  }

  const senderAddressBadge =
    payload.senderPoBoxCode &&
    payload.senderPostalAddress &&
    payload.senderPostalAddress !== payload.senderPoBoxCode
      ? `${payload.senderPoBoxCode} · ${payload.senderPostalAddress}`
      : payload.senderPoBoxCode || payload.senderPostalAddress || null;
  const displayDate = mounted
    ? format1886Date(payload.sentAtMs)
    : formatUtcDateLabel(payload.sentAtMs);

  const isOpened = stage === 'OPENED';
  const isLocked = stage === 'LOCKED_COUNTDOWN';

  useEffect(() => {
    if (linkStatus !== 'ok' || isOpened || isLocked) return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => {
        void loadSealedLetterView();
      }, { timeout: 2500 });
      return () => {
        if (typeof win.cancelIdleCallback === 'function') {
          win.cancelIdleCallback(idleId);
        }
      };
    }
    const timerId = window.setTimeout(() => {
      void loadSealedLetterView();
    }, 1500);
    return () => window.clearTimeout(timerId);
  }, [linkStatus, isOpened, isLocked]);
  const metaLine = [senderAddressBadge, senderCityLabel, displayDate]
    .filter(Boolean)
    .join(' · ');
  const footerTitle = payload.recipientLabel
    ? `For ${payload.recipientLabel}`
    : payload.senderDisplayName;
  const footerSub = payload.senderPoBoxCode
    ? `${payload.senderPoBoxCode} · ${senderCityLabel}`
    : senderCityLabel;
  const isPublic = payload.accessMode === 'PUBLIC';
  const promptText = isLocked
    ? 'Locked'
    : !isPublic && payload.alreadyOpened
      ? 'Tap to view again'
      : 'Tap to open';
  const newYearEdition = resolveNewYearEdition(payload.serverNowMs);

  return (
    <main className={`sealed-stage${isOpened ? ' is-opened' : ''}${newYearEdition ? ' is-new-year' : ''}`}>
      <SealedLedgerBackdrop newYearEdition={newYearEdition} calm={isOpened} />

      {!isOpened ? (
        <button
          type="button"
          className="sealed-sound-toggle sealed-sound-floating"
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? 'Mute envelope sounds' : 'Unmute envelope sounds'}
          onClick={toggleSound}
        >
          {soundEnabled ? (
            <VolumeOnIcon className="btn-svg-ico btn-ico-xs" />
          ) : (
            <VolumeOffIcon className="btn-svg-ico btn-ico-xs" />
          )}
          <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
        </button>
      ) : null}

      <div className="sealed-stage-inner">
        {!isOpened ? (
          <UnsealRitual
            inline
            open
            letter={envelopeRecord}
            soundEnabled={soundEnabled}
            locked={isLocked}
            kickerText="From the desk of"
            headingText={payload.senderDisplayName}
            metaText={metaLine}
            badgeText={!isLocked && !isPublic && payload.alreadyOpened ? 'Opened earlier' : null}
            footerTitle={footerTitle}
            footerSub={footerSub}
            promptText={promptText}
            showStamp
            showFrameBorder
            onBeforeUnseal={handleBeforeUnseal}
            onCancel={handleNoopCancel}
            onUnsealed={completeOpen}
            belowContent={
              <>
                {isLocked && payload.unlockAtMs ? (
                  <div className="sealed-countdown-wrap">
                    <SealedCountdown unlockAtMs={payload.unlockAtMs} remainingMs={remainingMs} />
                  </div>
                ) : null}
                {errorMsg ? (
                  <div className="sealed-inline-error" role="alert">
                    {errorMsg}
                  </div>
                ) : null}
              </>
            }
          />
        ) : (
          <SealedLetterView
            payload={payload}
            senderCityLabel={senderCityLabel}
            senderAddressBadge={senderAddressBadge}
            senderInitials={senderInitials}
            displayDate={displayDate}
            isSenderPreview={isSenderPreview}
            soundEnabled={soundEnabled}
            onToggleSound={toggleSound}
          />
        )}
      </div>
    </main>
  );
}
