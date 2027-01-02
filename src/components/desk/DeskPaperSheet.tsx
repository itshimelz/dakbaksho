'use client';

import React, { useEffect } from 'react';
import { FONT_MAP, MAX_LETTER_WORDS } from '@/lib/constants/stationery';
import {
  domToInlineMarkup,
  getFormatCommandFromKeyEvent,
  inlineMarkupToSafeHtml,
  stripInlineFormat,
} from '@/lib/postal/inline-format';
import { countWords } from '@/lib/atlas/atlas-engine';
import { DEFAULT_ANONYMOUS_SENDER_NAME } from '@/lib/postal/addressing';
import { ArrowRightIcon, CornerFiligreeSvg } from '@/components/icons/PostalIcons';
import { LetterGramophoneBar } from '@/components/music/LetterGramophoneBar';
import { Button } from '@/components/ui/primitives';
import type {
  AttachedMusicTrack,
  FrameStyleId,
  InkColorId,
  LetterFontId,
  PaperStockId,
} from '@/types/postal';

export interface DeskPaperSheetProps {
  replyLabel: string | null;
  onClearReply: () => void;
  paper: PaperStockId;
  frame: FrameStyleId;
  ink: InkColorId;
  font: LetterFontId;
  attachedTrack: AttachedMusicTrack | null;
  onRemoveTrack: () => void;
  monogram: string;
  monogramIsIndic: boolean;
  anonymous: boolean;
  originLabel: string;
  todayLabel: string;
  salutation: string;
  body: string;
  closing: string;
  senderSignatureValue: string;
  senderSignaturePlaceholder: string;
  onSalutationChange: (value: string) => void;
  onBodyChange: (value: string) => void;
  onClosingChange: (value: string) => void;
  onSenderSignatureChange: (value: string) => void;
  bodyEditorRef: React.RefObject<HTMLDivElement | null>;
  lastSyncedBodyRef: React.MutableRefObject<string | null>;
  lastValidBodyHtmlRef: React.MutableRefObject<string>;
  draftPill: string;
  wordCount: number;
  hasSavedDefaultTheme: boolean;
  isUsingDefaultTheme: boolean;
  onApplyDefaultTheme: () => void;
  canInsertRandomNote: boolean;
  isBodyEmpty: boolean;
  selectedFontLang: 'en' | 'bn';
  onInsertRandomNote: () => void;
  onClearBody: () => void;
  canCreateSealedLink: boolean;
  onContinuePostal: () => void;
  onContinueSealedLink: () => void;
  onCtrlEnterDispatch: () => void;
}

