'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { LetterGramophoneBar } from '@/components/music/LetterGramophoneBar';
import { FormattedLetterText } from '@/components/ui/FormattedLetterText';
import {
  DownloadIcon,
  ReplyIcon,
  ShareIcon,
} from '@/components/icons/PostalIcons';
import { blobToDataUrl, getNativeBridge } from '@/lib/native-bridge';
import {
  exportLetterAsPng,
  renderLetterPngBlob,
} from '@/lib/postal/export-letter-png';
import type { PublicSealedLinkPayload } from '@/lib/postal/shared-link-types';
import type { LetterRecord } from '@/types/postal';

interface SealedLetterViewProps {
  payload: PublicSealedLinkPayload;
  senderCityLabel: string;
  senderAddressBadge: string | null;
  senderInitials: string;
  displayDate: string;
}

export function SealedLetterView({
  payload,
  senderCityLabel,
  senderAddressBadge,
  senderInitials,
  displayDate,
}: SealedLetterViewProps) {
  const [savingPng, setSavingPng] = useState(false);
  const [sharingPng, setSharingPng] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);

  const attachedTrack = payload.stationery.attachedTrack ?? null;
  const salutation = payload.salutation ?? 'Dear Friend,';
  const bodyText = payload.bodyText ?? '';
  const closing = payload.closing ?? 'Yours faithfully,';
  const replyHref = `/?replyShare=${encodeURIComponent(payload.slug)}`;

  const exportRecord = useMemo<LetterRecord>(
    () => ({
      id: payload.letterId ?? payload.slug,
      direction: 'incoming',
      senderType: 'USER',
      senderName: payload.senderDisplayName,
      senderCity: payload.senderCitySlug,
      recipientName: payload.recipientLabel || 'Dear Reader',
      recipientCity: payload.senderCitySlug,
      senderPostalAddress: payload.senderPostalAddress || payload.senderPoBoxCode || undefined,
      salutation,
      body: bodyText,
      closing,
      bodyLoaded: true,
      paper: payload.stationery.paper,
      frame: payload.stationery.frame,
      ink: payload.stationery.ink,
      font: payload.stationery.font,
      stamp: payload.stationery.stamp,
      seal: payload.stationery.seal,
      waxColor: payload.stationery.waxColor,
      postcardVariant: payload.stationery.postcardVariant,
      attachedTrack,
      sentAtMs: payload.sentAtMs,
      arrivesAtMs: payload.sentAtMs,
      distanceKm: 0,
      leagues: 0,
      carrier: 'City Foot Post',
      totalHours: 0,
      postage: 'Sealed Dispatch',
      opened: true,
      archived: false,
      collected: false,
      deliveryState: 'SHARED_LINK',
      version: 1,
    }),
    [payload, salutation, bodyText, closing, attachedTrack]
  );

  const handleSavePng = useCallback(async () => {
    if (savingPng || sharingPng) return;
    setSavingPng(true);
    setActionNotice(null);
    try {
      const res = await exportLetterAsPng(exportRecord, sheetRef.current);
      setActionNotice(res.ok ? 'Saved PNG keepsake.' : 'Could not export image.');
    } catch {
      setActionNotice('Could not export image.');
    } finally {
      setSavingPng(false);
    }
  }, [exportRecord, savingPng, sharingPng]);

  const handleSharePng = useCallback(async () => {
    if (sharingPng || savingPng) return;
    setSharingPng(true);
    setActionNotice(null);
    const filename = `dakbaksho-letter-${exportRecord.id}.png`;
    const title = `A sealed letter from ${payload.senderDisplayName}`;
    try {
      const blob = await renderLetterPngBlob(exportRecord, sheetRef.current, { mode: 'export' });
      if (!blob) {
        setActionNotice('Could not prepare PNG for sharing.');
        return;
      }

      const nativeBridge = getNativeBridge();
      if (nativeBridge?.shareImageBase64) {
        const dataUrl = await blobToDataUrl(blob);
        nativeBridge.haptic?.('confirm');
        nativeBridge.shareImageBase64(dataUrl, filename, title);
        setActionNotice('Opened share sheet.');
        return;
      }

      const file = new File([blob], filename, { type: 'image/png' });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] }) &&
        typeof navigator.share === 'function'
      ) {
        try {
          await navigator.share({ title, files: [file] });
          setActionNotice('Shared PNG keepsake.');
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
        }
      }

      const fallback = await exportLetterAsPng(exportRecord, sheetRef.current);
      setActionNotice(
        fallback.ok
          ? 'Sharing images is not supported here — saved PNG instead.'
          : 'Could not share or save image.'
      );
    } catch {
      setActionNotice('Could not share image.');
    } finally {
      setSharingPng(false);
    }
  }, [exportRecord, payload.senderDisplayName, savingPng, sharingPng]);

  return (
    <div className="sealed-opened-wrap">
      <header className="sealed-letter-details-bar">
        <div className="sealed-letter-details-sender">
          <span className="sealed-envelope-label">Letter Details · From</span>
          <div className="sealed-letter-details-name">{payload.senderDisplayName}</div>
          <div className="sealed-letter-details-sub">
            {senderAddressBadge ? (
              <span className="sealed-letter-details-pobox">{senderAddressBadge}</span>
            ) : null}
            <span>· {senderCityLabel}</span>
            <span>· {displayDate}</span>
          </div>
        </div>
        <StampSvg stampId={payload.stationery.stamp} size={46} />
      </header>

      {attachedTrack ? <LetterGramophoneBar track={attachedTrack} /> : null}

      <div className="letter-sheet-frame sealed-sheet-frame">
        <article
          ref={sheetRef}
          className={`letter-sheet reader-clean-sheet sealed-letter-paper ${payload.stationery.paper} ${payload.stationery.frame} ${payload.stationery.ink} ${payload.stationery.font}`}
        >
          <div className="reader-clean-dateline">
            <span>{senderCityLabel}</span>
            <span>{displayDate}</span>
          </div>

          {salutation ? (
            <div className="reader-salutation reader-clean-salutation">
              <FormattedLetterText text={salutation} />
            </div>
          ) : null}

          <div className="reader-body-text reader-clean-body">
            <FormattedLetterText text={bodyText} />
          </div>

          <div className="reader-clean-signoff">
            <div className="reader-clean-seal" aria-hidden="true">
              <WaxSealSvg
                sealId={payload.stationery.seal}
                initials={senderInitials}
                size={30}
                color={payload.stationery.waxColor}
              />
            </div>
            <div className="reader-clean-signature">
              {closing ? (
                <div className="reader-closing">
                  <FormattedLetterText text={closing} />
                </div>
              ) : null}
              <div className="signature-preview">{payload.senderDisplayName}</div>
            </div>
          </div>
        </article>
      </div>

      <div className="sealed-actions-bar">
        <a href={replyHref} className="sealed-action-btn primary">
          <ReplyIcon className="btn-svg-ico btn-ico-sm" />
          <span>Reply to Sender</span>
        </a>
        <button
          type="button"
          className="sealed-action-btn secondary"
          onClick={handleSavePng}
          disabled={savingPng || sharingPng}
        >
          <DownloadIcon className="btn-svg-ico btn-ico-sm" />
          <span>{savingPng ? 'Saving PNG…' : 'Save PNG'}</span>
        </button>
        <button
          type="button"
          className="sealed-action-btn secondary"
          onClick={handleSharePng}
          disabled={sharingPng || savingPng}
        >
          <ShareIcon className="btn-svg-ico btn-ico-sm" />
          <span>{sharingPng ? 'Preparing…' : 'Share PNG'}</span>
        </button>
      </div>

      {actionNotice ? (
        <div className="sealed-stage-footnote" role="status">
          {actionNotice}
        </div>
      ) : null}
    </div>
  );
}
