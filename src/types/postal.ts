export type PaperStockId =
  | 'stock-cream'
  | 'stock-parchment'
  | 'stock-foreign'
  | 'stock-botanical'
  | 'stock-aged'
  | 'stock-lined';

export type FrameStyleId =
  | 'frame-classic'
  | 'frame-ornate'
  | 'frame-airmail'
  | 'frame-plain';

export type InkColorId =
  | 'ink-sepia'
  | 'ink-indigo'
  | 'ink-pine'
  | 'ink-charcoal';

export type LetterFontId =
  | 'font-literary'
  | 'font-chancery'
  | 'font-gazette'
  | 'font-typewriter'
  | 'font-hand'
  | 'font-cursive'
  | 'font-inkpen'
  | 'font-bn-serif'
  | 'font-bn-official'
  | 'font-bn-classic'
  | 'font-bn-calligraphy'
  | 'font-bn-nobin';

import type { StampId } from '@/lib/stamps';
export type { StampId };
export type SealEmblemId = 'rose' | 'compass' | 'owl' | 'anchor' | 'monogram' | 'heart';
export type CarrierMode =
  | 'City Foot Post'
  | 'Horse Mail Coach'
  | 'Steam Railway Post'
  | 'Ocean Mail Steamer';

export type ReceivingPolicy =
  | 'EVERYONE'
  | 'REGISTERED_ONLY'
  | 'CONTACTS_ONLY'
  | 'PAUSED';

export type NameVisibility = 'ONLY_ME' | 'CONTACTS' | 'EVERYONE';

export type ContactStatus = 'none' | 'can_request' | 'pending' | 'connected';

export type DeliveryState =
  | 'QUEUED'
  | 'IN_TRANSIT'
  | 'ARRIVED_AT_POSTBOX'
  | 'COLLECTED'
  | 'OPENED'
  | 'ARCHIVED'
  | 'QUARANTINED'
  | 'PENDING_CLAIM'
  | 'RECALLED'
  | 'RETURNED_TO_SENDER'
  | 'UNDELIVERABLE'
  | 'SHARED_LINK';

export type ActiveTab =
  | 'desk'
  | 'transit'
  | 'letterbox'
  | 'keepsakes'
  | 'atlas'
  | 'profile'
  | 'profile_edit'
  | 'profile_shared'
  | 'contacts'
  | 'collection'
  | 'settings';

export type PostcardVariantId =
  | 'express-ribbon'
  | 'airmail-frame'
  | 'kraft-post'
  | 'archival-cream'
  | 'sky-airmail'
  | 'ribbon-slate'
  | 'ivory-post';

export interface StationerySpec {
  paper: PaperStockId;
  frame: FrameStyleId;
  ink: InkColorId;
  font: LetterFontId;
  stamp: StampId;
  seal: SealEmblemId;
  waxColor: string;
  postcardVariant?: PostcardVariantId;
  attachedTrack?: AttachedMusicTrack | null;
}

export interface AttachedMusicTrack {
  trackId: string;
  title: string;
  artist: string;
  artworkUrl: string;
  previewUrl: string;
  durationMs?: number;
}

export interface LetterRecord {
  id: string;
  direction: 'incoming' | 'outgoing';
  senderType: 'USER' | 'ANONYMOUS';
  senderName: string;
  senderCity: string;
  recipientName: string;
  recipientCity: string;
  senderPostalAddress?: string;
  recipientPoBoxCode?: string;
  recipientPostalAddress?: string;
  salutation: string;
  body: string;
  closing: string;
  bodyLoaded?: boolean;
  encryptionVersion?: number;
  encryptedPayload?: string | null;
  payloadIv?: string | null;
  recipientWrappedKey?: string | null;
  senderWrappedKey?: string | null;
  paper: PaperStockId;
  frame: FrameStyleId;
  ink: InkColorId;
  font: LetterFontId;
  stamp: StampId;
  seal: SealEmblemId;
  waxColor: string;
  postcardVariant?: PostcardVariantId;
  attachedTrack?: AttachedMusicTrack | null;
  sentAtMs: number;
  arrivesAtMs: number;
  distanceKm: number;
  leagues: number;
  carrier: CarrierMode;
  totalHours: number;
  postage: string;
  opened: boolean;
  archived: boolean;
  collected: boolean;
  quarantined?: boolean;
  deliveryState?: DeliveryState;
  version: number;
  replyToId?: string | null;
  recalledAtMs?: number | null;
  hasReplyCoupon?: boolean;
  replyCoupon?: string | null;
  canRequestContact?: boolean;
  contactStatus?: ContactStatus;
}