export const DeskPaperSheet = React.memo(function DeskPaperSheet({
  replyLabel,
  onClearReply,
  paper,
  frame,
  ink,
  font,
  attachedTrack,
  onRemoveTrack,
  monogram,
  monogramIsIndic,
  anonymous,
  originLabel,
  todayLabel,
  salutation,
  body,
  closing,
  senderSignatureValue,
  senderSignaturePlaceholder,
  onSalutationChange,
  onBodyChange,
  onClosingChange,
  onSenderSignatureChange,
  bodyEditorRef,
  lastSyncedBodyRef,
  lastValidBodyHtmlRef,
  draftPill,
  wordCount,
  hasSavedDefaultTheme,
  isUsingDefaultTheme,
  onApplyDefaultTheme,
  canInsertRandomNote,
  isBodyEmpty,
  selectedFontLang,
  onInsertRandomNote,
  onClearBody,
  canCreateSealedLink,
  onContinuePostal,
  onContinueSealedLink,
  onCtrlEnterDispatch,
}: DeskPaperSheetProps) {
  useEffect(() => {
    const el = bodyEditorRef.current;
    if (!el) return;
    if (lastSyncedBodyRef.current === body) return;
    const html = inlineMarkupToSafeHtml(body);
    el.innerHTML = html;
    lastSyncedBodyRef.current = body;
    lastValidBodyHtmlRef.current = html;
  }, [body, bodyEditorRef, lastSyncedBodyRef, lastValidBodyHtmlRef]);

  const wordRatio = Math.min(1, wordCount / MAX_LETTER_WORDS);
  const wordRingCircumference = 2 * Math.PI * 6.5;
  const wordRingDashOffset = wordRingCircumference * (1 - wordRatio);
  const wordLimitState =
    wordCount >= MAX_LETTER_WORDS
      ? ' at-limit'
      : wordCount >= Math.floor(MAX_LETTER_WORDS * 0.9)
        ? ' near-limit'
        : '';
  const wordRingState =
    wordCount >= Math.floor(MAX_LETTER_WORDS * 0.95)
      ? ' is-danger'
      : wordCount >= Math.floor(MAX_LETTER_WORDS * 0.75)
        ? ' is-warn'
        : ' is-ok';
  const isBn = FONT_MAP[font]?.lang === 'bn';

  return (
    <>
      {replyLabel && (
        <div id="replyContextBar" className="reply-context-bar visible" role="status">
          <span id="replyContextLabel" className="reply-context-label">{replyLabel}</span>
          <Button
            variant="ghost"
            size="xs"
            id="clearReplyContextBtn"
            className="reply-context-clear-btn"
            onClick={onClearReply}
          >
            Clear
          </Button>
        </div>
      )}

      <div className="letter-sheet-frame">
        {attachedTrack && (
          <LetterGramophoneBar
            track={attachedTrack}
            compact
            attached
            paperStock={paper}
            onRemove={onRemoveTrack}
          />
        )}
        <div
          id="letterSheet"
          className={`letter-sheet ${paper} ${frame} ${ink} ${font}`}
        >
          <div className="sheet-corner-ornament tl" aria-hidden="true">
            <CornerFiligreeSvg />
          </div>
          <div className="sheet-corner-ornament tr" aria-hidden="true">
            <CornerFiligreeSvg />
          </div>
          <div className="sheet-corner-ornament bl" aria-hidden="true">
            <CornerFiligreeSvg />
          </div>
          <div className="sheet-corner-ornament br" aria-hidden="true">
            <CornerFiligreeSvg />
          </div>
          <img
            className="letter-watermark-art"
            src="/assets/images/brass-posthorn-crest.webp"
            alt=""
            aria-hidden="true"
          />
          <div className="letter-crease-top" aria-hidden="true" />
          <div className="letter-crease-bottom" aria-hidden="true" />

          <div className="letterhead-crest">
            <span
              id="letterheadMonogram"
              className={`letterhead-monogram${monogramIsIndic ? ' letterhead-monogram--indic' : ''}`}
            >
              {monogram}
            </span>
          </div>

          <div className="letter-dateline">
            <span id="sheetOriginPreview" className="sheet-origin-label">
              {originLabel}
            </span>
            <span id="sheetDatePreview" className="sheet-date-label">
              {todayLabel}
            </span>
          </div>

          <div>
            <label htmlFor="letterSalutation" className="sr-only">
              Salutation
            </label>
            <input
              id="letterSalutation"
              type="text"
              className="vintage-input salutation-input"
              value={salutation}
              onChange={(e) => onSalutationChange(e.target.value)}
              placeholder={isBn ? 'প্রিয় সুহৃদ,' : 'My Dearest Friend,'}
            />
          </div>

          <div className="letter-body-field">
            <label htmlFor="letterBody" className="sr-only">
              Correspondence
            </label>
            <div
              id="letterBody"
              ref={bodyEditorRef}
              role="textbox"
              aria-multiline="true"
              aria-label="Correspondence"
              contentEditable
              suppressContentEditableWarning
              className="vintage-textarea letter-rich-editor"
              data-placeholder={
                isBn ? 'এখানে আপনার চিঠি লিখুন...' : 'Write your letter here...'
              }
              data-empty={!stripInlineFormat(body) ? 'true' : 'false'}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && stripInlineFormat(body).trim()) {
                  e.preventDefault();
                  onCtrlEnterDispatch();
                  return;
                }
                const cmd = getFormatCommandFromKeyEvent(e);
                if (cmd) {
                  e.preventDefault();
                  document.execCommand(cmd, false);
                  const el = bodyEditorRef.current;
                  if (el) {
                    const next = domToInlineMarkup(el);
                    lastSyncedBodyRef.current = next;
                    lastValidBodyHtmlRef.current = el.innerHTML;
                    onBodyChange(next);
                  }
                }
              }}
              onBeforeInput={(e) => {
                const inputType = (e.nativeEvent as InputEvent).inputType;
                if (inputType === 'createLink' || inputType === 'insertImage') {
                  e.preventDefault();
                }
              }}
              onPaste={(e) => {
                e.preventDefault();
                const plain = e.clipboardData.getData('text/plain');
                if (!plain) return;
                document.execCommand('insertText', false, plain);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const plain = e.dataTransfer?.getData('text/plain');
                if (!plain) return;
                document.execCommand('insertText', false, plain);
              }}
              onInput={(e) => {
                const el = e.currentTarget;
                const next = domToInlineMarkup(el);
                if (countWords(stripInlineFormat(next)) > MAX_LETTER_WORDS) {
                  el.innerHTML = lastValidBodyHtmlRef.current;
                  return;
                }
                lastSyncedBodyRef.current = next;
                lastValidBodyHtmlRef.current = el.innerHTML;
                onBodyChange(next);
              }}
            />
          </div>

          <div className="letter-signoff-block">
            <div className="signoff-right">
              <label htmlFor="letterClosing" className="sr-only">
                Closing
              </label>
              <input
                id="letterClosing"
                type="text"
                className="vintage-input closing-input"
                value={closing}
                onChange={(e) => onClosingChange(e.target.value)}
                placeholder={isBn ? 'ইতি আপনার,' : 'Yours faithfully,'}
              />
              <input
                id="signaturePreview"
                type="text"
                autoComplete="off"
                maxLength={80}
                aria-label={anonymous ? 'Pen name signature' : 'Sender signature'}
                className="vintage-input signature-preview signature-inline-input"
                value={senderSignatureValue}
                onChange={(e) => onSenderSignatureChange(e.target.value)}
                placeholder={
                  anonymous
                    ? DEFAULT_ANONYMOUS_SENDER_NAME
                    : senderSignaturePlaceholder
                }
              />
            </div>
          </div>
        </div>
      </div>

      <div className="desk-sheet-statusbar">
        <div className="desk-status-meta">
          <span id="draftStatusPill" className="draft-pill">
            {draftPill}
          </span>
          <span className="desk-status-sep" aria-hidden="true">·</span>
          <div className="word-limit-wrap desk-status-words">
            <svg
              className={`word-limit-ring${wordRingState}${wordCount === 0 ? ' is-empty' : ''}`}
              viewBox="0 0 18 18"
              width="16"
              height="16"
              fill="none"
              aria-hidden="true"
            >
              <circle
                className="word-limit-ring-track"
                cx="9"
                cy="9"
                r="6.5"
                strokeWidth="2.2"
              />
              <circle
                id="wordLimitFill"
                className="word-limit-ring-fill"
                cx="9"
                cy="9"
                r="6.5"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray={wordRingCircumference.toFixed(2)}
                strokeDashoffset={wordRingDashOffset.toFixed(2)}
                transform="rotate(-90 9 9)"
              />
            </svg>
            <div id="wordCountDisplay" className={`word-count${wordLimitState}`}>
              {wordCount} / {MAX_LETTER_WORDS}
              <span className="word-count-unit"> words</span>
              {wordCount > 0 && (
                <span className="word-read-time">
                  {` · ~${Math.max(1, Math.ceil(wordCount / 180))} min read`}
                </span>
              )}
            </div>
          </div>
        </div>
        {(hasSavedDefaultTheme || canInsertRandomNote || !isBodyEmpty) && (
          <div className="desk-status-actions">
            {(canInsertRandomNote || !isBodyEmpty) && (
              <div className="desk-mobile-utils">
                {canInsertRandomNote && (
                  <button
                    type="button"
                    className="desk-tool-btn desk-tool-btn--compact"
                    title={
                      selectedFontLang === 'bn'
                        ? 'Insert a random short Bengali postcard note'
                        : 'Insert a random short English postcard note'
                    }
                    onClick={onInsertRandomNote}
                  >
                    Random
                  </button>
                )}
                {!isBodyEmpty && (
                  <button
                    type="button"
                    className="desk-tool-btn desk-tool-btn--compact desk-tool-btn--clear"
                    onClick={onClearBody}
                  >
                    Clear
                  </button>
                )}
              </div>
            )}
            {hasSavedDefaultTheme && (
              <button
                type="button"
                id="useDefaultThemeBtn"
                className={`desk-default-chip${isUsingDefaultTheme ? ' is-default' : ''}`}
                aria-pressed={isUsingDefaultTheme}
                disabled={isUsingDefaultTheme}
                onClick={onApplyDefaultTheme}
              >
                <span className="desk-status-full-label">
                  {isUsingDefaultTheme ? 'Default style' : 'Use default'}
                </span>
                <span className="desk-status-short-label">Default</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="desk-step1-actions">
        <Button
          id="mobileGoDispatchBtn"
          variant="wax"
          size="lg"
          className="mobile-next-dispatch-btn"
          rightIcon={<ArrowRightIcon className="btn-svg-ico btn-ico-sm" />}
          onClick={onContinuePostal}
        >
          Continue to dispatch
        </Button>
        {canCreateSealedLink && (
          <Button
            id="mobileSealLinkBtn"
            variant="outline"
            size="lg"
            className="desk-seal-link-trigger"
            onClick={onContinueSealedLink}
          >
            Seal link
          </Button>
        )}
      </div>
    </>
  );
});
