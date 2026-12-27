export interface DakbakshoNativeBridge {
  isNativeApp?: () => boolean;
  hasNativeChrome?: () => boolean;
  syncChromeState?: (json: string) => void;
  syncNotices?: (json: string) => void;
  getAppVersion?: () => string;
  getVersionCode?: () => number;
  checkForUpdate?: () => void;
  downloadAndInstallUpdate?: (url?: string) => void;
  setTheme?: (isGaslamp: boolean) => void;
  setReaderEdgeGestures?: (active: boolean) => void;
  haptic?: (kind?: 'tap' | 'confirm' | 'reject' | 'page_turn') => void;
  share?: (title: string, text: string, url: string) => void;
  shareImageBase64?: (dataUrl: string, filename: string, title: string) => void;
  saveBase64File?: (dataUrl: string, filename: string, mimeType: string) => void;
  isNotificationsEnabled?: () => boolean;
  getFcmToken?: () => string;
  requestNotificationPermission?: () => void;
  showNotification?: (title: string, body: string, kind?: string, url?: string) => void;
}

type NativeBackHandler = () => boolean | void;

const backHandlerStack: NativeBackHandler[] = [];

function ensureNativeBackDispatcher(): void {
  if (typeof window === 'undefined') return;
  const win = window as Window & { __dakbakshoHandleBack?: () => boolean };
  if (win.__dakbakshoHandleBack) return;
  win.__dakbakshoHandleBack = () => {
    for (let i = backHandlerStack.length - 1; i >= 0; i -= 1) {
      const handler = backHandlerStack[i];
      if (!handler) continue;
      const result = handler();
      if (result !== false) {
        return true;
      }
    }
    return false;
  };
}

export function registerNativeBackHandler(handler: NativeBackHandler): () => void {
  if (typeof window === 'undefined') return () => {};
  ensureNativeBackDispatcher();
  backHandlerStack.push(handler);
  return () => {
    const idx = backHandlerStack.lastIndexOf(handler);
    if (idx >= 0) {
      backHandlerStack.splice(idx, 1);
    }
  };
}

export function getNativeBridge(): DakbakshoNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as Window & { DakbakshoNative?: DakbakshoNativeBridge }).DakbakshoNative;
  if (!bridge || !bridge.isNativeApp?.()) return null;
  return bridge;
}

export function hasNativeAndroidChrome(): boolean {
  const bridge = getNativeBridge();
  if (!bridge?.hasNativeChrome) return false;
  try {
    return Boolean(bridge.hasNativeChrome());
  } catch {
    return false;
  }
}

export function syncNativeChromeState(payload: Record<string, unknown>): void {
  const bridge = getNativeBridge();
  if (!bridge?.syncChromeState) return;
  try {
    bridge.syncChromeState(JSON.stringify(payload));
  } catch {}
}

export function syncNativeNotices(payload: Record<string, unknown>): void {
  const bridge = getNativeBridge();
  if (!bridge?.syncNotices) return;
  try {
    bridge.syncNotices(JSON.stringify(payload));
  } catch {}
}

export function triggerNativeHaptic(kind: 'tap' | 'confirm' | 'reject' | 'page_turn' = 'tap'): void {
  const bridge = getNativeBridge();
  if (bridge?.haptic) {
    try {
      bridge.haptic(kind);
    } catch {}
  }
}

export function setNativeReaderEdgeGestures(active: boolean): void {
  const bridge = getNativeBridge();
  if (bridge?.setReaderEdgeGestures) {
    try {
      bridge.setReaderEdgeGestures(active);
    } catch {}
  }
}

export async function registerFcmTokenWithServer(token: string): Promise<boolean> {
  if (!token || token.length < 20) return false;
  try {
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform: 'fcm', token }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function unregisterFcmTokenWithServer(token: string): Promise<boolean> {
  if (!token || token.length < 20) return false;
  try {
    const res = await fetch('/api/push/subscribe', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform: 'fcm', token }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not convert blob to data URL'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}
