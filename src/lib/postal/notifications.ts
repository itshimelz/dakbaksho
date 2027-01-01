import { isOriginHidden } from '@/lib/postal/addressing';
import { hasLetterArrived } from '@/lib/postal/desk-state';
import { formatDurationMinutes, formatRemainingMs } from '@/lib/postal/transit';
import type { DeskNotification } from '@/types/desk';
import type { LetterRecord } from '@/types/postal';

export type NotificationKind =
  | 'mail_in_transit'
  | 'mail_arrived'
  | 'mail_delivered'
  | 'contact_accepted'
  | 'sealed_link_opened'
  | 'sealed_link_frozen'
  | 'announcement'
  | 'general';

export interface ResolvedDeskNotification {
  id: string;
  letterId: string;
  kind: NotificationKind;
  title: string;
  message: string;
  createdAtMs: number;
  read: boolean;
  isAnonymous: boolean;
  isExpress: boolean;
  targetTab: 'transit' | 'letterbox' | 'contacts' | 'atlas';
  targetPath?: string;
  isServerNotification: boolean;
}

export const GUEST_NOTIF_READ_STORAGE_KEY = 'dakbaksho_guest_notif_read_v1';
const MAX_STORED_GUEST_READ_IDS = 100;

export function loadGuestReadNotificationIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(GUEST_NOTIF_READ_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

export function saveGuestReadNotificationIds(ids: ReadonlySet<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = Array.from(ids).slice(-MAX_STORED_GUEST_READ_IDS);
    window.localStorage.setItem(GUEST_NOTIF_READ_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {}
}

export function buildDispatchNotificationCopy(input: {
  senderName?: string | null;
  isAnonymous: boolean;
  isExpress: boolean;
  carrier: string;
  distanceKm: number;
  durationMinutes: number;
}): {
  title: string;
  message: string;
  pushTitle: string;
  pushBody: string;
} {
  const eta = formatDurationMinutes(Math.max(1, Math.round(input.durationMinutes)));
  const sender = input.senderName?.trim() || '';
  if (input.isAnonymous) {
    const title = 'Anonymous letter on the way';
    const message = `Via ${input.carrier} · Origin hidden · Arrives in ${eta}.`;
    return { title, message, pushTitle: title, pushBody: message };
  }
  const title = input.isExpress
    ? sender
      ? `Express letter from ${sender}`
      : 'Express letter on the way'
    : sender
      ? `Letter from ${sender}`
      : 'Letter on the way';
  const message = `Via ${input.carrier} (${input.distanceKm.toLocaleString()} km) · Arrives in ${eta}.`;
  return { title, message, pushTitle: title, pushBody: message };
}

export function buildContactAcceptedNotificationCopy(name: string): {
  title: string;
  message: string;
  pushTitle: string;
  pushBody: string;
} {
  const label = name.trim() || 'Correspondent';
  const title = `${label} accepted your request`;
  const message = 'Now in your Contacts — you can send Express mail.';
  return { title, message, pushTitle: title, pushBody: message };
}

export function resolveDeskNotifications(input: {
  serverNotifications: DeskNotification[];
  letters: LetterRecord[];
  nowMs: number;
  isSignedIn: boolean;
  guestReadIds: ReadonlySet<string>;
}): ResolvedDeskNotification[] {
  const { serverNotifications, letters, nowMs, isSignedIn, guestReadIds } = input;

  if (!isSignedIn) {
    const derived: ResolvedDeskNotification[] = [];
    for (const letter of letters) {
      if (letter.direction !== 'incoming') continue;
      if (
        letter.quarantined ||
        letter.deliveryState === 'RECALLED' ||
        letter.deliveryState === 'QUARANTINED'
      ) {
        continue;
      }
      const arrived = hasLetterArrived(letter, nowMs);
      const id = arrived
        ? `guest_ntf_arrived_${letter.id}`
        : `guest_ntf_transit_${letter.id}`;
      const originHidden = isOriginHidden(letter);
      const isExpress = letter.postage.toLowerCase().includes('express');
      const read = guestReadIds.has(id) || letter.opened;
      if (!arrived) {
        const rem = formatRemainingMs(Math.max(0, letter.arrivesAtMs - nowMs));
        derived.push({
          id,
          letterId: letter.id,
          kind: 'mail_in_transit',
          title: originHidden ? 'Anonymous reply on the way' : `Reply from ${letter.senderName}`,
          message: originHidden
            ? `Via ${letter.carrier} · Origin hidden · ${rem}.`
            : `Via ${letter.carrier} · ${rem}.`,
          createdAtMs: letter.sentAtMs,
          read,
          isAnonymous: originHidden,
          isExpress,
          targetTab: 'transit',
          isServerNotification: false,
        });
      } else {
        const status = letter.opened ? 'In your Letterbox.' : 'Ready to unseal in Letterbox.';
        derived.push({
          id,
          letterId: letter.id,
          kind: 'mail_arrived',
          title: originHidden ? 'Anonymous reply arrived' : 'Reply arrived',
          message: originHidden
            ? `Origin hidden · ${status}`
            : `From ${letter.senderName} · ${status}`,
          createdAtMs: letter.arrivesAtMs,
          read,
          isAnonymous: originHidden,
          isExpress,
          targetTab: 'letterbox',
          isServerNotification: false,
        });
      }
    }
    return derived.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 25);
  }

  const lettersById = new Map<string, LetterRecord>();
  for (const letter of letters) {
    lettersById.set(letter.id, letter);
  }

  const resolved: ResolvedDeskNotification[] = [];
  const seenIncomingLetterIds = new Set<string>();
  for (const n of serverNotifications) {
    const titleLower = n.title.trim().toLowerCase();
    if (titleLower === 'contact request') continue;

    if (
      titleLower.includes('contact') ||
      titleLower.includes('accepted your request')
    ) {
      resolved.push({
        id: n.id,
        letterId: n.letterId,
        kind: 'contact_accepted',
        title: n.title,
        message: n.message,
        createdAtMs: n.createdAtMs,
        read: n.read,
        isAnonymous: false,
        isExpress: false,
        targetTab: 'contacts',
        isServerNotification: true,
      });
      continue;
    }

    if (titleLower === 'wax seal broken') {
      resolved.push({
        id: n.id,
        letterId: n.letterId,
        kind: 'sealed_link_opened',
        title: n.title,
        message: n.message,
        createdAtMs: n.createdAtMs,
        read: n.read,
        isAnonymous: false,
        isExpress: false,
        targetTab: 'atlas',
        targetPath: '/profile/shared',
        isServerNotification: true,
      });
      continue;
    }

    if (titleLower === 'sealed link paused') {
      resolved.push({
        id: n.id,
        letterId: n.letterId,
        kind: 'sealed_link_frozen',
        title: n.title,
        message: n.message,
        createdAtMs: n.createdAtMs,
        read: n.read,
        isAnonymous: false,
        isExpress: false,
        targetTab: 'atlas',
        targetPath: '/profile/shared',
        isServerNotification: true,
      });
      continue;
    }

    const isSenderDeliveredNotice = titleLower === 'letter delivered';
    const isSenderReturnedNotice = titleLower.startsWith('letter returned');
    const isSenderNotice = isSenderDeliveredNotice || isSenderReturnedNotice;

    const letter = n.letterId ? lettersById.get(n.letterId) : undefined;
    if (letter) {
      if (
        letter.quarantined ||
        letter.deliveryState === 'RECALLED' ||
        letter.deliveryState === 'QUARANTINED'
      ) {
        continue;
      }
      if (letter.direction !== 'incoming' || isSenderNotice) {
        resolved.push({
          id: n.id,
          letterId: n.letterId,
          kind: isSenderDeliveredNotice ? 'mail_delivered' : 'general',
          title: n.title,
          message: n.message,
          createdAtMs: n.createdAtMs,
          read: n.read,
          isAnonymous: false,
          isExpress: false,
          targetTab: 'atlas',
          isServerNotification: true,
        });
        continue;
      }
      if (seenIncomingLetterIds.has(letter.id)) {
        continue;
      }
      seenIncomingLetterIds.add(letter.id);
      const arrived = hasLetterArrived(letter, nowMs);
      const originHidden = isOriginHidden(letter);
      const isExpress = letter.postage.toLowerCase().includes('express');
      if (!arrived) {
        const rem = formatRemainingMs(Math.max(0, letter.arrivesAtMs - nowMs));
        resolved.push({
          id: n.id,
          letterId: n.letterId,
          kind: 'mail_in_transit',
          title: originHidden
            ? 'Anonymous letter on the way'
            : isExpress
              ? `Express letter from ${letter.senderName}`
              : `Letter from ${letter.senderName}`,
          message: originHidden
            ? `Via ${letter.carrier} · Origin hidden · ${rem}.`
            : `Via ${letter.carrier} · ${rem}.`,
          createdAtMs: n.createdAtMs,
          read: n.read,
          isAnonymous: originHidden,
          isExpress,
          targetTab: 'transit',
          isServerNotification: true,
        });
      } else {
        const status = letter.opened ? 'In your Letterbox.' : 'Ready to unseal in Letterbox.';
        resolved.push({
          id: n.id,
          letterId: n.letterId,
          kind: 'mail_arrived',
          title: originHidden
            ? 'Anonymous letter arrived'
            : isExpress
              ? 'Express letter arrived'
              : 'Letter arrived',
          message: originHidden
            ? `Origin hidden · ${status}`
            : `From ${letter.senderName} · ${status}`,
          createdAtMs: n.createdAtMs,
          read: n.read,
          isAnonymous: originHidden,
          isExpress,
          targetTab: 'letterbox',
          isServerNotification: true,
        });
      }
      continue;
    }

    const isKnownMailTitle =
      isSenderNotice ||
      titleLower.includes('on the way') ||
      titleLower.includes('arrived') ||
      titleLower.includes('anonymous') ||
      titleLower.includes('express') ||
      titleLower.includes('reply');
    const isAnnouncement = !n.letterId && !isKnownMailTitle;

    resolved.push({
      id: n.id,
      letterId: n.letterId,
      kind: isSenderDeliveredNotice
        ? 'mail_delivered'
        : isAnnouncement
          ? 'announcement'
          : 'general',
      title: n.title,
      message: n.message,
      createdAtMs: n.createdAtMs,
      read: n.read,
      isAnonymous: titleLower.includes('anonymous'),
      isExpress: !isSenderNotice && titleLower.includes('express'),
      targetTab: isSenderNotice
        ? 'atlas'
        : titleLower.includes('on the way')
          ? 'transit'
          : 'letterbox',
      targetPath: isAnnouncement ? '/' : undefined,
      isServerNotification: true,
    });
  }

  return resolved;
}
