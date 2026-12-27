import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray, lt, ne, or, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import {
  clientLetterColumns,
  contactRequests,
  contacts,
  letters,
  notifications,
  userBlockedSenders,
  userMailboxCounters,
  users,
} from '@/db/schema';
import { resolvePostalActor } from '@/lib/security/actor';
import { resolveAdminRoleForEmail } from '@/lib/admin/rbac';
import {
  formatBlockedSenderForClient,
  RECALLED_RETENTION_MS,
  resolveVisibleCorrespondentName,
  sanitizeLetterForClient,
} from '@/lib/postal/addressing';
import { formatPostalEmail } from '@/lib/postal/handles';
import { checkRateLimit } from '@/lib/security/rate-limit';
import type { ContactStatus } from '@/types/postal';

type SyncScope = 'all' | 'live' | 'meta';

const RECALLED_PRUNE_COOLDOWN_MS = 10 * 60_000;
const MAX_TRACKED_USERS = 5_000;
const DEFAULT_SYNC_PAGE_SIZE = 30;
const MIN_SYNC_PAGE_SIZE = 12;
const MAX_SYNC_PAGE_SIZE = 60;

const globalSyncState = globalThis as unknown as {
  syncLastPruneMs?: Map<string, number>;
  syncInFlight?: Map<string, Promise<Record<string, unknown>>>;
};

function parseSyncScope(raw: string | null): SyncScope {
  if (raw === 'live' || raw === 'meta') return raw;
  return 'all';
}

function shouldRunThrottledTask(
  store: Map<string, number>,
  userId: string,
  nowMs: number,
  cooldownMs: number
): boolean {
  const prev = store.get(userId);
  if (prev !== undefined && nowMs - prev < cooldownMs) {
    return false;
  }
  store.delete(userId);
  store.set(userId, nowMs);
  if (store.size > MAX_TRACKED_USERS) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) {
      store.delete(oldestKey);
    }
  }
  return true;
}

