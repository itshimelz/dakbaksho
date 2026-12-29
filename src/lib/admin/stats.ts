import { desc, eq, sql } from 'drizzle-orm';
import { checkDbHealth, db, withDbSession } from '@/db';
import {
  contactRequests,
  contacts,
  letters,
  outboxEvents,
  pushSubscriptions,
  sessions,
  userBlockedSenders,
  userMailboxCounters,
  users,
} from '@/db/schema';
import { getConfiguredAdminCount } from './rbac';

export interface AdminDailyPoint {
  date: string;
  lettersSent: number;
  newUsers: number;
  anonymousLetters: number;
  encryptedLetters: number;
}

export interface AdminHourlyPoint {
  isoHour: string;
  hourLabel: string;
  lettersSent: number;
  newUsers: number;
}

export interface AdminCarrierStat {
  carrierMode: string;
  count: number;
  avgHours: number;
  avgDistanceKm: number;
}

export interface AdminCityStat {
  citySlug: string;
  userCount: number;
}

export interface AdminRecentUser {
  id: string;
  name: string;
  poBoxCode: string;
  handle: string | null;
  homeCitySlug: string;
  e2eeEnabled: boolean;
  status: string;
  createdAt: string;
  sentCount: number;
  receivedCount: number;
}

export interface AdminOverviewStats {
  generatedAt: string;
  cacheAgeMs: number;
  windowDays: number;
  users: {
    total: number;
    new24h: number;
    new7d: number;
    new30d: number;
    activeSessions: number;
    activeUsers24h: number;
    activeUsers7d: number;
    verifiedEmail: number;
    withHandle: number;
    e2eeEnabled: number;
  };
  mail: {
    totalLetters: number;
    sent24h: number;
    sent7d: number;
    inTransit: number;
    overdueInTransit: number;
    waitingPickup: number;
    opened: number;
    archived: number;
    pendingClaim: number;
    quarantined: number;
    recalled: number;
    replyLetters: number;
    anonymousLetters: number;
    encryptedLetters: number;
    totalDistanceKm: number;
    avgDistanceKm: number;
    avgTransitHours: number;
    avgWordCount: number;
  };
  engagement: {
    dauWauStickinessPct: number;
    deliveryCompletionPct: number;
    replyRatePct: number;
    contactAcceptRatePct: number;
    e2eeUserAdoptionPct: number;
    handleClaimRatePct: number;
  };
  social: {
    totalContacts: number;
    pendingContactRequests: number;
    acceptedContactRequests: number;
    declinedContactRequests: number;
    blockedPairs: number;
    pushSubscriptions: number;
  };
  dailyActivity: AdminDailyPoint[];
  hourlyPulse: AdminHourlyPoint[];
  carriers: AdminCarrierStat[];
  topCities: AdminCityStat[];
  recentUsers: AdminRecentUser[];
  system: {
    dbOk: boolean;
    dbLatencyMs: number;
    unprocessedOutbox: number;
    configuredAdmins: number;
  };
}

const WINDOW_DAYS = 14;
const PULSE_HOURS = 24;
const OVERVIEW_CACHE_TTL_MS = 15_000;

const globalOverviewState = globalThis as unknown as {
  overviewCache?: { data: AdminOverviewStats; fetchedAtMs: number };
  overviewInFlight?: Promise<AdminOverviewStats>;
};

function roundPct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

function buildDateSpine(days: number): string[] {
  const result: string[] = [];
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(todayUtc.getTime() - i * 24 * 60 * 60 * 1000);
    result.push(d.toISOString().slice(0, 10));
  }
  return result;
}

function buildHourSpine(hours: number): Array<{ isoHour: string; hourLabel: string }> {
  const result: Array<{ isoHour: string; hourLabel: string }> = [];
  const currentUtcHour = new Date();
  currentUtcHour.setUTCMinutes(0, 0, 0);
  for (let i = hours - 1; i >= 0; i--) {
    const d = new Date(currentUtcHour.getTime() - i * 60 * 60 * 1000);
    const isoHour = d.toISOString().slice(0, 13);
    const hourLabel = `${isoHour.slice(11, 13)}:00`;
    result.push({ isoHour, hourLabel });
  }
  return result;
}

