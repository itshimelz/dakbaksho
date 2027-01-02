'use client';

import React from 'react';
import type { LetterRecord } from '@/types/postal';
import { LetterboxEnvelopeCard } from './LetterboxEnvelopeCard';
import { TransitEnvelopeCard } from './TransitEnvelopeCard';

export type EnvelopeCardMode = 'transit' | 'recalled' | 'letterbox' | 'keepsakes';
export type EnvelopeContactState = 'none' | 'can_request' | 'pending' | 'connected';

export const EnvelopeCard = React.memo(function EnvelopeCard({
  letter,
  mode,
  eraMs,
  contactState,
  onOpen,
  onTrack,
  onRecall,
  isNew = false,
  isVisible = true,
}: {
  letter: LetterRecord;
  mode: EnvelopeCardMode;
  eraMs: number;
  contactState?: EnvelopeContactState;
  onOpen?: (id: string) => void;
  onTrack?: (id: string) => void;
  onRecall?: (letter: LetterRecord) => void;
  isNew?: boolean;
  isVisible?: boolean;
}) {
  if (mode === 'letterbox' || mode === 'keepsakes') {
    return (
      <LetterboxEnvelopeCard
        letter={letter}
        mode={mode}
        contactState={contactState}
        onOpen={onOpen}
        isNew={isNew}
      />
    );
  }

  return (
    <TransitEnvelopeCard
      letter={letter}
      mode={mode}
      eraMs={eraMs}
      onTrack={onTrack}
      onRecall={onRecall}
      isNew={isNew}
      isVisible={isVisible}
    />
  );
});