async function buildSyncPayload(
  userId: string,
  userEmail: string | null | undefined,
  scope: SyncScope,
  pageSize: number,
  beforeSentAt?: Date
): Promise<Record<string, unknown>> {
  const nowMs = Date.now();
  const includeLive = scope === 'all' || scope === 'live';
  const includeMeta = scope === 'all' || scope === 'meta';
  const recalledCutoff = new Date(nowMs - RECALLED_RETENTION_MS);

  if (includeLive) {
    const pruneMap = (globalSyncState.syncLastPruneMs ??= new Map());
    if (shouldRunThrottledTask(pruneMap, userId, nowMs, RECALLED_PRUNE_COOLDOWN_MS)) {
      await db
        .delete(letters)
        .where(
          and(
            eq(letters.senderUserId, userId),
            eq(letters.deliveryState, 'RECALLED'),
            lt(letters.sentAt, recalledCutoff)
          )
        )
        .catch(() => undefined);
    }
  }

  const [
    userRows,
    receivedLetterRows,
    sentLetterRows,
    counterRows,
    notifRows,
    contactRows,
    blockedRows,
    incomingContactReqs,
    outgoingContactReqs,
    incomingContactStatsRows,
    outgoingContactStatsRows,
  ] = await Promise.all([
      includeMeta
        ? db
            .select({
              name: users.name,
              poBoxCode: users.poBoxCode,
              handle: users.handle,
              homeCitySlug: users.homeCitySlug,
              receivingPolicy: users.receivingPolicy,
              allowAnonymousMail: users.allowAnonymousMail,
              hideHandle: users.hideHandle,
              nameVisibility: users.nameVisibility,
              anonDailyCap: users.anonDailyCap,
              defaultPaper: users.defaultPaper,
              defaultFrame: users.defaultFrame,
              defaultInk: users.defaultInk,
              defaultFont: users.defaultFont,
            })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1)
        : Promise.resolve([]),
      includeLive
        ? db
            .select({
              ...clientLetterColumns,
              hasReplyCoupon: sql<boolean>`${letters.senderGuestDeskId} IS NOT NULL OR ${letters.anonReplyTokenHash} IS NOT NULL OR (${letters.isAnonymous} = true AND ${letters.senderUserId} IS NOT NULL)`,
              canRequestContact: sql<boolean>`${letters.senderType} = 'USER' AND ${letters.senderUserId} IS NOT NULL AND ${letters.senderUserId} <> ${userId}`,
            })
            .from(letters)
            .where(
              and(
                eq(letters.recipientUserId, userId),
                ne(letters.deliveryState, 'RECALLED'),
                ...(beforeSentAt ? [lt(letters.sentAt, beforeSentAt)] : [])
              )
            )
            .orderBy(desc(letters.sentAt))
            .limit(pageSize + 1)
        : Promise.resolve([]),
      includeLive
        ? db
            .select({
              ...clientLetterColumns,
              hasReplyCoupon: sql<boolean>`${letters.senderGuestDeskId} IS NOT NULL OR ${letters.anonReplyTokenHash} IS NOT NULL OR (${letters.isAnonymous} = true AND ${letters.senderUserId} IS NOT NULL)`,
              canRequestContact: sql<boolean>`${letters.senderType} = 'USER' AND ${letters.senderUserId} IS NOT NULL AND ${letters.senderUserId} <> ${userId}`,
            })
            .from(letters)
            .where(
              and(
                eq(letters.senderUserId, userId),
                or(
                  ne(letters.deliveryState, 'RECALLED'),
                  sql`${letters.sentAt} >= ${recalledCutoff}`
                ),
                ...(beforeSentAt ? [lt(letters.sentAt, beforeSentAt)] : [])
              )
            )
            .orderBy(desc(letters.sentAt))
            .limit(pageSize + 1)
        : Promise.resolve([]),
      includeLive
        ? db
            .select({
              inTransitCount: userMailboxCounters.inTransitCount,
              uncollectedCount: userMailboxCounters.uncollectedCount,
              unreadInboxCount: userMailboxCounters.unreadInboxCount,
              keepsakeCount: userMailboxCounters.keepsakeCount,
              sentCount: userMailboxCounters.sentCount,
              receivedCount: userMailboxCounters.receivedCount,
              unreadNotifCount: userMailboxCounters.unreadNotifCount,
              totalDistanceKm: userMailboxCounters.totalDistanceKm,
            })
            .from(userMailboxCounters)
            .where(eq(userMailboxCounters.userId, userId))
            .limit(1)
        : Promise.resolve([]),
      includeLive
        ? db
            .select({
              id: notifications.notificationId,
              letterId: notifications.letterId,
              title: notifications.title,
              message: notifications.message,
              isRead: notifications.isRead,
              createdAt: notifications.createdAt,
            })
            .from(notifications)
            .where(eq(notifications.userId, userId))
            .orderBy(desc(notifications.createdAt))
            .limit(50)
        : Promise.resolve([]),
      db
        .select({
          name: contacts.name,
          citySlug: contacts.citySlug,
          poBoxCode: contacts.poBoxCode,
          postalAddress: contacts.postalAddress,
        })
        .from(contacts)
        .where(eq(contacts.userId, userId))
        .orderBy(desc(contacts.createdAt))
        .limit(200),
      includeMeta
        ? db
            .select({
              id: userBlockedSenders.id,
              blockedUserId: userBlockedSenders.blockedUserId,
              hasAnonHash: userBlockedSenders.blockedAnonFpHash,
              reason: userBlockedSenders.reason,
              createdAt: userBlockedSenders.createdAt,
              blockedName: users.name,
              blockedPoBox: users.poBoxCode,
            })
            .from(userBlockedSenders)
            .leftJoin(users, eq(userBlockedSenders.blockedUserId, users.id))
            .where(eq(userBlockedSenders.userId, userId))
            .orderBy(desc(userBlockedSenders.createdAt))
            .limit(100)
        : Promise.resolve([]),
      includeMeta
        ? db
            .select({
              requestId: contactRequests.requestId,
              requesterUserId: contactRequests.requesterUserId,
              letterId: contactRequests.letterId,
              createdAt: contactRequests.createdAt,
              requesterName: users.name,
              requesterNameVisibility: users.nameVisibility,
              requesterCity: users.homeCitySlug,
              requesterPoBox: users.poBoxCode,
              requesterHandle: users.handle,
              requesterHideHandle: users.hideHandle,
            })
            .from(contactRequests)
            .innerJoin(users, eq(contactRequests.requesterUserId, users.id))
            .where(
              and(eq(contactRequests.targetUserId, userId), eq(contactRequests.status, 'PENDING'))
            )
            .orderBy(desc(contactRequests.createdAt))
            .limit(50)
        : Promise.resolve([]),
      db
        .select({
          requestId: contactRequests.requestId,
          letterId: contactRequests.letterId,
          targetUserId: contactRequests.targetUserId,
          createdAt: contactRequests.createdAt,
          targetName: users.name,
          targetNameVisibility: users.nameVisibility,
          targetCity: users.homeCitySlug,
          targetPoBox: users.poBoxCode,
          targetHandle: users.handle,
          targetHideHandle: users.hideHandle,
        })
        .from(contactRequests)
        .innerJoin(users, eq(contactRequests.targetUserId, users.id))
        .where(
          and(eq(contactRequests.requesterUserId, userId), eq(contactRequests.status, 'PENDING'))
        )
        .orderBy(desc(contactRequests.createdAt))
        .limit(100),
      includeMeta
        ? db
            .select({
              peerUserId: letters.senderUserId,
              cnt: sql<number>`count(*)::int`,
              lastAt: sql<Date | string | null>`max(${letters.arrivesAt})`,
            })
            .from(letters)
            .where(
              and(
                eq(letters.recipientUserId, userId),
                eq(letters.senderType, 'USER'),
                eq(letters.isAnonymous, false),
                ne(letters.deliveryState, 'RECALLED'),
                sql`${letters.senderUserId} IS NOT NULL`,
                sql`${letters.senderUserId} <> ${userId}`
              )
            )
            .groupBy(letters.senderUserId)
        : Promise.resolve([]),
      includeMeta
        ? db
            .select({
              peerUserId: letters.recipientUserId,
              cnt: sql<number>`count(*)::int`,
              lastAt: sql<Date | string | null>`max(${letters.sentAt})`,
            })
            .from(letters)
            .where(
              and(
                eq(letters.senderUserId, userId),
                ne(letters.deliveryState, 'RECALLED'),
                sql`${letters.recipientUserId} IS NOT NULL`,
                sql`${letters.recipientUserId} <> ${userId}`
              )
            )
            .groupBy(letters.recipientUserId)
        : Promise.resolve([]),
    ]);

  const payload: Record<string, unknown> = { scope };

  if (includeMeta) {
    const userRow = userRows[0];
    payload.preferences = userRow
      ? {
          ...userRow,
          postalEmail: userRow.handle ? formatPostalEmail(userRow.handle) : null,
          isAdmin: Boolean(resolveAdminRoleForEmail(userEmail)),
        }
      : null;
    payload.contacts = contactRows.map((r) => ({
      name: r.name,
      city: r.citySlug,
      poBox: r.postalAddress || r.poBoxCode || '',
      poBoxCode: r.poBoxCode ?? null,
      postalAddress: r.postalAddress ?? null,
    }));
    payload.blockedSenders = blockedRows.map((r) => formatBlockedSenderForClient(r));
    payload.contactRequests = {
      incoming: incomingContactReqs.map((r) => ({
        requestId: r.requestId,
        letterId: r.letterId ?? null,
        requesterName: resolveVisibleCorrespondentName({
          name: r.requesterName,
          nameVisibility: r.requesterNameVisibility,
          poBoxCode: r.requesterPoBox,
          handle: r.requesterHandle,
          hideHandle: r.requesterHideHandle,
          isMutualContact: false,
        }),
        requesterCity: r.requesterCity,
        requesterAddress:
          r.requesterHandle && !r.requesterHideHandle
            ? formatPostalEmail(r.requesterHandle)
            : r.requesterPoBox,
        createdAtMs: r.createdAt.getTime(),
      })),
      outgoing: outgoingContactReqs.map((r) => ({
        requestId: r.requestId,
        letterId: r.letterId ?? null,
        targetName: resolveVisibleCorrespondentName({
          name: r.targetName,
          nameVisibility: r.targetNameVisibility,
          poBoxCode: r.targetPoBox,
          handle: r.targetHandle,
          hideHandle: r.targetHideHandle,
          isMutualContact: false,
        }),
        targetCity: r.targetCity,
        targetAddress:
          r.targetHandle && !r.targetHideHandle
            ? formatPostalEmail(r.targetHandle)
            : r.targetPoBox,
        createdAtMs: r.createdAt.getTime(),
      })),
      outgoingLetterIds: outgoingContactReqs
        .map((r) => r.letterId)
        .filter((id): id is string => Boolean(id)),
    };

    const peerUserIds = Array.from(
      new Set(
        [...incomingContactStatsRows, ...outgoingContactStatsRows]
          .map((r) => r.peerUserId)
          .filter((id): id is string => Boolean(id))
      )
    );
    const contactStats: Record<
      string,
      { sentCount: number; receivedCount: number; lastAtMs: number }
    > = {};
    if (peerUserIds.length > 0 && contactRows.length > 0) {
      const peerUsers = await db
        .select({
          id: users.id,
          poBoxCode: users.poBoxCode,
          handle: users.handle,
        })
        .from(users)
        .where(inArray(users.id, peerUserIds));

      const statsByPeerId = new Map<
        string,
        { sentCount: number; receivedCount: number; lastAtMs: number }
      >();
      const parseAggMs = (raw: Date | string | null): number => {
        if (!raw) return 0;
        const ms = raw instanceof Date ? raw.getTime() : new Date(raw).getTime();
        return Number.isFinite(ms) ? ms : 0;
      };
      for (const row of incomingContactStatsRows) {
        if (!row.peerUserId) continue;
        const entry = statsByPeerId.get(row.peerUserId) ?? {
          sentCount: 0,
          receivedCount: 0,
          lastAtMs: 0,
        };
        entry.receivedCount += Number(row.cnt) || 0;
        entry.lastAtMs = Math.max(entry.lastAtMs, parseAggMs(row.lastAt));
        statsByPeerId.set(row.peerUserId, entry);
      }
      for (const row of outgoingContactStatsRows) {
        if (!row.peerUserId) continue;
        const entry = statsByPeerId.get(row.peerUserId) ?? {
          sentCount: 0,
          receivedCount: 0,
          lastAtMs: 0,
        };
        entry.sentCount += Number(row.cnt) || 0;
        entry.lastAtMs = Math.max(entry.lastAtMs, parseAggMs(row.lastAt));
        statsByPeerId.set(row.peerUserId, entry);
      }
      for (const peer of peerUsers) {
        const entry = statsByPeerId.get(peer.id);
        if (!entry) continue;
        if (peer.poBoxCode) {
          contactStats[peer.poBoxCode.trim().toLowerCase()] = entry;
        }
        if (peer.handle) {
          contactStats[formatPostalEmail(peer.handle).trim().toLowerCase()] = entry;
        }
      }
    }
    payload.contactStats = contactStats;
  }

  if (includeLive) {
    const mergedLetterMap = new Map<string, (typeof receivedLetterRows)[number]>();
    for (const row of receivedLetterRows) {
      mergedLetterMap.set(row.letterId, row);
    }
    for (const row of sentLetterRows) {
      if (!mergedLetterMap.has(row.letterId)) {
        mergedLetterMap.set(row.letterId, row);
      }
    }
    const mergedList = Array.from(mergedLetterMap.values())
      .sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime());
    const hasMoreLetters = mergedList.length > pageSize;
    const letterRows = mergedList.slice(0, pageSize);
    const nextBeforeSentAt =
      hasMoreLetters && letterRows.length > 0
        ? letterRows[letterRows.length - 1].sentAt.getTime()
        : null;

    const counterRow = counterRows[0];
    if (counterRow) {
      payload.counters = counterRow;
    }

    const incomingSenderIds = Array.from(
      new Set(
        letterRows
          .filter(
            (row) =>
              row.recipientUserId === userId &&
              row.senderType === 'USER' &&
              Boolean(row.senderUserId) &&
              row.senderUserId !== userId
          )
          .map((row) => row.senderUserId as string)
      )
    );

    const senderRows =
      incomingSenderIds.length > 0
        ? await db
            .select({
              id: users.id,
              poBoxCode: users.poBoxCode,
              handle: users.handle,
            })
            .from(users)
            .where(inArray(users.id, incomingSenderIds))
        : [];

    const senderDirectory = new Map<string, { poBoxCode: string; handle: string | null }>();
    for (const s of senderRows) {
      senderDirectory.set(s.id, { poBoxCode: s.poBoxCode, handle: s.handle });
    }

    const savedPoBoxes = new Set(
      contactRows
        .map((c) => c.poBoxCode?.trim().toUpperCase())
        .filter((v): v is string => Boolean(v))
    );
    const savedPostalEmails = new Set(
      contactRows
        .map((c) => c.postalAddress?.trim().toLowerCase())
        .filter((v): v is string => Boolean(v))
    );
    const pendingOutgoingTargets = new Set(outgoingContactReqs.map((r) => r.targetUserId));

    const resolveSenderContactStatus = (row: (typeof letterRows)[number]): ContactStatus => {
      if (
        row.recipientUserId !== userId ||
        row.senderType !== 'USER' ||
        !row.senderUserId ||
        row.senderUserId === userId
      ) {
        return 'none';
      }
      const sender = senderDirectory.get(row.senderUserId);
      if (sender) {
        const senderPoBox = sender.poBoxCode?.trim().toUpperCase();
        const senderEmail = sender.handle ? formatPostalEmail(sender.handle).toLowerCase() : null;
        if (
          (senderPoBox && savedPoBoxes.has(senderPoBox)) ||
          (senderEmail && savedPostalEmails.has(senderEmail))
        ) {
          return 'connected';
        }
      }
      if (pendingOutgoingTargets.has(row.senderUserId)) {
        return 'pending';
      }
      return 'can_request';
    };

    payload.letters = letterRows.map((row) => {
      const isIncomingInTransit =
        row.recipientUserId === userId &&
        row.senderUserId !== userId &&
        row.arrivesAt.getTime() > nowMs &&
        (row.deliveryState === 'QUEUED' || row.deliveryState === 'IN_TRANSIT');
      const maskedRow = isIncomingInTransit
        ? {
            ...row,
            salutation: null,
            bodyText: null,
            closing: null,
          }
        : row;
      return sanitizeLetterForClient({
        ...maskedRow,
        senderContactStatus: resolveSenderContactStatus(row),
      });
    });
    payload.hasMoreLetters = hasMoreLetters;
    payload.nextBeforeSentAt = nextBeforeSentAt;
    payload.notifications = notifRows.map((r) => ({
      id: r.id,
      letterId: r.letterId ?? '',
      title: r.title,
      message: r.message,
      createdAtMs: r.createdAt.getTime(),
      read: r.isRead,
    }));
  }

  return payload;
}

