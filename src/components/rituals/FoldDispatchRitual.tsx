'use client';

import React, { useEffect, useRef } from 'react';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import { getInitials } from '@/lib/postal/transit';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import type { LetterRecord } from '@/types/postal';

export function FoldDispatchRitual({
  open,
  letter,
  soundEnabled,
  onComplete,
}: {
  open: boolean;
  letter: LetterRecord | null;
  soundEnabled: boolean;
  onComplete: () => void;
}) {
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  useEffect(() => {
    if (!open || !letter) return;
    playVintageSound('paper', soundRef.current);
    const t1 = window.setTimeout(() => playVintageSound('stamp', soundRef.current), 700);
    const t2 = window.setTimeout(() => {
      playVintageSound('chime', soundRef.current);
      onCompleteRef.current();
    }, 1800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open, letter?.id]);

  if (!open || !letter) return null;

  return (
    <div id="ritualModal" className="modal-backdrop open" role="dialog" aria-modal="true">
      <div className="ritual-box">
        <div id="foldStage" className="fold-stage folding">
          <div className="fold-env-pocket">
            <div
              id="foldLetterSheet"
              className={`fold-letter-sheet ${letter.paper} ${letter.ink} ${letter.font}`}
            >
              <div id="foldLetterSalutation">{letter.salutation}</div>
              <div id="foldLetterExcerpt">{letter.body.slice(0, 90)}…</div>
            </div>
            <svg viewBox="0 0 280 160" aria-hidden="true">
              <rect x="4" y="36" width="272" height="120" fill="#E5D5B6" stroke="#241C18" strokeWidth="2" />
              <path d="M4 36L140 110L276 36" fill="#D9C6A0" stroke="#241C18" strokeWidth="2" />
            </svg>
          </div>
          <div className="fold-env-flap" aria-hidden="true" />
          <div id="ritualSealGraphic" className="fold-seal-stamp">
            <WaxSealSvg
              sealId={letter.seal}
              initials={getInitials(letter.senderName)}
              size={48}
              color={letter.waxColor}
            />
          </div>
        </div>
        <div id="ritualTitle" className="ritual-title">
          Folding, Sealing &amp; Dispatching
        </div>
        <div id="ritualSub" className="ritual-sub">
          Your letter is being pressed with wax and posted into the Red Pillar Box…
        </div>
      </div>
    </div>
  );
}
