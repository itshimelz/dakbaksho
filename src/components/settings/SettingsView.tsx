'use client';

import React, { useState } from 'react';
import { INKS, PAPERS, SEALS, WAX_COLORS } from '@/lib/constants/stationery';
import { getInitials } from '@/lib/postal/transit';
import { exportPublicKeyJwk, generateIdentityKeyPair, wrapPrivateKeyWithPassphrase } from '@/lib/security/e2ee';
import { ShieldLockIcon } from '@/components/icons/PostalIcons';
import { FontPicker } from '@/components/ui/FontPicker';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import type { DeskPrefs, DeskUser } from '@/types/desk';
import type { InkColorId, LetterFontId, LetterRecord, PaperStockId, SealEmblemId } from '@/types/postal';

type SettingsSection = 'desk' | 'stationery' | 'security' | 'account';

export function SettingsView({
  user,
  prefs,
  letters,
  unreadCount,
  onUpdatePrefs,
  onSaveDefaults,
  onClearNotifications,
  onSignOut,
  onOpenProfile,
  onToast,
}: {
  user: DeskUser | null;
  prefs: DeskPrefs;
  letters: LetterRecord[];
  unreadCount: number;
  onUpdatePrefs: (patch: Partial<DeskPrefs>) => void;
  onSaveDefaults: (patch: {
    defaultPaper: PaperStockId;
    defaultInk: InkColorId;
    defaultFont: LetterFontId;
    defaultSeal: SealEmblemId;
    defaultWaxColor: string;
  }) => void;
  onClearNotifications: () => void;
  onSignOut: () => void;
  onOpenProfile: () => void;
  onToast: (msg: string) => void;
}) {
  const [section, setSection] = useState<SettingsSection>('desk');

  const [defPaper, setDefPaper] = useState<PaperStockId>(user?.defaultPaper || 'stock-cream');
  const [defInk, setDefInk] = useState<InkColorId>(user?.defaultInk || 'ink-sepia');
  const [defFont, setDefFont] = useState<LetterFontId>(user?.defaultFont || 'font-literary');
  const [defSeal, setDefSeal] = useState<SealEmblemId>(user?.defaultSeal || 'rose');
  const [defWax, setDefWax] = useState(user?.defaultWaxColor || '#7A1F1F');

  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyStatus, setKeyStatus] = useState<string | null>(null);

  React.useEffect(() => {
    if (!user) return;
    setDefPaper(user.defaultPaper || 'stock-cream');
    setDefInk(user.defaultInk || 'ink-sepia');
    setDefFont(user.defaultFont || 'font-literary');
    setDefSeal(user.defaultSeal || 'rose');
    setDefWax(user.defaultWaxColor || '#7A1F1F');
  }, [user]);

  async function handleSetupEncryptionKey(e: React.FormEvent) {
    e.preventDefault();
    if (passphrase.length < 10) {
      setKeyStatus('Passphrase must be at least 10 characters.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setKeyStatus('Passphrases do not match.');
      return;
    }
    if (typeof window === 'undefined' || !window.crypto?.subtle) {
      setKeyStatus('Web Crypto API is unavailable in this browser context.');
      return;
    }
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
        setKeyStatus('End-to-end encryption keys generated and backed up.');
        onToast('Encryption vault ready');
      } else {
        setKeyStatus('Keys generated locally. Sign in to sync backup to your PO Box.');
      }
      setPassphrase('');
      setConfirmPassphrase('');
    } catch {
      setKeyStatus('Could not reach key server — local browser vault unchanged.');
    } finally {
      setKeyBusy(false);
    }
  }

  function handleExportLedger() {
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

  return (
    <div id="settingsSection" className="settings-shell">
      <div className="profile-subtabs settings-subtabs" role="tablist" aria-label="Settings Categories">
        <button
          type="button"
          role="tab"
          aria-selected={section === 'desk'}
          className={`profile-subtab${section === 'desk' ? ' active' : ''}`}
          onClick={() => setSection('desk')}
        >
          <span>Appearance</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'stationery'}
          className={`profile-subtab${section === 'stationery' ? ' active' : ''}`}
          onClick={() => setSection('stationery')}
        >
          <span>Stationery</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'security'}
          className={`profile-subtab${section === 'security' ? ' active' : ''}`}
          onClick={() => setSection('security')}
        >
          <span>Privacy</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'account'}
          className={`profile-subtab${section === 'account' ? ' active' : ''}`}
          onClick={() => setSection('account')}
        >
          <span>Account</span>
        </button>
      </div>

      {section === 'desk' && (
        <div className="registry-card settings-card">
          <div className="registry-inner">
            <div className="section-heading">
              <span>Desk Atmosphere &amp; Display</span>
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
      )}

      {section === 'stationery' && (
        <div className="registry-card settings-card">
          <form
            className="registry-inner"
            onSubmit={(e) => {
              e.preventDefault();
              onSaveDefaults({
                defaultPaper: defPaper,
                defaultInk: defInk,
                defaultFont: defFont,
                defaultSeal: defSeal,
                defaultWaxColor: defWax,
              });
            }}
          >
            <div className="section-heading">
              <span>Default Stationery &amp; Script</span>
            </div>

            <div className="auth-field">
              <span className="field-caption">Default Letter Script (English &amp; বাংলা)</span>
              <FontPicker value={defFont} onChange={setDefFont} />
            </div>

            <div className="form-grid-2" style={{ marginBottom: 12 }}>
              <div>
                <span className="field-caption">Default Paper Stock</span>
                <div className="swatch-row">
                  {PAPERS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`choice-chip${defPaper === p.id ? ' active' : ''}`}
                      onClick={() => setDefPaper(p.id)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="field-caption">Default Fountain Ink</span>
                <div className="swatch-row">
                  {INKS.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      className={`choice-chip${defInk === i.id ? ' active' : ''}`}
                      onClick={() => setDefInk(i.id)}
                    >
                      <span className="color-dot" style={{ backgroundColor: i.hex }} />
                      {i.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="auth-field">
              <span className="field-caption">Default Wax Seal Emblem</span>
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
              <span className="field-caption">Default Sealing Wax Color</span>
              <div className="swatch-row">
                {WAX_COLORS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className={`choice-chip${defWax === w.id ? ' active' : ''}`}
                    onClick={() => setDefWax(w.id)}
                  >
                    <span className="color-dot" style={{ backgroundColor: w.id }} />
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" className="primary-dispatch-btn">
              Save Stationery Defaults
            </button>
          </form>
        </div>
      )}

      {section === 'security' && (
        <div className="registry-card settings-card">
          <div className="registry-inner">
            <div className="section-heading">
              <span>Privacy &amp; End-to-End Encryption</span>
              <span className="e2ee-badge">
                <ShieldLockIcon className="pobox-copy-ico" />
                <span>RSA-2048 · AES-GCM</span>
              </span>
            </div>

            <div className="settings-list" style={{ marginBottom: 14 }}>
              <label className="setting-toggle-row">
                <div className="setting-copy">
                  <div className="setting-title">Default Anonymous Dispatch</div>
                  <div className="setting-desc">Hide your sender name by default on newly composed letters.</div>
                </div>
                <input
                  type="checkbox"
                  className="vintage-switch"
                  checked={prefs.defaultAnonymous}
                  onChange={(e) => onUpdatePrefs({ defaultAnonymous: e.target.checked })}
                />
              </label>
            </div>

            <form className="vault-box" onSubmit={handleSetupEncryptionKey}>
              <div className="setting-title" style={{ marginBottom: 4 }}>
                PO Box Encryption Vault
              </div>
              <p className="setting-desc" style={{ marginBottom: 10 }}>
                Generate a personal RSA-OAEP keypair wrapped with your passphrase so only you and your recipient can read sealed PO Box letters.
              </p>
              <div className="form-grid-2" style={{ marginBottom: 10 }}>
                <div>
                  <label className="field-caption" htmlFor="vaultPassphrase">
                    Vault Passphrase
                  </label>
                  <input
                    id="vaultPassphrase"
                    type="password"
                    className="panel-input"
                    placeholder="Min. 8 characters"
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
              </div>
              {keyStatus && <div className="vault-status">{keyStatus}</div>}
              <button type="submit" className="icon-btn btn-crimson" disabled={keyBusy}>
                <ShieldLockIcon />
                <span>{keyBusy ? 'Generating Keys...' : 'Generate / Rotate Vault Keys'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {section === 'account' && (
        <div className="registry-card settings-card">
          <div className="registry-inner">
            <div className="section-heading">
              <span>Account &amp; Correspondence Data</span>
            </div>

            <div className="settings-list">
              <div className="setting-action-row">
                <div className="setting-copy">
                  <div className="setting-title">Correspondent PO Box</div>
                  <div className="setting-desc">
                    {user ? `${user.name} · ${user.poBox} (${user.email})` : 'Not signed in'}
                  </div>
                </div>
                <button type="button" className="icon-btn" onClick={onOpenProfile}>
                  Open Profile
                </button>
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
                  <div className="setting-title">Dispatch Notices</div>
                  <div className="setting-desc">
                    {unreadCount > 0 ? `${unreadCount} unread notice(s).` : 'All notices are read.'}
                  </div>
                </div>
                <button type="button" className="icon-btn" onClick={onClearNotifications}>
                  Clear Notices
                </button>
              </div>

              {user && (
                <div className="setting-action-row">
                  <div className="setting-copy">
                    <div className="setting-title">Session</div>
                    <div className="setting-desc">Sign out or switch to another PO Box account.</div>
                  </div>
                  <button
                    type="button"
                    id="signOutBtn"
                    className="icon-btn"
                    style={{ borderColor: 'var(--wax-red)', color: 'var(--wax-red)' }}
                    onClick={onSignOut}
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
