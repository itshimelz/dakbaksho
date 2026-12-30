'use client';

import React, { useEffect, useRef, useState } from 'react';
import '@/app/styles/profile-craft.css';
import Link from 'next/link';
import {
  POSTCARD_H,
  POSTCARD_W,
  getPostcardPreviewScale,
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
      const scale = getPostcardPreviewScale(frontCanvasRef.current);
      void renderPostcardFrontCanvas(frontCanvasRef.current, spec, { scale });
    }
    if (backCanvasRef.current) {
      const scale = getPostcardPreviewScale(backCanvasRef.current);
      void renderPostcardQrBackCanvas(backCanvasRef.current, spec, { scale });
    }
  }, [spec]);

  return (
    <div className="public-flip-shell">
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
              width={POSTCARD_W}
              height={POSTCARD_H}
              className="calling-card-canvas"
              aria-label={`Postcard for ${spec.name} (${spec.poBox})`}
            />
          </div>
          <div className="postcard-flip-face postcard-flip-back">
            <canvas
              ref={backCanvasRef}
              width={POSTCARD_W}
              height={POSTCARD_H}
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
