import type { DeskContact } from '@/types/desk';
import type { LetterRecord, ReceivingPolicy } from '@/types/postal';

export interface PostalRankInfo {
  title: string;
  tier: number;
  nextLabel: string | null;
  progressPct: number;
}

export interface ContactCorrespondenceStats {
  sent: number;
  received: number;
  total: number;
  lastAtMs: number;
}

export interface StampProvenance {
  count: number;
  firstAtMs: number;
  latestAtMs: number;
  latestCityId: string;
  latestSenderName: string;
}

export interface PostmarkPassportEntry {
  cityId: string;
  count: number;
  firstYear: number;
  latestAtMs: number;
}

const RANK_TIERS: ReadonlyArray<{
  title: string;
  minLetters: number;
  minKm: number;
}> = [
  { title: 'Apprentice Scribe', minLetters: 0, minKm: 0 },
  { title: 'Town Correspondent', minLetters: 3, minKm: 500 },
  { title: 'Provincial Envoy', minLetters: 10, minKm: 5_000 },
  { title: 'Imperial Postmaster', minLetters: 25, minKm: 25_000 },
  { title: 'Grand Cartographer', minLetters: 60, minKm: 100_000 },
];

export function getPostalRank(totalLetters: number, totalKm: number): PostalRankInfo {
  let tierIdx = 0;
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    const t = RANK_TIERS[i];
    if (totalLetters >= t.minLetters || totalKm >= t.minKm) {
      tierIdx = i;
      break;
    }
  }
  const current = RANK_TIERS[tierIdx];
  const next = RANK_TIERS[tierIdx + 1] ?? null;
  if (!next) {
    return {
      title: current.title,
      tier: tierIdx + 1,
      nextLabel: null,
      progressPct: 100,
    };
  }
  const letterRatio = next.minLetters > 0 ? Math.min(1, totalLetters / next.minLetters) : 1;
  const kmRatio = next.minKm > 0 ? Math.min(1, totalKm / next.minKm) : 1;
  const progressPct = Math.round(Math.max(letterRatio, kmRatio) * 100);
  return {
    title: current.title,
    tier: tierIdx + 1,
    nextLabel: `${next.title} (${next.minLetters} letters or ${next.minKm.toLocaleString()} km)`,
    progressPct,
  };
}

function normalizeAddrKey(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  return cleaned.length > 0 ? cleaned : null;
}

export function buildContactStatsMap(
  letters: LetterRecord[]
): Map<string, Map<string, LetterRecord>> {
  const byKey = new Map<string, Map<string, LetterRecord>>();
  const attach = (raw: string | null | undefined, ltr: LetterRecord) => {
    const key = normalizeAddrKey(raw);
    if (!key) return;
    let bucket = byKey.get(key);
    if (!bucket) {
      bucket = new Map<string, LetterRecord>();
      byKey.set(key, bucket);
    }
    bucket.set(ltr.id, ltr);
  };

  for (const ltr of letters) {
    if (ltr.deliveryState === 'SHARED_LINK') continue;
    if (ltr.direction === 'incoming') {
      if (ltr.senderType !== 'ANONYMOUS') {
        attach(ltr.senderPostalAddress, ltr);
      }
    } else {
      attach(ltr.recipientPoBoxCode, ltr);
      attach(ltr.recipientPostalAddress, ltr);
    }
  }
  return byKey;
}

export function lookupContactStats(
  statsMap: Map<string, Map<string, LetterRecord>>,
  contact: Pick<DeskContact, 'poBox' | 'poBoxCode' | 'postalAddress'>
): ContactCorrespondenceStats {
  const unique = new Map<string, LetterRecord>();
  const keys = [
    normalizeAddrKey(contact.poBox),
    normalizeAddrKey(contact.poBoxCode),
    normalizeAddrKey(contact.postalAddress),
  ];
  for (const key of keys) {
    if (!key) continue;
    const bucket = statsMap.get(key);
    if (!bucket) continue;
    for (const [id, ltr] of bucket.entries()) {
      unique.set(id, ltr);
    }
  }
  let sent = 0;
  let received = 0;
  let lastAtMs = 0;
  for (const ltr of unique.values()) {
    if (ltr.direction === 'outgoing') {
      sent += 1;
    } else {
      received += 1;
    }
    const ts = ltr.direction === 'incoming' ? ltr.arrivesAtMs : ltr.sentAtMs;
    if (ts > lastAtMs) lastAtMs = ts;
  }
  return { sent, received, total: unique.size, lastAtMs };
}

