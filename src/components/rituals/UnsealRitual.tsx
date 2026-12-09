'use client';

import React, { useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import { getInitials } from '@/lib/postal/transit';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import type { LetterRecord } from '@/types/postal';

export function UnsealRitual({
  letter,
  open,
  soundEnabled,
  onCancel,
  onUnsealed,
}: {
  letter: LetterRecord | null;
  open: boolean;
  soundEnabled: boolean;
  onCancel: () => void;
  onUnsealed: (letter: LetterRecord) => void;
}) {
  const [breaking, setBreaking] = useState(false);
  if (!open || !letter) return null;

  const origin = getCityById(letter.senderCity);

  function breakSeal() {
    if (breaking || !letter) return;
    const target = letter;
    setBreaking(true);
    playVintageSound('crack', soundEnabled);
    window.setTimeout(() => {
      onUnsealed(target);
      setBreaking(false);
    }, 900);
  }

  return (
    <div id="unsealModal" className="modal-backdrop open" role="dialog" aria-modal="true">
      <div className="unseal-stage">
        <div id="unsealHeading" className="stage-caption">
          Break the Wax Seal
        </div>
        <div id="unsealSub" className="stage-sub">
          From {letter.senderName} · {origin.name}
        </div>
        <div id="stageEnvelopeWrap" className={`stage-envelope-wrap${breaking ? ' unsealing' : ''}`}>
          <div className="stage-env-back" aria-hidden="true" />
          <div id="stageLetterSlip" className="stage-letter-slip">
            <div id="stageSlipOrigin">{origin.name}</div>
            <div id="stageSlipSalutation">{letter.salutation}</div>
            <div id="stageSlipExcerpt">{letter.body.slice(0, 110)}…</div>
          </div>
          <svg className="stage-env-front" viewBox="0 0 320 200" aria-hidden="true">
            <rect x="8" y="48" width="304" height="144" fill="#E5D5B6" stroke="#241C18" strokeWidth="2" />
            <path d="M8 48L160 130L312 48" fill="#D9C6A0" stroke="#241C18" strokeWidth="2" />
          </svg>
          <div className="stage-env-flap" aria-hidden="true" />
          <button
            type="button"
            id="stageWaxBtn"
            className="stage-wax-btn"
            aria-label="Break wax seal and open envelope"
            onClick={breakSeal}
          >
            <WaxSealSvg
              sealId={letter.seal}
              initials={getInitials(letter.senderName)}
              size={56}
              color={letter.waxColor}
            />
          </button>
        </div>
        <button type="button" id="unsealCancelBtn" className="icon-btn" onClick={onCancel}>
          Return to Letterbox
        </button>
      </div>
    </div>
  );
}
