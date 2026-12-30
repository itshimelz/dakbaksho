import { CITY_MAP, getCityById } from '@/lib/constants/cities';
import { formatPostalEmail } from '@/lib/postal/handles';
import type { NameVisibility, ReceivingPolicy } from '@/types/postal';

export const CROCKFORD_POBOX_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const RECALL_WINDOW_MS = 5 * 60 * 1000;
export const RECALLED_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
export const CONTACT_DECLINED_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const UNDISCLOSED_ORIGIN_SLUG = 'undisclosed';
export const DEFAULT_ANONYMOUS_SENDER_NAME = 'Anonymous';

const LEGACY_ANONYMOUS_SENDER_NAMES = new Set([
  'anonymous',
  'an anonymous correspondent',
  'anonymous correspondent',
]);

export function isDefaultAnonymousSenderName(name?: string | null): boolean {
  const normalized = (name ?? '').trim().toLowerCase();
  return LEGACY_ANONYMOUS_SENDER_NAMES.has(normalized);
}

export function normalizeAnonymousSenderName(name?: string | null): string {
  const trimmed = (name ?? '').trim();
  if (!trimmed || isDefaultAnonymousSenderName(trimmed)) {
    return DEFAULT_ANONYMOUS_SENDER_NAME;
  }
  return trimmed;
}

export function isRecalledWithinRetention(
  letter: {
    deliveryState?: string | null;
    sentAtMs: number;
    recalledAtMs?: number | null;
  },
  nowMs = Date.now()
): boolean {
  if (letter.deliveryState !== 'RECALLED') return false;
  const baseMs = letter.recalledAtMs ?? letter.sentAtMs;
  return baseMs + RECALLED_RETENTION_MS > nowMs;
}

export function formatRecalledRemaining(
  sentAtMs: number,
  recalledAtMs?: number | null,
  nowMs = Date.now()
): string {
  const expiresAtMs = (recalledAtMs ?? sentAtMs) + RECALLED_RETENTION_MS;
  const remMs = Math.max(0, expiresAtMs - nowMs);
  const days = Math.floor(remMs / (24 * 60 * 60 * 1000));
  if (days >= 1) return `Removes in ${days}d`;
  const hours = Math.max(1, Math.ceil(remMs / (60 * 60 * 1000)));
  return `Removes in ${hours}h`;
}

export function isOriginHidden(letter: {
  senderType?: string | null;
  isAnonymous?: boolean | null;
  senderCity?: string | null;
  senderCitySlug?: string | null;
}): boolean {
  if (letter.isAnonymous === true) {
    return true;
  }
  const city = (letter.senderCity ?? letter.senderCitySlug ?? '').trim();
  if (
    letter.senderCity === UNDISCLOSED_ORIGIN_SLUG ||
    letter.senderCitySlug === UNDISCLOSED_ORIGIN_SLUG
  ) {
    return true;
  }
  return letter.senderType === 'ANONYMOUS' && !city;
}

export function isDestinationHidden(letter: {
  hideDestination?: boolean | null;
  recipientCity?: string | null;
  recipientCitySlug?: string | null;
}): boolean {
  if (letter.hideDestination === true) {
    return true;
  }
  return (
    letter.recipientCity === UNDISCLOSED_ORIGIN_SLUG ||
    letter.recipientCitySlug === UNDISCLOSED_ORIGIN_SLUG
  );
}

export function resolveSafeCitySlug(
  slug: string | null | undefined,
  fallback = 'dhaka'
): string {
  const trimmed = (slug ?? '').trim();
  if (
    trimmed &&
    trimmed !== UNDISCLOSED_ORIGIN_SLUG &&
    Object.prototype.hasOwnProperty.call(CITY_MAP, trimmed)
  ) {
    return trimmed;
  }
  return Object.prototype.hasOwnProperty.call(CITY_MAP, fallback) ? fallback : 'dhaka';
}