export function buildStampCollectionMap(letters: LetterRecord[]): Map<string, StampProvenance> {
  const map = new Map<string, StampProvenance>();
  for (const ltr of letters) {
    if (ltr.deliveryState === 'SHARED_LINK') continue;
    if (!ltr.stamp) continue;
    const ts = ltr.direction === 'incoming' ? ltr.arrivesAtMs : ltr.sentAtMs;
    const existing = map.get(ltr.stamp);
    if (!existing) {
      map.set(ltr.stamp, {
        count: 1,
        firstAtMs: ts,
        latestAtMs: ts,
        latestCityId: ltr.senderCity,
        latestSenderName: ltr.senderName,
      });
    } else {
      existing.count += 1;
      if (ts < existing.firstAtMs) existing.firstAtMs = ts;
      if (ts >= existing.latestAtMs) {
        existing.latestAtMs = ts;
        existing.latestCityId = ltr.senderCity;
        existing.latestSenderName = ltr.senderName;
      }
    }
  }
  return map;
}

export function buildPostmarkPassport(letters: LetterRecord[]): PostmarkPassportEntry[] {
  const map = new Map<string, PostmarkPassportEntry>();
  for (const ltr of letters) {
    if (ltr.deliveryState === 'SHARED_LINK') continue;
    if (!ltr.senderCity) continue;
    const ts = ltr.direction === 'incoming' ? ltr.arrivesAtMs : ltr.sentAtMs;
    const year = new Date(ts).getFullYear();
    const existing = map.get(ltr.senderCity);
    if (!existing) {
      map.set(ltr.senderCity, {
        cityId: ltr.senderCity,
        count: 1,
        firstYear: Number.isFinite(year) ? year : new Date().getFullYear(),
        latestAtMs: ts,
      });
    } else {
      existing.count += 1;
      if (Number.isFinite(year) && year < existing.firstYear) {
        existing.firstYear = year;
      }
      if (ts > existing.latestAtMs) {
        existing.latestAtMs = ts;
      }
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || b.latestAtMs - a.latestAtMs)
    .slice(0, 16);
}

export function formatRelativeDays(tsMs: number, nowMs: number = Date.now()): string {
  if (!tsMs) return '';
  const diffMs = Math.max(0, nowMs - tsMs);
  const days = Math.floor(diffMs / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 14) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 8) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  return `${Math.max(1, months)}mo ago`;
}

export function getReceivingPolicyMeta(policy: ReceivingPolicy): {
  label: string;
  tone: 'open' | 'contacts' | 'paused';
  description: string;
} {
  if (policy === 'REGISTERED_ONLY') {
    return {
      label: 'Registered only',
      tone: 'open',
      description: 'Registered accounts can deliver to your Letterbox. Anonymous mail is silently dropped.',
    };
  }
  if (policy === 'CONTACTS_ONLY') {
    return {
      label: 'Contacts only',
      tone: 'contacts',
      description: 'Mutual contacts deliver directly; other registered senders go to Mail Requests. Anonymous mail is silently dropped.',
    };
  }
  if (policy === 'PAUSED') {
    return {
      label: 'Away · Paused',
      tone: 'paused',
      description: 'All incoming mail is paused.',
    };
  }
  return {
    label: 'Open to mail',
    tone: 'open',
    description: 'Registered and anonymous correspondents can write to you (up to 10 anonymous letters/day by default).',
  };
}
