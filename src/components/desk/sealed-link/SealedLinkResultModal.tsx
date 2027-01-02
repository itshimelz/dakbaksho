'use client';

import React, { useEffect, useRef, useState } from 'react';
import '@/app/styles/shared-links.css';
import '@/app/styles/sealed-viewer.css';
import {
  ArrowUpRightIcon,
  CheckIcon,
  CopyIcon,
  ShareIcon,
} from '@/components/icons/PostalIcons';
import { ModalSheet } from '@/components/ui/ModalSheet';
import {
  getNativeBridge,
  hasNativeBottomSheets,
  openNativeSealedLinkReadySheet,
} from '@/lib/native-bridge';
import type { CreateSharedLetterResponse } from '@/lib/postal/shared-link-types';
import { buildShareUrl } from '@/lib/postal/shared-link-utils';

export interface SealedLinkResultModalProps {
  result: CreateSharedLetterResponse | null;
  recipientLabel: string | null;
  onClose: () => void;
  onOpenSharedLinks?: () => void;
}

function formatUnlockTimestamp(unlockAtMs: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZoneName: 'short',
    }).format(new Date(unlockAtMs));
  } catch {
    return new Date(unlockAtMs).toLocaleString();
  }
}

export function SealedLinkResultModal({
  result,
  recipientLabel,
  onClose,
  onOpenSharedLinks,
}: SealedLinkResultModalProps) {
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const onCloseRef = useRef(onClose);
  const onOpenSharedLinksRef = useRef(onOpenSharedLinks);
  const useNativeSheet =
    hasNativeBottomSheets() && Boolean(getNativeBridge()?.openSealedLinkReadySheet);

  useEffect(() => {
    onCloseRef.current = onClose;
    onOpenSharedLinksRef.current = onOpenSharedLinks;
  }, [onClose, onOpenSharedLinks]);

  useEffect(() => {
    setCopied(false);
    setActionError(null);
  }, [result?.slug]);

  useEffect(() => {
    if (!result || !useNativeSheet) return;
    let cancelled = false;
    const shareUrl = result.shareUrl || buildShareUrl(result.slug);
    const sharePath = result.sharePath || `/l/${result.slug}`;
    const shareTitle = 'A wax-sealed letter for you';
    const shareMessage = recipientLabel
      ? `A wax-sealed letter addressed to ${recipientLabel} is waiting on Dakbaksho:`
      : 'I sealed a letter for you on Dakbaksho. Tap the wax seal to open it:';

    void openNativeSealedLinkReadySheet({
      title: 'Sealed Link Ready',
      recipientLabel,
      shareUrl,
      sharePath,
      shareTitle,
      shareMessage,
      unlockAtMs: result.unlockAtMs ?? null,
      showManageLinks: Boolean(onOpenSharedLinksRef.current),
    }).then((action) => {
      if (cancelled) return;
      onCloseRef.current();
      if (action === 'preview') {
        window.location.assign(sharePath);
      } else if (action === 'manage') {
        onOpenSharedLinksRef.current?.();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [result, recipientLabel, useNativeSheet]);

  if (!result || useNativeSheet) return null;

  const shareUrl = result.shareUrl || buildShareUrl(result.slug);
  const previewPath = result.sharePath || `/l/${result.slug}`;
  const shareTitle = 'A wax-sealed letter for you';
  const shareMessage = recipientLabel
    ? `A wax-sealed letter addressed to ${recipientLabel} is waiting on Dakbaksho:`
    : 'I sealed a letter for you on Dakbaksho. Tap the wax seal to open it:';
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${shareMessage} ${shareUrl}`)}`;

  async function handleCopyLink() {
    setActionError(null);
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      setCopied(false);
      setActionError('Clipboard access is unavailable. Please copy the link manually.');
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      setCopied(false);
      setActionError('Could not copy the link to your clipboard. Please copy it manually.');
    }
  }

  async function handleShareLink() {
    setActionError(null);
    const nativeBridge = getNativeBridge();
    if (nativeBridge?.share) {
      try {
        nativeBridge.share(shareTitle, shareMessage, shareUrl);
        return;
      } catch {
        setActionError('Could not open the share sheet. Trying copy instead.');
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareMessage,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }
    await handleCopyLink();
  }

  return (
    <ModalSheet
      open
      onClose={onClose}
      title="Sealed Link Ready"
      subtitle={recipientLabel ? `For ${recipientLabel}` : undefined}
    >
      <div className="sealed-result-body">
        <div className="sealed-created-url-box">{shareUrl}</div>

        {result.accessMode === 'PUBLIC' ? (
          <div className="sealed-dispatch-note" role="note">
            Public link · Anyone with this link can open it (no replies).
          </div>
        ) : null}

        {result.unlockAtMs ? (
          <div className="sealed-dispatch-note" role="note">
            Unlocks {formatUnlockTimestamp(result.unlockAtMs)}
          </div>
        ) : null}

        {actionError ? (
          <div className="addr-resolve-pill tone-err" role="alert">
            {actionError}
          </div>
        ) : null}

        <div className="sealed-result-actions-primary">
          <button
            type="button"
            className="sealed-action-btn primary is-compact"
            onClick={() => {
              void handleCopyLink();
            }}
          >
            {copied ? <CheckIcon className="btn-svg-ico btn-ico-sm" /> : <CopyIcon className="btn-svg-ico btn-ico-sm" />}
            <span>{copied ? 'Copied' : 'Copy Link'}</span>
          </button>

          <button
            type="button"
            className="sealed-action-btn secondary is-compact"
            onClick={() => {
              void handleShareLink();
            }}
          >
            <ShareIcon className="btn-svg-ico btn-ico-sm" />
            <span>Share</span>
          </button>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="sealed-action-btn secondary is-compact"
          >
            <span>WhatsApp</span>
            <ArrowUpRightIcon className="btn-svg-ico btn-ico-xs" />
          </a>
        </div>

        <div className="sealed-result-actions-secondary">
          <a
            href={previewPath}
            target="_blank"
            rel="noopener noreferrer"
            className="ui-btn ui-btn--secondary ui-btn--sm"
          >
            <span>Preview Envelope</span>
            <ArrowUpRightIcon className="btn-svg-ico btn-ico-xs" />
          </a>

          {onOpenSharedLinks ? (
            <button
              type="button"
              className="ui-btn ui-btn--ghost ui-btn--sm"
              onClick={() => {
                onClose();
                onOpenSharedLinks();
              }}
            >
              <span>Manage Sealed Links</span>
            </button>
          ) : null}
        </div>
      </div>
    </ModalSheet>
  );
}
