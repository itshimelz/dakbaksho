'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import {
  DESK_WALKTHROUGH_EVENT,
  DESK_WALKTHROUGH_STORAGE_KEY,
} from '@/lib/constants/walkthrough';
import { usePwaInstall } from '@/components/pwa/PwaBootstrap';
import { useIsMobile } from '@/lib/hooks/useIsMobile';
import { useSheetDrag } from '@/lib/hooks/useSheetDrag';
import { registerNativeBackHandler } from '@/lib/native-bridge';

const INSTALL_MODAL_STORAGE_KEY = 'dakbaksho_install_modal_seen_v1';
const SHOW_DELAY_MS = 2400;
const AFTER_WALKTHROUGH_DELAY_MS = 450;

function isInstallModalBlocked(pathname: string | null): boolean {
  if (typeof document === 'undefined') return true;
  const docEl = document.documentElement;
  if (
    docEl.hasAttribute('data-walkthrough-active') ||
    docEl.hasAttribute('data-walkthrough-pending') ||
    docEl.hasAttribute('data-intro-pending')
  ) {
    return true;
  }
  if (document.querySelector('[aria-modal="true"]')) {
    return true;
  }
  if (pathname === '/') {
    try {
      if (window.localStorage.getItem(DESK_WALKTHROUGH_STORAGE_KEY) !== '1') {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

function isSuppressedPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname.startsWith('/u/')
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
    if (isInstalled || isSuppressedPath(pathname) || !(canPrompt || isIos || isMobileDevice)) {
      setOpen(false);
      return;
    }

    let timer: number | null = null;
    let disposed = false;

    const alreadySeen = () => {
      try {
        return window.localStorage.getItem(INSTALL_MODAL_STORAGE_KEY) === '1';
      } catch {
        return true;
      }
    };

    if (alreadySeen()) {
      return;
    }

    const scheduleOpen = (delayMs: number) => {
      if (disposed || alreadySeen()) return;
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(() => {
        timer = null;
        if (disposed || alreadySeen()) return;
        if (isInstallModalBlocked(pathname)) {
          return;
        }
        setOpen(true);
      }, delayMs);
    };

    const handleWalkthroughChange = (event: Event) => {
      const detail = (event as CustomEvent<{ active?: boolean }>).detail;
      if (detail?.active) {
        if (timer !== null) {
          window.clearTimeout(timer);
          timer = null;
        }
        setOpen(false);
        return;
      }
      scheduleOpen(AFTER_WALKTHROUGH_DELAY_MS);
    };

    window.addEventListener(DESK_WALKTHROUGH_EVENT, handleWalkthroughChange);
    scheduleOpen(SHOW_DELAY_MS);

    return () => {
      disposed = true;
      window.removeEventListener(DESK_WALKTHROUGH_EVENT, handleWalkthroughChange);
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [canPrompt, isInstalled, isIos, isMobileDevice, pathname]);

  const markSeen = useCallback(() => {
    try {
      window.localStorage.setItem(INSTALL_MODAL_STORAGE_KEY, '1');
    } catch {
    }
  }, []);

  const dismissModal = useCallback(() => {
    markSeen();
    setOpen(false);
  }, [markSeen]);

  const isMobile = isMobileViewport || isMobileDevice;
  const { dragHandlers, dragStyle } = useSheetDrag(open && isMobile, dismissModal);

  useEffect(() => {
    if (!open) return;
    const unregisterBack = registerNativeBackHandler(() => {
      dismissModal();
      return true;
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dismissModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unregisterBack();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, dismissModal]);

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

  if (!open || isInstalled || isNativeAndroid || !(canPrompt || isIos || isMobileDevice) || typeof document === 'undefined') return null;

  const showDownloadOnly = isMobile && !isIos;

  return createPortal(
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
        style={isMobile ? dragStyle : undefined}
        {...(isMobile ? dragHandlers : {})}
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
    </div>,
    document.body
  );
}