const CITY_COUNTRY_ISO2: Record<string, string> = {
  kolkata: 'IN',
  delhi: 'IN',
  mumbai: 'IN',
  singapore: 'SG',
  tokyo: 'JP',
  cairo: 'EG',
  istanbul: 'TR',
  vienna: 'AT',
  rome: 'IT',
  paris: 'FR',
  london: 'GB',
  new_york: 'US',
  boston: 'US',
  san_francisco: 'US',
  sydney: 'AU',
  riyadh: 'SA',
  jeddah: 'SA',
  dammam: 'SA',
  dubai: 'AE',
  abu_dhabi: 'AE',
  sharjah: 'AE',
  doha: 'QA',
  kuwait_city: 'KW',
  muscat: 'OM',
  manama: 'BH',
  birmingham: 'GB',
  manchester: 'GB',
  luton: 'GB',
  bradford: 'GB',
  oldham: 'GB',
  edinburgh: 'GB',
  detroit: 'US',
  paterson: 'US',
  los_angeles: 'US',
  washington_dc: 'US',
  chicago: 'US',
  houston: 'US',
  dallas: 'US',
  atlanta: 'US',
  miami: 'US',
  seattle: 'US',
  philadelphia: 'US',
  toronto: 'CA',
  montreal: 'CA',
  vancouver: 'CA',
  calgary: 'CA',
  ottawa: 'CA',
  edmonton: 'CA',
  milan: 'IT',
  venice: 'IT',
  naples: 'IT',
  berlin: 'DE',
  munich: 'DE',
  frankfurt: 'DE',
  lisbon: 'PT',
  madrid: 'ES',
  barcelona: 'ES',
  amsterdam: 'NL',
  stockholm: 'SE',
  athens: 'GR',
  kuala_lumpur: 'MY',
  penang: 'MY',
  johor_bahru: 'MY',
  seoul: 'KR',
  osaka: 'JP',
  bangkok: 'TH',
  hong_kong: 'HK',
  beijing: 'CN',
  melbourne: 'AU',
  brisbane: 'AU',
  perth: 'AU',
  adelaide: 'AU',
  canberra: 'AU',
  auckland: 'NZ',
  agartala: 'IN',
  siliguri: 'IN',
  guwahati: 'IN',
  bengaluru: 'IN',
  chennai: 'IN',
  johannesburg: 'ZA',
  cape_town: 'ZA',
};

const CANONICAL_PO_BOX_REGEX = /^[A-Z]{2}-[A-Z0-9]{3,6}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/;
const LEGACY_PO_BOX_REGEX = /^PO-[A-Z]{3}-[0-9]{4}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function getCityCountryIso2(cityId: string): string {
  return CITY_COUNTRY_ISO2[cityId] ?? 'BD';
}

export function normalizePoBoxCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-');
}

export function isCanonicalPoBoxCode(raw: string): boolean {
  return CANONICAL_PO_BOX_REGEX.test(normalizePoBoxCode(raw));
}

export function isAcceptedPoBoxCode(raw: string): boolean {
  const normalized = normalizePoBoxCode(raw);
  return CANONICAL_PO_BOX_REGEX.test(normalized) || LEGACY_PO_BOX_REGEX.test(normalized);
}

export function isValidEmailAddress(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed.length <= 160 && EMAIL_REGEX.test(trimmed);
}

export function buildCanonicalPoBoxCode(cityId: string, entropyBytes?: Uint8Array): string {
  const city = getCityById(cityId);
  const iso2 = getCityCountryIso2(city.id);
  const postSegment = city.postCode.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6) || '1000';
  const bytes = entropyBytes && entropyBytes.length >= 5 ? entropyBytes : new Uint8Array(5);
  if (!entropyBytes) {
    globalThis.crypto.getRandomValues(bytes);
  }
  let suffix = '';
  for (let i = 0; i < 5; i++) {
    suffix += CROCKFORD_POBOX_ALPHABET[bytes[i] % CROCKFORD_POBOX_ALPHABET.length];
  }
  return `${iso2}-${postSegment}-${suffix}`;
}

