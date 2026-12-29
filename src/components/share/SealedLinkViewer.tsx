'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { VolumeOffIcon, VolumeOnIcon } from '@/components/icons/PostalIcons';
import { SealedEnvelopeStage } from '@/components/share/SealedEnvelopeStage';
import { SealedErrorView } from '@/components/share/SealedErrorView';
import { SealedLetterView } from '@/components/share/SealedLetterView';
import {
  useSealedLinkState,
  type SealedLinkViewStatus,
} from '@/components/share/useSealedLinkState';
import { getCityById } from '@/lib/constants/cities';
import type { PublicSealedLinkPayload } from '@/lib/postal/shared-link-types';
import { format1886Date, getInitials } from '@/lib/postal/transit';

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

export function SealedLinkViewer({
  initialState,
  initialPayload,
}: SealedLinkViewerProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const {
    linkStatus,
    payload,
    stage,
    envelopePhase,
    errorMsg,
    soundEnabled,
    remainingMs,
    toggleSound,
    breakSeal,
  } = useSealedLinkState(initialState, initialPayload);

  const senderCityLabel = useMemo(() => {
    if (!payload) return '';
    const city = getCityById(payload.senderCitySlug);
    return city ? `${city.name}${city.country ? `, ${city.country}` : ''}` : payload.senderCitySlug;
  }, [payload]);

  const senderInitials = useMemo(
    () => getInitials(payload?.senderDisplayName || 'Dakbaksho'),
    [payload?.senderDisplayName]
  );

  if (linkStatus === 'revoked') {
    return <SealedErrorView variant="revoked" />;
  }

  if (linkStatus === 'claimed') {
    return <SealedErrorView variant="claimed" />;
  }

  if (linkStatus === 'frozen') {
    return <SealedErrorView variant="frozen" />;
  }

  if (linkStatus === 'missing' || !payload) {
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

  return (
    <main className="sealed-stage">
      <div className="sealed-stage-inner">
        <div className="sealed-stage-topbar">
          <button
            type="button"
            className="sealed-sound-toggle"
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
        </div>

        {stage !== 'OPENED' ? (
          <SealedEnvelopeStage
            payload={payload}
            stage={stage}
            envelopePhase={envelopePhase}
            remainingMs={remainingMs}
            senderCityLabel={senderCityLabel}
            senderAddressBadge={senderAddressBadge}
            senderInitials={senderInitials}
            displayDate={displayDate}
            errorMsg={errorMsg}
            onBreakSeal={breakSeal}
          />
        ) : (
          <SealedLetterView
            payload={payload}
            senderCityLabel={senderCityLabel}
            senderAddressBadge={senderAddressBadge}
            senderInitials={senderInitials}
            displayDate={displayDate}
          />
        )}
      </div>
    </main>
  );
}
