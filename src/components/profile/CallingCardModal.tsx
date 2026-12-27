'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import { FONT_MAP } from '@/lib/constants/stationery';
import { formatPostalEmail } from '@/lib/postal/handles';
import { pickRandomCallingCardNote } from '@/lib/postal/calling-card-notes';
import { getInitials } from '@/lib/postal/transit';
import { getReceivingPolicyMeta, type PostalRankInfo } from '@/lib/postal/profile-utils';
import {
  POSTCARD_H,
  POSTCARD_W,
  getPostcardPreviewScale,
  renderPostcardFrontCanvas,
  renderPostcardQrBackCanvas,
  type PostcardRenderSpec,
} from '@/lib/postal/postcard-renderer';
import { CheckIcon, DownloadIcon, ShareIcon } from '@/components/icons/PostalIcons';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Button } from '@/components/ui/primitives';
import {
  getNativeBridge,
  hasNativeBottomSheets,
  openNativePostcardSheet,
} from '@/lib/native-bridge';
import type { DeskUser } from '@/types/desk';
import type { NameVisibility, ReceivingPolicy, StampId } from '@/types/postal';

export function CallingCardModal({
  open,
  onClose,
  user,
  hideHandle,
  receivingPolicy,
  allowAnonymousMail = true,
  nameVisibility = 'ONLY_ME',
  e2eeActive = false,
  stampId,
  rank,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  user: DeskUser;
  hideHandle: boolean;
  receivingPolicy: ReceivingPolicy;
  allowAnonymousMail?: boolean;
  nameVisibility?: NameVisibility;
  e2eeActive?: boolean;
  stampId?: StampId;
  rank: PostalRankInfo;
  onToast: (msg: string) => void;
}) {
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [downloadingSide, setDownloadingSide] = useState<'front' | 'back' | null>(null);

  const noteLang = user.defaultFont && FONT_MAP[user.defaultFont]?.lang === 'bn' ? 'bn' : 'en';
  const [noteText, setNoteText] = useState<string>(() => pickRandomCallingCardNote(noteLang));

  useEffect(() => {
    if (!open) return;
    setNoteText((prev) => pickRandomCallingCardNote(noteLang, prev));
  }, [open, noteLang]);

  const city = getCityById(user.homeCity);
  const fullHandle = user.handle ? formatPostalEmail(user.handle) : null;
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://dakbaksho.org';
  const shareSlug = user.handle && !hideHandle ? user.handle : user.poBox;
  const cardLink = `${origin}/u/${encodeURIComponent(shareSlug)}`;
  const policyMeta = getReceivingPolicyMeta(receivingPolicy);

  const renderSpec = useMemo<PostcardRenderSpec>(
    () => ({
      name: user.name,
      cityLabel: city.name,
      rankTitle: rank.title,
      bio: user.bio || '',
      poBox: user.poBox,
      visibleHandle: fullHandle,
      waxColor: user.defaultWaxColor || '#86201D',
      initials: getInitials(user.name),
      policyLabel: policyMeta.label,
      policyTone: policyMeta.tone,
      cardUrl: cardLink,
      allowAnonymousMail,
      nameVisibility,
      stampId: stampId ?? user.defaultStamp ?? 'bengal',
      paperId: user.defaultPaper ?? 'stock-cream',
      frameId: user.defaultFrame ?? 'frame-plain',
      inkId: user.defaultInk ?? 'ink-sepia',
      fontId: user.defaultFont ?? 'font-literary',
      sealId: user.defaultSeal ?? 'monogram',
      noteText,
      showFullIdentity: true,
      e2eeActive,
      hideHandle,
    }),
    [
      user.name,
      user.bio,
      user.poBox,
      user.defaultWaxColor,
      user.defaultStamp,
      user.defaultPaper,
      user.defaultFrame,
      user.defaultInk,
      user.defaultFont,
      user.defaultSeal,
      city.name,
      rank.title,
      fullHandle,
      policyMeta.label,
      policyMeta.tone,
      cardLink,
      allowAnonymousMail,
      nameVisibility,
      stampId,
      noteText,
      e2eeActive,
      hideHandle,
    ]
  );

  useEffect(() => {
    if (!open) return;
    if (hasNativeBottomSheets()) {
      let cancelled = false;
      const safeName = user.poBox.replace(/[^a-zA-Z0-9_-]/g, '-');
      void (async () => {
        try {
          const frontCanvas = document.createElement('canvas');
          const backCanvas = document.createElement('canvas');
          await renderPostcardFrontCanvas(frontCanvas, renderSpec, { scale: 0.75 });
          await renderPostcardQrBackCanvas(backCanvas, renderSpec, { scale: 0.75 });
          if (cancelled) return;
          const result = openNativePostcardSheet({
            title: 'Shareable Postcard',
            frontDataUrl: frontCanvas.toDataURL('image/png'),
            backDataUrl: backCanvas.toDataURL('image/png'),
            shareTitle: `${user.name} · Dakbaksho`,
            shareText: `Send me a letter at ${user.poBox}`,
            shareUrl: cardLink,
            frontFilename: `dakbaksho-postcard-${safeName}.png`,
            backFilename: `dakbaksho-qr-${safeName}.png`,
          });
          if (result) {
            await result;
            if (!cancelled) onClose();
          }
        } catch {
          if (!cancelled) {
            onToast('Could not prepare postcard preview.');
            onClose();
          }
        }
      })();
      return () => {
        cancelled = true;
      };
    }
    if (frontCanvasRef.current) {
      const scale = getPostcardPreviewScale(frontCanvasRef.current);
      void renderPostcardFrontCanvas(frontCanvasRef.current, renderSpec, { scale });
    }
    if (backCanvasRef.current) {
      const scale = getPostcardPreviewScale(backCanvasRef.current);
      void renderPostcardQrBackCanvas(backCanvasRef.current, renderSpec, { scale });
    }
  }, [open, renderSpec, user.poBox, user.name, cardLink, onClose, onToast]);

  async function handleShare() {
    const side: 'front' | 'back' = flipped ? 'back' : 'front';
    const safeName = user.poBox.replace(/[^a-zA-Z0-9_-]/g, '-');
    const filename =
      side === 'front'
        ? `dakbaksho-postcard-${safeName}.png`
        : `dakbaksho-qr-${safeName}.png`;
    onToast('Preparing calling card PNG…');
    try {
      await new Promise((r) => window.setTimeout(r, 0));
      const exportCanvas = document.createElement('canvas');
      if (side === 'front') {
        await renderPostcardFrontCanvas(exportCanvas, renderSpec, { scale: 1 });
      } else {
        await renderPostcardQrBackCanvas(exportCanvas, renderSpec, { scale: 1 });
      }
      const dataUrl = exportCanvas.toDataURL('image/png');
      const nativeBridge = getNativeBridge();
      if (nativeBridge?.shareImageBase64) {
        nativeBridge.haptic?.('confirm');
        nativeBridge.shareImageBase64(dataUrl, filename, `${user.name} · Dakbaksho`);
        onToast('Opening share sheet…');
        return;
      }
      const blob = await new Promise<Blob | null>((resolve) =>
        exportCanvas.toBlob((b) => resolve(b), 'image/png', 1)
      );
      if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: `${user.name} · Dakbaksho`,
              text: `Send me a letter at ${user.poBox}`,
            });
            onToast('Shared calling card PNG.');
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') return;
          }
        }
      }
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      a.click();
      setSharedCopied(true);
      window.setTimeout(() => setSharedCopied(false), 1800);
      onToast(`Downloaded ${filename}`);
    } catch {
      onToast('Could not share calling card PNG.');
    }
  }

  async function handleDownloadPng(side: 'front' | 'back') {
    if (downloadingSide) return;
    setDownloadingSide(side);
    onToast(`Preparing ${side === 'front' ? 'postcard' : 'QR card'} PNG…`);
    try {
      await new Promise((r) => window.setTimeout(r, 0));
      const exportCanvas = document.createElement('canvas');
      if (side === 'front') {
        await renderPostcardFrontCanvas(exportCanvas, renderSpec, { scale: 1 });
      } else {
        await renderPostcardQrBackCanvas(exportCanvas, renderSpec, { scale: 1 });
      }
      const url = exportCanvas.toDataURL('image/png');
      const safeName = user.poBox.replace(/[^a-zA-Z0-9_-]/g, '-');
      const filename =
        side === 'front'
          ? `dakbaksho-postcard-${safeName}.png`
          : `dakbaksho-qr-${safeName}.png`;
      const nativeBridge = getNativeBridge();
      if (nativeBridge?.saveBase64File) {
        nativeBridge.haptic?.('confirm');
        nativeBridge.saveBase64File(url, filename, 'image/png');
        onToast(side === 'front' ? 'Postcard 2K PNG saved' : 'QR Postcard 2K PNG saved');
        return;
      }
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      onToast(side === 'front' ? 'Postcard 2K PNG downloaded' : 'QR Postcard 2K PNG downloaded');
    } finally {
      setDownloadingSide(null);
    }
  }

  if (open && hasNativeBottomSheets()) return null;

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Shareable Postcard"
      size="lg"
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
            onClick={() => void handleDownloadPng(flipped ? 'back' : 'front')}
          >
            {downloadingSide ? 'Saving...' : 'Download'}
          </Button>
        </div>
      }
    >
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
                width={POSTCARD_W}
                height={POSTCARD_H}
                className="calling-card-canvas"
                aria-label={`Postcard front for ${user.name} (${user.poBox})`}
              />
            </div>
            <div className="postcard-flip-face postcard-flip-back">
              <canvas
                ref={backCanvasRef}
                width={POSTCARD_W}
                height={POSTCARD_H}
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