async function computeAdminOverviewStats(): Promise<AdminOverviewStats> {
  return withDbSession(async () => {
    const [
      userSummaryRows,
      sessionSummaryRows,
      activeUserRows,
      letterSummaryRows,
      socialSummaryRows,
      dailyLetterRows,
      dailyUserRows,
      hourlyLetterRows,
      hourlyUserRows,
      carrierRows,
      topCityRows,
      recentUserRows,
      dbHealth,
    ] = await Promise.all([
      db
        .select({
          total: sql<number>`COUNT(*)::int`,
          new24h: sql<number>`COUNT(*) FILTER (WHERE ${users.createdAt} >= NOW() - INTERVAL '24 hours')::int`,
          new7d: sql<number>`COUNT(*) FILTER (WHERE ${users.createdAt} >= NOW() - INTERVAL '7 days')::int`,
          new30d: sql<number>`COUNT(*) FILTER (WHERE ${users.createdAt} >= NOW() - INTERVAL '30 days')::int`,
          verifiedEmail: sql<number>`COUNT(*) FILTER (WHERE ${users.emailVerified} = true)::int`,
          withHandle: sql<number>`COUNT(*) FILTER (WHERE ${users.handle} IS NOT NULL)::int`,
          e2eeEnabled: sql<number>`COUNT(*) FILTER (WHERE ${users.e2eeEnabled} = true)::int`,
        })
        .from(users),
      db
        .select({
          activeSessions: sql<number>`COUNT(*) FILTER (WHERE ${sessions.expiresAt} > NOW())::int`,
        })
        .from(sessions),
      db.execute<{ active_24h: number; active_7d: number }>(sql`
        SELECT
          (
            SELECT COUNT(DISTINCT uid)::int FROM (
              SELECT user_id AS uid FROM sessions WHERE updated_at >= NOW() - INTERVAL '24 hours'
              UNION
              SELECT sender_user_id AS uid FROM letters WHERE sender_user_id IS NOT NULL AND delivery_state NOT IN ('RECALLED', 'SHARED_LINK') AND sent_at >= NOW() - INTERVAL '24 hours'
            ) a24
          ) AS active_24h,
          (
            SELECT COUNT(DISTINCT uid)::int FROM (
              SELECT user_id AS uid FROM sessions WHERE updated_at >= NOW() - INTERVAL '7 days'
              UNION
              SELECT sender_user_id AS uid FROM letters WHERE sender_user_id IS NOT NULL AND delivery_state NOT IN ('RECALLED', 'SHARED_LINK') AND sent_at >= NOW() - INTERVAL '7 days'
            ) a7
          ) AS active_7d
      `),
      db
        .select({
          totalLetters: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} NOT IN ('RECALLED', 'SHARED_LINK'))::int`,
          sent24h: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} NOT IN ('RECALLED', 'SHARED_LINK') AND ${letters.sentAt} >= NOW() - INTERVAL '24 hours')::int`,
          sent7d: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} NOT IN ('RECALLED', 'SHARED_LINK') AND ${letters.sentAt} >= NOW() - INTERVAL '7 days')::int`,
          inTransit: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} IN ('QUEUED', 'IN_TRANSIT'))::int`,
          overdueInTransit: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} IN ('QUEUED', 'IN_TRANSIT') AND ${letters.arrivesAt} <= NOW())::int`,
          waitingPickup: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} = 'ARRIVED_AT_POSTBOX')::int`,
          opened: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} IN ('COLLECTED', 'OPENED'))::int`,
          archived: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} = 'ARCHIVED')::int`,
          pendingClaim: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} = 'PENDING_CLAIM')::int`,
          quarantined: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} = 'QUARANTINED')::int`,
          recalled: sql<number>`COUNT(*) FILTER (WHERE ${letters.deliveryState} = 'RECALLED')::int`,
          replyLetters: sql<number>`COUNT(*) FILTER (WHERE ${letters.replyToLetterId} IS NOT NULL AND ${letters.deliveryState} NOT IN ('RECALLED', 'SHARED_LINK'))::int`,
          anonymousLetters: sql<number>`COUNT(*) FILTER (WHERE ${letters.senderType} = 'ANONYMOUS' AND ${letters.deliveryState} NOT IN ('RECALLED', 'SHARED_LINK'))::int`,
          encryptedLetters: sql<number>`COUNT(*) FILTER (WHERE ${letters.encryptionVersion} > 0 AND ${letters.deliveryState} NOT IN ('RECALLED', 'SHARED_LINK'))::int`,
          totalDistanceKm: sql<number>`COALESCE(SUM(${letters.distanceKm}) FILTER (WHERE ${letters.deliveryState} NOT IN ('RECALLED', 'SHARED_LINK')), 0)::int`,
          avgDistanceKm: sql<number>`COALESCE(ROUND(AVG(${letters.distanceKm}) FILTER (WHERE ${letters.deliveryState} NOT IN ('RECALLED', 'SHARED_LINK'))), 0)::int`,
          avgTransitHours: sql<number>`COALESCE(ROUND(AVG(${letters.totalHours}) FILTER (WHERE ${letters.deliveryState} NOT IN ('RECALLED', 'SHARED_LINK'))), 0)::int`,
          avgWordCount: sql<number>`COALESCE(ROUND(AVG(${letters.wordCount}) FILTER (WHERE ${letters.wordCount} > 0 AND ${letters.deliveryState} NOT IN ('RECALLED', 'SHARED_LINK'))), 0)::int`,
        })
        .from(letters),
      Promise.all([
        db.select({ cnt: sql<number>`COUNT(*)::int` }).from(contacts),
        db
          .select({
            pending: sql<number>`COUNT(*) FILTER (WHERE ${contactRequests.status} = 'PENDING')::int`,
            accepted: sql<number>`COUNT(*) FILTER (WHERE ${contactRequests.status} = 'ACCEPTED')::int`,
            declined: sql<number>`COUNT(*) FILTER (WHERE ${contactRequests.status} = 'DECLINED')::int`,
          })
          .from(contactRequests),
        db.select({ cnt: sql<number>`COUNT(*)::int` }).from(userBlockedSenders),
        db.select({ cnt: sql<number>`COUNT(*)::int` }).from(pushSubscriptions),
        db
          .select({
            cnt: sql<number>`COUNT(*) FILTER (WHERE ${outboxEvents.processedAt} IS NULL)::int`,
          })
          .from(outboxEvents),
      ]),
      db.execute<{
        day: string;
        cnt: number;
        anon_cnt: number;
        e2ee_cnt: number;
      }>(sql`
        SELECT TO_CHAR(DATE_TRUNC('day', sent_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
               COUNT(*)::int AS cnt,
               COUNT(*) FILTER (WHERE sender_type = 'ANONYMOUS')::int AS anon_cnt,
               COUNT(*) FILTER (WHERE encryption_version > 0)::int AS e2ee_cnt
        FROM letters
        WHERE delivery_state NOT IN ('RECALLED', 'SHARED_LINK')
          AND sent_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC') - INTERVAL '13 days'
        GROUP BY 1
        ORDER BY 1 ASC
      `),
      db.execute<{ day: string; cnt: number }>(sql`
        SELECT TO_CHAR(DATE_TRUNC('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
               COUNT(*)::int AS cnt
        FROM users
        WHERE created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC') - INTERVAL '13 days'
        GROUP BY 1
        ORDER BY 1 ASC
      `),
      db.execute<{ hr: string; cnt: number }>(sql`
        SELECT TO_CHAR(DATE_TRUNC('hour', sent_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD"T"HH24') AS hr,
               COUNT(*)::int AS cnt
        FROM letters
        WHERE delivery_state NOT IN ('RECALLED', 'SHARED_LINK')
          AND sent_at >= DATE_TRUNC('hour', NOW() AT TIME ZONE 'UTC') - INTERVAL '23 hours'
        GROUP BY 1
        ORDER BY 1 ASC
      `),
      db.execute<{ hr: string; cnt: number }>(sql`
        SELECT TO_CHAR(DATE_TRUNC('hour', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD"T"HH24') AS hr,
               COUNT(*)::int AS cnt
        FROM users
        WHERE created_at >= DATE_TRUNC('hour', NOW() AT TIME ZONE 'UTC') - INTERVAL '23 hours'
        GROUP BY 1
        ORDER BY 1 ASC
      `),
      db.execute<{
        carrier_mode: string;
        cnt: number;
        avg_hours: number;
        avg_dist: number;
      }>(sql`
        SELECT
          carrier_mode,
          COUNT(*)::int AS cnt,
          COALESCE(ROUND(AVG(total_hours)), 0)::int AS avg_hours,
          COALESCE(ROUND(AVG(distance_km)), 0)::int AS avg_dist
        FROM letters
        WHERE delivery_state NOT IN ('RECALLED', 'SHARED_LINK')
        GROUP BY carrier_mode
        ORDER BY cnt DESC
        LIMIT 6
      `),
      db
        .select({
          citySlug: users.homeCitySlug,
          userCount: sql<number>`COUNT(*)::int`,
        })
        .from(users)
        .groupBy(users.homeCitySlug)
        .orderBy(desc(sql`COUNT(*)`))
        .limit(6),
      db
        .select({
          id: users.id,
          name: users.name,
          poBoxCode: users.poBoxCode,
          handle: users.handle,
          homeCitySlug: users.homeCitySlug,
          e2eeEnabled: users.e2eeEnabled,
          status: users.status,
          createdAt: users.createdAt,
          sentCount: sql<number>`COALESCE(${userMailboxCounters.sentCount}, 0)::int`,
          receivedCount: sql<number>`COALESCE(${userMailboxCounters.receivedCount}, 0)::int`,
        })
        .from(users)
        .leftJoin(userMailboxCounters, eq(users.id, userMailboxCounters.userId))
        .orderBy(desc(users.createdAt))
        .limit(8),
      checkDbHealth(),
    ]);

    const userRow = userSummaryRows[0];
    const sessionRow = sessionSummaryRows[0];
    const activeRow = activeUserRows.rows?.[0];
    const letterRow = letterSummaryRows[0];
    const [contactCountRows, reqRows, blockedRows, pushRows, outboxRows] = socialSummaryRows;

    const totalUsers = userRow?.total ?? 0;
    const activeUsers24h = Number(activeRow?.active_24h ?? 0);
    const activeUsers7d = Number(activeRow?.active_7d ?? 0);
    const totalLetters = letterRow?.totalLetters ?? 0;
    const opened = letterRow?.opened ?? 0;
    const archived = letterRow?.archived ?? 0;
    const replyLetters = letterRow?.replyLetters ?? 0;
    const acceptedReqs = reqRows[0]?.accepted ?? 0;
    const declinedReqs = reqRows[0]?.declined ?? 0;

    const lettersByDay = new Map<
      string,
      { cnt: number; anonCnt: number; e2eeCnt: number }
    >();
    for (const row of dailyLetterRows.rows ?? []) {
      lettersByDay.set(row.day, {
        cnt: Number(row.cnt) || 0,
        anonCnt: Number(row.anon_cnt) || 0,
        e2eeCnt: Number(row.e2ee_cnt) || 0,
      });
    }
    const usersByDay = new Map<string, number>();
    for (const row of dailyUserRows.rows ?? []) {
      usersByDay.set(row.day, Number(row.cnt) || 0);
    }

    const dailyActivity: AdminDailyPoint[] = buildDateSpine(WINDOW_DAYS).map((date) => {
      const l = lettersByDay.get(date);
      return {
        date,
        lettersSent: l?.cnt ?? 0,
        anonymousLetters: l?.anonCnt ?? 0,
        encryptedLetters: l?.e2eeCnt ?? 0,
        newUsers: usersByDay.get(date) ?? 0,
      };
    });

    const lettersByHour = new Map<string, number>();
    for (const row of hourlyLetterRows.rows ?? []) {
      lettersByHour.set(row.hr, Number(row.cnt) || 0);
    }
    const usersByHour = new Map<string, number>();
    for (const row of hourlyUserRows.rows ?? []) {
      usersByHour.set(row.hr, Number(row.cnt) || 0);
    }

    const hourlyPulse: AdminHourlyPoint[] = buildHourSpine(PULSE_HOURS).map((slot) => ({
      isoHour: slot.isoHour,
      hourLabel: slot.hourLabel,
      lettersSent: lettersByHour.get(slot.isoHour) ?? 0,
      newUsers: usersByHour.get(slot.isoHour) ?? 0,
    }));

    return {
      generatedAt: new Date().toISOString(),
      cacheAgeMs: 0,
      windowDays: WINDOW_DAYS,
      users: {
        total: totalUsers,
        new24h: userRow?.new24h ?? 0,
        new7d: userRow?.new7d ?? 0,
        new30d: userRow?.new30d ?? 0,
        activeSessions: sessionRow?.activeSessions ?? 0,
        activeUsers24h,
        activeUsers7d,
        verifiedEmail: userRow?.verifiedEmail ?? 0,
        withHandle: userRow?.withHandle ?? 0,
        e2eeEnabled: userRow?.e2eeEnabled ?? 0,
      },
      mail: {
        totalLetters,
        sent24h: letterRow?.sent24h ?? 0,
        sent7d: letterRow?.sent7d ?? 0,
        inTransit: letterRow?.inTransit ?? 0,
        overdueInTransit: letterRow?.overdueInTransit ?? 0,
        waitingPickup: letterRow?.waitingPickup ?? 0,
        opened,
        archived,
        pendingClaim: letterRow?.pendingClaim ?? 0,
        quarantined: letterRow?.quarantined ?? 0,
        recalled: letterRow?.recalled ?? 0,
        replyLetters,
        anonymousLetters: letterRow?.anonymousLetters ?? 0,
        encryptedLetters: letterRow?.encryptedLetters ?? 0,
        totalDistanceKm: letterRow?.totalDistanceKm ?? 0,
        avgDistanceKm: letterRow?.avgDistanceKm ?? 0,
        avgTransitHours: letterRow?.avgTransitHours ?? 0,
        avgWordCount: letterRow?.avgWordCount ?? 0,
      },
      engagement: {
        dauWauStickinessPct: roundPct(activeUsers24h, activeUsers7d),
        deliveryCompletionPct: roundPct(opened + archived, totalLetters),
        replyRatePct: roundPct(replyLetters, totalLetters),
        contactAcceptRatePct: roundPct(acceptedReqs, acceptedReqs + declinedReqs),
        e2eeUserAdoptionPct: roundPct(userRow?.e2eeEnabled ?? 0, totalUsers),
        handleClaimRatePct: roundPct(userRow?.withHandle ?? 0, totalUsers),
      },
      social: {
        totalContacts: contactCountRows[0]?.cnt ?? 0,
        pendingContactRequests: reqRows[0]?.pending ?? 0,
        acceptedContactRequests: acceptedReqs,
        declinedContactRequests: declinedReqs,
        blockedPairs: blockedRows[0]?.cnt ?? 0,
        pushSubscriptions: pushRows[0]?.cnt ?? 0,
      },
      dailyActivity,
      hourlyPulse,
      carriers: (carrierRows.rows ?? []).map((r) => ({
        carrierMode: r.carrier_mode,
        count: Number(r.cnt) || 0,
        avgHours: Number(r.avg_hours) || 0,
        avgDistanceKm: Number(r.avg_dist) || 0,
      })),
      topCities: topCityRows.map((r) => ({
        citySlug: r.citySlug,
        userCount: r.userCount,
      })),
      recentUsers: recentUserRows.map((r) => ({
        id: r.id,
        name: r.name,
        poBoxCode: r.poBoxCode,
        handle: r.handle ?? null,
        homeCitySlug: r.homeCitySlug,
        e2eeEnabled: r.e2eeEnabled,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
        sentCount: r.sentCount,
        receivedCount: r.receivedCount,
      })),
      system: {
        dbOk: dbHealth.ok,
        dbLatencyMs: dbHealth.latencyMs,
        unprocessedOutbox: outboxRows[0]?.cnt ?? 0,
        configuredAdmins: getConfiguredAdminCount(),
      },
    };
  });
}

export async function getAdminOverviewStats(options?: {
  forceFresh?: boolean;
}): Promise<AdminOverviewStats> {
  const now = Date.now();
  const cached = globalOverviewState.overviewCache;
  if (!options?.forceFresh && cached && now - cached.fetchedAtMs < OVERVIEW_CACHE_TTL_MS) {
    return {
      ...cached.data,
      cacheAgeMs: now - cached.fetchedAtMs,
    };
  }

  if (!options?.forceFresh && globalOverviewState.overviewInFlight) {
    return globalOverviewState.overviewInFlight;
  }

  const pending = computeAdminOverviewStats()
    .then((data) => {
      globalOverviewState.overviewCache = { data, fetchedAtMs: Date.now() };
      return data;
    })
    .finally(() => {
      if (globalOverviewState.overviewInFlight === pending) {
        globalOverviewState.overviewInFlight = undefined;
      }
    });

  globalOverviewState.overviewInFlight = pending;
  return pending;
}
