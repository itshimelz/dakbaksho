'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { OpeningCurtain } from '@/components/intro/OpeningCurtain';
import { WritingDesk } from '@/components/desk/WritingDesk';
import { TransitView } from '@/components/mail/TransitView';
import { LetterGridView } from '@/components/mail/LetterGridView';
import { loadWorldAtlasGeometry } from '@/lib/atlas/world-data';

function loadAtlasModule() {
  return import('@/components/atlas/RouteAtlasCanvas')
    .then((m) => m.RouteAtlasCanvas)
    .catch(
      () =>
        new Promise<typeof import('@/components/atlas/RouteAtlasCanvas').RouteAtlasCanvas>((resolve, reject) => {
          window.setTimeout(() => {
            import('@/components/atlas/RouteAtlasCanvas')
              .then((m) => resolve(m.RouteAtlasCanvas))
              .catch(reject);
          }, 250);
        })
    );
}

const RouteAtlasCanvas = dynamic(loadAtlasModule, {
  ssr: false,
  loading: () => (
    <div className="atlas-shell">
      <div className="atlas-stage" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="atlas-overlay-badge" style={{ position: 'static' }}>
          Unrolling 1886 Cartographic Atlas...
        </div>
      </div>
    </div>
  ),
});

class AtlasErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="atlas-shell">
          <div
            className="atlas-stage"
            style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}
          >
            <div className="atlas-overlay-badge" style={{ position: 'static' }}>
              The Route Atlas chunk went out of date after a local rebuild.
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => window.location.reload()}
            >
              Reload Postal Desk
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ProfileView = dynamic(
  () => import('@/components/profile/ProfileView').then((m) => m.ProfileView),
  { ssr: false }
);
const MailStackOverlay = dynamic(
  () => import('@/components/letterbox/MailStackOverlay').then((m) => m.MailStackOverlay),
  { ssr: false }
);
const LetterReaderModal = dynamic(
  () => import('@/components/letterbox/LetterReaderModal').then((m) => m.LetterReaderModal),
  { ssr: false }
);
const UnsealRitual = dynamic(
  () => import('@/components/rituals/UnsealRitual').then((m) => m.UnsealRitual),
  { ssr: false }
);
const FoldDispatchRitual = dynamic(
  () => import('@/components/rituals/FoldDispatchRitual').then((m) => m.FoldDispatchRitual),
  { ssr: false }
);
import {
  AtlasIcon,
  ClockIcon,
  KeepsakeIcon,
  LetterboxIcon,
  QuillIcon,
} from '@/components/icons/PostalIcons';
import { playVintageSound } from '@/lib/audio/vintage-sound';
import {
  createDefaultUser,
  defaultDraft,
  formatAlmanacOffsetLabel,
  formatEraClockLabel,
  letterBuckets,
  loadContacts,
  loadDraft,
  loadNotifications,
  loadPersistedState,
  loadPrefs,
  loadUsers,
  saveContacts,
  saveDraft,
  saveNotifications,
  savePersistedState,
  savePrefs,
  saveUsers,
} from '@/lib/postal/desk-state';
import { calculate1886Transit, format1886Date } from '@/lib/postal/transit';
import type { DeskContact, DeskDraft, DeskNotification, DeskPrefs, DeskUser } from '@/types/desk';
import type { ActiveTab, LetterRecord } from '@/types/postal';

