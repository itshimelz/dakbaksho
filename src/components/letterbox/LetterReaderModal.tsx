'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import { FONT_MAP, FRAME_MAP, INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import { format1886Date, format1886ShortDate, formatDurationMs, getInitials, paginateLetterText } from '@/lib/postal/transit';
import { CloseIcon, CornerFiligreeSvg, KeepsakeIcon, ReplyIcon } from '@/components/icons/PostalIcons';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import type { LetterRecord } from '@/types/postal';

export function LetterReaderModal({
  letter,
  onClose,
  onReply,
  onToggleArchive,
  onBlockSender,
}: {
  letter: LetterRecord | null;
  onClose: () => void;
  onReply: (letter: LetterRecord) => void;
  onToggleArchive: (letter: LetterRecord) => void;
  onBlockSender?: (letter: LetterRecord) => void;
}) {
  const [pageIdx, setPageIdx] = useState(0);
  const [turnDir, setTurnDir] = useState<'next' | 'prev' | ''>('');

  useEffect(() => {
    setPageIdx(0);
    setTurnDir('');
  }, [letter?.id]);

  const pages = useMemo(() => {
    if (!letter) return [''];
    const maxW = typeof window !== 'undefined' && window.innerWidth <= 720 ? 68 : 88;
    return paginateLetterText(letter.body, maxW);
  }, [letter]);

  useEffect(() => {
    if (!letter) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && pageIdx < pages.length - 1) {
        setTurnDir('next');
        setPageIdx((p) => p + 1);
      }
      if (e.key === 'ArrowLeft' && pageIdx > 0) {
        setTurnDir('prev');
        setPageIdx((p) => p - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [letter, pageIdx, pages.length, onClose]);

  if (!letter) return null;

  const origin = getCityById(letter.senderCity);
  const dest = getCityById(letter.recipientCity);
  const pMeta = PAPER_MAP[letter.paper];
  const fMeta = FRAME_MAP[letter.frame];
  const iMeta = INK_MAP[letter.ink];
  const fnMeta = FONT_MAP[letter.font];
  const isFirst = pageIdx === 0;
  const isLast = pageIdx === pages.length - 1;

  return (
    <div id="readerModal" className="modal-backdrop open" role="dialog" aria-modal="true" aria-labelledby="readerTitle">
      <div className="modal-card">
        <div className="reader-toolbar">
          <div className="reader-toolbar-primary">
            <button type="button" className="icon-btn btn-crimson" onClick={() => onReply(letter)}>
              <ReplyIcon />
              <span>Reply</span>
            </button>
            <button type="button" className="icon-btn" onClick={() => onToggleArchive(letter)}>
              <KeepsakeIcon />
              <span>{letter.archived ? 'Unfile' : 'Keepsake'}</span>
            </button>
            <button type="button" id="readerCloseBtn" className="icon-btn reader-close-btn" aria-label="Close letter" onClick={onClose}>
              <CloseIcon />
              <span className="reader-close-label">Close</span>
            </button>
          </div>
          <div className="reader-actions reader-toolbar-secondary">
            <button type="button" className="icon-btn" onClick={() => window.print()}>
              <span>Print</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={async () => {
                const text = `${letter.salutation}\n\n${letter.body}\n\n${letter.closing}\n${letter.senderName}`;
                try {
                  await navigator.clipboard.writeText(text);
                } catch {
                  window.prompt('Copy letter text:', text);
                }
              }}
            >
              <span>Copy</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                const canvas = document.createElement('canvas');
                canvas.width = 900;
                canvas.height = 1200;
                const ctx = canvas.getContext('2d');
                if (!ctx) return;
                ctx.fillStyle = '#F6EFE0';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.fillStyle = '#211914';
                ctx.font = '28px Georgia';
                ctx.fillText(letter.salutation, 60, 100);
                ctx.font = '20px Georgia';
                const words = letter.body.split(/\s+/);
                let line = '';
                let y = 160;
                for (const w of words) {
                  const test = `${line}${w} `;
                  if (ctx.measureText(test).width > 780) {
                    ctx.fillText(line, 60, y);
                    line = `${w} `;
                    y += 30;
                    if (y > 1050) break;
                  } else line = test;
                }
                ctx.fillText(line, 60, y);
                ctx.font = '22px Georgia';
                ctx.fillText(letter.closing, 60, Math.min(y + 60, 1100));
                ctx.fillText(letter.senderName, 60, Math.min(y + 95, 1140));
                const a = document.createElement('a');
                a.download = `1886-letter-${letter.id}.png`;
                a.href = canvas.toDataURL('image/png');
                a.click();
              }}
            >
              <span>Save PNG</span>
            </button>
            {letter.direction === 'incoming' && onBlockSender && (
              <button
                type="button"
                className="icon-btn reader-block-btn"
                onClick={() => onBlockSender(letter)}
              >
                <span>Block</span>
              </button>
            )}
          </div>
        </div>

        <div className="reader-colophon">
          <div className="reader-colophon-specs">
            <span>Stationery:</span>
            <strong>{pMeta.label}</strong>
            <span>&middot;</span>
            <span>{fMeta.label}</span>
            <span>&middot;</span>
            <span>
              <span className="colophon-swatch" style={{ background: iMeta.hex }} /> {iMeta.label} Ink
            </span>
            <span>&middot;</span>
            <span>{fnMeta.label}</span>
          </div>
          <span>
            <span className="colophon-swatch" style={{ background: letter.waxColor }} />{' '}
            {letter.senderType === 'ANONYMOUS' ? 'Anonymous · Wax Sealed' : 'Wax Sealed'}
          </span>
        </div>

        <div
          key={`${letter.id}-${pageIdx}`}
          className={`letter-sheet-frame reader-sheet-frame${turnDir === 'next' ? ' page-turn-next' : turnDir === 'prev' ? ' page-turn-prev' : ''}`}
        >
          <div className={`letter-sheet ${letter.paper} ${letter.frame} ${letter.ink} ${letter.font}`}>
            <div className="sheet-corner-ornament tl"><CornerFiligreeSvg /></div>
            <div className="sheet-corner-ornament tr"><CornerFiligreeSvg /></div>
            <div className="sheet-corner-ornament bl"><CornerFiligreeSvg /></div>
            <div className="sheet-corner-ornament br"><CornerFiligreeSvg /></div>
            <img
              className="letter-watermark-art"
              src="/assets/images/brass-posthorn-crest.webp"
              alt=""
              loading="lazy"
              decoding="async"
              aria-hidden="true"
            />
            <div className="letter-crease-top" aria-hidden="true" />
            <div className="letter-crease-bottom" aria-hidden="true" />

            {isFirst ? (
              <>
                <div className="letterhead-crest">
                  <span className="letterhead-monogram">
                    {getInitials(letter.senderName).split('').join('. ')}. · 1886
                  </span>
                </div>
                <div className="reader-sheet-header">
                  <div>
                    <div className="field-caption">Addressed To</div>
                    <div id="readerTitle" style={{ fontFamily: 'var(--font-display)', fontSize: '1.18rem', fontWeight: 700 }}>
                      {letter.recipientName} · {dest.name}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="sheet-origin-label">{origin.name}, {origin.region}</div>
                    <div className="sheet-date-label">Posted {format1886Date(letter.sentAtMs)}</div>
                  </div>
                </div>
                <div className="reader-salutation">{letter.salutation}</div>
              </>
            ) : (
              <div className="reader-running-head" id="readerTitle">
                <span>From {letter.senderName} &rarr; {letter.recipientName}</span>
                <span>Sheet {pageIdx + 1} of {pages.length}</span>
              </div>
            )}

            <div className="reader-body-text">{pages[pageIdx]}</div>

            {isLast ? (
              <>
                <div className="reader-sheet-signoff">
                  <div className="reader-postal-marks">
                    <StampSvg stampId={letter.stamp} size={38} />
                    <WaxSealSvg sealId={letter.seal} initials={getInitials(letter.senderName)} size={36} color={letter.waxColor} />
                    <div className="reader-postmark-circle" aria-hidden="true">
                      <strong>{origin.name.split(' (')[0].slice(0, 9)}</strong>
                      <span>{format1886ShortDate(letter.sentAtMs)}</span>
                    </div>
                    <img
                      className="reader-pen-flourish"
                      src="/assets/images/fountain-pen-inkwell.webp"
                      alt=""
                      loading="lazy"
                      decoding="async"
                      aria-hidden="true"
                    />
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="reader-closing">{letter.closing}</div>
                    <div className="signature-preview">{letter.senderName}</div>
                  </div>
                </div>
                <div className="reader-postscript">
                  <span>Carrier: {letter.carrier} ({letter.distanceKm.toLocaleString()} km)</span>
                  <span>Transit: {formatDurationMs(letter.arrivesAtMs - letter.sentAtMs)} · Arrived {format1886Date(letter.arrivesAtMs)}</span>
                </div>
              </>
            ) : (
              <div className="reader-continue-hint">Continued on Sheet {pageIdx + 2} &rarr;</div>
            )}
          </div>
        </div>

        {pages.length > 1 && (
          <div className="reader-pager-bar">
            <button
              type="button"
              className="reader-pager-btn"
              disabled={isFirst}
              onClick={() => {
                setTurnDir('prev');
                setPageIdx((p) => Math.max(0, p - 1));
              }}
            >
              &larr; Prev Sheet
            </button>
            <div className="reader-pager-status">
              <span>Sheet {pageIdx + 1} / {pages.length}</span>
              <span className="reader-page-dots">
                {pages.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`reader-page-dot${idx === pageIdx ? ' active' : ''}`}
                    onClick={() => {
                      setTurnDir(idx > pageIdx ? 'next' : 'prev');
                      setPageIdx(idx);
                    }}
                    aria-label={`Go to sheet ${idx + 1}`}
                  />
                ))}
              </span>
            </div>
            <button
              type="button"
              className="reader-pager-btn"
              disabled={isLast}
              onClick={() => {
                setTurnDir('next');
                setPageIdx((p) => Math.min(pages.length - 1, p + 1));
              }}
            >
              Next Sheet &rarr;
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
