import { getCityById } from '@/lib/constants/cities';
import { calculate1886Transit, format1886Date } from '@/lib/postal/transit';
import type { LetterRecord } from '@/types/postal';
import type {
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
} as const;

export function createDefaultUser(): DeskUser {
  return {
    id: 'usr_demo_rahman',
    name: 'E. Rahman',
    email: 'e.rahman@1886post.org',
    password: '1886',
    homeCity: 'dhaka',
    bio: 'Chronicler of river winds, almanacs, and slow dispatches.',
    poBox: 'PO-DAC-1886',
    defaultSeal: 'rose',
    defaultWaxColor: '#7A1F1F',
    joinedMs: Date.now() - 45 * 24 * 3600 * 1000,
  };
}

export function createSeedContacts(): DeskContact[] {
  return [
    { name: 'Clara Ashworth', city: 'london', poBox: 'PO-LON-1842' },
    { name: 'Arundhati Sen', city: 'kolkata', poBox: 'PO-CAL-1879' },
    { name: 'Arthur Pendelton', city: 'london', poBox: 'PO-LON-1881' },
    { name: 'Henrietta Vance', city: 'paris', poBox: 'PO-PAR-1884' },
    { name: 'Lukas Lindner', city: 'vienna', poBox: 'PO-VIE-1885' },
  ];
}

export function createSeedLetters(): LetterRecord[] {
  const now = Date.now();
  const calcutta = calculate1886Transit('kolkata', 'dhaka');
  const london = calculate1886Transit('london', 'dhaka');
  const vienna = calculate1886Transit('vienna', 'dhaka');
  const paris = calculate1886Transit('paris', 'dhaka');

  return [
    {
      id: 'seed_transit_1',
      direction: 'incoming',
      senderType: 'USER',
      senderName: 'Henrietta Vance',
      senderCity: 'paris',
      recipientName: 'E. Rahman',
      recipientCity: 'dhaka',
      salutation: 'My Dear Correspondent,',
      body:
        'The winter mist along the Seine has turned the bookstalls silver this morning. I found the 1842 Bengali-French lexicon you mentioned in your autumn dispatch and have enclosed a transcription of its preface.\n\nI post this by the Marseilles rail-and-steamer packet. By the time it reaches Dacca, the river air will surely be warmer than our grey Parisian sky.',
      closing: 'With warmest regards,',
      paper: 'stock-foreign',
      frame: 'frame-airmail',
      ink: 'ink-indigo',
      font: 'font-literary',
      stamp: 'rail',
      seal: 'compass',
      waxColor: '#22364E',
      sentAtMs: now - Math.round(paris.durationMs * 0.62),
      arrivesAtMs: now + Math.round(paris.durationMs * 0.38),
      distanceKm: paris.distanceKm,
      leagues: paris.leagues,
      carrier: paris.carrier,
      totalHours: paris.totalHours,
      postage: paris.postage,
      opened: false,
      archived: false,
      collected: false,
      version: 1,
    },
    {
      id: 'seed_inbox_1',
      direction: 'incoming',
      senderType: 'USER',
      senderName: 'Arundhati Sen',
      senderCity: 'kolkata',
      recipientName: 'E. Rahman',
      recipientCity: 'dhaka',
      salutation: 'প্রিয় বন্ধু (My Dear Friend),',
      body:
        'The Horse Mail Coach leaves College Street at dawn, so I am writing quickly while the brass lamp still holds oil. The printers at Chitpur have finished setting the new Almanac plates, and the woodcut of the Padma riverboats came out remarkably crisp.\n\nWrite back when the evening breeze settles over the Buriganga. I shall keep the tea kettle ready for your next dispatch.',
      closing: 'Ever yours,',
      paper: 'stock-cream',
      frame: 'frame-classic',
      ink: 'ink-sepia',
      font: 'font-literary',
      stamp: 'bengal',
      seal: 'rose',
      waxColor: '#7A1F1F',
      sentAtMs: now - calcutta.durationMs - 14 * 3600 * 1000,
      arrivesAtMs: now - 14 * 3600 * 1000,
      distanceKm: calcutta.distanceKm,
      leagues: calcutta.leagues,
      carrier: calcutta.carrier,
      totalHours: calcutta.totalHours,
      postage: calcutta.postage,
      opened: false,
      archived: false,
      collected: false,
      version: 1,
    },
    {
      id: 'seed_inbox_2',
      direction: 'incoming',
      senderType: 'ANONYMOUS',
      senderName: 'Arthur Pendelton',
      senderCity: 'london',
      recipientName: 'E. Rahman',
      recipientCity: 'dhaka',
      salutation: 'Dear Sir,',
      body:
        'Your last letter arrived in Fleet Street after nineteen days at sea, smelling faintly of salt air and cedarwood. The Royal Geographical Society has confirmed the barometer readings you recorded during the late monsoon.\n\nDo send word of how the new clock tower fares in the winter fog. A slow letter across half the world still carries more honesty than a hundred clipped telegraph wires.',
      closing: 'Faithfully yours,',
      paper: 'stock-parchment',
      frame: 'frame-ornate',
      ink: 'ink-charcoal',
      font: 'font-literary',
      stamp: 'packet',
      seal: 'anchor',
      waxColor: '#8A611C',
      sentAtMs: now - london.durationMs - 36 * 3600 * 1000,
      arrivesAtMs: now - 36 * 3600 * 1000,
      distanceKm: london.distanceKm,
      leagues: london.leagues,
      carrier: london.carrier,
      totalHours: london.totalHours,
      postage: london.postage,
      opened: false,
      archived: false,
      collected: false,
      version: 1,
    },
    {
      id: 'seed_keepsake_1',
      direction: 'incoming',
      senderType: 'USER',
      senderName: 'Lukas Lindner',
      senderCity: 'vienna',
      recipientName: 'E. Rahman',
      recipientCity: 'dhaka',
      salutation: 'Esteemed Friend,',
      body:
        'I write from a corner table near the Staatsoper with fresh walnut ink. Enclosed in spirit are the piano sketches we spoke of—slow waltzes meant to be played at the pace of a mail coach climbing an alpine pass.\n\nMay this sheet keep its ink sharp for many winters in your keepsake drawer.',
      closing: 'In musical friendship,',
      paper: 'stock-botanical',
      frame: 'frame-ornate',
      ink: 'ink-pine',
      font: 'font-hand',
      stamp: 'imperial',
      seal: 'owl',
      waxColor: '#254736',
      sentAtMs: now - vienna.durationMs - 20 * 24 * 3600 * 1000,
      arrivesAtMs: now - 18 * 24 * 3600 * 1000,
      distanceKm: vienna.distanceKm,
      leagues: vienna.leagues,
      carrier: vienna.carrier,
      totalHours: vienna.totalHours,
      postage: vienna.postage,
      opened: true,
      archived: true,
      collected: true,
      version: 1,
    },
  ];
}

