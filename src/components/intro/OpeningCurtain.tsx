'use client';

import React, { useEffect, useState } from 'react';

export function OpeningCurtain() {
  const [phase, setPhase] = useState<'shown' | 'parting' | 'done'>('shown');

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setPhase('done');
      return;
    }
    const t1 = setTimeout(() => setPhase('parting'), 1600);
    const t2 = setTimeout(() => setPhase('done'), 2600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (phase === 'done') return null;

  return (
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
        aria-label="Welcome to The 1886 Postal Desk"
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
              src="/assets/images/pillar-postbox.webp"
              alt=""
              width={118}
              height={162}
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
          <h2 className="intro-heading">The 1886 Postal Desk</h2>
          <div className="intro-sub">Opening Mail Desk · 1/2 oz Single-Sheet Post</div>
        </div>
      </div>
    </>
  );
}
