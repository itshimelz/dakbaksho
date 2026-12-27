import {
  DEFAULT_ANONYMOUS_SENDER_NAME,
  isDefaultAnonymousSenderName,
} from '@/lib/postal/addressing';
import type {
  AttachedMusicTrack,
  CarrierMode,
  ContactStatus,
  DeliveryState,
  FrameStyleId,
  InkColorId,
  LetterFontId,
  LetterRecord,
  PaperStockId,
  PostcardVariantId,
  SealEmblemId,
  StampId,
} from '@/types/postal';

export interface ServerLetterRow {
  letterId: string;
  senderType: string;
  isAnonymous?: boolean;
  senderUserId: string | null;
  senderGuestDeskId?: string | null;
  senderPostalAddress: string | null;
  senderDisplayName: string;
  senderCitySlug: string;
  recipientUserId: string | null;
  recipientGuestDeskId?: string | null;
  hideDestination?: boolean;
  recipientPoBoxCode: string | null;
  recipientPostalAddress: string | null;
  recipientDisplayName: string;
  recipientCitySlug: string;
  distanceKm: number;
  leagues: number;
  carrierMode: string;
  totalHours: number;
  postageTariff: string;
  sentAt: string | Date;
  arrivesAt: string | Date;
  collectedAt?: string | Date | null;
  openedAt?: string | Date | null;
  archivedAt?: string | Date | null;
  salutation?: string | null;
  bodyText?: string | null;
  closing?: string | null;
  encryptionVersion?: number;
  encryptedPayload?: string | null;
  payloadIv?: string | null;
  recipientWrappedKey?: string | null;
  senderWrappedKey?: string | null;
  stationerySpec?: {
    paper?: string;
    frame?: string;
    ink?: string;
    font?: string;
    stamp?: string;
    seal?: string;
    waxColor?: string;
    postcardVariant?: string;
    attachedTrack?: AttachedMusicTrack | null;
  } | null;
  deliveryState: string;
  version: number;
  replyToLetterId?: string | null;
  hasReplyCoupon?: boolean;
  canRequestContact?: boolean;
  senderContactStatus?: ContactStatus;
}