export function createSeedNotifications(letters: LetterRecord[]): DeskNotification[] {
  const transitLetter = letters.find((l) => l.id === 'seed_transit_1');
  if (!transitLetter) return [];
  const from = getCityById(transitLetter.senderCity);
  const to = getCityById(transitLetter.recipientCity);
  return [
    {
      id: 'ntf_seed_1',
      letterId: transitLetter.id,
      title: `Incoming Mail from ${transitLetter.senderName}`,
      message: `${from.name} (${from.postCode}) → ${to.name} (${to.postCode}) via ${transitLetter.carrier}.`,
      createdAtMs: transitLetter.sentAtMs,
      read: false,
    },
  ];
}

export function defaultDraft(user?: DeskUser | null, prefs?: DeskPrefs | null): DeskDraft {
  return {
    senderName: user?.name || 'E. Rahman',
    senderCity: user?.homeCity || 'dhaka',
    recipientName: 'Clara Ashworth',
    recipientCity: 'london',
    recipientIdentifier: '',
    anonymous: prefs?.defaultAnonymous ?? false,
    salutation: 'My Dearest Clara,',
    body: '',
    closing: 'Yours faithfully,',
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
    // quota / private mode
  }
}

export function loadPersistedState(): DeskPersistedState {
  const seeded = createSeedLetters();
  const saved = readJson<DeskPersistedState | null>(STORAGE_KEYS.state, null);
  if (!saved?.letters?.length) {
    return { letters: seeded, almanacOffsetMs: 0, currentUserId: 'usr_demo_rahman' };
  }
  return {
    letters: saved.letters,
    almanacOffsetMs: saved.almanacOffsetMs || 0,
    currentUserId: saved.currentUserId ?? 'usr_demo_rahman',
  };
}

export function savePersistedState(state: DeskPersistedState): void {
  writeJson(STORAGE_KEYS.state, state);
}

export function loadUsers(): DeskUser[] {
  const users = readJson<DeskUser[]>(STORAGE_KEYS.users, []);
  if (!users.length) {
    const demo = createDefaultUser();
    writeJson(STORAGE_KEYS.users, [demo]);
    return [demo];
  }
  return users;
}

export function saveUsers(users: DeskUser[]): void {
  writeJson(STORAGE_KEYS.users, users);
}

export function loadContacts(): DeskContact[] {
  return readJson(STORAGE_KEYS.contacts, createSeedContacts());
}

export function saveContacts(contacts: DeskContact[]): void {
  writeJson(STORAGE_KEYS.contacts, contacts);
}

export function loadPrefs(): DeskPrefs {
  return { ...defaultPrefs(), ...readJson<Partial<DeskPrefs>>(STORAGE_KEYS.prefs, {}) };
}

export function savePrefs(prefs: DeskPrefs): void {
  writeJson(STORAGE_KEYS.prefs, prefs);
}

export function loadNotifications(letters: LetterRecord[]): DeskNotification[] {
  return readJson(STORAGE_KEYS.notifs, createSeedNotifications(letters));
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
  // Display as "1886 postal standard" clock (wall clock, year shifted only in date labels)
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
  const uncollected = letters.filter((l) => l.arrivesAtMs <= eraMs && !l.archived && !l.collected);
  const inTransit = letters.filter((l) => l.arrivesAtMs > eraMs);
  const inbox = letters.filter((l) => l.arrivesAtMs <= eraMs && !l.archived && l.collected);
  const keepsakes = letters.filter((l) => l.archived);
  return { uncollected, inTransit, inbox, keepsakes };
}
