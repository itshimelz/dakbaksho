'use client';

import React from 'react';
import Link from 'next/link';
import { Button, SectionHeader } from '@/components/ui/primitives';
import { ActiveSessionsCard } from '@/components/settings/ActiveSessionsCard';
import type { DeskUser } from '@/types/desk';

export function SettingsAccountSection({
  user,
  lettersCount,
  unreadCount,
  isInstalled,
  canPrompt,
  isIos,
  triggerInstall,
  onOpenProfile,
  onExportLedger,
  onClearNotifications,
  onSignOut,
  onToast,
}: {
  user: DeskUser | null;
  lettersCount: number;
  unreadCount: number;
  isInstalled: boolean;
  canPrompt: boolean;
  isIos: boolean;
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  onOpenProfile: () => void;
  onExportLedger: () => void;
  onClearNotifications: () => void;
  onSignOut: () => void;
  onToast: (msg: string) => void;
}) {
  return (
    <div
      id="settings-panel-account"
      role="tabpanel"
      aria-labelledby="settings-tab-account"
      className="settings-tab-panel"
    >
      <div className="registry-card settings-card">
        <div className="registry-inner">
          <SectionHeader title="Account & app" />

          <div className="settings-list">
            <div className="setting-action-row">
              <div className="setting-copy">
                <div className="setting-title">Account &amp; PO Box</div>
                <div className="setting-desc">
                  {user ? `${user.name} · ${user.poBox} (${user.email})` : 'Not signed in'}
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={onOpenProfile}>
                Open profile
              </Button>
            </div>

            {!isInstalled && (canPrompt || isIos) && (
              <div className="setting-action-row">
                <div className="setting-copy">
                  <div className="setting-title">Install App</div>
                  <div className="setting-desc">
                    {isIos
                      ? 'In Safari, tap Share → Add to Home Screen.'
                      : 'Add Dakbaksho to your home screen for full-screen access.'}
                  </div>
                </div>
                {canPrompt && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      const outcome = await triggerInstall();
                      if (outcome === 'accepted') {
                        onToast('Installing Dakbaksho');
                      }
                    }}
                  >
                    Install
                  </Button>
                )}
              </div>
            )}

            <div className="setting-action-row">
              <div className="setting-copy">
                <div className="setting-title">Export Local Ledger</div>
                <div className="setting-desc">
                  Download all {lettersCount} local letters as JSON.
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={onExportLedger}>
                Export JSON
              </Button>
            </div>

            {unreadCount > 0 && (
              <div className="setting-action-row">
                <div className="setting-copy">
                  <div className="setting-title">Notices</div>
                  <div className="setting-desc">
                    {unreadCount} unread notice{unreadCount === 1 ? '' : 's'}.
                  </div>
                </div>
                <Button variant="secondary" size="sm" onClick={onClearNotifications}>
                  Clear notices
                </Button>
              </div>
            )}

            <div className="settings-group-divider" />

            <div className="setting-action-row">
              <div className="setting-copy">
                <div className="setting-title">Information &amp; Policies</div>
                <div className="setting-desc">
                  About Dakbaksho, privacy commitments, terms of service, and support.
                </div>
              </div>
              <div className="legal-inline-actions">
                <Link href="/about" className="ui-btn ui-btn--secondary ui-btn--sm">
                  About
                </Link>
                <Link href="/privacy" className="ui-btn ui-btn--secondary ui-btn--sm">
                  Privacy
                </Link>
                <Link href="/terms" className="ui-btn ui-btn--secondary ui-btn--sm">
                  Terms
                </Link>
                <Link href="/contact" className="ui-btn ui-btn--secondary ui-btn--sm">
                  Contact
                </Link>
              </div>
            </div>

            {user && <ActiveSessionsCard onToast={onToast} />}

            {user && (
              <div className="setting-action-row">
                <div className="setting-copy">
                  <div className="setting-title">Session</div>
                  <div className="setting-desc">Sign out or switch accounts.</div>
                </div>
                <Button
                  id="signOutBtn"
                  variant="danger"
                  size="sm"
                  onClick={onSignOut}
                >
                  Sign out
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
