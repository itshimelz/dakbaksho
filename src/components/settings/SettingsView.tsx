'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePwaInstall } from '@/components/pwa/PwaBootstrap';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { FRAMES, INKS, PAPERS, SEALS, STAMPS, WAX_COLORS } from '@/lib/constants/stationery';
import { getCityById } from '@/lib/constants/cities';
import { isAcceptedPoBoxCode, normalizePoBoxCode } from '@/lib/postal/addressing';
import { format1886ShortDate, getInitials } from '@/lib/postal/transit';
import { exportPublicKeyJwk, generateIdentityKeyPair, wrapPrivateKeyWithPassphrase } from '@/lib/security/e2ee';
import { ShieldLockIcon } from '@/components/icons/PostalIcons';
import { FontPicker } from '@/components/ui/FontPicker';
import { InfoTip } from '@/components/ui/InfoTip';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import type { BlockedSenderEntry, DeskPrefs, DeskUser } from '@/types/desk';
import type {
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

type SettingsSection = 'desk' | 'stationery' | 'security' | 'account';

const NAME_VISIBILITY_OPTIONS: ReadonlyArray<{
  id: NameVisibility;
  label: string;
  hint: string;
}> = [
  {
    id: 'ONLY_ME',
    label: 'Only me (default)',
    hint: 'Never reveal your account name during address or handle lookups.',
  },
  {
    id: 'CONTACTS',
    label: 'Contacts only',
    hint: 'Reveal your account name only to accepted contacts in your Contacts list.',
  },
  {
    id: 'EVERYONE',
    label: 'Everyone',
    hint: 'Reveal your account name when someone looks up your @1886post.org handle (never via PO Box).',
  },
];

const RECEIVING_POLICIES: ReadonlyArray<{
  id: ReceivingPolicy;
  label: string;
  hint: string;
}> = [
  { id: 'EVERYONE', label: 'Everyone', hint: 'Accepts registered mail. Anonymous mail follows the toggle below.' },
  { id: 'REGISTERED_ONLY', label: 'Registered only', hint: 'Sends anonymous mail to Held mail.' },
  { id: 'CONTACTS_ONLY', label: 'Contacts only', hint: 'Sends mail from non-contacts and anonymous senders to Held mail.' },
  { id: 'PAUSED', label: 'Paused', hint: 'Stops new mail from registered senders. Anonymous mail goes to Held mail.' },
];

export function SettingsView({
  user,
  prefs,
  letters,
  quarantinedLetters,
  blockedSenders,
  unreadCount,
  onUpdatePrefs,
  onSaveDefaults,
  onBlockPoBox,
  onUnblockSender,
  onQuarantineDecision,
  onClearNotifications,
  onSignOut,
  onOpenProfile,
  onToast,
}: {
  user: DeskUser | null;
  prefs: DeskPrefs;
  letters: LetterRecord[];
  quarantinedLetters: LetterRecord[];
  blockedSenders: BlockedSenderEntry[];
  unreadCount: number;
  onUpdatePrefs: (patch: Partial<DeskPrefs>) => void;
  onSaveDefaults: (patch: {
    defaultPaper: PaperStockId;
    defaultFrame: FrameStyleId;
    defaultInk: InkColorId;
    defaultFont: LetterFontId;
    defaultStamp: StampId;
    defaultSeal: SealEmblemId;
    defaultWaxColor: string;
  }) => void;
  onBlockPoBox: (poBoxCode: string) => void;
  onUnblockSender: (blockId: string) => void;
  onQuarantineDecision: (
    letter: LetterRecord,
    action: 'accept' | 'reject',
    blockSender?: boolean
  ) => void;
  onClearNotifications: () => void;
  onSignOut: () => void;
  onOpenProfile: () => void;
  onToast: (msg: string) => void;
}) {
  const [section, setSection] = useState<SettingsSection>(() => {
    if (typeof window === 'undefined') return 'desk';
    const s = new URLSearchParams(window.location.search).get('section');
    if (s === 'desk' || s === 'stationery' || s === 'security' || s === 'account') return s;
    return 'desk';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (section === 'desk') {
      url.searchParams.delete('section');
    } else {
      url.searchParams.set('section', section);
    }
    const next = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) {
      window.history.replaceState(null, '', next);
    }
  }, [section]);

  const [defPaper, setDefPaper] = useState<PaperStockId>(
    user?.defaultPaper || prefs.defaultPaper || 'stock-cream'
  );
  const [defFrame, setDefFrame] = useState<FrameStyleId>(
    user?.defaultFrame || prefs.defaultFrame || 'frame-classic'
  );
  const [defInk, setDefInk] = useState<InkColorId>(
    user?.defaultInk || prefs.defaultInk || 'ink-sepia'
  );
  const [defFont, setDefFont] = useState<LetterFontId>(
    user?.defaultFont || prefs.defaultFont || 'font-literary'
  );
  const [defStamp, setDefStamp] = useState<StampId>(
    user?.defaultStamp || prefs.defaultStamp || 'bengal'
  );
  const [defSeal, setDefSeal] = useState<SealEmblemId>(
    user?.defaultSeal || prefs.defaultSeal || 'rose'
  );
  const [defWax, setDefWax] = useState(
    user?.defaultWaxColor || prefs.defaultWaxColor || '#7A1F1F'
  );

  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);
  const [activeModal, setActiveModal] = useState<null | 'block_pobox' | 'vault_keys'>(null);
  const [keyStatus, setKeyStatus] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [blockInput, setBlockInput] = useState('');
  const [pushSupported, setPushSupported] = useState(false);
  const [pushLoading, setPushLoading] = useState(true);
  const [pushCheckFailed, setPushCheckFailed] = useState(false);
  const [pushConfigured, setPushConfigured] = useState(false);
  const [pushPublicKey, setPushPublicKey] = useState<string | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushTestBusy, setPushTestBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const { canPrompt, isInstalled, isIos, triggerInstall } = usePwaInstall();
  const confirm = useConfirm();

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      setPushLoading(false);
      return;
    }
    setPushSupported(true);
    setPushLoading(true);
    setPushCheckFailed(false);
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/push/subscribe', { cache: 'no-store' });
        if (!res.ok) {
          if (!cancelled) {
            setPushCheckFailed(true);
            setPushLoading(false);
          }
          return;
        }
        const data = (await res.json()) as {
          configured?: boolean;
          publicKey?: string | null;
          subscribed?: boolean;
        };
        if (cancelled) return;
        setPushConfigured(Boolean(data.configured && data.publicKey));
        setPushPublicKey(data.publicKey ?? null);
        setPushLoading(false);

        const existingReg =
          (await navigator.serviceWorker.getRegistration('/sw.js')) ??
          (await navigator.serviceWorker.getRegistration());
        const sub = existingReg ? await existingReg.pushManager.getSubscription() : null;
        if (!cancelled) {
          setPushEnabled(Boolean(sub) && Boolean(data.subscribed));
        }
      } catch {
        if (!cancelled) {
          setPushCheckFailed(true);
          setPushLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  async function handleTogglePush(nextEnabled: boolean) {
    if (!pushSupported || !pushPublicKey || !user) return;
    setPushBusy(true);
    setPushMsg(null);
    try {
      await navigator.serviceWorker.register('/sw.js');
      const reg = await navigator.serviceWorker.ready;
      if (nextEnabled) {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          setPushMsg('Notification permission was denied in your browser.');
          setPushEnabled(false);
          return;
        }
        const padded =
          pushPublicKey.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((pushPublicKey.length + 3) % 4);
        const raw = atob(padded);
        const appServerKey = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) appServerKey[i] = raw.charCodeAt(i);

        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: appServerKey,
          }));
        const json = sub.toJSON();
        const res = await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpoint: sub.endpoint,
            keys: json.keys,
          }),
        });
        if (!res.ok) {
          setPushMsg('Could not register push subscription.');
          return;
        }
        setPushEnabled(true);
        setPushMsg('Android / browser push alerts enabled.');
      } else {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await fetch('/api/push/subscribe', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          });
          await sub.unsubscribe();
        }
        setPushEnabled(false);
        setPushMsg('Push alerts disabled on this device.');
      }
    } catch {
      setPushMsg('Unable to update push notification settings on this device.');
    } finally {
      setPushBusy(false);
    }
  }

  async function handleSendTestPush() {
    if (!pushEnabled || !user) return;
    setPushTestBusy(true);
    setPushMsg(null);
    try {
      const res = await fetch('/api/push/subscribe', { method: 'PATCH' });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        sent?: number;
        total?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setPushMsg(data.error || 'Could not deliver test alert to this device.');
        return;
      }
      setPushMsg(`Test alert sent to ${data.sent ?? 1} device(s).`);
    } catch {
      setPushMsg('Unable to send test alert right now.');
    } finally {
      setPushTestBusy(false);
    }
  }

  React.useEffect(() => {
    setDefPaper(user?.defaultPaper || prefs.defaultPaper || 'stock-cream');
    setDefFrame(user?.defaultFrame || prefs.defaultFrame || 'frame-classic');
    setDefInk(user?.defaultInk || prefs.defaultInk || 'ink-sepia');
    setDefFont(user?.defaultFont || prefs.defaultFont || 'font-literary');
    setDefStamp(user?.defaultStamp || prefs.defaultStamp || 'bengal');
    setDefSeal(user?.defaultSeal || prefs.defaultSeal || 'rose');
    setDefWax(user?.defaultWaxColor || prefs.defaultWaxColor || '#7A1F1F');
  }, [
    user?.defaultPaper,
    user?.defaultFrame,
    user?.defaultInk,
    user?.defaultFont,
    user?.defaultStamp,
    user?.defaultSeal,
    user?.defaultWaxColor,
    prefs.defaultPaper,
    prefs.defaultFrame,
    prefs.defaultInk,
    prefs.defaultFont,
    prefs.defaultStamp,
    prefs.defaultSeal,
    prefs.defaultWaxColor,
  ]);

  async function handleSetupEncryptionKey(e: React.FormEvent) {
    e.preventDefault();
    if (passphrase.length < 10) {
      setKeyStatus({ text: 'Passphrase must be at least 10 characters.', tone: 'error' });
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setKeyStatus({ text: 'Passphrases do not match.', tone: 'error' });
      return;
    }
    if (typeof window === 'undefined' || !window.crypto?.subtle) {
      setKeyStatus({ text: 'Web Crypto API is unavailable in this browser context.', tone: 'error' });
      return;
    }
    const ok = await confirm({
      title: 'Generate & Save Vault Key?',
      message: 'Create a new end-to-end encryption key pair and back it up with your passphrase?',
      confirmLabel: 'Generate & Save',
      tone: 'primary',
    });
    if (!ok) return;
    setKeyBusy(true);
    setKeyStatus(null);
    try {
      const { publicKey, privateKey } = await generateIdentityKeyPair();
      const publicKeyJwk = await exportPublicKeyJwk(publicKey);
      const wrapped = await wrapPrivateKeyWithPassphrase(privateKey, passphrase);
      const res = await fetch('/api/users/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publicKeyJwk,
          ...wrapped,
          keyVersion: 1,
        }),
      });
      if (res.ok) {
        setKeyStatus({ text: 'End-to-end encryption keys generated and backed up.', tone: 'success' });
        onToast('Encryption vault ready');
      } else {
        setKeyStatus({
          text: 'Keys generated locally. Sign in to sync backup to your PO Box.',
          tone: 'error',
        });
      }
      setPassphrase('');
      setConfirmPassphrase('');
    } catch {
      setKeyStatus({ text: 'Could not reach key server — local browser vault unchanged.', tone: 'error' });
    } finally {
      setKeyBusy(false);
    }
  }

  async function handleExportLedger() {
    const ok = await confirm({
      title: 'Export Postal Ledger?',
      message: `Download a JSON archive of all ${letters.length} local letters?`,
      confirmLabel: 'Export JSON',
      tone: 'primary',
    });
    if (!ok) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      correspondent: user ? { name: user.name, poBox: user.poBox, homeCity: user.homeCity } : null,
      letters,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `postal-desk-ledger-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Ledger exported as JSON');
  }

  function handleBlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = normalizePoBoxCode(blockInput);
    if (!isAcceptedPoBoxCode(cleaned)) {
      onToast('Enter a valid PO Box code (e.g. BD-1000-8842A)');
      return;
    }
    onBlockPoBox(cleaned);
    setBlockInput('');
    setActiveModal(null);
  }

  return (
    <div id="settingsSection" className="settings-shell">
      <div className="profile-subtabs settings-subtabs" role="tablist" aria-label="Settings Categories">
        <button
          id="settings-tab-desk"
          type="button"
          role="tab"
          aria-selected={section === 'desk'}
          aria-controls="settings-panel-desk"
          className={`profile-subtab${section === 'desk' ? ' active' : ''}`}
          onClick={() => setSection('desk')}
        >
          <span>Display &amp; notices</span>
        </button>
        <button
          id="settings-tab-stationery"
          type="button"
          role="tab"
          aria-selected={section === 'stationery'}
          aria-controls="settings-panel-stationery"
          className={`profile-subtab${section === 'stationery' ? ' active' : ''}`}
          onClick={() => setSection('stationery')}
        >
          <span>Stationery</span>
        </button>
        <button
          id="settings-tab-security"
          type="button"
          role="tab"
          aria-selected={section === 'security'}
          aria-controls="settings-panel-security"
          className={`profile-subtab${section === 'security' ? ' active' : ''}`}
          onClick={() => setSection('security')}
        >
          <span>Privacy</span>
          {quarantinedLetters.length > 0 && (
            <span className="subtab-count alert">{quarantinedLetters.length}</span>
          )}
        </button>
        <button
          id="settings-tab-account"
          type="button"
          role="tab"
          aria-selected={section === 'account'}
          aria-controls="settings-panel-account"
          className={`profile-subtab${section === 'account' ? ' active' : ''}`}
          onClick={() => setSection('account')}
        >
          <span>Account</span>
        </button>
      </div>

      {section === 'desk' && (
        <div
          key="desk"
          id="settings-panel-desk"
          role="tabpanel"
          aria-labelledby="settings-tab-desk"
          className="settings-tab-panel"
        >
          <div className="registry-card settings-card">
            <div className="registry-inner">
              <div className="section-heading">
                <span>Display &amp; atmosphere</span>
              </div>

              <div className="settings-list">
                <label className="setting-toggle-row">
                  <div className="setting-copy">
                    <div className="setting-title">Gaslamp Night Mode</div>
                    <div className="setting-desc">Warm candlelit parchment palette for evening writing.</div>
                  </div>
                  <input
                    type="checkbox"
                    className="vintage-switch"
                    checked={prefs.gaslampEnabled}
                    onChange={(e) => onUpdatePrefs({ gaslampEnabled: e.target.checked })}
                  />
                </label>

                <label className="setting-toggle-row">
                  <div className="setting-copy">
                    <div className="setting-title">Vintage Desk Audio</div>
                    <div className="setting-desc">Paper fold, wax seal stamp, and dispatch chime effects.</div>
                  </div>
                  <input
                    type="checkbox"
                    className="vintage-switch"
                    checked={prefs.soundEnabled}
                    onChange={(e) => onUpdatePrefs({ soundEnabled: e.target.checked })}
                  />
                </label>

                <label className="setting-toggle-row">
                  <div className="setting-copy">
                    <div className="setting-title">Compact Reading Density</div>
                    <div className="setting-desc">Tighter margins and card spacing to fit more on small screens.</div>
                  </div>
                  <input
                    type="checkbox"
                    className="vintage-switch"
                    checked={prefs.compactMode}
                    onChange={(e) => onUpdatePrefs({ compactMode: e.target.checked })}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="registry-card settings-card">
            <div className="registry-inner">
              <div className="section-heading">
                <span>Push notifications</span>
              </div>

              <div className="settings-list">
                <label className="setting-toggle-row">
                  <div className="setting-copy">
                    <div className="setting-title">Push notifications</div>
                    <div className="setting-desc">
                      {!pushSupported
                        ? 'Web Push is not supported in this browser.'
                        : !user
                          ? 'Sign in to enable background push notifications when mail arrives.'
                          : pushLoading
                            ? 'Checking push notification availability...'
                            : pushCheckFailed
                              ? 'Unable to check push status right now. Refresh to try again.'
                              : !pushConfigured
                                ? 'Push notifications are temporarily unavailable on the server.'
                                : 'Receive notifications on Android and desktop when letters arrive in your waiting stack.'}
                      {pushMsg ? ` ${pushMsg}` : ''}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    className="vintage-switch"
                    checked={pushEnabled}
                    disabled={!pushSupported || !user || pushLoading || !pushConfigured || pushBusy}
                    onChange={(e) => {
                      void handleTogglePush(e.target.checked);
                    }}
                  />
                </label>

                {pushEnabled && user && (
                  <div className="setting-action-row">
                    <div className="setting-copy">
                      <div className="setting-title">Test notification</div>
                      <div className="setting-desc">
                        Send a sample notification to verify Android or desktop delivery.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={pushTestBusy}
                      onClick={() => void handleSendTestPush()}
                    >
                      {pushTestBusy ? 'Sending...' : 'Send test notification'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'stationery' && (
        <div
          key="stationery"
          id="settings-panel-stationery"
          role="tabpanel"
          aria-labelledby="settings-tab-stationery"
          className="settings-tab-panel"
        >
        <div className="registry-card settings-card">
          <form
            className="registry-inner"
            onSubmit={(e) => {
              e.preventDefault();
              onSaveDefaults({
                defaultPaper: defPaper,
                defaultFrame: defFrame,
                defaultInk: defInk,
                defaultFont: defFont,
                defaultStamp: defStamp,
                defaultSeal: defSeal,
                defaultWaxColor: defWax,
              });
            }}
          >
            <div className="section-heading">
              <span className="field-caption-inline">
                <span>Default stationery &amp; script</span>
                <InfoTip
                  align="left"
                  label="About default stationery"
                  text="Each new letter starts with a random stationery style. Select Use default on the Writing Desk to apply these saved defaults."
                />
              </span>
            </div>

            <div className="auth-field">
              <span className="field-caption">Default letter script (English &amp; বাংলা)</span>
              <FontPicker value={defFont} onChange={setDefFont} />
            </div>

            <div className="form-grid-2" style={{ marginBottom: 12 }}>
              <div>
                <span className="field-caption">Default paper stock</span>
                <div className="style-swatch-grid">
                  {PAPERS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`choice-chip style-chip-preview${defPaper === p.id ? ' active' : ''}`}
                      aria-pressed={defPaper === p.id}
                      onClick={() => setDefPaper(p.id)}
                    >
                      <span className={`mini-paper-swatch preview-${p.id}`} aria-hidden="true" />
                      <span className="style-chip-label">{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="field-caption">Default fountain ink</span>
                <div className="style-swatch-grid">
                  {INKS.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      className={`choice-chip style-chip-preview${defInk === i.id ? ' active' : ''}`}
                      aria-pressed={defInk === i.id}
                      onClick={() => setDefInk(i.id)}
                    >
                      <span
                        className="mini-ink-swatch"
                        style={{ backgroundColor: i.hex }}
                        aria-hidden="true"
                      >
                        Aa
                      </span>
                      <span className="style-chip-label">{i.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="auth-field">
              <span className="field-caption">Default border style</span>
              <div className="style-swatch-grid">
                {FRAMES.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`choice-chip style-chip-preview${defFrame === f.id ? ' active' : ''}`}
                    aria-pressed={defFrame === f.id}
                    onClick={() => setDefFrame(f.id)}
                  >
                    <span className={`mini-frame-swatch preview-${f.id}`} aria-hidden="true" />
                    <span className="style-chip-label">{f.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="auth-field">
              <span className="field-caption">Default stamp</span>
              <div className="stamp-grid">
                {STAMPS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`stamp-btn${defStamp === s.id ? ' active' : ''}`}
                    onClick={() => setDefStamp(s.id)}
                  >
                    <StampSvg stampId={s.id} size={32} />
                    <span className="stamp-caption">{s.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="auth-field">
              <span className="field-caption">Default wax seal emblem</span>
              <div className="seal-grid">
                {SEALS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`seal-btn${defSeal === s.id ? ' active' : ''}`}
                    onClick={() => setDefSeal(s.id)}
                  >
                    <WaxSealSvg
                      sealId={s.id}
                      initials={getInitials(user?.name || 'E R')}
                      size={30}
                      color={defWax}
                    />
                    <span className="stamp-caption">{s.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="auth-field">
              <span className="field-caption">Default sealing wax color</span>
              <div className="style-swatch-grid">
                {WAX_COLORS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className={`choice-chip style-chip-preview${defWax === w.id ? ' active' : ''}`}
                    aria-pressed={defWax === w.id}
                    onClick={() => setDefWax(w.id)}
                  >
                    <span
                      className="mini-wax-swatch"
                      style={{ backgroundColor: w.id }}
                      aria-hidden="true"
                    />
                    <span className="style-chip-label">{w.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" className="primary-dispatch-btn">
              Save default style
            </button>
          </form>
        </div>
        </div>
      )}

      {section === 'security' && (
        <div
          key="security"
          id="settings-panel-security"
          role="tabpanel"
          aria-labelledby="settings-tab-security"
          className="settings-tab-panel"
        >
          <div className="registry-card settings-card">
            <div className="registry-inner">
              <div className="section-heading">
                <span>Identity &amp; visibility</span>
              </div>

              <div className="auth-field" style={{ marginBottom: 14 }}>
                <span className="field-caption">Who can see your account name</span>
                <div className="policy-grid policy-grid-3">
                  {NAME_VISIBILITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={(prefs.nameVisibility ?? 'ONLY_ME') === opt.id}
                      className={`policy-card${(prefs.nameVisibility ?? 'ONLY_ME') === opt.id ? ' active' : ''}`}
                      onClick={() => onUpdatePrefs({ nameVisibility: opt.id })}
                    >
                      <strong>{opt.label}</strong>
                      <span>{opt.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-list">
                <label className="setting-toggle-row">
                  <div className="setting-copy">
                    <div className="setting-title">Hide handle (PO Box only)</div>
                    <div className="setting-desc">
                      Keep your PO Box visible while hiding your @1886post.org handle from lookups and handle-addressed mail.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    className="vintage-switch"
                    checked={prefs.hideHandle}
                    onChange={(e) => onUpdatePrefs({ hideHandle: e.target.checked })}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="registry-card settings-card">
            <div className="registry-inner">
              <div className="section-heading">
                <span>Receiving &amp; anonymous mail</span>
              </div>

              <div className="auth-field" style={{ marginBottom: 14 }}>
                <span className="field-caption">Who can send mail to your PO Box</span>
                <div className="policy-grid">
                  {RECEIVING_POLICIES.map((pol) => (
                    <button
                      key={pol.id}
                      type="button"
                      aria-pressed={prefs.receivingPolicy === pol.id}
                      className={`policy-card${prefs.receivingPolicy === pol.id ? ' active' : ''}`}
                      onClick={() => onUpdatePrefs({ receivingPolicy: pol.id })}
                    >
                      <strong>{pol.label}</strong>
                      <span>{pol.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-list">
                <label className="setting-toggle-row">
                  <div className="setting-copy">
                    <div className="setting-title">Accept anonymous mail</div>
                    <div className="setting-desc">
                      {prefs.receivingPolicy === 'EVERYONE'
                        ? 'When off, anonymous letters are placed in Held mail.'
                        : 'Disabled because your rule above does not accept anonymous mail. Anonymous letters go to Held mail.'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    className="vintage-switch"
                    checked={prefs.receivingPolicy === 'EVERYONE' && prefs.allowAnonymousMail}
                    disabled={prefs.receivingPolicy !== 'EVERYONE'}
                    onChange={(e) => onUpdatePrefs({ allowAnonymousMail: e.target.checked })}
                  />
                </label>

                <label className="setting-toggle-row">
                  <div className="setting-copy">
                    <div className="setting-title">Default to anonymous</div>
                    <div className="setting-desc">Hide your name, handle, and origin by default on new letters.</div>
                  </div>
                  <input
                    type="checkbox"
                    className="vintage-switch"
                    checked={prefs.defaultAnonymous}
                    onChange={(e) => onUpdatePrefs({ defaultAnonymous: e.target.checked })}
                  />
                </label>

                <div className="setting-info-note" role="note">
                  <strong>Anonymous limit:</strong> Each account can receive up to{' '}
                  <strong>1,000 anonymous letters per day</strong>.
                </div>
              </div>
            </div>
          </div>

          <div className="registry-card settings-card">
            <div className="registry-inner">
              <div className="section-heading">
                <span>Held mail &amp; encryption</span>
                <span className="e2ee-badge">
                  <ShieldLockIcon className="pobox-copy-ico" />
                  <span>RSA-2048 · AES-GCM</span>
                </span>
              </div>

              <div className="vault-box" style={{ marginBottom: 14 }}>
              <div className="setting-title" style={{ marginBottom: 4 }}>
                Held mail ({quarantinedLetters.length})
              </div>
              {quarantinedLetters.length === 0 ? (
                <p className="setting-desc" style={{ margin: 0 }}>
                  No letters are currently held by your receiving rules.
                </p>
              ) : (
                <div className="quarantine-list">
                  {quarantinedLetters.map((ltr) => (
                    <div key={ltr.id} className="quarantine-item">
                      <div className="quarantine-meta">
                        <strong>{ltr.senderName}</strong>
                        <span>
                          {getCityById(ltr.senderCity).name} · {format1886ShortDate(ltr.sentAtMs)}
                        </span>
                      </div>
                      <div className="quarantine-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => onQuarantineDecision(ltr, 'accept')}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => onQuarantineDecision(ltr, 'reject', false)}
                        >
                          Discard
                        </button>
                        <button
                          type="button"
                          className="icon-btn reader-block-btn"
                          onClick={() => onQuarantineDecision(ltr, 'reject', true)}
                        >
                          Discard &amp; block
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="vault-box" style={{ marginBottom: 14 }}>
              <div className="section-heading" style={{ marginBottom: 6 }}>
                <span>Blocked senders ({blockedSenders.length})</span>
                <button
                  type="button"
                  className="icon-btn reader-block-btn compact-chip-btn"
                  onClick={() => setActiveModal('block_pobox')}
                >
                  + Block PO Box
                </button>
              </div>
              <p className="setting-desc" style={{ marginBottom: blockedSenders.length > 0 ? 8 : 0 }}>
                Mail from blocked senders is placed in Held mail without notifying the sender.
              </p>
              {blockedSenders.length > 0 && (
                <div className="blocked-list">
                  {blockedSenders.map((entry) => (
                    <div key={entry.id} className="blocked-item">
                      <div>
                        <strong>{entry.label}</strong>
                        <span className="setting-desc" style={{ display: 'block' }}>
                          {entry.poBoxCode || (entry.isAnonymous ? 'Anonymous Fingerprint' : 'Registered User')}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onUnblockSender(entry.id)}
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="setting-action-row vault-box">
              <div className="setting-copy">
                <div className="setting-title">PO Box encryption vault</div>
                <div className="setting-desc">
                  Generate or rotate your RSA-OAEP keypair protected by your passphrase for encrypted PO Box letters.
                </div>
              </div>
              <button
                type="button"
                className="icon-btn btn-crimson"
                onClick={() => {
                  setKeyStatus(null);
                  setActiveModal('vault_keys');
                }}
              >
                <ShieldLockIcon />
                <span>Manage vault keys</span>
              </button>
            </div>

            <ModalSheet
              open={activeModal === 'block_pobox'}
              onClose={() => setActiveModal(null)}
              title="Block PO Box"
              subtitle="Future mail from this PO Box will be placed in Held mail."
              size="sm"
              footer={
                <>
                  <button type="button" className="icon-btn" onClick={() => setActiveModal(null)}>
                    Cancel
                  </button>
                  <button type="submit" form="blockPoBoxForm" className="icon-btn reader-block-btn">
                    Block PO Box
                  </button>
                </>
              }
            >
              <form id="blockPoBoxForm" className="modal-sheet-form-stack" onSubmit={handleBlockSubmit}>
                <div>
                  <label htmlFor="blockPoBoxInput" className="field-caption">
                    PO Box Code
                  </label>
                  <input
                    id="blockPoBoxInput"
                    type="text"
                    className="panel-input"
                    placeholder="e.g. BD-1000-8842A"
                    value={blockInput}
                    onChange={(e) => setBlockInput(e.target.value)}
                  />
                </div>
              </form>
            </ModalSheet>

            <ModalSheet
              open={activeModal === 'vault_keys'}
              onClose={() => setActiveModal(null)}
              title="PO Box Encryption Vault"
              subtitle="Generate a personal RSA-OAEP keypair protected with your passphrase."
              size="sm"
              footer={
                <>
                  <button type="button" className="icon-btn" onClick={() => setActiveModal(null)}>
                    Close
                  </button>
                  <button
                    type="submit"
                    form="vaultKeysModalForm"
                    className="icon-btn btn-crimson"
                    disabled={keyBusy}
                  >
                    <ShieldLockIcon />
                    <span>{keyBusy ? 'Generating...' : 'Generate / Rotate Keys'}</span>
                  </button>
                </>
              }
            >
              <form id="vaultKeysModalForm" className="modal-sheet-form-stack" onSubmit={handleSetupEncryptionKey}>
                <div>
                  <label className="field-caption" htmlFor="vaultPassphrase">
                    Vault Passphrase
                  </label>
                  <input
                    id="vaultPassphrase"
                    type="password"
                    className="panel-input"
                    placeholder="Min. 10 characters"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-caption" htmlFor="vaultPassphraseConfirm">
                    Confirm Passphrase
                  </label>
                  <input
                    id="vaultPassphraseConfirm"
                    type="password"
                    className="panel-input"
                    placeholder="Repeat passphrase"
                    value={confirmPassphrase}
                    onChange={(e) => setConfirmPassphrase(e.target.value)}
                  />
                </div>
                {keyStatus && (
                  <div
                    role={keyStatus.tone === 'error' ? 'alert' : 'status'}
                    className={`vault-status${keyStatus.tone === 'error' ? ' error' : ''}`}
                  >
                    {keyStatus.text}
                  </div>
                )}
              </form>
            </ModalSheet>
          </div>
        </div>
        </div>
      )}

      {section === 'account' && (
        <div
          key="account"
          id="settings-panel-account"
          role="tabpanel"
          aria-labelledby="settings-tab-account"
          className="settings-tab-panel"
        >
          <div className="registry-card settings-card">
            <div className="registry-inner">
              <div className="section-heading">
                <span>Account &amp; app</span>
              </div>

              <div className="settings-list">
                <div className="setting-action-row">
                  <div className="setting-copy">
                    <div className="setting-title">Account &amp; PO Box</div>
                    <div className="setting-desc">
                      {user ? `${user.name} · ${user.poBox} (${user.email})` : 'Not signed in'}
                    </div>
                  </div>
                  <button type="button" className="icon-btn" onClick={onOpenProfile}>
                    Open profile
                  </button>
                </div>

                <div className="setting-action-row">
                  <div className="setting-copy">
                    <div className="setting-title">Mobile Web App</div>
                    <div className="setting-desc">
                      {isInstalled
                        ? 'Installed on your home screen in standalone mode.'
                        : isIos
                          ? 'In Safari, tap Share → Add to Home Screen for the native app experience.'
                          : 'Install The 1886 Postal Desk for full-screen mobile access.'}
                    </div>
                  </div>
                  {!isInstalled && canPrompt && (
                    <button
                      type="button"
                      className="icon-btn btn-crimson"
                      onClick={async () => {
                        const outcome = await triggerInstall();
                        if (outcome === 'accepted') {
                          onToast('Installing The 1886 Postal Desk');
                        }
                      }}
                    >
                      Install App
                    </button>
                  )}
                </div>

                <div className="setting-action-row">
                  <div className="setting-copy">
                    <div className="setting-title">Export Local Ledger</div>
                    <div className="setting-desc">
                      Download all {letters.length} local letters as a JSON archive.
                    </div>
                  </div>
                  <button type="button" className="icon-btn" onClick={handleExportLedger}>
                    Export JSON
                  </button>
                </div>

                <div className="setting-action-row">
                  <div className="setting-copy">
                    <div className="setting-title">Notices</div>
                    <div className="setting-desc">
                      {unreadCount > 0 ? `${unreadCount} unread notice${unreadCount === 1 ? '' : 's'}.` : 'All notices are read.'}{' '}
                      Contact requests stay until accepted or declined.
                    </div>
                  </div>
                  <button type="button" className="icon-btn" onClick={onClearNotifications}>
                    Clear notices
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="registry-card settings-card">
            <div className="registry-inner">
              <div className="section-heading">
                <span>Charter &amp; Session</span>
              </div>

              <div className="settings-list">
                <div className="setting-action-row">
                  <div className="setting-copy">
                    <div className="setting-title">About &amp; Privacy Charter</div>
                    <div className="setting-desc">
                      Read how transit, encryption, and correspondence privacy work.
                    </div>
                  </div>
                  <div className="legal-inline-actions">
                    <Link href="/about" className="icon-btn">
                      About
                    </Link>
                    <Link href="/privacy" className="icon-btn">
                      Privacy
                    </Link>
                  </div>
                </div>

                {user && (
                  <div className="setting-action-row">
                    <div className="setting-copy">
                      <div className="setting-title">Session</div>
                      <div className="setting-desc">Sign out or switch to another account.</div>
                    </div>
                    <button
                      type="button"
                      id="signOutBtn"
                      className="icon-btn reader-block-btn"
                      onClick={onSignOut}
                    >
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
