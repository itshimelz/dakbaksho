export type AuthBroadcastType = 'SIGNED_IN' | 'SIGNED_OUT' | 'SESSIONS_REVOKED';

const AUTH_CHANNEL_NAME = 'dakbaksho-auth-v1';
const AUTH_STORAGE_PING_KEY = 'dakbaksho_auth_sync_ping_v1';

export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback = '/profile'
): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;
  if (/^\/(api|login|signup)(\/|\?|$)/i.test(trimmed)) return fallback;
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return fallback;
    if (
      !parsed.pathname.startsWith('/') ||
      parsed.pathname.startsWith('//') ||
      parsed.pathname.startsWith('/\\') ||
      /^\/(api|login|signup)(\/|\?|$)/i.test(parsed.pathname)
    ) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function broadcastAuthEvent(type: AuthBroadcastType): void {
  if (typeof window === 'undefined') return;
  const payload = { type, ts: Date.now() };
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(AUTH_CHANNEL_NAME);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
  }
  try {
    window.localStorage.setItem(AUTH_STORAGE_PING_KEY, JSON.stringify(payload));
  } catch {
  }
}

export function subscribeAuthEvents(
  handler: (type: AuthBroadcastType) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let lastTs = 0;
  const emit = (raw: unknown) => {
    if (!raw || typeof raw !== 'object') return;
    const msg = raw as { type?: unknown; ts?: unknown };
    if (
      msg.type !== 'SIGNED_IN' &&
      msg.type !== 'SIGNED_OUT' &&
      msg.type !== 'SESSIONS_REVOKED'
    ) {
      return;
    }
    const ts = typeof msg.ts === 'number' ? msg.ts : Date.now();
    if (ts <= lastTs) return;
    lastTs = ts;
    handler(msg.type);
  };

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      channel.onmessage = (event) => emit(event.data);
    }
  } catch {
    channel = null;
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key !== AUTH_STORAGE_PING_KEY || !event.newValue) return;
    try {
      emit(JSON.parse(event.newValue));
    } catch {
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    window.removeEventListener('storage', onStorage);
    try {
      channel?.close();
    } catch {
    }
  };
}

export function notifyServiceWorkerAuthCleared(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    navigator.serviceWorker.controller?.postMessage({ type: 'CLEAR_AUTH_CACHE' });
  } catch {
  }
}
