import { isAcceptedPoBoxCode, isValidEmailAddress, normalizePoBoxCode } from './addressing';

export const POSTAL_EMAIL_DOMAIN = (
  process.env.NEXT_PUBLIC_POSTAL_DOMAIN || 'dakbaksho.org'
)
  .trim()
  .toLowerCase();

export const LEGACY_POSTAL_EMAIL_DOMAINS: readonly string[] = ['1886post.org'];

export const PROVISIONAL_HOLD_DAYS = 7;
export const PROVISIONAL_HOLD_MS = PROVISIONAL_HOLD_DAYS * 24 * 60 * 60 * 1000;
export const MIN_HANDLE_LENGTH = 3;
export const PROVISIONAL_MIN_HANDLE_LENGTH = 5;
export const MAX_HANDLE_LENGTH = 30;

const HANDLE_REGEX = /^[a-z0-9](?:[a-z0-9._-]{1,28}[a-z0-9])$/;
const CONSECUTIVE_SEP_REGEX = /[._-]{2}/;
const PO_BOX_LIKE_REGEX = /^(?:po[-_]|(?:[a-z]{2})[-_][a-z0-9]{3,6}[-_][a-z0-9]{5})$/i;

export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  'postmaster',
  'abuse',
  'hostmaster',
  'webmaster',
  'admin',
  'administrator',
  'root',
  'sysadmin',
  'security',
  'sec',
  'noc',
  'dns',
  'mail',
  'mailerdaemon',
  'noreply',
  'donotreply',
  'bounce',
  'bounces',
  'daemon',
  'nobody',
  'www',
  'ftp',
  'smtp',
  'imap',
  'pop',
  'pop3',
  'mx',
  'spf',
  'dkim',
  'dmarc',
  '1886',
  '1886post',
  'dakbaksho',
  'postal',
  'postaldesk',
  'postdesk',
  'desk',
  'gpo',
  'dhakagpo',
  'dispatch',
  'courier',
  'steamer',
  'telegraph',
  'royalmail',
  'imperialpost',
  'support',
  'help',
  'helpdesk',
  'contact',
  'info',
  'hello',
  'team',
  'staff',
  'official',
  'verified',
  'system',
  'bot',
  'api',
  'app',
  'auth',
  'login',
  'logout',
  'signup',
  'signin',
  'register',
  'account',
  'accounts',
  'profile',
  'settings',
  'billing',
  'payments',
  'legal',
  'privacy',
  'terms',
  'tos',
  'dmca',
  'press',
  'media',
  'news',
  'status',
  'alerts',
  'notifications',
  'notices',
  'inbox',
  'transit',
  'keepsakes',
  'atlas',
  'letterbox',
  'anonymous',
  'anon',
  'unknown',
  'guest',
  'demo',
  'test',
  'dev',
  'staging',
  'prod',
  'null',
  'undefined',
  'me',
  'self',
  'you',
  'everyone',
  'all',
]);

export const DISPOSABLE_EMAIL_DOMAINS: ReadonlySet<string> = new Set([
  'mailinator.com',
  'guerrillamail.com',
  'guerrillamail.net',
  'guerrillamail.org',
  'sharklasers.com',
  '10minutemail.com',
  '10minutemail.net',
  'temp-mail.org',
  'tempmail.com',
  'tempmail.net',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'trashmail.com',
  'maildrop.cc',
  'dispostable.com',
  'getnada.com',
  'fakeinbox.com',
  'throwawaymail.com',
  'mohmal.com',
  'burnermail.io',
  'mintemail.com',
  'mailnesia.com',
  'spamgourmet.com',
  'emailondeck.com',
  'tempinbox.com',
  'guerrillamailblock.com',
  'pokemail.net',
  'spam4.me',
  'grr.la',
  'temp-mail.io',
  'mail.tm',
  'dropmail.me',
  'moakt.com',
  'disposablemail.com',
  'tempmailo.com',
]);

export function canonicalizeHandle(handle: string): string {
  return handle.trim().toLowerCase().replace(/[._-]+/g, '');
}

export function formatPostalEmail(handle: string): string {
  return `${handle.trim().toLowerCase()}@${POSTAL_EMAIL_DOMAIN}`;
}

export function getPostalEmailCandidates(handleOrAddress: string): string[] {
  const handle = normalizeHandleInput(handleOrAddress);
  if (!handle) return [];
  const domains = new Set([POSTAL_EMAIL_DOMAIN, ...LEGACY_POSTAL_EMAIL_DOMAINS]);
  return Array.from(domains, (domain) => `${handle}@${domain}`);
}

