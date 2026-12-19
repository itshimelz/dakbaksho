'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import {
  FONT_MAP,
  FRAMES,
  INKS,
  INK_MAP,
  MAX_LETTER_WORDS,
  PAPER_MAP,
  PAPERS,
  SEALS,
  STAMPS,
  WAX_COLORS,
} from '@/lib/constants/stationery';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import {
  calculate1886Transit,
  format1886Date,
  formatDurationMinutes,
  getInitials,
} from '@/lib/postal/transit';
import { CornerFiligreeSvg } from '@/components/icons/PostalIcons';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { FontPicker } from '@/components/ui/FontPicker';
import { Popover } from '@/components/ui/Popover';
import { LocationPostOfficeField } from '@/components/ui/LocationPostOfficeField';
import type { PostalLocationState } from '@/lib/location/use-postal-location';
import { countWords } from '@/lib/atlas/atlas-engine';
import {
  formatPostalEmail,
  parsePostalAddress,
  POSTAL_EMAIL_DOMAIN,
  validateHandle,
} from '@/lib/postal/handles';
import { encryptLetterForPair } from '@/lib/security/e2ee';
import type { DeskContact, DeskDraft } from '@/types/desk';
import type { LetterRecord } from '@/types/postal';

export const WritingDesk = React.memo(function WritingDesk({
  draft,
  onDraftChange,
  contacts,
  onSaveContact,
  soundEnabled,
  replyLabel,
  onClearReply,
  isSignedIn = false,
  userPostalEmail = null,
  userEmail = null,
  userPoBox = null,
  postalLocation,
  onPreviewAtlas,
  onRequestDispatch,
}: {
  draft: DeskDraft;
  onDraftChange: (patch: Partial<DeskDraft>) => void;
  contacts: DeskContact[];
  onSaveContact: (contact: DeskContact) => void;
  soundEnabled: boolean;
  replyLabel: string | null;
  onClearReply: () => void;
  isSignedIn?: boolean;
  userPostalEmail?: string | null;
  userEmail?: string | null;
  userPoBox?: string | null;
  postalLocation: PostalLocationState;
  onPreviewAtlas: () => void;
  onRequestDispatch: (letter: LetterRecord) => void;
}) {
  const [openPopover, setOpenPopover] = useState<'stationery' | 'stamp' | 'address' | null>(null);
  const [mobilePane, setMobilePane] = useState<'write' | 'dispatch'>('write');
  const [draftPill, setDraftPill] = useState('Draft Saved');
  const [submitting, setSubmitting] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [verifyNonce, setVerifyNonce] = useState(0);
  const [addressStatus, setAddressStatus] = useState<{
    tone: 'idle' | 'checking' | 'ok' | 'warn' | 'err';
    label: string;
  }>({ tone: 'idle', label: '' });
  const [guestHandleStatus, setGuestHandleStatus] = useState<{
    tone: 'idle' | 'checking' | 'ok' | 'err';
    label: string;
  }>({ tone: 'idle', label: '' });
  const [showGuestHandle, setShowGuestHandle] = useState(() => Boolean(draft.guestHandle?.trim()));
  const [honeypot, setHoneypot] = useState('');
  const [isMutualContact, setIsMutualContact] = useState(false);
  const formLoadedAtRef = useRef<number>(Date.now());
  const stationeryTriggerRef = useRef<HTMLButtonElement | null>(null);
  const stampTriggerRef = useRef<HTMLButtonElement | null>(null);
  const addressTriggerRef = useRef<HTMLButtonElement | null>(null);

  const wordCount = useMemo(() => countWords(draft.body), [draft.body]);
  const isCouponReply = Boolean(draft.replyViaCoupon && draft.replyToId);
  const canUseExpress =
    isMutualContact && !draft.anonymous && !isCouponReply && Boolean(draft.recipientCity);
  const useExpress = canUseExpress && Boolean(draft.expressDelivery);
  const standardTransit = useMemo(
    () => (draft.recipientCity ? calculate1886Transit(draft.senderCity, draft.recipientCity) : null),
    [draft.senderCity, draft.recipientCity]
  );
  const expressPreview = useMemo(
    () =>
      canUseExpress
        ? calculate1886Transit(draft.senderCity, draft.recipientCity, { express: true })
        : null,
    [canUseExpress, draft.senderCity, draft.recipientCity]
  );
  const transit = useExpress && expressPreview ? expressPreview : standardTransit;
  const origin = getCityById(draft.senderCity);
  const dest = draft.recipientCity ? getCityById(draft.recipientCity) : null;
  const styleSummary = `${PAPER_MAP[draft.paper].label} · ${INK_MAP[draft.ink].label} · ${FONT_MAP[draft.font]?.label || 'Literary Serif'}`;
  const activeSenderDisplay = draft.anonymous
    ? (draft.anonymousAlias?.trim() || '')
    : draft.senderName;
  const monogram = `${getInitials(
    draft.anonymous ? activeSenderDisplay || 'A C' : draft.senderName
  )
    .split('')
    .join('. ')}. · ${new Date().getFullYear()}`;
  const todayLabel = useMemo(() => format1886Date(Date.now()), []);
  const arrivalLabel = useMemo(() => {
    if (!transit) return '';
    const targetMs = Date.now() + transit.durationMs;
    const d = new Date(targetMs);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${format1886Date(targetMs)} · ${hh}:${mm}`;
  }, [transit]);

  useEffect(() => {
    setDraftPill('Drafting...');
    const t = setTimeout(() => setDraftPill('Draft Saved'), 700);
    return () => clearTimeout(t);
  }, [draft]);

  const isSelfRecipient = useMemo(() => {
    const raw = draft.recipientIdentifier.trim();
    if (!raw) return false;
    const parsed = parsePostalAddress(raw);
    if (parsed.kind === 'external_email' && userEmail) {
      return parsed.email.toLowerCase() === userEmail.trim().toLowerCase();
    }
    if (parsed.kind === 'postal_email' && userPostalEmail) {
      return parsed.address.toLowerCase() === userPostalEmail.trim().toLowerCase();
    }
    if (parsed.kind === 'po_box' && userPoBox) {
      return parsed.code.toUpperCase() === userPoBox.trim().toUpperCase();
    }
    return false;
  }, [draft.recipientIdentifier, userEmail, userPostalEmail, userPoBox]);

  useEffect(() => {
    const raw = draft.recipientIdentifier.trim();
    if (!raw) {
      setIsMutualContact(false);
      setAddressStatus({ tone: 'idle', label: '' });
      if (!draft.replyToId && !draft.replyViaCoupon && draft.recipientCity) {
        onDraftChange({ recipientCity: '', expressDelivery: false });
      } else if (draft.expressDelivery) {
        onDraftChange({ expressDelivery: false });
      }
      return;
    }

    if (isSelfRecipient) {
      setIsMutualContact(false);
      if (draft.expressDelivery) onDraftChange({ expressDelivery: false });
      setAddressStatus({
        tone: 'err',
        label: 'You cannot send mail to your own email, handle, or PO Box.',
      });
      return;
    }

    const parsed = parsePostalAddress(raw);
    if (parsed.kind === 'external_email') {
      setIsMutualContact(false);
      if (draft.expressDelivery) onDraftChange({ expressDelivery: false });
      setAddressStatus({
        tone: 'warn',
        label: `Enter a verified PO Box or @${POSTAL_EMAIL_DOMAIN} handle.`,
      });
      return;
    }
    if (parsed.kind === 'invalid') {
      setIsMutualContact(false);
      if (draft.expressDelivery) onDraftChange({ expressDelivery: false });
      setAddressStatus({
        tone: 'warn',
        label: parsed.error,
      });
      return;
    }

    const lookupValue = parsed.kind === 'postal_email' ? parsed.address : parsed.code;
    const isPostalEmail = parsed.kind === 'postal_email';

    const controller = new AbortController();
    setAddressStatus({
      tone: 'checking',
      label: isPostalEmail ? `Verifying @${POSTAL_EMAIL_DOMAIN}...` : 'Verifying PO Box...',
    });
    const timer = window.setTimeout(async () => {
      const retryDelaysMs = [450, 1000, 2000];
      for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
        try {
          const res = await fetch(
            `/api/address/resolve?address=${encodeURIComponent(lookupValue)}`,
            { signal: controller.signal }
          );
          if (res.ok) {
            const data = (await res.json()) as {
              displayName?: string | null;
              destinationCitySlug?: string;
              acceptsAnonymous?: boolean;
              receivingPolicy?: string;
              hasPublicKey?: boolean;
              provisional?: boolean;
              isMutualContact?: boolean;
            };
            const mutual = Boolean(data.isMutualContact);
            setIsMutualContact(mutual);
            const draftPatch: Partial<DeskDraft> = {};
            if (!mutual && draft.expressDelivery) {
              draftPatch.expressDelivery = false;
            }
            if (data.destinationCitySlug && data.destinationCitySlug !== draft.recipientCity) {
              draftPatch.recipientCity = data.destinationCitySlug;
            }
            if (isPostalEmail && data.displayName && data.displayName !== draft.recipientName) {
              draftPatch.recipientName = data.displayName;
            }
            if (Object.keys(draftPatch).length > 0) {
              onDraftChange(draftPatch);
            }
            if (data.receivingPolicy === 'PAUSED') {
              setAddressStatus({ tone: 'warn', label: 'Recipient Mailbox Paused' });
            } else if (draft.anonymous && data.acceptsAnonymous === false) {
              setAddressStatus({
                tone: 'warn',
                label: 'Verified · Recipient Holds Anonymous Mail',
              });
            } else if (data.provisional) {
              setAddressStatus({
                tone: 'ok',
                label: `Verified @${POSTAL_EMAIL_DOMAIN} (Guest Hold)`,
              });
            } else {
              const prefix = isPostalEmail
                ? data.displayName
                  ? `Verified Handle · ${data.displayName}`
                  : `Verified @${POSTAL_EMAIL_DOMAIN}`
                : 'Verified PO Box · Identity Private';
              setAddressStatus({
                tone: 'ok',
                label: data.hasPublicKey ? `${prefix} · E2EE Ready` : prefix,
              });
            }
            return;
          }
          if (res.status === 404) {
            setIsMutualContact(false);
            if (draft.expressDelivery) onDraftChange({ expressDelivery: false });
            setAddressStatus({
              tone: 'err',
              label: isPostalEmail ? `@${POSTAL_EMAIL_DOMAIN} Address Not Found` : 'PO Box Not Found',
            });
            return;
          }
          if (res.status === 429) {
            if (attempt < retryDelaysMs.length) {
              const retryAfterSec = Number(res.headers.get('retry-after'));
              const waitMs =
                Number.isFinite(retryAfterSec) && retryAfterSec > 0
                  ? Math.min(retryAfterSec * 1000, 4000)
                  : retryDelaysMs[attempt];
              setAddressStatus({ tone: 'checking', label: 'Rate limited — retrying shortly...' });
              await new Promise((r) => window.setTimeout(r, waitMs));
              if (controller.signal.aborted) return;
              continue;
            }
            setAddressStatus({
              tone: 'err',
              label: 'Too many checks right now. Please wait a few seconds and retry.',
            });
            return;
          }
          if (res.status >= 500 && attempt < retryDelaysMs.length) {
            setAddressStatus({ tone: 'checking', label: 'Retrying verification...' });
            await new Promise((r) => window.setTimeout(r, retryDelaysMs[attempt]));
            if (controller.signal.aborted) return;
            continue;
          }
        } catch {
          if (controller.signal.aborted) return;
          if (attempt < retryDelaysMs.length) {
            setAddressStatus({ tone: 'checking', label: 'Retrying verification...' });
            await new Promise((r) => window.setTimeout(r, retryDelaysMs[attempt]));
            if (controller.signal.aborted) return;
            continue;
          }
        }
      }

      setIsMutualContact(false);
      setAddressStatus({
        tone: 'err',
        label: 'Unable to verify recipient address right now.',
      });
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    draft.recipientIdentifier,
    draft.anonymous,
    draft.recipientCity,
    draft.expressDelivery,
    draft.replyToId,
    draft.replyViaCoupon,
    isSelfRecipient,
    verifyNonce,
    contacts,
    onDraftChange,
  ]);

  useEffect(() => {
    if (isSignedIn || draft.anonymous) {
      setGuestHandleStatus({ tone: 'idle', label: '' });
      return;
    }
    const raw = (draft.guestHandle ?? '').trim();
    if (!raw) {
      setGuestHandleStatus({ tone: 'idle', label: '' });
      return;
    }
    const localCheck = validateHandle(raw, { isGuest: true });
    if (!localCheck.valid) {
      setGuestHandleStatus({ tone: 'err', label: localCheck.error ?? 'Invalid handle.' });
      return;
    }

    const controller = new AbortController();
    setGuestHandleStatus({ tone: 'checking', label: 'Checking availability...' });
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/handles/check?handle=${encodeURIComponent(localCheck.handle!)}&guest=1`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as { available?: boolean; reason?: string; postalEmail?: string };
          if (data.available) {
            setGuestHandleStatus({
              tone: 'ok',
              label: `${data.postalEmail ?? formatPostalEmail(localCheck.handle!)} available (7-day guest hold)`,
            });
          } else {
            setGuestHandleStatus({
              tone: 'err',
              label: data.reason ?? 'Address unavailable.',
            });
          }
          return;
        }
      } catch {
        if (controller.signal.aborted) return;
      }
      setGuestHandleStatus({
        tone: 'ok',
        label: `${localCheck.postalEmail} ready to claim on dispatch`,
      });
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draft.guestHandle, draft.anonymous, isSignedIn]);

  function pickStyle(patch: Partial<DeskDraft>, sound: 'paper' | 'stamp' = 'paper') {
    onDraftChange(patch);
    playVintageSound(sound, soundEnabled);
  }

  useEffect(() => {
    setDispatchError(null);
  }, [draft.body, draft.recipientIdentifier, draft.guestHandle, draft.anonymous, draft.replyViaCoupon]);

  async function handleDispatch() {
    if (submitting) return;
    setDispatchError(null);

    if (!draft.body.trim()) {
      setDispatchError('Please write your letter before dispatching.');
      setMobilePane('write');
      return;
    }
    if (wordCount > MAX_LETTER_WORDS) {
      setDispatchError(`Letters may not exceed ${MAX_LETTER_WORDS} words.`);
      setMobilePane('write');
      return;
    }

    const guestHandleTrimmed = !isSignedIn && !draft.anonymous ? (draft.guestHandle ?? '').trim() : '';
    if (guestHandleTrimmed) {
      const handleCheck = validateHandle(guestHandleTrimmed, { isGuest: true });
      if (!handleCheck.valid) {
        setDispatchError(handleCheck.error || 'Please fix your optional reply handle.');
        return;
      }
    }

    if (!isCouponReply) {
      const ident = draft.recipientIdentifier.trim();
      if (!ident) {
        setDispatchError(`Please enter a recipient PO Box code or @${POSTAL_EMAIL_DOMAIN} handle.`);
        return;
      }
      if (isSelfRecipient) {
        setDispatchError('You cannot send mail to your own email address, handle, or PO Box.');
        return;
      }
      const parsedIdent = parsePostalAddress(ident);
      if (parsedIdent.kind === 'invalid') {
        setDispatchError(parsedIdent.error);
        return;
      }
      if (addressStatus.tone === 'checking') {
        setDispatchError('Still verifying recipient address. Please try again in a moment.');
        return;
      }
      if (addressStatus.tone === 'err') {
        setDispatchError(addressStatus.label || 'Recipient PO Box or handle does not exist yet.');
        return;
      }
    }

    setSubmitting(true);
    const effectiveSenderName = draft.anonymous
      ? (draft.anonymousAlias?.trim() || 'An Anonymous Correspondent')
      : draft.senderName.trim() ||
        (guestHandleTrimmed ? formatPostalEmail(guestHandleTrimmed) : '') ||
        'A Guest Correspondent';
    const effectiveRecipientName =
      draft.recipientName.trim() ||
      draft.recipientIdentifier.trim() ||
      'Correspondent';
    const effectiveSalutation = draft.salutation.trim() || 'Dear Correspondent,';
    const effectiveClosing = draft.closing.trim() || 'Yours faithfully,';
    const clientDispatchId = crypto.randomUUID();
    const now = Date.now();
    const effectiveRecipientCity = draft.recipientCity || draft.senderCity;
    const effectiveTransit = transit ?? calculate1886Transit(draft.senderCity, effectiveRecipientCity);
    const letter: LetterRecord = {
      id: clientDispatchId,
      direction: 'outgoing',
      senderType: draft.anonymous ? 'ANONYMOUS' : 'USER',
      senderName: effectiveSenderName,
      senderCity: draft.senderCity,
      recipientName: effectiveRecipientName,
      recipientCity: effectiveRecipientCity,
      recipientPoBoxCode: draft.recipientIdentifier || undefined,
      salutation: effectiveSalutation,
      body: draft.body,
      closing: effectiveClosing,
      paper: draft.paper,
      frame: draft.frame,
      ink: draft.ink,
      font: draft.font,
      stamp: draft.stamp,
      seal: draft.seal,
      waxColor: draft.waxColor,
      sentAtMs: now,
      arrivesAtMs: now + effectiveTransit.durationMs,
      distanceKm: effectiveTransit.distanceKm,
      leagues: effectiveTransit.leagues,
      carrier: effectiveTransit.carrier,
      totalHours: effectiveTransit.totalHours,
      postage: effectiveTransit.postage,
      opened: false,
      archived: false,
      collected: true,
      deliveryState: 'QUEUED',
      version: 1,
      replyToId: draft.replyToId,
    };

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    try {
      const ident = draft.recipientIdentifier.trim();
      const parsedRecipient = ident ? parsePostalAddress(ident) : null;
      const guestHandleClean = !isSignedIn && !draft.anonymous ? (draft.guestHandle ?? '').trim() : '';
      const basePayload = {
        clientDispatchId,
        anonymous: draft.anonymous,
        senderName: draft.anonymous ? (draft.anonymousAlias?.trim() ?? '') : letter.senderName,
        senderCity: draft.senderCity,
        ...(guestHandleClean ? { guestHandle: guestHandleClean } : {}),
        ...(!isSignedIn ? { honeypot, formLoadedAtMs: formLoadedAtRef.current } : {}),
        recipientIdentifier: isCouponReply ? undefined : ident || undefined,
        replyToLetterId: draft.replyToId ?? null,
        replyViaCoupon: isCouponReply,
        expressDelivery: useExpress,
        recipientName: effectiveRecipientName,
        recipientCity: draft.recipientCity,
        stationery: {
          paper: draft.paper,
          frame: draft.frame,
          ink: draft.ink,
          font: draft.font,
          stamp: draft.stamp,
          seal: draft.seal,
          waxColor: draft.waxColor,
        },
      };

      let requestBody: Record<string, unknown> = {
        ...basePayload,
        encryptionVersion: 0,
        salutation: effectiveSalutation,
        body: draft.body,
        closing: effectiveClosing,
      };

      if (
        parsedRecipient &&
        (parsedRecipient.kind === 'po_box' || parsedRecipient.kind === 'postal_email') &&
        typeof window !== 'undefined' &&
        window.crypto?.subtle
      ) {
        const keyLookup =
          parsedRecipient.kind === 'postal_email'
            ? parsedRecipient.address
            : parsedRecipient.code;
        const pubRes = await fetch(
          `/api/users/public-key?address=${encodeURIComponent(keyLookup)}`,
          { signal: controller.signal }
        );
        if (pubRes.ok) {
          const { publicKeyJwk: recipientPub } = (await pubRes.json()) as {
            publicKeyJwk?: JsonWebKey;
          };
          if (recipientPub) {
            let senderPub: JsonWebKey | null = null;
            if (!draft.anonymous) {
              const meRes = await fetch('/api/users/keys', { signal: controller.signal });
              if (meRes.ok) {
                const meData = (await meRes.json()) as { publicKeyJwk?: JsonWebKey };
                senderPub = meData.publicKeyJwk ?? null;
              }
            }
            const envelope = await encryptLetterForPair(
              { salutation: effectiveSalutation, body: draft.body, closing: effectiveClosing },
              recipientPub,
              senderPub
            );
            requestBody = {
              ...basePayload,
              ...envelope,
              wordCount,
            };
          }
        }
      }

      const res = await fetch('/api/letters/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify(requestBody),
      });
      if (!res.ok) {
        const contentType = res.headers.get('content-type') || '';
        const errData = contentType.includes('application/json')
          ? ((await res.json().catch(() => ({}))) as { error?: string })
          : {};
        const fallback =
          res.status === 404
            ? 'Recipient PO Box or handle does not exist yet.'
            : res.status === 429
              ? 'Too many letters sent. Please wait a moment and try again.'
              : res.status >= 500
                ? 'Postal server is temporarily unavailable. Please try again.'
                : `Unable to dispatch letter (HTTP ${res.status}).`;
        const msg = errData.error || fallback;
        if (res.status === 404) {
          setAddressStatus({ tone: 'err', label: msg });
        }
        setDispatchError(msg);
        return;
      }

      const dispatchData = (await res.json().catch(() => ({}))) as {
        letterId?: string | null;
        replyCoupon?: string | null;
      };
      setDispatchError(null);
      onRequestDispatch({
        ...letter,
        id: dispatchData.letterId || letter.id,
        replyCoupon: dispatchData.replyCoupon ?? null,
      });
    } catch {
      setDispatchError('Unable to reach the postal server. Please try again.');
    } finally {
      window.clearTimeout(timeoutId);
      setSubmitting(false);
    }
  }

  return (
    <main id="view-desk" className="view-panel active" style={{ display: 'contents' }}>
      <div id="deskMobileSubtabs" className="desk-mobile-subtabs" role="tablist" aria-label="Desk Sections">
        <button
          type="button"
          className={`desk-subtab${mobilePane === 'write' ? ' active' : ''}`}
          data-desk-pane="write"
          role="tab"
          aria-selected={mobilePane === 'write'}
          onClick={() => setMobilePane('write')}
        >
          <span>1. Write Letter</span>
        </button>
        <button
          type="button"
          className={`desk-subtab${mobilePane === 'dispatch' ? ' active' : ''}`}
          data-desk-pane="dispatch"
          role="tab"
          aria-selected={mobilePane === 'dispatch'}
          onClick={() => setMobilePane('dispatch')}
        >
          <span>2. Dispatch Room</span>
        </button>
      </div>

      <div id="deskGrid" className="desk-grid" data-mobile-pane={mobilePane}>
        <section id="deskWritePane" aria-label="Letter Composition Desk">
          {replyLabel && (
            <div id="replyContextBar" className="reply-context-bar visible" role="status">
              <span id="replyContextLabel">{replyLabel}</span>
              <button type="button" id="clearReplyContextBtn" className="popover-close" onClick={onClearReply}>
                Clear
              </button>
            </div>
          )}

          <div className="desk-toolbar">
            <div className="popover-group">
              <div className="popover-anchor">
                <button
                  ref={stationeryTriggerRef}
                  type="button"
                  className={`popover-trigger${openPopover === 'stationery' ? ' open' : ''}`}
                  aria-expanded={openPopover === 'stationery'}
                  onClick={() => setOpenPopover(openPopover === 'stationery' ? null : 'stationery')}
                >
                  <span>Stationery &amp; Ink</span>
                  <span aria-hidden="true">▾</span>
                </button>
                <Popover
                  open={openPopover === 'stationery'}
                  onClose={() => setOpenPopover(null)}
                  title="Stationery & Script"
                  triggerRef={stationeryTriggerRef}
                >
                  <div className="popover-section">
                    <span className="field-caption">Paper Stock</span>
                    <div className="swatch-row">
                      {PAPERS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className={`choice-chip${draft.paper === p.id ? ' active' : ''}`}
                          onClick={() => pickStyle({ paper: p.id })}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="popover-section">
                    <span className="field-caption">Border Style</span>
                    <div className="swatch-row">
                      {FRAMES.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className={`choice-chip${draft.frame === f.id ? ' active' : ''}`}
                          onClick={() => pickStyle({ frame: f.id })}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="popover-section">
                    <span className="field-caption">Fountain Ink</span>
                    <div className="swatch-row">
                      {INKS.map((i) => (
                        <button
                          key={i.id}
                          type="button"
                          className={`choice-chip${draft.ink === i.id ? ' active' : ''}`}
                          onClick={() => pickStyle({ ink: i.id })}
                        >
                          <span className="color-dot" style={{ backgroundColor: i.hex }} />
                          {i.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="popover-section">
                    <span className="field-caption">Letter Script (English &amp; বাংলা)</span>
                    <FontPicker
                      compact
                      value={draft.font}
                      onChange={(font) => pickStyle({ font })}
                    />
                  </div>
                </Popover>
              </div>

              <div className="popover-anchor">
                <button
                  ref={stampTriggerRef}
                  type="button"
                  className={`popover-trigger${openPopover === 'stamp' ? ' open' : ''}`}
                  aria-expanded={openPopover === 'stamp'}
                  onClick={() => setOpenPopover(openPopover === 'stamp' ? null : 'stamp')}
                >
                  <span>Stamp &amp; Wax Seal</span>
                  <span aria-hidden="true">▾</span>
                </button>
                <Popover
                  open={openPopover === 'stamp'}
                  onClose={() => setOpenPopover(null)}
                  title="Postage & Wax Seal"
                  triggerRef={stampTriggerRef}
                >
                  <div className="popover-section">
                    <span className="field-caption">1880s Engraved Stamp</span>
                    <div className="stamp-grid">
                      {STAMPS.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className={`stamp-btn${draft.stamp === s.id ? ' active' : ''}`}
                          onClick={() => pickStyle({ stamp: s.id }, 'stamp')}
                        >
                          <StampSvg stampId={s.id} size={32} />
                          <span className="stamp-caption">{s.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="popover-section">
                    <span className="field-caption">Wax Seal Emblem</span>
                    <div className="seal-grid">
                      {SEALS.map((se) => (
                        <button
                          key={se.id}
                          type="button"
                          className={`seal-btn${draft.seal === se.id ? ' active' : ''}`}
                          onClick={() => pickStyle({ seal: se.id }, 'stamp')}
                        >
                          <WaxSealSvg
                            sealId={se.id}
                            initials={
                              draft.anonymous
                                ? activeSenderDisplay
                                  ? getInitials(activeSenderDisplay)
                                  : 'AN'
                                : getInitials(draft.senderName || 'G')
                            }
                            size={28}
                            color={draft.waxColor}
                          />
                          <span className="stamp-caption">{se.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="popover-section">
                    <span className="field-caption">Sealing Wax Color</span>
                    <div className="swatch-row">
                      {WAX_COLORS.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          className={`choice-chip${draft.waxColor === w.id ? ' active' : ''}`}
                          onClick={() => pickStyle({ waxColor: w.id }, 'stamp')}
                        >
                          <span className="color-dot" style={{ backgroundColor: w.id }} />
                          {w.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </Popover>
              </div>
            </div>
          </div>

          <div className="letter-sheet-frame">
            <div
              id="letterSheet"
              className={`letter-sheet ${draft.paper} ${draft.frame} ${draft.ink} ${draft.font}`}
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
                <span id="letterheadMonogram" className="letterhead-monogram">
                  {monogram}
                </span>
              </div>

              <div className="letter-dateline">
                <span id="sheetOriginPreview" className="sheet-origin-label">
                  {origin.name}, {origin.region}
                </span>
                <span id="sheetDatePreview" className="sheet-date-label">
                  {todayLabel}
                </span>
              </div>

              <div>
                <label htmlFor="letterSalutation" className="field-caption">
                  Salutation
                </label>
                <input
                  id="letterSalutation"
                  type="text"
                  className="vintage-input salutation-input"
                  value={draft.salutation}
                  onChange={(e) => onDraftChange({ salutation: e.target.value })}
                  placeholder="My Dearest Friend,"
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <label htmlFor="letterBody" className="field-caption" style={{ marginBottom: 0 }}>
                    Correspondence
                  </label>
                  {!draft.body.trim() ? (
                    <button
                      type="button"
                      className="icon-btn compact-chip-btn"
                      onClick={() =>
                        onDraftChange({
                          body: 'I write this note by candlelight to send warm regards across the miles. I hope this letter finds you in good health and spirits.',
                        })
                      }
                    >
                      Starter Note
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="icon-btn compact-chip-btn"
                      onClick={() => onDraftChange({ body: '' })}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <textarea
                  id="letterBody"
                  className="vintage-textarea"
                  placeholder="Write by candlelight. Press Ctrl+Enter to proceed to Dispatch..."
                  value={draft.body}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && draft.body.trim()) {
                      e.preventDefault();
                      setMobilePane('dispatch');
                    }
                  }}
                  onChange={(e) => {
                    if (countWords(e.target.value) <= MAX_LETTER_WORDS) {
                      onDraftChange({ body: e.target.value });
                    }
                  }}
                />
              </div>

              <div className="letter-signoff-block">
                <div className="signoff-right">
                  <label htmlFor="letterClosing" className="field-caption" style={{ textAlign: 'right' }}>
                    Closing
                  </label>
                  <input
                    id="letterClosing"
                    type="text"
                    className="vintage-input closing-input"
                    value={draft.closing}
                    onChange={(e) => onDraftChange({ closing: e.target.value })}
                    placeholder="Yours faithfully,"
                  />
                  <div id="signaturePreview" className="signature-preview">
                    {draft.anonymous
                      ? activeSenderDisplay || 'An Anonymous Correspondent'
                      : draft.senderName}
                  </div>
                </div>
                <div className="signoff-left-group">
                  <img
                    className="desk-pen-art"
                    src="/assets/images/fountain-pen-inkwell.webp"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    aria-hidden="true"
                  />
                  <div className="word-limit-wrap">
                    <div id="wordCountDisplay" className="word-count">
                      {wordCount} / {MAX_LETTER_WORDS} words
                      {wordCount > 0 ? ` · ~${Math.max(1, Math.ceil(wordCount / 180))} min read` : ''}
                    </div>
                    <div className="word-limit-bar" aria-hidden="true">
                      <div
                        id="wordLimitFill"
                        className="word-limit-fill"
                        style={{ transform: `scaleX(${Math.min(1, wordCount / MAX_LETTER_WORDS)})` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="desk-sheet-statusbar">
            <span id="draftStatusPill" className="draft-pill">
              {draftPill}
            </span>
            <div id="activeStyleSummary" className="desk-style-summary">
              {styleSummary}
            </div>
          </div>

          <button
            type="button"
            id="mobileGoDispatchBtn"
            className="mobile-next-dispatch-btn"
            onClick={() => setMobilePane('dispatch')}
          >
            Continue to Dispatch Room →
          </button>
        </section>

        <aside id="deskDispatchPane" className="side-panel" aria-label="Envelope Addressing and Postal Dispatch">
          <div className="desk-envelope-preview" aria-label="Live Envelope Preview">
            <svg className="env-seam-bg" viewBox="0 0 360 190" preserveAspectRatio="none" fill="none" aria-hidden="true">
              <path d="M0 0L180 96L360 0" stroke="#5A4B3F" strokeWidth="1.1" strokeDasharray="4 3" />
              <path d="M0 190L132 96M360 190L228 96" stroke="#5A4B3F" strokeWidth="0.9" strokeDasharray="3 3" />
            </svg>
            <div className="desk-env-top">
              <div className="desk-env-return">
                <div id="previewReturnName">
                  {draft.anonymous
                    ? (activeSenderDisplay || 'ANONYMOUS DISPATCH').toUpperCase()
                    : draft.senderName.toUpperCase()}
                </div>
                <div id="previewReturnCity">{origin.name.toUpperCase()}</div>
              </div>
              <div className="desk-env-stamp-wrap">
                <svg className="desk-env-postmark" viewBox="0 0 74 46" fill="none" aria-hidden="true">
                  <circle cx="22" cy="23" r="19" stroke="currentColor" strokeWidth="1.2" />
                  <circle cx="22" cy="23" r="14.5" stroke="currentColor" strokeWidth="0.7" strokeDasharray="2 1.5" />
                  <text
                    id="postmarkCityLabel"
                    x="22"
                    y="19"
                    textAnchor="middle"
                    fontFamily="monospace"
                    fontSize="5.6"
                    fontWeight="700"
                    fill="currentColor"
                  >
                    {origin.name.split(' ')[0].slice(0, 8).toUpperCase()}
                  </text>
                  <text
                    x="22"
                    y="28.5"
                    textAnchor="middle"
                    fontFamily="monospace"
                    fontSize="6.4"
                    fontWeight="700"
                    fill="currentColor"
                  >
                    1886
                  </text>
                  <path
                    d="M41 13Q49 10 56 13T72 13M42 19Q50 16 57 19T73 19M42 25Q50 22 57 25T73 25M41 31Q49 28 56 31T72 31"
                    stroke="currentColor"
                    strokeWidth="1"
                  />
                </svg>
                <div id="previewStampSlot">
                  <StampSvg stampId={draft.stamp} size={38} />
                </div>
              </div>
            </div>
            <div className="desk-env-address">
              <div id="previewToName" className="desk-env-to">
                {draft.recipientName || 'Recipient'}
              </div>
              <div id="previewToCity" className="desk-env-city">
                {dest ? `${dest.name} · ${dest.postCode}` : 'Awaiting recipient address'}
              </div>
            </div>
            <div className="desk-env-bottom">
              <span id="previewCarrierTag" className="envelope-mode-badge" style={{ margin: 0 }}>
                {transit ? transit.carrier : 'Carrier pending'}
              </span>
              <div id="previewSealSlot">
                <WaxSealSvg
                  sealId={draft.seal}
                  initials={
                    draft.anonymous
                      ? activeSenderDisplay
                        ? getInitials(activeSenderDisplay)
                        : 'AN'
                      : getInitials(draft.senderName || 'G')
                  }
                  size={34}
                  color={draft.waxColor}
                />
              </div>
            </div>
          </div>

          <div className="postcard-sheet">
            <div className="postcard-header">
              <div className="postcard-title-group">
                <span className="postcard-kicker">Universal Postal Union · 1886</span>
                <h2 className="postcard-heading">Post Card</h2>
              </div>
              <svg className="desk-env-postmark postcard-cancel-art" viewBox="0 0 74 46" fill="none" aria-hidden="true">
                <circle cx="22" cy="23" r="19" stroke="currentColor" strokeWidth="1.2" />
                <circle cx="22" cy="23" r="14.5" stroke="currentColor" strokeWidth="0.7" strokeDasharray="2 1.5" />
                <text
                  x="22"
                  y="19"
                  textAnchor="middle"
                  fontFamily="monospace"
                  fontSize="5.6"
                  fontWeight="700"
                  fill="currentColor"
                >
                  {origin.name.split(' ')[0].slice(0, 8).toUpperCase()}
                </text>
                <text
                  x="22"
                  y="28.5"
                  textAnchor="middle"
                  fontFamily="monospace"
                  fontSize="6.4"
                  fontWeight="700"
                  fill="currentColor"
                >
                  1886
                </text>
                <path
                  d="M41 13Q49 10 56 13T72 13M42 19Q50 16 57 19T73 19M42 25Q50 22 57 25T73 25M41 31Q49 28 56 31T72 31"
                  stroke="currentColor"
                  strokeWidth="1"
                />
              </svg>
              <div className="postcard-stamp-box" aria-hidden="true">
                <StampSvg stampId={draft.stamp} size={38} />
              </div>
            </div>

            <div className="postcard-body">
              <div className="postcard-left">
                <label className="desk-anonymous-toggle">
                  <input
                    type="checkbox"
                    className="vintage-checkbox"
                    checked={draft.anonymous}
                    onChange={(e) => onDraftChange({ anonymous: e.target.checked })}
                  />
                  <span>SEND ANONYMOUSLY (HIDE NAME &amp; @{POSTAL_EMAIL_DOMAIN.toUpperCase()} HANDLE)</span>
                </label>

                <div className="route-party-box postcard-party">
                  <span className="route-party-badge">From · Sender</span>
                  <div className="postcard-sender-fields">
                    <div>
                      <label htmlFor="senderName" className="field-caption">
                        {draft.anonymous ? 'Pen Name / Sign-Off (Optional)' : 'Your Name (Editable)'}
                      </label>
                      <input
                        id="senderName"
                        type="text"
                        className="postcard-line-input"
                        value={draft.anonymous ? (draft.anonymousAlias ?? '') : draft.senderName}
                        onChange={(e) =>
                          draft.anonymous
                            ? onDraftChange({ anonymousAlias: e.target.value })
                            : onDraftChange({ senderName: e.target.value })
                        }
                        placeholder={
                          draft.anonymous
                            ? 'Optional alias (blank = Anonymous)'
                            : 'Your name or pen name'
                        }
                      />
                    </div>
                    <div>
                      <LocationPostOfficeField
                        label="Origin Post Office"
                        cityId={draft.senderCity}
                        location={postalLocation}
                        compact
                      />
                    </div>
                  </div>
                  {draft.anonymous && (
                    <div className="anon-notice-box" role="status">
                      {isSignedIn ? (
                        <>
                          <strong>Identity hidden.</strong> Your name, @{POSTAL_EMAIL_DOMAIN} handle, and PO Box are never shared &mdash; any replies will still arrive privately in your Letterbox.
                        </>
                      ) : (
                        <>
                          <strong>Identity hidden.</strong> Your name and details are never shared &mdash; after posting, you&rsquo;ll receive a private link to check for replies.
                        </>
                      )}
                    </div>
                  )}
                  {isSignedIn && userPostalEmail && !draft.anonymous && (
                    <div className="addr-resolve-pill tone-ok" style={{ marginTop: 8 }}>
                      From: {userPostalEmail}
                    </div>
                  )}
                  {!isSignedIn && !draft.anonymous && (
                    <div style={{ marginTop: 8 }}>
                      {!showGuestHandle ? (
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: '100%', justifyContent: 'space-between', fontSize: '0.64rem', padding: '6px 10px' }}
                          onClick={() => setShowGuestHandle(true)}
                        >
                          <span>Optional: reserve a @{POSTAL_EMAIL_DOMAIN} reply address</span>
                          <span>+</span>
                        </button>
                      ) : (
                        <>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <label htmlFor="guestHandleInput" className="field-caption" style={{ marginBottom: 0 }}>
                              Reply Handle (7-Day Hold)
                            </label>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ padding: '2px 7px', fontSize: '0.58rem' }}
                              onClick={() => {
                                setShowGuestHandle(false);
                                onDraftChange({ guestHandle: '' });
                              }}
                            >
                              Hide
                            </button>
                          </div>
                          <div className="handle-input-row" style={{ marginTop: 4 }}>
                            <input
                              id="guestHandleInput"
                              type="text"
                              className="postcard-line-input"
                              value={draft.guestHandle ?? ''}
                              onChange={(e) => onDraftChange({ guestHandle: e.target.value })}
                              placeholder="yourname"
                              autoComplete="off"
                              spellCheck={false}
                            />
                            <span className="handle-domain-suffix">@{POSTAL_EMAIL_DOMAIN}</span>
                          </div>
                          {guestHandleStatus.tone !== 'idle' && (
                            <div className={`addr-resolve-pill tone-${guestHandleStatus.tone}`} role="status">
                              {guestHandleStatus.label}
                            </div>
                          )}
                        </>
                      )}
                      <input
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        aria-hidden="true"
                        value={honeypot}
                        onChange={(e) => setHoneypot(e.target.value)}
                        style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }}
                      />
                    </div>
                  )}
                </div>

                <div className="dispatch-slip postcard-calc" aria-live="polite">
                  <div className="dispatch-slip-header">
                    <span className="field-caption" style={{ margin: 0, color: 'var(--ink-primary)' }}>
                      1886 Postal Calculation
                    </span>
                    <span className={`dispatch-tag${useExpress ? ' is-express' : ''}`}>
                      {useExpress ? 'Express Courier' : 'Auto-Calculated'}
                    </span>
                  </div>
                  {canUseExpress && expressPreview && standardTransit && (
                    <label className={`express-toggle-row${useExpress ? ' active' : ''}`}>
                      <div className="express-toggle-copy">
                        <span className="express-toggle-title">Express Delivery · Mutual Contact</span>
                        <span className="express-toggle-desc">
                          Arrives in {formatDurationMinutes(expressPreview.totalMinutes)} instead of{' '}
                          {formatDurationMinutes(standardTransit.totalMinutes)}
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        className="vintage-switch"
                        checked={useExpress}
                        onChange={(e) => onDraftChange({ expressDelivery: e.target.checked })}
                      />
                    </label>
                  )}
                  <div className="dispatch-route-strip" aria-label="Route Summary">
                    <div className="dispatch-route-node">
                      <span id="routeStripFromCity" className="dispatch-route-city">
                        {origin.name.split(' (')[0]}
                      </span>
                      <span id="routeStripFromCode" className="dispatch-route-code">
                        {origin.postCode}
                      </span>
                    </div>
                    <div className="dispatch-route-mid" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                        <path
                          d="M2 8H13M10 4.5L13.5 8L10 11.5"
                          stroke="currentColor"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                    <div className="dispatch-route-node dest">
                      <span id="routeStripToCity" className="dispatch-route-city">
                        {dest ? dest.name.split(' (')[0] : 'Not selected'}
                      </span>
                      <span id="routeStripToCode" className="dispatch-route-code">
                        {dest ? dest.postCode : '—'}
                      </span>
                    </div>
                  </div>
                  <div className="dispatch-row">
                    <span className="dispatch-label">Great-Circle Distance</span>
                    <span id="calcDistance" className="dispatch-value">
                      {transit ? `${transit.distanceKm.toLocaleString()} km (${transit.leagues} leagues)` : '—'}
                    </span>
                  </div>
                  <div className="dispatch-row">
                    <span className="dispatch-label">Assigned Carrier</span>
                    <span id="calcCarrier" className="dispatch-value">
                      {transit ? transit.carrier : '—'}
                    </span>
                  </div>
                  <div className="dispatch-row">
                    <span className="dispatch-label">1886 Transit &amp; Arrival</span>
                    <span id="calcArrival" className="dispatch-value">
                      {transit ? `${formatDurationMinutes(transit.totalMinutes)} · ${arrivalLabel}` : '—'}
                    </span>
                  </div>
                  <div className="dispatch-row">
                    <span className="dispatch-label">1886 Postage Rate</span>
                    <span className="dispatch-value">
                      <span id="calcPostage">{transit ? transit.postage : '—'}</span>
                      {transit && <span className="postage-paid-chip">Paid</span>}
                    </span>
                  </div>
                  <button
                    type="button"
                    id="previewOnAtlasBtn"
                    className="icon-btn"
                    style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}
                    disabled={!dest}
                    onClick={onPreviewAtlas}
                  >
                    View Animated Route on 2D / 3D Atlas
                  </button>
                </div>
              </div>

              <div className="postcard-right">
                <div className="postcard-to-header">
                  <span className="route-party-badge to-badge">To · Recipient</span>
                  <div className="popover-anchor">
                    <button
                      ref={addressTriggerRef}
                      type="button"
                      className={`popover-trigger${openPopover === 'address' ? ' open' : ''}`}
                      style={{ padding: '3px 8px', fontSize: '0.64rem' }}
                      aria-expanded={openPopover === 'address'}
                      onClick={() => setOpenPopover(openPopover === 'address' ? null : 'address')}
                    >
                      <span>Address Book</span>
                      <span aria-hidden="true">▾</span>
                    </button>
                    <Popover
                      open={openPopover === 'address'}
                      onClose={() => setOpenPopover(null)}
                      title="1886 Address Book"
                      align="right"
                      triggerRef={addressTriggerRef}
                    >
                      <div id="addressBookList" className="address-book-list">
                        {contacts.map((c) => (
                          <button
                            key={`${c.name}-${c.poBox}`}
                            type="button"
                            className="address-book-item"
                            onClick={() => {
                              onDraftChange({
                                recipientName: c.name,
                                recipientCity: c.city,
                                recipientIdentifier: c.poBox,
                              });
                              setOpenPopover(null);
                            }}
                          >
                            <strong>{c.name}</strong>
                            <span>
                              {getCityById(c.city).name} · {c.poBox}
                            </span>
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        id="saveCurrentContactBtn"
                        className="icon-btn"
                        style={{ width: '100%', justifyContent: 'center' }}
                        disabled={!draft.recipientIdentifier.trim()}
                        title={
                          draft.recipientIdentifier.trim()
                            ? 'Save current recipient to your Address Book'
                            : 'Enter a PO Box code or @1886post.org handle first'
                        }
                        onClick={() => {
                          const addr = draft.recipientIdentifier.trim();
                          if (!addr) return;
                          onSaveContact({
                            name: draft.recipientName.trim() || 'Correspondent',
                            city: draft.recipientCity || draft.senderCity,
                            poBox: addr.includes('@') ? addr.toLowerCase() : addr.toUpperCase(),
                          });
                        }}
                      >
                        + Save Current Recipient
                      </button>
                    </Popover>
                  </div>
                </div>

                <div className="postcard-address-lines">
                  <div>
                    <label htmlFor="recipientName" className="field-caption">
                      Recipient Name
                    </label>
                    <input
                      id="recipientName"
                      type="text"
                      className="postcard-line-input"
                      value={draft.recipientName}
                      onChange={(e) => onDraftChange({ recipientName: e.target.value })}
                      placeholder="Recipient name (optional)"
                    />
                  </div>
                  <div>
                    <span className="field-caption">Destination Post Office</span>
                    <div
                      className={`dest-auto-box${
                        dest && (addressStatus.tone === 'ok' || isCouponReply || Boolean(draft.replyToId))
                          ? ''
                          : ' muted'
                      }`}
                    >
                      {dest && (addressStatus.tone === 'ok' || isCouponReply || Boolean(draft.replyToId))
                        ? `${dest.name} (${dest.postCode})`
                        : 'Auto-detected from recipient PO Box or handle'}
                    </div>
                  </div>
                  <div>
                    {isCouponReply ? (
                      <div className="anon-notice-box" role="status" style={{ marginTop: 4 }}>
                        <strong>Private anonymous reply.</strong> The sender&rsquo;s identity remains hidden and your reply will be delivered privately.
                      </div>
                    ) : (
                      <>
                        <div className="field-caption-row">
                          <label htmlFor="recipientIdentifier" className="field-caption" style={{ marginBottom: 0 }}>
                            PO Box Code or @{POSTAL_EMAIL_DOMAIN} Handle
                          </label>
                          <button
                            type="button"
                            className="icon-btn compact-chip-btn"
                            onClick={async () => {
                              try {
                                const clip = (await navigator.clipboard.readText()).trim();
                                if (clip) onDraftChange({ recipientIdentifier: clip });
                              } catch {}
                            }}
                          >
                            Paste
                          </button>
                        </div>
                        <input
                          id="recipientIdentifier"
                          type="text"
                          className="postcard-line-input"
                          placeholder="e.g. BD-1000-8842A or clara@1886post.org"
                          value={draft.recipientIdentifier}
                          onChange={(e) => onDraftChange({ recipientIdentifier: e.target.value })}
                        />
                        {!draft.recipientIdentifier.trim() && !replyLabel && (
                          <div className="first-send-hint">
                            Paste a verified PO Box or @{POSTAL_EMAIL_DOMAIN} handle. Identity stays private unless disclosed in Settings.
                          </div>
                        )}
                        {replyLabel && !draft.recipientIdentifier.trim() && (
                          <div className="addr-resolve-pill tone-warn" role="status">
                            This letter has no return address or coupon. Enter a verified PO Box or handle to reply.
                          </div>
                        )}
                        {addressStatus.tone !== 'idle' && (
                          <div className={`addr-resolve-pill tone-${addressStatus.tone} addr-status-row`} role="status">
                            <span>{addressStatus.label}</span>
                            {addressStatus.tone === 'err' && !isSelfRecipient && (
                              <button
                                type="button"
                                className="addr-retry-btn"
                                onClick={() => setVerifyNonce((n) => n + 1)}
                              >
                                Retry
                              </button>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {dispatchError && (
            <div
              className="addr-resolve-pill tone-err"
              role="alert"
              style={{ marginBottom: 8, textAlign: 'center' }}
            >
              {dispatchError}
            </div>
          )}

          <button
            type="button"
            id="dispatchBtn"
            className="primary-dispatch-btn"
            disabled={submitting}
            onClick={() => {
              void handleDispatch();
            }}
          >
            {submitting ? 'Sealing & Posting...' : 'Fold, Seal & Dispatch'}
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
            onClick={() => setMobilePane('write')}
          >
            ← Back to Letter
          </button>
        </aside>
      </div>
    </main>
  );
});
