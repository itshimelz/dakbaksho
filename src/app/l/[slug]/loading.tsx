import React from 'react';

export default function SealedLinkLoading() {
  return (
    <main className="sealed-stage" role="status" aria-busy="true" aria-label="Loading sealed letter">
      <div className="sealed-stage-inner">
        <div className="sealed-stage-topbar">
          <div className="sealed-skel-block sealed-skel-sound" aria-hidden="true" />
        </div>

        <div className="sealed-unseal-scope">
          <div className="sealed-unseal-header sealed-skel-header" aria-hidden="true">
            <div className="sealed-skel-block sealed-skel-kicker" />
            <div className="sealed-skel-block sealed-skel-title" />
            <div className="sealed-skel-block sealed-skel-meta" />
            <div className="sealed-skel-block sealed-skel-pill" />
          </div>

          <div className="stage-envelope-wrap sealed-skel-envelope" aria-hidden="true">
            <svg
              className="sealed-skel-folds"
              viewBox="0 0 440 268"
              preserveAspectRatio="none"
            >
              <line x1="0" y1="0" x2="214" y2="126" className="sealed-skel-seam" />
              <line x1="440" y1="0" x2="226" y2="126" className="sealed-skel-seam" />
              <path
                d="M 0,268 L 194,114 Q 220,102 246,114 L 440,268"
                className="sealed-skel-seam"
              />
              <path
                d="M 0,0 L 440,0 L 238,118 Q 220,131 202,118 Z"
                className="sealed-skel-flap"
              />
            </svg>
            <span className="sealed-skel-seal" />
            <span className="sealed-skel-stamp" />
            <div className="sealed-skel-env-footer">
              <div className="sealed-skel-block sealed-skel-env-name" />
              <div className="sealed-skel-block sealed-skel-env-route" />
            </div>
          </div>

          <div className="sealed-skel-block sealed-skel-prompt" aria-hidden="true" />
        </div>
      </div>
    </main>
  );
}
