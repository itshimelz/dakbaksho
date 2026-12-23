'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import { formatPostalEmail } from '@/lib/postal/handles';
import { getInitials } from '@/lib/postal/transit';
import { getReceivingPolicyMeta, type PostalRankInfo } from '@/lib/postal/profile-utils';
import {
  renderPostcardFrontCanvas,
  renderPostcardQrBackCanvas,
  type PostcardRenderSpec,
} from '@/lib/postal/postcard-renderer';
import { CheckIcon, DownloadIcon, ShareIcon } from '@/components/icons/PostalIcons';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Button } from '@/components/ui/primitives';
import type { DeskUser } from '@/types/desk';
import type { ReceivingPolicy } from '@/types/postal';

export function CallingCardModal({
  open,
  onClose,
  user,
  hideHandle,
  receivingPolicy,
  rank,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  user: DeskUser;
  hideHandle: boolean;
  receivingPolicy: ReceivingPolicy;
  rank: PostalRankInfo;
  onToast: (msg: string) => void;
}) {
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [downloadingSide, setDownloadingSide] = useState<'front' | 'back' | null>(null);

  const city = getCityById(user.homeCity);
  const visibleHandle = user.handle && !hideHandle ? formatPostalEmail(user.handle) : null;
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://dakbaksho.org';
  const cardLink = `${origin}/u/${encodeURIComponent(user.poBox)}`;
  const policyMeta = getReceivingPolicyMeta(receivingPolicy);

  const renderSpec = useMemo<PostcardRenderSpec>(
    () => ({
      name: user.name,
      cityLabel: city.name,
      rankTitle: rank.title,
      bio: user.bio || '',
      poBox: user.poBox,
      visibleHandle,
      waxColor: user.defaultWaxColor || '#86201D',
      initials: getInitials(user.name),
      policyLabel: policyMeta.label,
      policyTone: policyMeta.tone,
      cardUrl: cardLink,
    }),
    [
      user.name,
      user.bio,
      user.poBox,
      user.defaultWaxColor,
      city.name,
      rank.title,
      visibleHandle,
      policyMeta.label,
      policyMeta.tone,
      cardLink,
    ]
  );

  useEffect(() => {
    if (!open) return;
    if (frontCanvasRef.current) {
      renderPostcardFrontCanvas(frontCanvasRef.current, renderSpec);
    }
    if (backCanvasRef.current) {
      renderPostcardQrBackCanvas(backCanvasRef.current, renderSpec);
    }
  }, [open, renderSpec]);

  async function handleShare() {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${user.name} · Dakbaksho`,
          url: cardLink,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(cardLink);
      setSharedCopied(true);
      window.setTimeout(() => setSharedCopied(false), 1800);
      onToast(`Copied link /u/${user.poBox}`);
    } catch {
      onToast(cardLink);
    }
  }

  function handleDownloadPng(side: 'front' | 'back') {
    if (downloadingSide) return;
    setDownloadingSide(side);
    try {
      const targetCanvas =
        side === 'front'
          ? frontCanvasRef.current ?? document.createElement('canvas')
          : backCanvasRef.current ?? document.createElement('canvas');
      if (side === 'front') {
        renderPostcardFrontCanvas(targetCanvas, renderSpec);
      } else {
        renderPostcardQrBackCanvas(targetCanvas, renderSpec);
      }
      const url = targetCanvas.toDataURL('image/png');
      const a = document.createElement('a');
      const safeName = user.poBox.replace(/[^a-zA-Z0-9_-]/g, '-');
      a.href = url;
      a.download =
        side === 'front'
          ? `dakbaksho-postcard-${safeName}.png`
          : `dakbaksho-qr-${safeName}.png`;
      a.click();
      onToast(side === 'front' ? 'Postcard PNG (4:5) downloaded' : 'QR Card PNG (4:5) downloaded');
    } finally {
      setDownloadingSide(null);
    }
  }

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Shareable Postcard"
      size="md"
      footer={
        <div className="calling-card-modal-actions">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={sharedCopied ? <CheckIcon className="btn-svg-ico" /> : <ShareIcon className="btn-svg-ico" />}
            onClick={() => void handleShare()}
          >
            {sharedCopied ? 'Copied link' : 'Share'}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={downloadingSide !== null}
            leftIcon={<DownloadIcon className="btn-svg-ico" />}
            onClick={() => handleDownloadPng(flipped ? 'back' : 'front')}
          >
            {downloadingSide ? 'Saving...' : 'Download'}
          </Button>
        </div>
      }
    >
      <div
        className="postcard-flip-controls postcard-flip-segmented"
        role="group"
        aria-label="Postcard side"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            setFlipped((prev) => !prev);
          }
        }}
      >
        <button
          type="button"
          aria-pressed={!flipped}
          className={`postcard-side-btn${!flipped ? ' active' : ''}`}
          onClick={() => setFlipped(false)}
        >
          Postcard
        </button>
        <button
          type="button"
          aria-pressed={flipped}
          className={`postcard-side-btn${flipped ? ' active' : ''}`}
          onClick={() => setFlipped(true)}
        >
          QR Code
        </button>
      </div>

      <div className="calling-card-canvas-stage">
        <div
          className="postcard-flip-scene"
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
                aria-label={`Postcard front for ${user.name} (${user.poBox})`}
              />
            </div>
            <div className="postcard-flip-face postcard-flip-back">
              <canvas
                ref={backCanvasRef}
                className="calling-card-canvas"
                aria-label={`Decorated QR card for ${user.name} (${user.poBox})`}
              />
            </div>
          </div>
        </div>
      </div>

      <p className="postcard-flip-hint">Tap card to flip</p>
    </ModalSheet>
  );
}
