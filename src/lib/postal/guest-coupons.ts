import type {
  CarrierMode,
  FrameStyleId,
  InkColorId,
  LetterFontId,
  LetterRecord,
  PaperStockId,
  PostcardVariantId,
  SealEmblemId,
  StampId,
  StationerySpec,
} from '@/types/postal';
import { UNDISCLOSED_ORIGIN_SLUG } from '@/lib/postal/addressing';
import type { OriginalDeliveryStatus } from '@/lib/postal/reply-coupon-status';

export interface GuestCouponReceipt {
  letterId?: string;
  token: string;
  url: string;
  recipientName: string;
  carrier: string;
  sentAtMs: number;
  arrivesAtMs: number;
  distanceKm: number;
  senderName?: string;
  senderCity?: string;
  recipientCity?: string;
  paper?: PaperStockId;
  frame?: FrameStyleId;
  ink?: InkColorId;
  font?: LetterFontId;
  stamp?: StampId;
  seal?: SealEmblemId;
  waxColor?: string;
  postcardVariant?: PostcardVariantId;
  postage?: string;
  anonymous?: boolean;
  serverStatus?: OriginalDeliveryStatus;
}

export interface SyncedGuestReply {
  letterId: string;
  replyToLetterId: string;
  senderType?: 'USER' | 'ANONYMOUS';
  senderPostalAddress?: string | null;
  senderDisplayName: string;
  senderCitySlug: string;
  recipientDisplayName: string;
  recipientCitySlug: string;
  carrierMode: string;
  distanceKm: number;
  leagues: number;
  totalHours: number;
  postageTariff: string;
  sentAt: string;
  arrivesAt: string;
  inTransit: boolean;
  salutation: string | null;
  bodyText: string | null;
  closing: string | null;
  stationerySpec?: Partial<StationerySpec> | null;
}

const STORAGE_KEY = 'dakbaksho_guest_coupons_v1';
const PRIMARY_PASS_KEY = 'dakbaksho_guest_pass_v1';
const OPENED_REPLIES_KEY = 'dakbaksho_guest_opened_replies_v1';
const ARCHIVED_REPLIES_KEY = 'dakbaksho_guest_archived_replies_v1';
const HIDDEN_REPLIES_KEY = 'dakbaksho_guest_hidden_replies_v1';
const MAX_SAVED_COUPONS = 120;
const MAX_OPENED_REPLIES = 200;

export function isValidCouponToken(token: string): boolean {
  const trimmed = token.trim();
  return trimmed.startsWith('RC-') && trimmed.length >= 12 && trimmed.length <= 128;
}

export function buildReplyCouponUrl(token: string, origin?: string): string {
  const path = `/reply/${encodeURIComponent(token.trim())}`;
  if (origin) {
    return `${origin.replace(/\/+$/, '')}${path}`;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return path;
}

export async function copyReplyCouponUrl(url: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    window.prompt('Copy your private reply link:', url);
    return false;
  }
}

export function getPrimaryGuestPassToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.localStorage.getItem(PRIMARY_PASS_KEY)?.trim() ?? '';
    if (isValidCouponToken(stored)) return stored;
    const saved = loadGuestCoupons();
    if (saved.length > 0 && isValidCouponToken(saved[0].token)) {
      return saved[0].token;
    }
    return null;
  } catch {
    return null;
  }
}

export function setPrimaryGuestPassToken(token: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = token.trim();
  if (!isValidCouponToken(trimmed)) return;
  try {
    window.localStorage.setItem(PRIMARY_PASS_KEY, trimmed);
  } catch {}
}

export function clearGuestDeskStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PRIMARY_PASS_KEY);
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(OPENED_REPLIES_KEY);
    window.localStorage.removeItem(ARCHIVED_REPLIES_KEY);
    window.localStorage.removeItem(HIDDEN_REPLIES_KEY);
  } catch {}
}

export function loadGuestCoupons(): GuestCouponReceipt[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is GuestCouponReceipt =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.token === 'string' &&
          isValidCouponToken(item.token) &&
          typeof item.recipientName === 'string' &&
          typeof item.sentAtMs === 'number' &&
          typeof item.arrivesAtMs === 'number'
      )
      .map((item) => ({
        letterId: typeof item.letterId === 'string' && item.letterId.trim() ? item.letterId.trim() : undefined,
        token: item.token.trim(),
        url: buildReplyCouponUrl(item.token),
        recipientName: item.recipientName,
        carrier: typeof item.carrier === 'string' ? item.carrier : 'City Foot Post',
        sentAtMs: item.sentAtMs,
        arrivesAtMs: item.arrivesAtMs,
        distanceKm: typeof item.distanceKm === 'number' ? item.distanceKm : 0,
        senderName: typeof item.senderName === 'string' ? item.senderName : undefined,
        senderCity: typeof item.senderCity === 'string' ? item.senderCity : undefined,
        recipientCity: typeof item.recipientCity === 'string' ? item.recipientCity : undefined,
        paper: typeof item.paper === 'string' ? (item.paper as PaperStockId) : undefined,
        frame: typeof item.frame === 'string' ? (item.frame as FrameStyleId) : undefined,
        ink: typeof item.ink === 'string' ? (item.ink as InkColorId) : undefined,
        font: typeof item.font === 'string' ? (item.font as LetterFontId) : undefined,
        stamp: typeof item.stamp === 'string' ? (item.stamp as StampId) : undefined,
        seal: typeof item.seal === 'string' ? (item.seal as SealEmblemId) : undefined,
        waxColor: typeof item.waxColor === 'string' ? item.waxColor : undefined,
        postcardVariant:
          typeof item.postcardVariant === 'string'
            ? (item.postcardVariant as PostcardVariantId)
            : undefined,
        postage: typeof item.postage === 'string' ? item.postage : undefined,
        anonymous: typeof item.anonymous === 'boolean' ? item.anonymous : undefined,
        serverStatus:
          item.serverStatus === 'IN_TRANSIT' ||
          item.serverStatus === 'ARRIVED' ||
          item.serverStatus === 'OPENED' ||
          item.serverStatus === 'RECALLED' ||
          item.serverStatus === 'DISPATCHED'
            ? item.serverStatus
            : undefined,
      }))
      .slice(0, MAX_SAVED_COUPONS);
  } catch {
    return [];
  }
}