export function PostalDeskApp() {
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('desk');
  const [letters, setLetters] = useState<LetterRecord[]>([]);
  const [almanacOffsetMs, setAlmanacOffsetMs] = useState(0);
  const [users, setUsers] = useState<DeskUser[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>('usr_demo_rahman');
  const [contacts, setContacts] = useState<DeskContact[]>([]);
  const [notifications, setNotifications] = useState<DeskNotification[]>([]);
  const [prefs, setPrefs] = useState<DeskPrefs>({ soundEnabled: false, gaslampEnabled: false });
  const [draft, setDraft] = useState<DeskDraft>(defaultDraft());
  const [eraTick, setEraTick] = useState(Date.now());

  const [stackOpen, setStackOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [alertDismissed, setAlertDismissed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const notifTriggerRef = useRef<HTMLButtonElement | null>(null);
  const notifPanelRef = useRef<HTMLDivElement | null>(null);

  const [readerLetter, setReaderLetter] = useState<LetterRecord | null>(null);
  const [unsealLetter, setUnsealLetter] = useState<LetterRecord | null>(null);
  const [ritualLetter, setRitualLetter] = useState<LetterRecord | null>(null);
  const [atlasLetterId, setAtlasLetterId] = useState<string | null>(null);

  const user = useMemo(
    () => users.find((u) => u.id === currentUserId) || null,
    [users, currentUserId]
  );

  useEffect(() => {
    const state = loadPersistedState();
    const loadedUsers = loadUsers();
    const u = loadedUsers.find((x) => x.id === state.currentUserId) || loadedUsers[0] || createDefaultUser();
    setLetters(state.letters);
    setAlmanacOffsetMs(state.almanacOffsetMs);
    setCurrentUserId(state.currentUserId);
    setUsers(loadedUsers.length ? loadedUsers : [u]);
    setContacts(loadContacts());
    setNotifications(loadNotifications(state.letters));
    setPrefs(loadPrefs());
    setDraft(loadDraft(u));
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    savePersistedState({ letters, almanacOffsetMs, currentUserId });
  }, [hydrated, letters, almanacOffsetMs, currentUserId]);

  useEffect(() => {
    if (!hydrated) return;
    savePrefs(prefs);
  }, [hydrated, prefs]);

  // Sync gaslamp-mode class onto document.body so body.gaslamp-mode styles take effect
  useEffect(() => {
    document.body.classList.toggle('gaslamp-mode', prefs.gaslampEnabled);
    return () => {
      document.body.classList.remove('gaslamp-mode');
    };
  }, [prefs.gaslampEnabled]);

  // Debounce draft persistence so typing never blocks the main thread with sync localStorage writes
  const draftLatestRef = useRef(draft);
  draftLatestRef.current = draft;

  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => saveDraft(draft), 350);
    return () => window.clearTimeout(t);
  }, [hydrated, draft]);

  useEffect(() => {
    if (!hydrated) return;
    const flush = () => saveDraft(draftLatestRef.current);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveContacts(contacts);
  }, [hydrated, contacts]);

  useEffect(() => {
    if (!hydrated) return;
    saveNotifications(notifications);
  }, [hydrated, notifications]);

  useEffect(() => {
    if (!hydrated) return;
    saveUsers(users);
  }, [hydrated, users]);

  useEffect(() => {
    const id = window.setInterval(() => setEraTick(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useLayoutEffect(() => {
    if (!notifOpen) return;
    const trigger = notifTriggerRef.current;
    const panel = notifPanelRef.current;
    if (!trigger || !panel) return;

    const positionArrow = () => {
      if (window.innerWidth <= 720) {
        panel.classList.add('mobile-fixed');
        return;
      }
      panel.classList.remove('mobile-fixed');
      const tRect = trigger.getBoundingClientRect();
      const pRect = panel.getBoundingClientRect();
      if (!pRect.width) return;
      const triggerCenterX = tRect.left + tRect.width / 2;
      const rawArrowX = triggerCenterX - pRect.left;
      const clampedArrowX = Math.max(18, Math.min(pRect.width - 18, rawArrowX));
      panel.style.setProperty('--popover-arrow-x', `${Math.round(clampedArrowX)}px`);
    };

    positionArrow();
    const raf = requestAnimationFrame(positionArrow);
    window.addEventListener('resize', positionArrow);
    window.addEventListener('scroll', positionArrow, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', positionArrow);
      window.removeEventListener('scroll', positionArrow, true);
    };
  }, [notifOpen, notifications.length]);

  useEffect(() => {
    if (!notifOpen) return;
    const onPointer = (e: MouseEvent) => {
      const t = e.target as Node;
      if (notifTriggerRef.current?.contains(t) || notifPanelRef.current?.contains(t)) return;
      setNotifOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [notifOpen]);

  // Stable era clock (only changes on 30s tick or almanac offset change, never per keystroke)
  const nowEra = eraTick + almanacOffsetMs;
  const buckets = useMemo(() => letterBuckets(letters, nowEra), [letters, nowEra]);
  const unreadNotifs = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const showIncomingAlert = useMemo(
    () => !alertDismissed && buckets.inTransit.some((l) => l.direction === 'incoming'),
    [alertDismissed, buckets.inTransit]
  );

  const showToast = useCallback((msg: string) => setToast(msg), []);

  const patchDraft = useCallback((patch: Partial<DeskDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
  }, []);

  const handleSaveContact = useCallback(
    (c: DeskContact) => {
      setContacts((prev) => [c, ...prev.filter((x) => !(x.name === c.name && x.city === c.city))]);
      showToast('Contact saved to address book');
    },
    [showToast]
  );

  const handleClearReply = useCallback(() => {
    patchDraft({ replyToId: null });
  }, [patchDraft]);

  const handlePreviewAtlas = useCallback(() => {
    setAtlasLetterId('desk_draft');
    setActiveTab('atlas');
  }, []);

  const prewarmAtlas = useCallback(() => {
    void loadWorldAtlasGeometry();
    void loadAtlasModule().catch(() => {});
  }, []);

  const draftRoute = useMemo(
    () => ({
      senderCity: draft.senderCity,
      recipientCity: draft.recipientCity,
    }),
    [draft.senderCity, draft.recipientCity]
  );

  const ritualLetterRef = useRef(ritualLetter);
  ritualLetterRef.current = ritualLetter;

  const handleDispatched = useCallback((letter: LetterRecord) => {
    setRitualLetter(letter);
  }, []);

  const finishRitual = useCallback(() => {
    const letter = ritualLetterRef.current;
    if (!letter) return;
    ritualLetterRef.current = null;
    setRitualLetter(null);
    setLetters((prev) => (prev.some((x) => x.id === letter.id) ? prev : [letter, ...prev]));
    setContacts((prev) => {
      if (prev.some((c) => c.name === letter.recipientName && c.city === letter.recipientCity)) return prev;
      return [
        { name: letter.recipientName, city: letter.recipientCity, poBox: letter.recipientPoBoxCode || `PO-${letter.recipientCity}` },
        ...prev,
      ];
    });
    setNotifications((prev) => [
      {
        id: `ntf_${letter.id}`,
        letterId: letter.id,
        title: `Dispatched to ${letter.recipientName}`,
        message: `${letter.carrier} · ${letter.distanceKm} km · arrives ${format1886Date(letter.arrivesAtMs)}`,
        createdAtMs: Date.now(),
        read: false,
      },
      ...prev,
    ]);
    setDraft((d) => ({
      ...defaultDraft(user),
      senderName: d.senderName,
      senderCity: d.senderCity,
      seal: user?.defaultSeal || d.seal,
      waxColor: user?.defaultWaxColor || d.waxColor,
    }));
    setActiveTab('transit');
    showToast('Letter posted · 1886');
    playVintageSound('chime', prefs.soundEnabled);
  }, [user, prefs.soundEnabled, showToast]);

  const openLetterFlow = useCallback(
    (id: string) => {
      const letter = letters.find((l) => l.id === id);
      if (!letter) return;
      if (!letter.opened) {
        setUnsealLetter(letter);
        return;
      }
      setReaderLetter(letter);
    },
    [letters]
  );

  const onUnsealed = useCallback(
    (letter: LetterRecord) => {
      setLetters((prev) => prev.map((l) => (l.id === letter.id ? { ...l, opened: true } : l)));
      setUnsealLetter(null);
      setReaderLetter({ ...letter, opened: true });
      playVintageSound('paper', prefs.soundEnabled);
    },
    [prefs.soundEnabled]
  );

  function simulateIncoming() {
    const transit = calculate1886Transit('kolkata', user?.homeCity || 'dhaka');
    const now = Date.now();
    const letter: LetterRecord = {
      id: `sim_${now}`,
      direction: 'incoming',
      senderType: 'USER',
      senderName: 'Arundhati Sen',
      senderCity: 'kolkata',
      recipientName: user?.name || 'E. Rahman',
      recipientCity: user?.homeCity || 'dhaka',
      salutation: 'My Dear Friend,',
      body: 'A swift horse-coach note from College Street — the presses are humming and the monsoon maps are nearly set. Write when you can.',
      closing: 'Ever yours,',
      paper: 'stock-cream',
      frame: 'frame-classic',
      ink: 'ink-sepia',
      font: 'font-literary',
      stamp: 'bengal',
      seal: 'rose',
      waxColor: '#7A1F1F',
      sentAtMs: now - transit.durationMs,
      arrivesAtMs: now - 1000,
      distanceKm: transit.distanceKm,
      leagues: transit.leagues,
      carrier: transit.carrier,
      totalHours: transit.totalHours,
      postage: transit.postage,
      opened: false,
      archived: false,
      collected: false,
      version: 1,
    };
    setLetters((prev) => [letter, ...prev]);
    setNotifications((prev) => [
      {
        id: `ntf_${letter.id}`,
        letterId: letter.id,
        title: `Incoming Mail from ${letter.senderName}`,
        message: `Arrived at post box · ${letter.carrier}`,
        createdAtMs: now,
        read: false,
      },
      ...prev,
    ]);
    setAlertDismissed(false);
    setNotifOpen(false);
    showToast('Simulated incoming letter arrived');
    playVintageSound('chime', prefs.soundEnabled);
  }

  if (!hydrated) {
    return <div className="app-shell" style={{ minHeight: '100vh' }} />;
  }

  return (
    <div className={prefs.gaslampEnabled ? 'gaslamp-mode' : ''}>
      <OpeningCurtain />

      <div className="app-shell">
        <header className="masthead">
          <div className="masthead-inner">
            <div className="brand-block">
              <div className="brand-crest" aria-hidden="true">
                <img
                  className="brand-crest-art"
                  src="/assets/images/brass-posthorn-crest.webp"
                  alt=""
                />
              </div>
              <div>
                <div className="brand-eyebrow">Est. 1886 · General Post Office · Folio IV</div>
                <h1 className="brand-title">The 1886 Postal Desk</h1>
                <div className="brand-sub">Overland Rail · Horse Coach · Royal Mail Steamer</div>
              </div>
            </div>
            <div className="clock-and-tools">
              <div className="era-clock" aria-live="polite">
                <div id="eraDateDisplay" className="era-date">
                  {format1886Date(nowEra)}
                </div>
                <div id="eraTimeDisplay" className="era-time">
                  {formatEraClockLabel(nowEra)}
                </div>
              </div>
              <div className="masthead-utility-group" role="group" aria-label="Desk Atmosphere Controls">
                <button
                  type="button"
                  id="soundToggleBtn"
                  className="icon-btn"
                  aria-pressed={prefs.soundEnabled}
                  onClick={() =>
                    setPrefs((p) => {
                      const next = { ...p, soundEnabled: !p.soundEnabled };
                      if (next.soundEnabled) playVintageSound('chime', true);
                      return next;
                    })
                  }
                >
                  <svg className="btn-svg-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M3 7.5H6.8L11.8 3.5V16.5L6.8 12.5H3V7.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M14.5 6.8C16.1 8.4 16.1 11.6 14.5 13.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <span id="soundToggleLabel">Sound: {prefs.soundEnabled ? 'On' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  id="gaslampToggleBtn"
                  className="icon-btn"
                  aria-pressed={prefs.gaslampEnabled}
                  onClick={() => setPrefs((p) => ({ ...p, gaslampEnabled: !p.gaslampEnabled }))}
                >
                  <svg className="btn-svg-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M10 2.5C7.8 5.2 6.5 7.2 6.5 9.4C6.5 11.5 8.1 13 10 13C11.9 13 13.5 11.5 13.5 9.4C13.5 7.2 12.2 5.2 10 2.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M6.8 15.6H13.2M8 17.8H12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <span id="gaslampToggleLabel">Gaslamp: {prefs.gaslampEnabled ? 'On' : 'Off'}</span>
                </button>
              </div>
              <div className="popover-anchor">
                <button
                  ref={notifTriggerRef}
                  type="button"
                  id="notifNavBtn"
                  className={`icon-btn${notifOpen ? ' open' : ''}`}
                  aria-expanded={notifOpen}
                  aria-haspopup="dialog"
                  onMouseEnter={prewarmAtlas}
                  onFocus={prewarmAtlas}
                  onClick={() => setNotifOpen((o) => !o)}
                >
                  <svg className="btn-svg-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M10 2.8C7.1 2.8 5.2 4.9 5.2 7.8V11.8L3.4 14.2H16.6L14.8 11.8V7.8C14.8 4.9 12.9 2.8 10 2.8Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M8 15.2C8.4 16.4 9.1 17 10 17C10.9 17 11.6 16.4 12 15.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <span>Notices</span>
                  <span id="badgeNotif" className="tab-badge alert">
                    {unreadNotifs}
                  </span>
                </button>
                {notifOpen && (
                  <div
                    ref={notifPanelRef}
                    id="popNotifications"
                    className="popover-panel notif-popover open"
                    role="dialog"
                    aria-label="Postal Dispatch Notifications"
                  >
                    <div className="popover-header">
                      <span className="popover-title">Postal Dispatch Notices</span>
                      <button type="button" className="popover-close" onClick={() => setNotifOpen(false)}>
                        Close
                      </button>
                    </div>
                    <div id="notifList" className="notif-list">
                      {notifications.length === 0 && <div className="empty-ledger">No notices yet.</div>}
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          className={`notif-item${n.read ? '' : ' unread'}`}
                          onClick={() => {
                            setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
                            setAtlasLetterId(n.letterId);
                            setActiveTab('atlas');
                            setNotifOpen(false);
                          }}
                        >
                          <strong>{n.title}</strong>
                          <span>{n.message}</span>
                        </button>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" id="simulateIncomingBtn" className="icon-btn" style={{ flex: 1, justifyContent: 'center', fontSize: '0.66rem' }} onClick={simulateIncoming}>
                        + Simulate Incoming Mail
                      </button>
                      <button
                        type="button"
                        id="markAllReadBtn"
                        className="icon-btn"
                        style={{ fontSize: '0.66rem' }}
                        onClick={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))}
                      >
                        Mark Read
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <button type="button" id="profileNavBtn" className="icon-btn" onClick={() => setActiveTab('profile')}>
                <svg className="btn-svg-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <circle cx="6.8" cy="10" r="3.4" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M10.2 10H17.2M14.2 10V12.8M16.6 10V12.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span id="profileNavLabel">PO Box: {user?.name || 'Sign In'}</span>
              </button>
            </div>
          </div>
        </header>

        {showIncomingAlert && (
          <div id="incomingAlertBanner" className="incoming-alert-banner visible" role="status">
            <div className="incoming-alert-text">
              <span className="incoming-alert-tag">Mail On The Way</span>
              <span id="incomingAlertMsg">A letter is currently in transit to you.</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <button type="button" className="icon-btn" style={{ padding: '6px 10px' }} onClick={() => setActiveTab('transit')}>
                Track Progress
              </button>
              <button type="button" className="icon-btn" style={{ padding: '6px 10px' }} onMouseEnter={prewarmAtlas} onFocus={prewarmAtlas} onClick={() => setActiveTab('atlas')}>
                2D/3D Map
              </button>
              <button type="button" className="popover-close" aria-label="Dismiss notification" onClick={() => setAlertDismissed(true)}>
                ×
              </button>
            </div>
          </div>
        )}

        <nav className="nav-bar" aria-label="Postal Desk Sections">
          <button type="button" className={`nav-tab${activeTab === 'desk' ? ' active' : ''}`} onClick={() => setActiveTab('desk')}>
            <QuillIcon className="nav-tab-ico" />
            <span className="nav-tab-label" data-short="Desk">Writing Desk</span>
          </button>
          <button type="button" className={`nav-tab${activeTab === 'transit' ? ' active' : ''}`} onClick={() => setActiveTab('transit')}>
            <ClockIcon className="nav-tab-ico" />
            <span className="nav-tab-label" data-short="Transit">In Transit</span>
            <span id="badgeTransit" className="tab-badge">{buckets.inTransit.length}</span>
          </button>
          <button type="button" className={`nav-tab${activeTab === 'letterbox' ? ' active' : ''}`} onClick={() => setActiveTab('letterbox')}>
            <LetterboxIcon className="nav-tab-ico" />
            <span className="nav-tab-label" data-short="Inbox">Letterbox</span>
            <span id="badgeLetterbox" className="tab-badge alert">{buckets.inbox.length}</span>
          </button>
          <button type="button" className={`nav-tab${activeTab === 'keepsakes' ? ' active' : ''}`} onClick={() => setActiveTab('keepsakes')}>
            <KeepsakeIcon className="nav-tab-ico" />
            <span className="nav-tab-label" data-short="Saved">Keepsakes</span>
            <span id="badgeKeepsakes" className="tab-badge">{buckets.keepsakes.length}</span>
          </button>
          <button
            type="button"
            className={`nav-tab${activeTab === 'atlas' ? ' active' : ''}`}
            onMouseEnter={prewarmAtlas}
            onFocus={prewarmAtlas}
            onClick={() => setActiveTab('atlas')}
          >
            <AtlasIcon className="nav-tab-ico" />
            <span className="nav-tab-label" data-short="Atlas">Route Atlas</span>
            <span className="tab-badge nav-atlas-badge">2D/3D</span>
          </button>
        </nav>

        {activeTab === 'desk' && (
          <WritingDesk
            draft={draft}
            onDraftChange={patchDraft}
            contacts={contacts}
            onSaveContact={handleSaveContact}
            soundEnabled={prefs.soundEnabled}
            replyLabel={draft.replyToId ? `Replying to ${draft.recipientName}` : null}
            onClearReply={handleClearReply}
            onPreviewAtlas={handlePreviewAtlas}
            onRequestDispatch={handleDispatched}
          />
        )}

        {activeTab === 'transit' && (
          <section id="view-transit" className="view-panel active" aria-label="Letters In Transit">
            <TransitView
              letters={letters}
              eraMs={nowEra}
              almanacOffsetMs={almanacOffsetMs}
              onAdvanceHours={(h) => setAlmanacOffsetMs((v) => v + h * 3600000)}
              onResetAlmanac={() => setAlmanacOffsetMs(0)}
              onTrack={(id) => {
                setAtlasLetterId(id);
                setActiveTab('atlas');
              }}
              onJumpDesk={() => setActiveTab('desk')}
            />
            <p className="field-caption" style={{ marginTop: 8 }}>
              {formatAlmanacOffsetLabel(almanacOffsetMs)}
            </p>
          </section>
        )}

        {activeTab === 'letterbox' && (
          <section id="view-letterbox" className="view-panel active" aria-label="Delivered Letterbox">
            <LetterGridView
              letters={buckets.inbox}
              mode="letterbox"
              eraMs={nowEra}
              onOpen={openLetterFlow}
            />
          </section>
        )}

        {activeTab === 'keepsakes' && (
          <section id="view-keepsakes" className="view-panel active" aria-label="Keepsake Archive">
            <LetterGridView letters={buckets.keepsakes} mode="keepsakes" eraMs={nowEra} onOpen={openLetterFlow} />
          </section>
        )}

        {activeTab === 'atlas' && (
          <section id="view-atlas" className="view-panel active" aria-label="1886 Postal Route Atlas">
            <AtlasErrorBoundary>
              <RouteAtlasCanvas
                letters={letters}
                selectedLetterId={atlasLetterId}
                draftRoute={draftRoute}
                eraMs={nowEra}
                gaslampEnabled={prefs.gaslampEnabled}
                onSelectLetter={setAtlasLetterId}
              />
            </AtlasErrorBoundary>
          </section>
        )}

        {activeTab === 'profile' && (
          <section id="view-profile" className="view-panel active" aria-label="Correspondent Profile and Postal Registry">
            <ProfileView
              user={user}
              letters={letters}
              onDemoLogin={() => {
                const demo = users.find((u) => u.id === 'usr_demo_rahman') || createDefaultUser();
                if (!users.some((u) => u.id === demo.id)) setUsers((prev) => [...prev, demo]);
                setCurrentUserId(demo.id);
                showToast('Signed in as E. Rahman');
              }}
              onSignIn={(email, password) => {
                const found = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password);
                if (!found) return 'No matching PO Box credentials in the local registry.';
                setCurrentUserId(found.id);
                return null;
              }}
              onSignUp={(data) => {
                if (!data.name.trim() || !data.email.trim() || data.password.length < 4) {
                  return 'Provide name, email, and a password of at least 4 characters.';
                }
                if (users.some((u) => u.email.toLowerCase() === data.email.toLowerCase())) {
                  return 'That email already holds a PO Box in this desk.';
                }
                const city = data.homeCity || 'dhaka';
                const nu: DeskUser = {
                  id: `usr_${Date.now()}`,
                  name: data.name.trim(),
                  email: data.email.trim(),
                  password: data.password,
                  homeCity: city,
                  bio: data.bio || 'A new correspondent of the 1886 postal world.',
                  poBox: `PO-${city.slice(0, 3).toUpperCase()}-${String(Date.now()).slice(-4)}`,
                  defaultSeal: 'rose',
                  defaultWaxColor: '#7A1F1F',
                  joinedMs: Date.now(),
                };
                setUsers((prev) => [...prev, nu]);
                setCurrentUserId(nu.id);
                return null;
              }}
              onSignOut={() => setCurrentUserId(null)}
              onSaveProfile={(patch) => {
                if (!user) return;
                setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, ...patch } : u)));
                showToast('Registry card updated');
              }}
              onJumpDesk={() => setActiveTab('desk')}
            />
          </section>
        )}
      </div>

      {buckets.uncollected.length > 0 && (
        <button
          type="button"
          id="arrivalMailboxBtn"
          className="arrival-mailbox-btn visible"
          aria-label="Collect newly arrived letters from the Red Post Box"
          onClick={() => setStackOpen(true)}
        >
          <span id="arrivalMailboxBadge" className="arrival-mailbox-badge">
            {buckets.uncollected.length} New · Collect
          </span>
          <img
            className="arrival-pillar-art"
            src="/assets/images/pillar-postbox.webp"
            alt="Collect incoming mail"
          />
        </button>
      )}

      <MailStackOverlay
        open={stackOpen}
        letters={buckets.uncollected}
        onClose={() => setStackOpen(false)}
        onCollectOne={(ltr) => {
          setLetters((prev) => prev.map((x) => (x.id === ltr.id ? { ...x, collected: true } : x)));
          playVintageSound('paper', prefs.soundEnabled);
          showToast('Letter collected into Letterbox');
        }}
        onCycleNext={() =>
          setLetters((prev) => {
            const firstIdx = prev.findIndex((l) => l.arrivesAtMs <= nowEra && !l.collected && !l.archived);
            if (firstIdx === -1) return prev;
            const copy = [...prev];
            const [item] = copy.splice(firstIdx, 1);
            copy.push(item);
            return copy;
          })
        }
        onCollectAll={() => {
          setLetters((prev) =>
            prev.map((x) =>
              x.arrivesAtMs <= nowEra && !x.archived ? { ...x, collected: true } : x
            )
          );
          setStackOpen(false);
          showToast('All letters collected');
        }}
      />

      <UnsealRitual
        open={!!unsealLetter}
        letter={unsealLetter}
        soundEnabled={prefs.soundEnabled}
        onCancel={() => setUnsealLetter(null)}
        onUnsealed={onUnsealed}
      />

      <FoldDispatchRitual
        open={!!ritualLetter}
        letter={ritualLetter}
        soundEnabled={prefs.soundEnabled}
        onComplete={finishRitual}
      />

      <LetterReaderModal
        letter={readerLetter}
        onClose={() => setReaderLetter(null)}
        onReply={(ltr) => {
          setReaderLetter(null);
          setDraft((d) => ({
            ...d,
            recipientName: ltr.senderName,
            recipientCity: ltr.senderCity,
            salutation: `My Dear ${ltr.senderName.split(' ')[0]},`,
            replyToId: ltr.id,
            body: '',
          }));
          setActiveTab('desk');
        }}
        onToggleArchive={(ltr) => {
          setLetters((prev) => prev.map((x) => (x.id === ltr.id ? { ...x, archived: !x.archived } : x)));
          setReaderLetter(null);
          showToast(ltr.archived ? 'Returned to Letterbox' : 'Filed in Keepsakes');
        }}
      />

      <div id="toastBar" className={`toast-bar${toast ? ' visible' : ''}`}>
        {toast}
      </div>
    </div>
  );
}
