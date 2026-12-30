'use client';

import React, { useEffect, useRef, useState } from 'react';
import '@/app/styles/profile-craft.css';
import Link from 'next/link';
import { QuillIcon } from '@/components/icons/PostalIcons';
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
}: {
  spec: PostcardRenderSpec;
  composeHref: string;
  isPaused: boolean;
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
        <div className="public-card-actions is-centered">
          {!isPaused ? (
            <Link href={composeHref} className="public-card-cta">
              <QuillIcon className="btn-svg-ico btn-ico-sm" />
              <span>Write a letter</span>
            </Link>
          ) : (
            <p className="public-card-paused-note">
              This correspondent has temporarily paused incoming dispatches.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