export function isGuestCouponSaved(token: string): boolean {
  const trimmed = token.trim();
  if (!isValidCouponToken(trimmed)) return false;
  return loadGuestCoupons().some((item) => item.token === trimmed);
}

export function saveGuestCoupon(entry: GuestCouponReceipt): GuestCouponReceipt[] {
  const trimmed = entry.token.trim();
  const existing = loadGuestCoupons();
  if (!isValidCouponToken(trimmed)) {
    return existing;
  }
  const normalized: GuestCouponReceipt = {
    ...entry,
    letterId: entry.letterId?.trim() || undefined,
    token: trimmed,
    url: buildReplyCouponUrl(trimmed),
  };
  const next = [
    normalized,
    ...existing.filter((x) =>
      normalized.letterId
        ? x.letterId
          ? x.letterId !== normalized.letterId
          : x.token !== normalized.token
        : x.token !== normalized.token
    ),
  ].slice(0, MAX_SAVED_COUPONS);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      if (!window.localStorage.getItem(PRIMARY_PASS_KEY)) {
        window.localStorage.setItem(PRIMARY_PASS_KEY, trimmed);
      }
    } catch {}
  }
  return next;
}

export function removeGuestCoupon(token: string): GuestCouponReceipt[] {
  const next = loadGuestCoupons().filter((x) => x.token !== token);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export function removeGuestCouponsByTokens(tokens: readonly string[]): GuestCouponReceipt[] {
  const dropSet = new Set(tokens.map((t) => t.trim()).filter(Boolean));
  const next = loadGuestCoupons().filter((x) => !dropSet.has(x.token));
  if (typeof window !== 'undefined') {
    try {
      if (next.length === 0) {
        clearGuestDeskStorage();
      } else {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        const primary = window.localStorage.getItem(PRIMARY_PASS_KEY)?.trim() ?? '';
        if (primary && dropSet.has(primary)) {
          window.localStorage.setItem(PRIMARY_PASS_KEY, next[0].token);
        }
      }
    } catch {}
  }
  return next;
}

export function loadOpenedGuestReplyIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(OPENED_REPLIES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === 'string'));
  } catch {
    return new Set();
  }
}

export function markGuestReplyOpened(letterId: string): void {
  if (typeof window === 'undefined' || !letterId) return;
  try {
    const existing = Array.from(loadOpenedGuestReplyIds());
    const next = [letterId, ...existing.filter((x) => x !== letterId)].slice(0, MAX_OPENED_REPLIES);
    window.localStorage.setItem(OPENED_REPLIES_KEY, JSON.stringify(next));
  } catch {}
}

function loadIdSet(key: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === 'string'));
  } catch {
    return new Set();
  }
}

export function loadArchivedGuestReplyIds(): Set<string> {
  return loadIdSet(ARCHIVED_REPLIES_KEY);
}

export function setGuestReplyArchived(letterId: string, archived: boolean): void {
  if (typeof window === 'undefined' || !letterId) return;
  try {
    const existing = Array.from(loadArchivedGuestReplyIds()).filter((x) => x !== letterId);
    const next = archived ? [letterId, ...existing].slice(0, MAX_OPENED_REPLIES) : existing;
    window.localStorage.setItem(ARCHIVED_REPLIES_KEY, JSON.stringify(next));
  } catch {}
}

export function loadHiddenGuestReplyIds(): Set<string> {
  return loadIdSet(HIDDEN_REPLIES_KEY);
}

export function hideGuestReply(letterId: string): void {
  if (typeof window === 'undefined' || !letterId) return;
  try {
    const existing = Array.from(loadHiddenGuestReplyIds()).filter((x) => x !== letterId);
    const next = [letterId, ...existing].slice(0, MAX_OPENED_REPLIES);
    window.localStorage.setItem(HIDDEN_REPLIES_KEY, JSON.stringify(next));
  } catch {}
}

