'use client';

import React, { useEffect, useState } from 'react';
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
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyCooldown, setVerifyCooldown] = useState(0);

  useEffect(() => {
    if (verifyCooldown <= 0) return;
    const id = window.setInterval(() => {
      setVerifyCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [verifyCooldown]);

  const handleResendVerification = async () => {
    if (!user?.email || verifyBusy || verifyCooldown > 0) return;
    setVerifyBusy(true);
    try {
      const res = await fetch('/api/auth/send-verification-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          callbackURL: '/verify-email',
        }),
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        const fallback =
          res.status === 429
            ? 'Too many verification requests. Please wait a minute and try again.'
            : res.status >= 500
              ? 'Email service is temporarily unavailable. Please try again shortly.'
              : 'Could not send verification link.';
        onToast(data?.message || fallback);
        return;
      }
      setVerifyCooldown(60);
      onToast('Verification link sent to your email.');
    } catch {
      onToast('Network error sending verification link.');
    } finally {
      setVerifyBusy(false);
    }
  };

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

            {user && (
              <div className="setting-action-row">
                <div className="setting-copy">
                  <div className="setting-title">Email verification</div>
                  <div className="setting-desc">
                    {user.emailVerified
                      ? `${user.email} is verified.`
                      : 'Confirm your email address to protect account recovery and handles.'}
                  </div>
                </div>
                {user.emailVerified ? (
                  <span className="addr-resolve-pill tone-ok">Verified</span>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={verifyBusy || verifyCooldown > 0}
                    onClick={handleResendVerification}
                  >
                    {verifyBusy
                      ? 'Sending...'
                      : verifyCooldown > 0
                        ? `Wait ${verifyCooldown}s`
                        : 'Verify email'}
                  </Button>
                )}
              </div>
            )}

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