export function canRecallLetter(
  sentAtMs: number,
  nowMs = Date.now(),
  deliveryState?: string
): boolean {
  if (deliveryState && deliveryState !== 'QUEUED') {
    return false;
  }
  const elapsed = nowMs - sentAtMs;
  return elapsed >= 0 && elapsed <= RECALL_WINDOW_MS;
}

export interface ReceivingEvaluationInput {
  isAnon: boolean;
  isSelf: boolean;
  isBlocked: boolean;
  isContact: boolean;
  policy: ReceivingPolicy;
  allowAnonymousMail: boolean;
  withinAnonCap: boolean;
}

export const DEFAULT_ANON_DAILY_CAP = 10;

export interface ReceivingDecision {
  outcome: 'ACCEPT' | 'QUARANTINE' | 'SILENT_DROP' | 'REJECT';
  deliveryState?: 'QUEUED' | 'QUARANTINED';
  reason?:
    | 'SELF_SEND_FORBIDDEN'
    | 'SENDER_BLOCKED'
    | 'MAILBOX_PAUSED'
    | 'ANONYMOUS_DISALLOWED'
    | 'ANON_CAP_EXCEEDED'
    | 'NOT_IN_CONTACTS';
  httpStatus?: number;
}

export function evaluateReceivingDecision(input: ReceivingEvaluationInput): ReceivingDecision {
  if (input.isSelf) {
    return {
      outcome: 'REJECT',
      reason: 'SELF_SEND_FORBIDDEN',
      httpStatus: 400,
    };
  }

  if (input.isBlocked) {
    return {
      outcome: 'SILENT_DROP',
      reason: 'SENDER_BLOCKED',
      httpStatus: 202,
    };
  }

  if (input.policy === 'PAUSED') {
    if (input.isAnon) {
      return {
        outcome: 'SILENT_DROP',
        reason: 'MAILBOX_PAUSED',
        httpStatus: 202,
      };
    }
    return {
      outcome: 'REJECT',
      reason: 'MAILBOX_PAUSED',
      httpStatus: 403,
    };
  }

  if (input.isAnon) {
    if (!input.allowAnonymousMail || input.policy !== 'EVERYONE') {
      return {
        outcome: 'SILENT_DROP',
        reason: 'ANONYMOUS_DISALLOWED',
        httpStatus: 202,
      };
    }
    if (!input.withinAnonCap) {
      return {
        outcome: 'SILENT_DROP',
        reason: 'ANON_CAP_EXCEEDED',
        httpStatus: 202,
      };
    }
    return { outcome: 'ACCEPT', deliveryState: 'QUEUED' };
  }

  if (input.policy === 'CONTACTS_ONLY' && !input.isContact) {
    return {
      outcome: 'QUARANTINE',
      deliveryState: 'QUARANTINED',
      reason: 'NOT_IN_CONTACTS',
    };
  }

  return { outcome: 'ACCEPT', deliveryState: 'QUEUED' };
}

const SENSITIVE_LETTER_FIELDS = new Set([
  'senderAnonFpHash',
  'senderGuestSessionHash',
  'anonReplyTokenHash',
  'recipientEmailHash',
]);

export function sanitizeLetterForClient<T extends Record<string, unknown>>(
  row: T,
  options?: { viewerRole?: 'sender' | 'recipient' }
): Omit<
  T,
  'senderAnonFpHash' | 'senderGuestSessionHash' | 'anonReplyTokenHash' | 'recipientEmailHash'
