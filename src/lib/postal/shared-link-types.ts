import type { AttachedMusicTrack, StationerySpec } from '@/types/postal';

export const SHARED_LINK_DAILY_LIMIT = 30;
export const SHARED_LINK_MONTHLY_LIMIT = 200;
export const SHARED_LINK_MIN_HOLD_MS = 5 * 60 * 1000;
export const SHARED_LINK_MAX_HOLD_MS = 366 * 24 * 60 * 60 * 1000;

export type SharedLinkStatus = 'LOCKED' | 'SEALED' | 'OPENED' | 'REPLIED' | 'FROZEN' | 'REVOKED';
export type SharedLinkAccessMode = 'SINGLE_RECIPIENT' | 'PUBLIC';

export interface SharedLinkQuota {
  usedToday: number;
  dailyLimit: number;
  remainingToday: number;
  usedThisMonth: number;
  monthlyLimit: number;
  remainingThisMonth: number;
  canCreate: boolean;
  isExempt?: boolean;
  dailyResetsAtMs?: number;
  monthlyResetsAtMs?: number;
  lastAdminResetAtMs?: number | null;
}

export type SharedLinkOpenDeviceType = 'mobile' | 'tablet' | 'desktop' | 'unknown';

export interface SharedLinkOpenInsightEvent {
  openedAtMs: number;
  deviceType: SharedLinkOpenDeviceType;
  countryCode: string | null;
  city: string | null;
  isFirstOpen: boolean;
}

export interface PublicSealedLinkPayload {
  slug: string;
  recipientLabel: string | null;
  accessMode: SharedLinkAccessMode;
  senderDisplayName: string;
  senderPoBoxCode: string | null;
  senderPostalAddress: string | null;
  senderCitySlug: string;
  sentAtMs: number;
  unlockAtMs: number | null;
  serverNowMs: number;
  locked: boolean;
  alreadyOpened: boolean;
  stationery: StationerySpec;
  letterId: string | null;
  salutation: string | null;
  bodyText: string | null;
  closing: string | null;
  openedAtMs: number | null;
}

export interface CreateSharedLetterResponse {
  letterId: string;
  slug: string;
  shareUrl: string;
  sharePath: string;
  accessMode: SharedLinkAccessMode;
  unlockAt: string | null;
  unlockAtMs: number | null;
  quota: SharedLinkQuota;
}

export interface OpenSealedLinkResponse {
  ok: true;
  firstOpen: boolean;
  senderPreview?: boolean;
  accessMode?: SharedLinkAccessMode;
  letterId: string;
  salutation: string;
  bodyText: string;
  closing: string;
  openedAtMs: number;
  serverNowMs: number;
  attachedTrack: AttachedMusicTrack | null;
}

export interface SharedLinkListItem {
  linkId: string;
  letterId: string;
  slug: string;
  shareUrl: string;
  sharePath: string;
  recipientLabel: string | null;
  accessMode?: SharedLinkAccessMode;
  status: SharedLinkStatus;
  unlockAtMs: number | null;
  openedAtMs: number | null;
  openCount: number;
  uniqueOpenCount?: number;
  lastOpenedAtMs?: number | null;
  recentOpens?: SharedLinkOpenInsightEvent[];
  frozenAtMs?: number | null;
  revokedAtMs: number | null;
  createdAtMs: number;
  sentAtMs: number;
  replyCount: number;
  latestReplyAtMs: number | null;
  senderDisplayName: string;
  senderPoBoxCode: string | null;
  senderPostalAddress: string | null;
  senderCitySlug: string;
  salutation: string;
  bodyText: string;
  closing: string;
  stationery: StationerySpec;
}

export interface ProfileSharedLinksResponse {
  items: SharedLinkListItem[];
  quota: SharedLinkQuota;
  serverNowMs: number;
  nextCursor: string | null;
}
