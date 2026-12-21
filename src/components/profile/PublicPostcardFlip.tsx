'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  renderPostcardFrontCanvas,
  renderPostcardQrBackCanvas,
  type PostcardRenderSpec,
} from '@/lib/postal/postcard-renderer';

export function PublicPostcardFlip({
  spec,
  composeHref,
  isPaused,
  hasE2ee,
}: {
  spec: PostcardRenderSpec;
  composeHref: string;
  isPaused: boolean;
  hasE2ee: boolean;
}) {
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (frontCanvasRef.current) {
      renderPostcardFrontCanvas(frontCanvasRef.current, spec);
    }
    if (backCanvasRef.current) {
      renderPostcardQrBackCanvas(backCanvasRef.current, spec);
    }
  }, [spec]);

  return (
    <div className="public-flip-shell">
      <div className="postcard-flip-controls" role="tablist" aria-label="Postcard side">
        <button
          type="button"
          role="tab"
          aria-selected={!flipped}
          className={`postcard-side-btn${!flipped ? ' active' : ''}`}
          onClick={() => setFlipped(false)}
        >
          Postcard Side
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={flipped}
          className={`postcard-side-btn${flipped ? ' active' : ''}`}
          onClick={() => setFlipped(true)}
        >
          Decorated QR Side
        </button>
      </div>

      <div
        className="postcard-flip-scene is-public"
        role="button"
        tabIndex={0}
        aria-label={flipped ? 'Showing QR side. Click to flip to Postcard side.' : 'Showing Postcard side. Click to flip to QR side.'}
        onClick={() => setFlipped((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setFlipped((prev) => !prev);
          }
        }}
      >
        <div className={`postcard-flip-card${flipped ? ' is-flipped' : ''}`}>
          <div className="postcard-flip-face postcard-flip-front">
            <canvas
              ref={frontCanvasRef}
              className="calling-card-canvas"
              aria-label={`Postcard for ${spec.name} (${spec.poBox})`}
            />
          </div>
          <div className="postcard-flip-face postcard-flip-back">
            <canvas
              ref={backCanvasRef}
              className="calling-card-canvas"
              aria-label={`QR Code for ${spec.name} (${spec.poBox})`}
            />
          </div>
        </div>
      </div>

      <div className="public-flip-footer">
        <div className="public-card-meta-row is-centered">
          {hasE2ee && (
            <span className="profile-e2ee-pill">End-to-end encrypted</span>
          )}
          <span className="public-card-domain-note">Tap card to flip · Slow mail 1886</span>
        </div>

        <div className="public-card-actions is-centered">
          {!isPaused ? (
            <Link href={composeHref} className="icon-btn btn-crimson public-card-cta">
              Write a letter
            </Link>
          ) : (
            <span className="public-card-paused-note">
              This correspondent has temporarily paused incoming dispatches.
            </span>
          )}
          <Link href="/" className="icon-btn">
            Open Dakbaksho
          </Link>
        </div>
      </div>
    </div>
  );
}