export function normalizeHandleInput(raw: string): string {
  let cleaned = raw.trim().toLowerCase();
  if (cleaned.startsWith('@')) {
    cleaned = cleaned.slice(1);
  }
  for (const domain of [POSTAL_EMAIL_DOMAIN, ...LEGACY_POSTAL_EMAIL_DOMAINS]) {
    const suffix = `@${domain}`;
    if (cleaned.endsWith(suffix)) {
      cleaned = cleaned.slice(0, -suffix.length);
      break;
    }
  }
  return cleaned;
}

export interface HandleValidationResult {
  valid: boolean;
  handle?: string;
  canonical?: string;
  postalEmail?: string;
  error?: string;
  code?:
    | 'INVALID_FORMAT'
    | 'TOO_SHORT_FOR_GUEST'
    | 'RESERVED_HANDLE'
    | 'PO_BOX_COLLISION';
}

export function validateHandle(
  raw: string,
  options: { isGuest?: boolean } = {}
): HandleValidationResult {
  const handle = normalizeHandleInput(raw);

  if (
    handle.length < MIN_HANDLE_LENGTH ||
    handle.length > MAX_HANDLE_LENGTH ||
    !HANDLE_REGEX.test(handle) ||
    CONSECUTIVE_SEP_REGEX.test(handle)
  ) {
    return {
      valid: false,
      code: 'INVALID_FORMAT',
      error:
        'Use 3–30 lowercase letters, numbers, dots, underscores, or hyphens (no consecutive separators).',
    };
  }

  if (PO_BOX_LIKE_REGEX.test(handle) || isAcceptedPoBoxCode(handle)) {
    return {
      valid: false,
      code: 'PO_BOX_COLLISION',
      error: 'Handles cannot mimic a PO Box code format.',
    };
  }

  const canonical = canonicalizeHandle(handle);
  if (canonical.length < MIN_HANDLE_LENGTH) {
    return {
      valid: false,
      code: 'INVALID_FORMAT',
      error: 'Handle must contain at least 3 letters or numbers.',
    };
  }

  if (RESERVED_HANDLES.has(handle) || RESERVED_HANDLES.has(canonical)) {
    return {
      valid: false,
      code: 'RESERVED_HANDLE',
      error: 'This postal address is reserved by the Dakbaksho General Post Office.',
    };
  }

  if (options.isGuest && handle.length < PROVISIONAL_MIN_HANDLE_LENGTH) {
    return {
      valid: false,
      code: 'TOO_SHORT_FOR_GUEST',
      error: `Short 3–4 character handles require a registered account; guests may claim ${PROVISIONAL_MIN_HANDLE_LENGTH}+ characters.`,
    };
  }

  return {
    valid: true,
    handle,
    canonical,
    postalEmail: formatPostalEmail(handle),
  };
}

export type ParsedPostalAddress =
  | { kind: 'postal_email'; handle: string; canonical: string; address: string }
  | { kind: 'po_box'; code: string }
  | { kind: 'external_email'; email: string }
  | { kind: 'invalid'; error: string };

export function parsePostalAddress(raw: string): ParsedPostalAddress {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { kind: 'invalid', error: 'Recipient address is required.' };
  }

  const lower = trimmed.toLowerCase();
  const matchedDomain = [POSTAL_EMAIL_DOMAIN, ...LEGACY_POSTAL_EMAIL_DOMAINS].find(
    (domain) => lower.endsWith(`@${domain}`)
  );

  if (lower.startsWith('@') || matchedDomain) {
    const local = lower.startsWith('@')
      ? lower.slice(1)
      : lower.slice(0, -(matchedDomain!.length + 1));

    if (
      local.length < MIN_HANDLE_LENGTH ||
      local.length > MAX_HANDLE_LENGTH ||
      !HANDLE_REGEX.test(local) ||
      CONSECUTIVE_SEP_REGEX.test(local)
    ) {
      return {
        kind: 'invalid',
        error: `Invalid @${POSTAL_EMAIL_DOMAIN} postal address format.`,
      };
    }

    const canonical = canonicalizeHandle(local);
    return {
      kind: 'postal_email',
      handle: local,
      canonical,
      address: formatPostalEmail(local),
    };
  }

  if (trimmed.includes('@')) {
    if (!isValidEmailAddress(trimmed)) {
      return { kind: 'invalid', error: 'Invalid recipient email address.' };
    }
    return { kind: 'external_email', email: lower };
  }

  const normalized = normalizePoBoxCode(trimmed);
  if (isAcceptedPoBoxCode(normalized)) {
    return { kind: 'po_box', code: normalized };
  }

  return {
    kind: 'invalid',
    error: `Enter a valid PO Box (e.g. BD-1000-8842A) or @${POSTAL_EMAIL_DOMAIN} address.`,
  };
}

export function isDisposableEmail(email: string): boolean {
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf('@');
  if (atIndex === -1) return false;
  const domain = trimmed.slice(atIndex + 1);
  return DISPOSABLE_EMAIL_DOMAINS.has(domain);
}
