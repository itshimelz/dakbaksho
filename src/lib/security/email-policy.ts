import { isValidEmailAddress } from '@/lib/postal/addressing';
import { DISPOSABLE_EMAIL_DOMAINS } from '@/lib/postal/handles';

export const RESERVED_TEST_EMAIL_DOMAINS: ReadonlySet<string> = new Set([
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'test.org',
  'test.net',
  'test.local',
  'localhost',
  'invalid',
  'localdomain',
  'mailtest.com',
  'mailnull.com',
  'trash-mail.com',
  'discard.email',
  'throwaway.email',
  'guerrillamail.de',
  'inboxkitten.com',
  'tempail.com',
  'mailcatch.com',
  'fakemailgenerator.com',
  'emailfake.com',
  'crazymailing.com',
  'mohmal.in',
  'nada.email',
  'yopmail.gq',
  'maildrop.io',
  'tempemail.net',
  'minuteinbox.com',
  'getairmail.com',
  'tmpmail.org',
  'tmpmail.net',
]);

const PLUS_ALIAS_PROVIDERS: ReadonlySet<string> = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
  'yahoo.com',
  'fastmail.com',
]);

const DOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

export type EmailBlockReason = 'invalid' | 'disposable' | 'test_domain' | 'blocked_domain';

export interface EmailPolicyCheck {
  blocked: boolean;
  reason?: EmailBlockReason;
  domain?: string;
}

export function extractEmailDomain(email: string): string {
  const cleaned = email.trim().toLowerCase();
  const atIndex = cleaned.lastIndexOf('@');
  if (atIndex === -1 || atIndex === cleaned.length - 1) return '';
  return cleaned.slice(atIndex + 1);
}

export function normalizeCanonicalEmail(email: string): string {
  const cleaned = email.trim().toLowerCase();
  const atIndex = cleaned.lastIndexOf('@');
  if (atIndex <= 0 || atIndex === cleaned.length - 1) return cleaned;

  let local = cleaned.slice(0, atIndex);
  let domain = cleaned.slice(atIndex + 1);

  if (domain === 'googlemail.com') {
    domain = 'gmail.com';
  }

  if (PLUS_ALIAS_PROVIDERS.has(domain)) {
    const plusIndex = local.indexOf('+');
    if (plusIndex > 0) {
      local = local.slice(0, plusIndex);
    }
  }

  if (domain === 'gmail.com') {
    local = local.replaceAll('.', '');
  }

  return `${local}@${domain}`;
}

export function isSubdomainOrMatch(domain: string, candidate: string): boolean {
  const d = domain.toLowerCase();
  const c = candidate.toLowerCase();
  return d === c || d.endsWith(`.${c}`);
}

export function isBlockedTestOrDisposableEmail(
  email: string,
  extraBlockedDomains: readonly string[] = []
): EmailPolicyCheck {
  const cleaned = email.trim().toLowerCase();
  if (!isValidEmailAddress(cleaned)) {
    return { blocked: true, reason: 'invalid' };
  }

  const domain = extractEmailDomain(cleaned);
  if (!domain) {
    return { blocked: true, reason: 'invalid' };
  }

  for (const blocked of extraBlockedDomains) {
    const normalized = blocked.trim().toLowerCase();
    if (normalized && isSubdomainOrMatch(domain, normalized)) {
      return { blocked: true, reason: 'blocked_domain', domain };
    }
  }

  for (const reserved of RESERVED_TEST_EMAIL_DOMAINS) {
    if (isSubdomainOrMatch(domain, reserved)) {
      return { blocked: true, reason: 'test_domain', domain };
    }
  }

  if (
    domain.endsWith('.test') ||
    domain.endsWith('.invalid') ||
    domain.endsWith('.localhost') ||
    domain.endsWith('.example')
  ) {
    return { blocked: true, reason: 'test_domain', domain };
  }

  for (const disposable of DISPOSABLE_EMAIL_DOMAINS) {
    if (isSubdomainOrMatch(domain, disposable)) {
      return { blocked: true, reason: 'disposable', domain };
    }
  }

  return { blocked: false, domain };
}

export function maskEmailAddress(email: string): string {
  const cleaned = email.trim().toLowerCase();
  const atIndex = cleaned.lastIndexOf('@');
  if (atIndex <= 0) return '***';
  const local = cleaned.slice(0, atIndex);
  const domain = cleaned.slice(atIndex + 1);
  if (local.length <= 2) {
    return `${local[0] ?? '*'}***@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

export function parseBlockedDomainsInput(raw: string | readonly string[]): string[] {
  const items = Array.isArray(raw) ? raw : String(raw).split(/[\s,;]+/);
  const unique = new Set<string>();
  for (const entry of items) {
    const cleaned = entry
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/^https?:\/\//, '')
      .split('/')[0] ?? '';
    if (!cleaned || cleaned.length > 253) continue;
    if (!DOMAIN_PATTERN.test(cleaned)) continue;
    unique.add(cleaned);
    if (unique.size >= 200) break;
  }
  return Array.from(unique);
}

export function describeEmailBlockReason(reason?: EmailBlockReason): string {
  if (reason === 'disposable') {
    return 'Disposable email addresses are not permitted on Dakbaksho.';
  }
  if (reason === 'test_domain') {
    return 'Test or reserved email domains are not permitted. Please use a real email address.';
  }
  if (reason === 'blocked_domain') {
    return 'That email domain is currently blocked from registration.';
  }
  return 'Enter a valid email address.';
}