function toMs(value: string | Date | null | undefined, fallback: number): number {
  if (!value) return fallback;
  if (value instanceof Date) return value.getTime();
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function hasLetterContent(
  letter: Pick<
    LetterRecord,
    'salutation' | 'body' | 'closing' | 'encryptedPayload' | 'payloadIv'
  >
): boolean {
  const hasPlaintext = Boolean(
    letter.body.trim() || letter.salutation.trim() || letter.closing.trim()
  );
  const hasEncrypted = Boolean(letter.encryptedPayload && letter.payloadIv);
  return hasPlaintext || hasEncrypted;
}

export function needsLetterBodyFetch(letter: LetterRecord): boolean {
  return letter.bodyLoaded === false || !hasLetterContent(letter);
}

export function mapServerLetterToRecord(
  row: ServerLetterRow,
  currentUserId: string,
  currentGuestDeskId?: string | null
): LetterRecord {
  const isIncoming =
    (Boolean(currentUserId) && row.recipientUserId === currentUserId) ||
    (Boolean(currentGuestDeskId) && row.recipientGuestDeskId === currentGuestDeskId);
  const isAnon = Boolean(row.isAnonymous) || row.senderType === 'ANONYMOUS';
  const spec = row.stationerySpec ?? {};
  const state = row.deliveryState as DeliveryState;
  const now = Date.now();

  const rawSenderName = row.senderDisplayName?.trim() || '';
  const senderName =
    isAnon && (!rawSenderName || isDefaultAnonymousSenderName(rawSenderName))
      ? DEFAULT_ANONYMOUS_SENDER_NAME
      : rawSenderName || (isAnon ? DEFAULT_ANONYMOUS_SENDER_NAME : 'Correspondent');

  const hasBodyFields =
    'bodyText' in row ||
    'encryptedPayload' in row ||
    'salutation' in row ||
    'closing' in row;
  const hasRowContent = Boolean(
    (typeof row.bodyText === 'string' && row.bodyText.trim()) ||
      (typeof row.salutation === 'string' && row.salutation.trim()) ||
      (typeof row.closing === 'string' && row.closing.trim()) ||
      (row.encryptedPayload && row.payloadIv)
  );
  const isMaskedIncoming =
    isIncoming && (state === 'QUEUED' || state === 'IN_TRANSIT') && !hasRowContent;
  const bodyLoaded = hasBodyFields && !isMaskedIncoming;

  return {
    id: row.letterId,
    direction: isIncoming ? 'incoming' : 'outgoing',
    senderType: isAnon ? 'ANONYMOUS' : 'USER',
    senderName,
    senderCity: row.senderCitySlug || 'dhaka',
    senderPostalAddress: isAnon ? undefined : (row.senderPostalAddress ?? undefined),
    recipientName: row.recipientDisplayName || 'Correspondent',
    recipientCity: row.recipientCitySlug || 'dhaka',
    recipientPoBoxCode: row.recipientPoBoxCode ?? undefined,
    recipientPostalAddress: row.recipientPostalAddress ?? undefined,
    salutation: row.salutation ?? '',
    body:
      bodyLoaded
        ? (row.bodyText ??
          (row.encryptionVersion === 1
            ? '(Encrypted letter — unlock with your vault passphrase to read.)'
            : ''))
        : '',
    closing: row.closing ?? '',
    bodyLoaded,
    encryptionVersion: row.encryptionVersion ?? 0,
    encryptedPayload: row.encryptedPayload ?? null,
    payloadIv: row.payloadIv ?? null,
    recipientWrappedKey: row.recipientWrappedKey ?? null,
    senderWrappedKey: row.senderWrappedKey ?? null,
    paper: (spec.paper as PaperStockId) || 'stock-cream',
    frame: (spec.frame as FrameStyleId) || 'frame-classic',
    ink: (spec.ink as InkColorId) || 'ink-sepia',
    font:
      spec.font === 'font-bn-hand'
        ? 'font-bn-calligraphy'
        : ((spec.font as LetterFontId) || 'font-literary'),
    stamp: (spec.stamp as StampId) || 'bengal',
    seal: (spec.seal as SealEmblemId) || 'rose',
    waxColor: spec.waxColor || '#7A1F1F',
    postcardVariant: spec.postcardVariant as PostcardVariantId | undefined,
    attachedTrack: spec.attachedTrack ?? null,
    sentAtMs: toMs(row.sentAt, now),
    arrivesAtMs: toMs(row.arrivesAt, now),
    distanceKm: Number(row.distanceKm) || 0,
    leagues: Number(row.leagues) || 0,
    carrier: (row.carrierMode as CarrierMode) || 'City Foot Post',
    totalHours: Number(row.totalHours) || 0,
    postage: row.postageTariff || '½ Anna (6 Pies)',
    opened: Boolean(row.openedAt) || state === 'OPENED' || state === 'ARCHIVED',
    archived: Boolean(row.archivedAt) || state === 'ARCHIVED',
    collected:
      Boolean(row.collectedAt) ||
      state === 'COLLECTED' ||
      state === 'OPENED' ||
      state === 'ARCHIVED',
    quarantined: state === 'QUARANTINED',
    deliveryState: state,
    version: Number(row.version) || 1,
    replyToId: row.replyToLetterId ?? null,
    hasReplyCoupon: Boolean(row.hasReplyCoupon),
    canRequestContact: Boolean(
      !isAnon &&
        isIncoming &&
        (row.canRequestContact ?? (row.senderUserId !== null && row.senderUserId !== currentUserId))
    ),
    contactStatus:
      isAnon || !isIncoming
        ? 'none'
        : (row.senderContactStatus ??
          ((row.canRequestContact ?? (row.senderUserId !== null && row.senderUserId !== currentUserId))
            ? 'can_request'
            : 'none')),
  };
}
