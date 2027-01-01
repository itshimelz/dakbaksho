export interface DakbakshoNativeBridge {
  isNativeApp?: () => boolean;
  hasNativeChrome?: () => boolean;
  hasNativeBottomSheets?: () => boolean;
  syncChromeState?: (json: string) => void;
  syncNotices?: (json: string) => void;
  syncGuestToken?: (token: string) => void;
  openConfirmSheet?: (json: string) => void;
  openPickerSheet?: (json: string) => void;
  openDateTimeSheet?: (json: string) => void;
  openSealedLinkReadySheet?: (json: string) => void;
  openPostcardSheet?: (json: string) => void;
  openImageShareSheet?: (json: string) => void;
  openInputSheet?: (json: string) => void;
  setWebModalOverlay?: (active: boolean) => void;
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

let lastChromePayloadJson = '';
let lastNoticesPayloadJson = '';
let lastGuestToken: string | undefined;

export function syncNativeChromeState(payload: Record<string, unknown>): void {
  const bridge = getNativeBridge();
  if (!bridge?.syncChromeState) return;
  try {
    const serialized = JSON.stringify(payload);
    if (serialized === lastChromePayloadJson) return;
    lastChromePayloadJson = serialized;
    bridge.syncChromeState(serialized);
  } catch {}
}

export function syncNativeNotices(payload: Record<string, unknown>): void {
  const bridge = getNativeBridge();
  if (!bridge?.syncNotices) return;
  try {
    const serialized = JSON.stringify(payload);
    if (serialized === lastNoticesPayloadJson) return;
    lastNoticesPayloadJson = serialized;
    bridge.syncNotices(serialized);
  } catch {}
}

export function syncNativeGuestToken(token: string | null): void {
  const bridge = getNativeBridge();
  if (!bridge?.syncGuestToken) return;
  try {
    const normalized = token ?? '';
    if (normalized === lastGuestToken) return;
    bridge.syncGuestToken(normalized);
    lastGuestToken = normalized;
  } catch {}
}

export interface NativeSheetResultDetail {
  requestId: string;
  action: string;
  value?: string;
}

export interface NativePickerOptionPayload {
  id: string;
  label: string;
  subtitle?: string;
}

const sheetResultListeners = new Map<string, (detail: NativeSheetResultDetail) => void>();
const NON_CLOSING_SHEET_ACTIONS = new Set([
  'share',
  'save',
  'share_front',
  'download_front',
  'share_back',
  'download_back',
]);
let sheetListenerBound = false;
let sheetRequestCounter = 0;

function ensureSheetResultListener(): void {
  if (typeof window === 'undefined' || sheetListenerBound) return;
  sheetListenerBound = true;
  window.addEventListener('dakbaksho:native-sheet-result', (event: Event) => {
    const detail = (event as CustomEvent<NativeSheetResultDetail>).detail;
    if (!detail || typeof detail.requestId !== 'string') return;
    const listener = sheetResultListeners.get(detail.requestId);
    if (!listener) return;
    if (!NON_CLOSING_SHEET_ACTIONS.has(detail.action)) {
      sheetResultListeners.delete(detail.requestId);
    }
    listener(detail);
  });
}

function nextSheetRequestId(prefix: string): string {
  sheetRequestCounter += 1;
  return `${prefix}-${Date.now()}-${sheetRequestCounter}`;
}

export function hasNativeBottomSheets(): boolean {
  const bridge = getNativeBridge();
  if (!bridge?.hasNativeBottomSheets) return false;
  try {
    return Boolean(bridge.hasNativeBottomSheets());
  } catch {
    return false;
  }
}

export function setNativeWebModalOverlay(active: boolean): void {
  const bridge = getNativeBridge();
  if (!bridge?.setWebModalOverlay) return;
  try {
    bridge.setWebModalOverlay(active);
  } catch {}
}

export function openNativeConfirmSheet(options: {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
}): Promise<boolean | null> {
  const bridge = getNativeBridge();
  if (!bridge?.openConfirmSheet || !hasNativeBottomSheets()) {
    return Promise.resolve(null);
  }
  ensureSheetResultListener();
  const requestId = nextSheetRequestId('confirm');
  return new Promise<boolean | null>((resolve) => {
    sheetResultListeners.set(requestId, (detail) => {
      resolve(detail.action === 'confirm');
    });
    try {
      bridge.openConfirmSheet?.(
        JSON.stringify({
          requestId,
          title: options.title,
          message: options.message,
          confirmLabel: options.confirmLabel ?? 'Confirm',
          cancelLabel: options.cancelLabel ?? 'Cancel',
          tone: options.tone ?? 'primary',
        })
      );
    } catch {
      sheetResultListeners.delete(requestId);
      resolve(null);
    }
  });
}

export function openNativePickerSheet(options: {
  title: string;
  searchPlaceholder?: string;
  selectedId?: string;
  searchable?: boolean;
  options: NativePickerOptionPayload[];
}): Promise<string | null> {
  const bridge = getNativeBridge();
  if (!bridge?.openPickerSheet || !hasNativeBottomSheets()) {
    return Promise.resolve(null);
  }
  ensureSheetResultListener();
  const requestId = nextSheetRequestId('picker');
  return new Promise<string | null>((resolve) => {
    sheetResultListeners.set(requestId, (detail) => {
      resolve(detail.action === 'select' && typeof detail.value === 'string' ? detail.value : null);
    });
    try {
      bridge.openPickerSheet?.(
        JSON.stringify({
          requestId,
          title: options.title,
          searchPlaceholder: options.searchPlaceholder ?? 'Search...',
          selectedId: options.selectedId ?? '',
          searchable: options.searchable ?? true,
          options: options.options.map((opt) => ({
            id: opt.id,
            label: opt.label,
            subtitle: opt.subtitle ?? '',
          })),
        })
      );
    } catch {
      sheetResultListeners.delete(requestId);
      resolve(null);
    }
  });
}

export function openNativeDateTimeSheet(options: {
  title?: string;
  value?: string;
  min?: string;
  max?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}): Promise<string | null> {
  const bridge = getNativeBridge();
  if (!bridge?.openDateTimeSheet || !hasNativeBottomSheets()) {
    return Promise.resolve(null);
  }
  ensureSheetResultListener();
  const requestId = nextSheetRequestId('datetime');
  return new Promise<string | null>((resolve) => {
    sheetResultListeners.set(requestId, (detail) => {
      resolve(
        detail.action === 'confirm' && typeof detail.value === 'string'
          ? detail.value
          : null
      );
    });
    try {
      bridge.openDateTimeSheet?.(
        JSON.stringify({
          requestId,
          title: options.title ?? 'Hold Seal Until',
          value: options.value ?? '',
          min: options.min ?? '',
          max: options.max ?? '',
          confirmLabel: options.confirmLabel ?? 'Set Time',
          cancelLabel: options.cancelLabel ?? 'Cancel',
        })
      );
    } catch {
      sheetResultListeners.delete(requestId);
      resolve(null);
    }
  });
}

export function openNativeSealedLinkReadySheet(options: {
  title?: string;
  recipientLabel?: string | null;
  shareUrl: string;
  sharePath: string;
  shareTitle: string;
  shareMessage: string;
  unlockAtMs?: number | null;
  showManageLinks?: boolean;
}): Promise<'preview' | 'manage' | 'dismiss' | null> {
  const bridge = getNativeBridge();
  if (!bridge?.openSealedLinkReadySheet || !hasNativeBottomSheets()) {
    return Promise.resolve(null);
  }
  ensureSheetResultListener();
  const requestId = nextSheetRequestId('sealedready');
  return new Promise<'preview' | 'manage' | 'dismiss' | null>((resolve) => {
    sheetResultListeners.set(requestId, (detail) => {
      if (detail.action === 'preview' || detail.action === 'manage') {
        resolve(detail.action);
      } else {
        resolve('dismiss');
      }
    });
    try {
      bridge.openSealedLinkReadySheet?.(
        JSON.stringify({
          requestId,
          title: options.title ?? 'Sealed Link Ready',
          recipientLabel: options.recipientLabel ?? null,
          shareUrl: options.shareUrl,
          sharePath: options.sharePath,
          shareTitle: options.shareTitle,
          shareMessage: options.shareMessage,
          unlockAtMs: options.unlockAtMs ?? null,
          showManageLinks: options.showManageLinks ?? true,
        })
      );
    } catch {
      sheetResultListeners.delete(requestId);
      resolve(null);
    }
  });
}

export interface NativePostcardSheetController {
  requestId: string;
  update: (patch: { frontDataUrl?: string; backDataUrl?: string }) => void;
  closed: Promise<void>;
}

export function openNativePostcardSheetController(options: {
  title?: string;
  frontDataUrl?: string;
  backDataUrl?: string;
  shareTitle?: string;
  shareText?: string;
  shareUrl?: string;
  frontFilename?: string;
  backFilename?: string;
  deferredExport?: boolean;
  onAction?: (action: string) => void;
}): NativePostcardSheetController | null {
  const bridge = getNativeBridge();
  if (!bridge?.openPostcardSheet || !hasNativeBottomSheets()) {
    return null;
  }
  ensureSheetResultListener();
  const requestId = nextSheetRequestId('postcard');
  const current = {
    requestId,
    title: options.title ?? 'Shareable Postcard',
    frontDataUrl: options.frontDataUrl ?? '',
    backDataUrl: options.backDataUrl ?? '',
    shareTitle: options.shareTitle ?? '',
    shareText: options.shareText ?? '',
    shareUrl: options.shareUrl ?? '',
    frontFilename: options.frontFilename ?? 'dakbaksho-postcard.png',
    backFilename: options.backFilename ?? 'dakbaksho-qr-card.png',
    deferredExport: Boolean(options.deferredExport),
  };

  let isClosed = false;
  const closed = new Promise<void>((resolve) => {
    sheetResultListeners.set(requestId, (detail) => {
      if (NON_CLOSING_SHEET_ACTIONS.has(detail.action)) {
        options.onAction?.(detail.action);
        return;
      }
      isClosed = true;
      resolve();
    });
    try {
      bridge.openPostcardSheet?.(JSON.stringify(current));
    } catch {
      isClosed = true;
      sheetResultListeners.delete(requestId);
      resolve();
    }
  });

  return {
    requestId,
    update(patch) {
      if (isClosed) return;
      if (patch.frontDataUrl !== undefined) current.frontDataUrl = patch.frontDataUrl;
      if (patch.backDataUrl !== undefined) current.backDataUrl = patch.backDataUrl;
      try {
        bridge.openPostcardSheet?.(JSON.stringify(current));
      } catch {}
    },
    closed,
  };
}

export function openNativePostcardSheet(options: {
  title?: string;
  frontDataUrl: string;
  backDataUrl: string;
  shareTitle?: string;
  shareText?: string;
  shareUrl?: string;
  frontFilename?: string;
  backFilename?: string;
}): Promise<void> | null {
  const controller = openNativePostcardSheetController({
    ...options,
    deferredExport: false,
  });
  return controller ? controller.closed : null;
}

export interface NativeImageShareSheetController {
  requestId: string;
  update: (patch: { imageDataUrl?: string }) => void;
  closed: Promise<void>;
}

export function openNativeImageShareSheetController(options: {
  title?: string;
  imageDataUrl?: string;
  filename?: string;
  shareTitle?: string;
  deferredExport?: boolean;
  onAction?: (action: string) => void;
}): NativeImageShareSheetController | null {
  const bridge = getNativeBridge();
  if (!bridge?.openImageShareSheet || !hasNativeBottomSheets()) {
    return null;
  }
  ensureSheetResultListener();
  const requestId = nextSheetRequestId('imgshare');
  const current = {
    requestId,
    title: options.title ?? 'Share letter image',
    imageDataUrl: options.imageDataUrl ?? '',
    filename: options.filename ?? 'dakbaksho-letter.png',
    shareTitle: options.shareTitle ?? 'Dakbaksho Letter',
    deferredExport: Boolean(options.deferredExport),
  };

  let isClosed = false;
  const closed = new Promise<void>((resolve) => {
    sheetResultListeners.set(requestId, (detail) => {
      if (NON_CLOSING_SHEET_ACTIONS.has(detail.action)) {
        options.onAction?.(detail.action);
        return;
      }
      isClosed = true;
      resolve();
    });
    try {
      bridge.openImageShareSheet?.(JSON.stringify(current));
    } catch {
      isClosed = true;
      sheetResultListeners.delete(requestId);
      resolve();
    }
  });

  return {
    requestId,
    update(patch) {
      if (isClosed) return;
      if (patch.imageDataUrl !== undefined) current.imageDataUrl = patch.imageDataUrl;
      try {
        bridge.openImageShareSheet?.(JSON.stringify(current));
      } catch {}
    },
    closed,
  };
}

export function openNativeImageShareSheet(options: {
  title?: string;
  imageDataUrl: string;
  filename?: string;
  shareTitle?: string;
}): Promise<void> | null {
  const controller = openNativeImageShareSheetController({
    ...options,
    deferredExport: false,
  });
  return controller ? controller.closed : null;
}

export function openNativeInputSheet(options: {
  title: string;
  subtitle?: string;
  fieldLabel?: string;
  initialValue?: string;
  placeholder?: string;
  helperText?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  readOnly?: boolean;
}): Promise<string | null> {
  const bridge = getNativeBridge();
  if (!bridge?.openInputSheet || !hasNativeBottomSheets()) {
    return Promise.resolve(null);
  }
  ensureSheetResultListener();
  const requestId = nextSheetRequestId('input');
  return new Promise<string | null>((resolve) => {
    sheetResultListeners.set(requestId, (detail) => {
      resolve(
        detail.action === 'confirm' && typeof detail.value === 'string'
          ? detail.value
          : null
      );
    });
    try {
      bridge.openInputSheet?.(
        JSON.stringify({
          requestId,
          title: options.title,
          subtitle: options.subtitle ?? '',
          fieldLabel: options.fieldLabel ?? '',
          initialValue: options.initialValue ?? '',
          placeholder: options.placeholder ?? '',
          helperText: options.helperText ?? '',
          confirmLabel: options.confirmLabel ?? 'Confirm',
          cancelLabel: options.cancelLabel ?? 'Cancel',
          tone: options.tone ?? 'primary',
          readOnly: Boolean(options.readOnly),
        })
      );
    } catch {
      sheetResultListeners.delete(requestId);
      resolve(null);
    }
  });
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
