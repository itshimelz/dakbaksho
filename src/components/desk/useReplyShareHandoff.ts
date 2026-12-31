'use client';

import { useEffect, useRef } from 'react';
import type { PublicSealedLinkPayload } from '@/lib/postal/shared-link-types';
import type { DeskDraft } from '@/types/desk';

export interface UseReplyShareHandoffParams {
  hydrated: boolean;
  onOpenDesk: () => void;
  onApplyDraft: (updater: (prev: DeskDraft) => DeskDraft) => void;
  onToast: (message: string) => void;
}

export function useReplyShareHandoff({
  hydrated,
  onOpenDesk,
  onApplyDraft,
  onToast,
}: UseReplyShareHandoffParams): void {
  const pendingSlugRef = useRef<string | null>(null);
  const inspectedUrlRef = useRef(false);
  const onOpenDeskRef = useRef(onOpenDesk);
  const onApplyDraftRef = useRef(onApplyDraft);
  const onToastRef = useRef(onToast);

  onOpenDeskRef.current = onOpenDesk;
  onApplyDraftRef.current = onApplyDraft;
  onToastRef.current = onToast;

  useEffect(() => {
    if (!hydrated) return;

    if (!inspectedUrlRef.current) {
      inspectedUrlRef.current = true;
      const params = new URLSearchParams(window.location.search);
      const slug = params.get('replyShare')?.trim();
      if (slug) {
        pendingSlugRef.current = slug;
        onOpenDeskRef.current();
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('replyShare');
        window.history.replaceState(
          null,
          '',
          `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`
        );
      }
    }

    const slug = pendingSlugRef.current;
    if (!slug) return;

    const controller = new AbortController();
    let active = true;

    fetch(`/api/share/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 404) {
          pendingSlugRef.current = null;
          onToastRef.current('This sealed link could not be found.');
          return;
        }
        if (res.status === 403) {
          pendingSlugRef.current = null;
          onToastRef.current('This 1-to-1 sealed link was opened on another device.');
          return;
        }
        if (res.status === 410) {
          pendingSlugRef.current = null;
          onToastRef.current('This sealed link has been revoked and cannot be replied to.');
          return;
        }
        if (res.status === 423) {
          pendingSlugRef.current = null;
          onToastRef.current('This sealed link is temporarily paused due to unusual traffic.');
          return;
        }
        if (!res.ok) {
          pendingSlugRef.current = null;
          onToastRef.current('Could not load this sealed link for reply. Please try again.');
          return;
        }

        const data = (await res.json()) as Partial<PublicSealedLinkPayload>;
        if (!active) return;
        pendingSlugRef.current = null;

        if (data.locked) {
          onToastRef.current('This sealed link is still locked until its opening time.');
          return;
        }
        if (data.accessMode === 'PUBLIC') {
          onToastRef.current('Replies are turned off for public sealed links.');
          return;
        }
        const targetAddr =
          data.senderPostalAddress?.trim() || data.senderPoBoxCode?.trim() || '';
        if (!targetAddr || !data.letterId) {
          onToastRef.current('Sender return address is unavailable for this sealed link.');
          return;
        }

        const senderName = data.senderDisplayName?.trim() || '';
        const letterId = data.letterId;
        onOpenDeskRef.current();
        onApplyDraftRef.current((prev) => ({
          ...prev,
          recipientIdentifier: targetAddr,
          recipientName: senderName,
          recipientCity: '',
          replyToId: letterId,
          replyViaCoupon: false,
          expressDelivery: false,
          anonymous: false,
        }));
        onToastRef.current(`Replying to ${senderName || targetAddr}`);
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        pendingSlugRef.current = null;
        onToastRef.current('Network error while loading sealed link for reply.');
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [hydrated]);
}
