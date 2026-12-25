'use client';

import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { PILLAR_POSTBOX_SRC } from '@/lib/constants/assets';
import { FolioDividerSvg } from '@/components/icons/PostalIcons';

const INTRO_SEEN_KEY = 'vintage_post_1886_intro_seen_v1';

function clearPendingIntroAttr() {
  if (typeof document !== 'undefined') {
    document.documentElement.removeAttribute('data-intro-pending');
  }
}

export function OpeningCurtain() {
  const [phase, setPhase] = useState<'checking' | 'shown' | 'parting' | 'done'>('checking');
  useModalLock(phase === 'shown');

  useLayoutEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let seen = false;
    try {
      seen = sessionStorage.getItem(INTRO_SEEN_KEY) === '1';
    } catch {
    }

    if (autostart || reduced || seen) {
      clearPendingIntroAttr();
      setPhase('done');
      return;
    }

    try {
      sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
    }

    setPhase('shown');
    const t1 = window.setTimeout(() => setPhase('parting'), 1100);
    const t2 = window.setTimeout(() => setPhase('done'), 1850);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  useEffect(() => {
    if (phase === 'shown' || phase === 'parting' || phase === 'done') {
      clearPendingIntroAttr();
    }
  }, [phase]);

  useEffect(() => {
    if (phase !== 'shown') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        setPhase('parting');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'parting') return;
    const t = window.setTimeout(() => setPhase('done'), 550);
    return () => window.clearTimeout(t);
  }, [phase]);

  if (phase === 'checking' || phase === 'done' || typeof document === 'undefined') return null;

  return createPortal(
    <>
      <div
        id="introBlurVeil"
        className={`intro-blur-veil${phase === 'parting' ? ' clearing' : ''}`}
        aria-hidden="true"
      />
      <div
        id="introCurtain"
        className={`intro-curtain${phase === 'parting' ? ' parting' : ''}`}
        role="dialog"
        aria-label="Welcome to Dakbaksho"
      >
        <div className="intro-half left" aria-hidden="true" />
        <div className="intro-half right" aria-hidden="true" />
        <button type="button" id="introSkipBtn" className="intro-skip-btn" onClick={() => setPhase('parting')}>
          Skip Intro
        </button>
        <div className="intro-centerpiece">
          <div className="intro-mailbox-wrap" aria-hidden="true">
            <img
              className="intro-mailbox-art"
              src={PILLAR_POSTBOX_SRC}
              alt=""
              width={118}
              height={177}
            />
            <svg className="intro-stamp-ring" viewBox="0 0 68 68" fill="none">
              <circle cx="34" cy="34" r="30" stroke="#7A1F1F" strokeWidth="2" />
              <circle cx="34" cy="34" r="24" stroke="#7A1F1F" strokeWidth="1" strokeDasharray="3 2" />
              <text x="34" y="31" textAnchor="middle" fontFamily="monospace" fontSize="8.5" fontWeight="700" fill="#7A1F1F">
                G.P.O.
              </text>
              <text x="34" y="42" textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="700" fill="#7A1F1F">
                1886
              </text>
            </svg>
          </div>
          <div className="intro-kicker">General Post Office · Dispatch Registry</div>
          <h2 className="intro-heading">Dakbaksho</h2>
          <FolioDividerSvg className="intro-folio-divider" />
          <div className="intro-sub">Opening Mail Desk · 1/2 oz Single-Sheet Post</div>
        </div>
      </div>
    </>,
    document.body
  );
}
