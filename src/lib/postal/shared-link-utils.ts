import type { StationerySpec } from '@/types/postal';
import {
  SHARED_LINK_DAILY_LIMIT,
  SHARED_LINK_MAX_HOLD_MS,
  SHARED_LINK_MIN_HOLD_MS,
  SHARED_LINK_MONTHLY_LIMIT,
  type PublicSealedLinkPayload,
  type SharedLinkAccessMode,
  type SharedLinkOpenDeviceType,
  type SharedLinkQuota,
  type SharedLinkStatus,
} from '@/lib/postal/shared-link-types';

const SLUG_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const SLUG_MAX_UNBIASED_BYTE = Math.floor(256 / SLUG_ALPHABET.length) * SLUG_ALPHABET.length;
const STRICT_SLUG_REGEX = /^[A-Za-z0-9]{12}$/;
const DEFAULT_SHARE_ORIGIN = 'https://dakbaksho.org';

export function generateShareSlug(length = 12): string {
  const out: string[] = [];
  const batchSize = Math.max(length * 2, 16);
  const buffer = new Uint8Array(batchSize);

  while (out.length < length) {
    crypto.getRandomValues(buffer);
    for (let i = 0; i < buffer.length && out.length < length; i++) {
      const byte = buffer[i];
      if (byte >= SLUG_MAX_UNBIASED_BYTE) continue;
      out.push(SLUG_ALPHABET[byte % SLUG_ALPHABET.length]);
    }
  }

  return out.join('');
}

export function isValidShareSlug(slug: string): boolean {
  return STRICT_SLUG_REGEX.test(slug);
}

function normalizeOrigin(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function buildShareUrl(slug: string, baseUrl?: string): string {
  const origin =
    normalizeOrigin(baseUrl) ??
    normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL) ??
    DEFAULT_SHARE_ORIGIN;
  return `${origin}/l/${encodeURIComponent(slug)}`;
}

export interface UtcQuotaWindows {
  dailyStart: Date;
  dailyResetsAt: Date;
  monthlyStart: Date;
  monthlyResetsAt: Date;
}

export function getUtcQuotaWindows(nowMs = Date.now()): UtcQuotaWindows {
  const now = new Date(nowMs);
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();
  return {
    dailyStart: new Date(Date.UTC(year, month, day, 0, 0, 0, 0)),
    dailyResetsAt: new Date(Date.UTC(year, month, day + 1, 0, 0, 0, 0)),
    monthlyStart: new Date(Date.UTC(year, month, 1, 0, 0, 0, 0)),
    monthlyResetsAt: new Date(Date.UTC(year, month + 1, 1, 0, 0, 0, 0)),
  };
}

export function computeQuotaSummary(
  usedToday: number,
  usedThisMonth: number,
  options?: {
    nowMs?: number;
    isExempt?: boolean;
    lastAdminResetAtMs?: number | null;
  }
): SharedLinkQuota {
  const windows = getUtcQuotaWindows(options?.nowMs ?? Date.now());
  const isExempt = Boolean(options?.isExempt);
  const safeToday = Math.max(0, Math.floor(usedToday));
  const safeMonth = Math.max(0, Math.floor(usedThisMonth));
  const remainingToday = isExempt
    ? SHARED_LINK_DAILY_LIMIT
    : Math.max(0, SHARED_LINK_DAILY_LIMIT - safeToday);
  const remainingThisMonth = isExempt
    ? SHARED_LINK_MONTHLY_LIMIT
    : Math.max(0, SHARED_LINK_MONTHLY_LIMIT - safeMonth);

  return {
    usedToday: safeToday,
    dailyLimit: SHARED_LINK_DAILY_LIMIT,
    remainingToday,
    usedThisMonth: safeMonth,
    monthlyLimit: SHARED_LINK_MONTHLY_LIMIT,
    remainingThisMonth,
    canCreate: isExempt || (remainingToday > 0 && remainingThisMonth > 0),
    isExempt,
    dailyResetsAtMs: windows.dailyResetsAt.getTime(),
    monthlyResetsAtMs: windows.monthlyResetsAt.getTime(),
    lastAdminResetAtMs: options?.lastAdminResetAtMs ?? null,
  };
}

export function classifyDeviceType(userAgent: string | null | undefined): SharedLinkOpenDeviceType {
  if (!userAgent) return 'unknown';
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) return 'tablet';
  if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(ua)) return 'mobile';
  if (/mozilla|chrome|safari|firefox|edg|macintosh|windows|linux/i.test(ua)) return 'desktop';
  return 'unknown';
}

