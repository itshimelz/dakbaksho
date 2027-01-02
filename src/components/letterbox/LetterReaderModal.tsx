'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { getCityById } from '@/lib/constants/cities';
import {
  isDefaultAnonymousSenderName,
  isDestinationHidden,
  isOriginHidden,
} from '@/lib/postal/addressing';
import { FONT_MAP, FRAME_MAP, INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import {
  format1886Date,
  formatDurationMs,
  formatPostalDateTime,
  getInitials,
  paginateLetterText,
} from '@/lib/postal/transit';
import { measureLetterLayout } from '@/lib/postal/measure-pages';
import { exportLetterAsPng } from '@/lib/postal/export-letter-png';
import {
  registerNativeBackHandler,
  setNativeReaderEdgeGestures,
} from '@/lib/native-bridge';
import {
  ChevronUpIcon,
  CloseIcon,
  KeepsakeIcon,
  ReplyIcon,
  ShareIcon,
} from '@/components/icons/PostalIcons';
import { LetterShareModal } from '@/components/letterbox/LetterShareModal';
import { CopyFallbackModal } from '@/components/ui/CopyFallbackModal';
import { DispatchBannerStack } from '@/components/ui/DispatchBannerStack';
import { IconButton } from '@/components/ui/primitives';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { FormattedLetterText } from '@/components/ui/FormattedLetterText';
import { StampSvg } from '@/components/postal/StampSvg';
import { LetterGramophoneBar } from '@/components/music/LetterGramophoneBar';
import { LetterFlipBook, type LetterFlipBookHandle } from '@/components/letterbox/LetterFlipBook';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import {
  addCachedVaultPrivateKey,
  decryptLetterWithKeyring,
  getCachedVaultKeyring,
  hydrateVaultKeyringForUser,
  persistVaultKeyForUser,
  unwrapPrivateKeyWithPassphrase,
  VaultUnlockError,
  type CachedVaultKeyEntry,
  type EncryptedPrivateKeyBackup,
  type PlaintextLetterContent,
} from '@/lib/security/e2ee';
import type { LetterRecord } from '@/types/postal';

export function LetterReaderModal({
  letter,
  onClose,
  onReply,
  onToggleArchive,
  onBlockSender,
  contactState = 'none',
  onRequestContact,
  currentUserId = null,
  onVaultUnlocked,
  bodyLoading = false,
  bodyLoadError = false,
  onRetryBody,
}: {
  letter: LetterRecord | null;
  onClose: () => void;
  onReply: (letter: LetterRecord) => void;
  onToggleArchive: (letter: LetterRecord) => void;
  onBlockSender?: (letter: LetterRecord) => void;
  contactState?: 'none' | 'can_request' | 'pending' | 'connected';
  onRequestContact?: (letter: LetterRecord) => Promise<void> | void;
  currentUserId?: string | null;
  onVaultUnlocked?: () => void;
  bodyLoading?: boolean;
  bodyLoadError?: boolean;
  onRetryBody?: () => void;
}) {
  const confirm = useConfirm();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const flipBookRef = useRef<LetterFlipBookHandle | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [copyFallbackText, setCopyFallbackText] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [requestingContact, setRequestingContact] = useState(false);
  const [pageIdx, setPageIdx] = useState(0);
  const [decryptedContent, setDecryptedContent] = useState<PlaintextLetterContent | null>(null);
  const [vaultPassphrase, setVaultPassphrase] = useState('');
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [hasKeyMismatch, setHasKeyMismatch] = useState(false);
  const [autoUnlocking, setAutoUnlocking] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  useModalLock(Boolean(letter));
  const closeTimerRef = useRef<number | null>(null);

  const handleClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, 180);
  }, [closing, onClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!letter) return;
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
      handleClose();
      return true;
    });
    return () => {
      unregisterBack();
      setNativeReaderEdgeGestures(false);
    };
  }, [letter, shareOpen, moreOpen, handleClose]);

  const isBodyLoading = Boolean(letter && (letter.bodyLoaded === false || bodyLoading));
  const isEncrypted =
    !isBodyLoading &&
    letter?.encryptionVersion === 1 &&
    Boolean(letter.encryptedPayload && letter.payloadIv);
  const wrappedKey =
    letter?.direction === 'incoming'
      ? (letter.recipientWrappedKey ?? null)
      : (letter?.senderWrappedKey ?? null);

  useEffect(() => {
    setPageIdx(0);
    setMoreOpen(false);
    setShareOpen(false);
    setShowDetails(false);
    setCopiedText(false);
    setDecryptedContent(null);
    setVaultPassphrase('');
    setUnlockBusy(false);
    setUnlockError(null);
    setShowForgotHelp(false);
    setHasKeyMismatch(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setClosing(false);
  }, [letter?.id]);

  useEffect(() => {
    setCopyFallbackText(null);
    setExportError(null);
  }, [letter?.id]);

  useEffect(() => {
    if (!exportError) return;
    const timer = window.setTimeout(() => setExportError(null), 4500);
    return () => window.clearTimeout(timer);
  }, [exportError]);

  useEffect(() => {
    if (!letter || !isEncrypted || !wrappedKey || !letter.encryptedPayload || !letter.payloadIv) {
      setAutoUnlocking(false);
      return;
    }

    let cancelled = false;
    const envelope = {
      encryptedPayload: letter.encryptedPayload,
      payloadIv: letter.payloadIv,
      wrappedKey,
    };

    const runAutoDecrypt = async () => {
      setAutoUnlocking(true);
      try {
        let keyring = getCachedVaultKeyring();
        if (keyring.length === 0 && currentUserId) {
          keyring = await hydrateVaultKeyringForUser(currentUserId);
          if (keyring.length > 0 && !cancelled) {
            onVaultUnlocked?.();
          }
        }
        if (keyring.length === 0 || cancelled) {
          return;
        }
        const content = await decryptLetterWithKeyring(envelope, keyring);
        if (!cancelled) {
          setDecryptedContent(content);
          setUnlockError(null);
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof VaultUnlockError && err.code === 'KEY_MISMATCH') {
            setHasKeyMismatch(true);
            setUnlockError(
              'This older letter was locked with a previous PIN or key.'
            );
          }
        }
      } finally {
        if (!cancelled) {
          setAutoUnlocking(false);
        }
      }
    };

    void runAutoDecrypt();

    return () => {
      cancelled = true;
    };
  }, [letter, isEncrypted, wrappedKey, currentUserId, onVaultUnlocked]);

  const effectiveLetter = useMemo(() => {
    if (!letter) return null;
    if (!isEncrypted || !decryptedContent) return letter;
    return {
      ...letter,
      salutation: decryptedContent.salutation,
      body: decryptedContent.body,
      closing: decryptedContent.closing,
    };
  }, [letter, isEncrypted, decryptedContent]);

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

  const fallbackPages = useMemo(() => {
    if (!effectiveLetter || (isEncrypted && !decryptedContent)) return [''];
    const maxW = typeof window !== 'undefined' && window.innerWidth <= 720 ? 84 : 98;
    return paginateLetterText(effectiveLetter.body, maxW);
  }, [effectiveLetter, isEncrypted, decryptedContent]);

  const [folioSize, setFolioSize] = useState<{ width: number; height: number } | null>(null);
  const [fontsVersion, setFontsVersion] = useState(0);
  const [measuredLayout, setMeasuredLayout] = useState<{
    pages: string[];
    recommendedHeight: number;
  } | null>(null);

  const handleFolioSizeChange = useCallback((next: { width: number; height: number }) => {
    setFolioSize((prev) =>
      prev && prev.width === next.width && prev.height === next.height ? prev : next
    );
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    let active = true;
    void document.fonts.ready.then(() => {
      if (active) setFontsVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, [effectiveLetter?.font]);

  useLayoutEffect(() => {
    if (!effectiveLetter || (isEncrypted && !decryptedContent) || !folioSize) {
      setMeasuredLayout(null);
      return;
    }
    const isHidden = isOriginHidden(effectiveLetter);
    const orig = getCityById(effectiveLetter.senderCity);
    const origShort = orig.name.split(' (')[0];
    const originLabel = isHidden ? 'Origin hidden · Anonymous' : `${origShort}, ${orig.region}`;
    const dateLabel = format1886Date(effectiveLetter.sentAtMs);

    const next = measureLetterLayout({
      body: effectiveLetter.body,
      paper: effectiveLetter.paper,
      frame: effectiveLetter.frame,
      ink: effectiveLetter.ink,
      font: effectiveLetter.font,
      salutation: effectiveLetter.salutation,
      closing: effectiveLetter.closing,
      senderName: effectiveLetter.senderName,
      originLabel,
      dateLabel,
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
  }, [effectiveLetter, isEncrypted, decryptedContent, folioSize, fontsVersion]);

  const pages = measuredLayout?.pages ?? fallbackPages;
  const preferredFolioHeight = measuredLayout?.recommendedHeight ?? null;

  useEffect(() => {
    setPageIdx((prev) => {
      const maxIdx = Math.max(0, pages.length - 1);
      return prev > maxIdx ? maxIdx : prev;
    });
  }, [pages.length]);

  useEffect(() => {
    if (!letter) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (shareOpen) {
          setShareOpen(false);
        } else if (moreOpen) {
          setMoreOpen(false);
        } else {
          handleClose();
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
  }, [letter, shareOpen, moreOpen, pageIdx, pages.length, handleClose]);

  if (!letter || !effectiveLetter) return null;

  const isLockedEncrypted = isEncrypted && !decryptedContent;

  const handleUnlockLetter = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!letter.encryptedPayload || !letter.payloadIv || !wrappedKey) {
      setUnlockError('No decryption key copy was included for this account.');
      return;
    }
    const secret = vaultPassphrase.trim();
    if (!secret) {
      setUnlockError('Enter your 6-digit Privacy PIN or existing key to unlock.');
      return;
    }
    setUnlockBusy(true);
    setUnlockError(null);
    try {
      const res = await fetch('/api/users/keys', { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as {
        configured?: boolean;
        encryptedPrivateKey?: string | null;
        privateKeySalt?: string | null;
        privateKeyIv?: string | null;
        keyVersion?: number;
        keyHistory?: EncryptedPrivateKeyBackup[];
        error?: string;
      };
      if (!res.ok) {
        setUnlockError(data.error || 'Unable to load your encrypted vault key right now.');
        return;
      }
      if (
        !data.configured ||
        !data.encryptedPrivateKey ||
        !data.privateKeySalt ||
        !data.privateKeyIv
      ) {
        setUnlockError('No Private Mail backup was found for this account. Check Settings to set one up.');
        return;
      }
      const backups: EncryptedPrivateKeyBackup[] = [
        {
          encryptedPrivateKey: data.encryptedPrivateKey,
          privateKeySalt: data.privateKeySalt,
          privateKeyIv: data.privateKeyIv,
          keyVersion: data.keyVersion ?? 1,
        },
        ...(Array.isArray(data.keyHistory) ? data.keyHistory : []),
      ];

      const unlockedEntries: CachedVaultKeyEntry[] = [];
      let passphraseMatchedAny = false;

      for (const backup of backups) {
        try {
          const privateKey = await unwrapPrivateKeyWithPassphrase(backup, secret);
          passphraseMatchedAny = true;
          unlockedEntries.push({ keyVersion: backup.keyVersion ?? 1, privateKey });
          if (currentUserId) {
            await persistVaultKeyForUser(currentUserId, privateKey, backup.keyVersion ?? 1);
          } else {
            addCachedVaultPrivateKey(privateKey, backup.keyVersion ?? 1);
          }
        } catch {
          continue;
        }
      }

      if (!passphraseMatchedAny || unlockedEntries.length === 0) {
        setUnlockError('That PIN or key did not match. Please try again.');
        return;
      }

      onVaultUnlocked?.();
      const allKeys = getCachedVaultKeyring();
      const plaintext = await decryptLetterWithKeyring(
        {
          encryptedPayload: letter.encryptedPayload,
          payloadIv: letter.payloadIv,
          wrappedKey,
        },
        allKeys.length > 0 ? allKeys : unlockedEntries
      );
      setDecryptedContent(plaintext);
      setVaultPassphrase('');
      setUnlockError(null);
      setPageIdx(0);
    } catch (err) {
      if (err instanceof VaultUnlockError && err.code === 'KEY_MISMATCH') {
        setHasKeyMismatch(true);
        setUnlockError(
          'Private Mail is unlocked, but this older letter used a previous PIN or key that is no longer in your backup.'
        );
      } else {
        setUnlockError('Could not open this letter. Check your PIN or key and try again.');
      }
    } finally {
      setUnlockBusy(false);
    }
  };

  const originHidden = isOriginHidden(letter);
  const destHidden = isDestinationHidden(letter);
  const origin = getCityById(letter.senderCity);
  const dest = getCityById(letter.recipientCity);
  const pMeta = PAPER_MAP[letter.paper];
  const fMeta = FRAME_MAP[letter.frame];
  const iMeta = INK_MAP[letter.ink];
  const fnMeta = FONT_MAP[letter.font] ?? FONT_MAP['font-literary'];
  const originShort = origin.name.split(' (')[0];
  const destShort = dest.name.split(' (')[0];
  const sealInitials =
    letter.senderType === 'ANONYMOUS' && isDefaultAnonymousSenderName(letter.senderName)
      ? 'AN'
      : getInitials(letter.senderName);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      id="readerModal"
      className={`modal-backdrop open reader-sheet-backdrop${closing ? ' is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="readerTitle"
      onPointerDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        e.stopPropagation();
        const startedOnBackdrop = backdropDownRef.current;
        backdropDownRef.current = false;
        if (startedOnBackdrop && e.target === e.currentTarget) {
          e.preventDefault();
          handleClose();
        }
      }}
    >
      <div className="modal-card reader-sheet-card">
        <div className="reader-sheet-handle" aria-hidden="true" />

        <div className="reader-sheet-topbar">
          <div className="reader-topbar-meta">
            <h2 id="readerTitle" className="reader-topbar-sender">
              {letter.senderName}
            </h2>
            <span className="reader-topbar-sub">
              {originHidden ? 'Origin hidden' : originShort} &rarr; {destHidden ? 'Private destination' : destShort} · {format1886Date(letter.sentAtMs)}
            </span>
          </div>
          <div className="reader-topbar-actions">
            {contactState === 'can_request' && onRequestContact && (
              <button
                type="button"
                className="icon-btn compact-chip-btn reader-connect-btn"
                disabled={requestingContact}
                onClick={async () => {
                  setRequestingContact(true);
                  try {
                    await onRequestContact(letter);
                  } finally {
                    setRequestingContact(false);
                  }
                }}
              >
                {requestingContact ? 'Sending...' : '+ Add contact'}
              </button>
            )}
            {contactState === 'pending' && (
              <span className="reader-contact-pill pending">Request sent</span>
            )}
            {contactState === 'connected' && (
              <span className="reader-contact-pill connected">In contacts</span>
            )}
            <IconButton
              id="readerCloseBtn"
              variant="ghost"
              size="sm"
              className="reader-close-icon"
              aria-label="Close letter"
              onClick={handleClose}
            >
              <CloseIcon />
            </IconButton>
          </div>
        </div>

        <div className="reader-scroll-body">
          <div
            className={`smooth-collapse${showDetails ? ' is-open' : ''}`}
            aria-hidden={!showDetails}
          >
            <div className="smooth-collapse-inner">
              <div className="reader-details-drawer">
              <div className="reader-details-head">
                <div className="reader-details-lead">
                  <StampSvg stampId={letter.stamp} size={32} />
                  <div className="reader-details-heading-copy">
                    <div className="reader-details-title">Postal Details</div>
                    <div className="reader-details-summary">
                      {letter.carrier} · {originHidden ? 'Origin Hidden' : destHidden ? 'Private Destination' : `${letter.distanceKm.toLocaleString()} km`} ·{' '}
                      {formatDurationMs(letter.arrivesAtMs - letter.sentAtMs)}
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
                  <div className="reader-detail-value">{formatPostalDateTime(letter.sentAtMs)}</div>
                </div>
                <div className="reader-detail-cell">
                  <span className="field-caption">Arrived</span>
                  <div className="reader-detail-value">{formatPostalDateTime(letter.arrivesAtMs)}</div>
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

          {isBodyLoading ? (
            <div className="e2ee-unlock-panel">
              <span className="e2ee-unlock-eyebrow">Post room</span>
              <h3 className="e2ee-unlock-title">
                {bodyLoadError ? 'Could not retrieve letter' : 'Retrieving letter...'}
              </h3>
              <p className="e2ee-unlock-desc">
                {bodyLoadError
                  ? 'Check your connection and try again.'
                  : 'Fetching the full manuscript for reading.'}
              </p>
              {bodyLoadError && onRetryBody && (
                <button
                  type="button"
                  className="icon-btn btn-crimson e2ee-unlock-btn"
                  onClick={onRetryBody}
                >
                  Retry
                </button>
              )}
            </div>
          ) : isLockedEncrypted ? (
            <div className="e2ee-unlock-panel">
              <span className="e2ee-unlock-eyebrow">Private mail</span>
              <h3 className="e2ee-unlock-title">
                {autoUnlocking ? 'Opening private letter...' : 'Unlock private letters'}
              </h3>
              <p className="e2ee-unlock-desc">
                {autoUnlocking
                  ? 'Unlocking automatically on this device...'
                  : 'Enter your 6-digit Privacy PIN once on this device. Future letters will open automatically.'}
              </p>
              {!wrappedKey ? (
                <p className="e2ee-unlock-error" role="alert">
                  This letter does not include a readable copy for your account.
                </p>
              ) : autoUnlocking ? null : (
                <form className="e2ee-unlock-form" onSubmit={handleUnlockLetter}>
                  <label htmlFor="readerVaultPassphrase" className="field-caption">
                    Privacy PIN or existing key
                  </label>
                  <input
                    id="readerVaultPassphrase"
                    type="password"
                    className="e2ee-unlock-input"
                    placeholder="6-digit PIN or existing key"
                    autoComplete="current-password"
                    value={vaultPassphrase}
                    onChange={(e) => setVaultPassphrase(e.target.value)}
                    disabled={unlockBusy}
                  />
                  {unlockError && (
                    <p className="e2ee-unlock-error" role="alert">
                      {unlockError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="icon-btn btn-crimson e2ee-unlock-btn"
                    disabled={unlockBusy}
                  >
                    {unlockBusy ? 'Unlocking...' : 'Unlock'}
                  </button>
                  <button
                    type="button"
                    className="e2ee-forgot-toggle"
                    onClick={() => setShowForgotHelp((v) => !v)}
                  >
                    {hasKeyMismatch ? 'Can’t open this old letter?' : 'Forgot old PIN or key?'}
                  </button>
                  <div
                    className={`smooth-collapse${showForgotHelp ? ' is-open' : ''}`}
                    aria-hidden={!showForgotHelp}
                  >
                    <div className="smooth-collapse-inner">
                      <div className="e2ee-forgot-box">
                      <p className="e2ee-forgot-text">
                        Only you and the sender hold the keys to private letters, so there is no server reset. Check if it still opens on another browser or device, or ask {originHidden ? 'the sender' : letter.senderName} to resend it.
                      </p>
                      <div className="e2ee-forgot-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => {
                            onToggleArchive(letter);
                            handleClose();
                          }}
                        >
                          Archive letter
                        </button>
                      </div>
                      </div>
                    </div>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <>
              <LetterFlipBook
                ref={flipBookRef}
                headerSlot={
                  effectiveLetter.attachedTrack ? (
                    <LetterGramophoneBar
                      track={effectiveLetter.attachedTrack}
                      compact
                      attached
                      paperStock={effectiveLetter.paper}
                    />
                  ) : undefined
                }
                letterId={effectiveLetter.id}
                pages={pages}
                pageIdx={pageIdx}
                onPageChange={setPageIdx}
                onFolioSizeChange={handleFolioSizeChange}
                preferredHeight={preferredFolioHeight}
                activeSheetRef={sheetRef}
                renderSheet={(pageText, idx, total) => {
                  const sheetIsFirst = idx === 0;
                  const sheetIsLast = idx === total - 1;
                  return (
                    <div className="letter-sheet-frame reader-sheet-frame">
                      <div
                        className={`letter-sheet reader-clean-sheet ${effectiveLetter.paper} ${effectiveLetter.frame} ${effectiveLetter.ink} ${effectiveLetter.font}`}
                      >
                        <div className="reader-clean-dateline">
                          <span>
                            {originHidden
                              ? 'Origin hidden · Anonymous'
                              : `${originShort}, ${origin.region}`}
                          </span>
                          <span>{format1886Date(effectiveLetter.sentAtMs)}</span>
                        </div>

                        {sheetIsFirst ? (
                          effectiveLetter.salutation ? (
                            <div className="reader-salutation reader-clean-salutation">
                              {effectiveLetter.salutation}
                            </div>
                          ) : null
                        ) : (
                          <div className="reader-running-head">
                            <span>{effectiveLetter.senderName}</span>
                          </div>
                        )}

                        <div className="reader-body-text reader-clean-body">
                          <FormattedLetterText text={pageText} />
                        </div>

                        {sheetIsLast && (
                          <div className="reader-clean-signoff">
                            <div className="reader-clean-seal" aria-hidden="true">
                              <WaxSealSvg
                                sealId={effectiveLetter.seal}
                                initials={sealInitials}
                                size={30}
                                color={effectiveLetter.waxColor}
                              />
                            </div>
                            <div className="reader-clean-signature">
                              {effectiveLetter.closing && (
                                <div className="reader-closing">{effectiveLetter.closing}</div>
                              )}
                              <div className="signature-preview">{effectiveLetter.senderName}</div>
                            </div>
                          </div>
                        )}

                        {total > 1 && (
                          <div
                            className={`reader-sheet-page-num${sheetIsLast ? ' is-after-signoff' : ''}`}
                          >
                            {idx + 1} / {total}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }}
              />
            </>
          )}
        </div>

        <div className="reader-bottom-bar">
          <button
            type="button"
            className="icon-btn btn-crimson reader-bar-reply"
            onClick={() => onReply(letter)}
          >
            <ReplyIcon />
            <span>Reply</span>
          </button>

          <button
            type="button"
            className="icon-btn reader-bar-share"
            aria-label="Share or save letter image"
            title="Share letter as post or story image"
            disabled={isLockedEncrypted}
            onClick={() => {
              setMoreOpen(false);
              setShareOpen(true);
            }}
          >
            <ShareIcon />
            <span>Share</span>
          </button>

          <button
            type="button"
            className="icon-btn reader-bar-save"
            aria-label={letter.archived ? 'Return to Letterbox' : 'Move to Keepsakes'}
            onClick={() => onToggleArchive(letter)}
          >
            <KeepsakeIcon />
            <span>{letter.archived ? 'Saved' : 'Archive'}</span>
          </button>

          <div className="reader-more-wrap" ref={menuRef}>
            <button
              type="button"
              className={`icon-btn reader-bar-more${moreOpen ? ' active' : ''}`}
              aria-label="More letter actions"
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              onClick={() => setMoreOpen((v) => !v)}
            >
              <span>&bull;&bull;&bull;</span>
            </button>

            {moreOpen && (
              <div className="reader-more-menu" role="menu">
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
                  disabled={isLockedEncrypted}
                  onClick={async () => {
                    const text = `${effectiveLetter.salutation}\n\n${effectiveLetter.body}\n\n${effectiveLetter.closing}\n${effectiveLetter.senderName}`;
                    try {
                      await navigator.clipboard.writeText(text);
                      setCopiedText(true);
                      window.setTimeout(() => setCopiedText(false), 1800);
                    } catch {
                      setCopyFallbackText(text);
                    }
                    setMoreOpen(false);
                  }}
                >
                  {copiedText ? 'Copied' : 'Copy letter text'}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="reader-more-item"
                  disabled={exportingPng || isLockedEncrypted}
                  onClick={async () => {
                    setMoreOpen(false);
                    const ok = await confirm({
                      title: 'Download letter as PNG?',
                      message: `Download an image ("dakbaksho-letter-${effectiveLetter.id}.png") of this letter?`,
                      confirmLabel: 'Download PNG',
                      tone: 'primary',
                    });
                    if (!ok) return;
                    setExportingPng(true);
                    try {
                      const res = await exportLetterAsPng(effectiveLetter, sheetRef.current);
                      if (!res.ok) {
                        setExportError('Could not export letter as PNG. Please try again.');
                      }
                    } catch {
                      setExportError('Could not export letter as PNG. Please try again.');
                    } finally {
                      setExportingPng(false);
                    }
                  }}
                >
                  {exportingPng ? 'Downloading PNG...' : 'Download PNG'}
                </button>
                {letter.direction === 'incoming' && onBlockSender && (
                  <button
                    type="button"
                    role="menuitem"
                    className="reader-more-item danger"
                    onClick={() => {
                      setMoreOpen(false);
                      onBlockSender(letter);
                    }}
                  >
                    Block sender
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <LetterShareModal
          open={shareOpen && !isLockedEncrypted}
          letter={effectiveLetter}
          sheetRef={sheetRef}
          onClose={() => setShareOpen(false)}
        />
        <CopyFallbackModal
          open={Boolean(copyFallbackText)}
          title="Copy Letter Text"
          subtitle="Clipboard access is unavailable. Select and copy the text below."
          text={copyFallbackText ?? ''}
          onClose={() => setCopyFallbackText(null)}
        />
        <DispatchBannerStack
          items={
            exportError
              ? [
                  {
                    id: 'reader-export-error',
                    tone: 'info',
                    tag: 'Export',
                    message: exportError,
                    onDismiss: () => setExportError(null),
                  },
                ]
              : []
          }
        />
      </div>
    </div>,
    document.body
  );
}
