'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { usePwaInstall } from '@/components/pwa/PwaBootstrap';
import { useIsMobile } from '@/lib/hooks/useIsMobile';

const INSTALL_MODAL_STORAGE_KEY = 'dakbaksho_install_modal_seen_v1';
const SHOW_DELAY_MS = 2400;

function isSuppressedPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  );
}

export function InstallAppModal() {
  const pathname = usePathname();
  const isMobileViewport = useIsMobile();
  const { canPrompt, isInstalled, isIos, triggerInstall } = usePwaInstall();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [manualHint, setManualHint] = useState<string | null>(null);
  const [isNativeAndroid, setIsNativeAndroid] = useState(false);
  const [isMobileDevice, setIsMobileDevice] = useState(false);

  useEffect(() => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    setIsMobileDevice(/android|iphone|ipad|ipod|mobile/i.test(ua));
  }, []);

  useEffect(() => {
    const nativeBridge = (window as Window & { DakbakshoNative?: { isNativeApp?: () => boolean } }).DakbakshoNative;
    if (nativeBridge?.isNativeApp?.()) {
      setIsNativeAndroid(true);
      setOpen(false);
      return;
    }
    if (isInstalled || isSuppressedPath(pathname)) {
      setOpen(false);
      return;
    }

    try {
      if (window.localStorage.getItem(INSTALL_MODAL_STORAGE_KEY) === '1') {
        return;
      }
    } catch {
      return;
    }

    const timer = window.setTimeout(() => {
      try {
        if (window.localStorage.getItem(INSTALL_MODAL_STORAGE_KEY) === '1') return;
      } catch {
        return;
      }
      setOpen(true);
    }, SHOW_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [canPrompt, isInstalled, isIos, pathname]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dismissModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  function markSeen() {
    try {
      window.localStorage.setItem(INSTALL_MODAL_STORAGE_KEY, '1');
    } catch {
    }
  }

  function dismissModal() {
    markSeen();
    setOpen(false);
  }

  async function handleInstall() {
    if (isIos && !canPrompt) {
      setManualHint('In Safari, tap the Share button and choose "Add to Home Screen".');
      return;
    }
    if (!canPrompt) {
      setManualHint('Open your browser menu (⋮) and choose "Install app" or "Add to Home screen".');
      return;
    }
    setBusy(true);
    try {
      const outcome = await triggerInstall();
      if (outcome === 'accepted' || outcome === 'dismissed') {
        markSeen();
        setOpen(false);
      } else {
        setManualHint('Use your browser address bar or menu to install Dakbaksho.');
      }
    } finally {
      setBusy(false);
    }
  }

  if (!open || isInstalled || isNativeAndroid) return null;

  const isMobile = isMobileViewport || isMobileDevice;
  const showDownloadOnly = isMobile && !isIos;

  return (
    <div
      className="pwa-install-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          dismissModal();
        }
      }}
    >
      <div
        className="pwa-install-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pwaInstallModalTitle"
      >
        <button
          type="button"
          className="pwa-install-close"
          aria-label="Close install prompt"
          onClick={dismissModal}
        >
          ×
        </button>

        <h2 id="pwaInstallModalTitle" className="pwa-install-title">
          {showDownloadOnly ? 'GET THE DAKBAKSHO APP' : 'PUT DAKBAKSHO ON YOUR HOME SCREEN'}
        </h2>

        <p className="pwa-install-copy">
          Full screen, faster opening, and alerts that actually reach you. Takes ten seconds.
        </p>

        {manualHint && <p className="pwa-install-hint">{manualHint}</p>}

        {showDownloadOnly ? (
          <a
            href="/downloads/dakbaksho.apk"
            download="dakbaksho.apk"
            className="pwa-install-cta"
            onClick={dismissModal}
          >
            DOWNLOAD APP
          </a>
        ) : (
          <>
            <button
              type="button"
              className="pwa-install-cta"
              disabled={busy}
              onClick={() => void handleInstall()}
            >
              {busy ? 'OPENING INSTALLER…' : 'INSTALL DAKBAKSHO'}
            </button>

            {!isIos && (
              <a
                href="/downloads/dakbaksho.apk"
                download="dakbaksho.apk"
                className="pwa-install-later"
                onClick={dismissModal}
              >
                DOWNLOAD ANDROID APK
              </a>
            )}
          </>
        )}

        <button
          type="button"
          className="pwa-install-later"
          onClick={dismissModal}
        >
          LATER
        </button>
      </div>
    </div>
  );
}
