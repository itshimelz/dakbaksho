'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getNativeBridge } from '@/lib/native-bridge';
import type {
  ProfileSharedLinksResponse,
  SharedLinkListItem,
  SharedLinkQuota,
} from '@/lib/postal/shared-link-types';

export interface SharedLinksFeedback {
  tone: 'success' | 'error';
  message: string;
}

export function resolveAbsoluteShareUrl(item: Pick<SharedLinkListItem, 'shareUrl' | 'sharePath'>): string {
  if (item.shareUrl) return item.shareUrl;
  if (typeof window === 'undefined') return item.sharePath;
  return `${window.location.origin}${item.sharePath}`;
}

export function useSharedLinks(userId: string | null | undefined, onToast?: (msg: string) => void) {
  const [items, setItems] = useState<SharedLinkListItem[]>([]);
  const [quota, setQuota] = useState<SharedLinkQuota | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [revokingSlug, setRevokingSlug] = useState<string | null>(null);
  const [unfreezingSlug, setUnfreezingSlug] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<SharedLinksFeedback | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const copyTimerRef = useRef<number | null>(null);
  const requestIdRef = useRef(0);
  const onToastRef = useRef(onToast);

  useEffect(() => {
    onToastRef.current = onToast;
  }, [onToast]);

  const reportFeedback = useCallback((tone: 'success' | 'error', message: string) => {
    setStatusFeedback({ tone, message });
    onToastRef.current?.(message);
  }, []);

  const syncServerClock = useCallback((serverNowMs: number | undefined) => {
    if (typeof serverNowMs !== 'number' || !Number.isFinite(serverNowMs)) return;
    const clientNow = Date.now();
    const offset = serverNowMs - clientNow;
    setClockOffsetMs(offset);
    setNowMs(clientNow + offset);
  }, []);

  const loadLinks = useCallback(async () => {
    if (!userId) return;
    const reqId = requestIdRef.current + 1;
    requestIdRef.current = reqId;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/profile/shared', { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as Partial<ProfileSharedLinksResponse> & {
        error?: string;
      };
      if (requestIdRef.current !== reqId) return;
      if (!res.ok) {
        setError(data.error || 'Unable to load sealed links.');
        return;
      }
      setItems(Array.isArray(data.items) ? data.items : []);
      setQuota(data.quota ?? null);
      setNextCursor(typeof data.nextCursor === 'string' ? data.nextCursor : null);
      syncServerClock(data.serverNowMs);
    } catch {
      if (requestIdRef.current !== reqId) return;
      setError('Network error while loading sealed links.');
    } finally {
      if (requestIdRef.current === reqId) {
        setLoading(false);
      }
    }
  }, [userId, syncServerClock]);

  const loadMore = useCallback(async () => {
    if (!userId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    setStatusFeedback(null);
    try {
      const res = await fetch(`/api/profile/shared?before=${encodeURIComponent(nextCursor)}`, {
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => ({}))) as Partial<ProfileSharedLinksResponse> & {
        error?: string;
      };
      if (!res.ok) {
        reportFeedback('error', data.error || 'Could not load older sealed links.');
        return;
      }
      const nextItems = Array.isArray(data.items) ? data.items : [];
      setItems((prev) => {
        const seen = new Set(prev.map((row) => row.linkId));
        const merged = [...prev];
        for (const row of nextItems) {
          if (!seen.has(row.linkId)) {
            seen.add(row.linkId);
            merged.push(row);
          }
        }
        return merged;
      });
      setQuota(data.quota ?? null);
      setNextCursor(typeof data.nextCursor === 'string' ? data.nextCursor : null);
      syncServerClock(data.serverNowMs);
    } catch {
      reportFeedback('error', 'Network error while loading older sealed links.');
    } finally {
      setLoadingMore(false);
    }
  }, [userId, nextCursor, loadingMore, reportFeedback, syncServerClock]);

  useEffect(() => {
    if (!userId) {
      setItems([]);
      setQuota(null);
      setNextCursor(null);
      setLoading(false);
      setError(null);
      return;
    }
    void loadLinks();
  }, [userId, loadLinks]);

  const hasLocked = useMemo(
    () =>
      items.some(
        (it) => it.status === 'LOCKED' && typeof it.unlockAtMs === 'number' && it.unlockAtMs > nowMs
      ),
    [items, nowMs]
  );

  useEffect(() => {
    if (!hasLocked) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasLocked, clockOffsetMs]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const copyLink = useCallback(
    async (item: SharedLinkListItem): Promise<boolean> => {
      const url = resolveAbsoluteShareUrl(item);
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        reportFeedback('error', 'Clipboard access is unavailable. Open the preview to copy the link manually.');
        return false;
      }
      try {
        await navigator.clipboard.writeText(url);
        setCopiedSlug(item.slug);
        reportFeedback('success', 'Sealed link copied.');
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          setCopiedSlug((prev) => (prev === item.slug ? null : prev));
        }, 2000);
        return true;
      } catch {
        reportFeedback('error', 'Could not copy link. Open the preview to copy it manually.');
        return false;
      }
    },
    [reportFeedback]
  );

  const shareLink = useCallback(
    async (item: SharedLinkListItem) => {
      const url = resolveAbsoluteShareUrl(item);
      const title = item.recipientLabel
        ? `A sealed letter for ${item.recipientLabel}`
        : `A sealed letter from ${item.senderDisplayName}`;
      const text = item.recipientLabel
        ? `A wax-sealed letter for ${item.recipientLabel} on Dakbaksho.`
        : `A wax-sealed letter from ${item.senderDisplayName} on Dakbaksho.`;

      const bridge = getNativeBridge();
      if (bridge?.share) {
        try {
          bridge.share(title, text, url);
          return;
        } catch {}
      }

      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({ title, text, url });
          return;
        } catch (err) {
          if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
            return;
          }
        }
      }

      await copyLink(item);
    },
    [copyLink]
  );

  const clearRevokeError = useCallback(() => {
    setRevokeError(null);
  }, []);

  const confirmRevoke = useCallback(
    async (item: SharedLinkListItem): Promise<boolean> => {
      if (revokingSlug) return false;
      setRevokingSlug(item.slug);
      setRevokeError(null);
      try {
        const res = await fetch(`/api/share/${encodeURIComponent(item.slug)}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          const msg = data.error || 'Could not revoke sealed link.';
          setRevokeError(msg);
          reportFeedback('error', msg);
          return false;
        }
        const revokedAt = Date.now() + clockOffsetMs;
        setItems((prev) =>
          prev.map((row) =>
            row.slug === item.slug ? { ...row, status: 'REVOKED', revokedAtMs: revokedAt } : row
          )
        );
        reportFeedback('success', 'Sealed link revoked. Rolling quotas remain unchanged.');
        return true;
      } catch {
        const msg = 'Network error while revoking sealed link.';
        setRevokeError(msg);
        reportFeedback('error', msg);
        return false;
      } finally {
        setRevokingSlug(null);
      }
    },
    [revokingSlug, clockOffsetMs, reportFeedback]
  );

  const unfreezeLink = useCallback(
    async (item: SharedLinkListItem): Promise<boolean> => {
      if (unfreezingSlug) return false;
      setUnfreezingSlug(item.slug);
      try {
        const res = await fetch(`/api/share/${encodeURIComponent(item.slug)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'unfreeze' }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          reportFeedback('error', data.error || 'Could not resume sealed link.');
          return false;
        }
        await loadLinks();
        reportFeedback('success', 'Sealed link resumed.');
        return true;
      } catch {
        reportFeedback('error', 'Network error while resuming sealed link.');
        return false;
      } finally {
        setUnfreezingSlug(null);
      }
    },
    [unfreezingSlug, loadLinks, reportFeedback]
  );

  return {
    items,
    quota,
    nextCursor,
    loading,
    loadingMore,
    error,
    copiedSlug,
    revokingSlug,
    unfreezingSlug,
    revokeError,
    statusFeedback,
    nowMs,
    loadLinks,
    loadMore,
    copyLink,
    shareLink,
    unfreezeLink,
    confirmRevoke,
    clearRevokeError,
  };
}
