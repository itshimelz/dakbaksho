'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { getCityById } from '@/lib/constants/cities';
import { isOriginHidden } from '@/lib/postal/addressing';
import { FONT_MAP, FRAME_MAP, INK_MAP, PAPER_MAP } from '@/lib/constants/stationery';
import {
  format1886Date,
  formatDurationMs,
  formatPostalDateTime,
  getInitials,
  paginateLetterText,
} from '@/lib/postal/transit';
import {
  exportLetterAsPng,
  renderLetterPngBlob,
} from '@/lib/postal/export-letter-png';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  DownloadIcon,
  KeepsakeIcon,
  ReplyIcon,
  ShareIcon,
} from '@/components/icons/PostalIcons';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { FormattedLetterText } from '@/components/ui/FormattedLetterText';
import { StampSvg } from '@/components/postal/StampSvg';
import { LetterGramophoneBar } from '@/components/music/LetterGramophoneBar';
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
}) {
  const confirm = useConfirm();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [exportingPng, setExportingPng] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBlob, setShareBlob] = useState<Blob | null>(null);
  const [sharePreviewUrl, setSharePreviewUrl] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [copiedImage, setCopiedImage] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [requestingContact, setRequestingContact] = useState(false);
  const [pageIdx, setPageIdx] = useState(0);
  const [turnDir, setTurnDir] = useState<'next' | 'prev' | ''>('');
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

  const isEncrypted =
    letter?.encryptionVersion === 1 && Boolean(letter.encryptedPayload && letter.payloadIv);
  const wrappedKey =
    letter?.direction === 'incoming'
      ? (letter.recipientWrappedKey ?? null)
      : (letter?.senderWrappedKey ?? null);

  useEffect(() => {
    setPageIdx(0);
    setTurnDir('');
    setMoreOpen(false);
    setShareOpen(false);
    setShareStatus(null);
    setCopiedImage(false);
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

  const pages = useMemo(() => {
    if (!effectiveLetter || (isEncrypted && !decryptedContent)) return [''];
    const maxW = typeof window !== 'undefined' && window.innerWidth <= 720 ? 110 : 120;
    return paginateLetterText(effectiveLetter.body, maxW);
  }, [effectiveLetter, isEncrypted, decryptedContent]);

  useEffect(() => {
    if (!shareOpen || !effectiveLetter || (isEncrypted && !decryptedContent)) {
      setShareBlob(null);
      setSharePreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    let cancelled = false;
    setShareBusy(true);
    setShareStatus(null);

    void renderLetterPngBlob(effectiveLetter, sheetRef.current)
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
  }, [shareOpen, effectiveLetter, isEncrypted, decryptedContent]);

  useEffect(() => {
    return () => {
      setSharePreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, []);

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
  const origin = getCityById(letter.senderCity);
  const dest = getCityById(letter.recipientCity);
  const pMeta = PAPER_MAP[letter.paper];
  const fMeta = FRAME_MAP[letter.frame];
  const iMeta = INK_MAP[letter.ink];
  const fnMeta = FONT_MAP[letter.font] ?? FONT_MAP['font-literary'];
  const isFirst = pageIdx === 0;
  const isLast = pageIdx === pages.length - 1;
  const originShort = origin.name.split(' (')[0];
  const destShort = dest.name.split(' (')[0];
  const sealInitials =
    letter.senderType === 'ANONYMOUS' && letter.senderName === 'An Anonymous Correspondent'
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
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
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
              {originHidden ? 'Origin hidden' : originShort} &rarr; {destShort} · {format1886Date(letter.sentAtMs)}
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
            <button
              type="button"
              id="readerCloseBtn"
              className="icon-btn reader-close-icon"
              aria-label="Close letter"
              onClick={handleClose}
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        <div className="reader-scroll-body">
          {showDetails && (
            <div className="reader-details-drawer">
              <div className="reader-details-head">
                <div className="reader-details-lead">
                  <StampSvg stampId={letter.stamp} size={32} />
                  <div className="reader-details-heading-copy">
                    <div className="reader-details-title">Postal Details</div>
                    <div className="reader-details-summary">
                      {letter.carrier} · {originHidden ? 'Origin Hidden' : `${letter.distanceKm.toLocaleString()} km`} ·{' '}
                      {formatDurationMs(letter.arrivesAtMs - letter.sentAtMs)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="reader-details-hide-btn"
                  onClick={() => setShowDetails(false)}
                >
                  Close details
                </button>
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
          )}

          {isLockedEncrypted ? (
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
                  {showForgotHelp && (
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
                  )}
                </form>
              )}
            </div>
          ) : (
            <>
              {effectiveLetter.attachedTrack && (
                <LetterGramophoneBar track={effectiveLetter.attachedTrack} />
              )}
              <div
                key={`${effectiveLetter.id}-${pageIdx}`}
                className={`letter-sheet-frame reader-sheet-frame${
                  turnDir === 'next' ? ' page-turn-next' : turnDir === 'prev' ? ' page-turn-prev' : ''
                }`}
              >
                <div
                  ref={sheetRef}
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

                  {isFirst ? (
                    effectiveLetter.salutation ? (
                      <div className="reader-salutation reader-clean-salutation">
                        {effectiveLetter.salutation}
                      </div>
                    ) : null
                  ) : (
                    <div className="reader-running-head">
                      <span>{effectiveLetter.senderName}</span>
                      <span>
                        Sheet {pageIdx + 1} of {pages.length}
                      </span>
                    </div>
                  )}

                  <div className="reader-body-text reader-clean-body">
                    <FormattedLetterText text={pages[pageIdx]} />
                  </div>

                  {isLast ? (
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
                    <ArrowLeftIcon className="btn-svg-ico btn-ico-sm" />
                    <span>Prev</span>
                  </button>
                  <div className="reader-pager-status">
                    <span>
                      {pageIdx + 1} / {pages.length}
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
                    <span>Next</span>
                    <ArrowRightIcon className="btn-svg-ico btn-ico-sm" />
                  </button>
                </div>
              )}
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
            className="icon-btn reader-bar-save"
            aria-label={letter.archived ? 'Return to Letterbox' : 'Move to Keepsakes'}
            onClick={() => onToggleArchive(letter)}
          >
            <KeepsakeIcon />
            <span>{letter.archived ? 'In Keepsakes' : 'Archive'}</span>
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
                      window.prompt('Copy letter text:', text);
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
                      await exportLetterAsPng(effectiveLetter, sheetRef.current);
                    } finally {
                      setExportingPng(false);
                    }
                  }}
                >
                  {exportingPng ? 'Downloading PNG...' : 'Download PNG'}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="reader-more-item"
                  disabled={isLockedEncrypted}
                  onClick={() => {
                    setMoreOpen(false);
                    setShareStatus(null);
                    setCopiedImage(false);
                    setShareOpen(true);
                  }}
                >
                  Share post / story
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

        {shareOpen && !isLockedEncrypted && (
          <div
            className="reader-share-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Share letter as post or story"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShareOpen(false);
            }}
          >
            <div className="reader-share-dialog">
              <div className="reader-share-head">
                <div>
                  <h3 className="reader-share-title">Share letter image</h3>
                  <p className="reader-share-sub">Exact letter PNG · Ready for post or story</p>
                </div>
                <button
                  type="button"
                  className="icon-btn reader-close-icon"
                  aria-label="Close share dialog"
                  onClick={() => setShareOpen(false)}
                >
                  <CloseIcon />
                </button>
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
                <button
                  type="button"
                  className="icon-btn btn-crimson reader-share-primary"
                  disabled={shareBusy || !shareBlob}
                  onClick={async () => {
                    if (!shareBlob) return;
                    const filename = `dakbaksho-letter-${effectiveLetter.id}.png`;
                    const file = new File([shareBlob], filename, { type: 'image/png' });
                    const nav = typeof navigator !== 'undefined' ? navigator : null;
                    if (nav && typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
                      try {
                        await nav.share({
                          files: [file],
                          title: `Letter from ${effectiveLetter.senderName}`,
                          text: effectiveLetter.attachedTrack
                            ? `A letter via Dakbaksho · ♪ ${effectiveLetter.attachedTrack.title}`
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
                  <ShareIcon className="btn-svg-ico btn-ico-sm" />
                  <span>Share image</span>
                </button>

                <button
                  type="button"
                  className="icon-btn reader-share-secondary"
                  disabled={shareBusy || !shareBlob}
                  onClick={async () => {
                    await exportLetterAsPng(effectiveLetter, sheetRef.current);
                    setShareStatus('Saved PNG to your device.');
                  }}
                >
                  <DownloadIcon className="btn-svg-ico btn-ico-sm" />
                  <span>Save</span>
                </button>

                <button
                  type="button"
                  className="icon-btn reader-share-secondary"
                  disabled={shareBusy || !shareBlob}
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
                  {copiedImage ? (
                    <CheckIcon className="btn-svg-ico btn-ico-sm" />
                  ) : (
                    <CopyIcon className="btn-svg-ico btn-ico-sm" />
                  )}
                  <span>{copiedImage ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
