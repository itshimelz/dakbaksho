export const GUEST_DESK_HEADER = 'x-guest-desk-token';

const PRIMARY_PASS_KEY = 'dakbaksho_guest_pass_v1';
const LEGACY_KEYS = [
  'dakbaksho_guest_coupons_v1',
  'dakbaksho_guest_opened_replies_v1',
  'dakbaksho_guest_archived_replies_v1',
  'dakbaksho_guest_hidden_replies_v1',
] as const;

export function isValidGuestDeskToken(token: string): boolean {
  const trimmed = token.trim();
  return trimmed.startsWith('RC-') && trimmed.length >= 12 && trimmed.length <= 128;
}

export function buildGuestDeskUrl(token: string, origin?: string): string {
  const path = `/reply/${encodeURIComponent(token.trim())}`;
  if (origin) {
    return `${origin.replace(/\/+$/, '')}${path}`;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return path;
}

export async function copyGuestDeskUrl(url: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    if (typeof document === 'undefined') return false;
    let textarea: HTMLTextAreaElement | null = null;
    try {
      textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.readOnly = true;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      document.body.appendChild(textarea);
      textarea.select();
      textarea.setSelectionRange(0, url.length);
      const ok = document.execCommand('copy');
      return ok;
    } catch {
      return false;
    } finally {
      if (textarea && textarea.parentNode) {
        textarea.parentNode.removeChild(textarea);
      }
    }
  }
}

function migrateLegacyToken(): string | null {
  try {
    const raw = window.localStorage.getItem('dakbaksho_guest_coupons_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const first = parsed[0] as { token?: unknown } | null;
    const candidate = typeof first?.token === 'string' ? first.token.trim() : '';
    if (isValidGuestDeskToken(candidate)) {
      window.localStorage.setItem(PRIMARY_PASS_KEY, candidate);
      for (const key of LEGACY_KEYS) {
        window.localStorage.removeItem(key);
      }
      return candidate;
    }
  } catch {}
  return null;
}

export function getGuestDeskToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.localStorage.getItem(PRIMARY_PASS_KEY)?.trim() ?? '';
    if (isValidGuestDeskToken(stored)) {
      for (const key of LEGACY_KEYS) {
        if (window.localStorage.getItem(key) !== null) {
          window.localStorage.removeItem(key);
        }
      }
      return stored;
    }
    return migrateLegacyToken();
  } catch {
    return null;
  }
}

export function setGuestDeskToken(token: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = token.trim();
  if (!isValidGuestDeskToken(trimmed)) return;
  try {
    window.localStorage.setItem(PRIMARY_PASS_KEY, trimmed);
    for (const key of LEGACY_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {}
}

export function clearGuestDeskToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PRIMARY_PASS_KEY);
    for (const key of LEGACY_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {}
}

export function guestAuthHeaders(token?: string | null): Record<string, string> {
  const trimmed = (token ?? '').trim();
  return trimmed && isValidGuestDeskToken(trimmed)
    ? { [GUEST_DESK_HEADER]: trimmed }
    : {};
}
