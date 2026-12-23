'use client';

import React, { useEffect, useState } from 'react';
import {
  exportLetterAsPng,
  renderLetterPngBlob,
} from '@/lib/postal/export-letter-png';
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  DownloadIcon,
  ShareIcon,
} from '@/components/icons/PostalIcons';
import { Button, IconButton } from '@/components/ui/primitives';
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
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [copiedImage, setCopiedImage] = useState(false);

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

    void renderLetterPngBlob(letter, sheetRef.current)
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

  if (!open) return null;

  return (
    <div
      className="reader-share-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Share letter as post or story"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="reader-share-dialog">
        <div className="reader-share-head">
          <div>
            <h3 className="reader-share-title">Share letter image</h3>
            <p className="reader-share-sub">Exact letter PNG · Ready for post or story</p>
          </div>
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
            disabled={shareBusy || !shareBlob}
            leftIcon={<ShareIcon className="btn-svg-ico btn-ico-sm" />}
            onClick={async () => {
              if (!shareBlob) return;
              const filename = `dakbaksho-letter-${letter.id}.png`;
              const file = new File([shareBlob], filename, { type: 'image/png' });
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
                  setShareStatus('Shared successfully.');
                  return;
                } catch (err) {
                  if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                  }
                }
              }
              const url = URL.createObjectURL(shareBlob);
              const a = document.createElement('a');
              a.download = filename;
              a.href = url;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              setShareStatus('Saved PNG — ready to upload to your post or story.');
            }}
          >
            Share image
          </Button>

          <Button
            variant="secondary"
            size="sm"
            className="reader-share-secondary"
            disabled={shareBusy || !shareBlob}
            leftIcon={<DownloadIcon className="btn-svg-ico btn-ico-sm" />}
            onClick={async () => {
              await exportLetterAsPng(letter, sheetRef.current);
              setShareStatus('Saved PNG to your device.');
            }}
          >
            Save
          </Button>

          <Button
            variant="secondary"
            size="sm"
            className="reader-share-secondary"
            disabled={shareBusy || !shareBlob}
            leftIcon={
              copiedImage ? (
                <CheckIcon className="btn-svg-ico btn-ico-sm" />
              ) : (
                <CopyIcon className="btn-svg-ico btn-ico-sm" />
              )
            }
            onClick={async () => {
              if (!shareBlob) return;
              try {
                if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
                  await navigator.clipboard.write([
                    new ClipboardItem({ 'image/png': shareBlob }),
                  ]);
                  setCopiedImage(true);
                  setShareStatus('Image copied — paste directly into any post or chat.');
                  window.setTimeout(() => setCopiedImage(false), 2000);
                  return;
                }
              } catch {}
              setShareStatus('Direct image copy is not supported in this browser — use Save.');
            }}
          >
            {copiedImage ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </div>
    </div>
  );
}
