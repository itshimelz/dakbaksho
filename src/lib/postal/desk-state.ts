import { format1886Date } from '@/lib/postal/transit';
import type { LetterRecord } from '@/types/postal';
import type {
  BlockedSenderEntry,
  DeskContact,
  DeskDraft,
  DeskNotification,
  DeskPersistedState,
  DeskPrefs,
  DeskUser,
} from '@/types/desk';

export const STORAGE_KEYS = {
  state: 'vintage_post_1886_state_v2',
  users: 'vintage_post_1886_users_v1',
  draft: 'vintage_post_1886_draft_v1',
  contacts: 'vintage_post_1886_contacts_v1',
  prefs: 'vintage_post_1886_prefs_v1',
  notifs: 'vintage_post_1886_notifs_v1',
  blocked: 'vintage_post_1886_blocked_v1',
} as const;

export function defaultDraft(user?: DeskUser | null, prefs?: DeskPrefs | null): DeskDraft {
  return {
    senderName: user?.name || '',
    senderCity: user?.homeCity || 'dhaka',
    recipientName: '',
    recipientCity: 'london',
    recipientIdentifier: '',
    anonymous: prefs?.defaultAnonymous ?? false,
    salutation: '',
    body: '',
    closing: '',
    paper: user?.defaultPaper || 'stock-cream',
    frame: 'frame-classic',
    ink: user?.defaultInk || 'ink-sepia',
    font: user?.defaultFont || 'font-literary',
    stamp: 'bengal',
    seal: user?.defaultSeal || 'rose',
    waxColor: user?.defaultWaxColor || '#7A1F1F',
    replyToId: null,
  };
}

export function defaultPrefs(): DeskPrefs {
  return {
    soundEnabled: false,
    gaslampEnabled: false,
    compactMode: false,
    defaultAnonymous: false,
    receivingPolicy: 'EVERYONE',
    allowAnonymousMail: true,
    anonDailyCap: 15,
  };
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
  }
}

export function loadPersistedState(): DeskPersistedState {
  const saved = readJson<DeskPersistedState | null>(STORAGE_KEYS.state, null);
  if (!saved) {
    return { letters: [], almanacOffsetMs: 0, currentUserId: null };
  }
  return {
    letters: Array.isArray(saved.letters) ? saved.letters : [],
    almanacOffsetMs: saved.almanacOffsetMs || 0,
    currentUserId: saved.currentUserId ?? null,
  };
}

export function savePersistedState(state: DeskPersistedState): void {
  writeJson(STORAGE_KEYS.state, state);
}

export function loadUsers(): DeskUser[] {
  return readJson<DeskUser[]>(STORAGE_KEYS.users, []);
}

export function saveUsers(users: DeskUser[]): void {
  writeJson(STORAGE_KEYS.users, users);
}

export function loadContacts(): DeskContact[] {
  return readJson<DeskContact[]>(STORAGE_KEYS.contacts, []);
}

export function saveContacts(contacts: DeskContact[]): void {
  writeJson(STORAGE_KEYS.contacts, contacts);
}

export function loadBlockedSenders(): BlockedSenderEntry[] {
  return readJson<BlockedSenderEntry[]>(STORAGE_KEYS.blocked, []);
}

export function saveBlockedSenders(entries: BlockedSenderEntry[]): void {
  writeJson(STORAGE_KEYS.blocked, entries);
}

export function loadPrefs(): DeskPrefs {
  return { ...defaultPrefs(), ...readJson<Partial<DeskPrefs>>(STORAGE_KEYS.prefs, {}) };
}

export function savePrefs(prefs: DeskPrefs): void {
  writeJson(STORAGE_KEYS.prefs, prefs);
}

export function loadNotifications(): DeskNotification[] {
  return readJson<DeskNotification[]>(STORAGE_KEYS.notifs, []);
}

export function saveNotifications(notifs: DeskNotification[]): void {
  writeJson(STORAGE_KEYS.notifs, notifs);
}

export function loadDraft(user?: DeskUser | null): DeskDraft {
  return readJson(STORAGE_KEYS.draft, defaultDraft(user));
}

export function saveDraft(draft: DeskDraft): void {
  writeJson(STORAGE_KEYS.draft, draft);
}

export function getEraMs(almanacOffsetMs: number): number {
  return Date.now() + almanacOffsetMs;
}

export function formatClockTime(realMs: number): string {
  const d = new Date(realMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatEraClockLabel(realMs: number): string {
  return `${formatClockTime(realMs)} · 1886 Postal Standard`;
}

export function formatAlmanacOffsetLabel(offsetMs: number): string {
  if (!offsetMs) return 'Synced to live 1886 time';
  const hours = Math.round(offsetMs / 3600000);
  if (hours > 0) return `Advanced +${hours}h · ${format1886Date(Date.now() + offsetMs)}`;
  return `Rewound ${hours}h · ${format1886Date(Date.now() + offsetMs)}`;
}

export function letterBuckets(letters: LetterRecord[], eraMs: number) {
  const active = letters.filter(
    (l) => !l.quarantined && l.deliveryState !== 'RECALLED' && l.deliveryState !== 'QUARANTINED'
  );
  const quarantined = letters.filter(
    (l) => l.quarantined || l.deliveryState === 'QUARANTINED'
  );
  const uncollected = active.filter((l) => l.arrivesAtMs <= eraMs && !l.archived && !l.collected);
  const inTransit = active.filter((l) => l.arrivesAtMs > eraMs);
  const inbox = active.filter((l) => l.arrivesAtMs <= eraMs && !l.archived && l.collected);
  const keepsakes = active.filter((l) => l.archived);
  return { uncollected, inTransit, inbox, keepsakes, quarantined };
}
