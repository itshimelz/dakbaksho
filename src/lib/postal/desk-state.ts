import { pickRandomStationery, type StationeryTheme } from '@/lib/constants/stationery';
import { isRecalledWithinRetention } from '@/lib/postal/addressing';
import { hasLetterContent } from '@/lib/postal/server-letter';
import type { LetterFontId, LetterRecord } from '@/types/postal';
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
  draft: 'vintage_post_1886_draft_v1',
  contacts: 'vintage_post_1886_contacts_v1',
  prefs: 'vintage_post_1886_prefs_v1',
  notifs: 'vintage_post_1886_notifs_v1',
  blocked: 'vintage_post_1886_blocked_v1',
} as const;

function normalizeLegacyFont(font?: string): LetterFontId | undefined {
  if (!font) return undefined;
  return font === 'font-bn-hand' ? 'font-bn-calligraphy' : (font as LetterFontId);
}

export function resolveSavedDefaultStationery(
  user?: DeskUser | null,
  prefs?: DeskPrefs | null
): StationeryTheme {
  return {
    paper: user?.defaultPaper || prefs?.defaultPaper || 'stock-cream',
    frame: user?.defaultFrame || prefs?.defaultFrame || 'frame-classic',
    ink: user?.defaultInk || prefs?.defaultInk || 'ink-sepia',
    font:
      normalizeLegacyFont(user?.defaultFont) ||
      normalizeLegacyFont(prefs?.defaultFont) ||
      'font-literary',
    stamp: user?.defaultStamp || prefs?.defaultStamp || 'bengal',
    seal: user?.defaultSeal || prefs?.defaultSeal || 'rose',
    waxColor: user?.defaultWaxColor || prefs?.defaultWaxColor || '#7A1F1F',
  };
}

export function defaultDraft(
  user?: DeskUser | null,
  prefs?: DeskPrefs | null,
  options?: { randomStyle?: boolean; excludeStyle?: Partial<StationeryTheme> }
): DeskDraft {
  const style =
    options?.randomStyle === false
      ? resolveSavedDefaultStationery(user, prefs)
      : pickRandomStationery(options?.excludeStyle);
  return {
    senderName: prefs?.nameVisibility === 'EVERYONE' ? (user?.name || '') : '',
    senderCity: user?.homeCity || 'dhaka',
    recipientName: '',
    recipientCity: '',
    recipientIdentifier: '',
    anonymous: prefs?.defaultAnonymous ?? false,
    salutation: '',
    body: '',
    closing: '',
    ...style,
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
    hideHandle: false,
    nameVisibility: 'ONLY_ME',
    anonDailyCap: 1000,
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

export function pruneExpiredRecalled(letters: LetterRecord[], nowMs = Date.now()): LetterRecord[] {
  return letters.filter(
    (l) => l.deliveryState !== 'RECALLED' || isRecalledWithinRetention(l, nowMs)
  );
}

export function loadPersistedState(): DeskPersistedState {
  const saved = readJson<DeskPersistedState | null>(STORAGE_KEYS.state, null);
  if (!saved) {
    return { letters: [], almanacOffsetMs: 0, currentUserId: null };
  }
  return {
    letters: Array.isArray(saved.letters)
      ? pruneExpiredRecalled(saved.letters)
          .filter((l) => l.deliveryState !== 'SHARED_LINK')
          .map((l) => (hasLetterContent(l) ? l : { ...l, bodyLoaded: false }))
      : [],
    almanacOffsetMs: saved.almanacOffsetMs || 0,
    currentUserId: saved.currentUserId ?? null,
  };
}

export function savePersistedState(state: DeskPersistedState): void {
  writeJson(STORAGE_KEYS.state, state);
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

export function loadDraft(user?: DeskUser | null, prefs?: DeskPrefs | null): DeskDraft {
  const base = defaultDraft(user, prefs, { randomStyle: true });
  const saved = readJson<Partial<DeskDraft> | null>(STORAGE_KEYS.draft, null);
  if (!saved) return base;
  const merged = { ...base, ...saved };
  merged.font = normalizeLegacyFont(merged.font) || base.font;
  if (!merged.replyToId && !merged.recipientIdentifier?.trim()) {
    merged.recipientCity = '';
  }
  return merged;
}

export function saveDraft(draft: DeskDraft): void {
  writeJson(STORAGE_KEYS.draft, draft);
}

export function formatClockTime(realMs: number): string {
  const d = new Date(realMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatEraClockLabel(realMs: number): string {
  return `${formatClockTime(realMs)} · Local Postal Time`;
}

export function hasLetterArrived(letter: LetterRecord, eraMs: number): boolean {
  return (
    letter.collected ||
    letter.opened ||
    letter.archived ||
    letter.deliveryState === 'ARRIVED_AT_POSTBOX' ||
    letter.deliveryState === 'COLLECTED' ||
    letter.deliveryState === 'OPENED' ||
    letter.deliveryState === 'ARCHIVED' ||
    letter.arrivesAtMs <= eraMs
  );
}

export function letterBuckets(letters: LetterRecord[], eraMs: number) {
  const active = letters.filter(
    (l) =>
      !l.quarantined &&
      l.deliveryState !== 'RECALLED' &&
      l.deliveryState !== 'QUARANTINED' &&
      l.deliveryState !== 'SHARED_LINK'
  );
  const recalled = letters
    .filter(
      (l) =>
        l.direction === 'outgoing' &&
        l.deliveryState === 'RECALLED' &&
        isRecalledWithinRetention(l, eraMs)
    )
    .sort((a, b) => (b.recalledAtMs ?? b.sentAtMs) - (a.recalledAtMs ?? a.sentAtMs));
  const quarantined = letters.filter(
    (l) => l.direction === 'incoming' && (l.quarantined || l.deliveryState === 'QUARANTINED')
  );
  const uncollected = active.filter(
    (l) => l.direction === 'incoming' && hasLetterArrived(l, eraMs) && !l.archived && !l.collected
  );
  const inTransit = active.filter((l) => !hasLetterArrived(l, eraMs));
  const inbox = active.filter(
    (l) => l.direction === 'incoming' && hasLetterArrived(l, eraMs) && !l.archived && l.collected
  );
  const keepsakes = active.filter((l) => l.direction === 'incoming' && l.archived);
  return { uncollected, inTransit, inbox, keepsakes, quarantined, recalled };
}