async function buildGuestSyncPayload(
  guestDeskId: string,
  pageSize: number,
  beforeSentAt?: Date
): Promise<Record<string, unknown>> {
  const nowMs = Date.now();
  const recalledCutoff = new Date(nowMs - RECALLED_RETENTION_MS);

  const selectColumns = {
    ...clientLetterColumns,
    hasReplyCoupon: sql<boolean>`${letters.senderGuestDeskId} IS NOT NULL OR ${letters.anonReplyTokenHash} IS NOT NULL OR (${letters.isAnonymous} = true AND ${letters.senderUserId} IS NOT NULL)`,
    canRequestContact: sql<boolean>`false`,
  };

  const [receivedRows, sentRows] = await Promise.all([
    db
      .select(selectColumns)
      .from(letters)
      .where(
        and(
          eq(letters.recipientGuestDeskId, guestDeskId),
          sql`${letters.deliveryState} NOT IN ('RECALLED', 'QUARANTINED')`,
          ...(beforeSentAt ? [lt(letters.sentAt, beforeSentAt)] : [])
        )
      )
      .orderBy(desc(letters.sentAt))
      .limit(pageSize + 1),
    db
      .select(selectColumns)
      .from(letters)
      .where(
        and(
          eq(letters.senderGuestDeskId, guestDeskId),
          or(
            ne(letters.deliveryState, 'RECALLED'),
            sql`${letters.sentAt} >= ${recalledCutoff}`
          ),
          ...(beforeSentAt ? [lt(letters.sentAt, beforeSentAt)] : [])
        )
      )
      .orderBy(desc(letters.sentAt))
      .limit(pageSize + 1),
  ]);

  const merged = new Map<string, (typeof receivedRows)[number]>();
  for (const row of receivedRows) merged.set(row.letterId, row);
  for (const row of sentRows) {
    if (!merged.has(row.letterId)) merged.set(row.letterId, row);
  }
  const mergedList = Array.from(merged.values())
    .sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime());
  const hasMoreLetters = mergedList.length > pageSize;
  const letterRows = mergedList.slice(0, pageSize);
  const nextBeforeSentAt =
    hasMoreLetters && letterRows.length > 0
      ? letterRows[letterRows.length - 1].sentAt.getTime()
      : null;

  const replySenderIds = Array.from(
    new Set(
      letterRows
        .filter(
          (row) =>
            row.recipientGuestDeskId === guestDeskId &&
            !row.isAnonymous &&
            row.senderType === 'USER' &&
            Boolean(row.senderUserId)
        )
        .map((row) => row.senderUserId as string)
    )
  );
  const senderAddressById = new Map<string, string>();
  if (replySenderIds.length > 0) {
    const senderUsers = await db
      .select({
        id: users.id,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
        hideHandle: users.hideHandle,
      })
      .from(users)
      .where(inArray(users.id, replySenderIds));
    for (const u of senderUsers) {
      const addr = !u.hideHandle && u.handle ? formatPostalEmail(u.handle) : u.poBoxCode;
      if (addr) senderAddressById.set(u.id, addr);
    }
  }

  return {
    actorScope: 'GUEST',
    guestDeskId,
    scope: 'live',
    hasMoreLetters,
    nextBeforeSentAt,
    letters: letterRows.map((row) => {
      const isIncoming = row.recipientGuestDeskId === guestDeskId;
      const inTransit = row.arrivesAt.getTime() > nowMs;
      const resolvedAddr =
        isIncoming && !row.isAnonymous && row.senderUserId
          ? (senderAddressById.get(row.senderUserId) ?? row.senderPostalAddress)
          : row.senderPostalAddress;
      const masked =
        isIncoming && inTransit
          ? {
              ...row,
              senderPostalAddress: resolvedAddr,
              salutation: null,
              bodyText: null,
              closing: null,
            }
          : {
              ...row,
              senderPostalAddress: resolvedAddr,
            };
      return sanitizeLetterForClient({
        ...masked,
        senderContactStatus: 'none' as ContactStatus,
      });
    }),
  };
}

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const actor = await resolvePostalActor(request);
    if (actor.scope === 'UNINITIALIZED_GUEST') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const scope = parseSyncScope(request.nextUrl.searchParams.get('scope'));
    const rawBefore = Number(request.nextUrl.searchParams.get('beforeSentAt'));
    const beforeSentAt =
      Number.isFinite(rawBefore) && rawBefore > 0 ? new Date(rawBefore) : undefined;
    const rawLimit = Number(request.nextUrl.searchParams.get('limit'));
    const pageSize =
      Number.isFinite(rawLimit) && rawLimit > 0
        ? Math.min(Math.max(MIN_SYNC_PAGE_SIZE, Math.floor(rawLimit)), MAX_SYNC_PAGE_SIZE)
        : DEFAULT_SYNC_PAGE_SIZE;
    const actorKey = actor.scope === 'ACCOUNT' ? `usr:${actor.userId}` : `gst:${actor.guestDeskId}`;
    const rl = await checkRateLimit(`rl:sync:${actorKey}`, 60, 1);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many sync requests.' }, { status: 429 });
    }

    const inFlightKey = `${actorKey}:${actor.scope === 'GUEST' ? 'live' : scope}:${pageSize}:${beforeSentAt ? beforeSentAt.getTime() : 'head'}`;
    const inFlight = (globalSyncState.syncInFlight ??= new Map());
    let pending = inFlight.get(inFlightKey);
    if (!pending) {
      pending = (
        actor.scope === 'ACCOUNT'
          ? buildSyncPayload(actor.userId, actor.email, scope, pageSize, beforeSentAt).then((p) => ({
              actorScope: 'ACCOUNT',
              ...p,
            }))
          : buildGuestSyncPayload(actor.guestDeskId, pageSize, beforeSentAt)
      ).finally(() => {
        if (inFlight.get(inFlightKey) === pending) {
          inFlight.delete(inFlightKey);
        }
      });
      inFlight.set(inFlightKey, pending);
    }

    const payload = await pending;
    const stableSerialized = JSON.stringify(payload);
    const etag = `W/"${crypto.createHash('sha256').update(stableSerialized).digest('base64url').slice(0, 24)}"`;
    const serverNowMs = Date.now();
    const ifNoneMatch = request.headers.get('if-none-match');
    const matchedEtag =
      Boolean(ifNoneMatch) &&
      ifNoneMatch!
        .split(',')
        .some((token) => token.trim() === etag || token.trim() === '*');
    if (matchedEtag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          'Cache-Control': 'private, no-cache',
          'X-Server-Now-Ms': String(serverNowMs),
        },
      });
    }

    const serialized = JSON.stringify({ serverNowMs, ...payload });
    return new NextResponse(serialized, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        ETag: etag,
        'Cache-Control': 'private, no-cache',
        'X-Server-Now-Ms': String(serverNowMs),
      },
    });
  });
}