function normalizeCarrierMode(raw: string): CarrierMode {
  if (
    raw === 'City Foot Post' ||
    raw === 'Horse Mail Coach' ||
    raw === 'Steam Railway Post' ||
    raw === 'Ocean Mail Steamer'
  ) {
    return raw;
  }
  return 'City Foot Post';
}

export function guestCouponToLetterRecord(receipt: GuestCouponReceipt): LetterRecord {
  const totalMs = Math.max(0, receipt.arrivesAtMs - receipt.sentAtMs);
  const hideOrigin =
    Boolean(receipt.anonymous) || receipt.senderCity === UNDISCLOSED_ORIGIN_SLUG;
  const senderCity = hideOrigin
    ? UNDISCLOSED_ORIGIN_SLUG
    : receipt.senderCity || 'dhaka';
  const recipientCity = receipt.recipientCity || 'dhaka';

  return {
    id: receipt.letterId ? `coupon:${receipt.letterId}` : `coupon:${receipt.token}`,
    direction: 'outgoing',
    senderType: hideOrigin ? 'ANONYMOUS' : 'USER',
    senderName: receipt.senderName || (hideOrigin ? 'An Anonymous Correspondent' : 'A Guest Correspondent'),
    senderCity,
    recipientName: receipt.recipientName,
    recipientCity,
    salutation: '',
    body: '',
    closing: '',
    paper: receipt.paper || 'stock-parchment',
    frame: receipt.frame || 'frame-classic',
    ink: receipt.ink || 'ink-sepia',
    font: receipt.font || 'font-literary',
    stamp: receipt.stamp || 'dhaka',
    seal: receipt.seal || 'monogram',
    waxColor: receipt.waxColor || '#7A1F1F',
    postcardVariant: receipt.postcardVariant,
    sentAtMs: receipt.sentAtMs,
    arrivesAtMs: receipt.arrivesAtMs,
    distanceKm: hideOrigin ? 0 : receipt.distanceKm,
    leagues: hideOrigin ? 0 : Math.max(0, Math.round(receipt.distanceKm / 4.828)),
    carrier: normalizeCarrierMode(receipt.carrier),
    totalHours: Math.round((totalMs / 3600000) * 10) / 10,
    postage: receipt.postage || '1d',
    opened: receipt.serverStatus === 'OPENED',
    archived: false,
    collected: true,
    deliveryState:
      receipt.serverStatus === 'RECALLED'
        ? 'RECALLED'
        : receipt.serverStatus === 'OPENED'
          ? 'OPENED'
          : receipt.serverStatus === 'ARRIVED'
            ? 'ARRIVED_AT_POSTBOX'
            : 'IN_TRANSIT',
    version: 1,
    replyCoupon: receipt.token,
  };
}

export function guestReplyToLetterRecord(
  reply: SyncedGuestReply,
  openedIds: ReadonlySet<string>,
  archivedIds?: ReadonlySet<string>
): LetterRecord {
  const spec = reply.stationerySpec ?? {};
  const sentAtMs = new Date(reply.sentAt).getTime();
  const arrivesAtMs = new Date(reply.arrivesAt).getTime();
  const archived = !reply.inTransit && Boolean(archivedIds?.has(reply.letterId));
  const opened = archived || (!reply.inTransit && openedIds.has(reply.letterId));

  return {
    id: reply.letterId,
    direction: 'incoming',
    senderType: reply.senderType === 'ANONYMOUS' ? 'ANONYMOUS' : 'USER',
    senderPostalAddress: reply.senderPostalAddress ?? undefined,
    senderName: reply.senderDisplayName || 'Correspondent',
    senderCity: reply.senderCitySlug || 'dhaka',
    recipientName: reply.recipientDisplayName || 'You',
    recipientCity: reply.recipientCitySlug || 'dhaka',
    salutation: reply.salutation || '',
    body: reply.bodyText || '',
    closing: reply.closing || '',
    paper: (spec.paper as PaperStockId) || 'stock-parchment',
    frame: (spec.frame as FrameStyleId) || 'frame-classic',
    ink: (spec.ink as InkColorId) || 'ink-sepia',
    font: (spec.font as LetterFontId) || 'font-literary',
    stamp: (spec.stamp as StampId) || 'dhaka',
    seal: (spec.seal as SealEmblemId) || 'monogram',
    waxColor: spec.waxColor || '#7A1F1F',
    postcardVariant: spec.postcardVariant as PostcardVariantId | undefined,
    attachedTrack: spec.attachedTrack ?? null,
    sentAtMs,
    arrivesAtMs,
    distanceKm: reply.distanceKm ?? 0,
    leagues: reply.leagues ?? 0,
    carrier: normalizeCarrierMode(reply.carrierMode),
    totalHours: reply.totalHours ?? 0,
    postage: reply.postageTariff || '1d',
    opened,
    archived,
    collected: true,
    deliveryState: reply.inTransit
      ? 'IN_TRANSIT'
      : archived
        ? 'ARCHIVED'
        : opened
          ? 'OPENED'
          : 'COLLECTED',
    version: 1,
    replyToId: reply.replyToLetterId,
  };
}
