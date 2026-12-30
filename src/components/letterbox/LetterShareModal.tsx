'use client';

import React, { useEffect, useState } from 'react';
import '@/app/styles/profile-craft.css';
import { createPortal } from 'react-dom';
import {
  exportLetterAsPng,
  renderLetterPngBlob,
  renderLetterPreviewDataUrl,
} from '@/lib/postal/export-letter-png';
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  DownloadIcon,
  ShareIcon,
} from '@/components/icons/PostalIcons';
import { Button, IconButton } from '@/components/ui/primitives';
import { useIsMobile } from '@/lib/hooks/useIsMobile';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { useSheetDrag } from '@/lib/hooks/useSheetDrag';
import {
  blobToDataUrl,
  getNativeBridge,
  hasNativeBottomSheets,
  openNativeImageShareSheetController,
  registerNativeBackHandler,
  triggerNativeHaptic,
} from '@/lib/native-bridge';
import type { LetterRecord } from '@/types/postal';

export function LetterShareModal({
  open,
  letter,
  sheetRef,
  onClose,
}: {
  open: boolean;
  letter: LetterRecord;
  sheetRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
}) {
  const [shareBlob, setShareBlob] = useState<Blob | null>(null);
  const [sharePreviewUrl, setSharePreviewUrl] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [copiedImage, setCopiedImage] = useState(false);
  const isMobile = useIsMobile();
  const { dragHandlers, dragStyle } = useSheetDrag(open && isMobile, onClose);

  useModalLock(open);

  useEffect(() => {
    if (!open) return;
    if (isMobile) triggerNativeHaptic('tap');
    return registerNativeBackHandler(() => {
      onClose();
      return true;
    });
  }, [open, isMobile, onClose]);

  useEffect(() => {
    if (!open) {
      setShareBlob(null);
      setShareStatus(null);
      setCopiedImage(false);
      setSharePreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    let cancelled = false;
    setShareBusy(true);
    setShareStatus(null);
    setCopiedImage(false);

    if (hasNativeBottomSheets()) {
      const filename = `dakbaksho-letter-${letter.id}.png`;
      const shareTitle = `Letter from ${letter.senderName}`;
      let hdDataUrlPromise: Promise<string | null> | null = null;

      const ensureHdDataUrl = (): Promise<string | null> => {
        if (!hdDataUrlPromise) {
          hdDataUrlPromise = renderLetterPngBlob(letter, sheetRef.current, { mode: 'export' })
            .then((blob) => (blob ? blobToDataUrl(blob) : null));
        }
        return hdDataUrlPromise;
      };

      const controller = openNativeImageShareSheetController({
        title: 'Share letter image',
        imageDataUrl: '',
        filename,
        shareTitle,
        deferredExport: true,
        onAction: (action) => {
          const bridge = getNativeBridge();
          if (!bridge) return;
          void ensureHdDataUrl()
            .then((dataUrl) => {
              if (!dataUrl) return;
              if (action === 'share') {
                bridge.haptic?.('confirm');
                bridge.shareImageBase64?.(dataUrl, filename, shareTitle);
              } else if (action === 'save') {
                bridge.haptic?.('confirm');
                bridge.saveBase64File?.(dataUrl, filename, 'image/png');
              }
            })
            .catch(() => {});
        },
      });

      if (controller) {
        void controller.closed.then(() => {
          if (!cancelled) onClose();
        });
      }

      void renderLetterPreviewDataUrl(letter, sheetRef.current)
        .then((previewUrl) => {
          if (cancelled || !previewUrl) {
            if (!cancelled) onClose();
            return;
          }
          controller?.update({ imageDataUrl: previewUrl });
          void ensureHdDataUrl().catch(() => {});
        })
        .catch(() => {
          if (!cancelled) onClose();
        })
        .finally(() => {
          if (!cancelled) setShareBusy(false);
        });

      return () => {
        cancelled = true;
      };
    }

    void renderLetterPngBlob(letter, sheetRef.current, { mode: 'preview' })
      .then((blob) => {
        if (cancelled) return;
        setShareBlob(blob);
        setSharePreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return blob ? URL.createObjectURL(blob) : null;
        });
      })
      .finally(() => {
        if (!cancelled) setShareBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, letter, sheetRef]);

  useEffect(() => {
    return () => {
      setSharePreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, []);

  if (!open || typeof document === 'undefined') return null;
  if (hasNativeBottomSheets()) return null;

  return createPortal(
    <div
      className="reader-share-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Share letter as post or story"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="reader-share-dialog" style={isMobile ? dragStyle : undefined}>
        <div className="reader-share-handle" aria-hidden="true" {...dragHandlers} />
        <div className="reader-share-head" {...dragHandlers}>
          <h3 className="reader-share-title">Share letter image</h3>
          <IconButton
            variant="ghost"
            size="sm"
            className="reader-close-icon"
            aria-label="Close share dialog"
            onClick={onClose}
          >
            <CloseIcon />
          </IconButton>
        </div>

        <div className="reader-share-preview-stage">
          {shareBusy || !sharePreviewUrl ? (
            <div className="reader-share-loading">Preparing image...</div>
          ) : (
            <img
              src={sharePreviewUrl}
              alt="Letter share preview"
              className="reader-share-preview-img"
            />
          )}
        </div>

        {shareStatus && (
          <div className="reader-share-status" role="status">
            {shareStatus}
          </div>
        )}

        <div className="reader-share-actions">
          <Button
            variant="primary"
            size="sm"
            className="reader-share-primary"
            disabled={shareBusy || exportBusy || !shareBlob}
            leftIcon={<ShareIcon className="btn-svg-ico btn-ico-sm" />}
            onClick={async () => {
              if (!shareBlob) return;
              setExportBusy(true);
              try {
                const exportBlob =
                  (await renderLetterPngBlob(letter, sheetRef.current, { mode: 'export' })) ??
                  shareBlob;
                const filename = `dakbaksho-letter-${letter.id}.png`;
                const nativeBridge = getNativeBridge();
                if (nativeBridge?.shareImageBase64) {
                  setShareStatus('Preparing HD PNG for sharing…');
                  await new Promise((r) => window.setTimeout(r, 0));
                  const dataUrl = await blobToDataUrl(exportBlob);
                  nativeBridge.haptic?.('confirm');
                  nativeBridge.shareImageBase64(dataUrl, filename, `Letter from ${letter.senderName}`);
                  setShareStatus('Opening Android share sheet…');
                  return;
                }
                const file = new File([exportBlob], filename, { type: 'image/png' });
                const nav = typeof navigator !== 'undefined' ? navigator : null;
                if (nav && typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
                  try {
                    await nav.share({
                      files: [file],
                      title: `Letter from ${letter.senderName}`,
                      text: letter.attachedTrack
                        ? `A letter via Dakbaksho · ♪ ${letter.attachedTrack.title}`
                        : 'A letter via Dakbaksho',
                    });
                    setShareStatus('Shared PNG successfully.');
                    return;
                  } catch (err) {
                    if (err instanceof DOMException && err.name === 'AbortError') {
                      return;
                    }
                  }
                }
                const url = URL.createObjectURL(exportBlob);
                const a = document.createElement('a');
                a.download = filename;
                a.href = url;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                setShareStatus('Saved PNG — ready to upload to your post or story.');
              } finally {
                setExportBusy(false);
              }
            }}
          >
            Share image
          </Button>

          <Button
            variant="secondary"
            size="sm"
            className="reader-share-secondary"
            disabled={shareBusy || exportBusy || !shareBlob}
            leftIcon={<DownloadIcon className="btn-svg-ico btn-ico-sm" />}
            onClick={async () => {
              setExportBusy(true);
              try {
                const nativeBridge = getNativeBridge();
                if (nativeBridge?.saveBase64File) {
                  const exportBlob =
                    (await renderLetterPngBlob(letter, sheetRef.current, { mode: 'export' })) ??
                    shareBlob;
                  if (exportBlob) {
                    const dataUrl = await blobToDataUrl(exportBlob);
                    nativeBridge.haptic?.('confirm');
                    nativeBridge.saveBase64File(
                      dataUrl,
                      `dakbaksho-letter-${letter.id}.png`,
                      'image/png'
                    );
                    setShareStatus('Saved PNG to Downloads/Dakbaksho.');
                  }
                  return;
                }
                await exportLetterAsPng(letter, sheetRef.current);
                setShareStatus('Saved PNG to your device.');
              } finally {
                setExportBusy(false);
              }
            }}
          >
            Save
          </Button>

          <Button
            variant="secondary"
            size="sm"
            className="reader-share-secondary"
            disabled={shareBusy || exportBusy || !shareBlob}
            leftIcon={
              copiedImage ? (
                <CheckIcon className="btn-svg-ico btn-ico-sm" />
              ) : (
                <CopyIcon className="btn-svg-ico btn-ico-sm" />
              )
            }
            onClick={async () => {
              if (!shareBlob) return;
              setExportBusy(true);
              try {
                if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
                  const exportBlob =
                    (await renderLetterPngBlob(letter, sheetRef.current, { mode: 'export' })) ??
                    shareBlob;
                  await navigator.clipboard.write([
                    new ClipboardItem({ 'image/png': exportBlob }),
                  ]);
                  setCopiedImage(true);
                  setShareStatus('HD image copied — paste directly into any post or chat.');
                  window.setTimeout(() => setCopiedImage(false), 2000);
                  return;
                }
              } catch {} finally {
                setExportBusy(false);
              }
              setShareStatus('Direct image copy is not supported in this browser — use Save.');
            }}
          >
            {copiedImage ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