> {
  const viewerRole = options?.viewerRole ?? 'sender';
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (!SENSITIVE_LETTER_FIELDS.has(key)) {
      clean[key] = value;
    }
  }
  let originHiddenForViewer = false;
  if (clean.isAnonymous === true || clean.senderType === 'ANONYMOUS') {
    const hadAccountSender = Boolean(row.senderUserId);
    const citySlug = typeof clean.senderCitySlug === 'string' ? clean.senderCitySlug.trim() : '';
    const hideCity =
      clean.isAnonymous === true ||
      hadAccountSender ||
      !citySlug ||
      citySlug === UNDISCLOSED_ORIGIN_SLUG;
    clean.senderUserId = null;
    if (hideCity) {
      originHiddenForViewer = true;
      clean.senderGuestDeskId = null;
      clean.senderCitySlug = UNDISCLOSED_ORIGIN_SLUG;
      clean.originGpoId = null;
      clean.distanceKm = 0;
      clean.leagues = 0;
    }
    clean.senderPostalAddress = null;
    const rawName = typeof clean.senderDisplayName === 'string' ? clean.senderDisplayName.trim() : '';
    clean.senderDisplayName = hideCity
      ? normalizeAnonymousSenderName(rawName)
      : rawName || 'A Guest Correspondent';
  }
  if (clean.hideDestination === true || clean.recipientCitySlug === UNDISCLOSED_ORIGIN_SLUG) {
    const recipientCitySlug =
      typeof clean.recipientCitySlug === 'string' ? clean.recipientCitySlug.trim() : '';
    const canRevealOwnDestination =
      viewerRole === 'recipient' &&
      recipientCitySlug.length > 0 &&
      recipientCitySlug !== UNDISCLOSED_ORIGIN_SLUG;
    if (canRevealOwnDestination) {
      clean.hideDestination = false;
      if (originHiddenForViewer) {
        clean.distanceKm = 0;
        clean.leagues = 0;
      }
    } else {
      clean.recipientCitySlug = UNDISCLOSED_ORIGIN_SLUG;
      clean.destinationGpoId = null;
      clean.distanceKm = 0;
      clean.leagues = 0;
    }
  }
  return clean as Omit<T, 'senderAnonFpHash' | 'senderGuestSessionHash' | 'anonReplyTokenHash' | 'recipientEmailHash'>;
}

export function resolveVisibleCorrespondentName(input: {
  name: string;
  nameVisibility?: NameVisibility | null;
  poBoxCode: string;
  handle?: string | null;
  hideHandle?: boolean | null;
  isMutualContact: boolean;
}): string {
  const visibility = input.nameVisibility ?? 'ONLY_ME';
  if (visibility === 'EVERYONE') {
    return input.name;
  }
  if (visibility === 'CONTACTS' && input.isMutualContact) {
    return input.name;
  }
  const publicHandle =
    input.handle && !input.hideHandle ? formatPostalEmail(input.handle) : null;
  return publicHandle || input.poBoxCode || 'Correspondent';
}

export function formatCooldownRemaining(remainingMs: number): string {
  const safeMs = Math.max(0, remainingMs);
  const totalMinutes = Math.max(1, Math.ceil(safeMs / 60_000));
  if (totalMinutes >= 60) {
    const hours = Math.ceil(totalMinutes / 60);
    return hours === 1 ? '1 hour' : `${hours} hours`;
  }
  return totalMinutes === 1 ? '1 minute' : `${totalMinutes} minutes`;
}

export function formatBlockedSenderForClient(row: {
  id: string;
  blockedUserId: string | null;
  hasAnonHash: string | null;
  reason: string | null;
  createdAt: Date;
  blockedName: string | null;
  blockedPoBox: string | null;
}) {
  const isAnonymous = Boolean(row.hasAnonHash) || !row.blockedUserId;
  return {
    id: row.id,
    label: isAnonymous ? DEFAULT_ANONYMOUS_SENDER_NAME : row.blockedName || 'Correspondent',
    poBoxCode: isAnonymous ? null : (row.blockedPoBox ?? null),
    isAnonymous,
    reason: row.reason ?? null,
    createdAtMs: row.createdAt.getTime(),
  };
}
