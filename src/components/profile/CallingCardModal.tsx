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
import { CheckIcon, CopyIcon } from '@/components/icons/PostalIcons';
import { ModalSheet } from '@/components/ui/ModalSheet';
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
  const [copiedDirect, setCopiedDirect] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [downloadingSide, setDownloadingSide] = useState<'front' | 'back' | null>(null);

  const city = getCityById(user.homeCity);
  const visibleHandle = user.handle && !hideHandle ? formatPostalEmail(user.handle) : null;
  const primaryAddress = visibleHandle || user.poBox;
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://dakbaksho.org';
  const directLink = `${origin}/?to=${encodeURIComponent(primaryAddress)}`;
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

  async function copyUrl(url: string, kind: 'direct' | 'card') {
    try {
      await navigator.clipboard.writeText(url);
      if (kind === 'direct') {
        setCopiedDirect(true);
        window.setTimeout(() => setCopiedDirect(false), 1800);
        onToast(`Copied direct compose link for ${primaryAddress}`);
      } else {
        setCopiedCard(true);
        window.setTimeout(() => setCopiedCard(false), 1800);
        onToast(`Copied profile link /u/${user.poBox}`);
      }
    } catch {
      onToast(url);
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
      title="Shareable Postcard (4:5)"
      subtitle="Tap the card to flip between your 1886 Postcard and your custom decorated QR side. Downloads match pixel-for-pixel."
      size="md"
      footer={
        <div className="calling-card-modal-actions">
          <button type="button" className="icon-btn" onClick={() => void copyUrl(cardLink, 'card')}>
            {copiedCard ? <CheckIcon className="btn-svg-ico" /> : <CopyIcon className="btn-svg-ico" />}
            <span>{copiedCard ? 'Copied link' : `/u/${user.poBox}`}</span>
          </button>
          <button type="button" className="icon-btn" onClick={() => void copyUrl(directLink, 'direct')}>
            {copiedDirect ? <CheckIcon className="btn-svg-ico" /> : <CopyIcon className="btn-svg-ico" />}
            <span>{copiedDirect ? 'Copied compose' : 'Compose link'}</span>
          </button>
          <button
            type="button"
            className="icon-btn btn-crimson"
            disabled={downloadingSide !== null}
            onClick={() => handleDownloadPng(flipped ? 'back' : 'front')}
          >
            {downloadingSide
              ? 'Rendering...'
              : flipped
                ? 'Download QR PNG'
                : 'Download Postcard PNG'}
          </button>
        </div>
      }
    >
      <div className="postcard-flip-controls" role="tablist" aria-label="Postcard side">
        <button
          type="button"
          role="tab"
          aria-selected={!flipped}
          className={`postcard-side-btn${!flipped ? ' active' : ''}`}
          onClick={() => setFlipped(false)}
        >
          1. Postcard Side
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={flipped}
          className={`postcard-side-btn${flipped ? ' active' : ''}`}
          onClick={() => setFlipped(true)}
        >
          2. Decorated QR Side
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

      <p className="postcard-flip-hint">
        Tap card to flip · Both sides export as crisp 1080×1350 (4:5) PNGs for Instagram, WhatsApp &amp; Facebook
      </p>
    </ModalSheet>
  );
}