export function sanitizeTrustedGeoHeader(
  raw: string | null | undefined,
  kind: 'country' | 'city'
): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (!value) return null;
  if (kind === 'country') {
    const upper = value.toUpperCase();
    return /^[A-Z]{2}$/.test(upper) && upper !== 'XX' && upper !== 'T1' ? upper : null;
  }
  try {
    value = decodeURIComponent(value);
  } catch {
    value = raw.trim();
  }
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (!normalized || !/^[\p{L}\p{N}\s.,'-]+$/u.test(normalized)) return null;
  return normalized.length > 64 ? normalized.slice(0, 64) : normalized;
}

function toEpochMs(value: Date | string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const ms =
    typeof value === 'number'
      ? value
      : value instanceof Date
        ? value.getTime()
        : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function computeSharedLinkStatus(input: {
  revokedAtMs?: number | null;
  frozenAtMs?: number | null;
  replied?: boolean;
  openedAtMs?: number | null;
  unlockAtMs?: number | null;
  nowMs?: number;
}): SharedLinkStatus {
  if (input.revokedAtMs !== null && input.revokedAtMs !== undefined) return 'REVOKED';
  if (input.frozenAtMs !== null && input.frozenAtMs !== undefined) return 'FROZEN';
  if (input.replied) return 'REPLIED';
  if (input.openedAtMs !== null && input.openedAtMs !== undefined) return 'OPENED';
  const now = input.nowMs ?? Date.now();
  if (input.unlockAtMs !== null && input.unlockAtMs !== undefined && input.unlockAtMs > now) {
    return 'LOCKED';
  }
  return 'SEALED';
}

export function stripLockedStationery(stationery: StationerySpec): StationerySpec {
  const { attachedTrack: _removed, ...rest } = stationery;
  return rest;
}

export interface PublicSealedLinkSourceRow {
  slug: string;
  letterId: string;
  recipientLabel: string | null;
  accessMode?: SharedLinkAccessMode;
  senderDisplayName: string;
  senderPoBoxCode: string | null;
  senderPostalAddress: string | null;
  senderCitySlug: string;
  sentAt: Date | string | number;
  unlockAt: Date | string | number | null;
  openedAt: Date | string | number | null;
  stationerySpec: StationerySpec;
  salutation: string | null;
  bodyText: string | null;
  closing: string | null;
}

export function buildPublicSealedLinkPayload(
  row: PublicSealedLinkSourceRow,
  nowMs = Date.now(),
  options?: { exposeReplyLetterId?: boolean }
): PublicSealedLinkPayload {
  const sentAtMs = toEpochMs(row.sentAt) ?? nowMs;
  const unlockAtMs = toEpochMs(row.unlockAt);
  const openedAtMs = toEpochMs(row.openedAt);
  const accessMode: SharedLinkAccessMode = row.accessMode === 'PUBLIC' ? 'PUBLIC' : 'SINGLE_RECIPIENT';
  const isPublic = accessMode === 'PUBLIC';
  const locked = unlockAtMs !== null && unlockAtMs > nowMs;
  const exposeReplyLetterId =
    !isPublic && !locked && openedAtMs !== null && Boolean(options?.exposeReplyLetterId);

  return {
    slug: row.slug,
    recipientLabel: row.recipientLabel,
    accessMode,
    senderDisplayName: row.senderDisplayName,
    senderPoBoxCode: row.senderPoBoxCode,
    senderPostalAddress: row.senderPostalAddress,
    senderCitySlug: row.senderCitySlug,
    sentAtMs,
    unlockAtMs,
    serverNowMs: nowMs,
    locked,
    alreadyOpened: !isPublic && openedAtMs !== null,
    stationery: stripLockedStationery(row.stationerySpec),
    letterId: exposeReplyLetterId ? row.letterId : null,
    salutation: null,
    bodyText: null,
    closing: null,
    openedAtMs: locked ? null : openedAtMs,
  };
}

export function formatCountdownParts(remainingMs: number): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  compact: string;
} {
  const clamped = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(clamped / 86400);
  const hours = Math.floor((clamped % 86400) / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const compact =
    days > 0
      ? `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
      : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return { days, hours, minutes, seconds, compact };
}

export function isHoldTimestampValid(
  unlockAtMs: number,
  nowMs = Date.now()
): { ok: true } | { ok: false; reason: 'INVALID' | 'TOO_SOON' | 'TOO_FAR' } {
  if (!Number.isFinite(unlockAtMs)) {
    return { ok: false, reason: 'INVALID' };
  }
  const deltaMs = unlockAtMs - nowMs;
  if (deltaMs < SHARED_LINK_MIN_HOLD_MS) {
    return { ok: false, reason: 'TOO_SOON' };
  }
  if (deltaMs > SHARED_LINK_MAX_HOLD_MS) {
    return { ok: false, reason: 'TOO_FAR' };
  }
  return { ok: true };
}
