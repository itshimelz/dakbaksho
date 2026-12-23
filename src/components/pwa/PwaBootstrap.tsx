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
    return;
  }
  existing.forEach((el) => {
    el.setAttribute('content', nextColor);
  });

  const nativeBridge = (window as Window & { DakbakshoNative?: { setTheme?: (dark: boolean) => void } }).DakbakshoNative;
  nativeBridge?.setTheme?.(isGaslamp);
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

    const onFcmToken = (event: Event) => {
      const token = (event as CustomEvent<{ token?: string }>).detail?.token;
      const bridge = getNativeBridge();
      if (token && bridge?.isNotificationsEnabled?.()) {
        void registerFcmTokenWithServer(token);
      }
    };

    const bridge = getNativeBridge();
    const cachedFcmToken = bridge?.getFcmToken?.();
    if (cachedFcmToken && bridge?.isNotificationsEnabled?.()) {
      void registerFcmTokenWithServer(cachedFcmToken);
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('dakbaksho:fcm-token', onFcmToken);

    if ('serviceWorker' in navigator) {
      const registerSw = () => {
        navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
      };
      if (document.readyState === 'complete') {
        registerSw();
      } else {
        window.addEventListener('load', registerSw, { once: true });
      }
    }

    return () => {
      observer.disconnect();
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('dakbaksho:fcm-token', onFcmToken);
    };
  }, []);

  return <InstallAppModal />;
}
