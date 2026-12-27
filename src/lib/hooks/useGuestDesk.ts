'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { ConfirmOptions } from '@/components/ui/ConfirmDialog';
import { isOriginHidden } from '@/lib/postal/addressing';
import { isDevTestLetter } from '@/lib/postal/dev-fixtures';
import {
  buildReplyCouponUrl,
  clearGuestDeskStorage,
  getPrimaryGuestPassToken,
  guestReplyToLetterRecord,
  isValidCouponToken,
  loadArchivedGuestReplyIds,
  loadGuestCoupons,
  loadHiddenGuestReplyIds,
  loadOpenedGuestReplyIds,
  removeGuestCouponsByTokens,
  saveGuestCoupon,
  setPrimaryGuestPassToken,
  type GuestCouponReceipt,
  type SyncedGuestReply,
} from '@/lib/postal/guest-coupons';
import type { OriginalDeliveryStatus } from '@/lib/postal/reply-coupon-status';
import type { LetterRecord } from '@/types/postal';

interface SyncResponseItem {
  token: string;
  original: {
    letterId: string;
    sentAt: string;
    arrivesAt: string;
    carrierMode: string;
    distanceKm: number;
    postageTariff: string;
    senderType: 'USER' | 'ANONYMOUS';
    status?: OriginalDeliveryStatus;
    senderDisplayName: string;
    senderCitySlug: string;
    recipientDisplayName: string;
    recipientCitySlug: string;
    stationerySpec?: Partial<LetterRecord>;
  };
  replies: SyncedGuestReply[];
}

export interface IssuedCouponState {
  token: string;
  url: string;
  recipientName?: string;
}

const CLAIM_BATCH_SIZE = 15;

