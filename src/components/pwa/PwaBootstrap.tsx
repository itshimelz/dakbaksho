'use client';

import { useEffect, useState } from 'react';
import { InstallAppModal } from '@/components/pwa/InstallAppModal';
import { getNativeBridge, registerFcmTokenWithServer } from '@/lib/native-bridge';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const THEME_DAYLIGHT = '#F5EEDD';
const THEME_GASLAMP = '#17110E';

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
let lastNativeTheme: boolean | null = null;
const installListeners = new Set<() => void>();

function notifyInstallListeners() {
  installListeners.forEach((fn) => fn());
}

function syncThemeColorMeta() {
  if (typeof document === 'undefined') return;
  const isGaslamp =
    document.body.classList.contains('gaslamp-mode') ||
    document.documentElement.classList.contains('gaslamp-mode') ||
    document.body.classList.contains('gaslamp') ||
    document.documentElement.classList.contains('gaslamp');
  const nextColor = isGaslamp ? THEME_GASLAMP : THEME_DAYLIGHT;

  const existing = document.querySelectorAll('meta[name="theme-color"]');
  if (existing.length === 0) {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = nextColor;
    document.head.appendChild(meta);
  } else {
    existing.forEach((el) => {
      if (el.getAttribute('content') !== nextColor) {
        el.setAttribute('content', nextColor);
      }
    });
  }

  if (lastNativeTheme !== isGaslamp) {
    lastNativeTheme = isGaslamp;
    const nativeBridge = (window as Window & { DakbakshoNative?: { setTheme?: (dark: boolean) => void } }).DakbakshoNative;
    nativeBridge?.setTheme?.(isGaslamp);
  }
}

export function usePwaInstall() {
  const [canPrompt, setCanPrompt] = useState(Boolean(deferredInstallPrompt));
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    setIsInstalled(standalone);
    setIsIos(/iphone|ipad|ipod/i.test(window.navigator.userAgent));

    const update = () => setCanPrompt(Boolean(deferredInstallPrompt));
    installListeners.add(update);
    update();
    return () => {
      installListeners.delete(update);
    };
  }, []);

  async function triggerInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (!deferredInstallPrompt) return 'unavailable';
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    notifyInstallListeners();
    if (choice.outcome === 'accepted') {
      setIsInstalled(true);
    }
    return choice.outcome;
  }

  return { canPrompt, isInstalled, isIos, triggerInstall };
}

export function PwaBootstrap() {
  useEffect(() => {
    const bridge = getNativeBridge();
    if (bridge?.isNativeApp?.() || /DakbakshoAndroid\//i.test(navigator.userAgent)) {
      document.documentElement.classList.add('android-webview');
    }

    syncThemeColorMeta();

    const observer = new MutationObserver(() => {
      syncThemeColorMeta();
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      deferredInstallPrompt = event as BeforeInstallPromptEvent;
      notifyInstallListeners();
    };

    const onInstalled = () => {
      deferredInstallPrompt = null;
      notifyInstallListeners();
    };

    const tryRegisterNativeFcm = (explicitToken?: string) => {
      const nativeBridge = getNativeBridge();
      const token = explicitToken || nativeBridge?.getFcmToken?.();
      if (token && nativeBridge?.isNotificationsEnabled?.()) {
        void registerFcmTokenWithServer(token);
      }
    };

    const onFcmToken = (event: Event) => {
      const token = (event as CustomEvent<{ token?: string }>).detail?.token;
      tryRegisterNativeFcm(token);
    };

    const onNotificationPermission = (event: Event) => {
      const granted = Boolean((event as CustomEvent<{ granted?: boolean }>).detail?.granted);
      if (granted) {
        tryRegisterNativeFcm();
      }
    };

    tryRegisterNativeFcm();

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('dakbaksho:fcm-token', onFcmToken);
    window.addEventListener('dakbaksho:notification-permission', onNotificationPermission);

    if ('serviceWorker' in navigator && !bridge?.isNativeApp?.()) {
      if (process.env.NODE_ENV === 'production') {
        const registerSw = () => {
          navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
        };
        if (document.readyState === 'complete') {
          registerSw();
        } else {
          window.addEventListener('load', registerSw, { once: true });
        }
      } else {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => undefined);
        if ('caches' in window) {
          caches
            .keys()
            .then((keys) =>
              Promise.all(
                keys.filter((k) => k.startsWith('dakbaksho-')).map((k) => caches.delete(k))
              )
            )
            .catch(() => undefined);
        }
      }
    }

    return () => {
      observer.disconnect();
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('dakbaksho:fcm-token', onFcmToken);
      window.removeEventListener('dakbaksho:notification-permission', onNotificationPermission);
    };
  }, []);

  return <InstallAppModal />;
}
