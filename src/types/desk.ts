import type {
  AttachedMusicTrack,
  FrameStyleId,
  InkColorId,
  LetterFontId,
  LetterRecord,
  NameVisibility,
  PaperStockId,
  ReceivingPolicy,
  SealEmblemId,
  StampId,
} from '@/types/postal';

export interface DeskContact {
  name: string;
  city: string;
  poBox: string;
  poBoxCode?: string | null;
  postalAddress?: string | null;
}

export interface DeskContactRequest {
  requestId: string;
  letterId: string | null;
  requesterName: string;
  requesterCity: string;
  requesterAddress: string;
  createdAtMs: number;
}

export interface DeskOutgoingContactRequest {
  requestId: string;
  letterId: string | null;
  targetName: string;
  targetCity: string;
  targetAddress: string;
  createdAtMs: number;
}

export interface BlockedSenderEntry {
  id: string;
  label: string;
  poBoxCode?: string | null;
  isAnonymous: boolean;
  reason?: string | null;
  createdAtMs: number;
}

export interface DeskNotification {
  id: string;
  letterId: string;
  title: string;
  message: string;
  createdAtMs: number;
  read: boolean;
}

export interface DeskUser {
  id: string;
  name: string;
  email: string;
  homeCity: string;
  bio: string;
  poBox: string;
  handle?: string;
  defaultSeal: SealEmblemId;
  defaultWaxColor: string;
  defaultPaper?: PaperStockId;
  defaultFrame?: FrameStyleId;
  defaultInk?: InkColorId;
  defaultFont?: LetterFontId;
  defaultStamp?: StampId;
  isAdmin?: boolean;
  joinedMs: number;
}

export interface DeskPrefs {
  soundEnabled: boolean;
  gaslampEnabled: boolean;
  compactMode: boolean;
  defaultAnonymous: boolean;
  receivingPolicy: ReceivingPolicy;
  allowAnonymousMail: boolean;
  hideHandle: boolean;
  nameVisibility: NameVisibility;
  anonDailyCap: number;
  defaultPaper?: PaperStockId;
  defaultFrame?: FrameStyleId;
  defaultInk?: InkColorId;
  defaultFont?: LetterFontId;
  defaultStamp?: StampId;
  defaultSeal?: SealEmblemId;
  defaultWaxColor?: string;
}

export interface DeskDraft {
  senderName: string;
  anonymousAlias?: string;
  senderCity: string;
  recipientName: string;
  recipientCity: string;
  recipientIdentifier: string;
  guestHandle?: string;
  anonymous: boolean;
  salutation: string;
  body: string;
  closing: string;
  paper: LetterRecord['paper'];
  frame: LetterRecord['frame'];
  ink: LetterRecord['ink'];
  font: LetterRecord['font'];
  stamp: LetterRecord['stamp'];
  seal: LetterRecord['seal'];
  waxColor: string;
  replyToId: string | null;
  replyViaCoupon?: boolean;
  expressDelivery?: boolean;
  attachedTrack?: AttachedMusicTrack | null;
}

export interface DeskMailboxCounters {
  inTransitCount: number;
  uncollectedCount: number;
  unreadInboxCount: number;
  keepsakeCount: number;
  sentCount: number;
  receivedCount: number;
  unreadNotifCount: number;
  totalDistanceKm: number;
}

export interface DeskPersistedState {
  letters: LetterRecord[];
  almanacOffsetMs: number;
  currentUserId: string | null;
}