export function useGuestDesk({
  hydrated,
  userId,
  setLetters,
  setActiveTab,
  showToast,
  confirm,
  onAfterClaim,
}: {
  hydrated: boolean;
  userId: string | undefined;
  setLetters: Dispatch<SetStateAction<LetterRecord[]>>;
  setActiveTab: (tab: 'letterbox' | 'transit') => void;
  showToast: (message: string) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  onAfterClaim: () => Promise<void> | void;
}) {
  const [issuedCoupon, setIssuedCoupon] = useState<IssuedCouponState | null>(null);
  const [guestCoupons, setGuestCoupons] = useState<GuestCouponReceipt[]>([]);
  const [guestPassToken, setGuestPassToken] = useState<string | null>(null);
  const pendingCouponImportRef = useRef<string | null>(null);

  useEffect(() => {
    const couponParam = new URLSearchParams(window.location.search).get('coupon')?.trim();
    setGuestCoupons(loadGuestCoupons());
    setGuestPassToken(getPrimaryGuestPassToken());
    if (couponParam && isValidCouponToken(couponParam)) {
      pendingCouponImportRef.current = couponParam;
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('coupon');
      window.history.replaceState(null, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
    }
  }, []);

  const syncGuestCoupons = useCallback(
    async (tokens: string[], options?: { importedToken?: string | null }) => {
      const uniqueTokens = Array.from(new Set(tokens.filter(isValidCouponToken))).slice(0, CLAIM_BATCH_SIZE);
      if (uniqueTokens.length === 0) return;
      try {
        const res = await fetch('/api/letters/reply-coupon/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tokens: uniqueTokens }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { items?: SyncResponseItem[] };
        const items = data.items ?? [];
        const openedIds = loadOpenedGuestReplyIds();
        const archivedIds = loadArchivedGuestReplyIds();
        const hiddenIds = loadHiddenGuestReplyIds();
        const syncedReplyRecords: LetterRecord[] = [];
        let latestCoupons: GuestCouponReceipt[] | null = null;

        for (const item of items) {
          if (item.token && isValidCouponToken(item.token)) {
            const spec = item.original.stationerySpec ?? {};
            latestCoupons = saveGuestCoupon({
              letterId: item.original.letterId,
              token: item.token,
              url: buildReplyCouponUrl(item.token, window.location.origin),
              recipientName: item.original.recipientDisplayName || 'Correspondent',
              carrier: item.original.carrierMode || 'City Foot Post',
              sentAtMs: new Date(item.original.sentAt).getTime(),
              arrivesAtMs: new Date(item.original.arrivesAt).getTime(),
              distanceKm: item.original.distanceKm ?? 0,
              senderName: item.original.senderDisplayName,
              senderCity: item.original.senderCitySlug,
              recipientCity: item.original.recipientCitySlug,
              paper: spec.paper,
              frame: spec.frame,
              ink: spec.ink,
              font: spec.font,
              stamp: spec.stamp,
              seal: spec.seal,
              waxColor: spec.waxColor,
              postcardVariant: spec.postcardVariant,
              postage: item.original.postageTariff,
              anonymous: isOriginHidden(item.original),
              serverStatus: item.original.status,
            });
          }
          for (const reply of item.replies) {
            if (hiddenIds.has(reply.letterId)) continue;
            syncedReplyRecords.push(guestReplyToLetterRecord(reply, openedIds, archivedIds));
          }
        }

        if (latestCoupons) {
          setGuestCoupons(latestCoupons);
        }

        if (syncedReplyRecords.length > 0) {
          setLetters((prev) => {
            const byId = new Map(prev.map((l) => [l.id, l]));
            for (const rec of syncedReplyRecords) {
              const existing = byId.get(rec.id);
              const isArchived = rec.archived || Boolean(existing?.archived);
              const isOpened = isArchived || rec.opened || Boolean(existing?.opened);
              byId.set(rec.id, {
                ...rec,
                archived: isArchived,
                opened: isOpened,
                deliveryState:
                  rec.deliveryState === 'IN_TRANSIT'
                    ? 'IN_TRANSIT'
                    : isArchived
                      ? 'ARCHIVED'
                      : isOpened
                        ? 'OPENED'
                        : rec.deliveryState,
              });
            }
            return Array.from(byId.values());
          });
        }

        const imported = options?.importedToken;
        if (imported) {
          const matchedItems = items.filter((i) => i.token === imported);
          if (matchedItems.length === 0) {
            showToast('Private desk link not found or expired');
          } else {
            if (!getPrimaryGuestPassToken()) {
              setPrimaryGuestPassToken(imported);
              setGuestPassToken(imported);
            }
            const hasArrivedReply = matchedItems.some((m) =>
              m.replies.some((r) => !r.inTransit)
            );
            const hasAnyReply = matchedItems.some((m) => m.replies.length > 0);
            if (hasArrivedReply) {
              setActiveTab('letterbox');
              showToast('Private desk restored · Replies ready in your Letterbox');
            } else {
              setActiveTab('transit');
              showToast(
                hasAnyReply
                  ? 'Private desk restored · A reply is on its way in In Transit'
                  : 'Private desk restored in In Transit'
              );
            }
          }
        }
      } catch {}
    },
    [setActiveTab, setLetters, showToast]
  );

  useEffect(() => {
    if (!hydrated || userId) return;
    const importedToken = pendingCouponImportRef.current;
    pendingCouponImportRef.current = null;
    const primaryToken = getPrimaryGuestPassToken();
    const savedTokens = loadGuestCoupons().map((c) => c.token);
    const tokensToSync = Array.from(
      new Set([importedToken, primaryToken, ...savedTokens].filter((t): t is string => Boolean(t)))
    );
    if (tokensToSync.length > 0) {
      void syncGuestCoupons(tokensToSync, { importedToken });
    }
  }, [hydrated, userId, syncGuestCoupons]);

  useEffect(() => {
    if (!hydrated || userId) return;
    const tokens = Array.from(
      new Set([guestPassToken, ...guestCoupons.map((c) => c.token)].filter((t): t is string => Boolean(t)))
    );
    if (tokens.length === 0) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncGuestCoupons(tokens);
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [hydrated, userId, guestPassToken, guestCoupons, syncGuestCoupons]);

  useEffect(() => {
    if (!hydrated || !userId) return;
    const importedToken = pendingCouponImportRef.current;
    pendingCouponImportRef.current = null;
    const primaryToken = getPrimaryGuestPassToken();
    const savedTokens = loadGuestCoupons().map((c) => c.token);
    const allTokens = Array.from(
      new Set(
        [importedToken, primaryToken, ...savedTokens].filter(
          (t): t is string => typeof t === 'string' && isValidCouponToken(t)
        )
      )
    );
    if (allTokens.length === 0) return;
    let cancelled = false;
    void (async () => {
      let totalClaimed = 0;
      let anyBatchFailed = false;
      const processedTokens: string[] = [];

      const openedReplyIds = Array.from(loadOpenedGuestReplyIds());
      const archivedReplyIds = Array.from(loadArchivedGuestReplyIds());

      for (let i = 0; i < allTokens.length; i += CLAIM_BATCH_SIZE) {
        if (cancelled) return;
        const batch = allTokens.slice(i, i + CLAIM_BATCH_SIZE);
        try {
          const res = await fetch('/api/letters/reply-coupon/claim', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tokens: batch,
              openedReplyIds,
              archivedReplyIds,
            }),
          });
          if (!res.ok) {
            anyBatchFailed = true;
            break;
          }
          const data = (await res.json()) as { claimedSent?: number; claimedReplies?: number };
          totalClaimed += (data.claimedSent ?? 0) + (data.claimedReplies ?? 0);
          processedTokens.push(...batch);
        } catch {
          anyBatchFailed = true;
          break;
        }
      }

      if (cancelled) return;

      if (processedTokens.length > 0) {
        const remaining = removeGuestCouponsByTokens(processedTokens);
        setGuestCoupons(remaining);
        setGuestPassToken(getPrimaryGuestPassToken());
      }

      if (totalClaimed > 0) {
        showToast('Your Private Desk letters have been moved to your PO Box');
        void onAfterClaim();
      } else if (importedToken && !anyBatchFailed) {
        showToast('Private desk link not found or already claimed');
      } else if (anyBatchFailed) {
        showToast('Some Private Desk links could not be claimed right now');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, userId, showToast, onAfterClaim]);

  const recordIssuedCoupon = useCallback(
    (letter: LetterRecord) => {
      if (!letter.replyCoupon || typeof window === 'undefined') return;
      const hadExistingPass = Boolean(getPrimaryGuestPassToken());
      setPrimaryGuestPassToken(letter.replyCoupon);
      setGuestPassToken(letter.replyCoupon);
      const couponUrl = buildReplyCouponUrl(letter.replyCoupon, window.location.origin);
      const updatedCoupons = saveGuestCoupon({
        letterId: letter.id,
        token: letter.replyCoupon,
        url: couponUrl,
        recipientName: letter.recipientName,
        carrier: letter.carrier,
        sentAtMs: letter.sentAtMs,
        arrivesAtMs: letter.arrivesAtMs,
        distanceKm: letter.distanceKm,
        senderName: letter.senderName,
        senderCity: letter.senderCity,
        recipientCity: letter.recipientCity,
        paper: letter.paper,
        ink: letter.ink,
        font: letter.font,
        stamp: letter.stamp,
        seal: letter.seal,
        waxColor: letter.waxColor,
        postcardVariant: letter.postcardVariant,
        postage: letter.postage,
        anonymous: isOriginHidden(letter),
      });
      setGuestCoupons(updatedCoupons);
      if (!hadExistingPass) {
        setIssuedCoupon({
          token: letter.replyCoupon,
          url: couponUrl,
          recipientName: letter.recipientName,
        });
      } else {
        showToast('Letter posted · Saved to your Private Desk');
      }
    },
    [showToast]
  );

  const handleResetGuestDesk = useCallback(async () => {
    const ok = await confirm({
      title: 'Start a new Private Desk?',
      message:
        'This clears your current Private Desk link and local receipts from this device. Make sure you copied your link first if you still need it.',
      confirmLabel: 'Start New Desk',
      tone: 'danger',
    });
    if (!ok) return;
    clearGuestDeskStorage();
    setGuestCoupons([]);
    setGuestPassToken(null);
    setLetters((prev) => prev.filter((l) => isDevTestLetter(l.id)));
    showToast('Started a fresh Private Desk');
  }, [confirm, setLetters, showToast]);

  return {
    issuedCoupon,
    setIssuedCoupon,
    guestCoupons,
    guestPassToken,
    syncGuestCoupons,
    recordIssuedCoupon,
    handleResetGuestDesk,
  };
}
