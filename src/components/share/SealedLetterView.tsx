'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import '@/app/styles/desk-clarity.css';
import dynamic from 'next/dynamic';
import {
  ChevronUpIcon,
  ReplyIcon,
  ShareIcon,
} from '@/components/icons/PostalIcons';
import { IconButton } from '@/components/ui/primitives';
import { CopyFallbackModal } from '@/components/ui/CopyFallbackModal';
import { LetterFlipBook, type LetterFlipBookHandle } from '@/components/letterbox/LetterFlipBook';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { FormattedLetterText } from '@/components/ui/FormattedLetterText';
import { getCityById } from '@/lib/constants/cities';
import { FONT_MAP, FRAME_MAP, INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import {
  registerNativeBackHandler,
  setNativeReaderEdgeGestures,
  setNativeWebModalOverlay,
} from '@/lib/native-bridge';
import { measureLetterLayout } from '@/lib/postal/measure-pages';
import type { PublicSealedLinkPayload } from '@/lib/postal/shared-link-types';
import {
  format1886Date,
  formatPostalDateTime,
  paginateLetterText,
} from '@/lib/postal/transit';
import type { LetterRecord } from '@/types/postal';

const LetterShareModal = dynamic(
  () => import('@/components/letterbox/LetterShareModal').then((mod) => mod.LetterShareModal),
  { ssr: false }
);

const LetterGramophoneBar = dynamic(
  () => import('@/components/music/LetterGramophoneBar').then((mod) => mod.LetterGramophoneBar),
  { ssr: false }
);

interface SealedLetterViewProps {
  payload: PublicSealedLinkPayload;
  senderCityLabel: string;
  senderAddressBadge: string | null;
  senderInitials: string;
  displayDate: string;
  isSenderPreview?: boolean;
}

export function SealedLetterView({
  payload,
  senderCityLabel,
  senderAddressBadge,
  senderInitials,
  isSenderPreview = false,
}: SealedLetterViewProps) {
  const [pageIdx, setPageIdx] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [copyFallbackText, setCopyFallbackText] = useState<string | null>(null);
  const [exportingPng, setExportingPng] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [folioSize, setFolioSize] = useState<{ width: number; height: number } | null>(null);
  const [fontsVersion, setFontsVersion] = useState(0);
  const [measuredLayout, setMeasuredLayout] = useState<{
    pages: string[];
    recommendedHeight: number;
  } | null>(null);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const flipBookRef = useRef<LetterFlipBookHandle | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const attachedTrack = payload.stationery.attachedTrack ?? null;
  const salutation = payload.salutation ?? 'Dear Friend,';
  const bodyText = payload.bodyText ?? '';
  const closing = payload.closing ?? 'Yours faithfully,';
  const hideReply = isSenderPreview || payload.accessMode === 'PUBLIC';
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

  const origin = useMemo(() => getCityById(exportRecord.senderCity), [exportRecord.senderCity]);
  const originShort = useMemo(() => origin.name.split(' (')[0], [origin.name]);
  const datelineOrigin = `${originShort}, ${origin.region}`;
  const datelineDate = useMemo(() => format1886Date(exportRecord.sentAtMs), [exportRecord.sentAtMs]);
  const pMeta = PAPER_MAP[exportRecord.paper];
  const fMeta = FRAME_MAP[exportRecord.frame];
  const iMeta = INK_MAP[exportRecord.ink];
  const fnMeta = FONT_MAP[exportRecord.font] ?? FONT_MAP['font-literary'];

  const handleFolioSizeChange = useCallback((next: { width: number; height: number }) => {
    setFolioSize((prev) =>
      prev && prev.width === next.width && prev.height === next.height ? prev : next
    );
  }, []);

  useEffect(() => {
    setPageIdx(0);
    setMoreOpen(false);
    setShareOpen(false);
    setShowDetails(false);
    setCopiedText(false);
    setActionNotice(null);
  }, [payload.slug]);

  useEffect(() => {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    let active = true;
    void document.fonts.ready.then(() => {
      if (active) setFontsVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, [exportRecord.font]);

  const fallbackPages = useMemo(() => {
    const maxW = typeof window !== 'undefined' && window.innerWidth <= 720 ? 84 : 98;
    return paginateLetterText(exportRecord.body, maxW);
  }, [exportRecord.body]);

  useLayoutEffect(() => {
    if (!folioSize) {
      setMeasuredLayout(null);
      return;
    }

    const next = measureLetterLayout({
      body: exportRecord.body,
      paper: exportRecord.paper,
      frame: exportRecord.frame,
      ink: exportRecord.ink,
      font: exportRecord.font,
      salutation: exportRecord.salutation,
      closing: exportRecord.closing,
      senderName: exportRecord.senderName,
      originLabel: datelineOrigin,
      dateLabel: datelineDate,
      folioWidth: folioSize.width,
      folioHeight: folioSize.height,
    });
    setMeasuredLayout((prev) => {
      if (
        prev &&
        prev.recommendedHeight === next.recommendedHeight &&
        prev.pages.length === next.pages.length &&
        prev.pages.every((p, i) => p === next.pages[i])
      ) {
        return prev;
      }
      return next;
    });
  }, [exportRecord, datelineOrigin, datelineDate, folioSize, fontsVersion]);

  const pages = measuredLayout?.pages ?? fallbackPages;
  const preferredFolioHeight = measuredLayout?.recommendedHeight ?? null;

  useEffect(() => {
    setPageIdx((prev) => {
      const maxIdx = Math.max(0, pages.length - 1);
      return prev > maxIdx ? maxIdx : prev;
    });
  }, [pages.length]);

  useEffect(() => {
    if (!moreOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [moreOpen]);

  useEffect(() => {
    setNativeWebModalOverlay(shareOpen || moreOpen);
    return () => {
      setNativeWebModalOverlay(false);
    };
  }, [shareOpen, moreOpen]);

  useEffect(() => {
    setNativeReaderEdgeGestures(true);
    const unregisterBack = registerNativeBackHandler(() => {
      if (shareOpen) {
        setShareOpen(false);
        return true;
      }
      if (moreOpen) {
        setMoreOpen(false);
        return true;
      }
      return false;
    });
    return () => {
      unregisterBack();
      setNativeReaderEdgeGestures(false);
    };
  }, [shareOpen, moreOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (shareOpen) {
          setShareOpen(false);
        } else if (moreOpen) {
          setMoreOpen(false);
        }
      }
      if (e.key === 'ArrowRight' && pageIdx < pages.length - 1) {
        flipBookRef.current?.flipNext();
      }
      if (e.key === 'ArrowLeft' && pageIdx > 0) {
        flipBookRef.current?.flipPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shareOpen, moreOpen, pageIdx, pages.length]);

  const handleCopyText = useCallback(async () => {
    const text = `${exportRecord.salutation}\n\n${exportRecord.body}\n\n${exportRecord.closing}\n${exportRecord.senderName}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      setActionNotice('Copied letter text.');
      window.setTimeout(() => setCopiedText(false), 1800);
    } catch {
      setCopyFallbackText(text);
      setActionNotice('Clipboard unavailable — select and copy below.');
    }
    setMoreOpen(false);
  }, [exportRecord]);

  const handleDownloadPng = useCallback(async () => {
    if (exportingPng) return;
    setMoreOpen(false);
    setExportingPng(true);
    setActionNotice(null);
    try {
      const { exportLetterAsPng } = await import('@/lib/postal/export-letter-png');
      const res = await exportLetterAsPng(exportRecord, sheetRef.current);
      setActionNotice(res.ok ? 'Saved PNG keepsake.' : 'Could not export image.');
    } catch {
      setActionNotice('Could not export image.');
    } finally {
      setExportingPng(false);
    }
  }, [exportRecord, exportingPng]);

  const renderLetterSheet = useCallback(
    (pageText: string, idx: number, total: number) => {
      const sheetIsFirst = idx === 0;
      const sheetIsLast = idx === total - 1;
      return (
        <div className="letter-sheet-frame reader-sheet-frame">
          <div
            className={`letter-sheet reader-clean-sheet ${exportRecord.paper} ${exportRecord.frame} ${exportRecord.ink} ${exportRecord.font}`}
          >
            <div className="reader-clean-dateline">
              <span>{datelineOrigin}</span>
              <span>{datelineDate}</span>
            </div>

            {sheetIsFirst ? (
              exportRecord.salutation ? (
                <div className="reader-salutation reader-clean-salutation">
                  <FormattedLetterText text={exportRecord.salutation} />
                </div>
              ) : null
            ) : (
              <div className="reader-running-head">
                <span>{exportRecord.senderName}</span>
              </div>
            )}

            <div className="reader-body-text reader-clean-body">
              <FormattedLetterText text={pageText} />
            </div>

            {sheetIsLast ? (
              <div className="reader-clean-signoff">
                <div className="reader-clean-seal" aria-hidden="true">
                  <WaxSealSvg
                    sealId={exportRecord.seal}
                    initials={senderInitials}
                    size={30}
                    color={exportRecord.waxColor}
                  />
                </div>
                <div className="reader-clean-signature">
                  {exportRecord.closing ? (
                    <div className="reader-closing">
                      <FormattedLetterText text={exportRecord.closing} />
                    </div>
                  ) : null}
                  <div className="signature-preview">{exportRecord.senderName}</div>
                </div>
              </div>
            ) : null}

            {total > 1 ? (
              <div
                className={`reader-sheet-page-num${sheetIsLast ? ' is-after-signoff' : ''}`}
              >
                {idx + 1} / {total}
              </div>
            ) : null}
          </div>
        </div>
      );
    },
    [exportRecord, datelineOrigin, datelineDate, senderInitials]
  );

  return (
    <div
      id="readerModal"
      className="sealed-opened-wrap sealed-reader-host"
      style={
        folioSize
          ? ({ '--sealed-folio-w': `${folioSize.width}px` } as React.CSSProperties)
          : undefined
      }
    >
      <header className="sealed-letter-details-bar">
        <div className="sealed-letter-details-sender">
          <div className="sealed-letter-details-name">{payload.senderDisplayName}</div>
          <div className="sealed-letter-details-sub">
            <span className="sealed-envelope-label">From</span>
            {senderAddressBadge ? (
              <span className="sealed-letter-details-pobox">{senderAddressBadge}</span>
            ) : null}
            <span className="sealed-letter-details-city">{senderCityLabel}</span>
          </div>
        </div>
        <div className="sealed-letter-details-right">
          <span className="sealed-header-stamp" aria-hidden="true">
            <StampSvg stampId={payload.stationery.stamp} size={26} />
          </span>
        </div>
      </header>

      <div
        className={`smooth-collapse${showDetails ? ' is-open' : ''}`}
        aria-hidden={!showDetails}
      >
        <div className="smooth-collapse-inner">
          <div className="reader-details-drawer sealed-details-drawer">
            <div className="reader-details-head">
              <div className="reader-details-lead">
                <StampSvg stampId={exportRecord.stamp} size={30} />
                <div className="reader-details-heading-copy">
                  <div className="reader-details-title">Postal Details</div>
                  <div className="reader-details-summary">
                    Sealed Dispatch · {senderCityLabel}
                  </div>
                </div>
              </div>
              <IconButton
                variant="ghost"
                size="sm"
                className="reader-details-hide-btn"
                aria-label="Hide postal details"
                title="Hide postal details"
                onClick={() => setShowDetails(false)}
              >
                <ChevronUpIcon className="btn-svg-ico btn-ico-sm" />
              </IconButton>
            </div>
            <div className="reader-details-grid">
              <div className="reader-detail-cell">
                <span className="field-caption">Posted</span>
                <div className="reader-detail-value">
                  {formatPostalDateTime(exportRecord.sentAtMs)}
                </div>
              </div>
              <div className="reader-detail-cell">
                <span className="field-caption">Stationery</span>
                <div className="reader-detail-value">
                  {pMeta.label} · {fMeta.label}
                </div>
              </div>
              <div className="reader-detail-cell">
                <span className="field-caption">Ink &amp; Script</span>
                <div className="reader-detail-value">
                  <span className="colophon-swatch" style={{ background: iMeta.hex }} />{' '}
                  {iMeta.label} · {fnMeta.label}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <LetterFlipBook
        ref={flipBookRef}
        headerSlot={
          attachedTrack ? (
            <LetterGramophoneBar
              track={attachedTrack}
              compact
              attached
              paperStock={exportRecord.paper}
            />
          ) : undefined
        }
        letterId={exportRecord.id}
        pages={pages}
        pageIdx={pageIdx}
        onPageChange={setPageIdx}
        onFolioSizeChange={handleFolioSizeChange}
        preferredHeight={preferredFolioHeight}
        fitContainerHeight
        activeSheetRef={sheetRef}
        renderSheet={renderLetterSheet}
      />

      {pages.length > 1 ? (
        <div className="sealed-folio-pager" role="status" aria-live="polite">
          <span className="sealed-folio-page-label">
            Page {pageIdx + 1} of {pages.length}
          </span>
        </div>
      ) : null}

      <div className={`sealed-actions-bar${hideReply ? ' is-preview' : ''}`}>
        {!hideReply ? (
          <a href={replyHref} className="sealed-action-btn primary">
            <ReplyIcon className="btn-svg-ico btn-ico-sm" />
            <span>
              Reply<span className="sealed-btn-reply-tail"> to Sender</span>
            </span>
          </a>
        ) : null}
        <button
          type="button"
          className={`sealed-action-btn ${hideReply ? 'primary' : 'secondary'}`}
          aria-label="Share or save letter image"
          onClick={() => {
            setMoreOpen(false);
            setShareOpen(true);
          }}
        >
          <ShareIcon className="btn-svg-ico btn-ico-sm" />
          <span>Share</span>
        </button>

        <div className="reader-more-wrap sealed-more-wrap" ref={menuRef}>
          <button
            type="button"
            className={`sealed-action-btn secondary sealed-more-btn${moreOpen ? ' active' : ''}`}
            aria-label="More letter actions"
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            onClick={() => setMoreOpen((v) => !v)}
          >
            <span>&bull;&bull;&bull;</span>
          </button>

          {moreOpen ? (
            <div className="reader-more-menu sealed-more-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                className="reader-more-item"
                onClick={() => {
                  setShowDetails((v) => !v);
                  setMoreOpen(false);
                }}
              >
                {showDetails ? 'Hide postal details' : 'Postal details'}
              </button>
              <button
                type="button"
                role="menuitem"
                className="reader-more-item"
                onClick={handleCopyText}
              >
                {copiedText ? 'Copied' : 'Copy letter text'}
              </button>
              <button
                type="button"
                role="menuitem"
                className="reader-more-item"
                disabled={exportingPng}
                onClick={handleDownloadPng}
              >
                {exportingPng ? 'Downloading PNG…' : 'Download PNG'}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {actionNotice ? (
        <div className="sealed-stage-footnote" role="status">
          {actionNotice}
        </div>
      ) : null}

      {shareOpen ? (
        <LetterShareModal
          open
          letter={exportRecord}
          sheetRef={sheetRef}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
      <CopyFallbackModal
        open={Boolean(copyFallbackText)}
        title="Copy Letter Text"
        subtitle="Clipboard access is unavailable. Select and copy the text below."
        text={copyFallbackText ?? ''}
        onClose={() => setCopyFallbackText(null)}
      />
    </div>
  );
}
