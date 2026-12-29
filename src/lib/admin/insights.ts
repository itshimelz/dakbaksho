import { sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import type {
  AdminActivityBucket,
  AdminCohortRow,
  AdminInsightsSnapshot,
  AdminPlatformStat,
  AdminProviderStat,
} from './insights-types';

const INSIGHTS_CACHE_TTL_MS = 20_000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const globalInsightsState = globalThis as unknown as {
  insightsCache?: { data: AdminInsightsSnapshot; fetchedAtMs: number };
  insightsInFlight?: Promise<AdminInsightsSnapshot>;
};

function roundPct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

function roundHours(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 10) / 10;
}

function formatProviderLabel(providerId: string): string {
  if (providerId === 'credential') return 'Email & Password';
  if (providerId === 'google') return 'Google OAuth';
  return providerId
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function classifyUserAgentPlatform(userAgent: string | null | undefined): {
  key: string;
  label: string;
} {
  const ua = (userAgent ?? '').trim();
  if (!ua) return { key: 'unknown', label: 'Unknown' };
  const lower = ua.toLowerCase();
  if (lower.includes('dakbaksho') || (lower.includes('android') && lower.includes('; wv)'))) {
    return { key: 'android-app', label: 'Android App' };
  }
  if (lower.includes('android')) {
    return { key: 'android-web', label: 'Android Web' };
  }
  if (lower.includes('iphone') || lower.includes('ipad') || lower.includes('ipod')) {
    return { key: 'ios', label: 'iOS Web' };
  }
  if (
    lower.includes('windows') ||
    lower.includes('macintosh') ||
    lower.includes('linux') ||
    lower.includes('cros')
  ) {
    return { key: 'desktop', label: 'Desktop' };
  }
  return { key: 'other', label: 'Other' };
}

function aggregatePlatforms(rows: Array<{ user_agent: string | null; cnt: number }>): AdminPlatformStat[] {
  const map = new Map<string, { label: string; count: number }>();
  let total = 0;
  for (const row of rows) {
    const count = Number(row.cnt) || 0;
    if (count <= 0) continue;
    total += count;
    const { key, label } = classifyUserAgentPlatform(row.user_agent);
    const existing = map.get(key);
    if (existing) {
      existing.count += count;
    } else {
      map.set(key, { label, count });
    }
  }
  return Array.from(map.entries())
    .map(([platform, info]) => ({
      platform,
      label: info.label,
      count: info.count,
      pct: roundPct(info.count, total),
    }))
    .sort((a, b) => b.count - a.count);
}

function getCurrentUtcWeekStartMs(): number {
  const now = new Date();
  const dayOffset = (now.getUTCDay() + 6) % 7;
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - dayOffset)
  );
  return start.getTime();
}

async function computeAdminInsights(): Promise<AdminInsightsSnapshot> {
  return withDbSession(async () => {
    const [
      funnelRows,
      firstLetterRows,
      guestRows,
      retentionRows,
      bucketRows,
      cohortRows,
      backlogRows,
      providerRows,
      providerUserRows,
      sessionStatsRows,
      sessionUaRows,
      pushStatsRows,
      pushUaRows,
    ] = await Promise.all([
      db.execute<{
        total_users: number;
        sent_one: number;
        recv_one: number;
        bidirectional: number;
      }>(sql`
        SELECT
          COUNT(*)::int AS total_users,
          COUNT(*) FILTER (WHERE COALESCE(c.sent_count, 0) >= 1)::int AS sent_one,
          COUNT(*) FILTER (WHERE COALESCE(c.received_count, 0) >= 1)::int AS recv_one,
          COUNT(*) FILTER (WHERE COALESCE(c.sent_count, 0) >= 1 AND COALESCE(c.received_count, 0) >= 1)::int AS bidirectional
        FROM users u
        LEFT JOIN user_mailbox_counters c ON c.user_id = u.id
      `),
      db.execute<{
        median_hours: number | string | null;
        avg_hours: number | string | null;
      }>(sql`
        WITH first_sent AS (
          SELECT
            u.id,
            EXTRACT(EPOCH FROM (MIN(l.sent_at) - u.created_at)) / 3600.0 AS hours_to_first
          FROM users u
          INNER JOIN letters l
            ON l.sender_user_id = u.id
           AND l.delivery_state NOT IN ('RECALLED', 'SHARED_LINK')
           AND l.sent_at >= u.created_at
          GROUP BY u.id, u.created_at
        )
        SELECT
          PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY hours_to_first) AS median_hours,
          AVG(hours_to_first) AS avg_hours
        FROM first_sent
      `),
      db.execute<{
        total_desks: number;
        claimed_desks: number;
        active_24h: number;
        active_7d: number;
        unclaimed_active_7d: number;
      }>(sql`
        SELECT
          COUNT(*)::int AS total_desks,
          COUNT(*) FILTER (WHERE claimed_by_user_id IS NOT NULL)::int AS claimed_desks,
          COUNT(*) FILTER (WHERE last_seen_at >= NOW() - INTERVAL '24 hours')::int AS active_24h,
          COUNT(*) FILTER (WHERE last_seen_at >= NOW() - INTERVAL '7 days')::int AS active_7d,
          COUNT(*) FILTER (WHERE claimed_by_user_id IS NULL AND last_seen_at >= NOW() - INTERVAL '7 days')::int AS unclaimed_active_7d
        FROM guest_desks
      `),
      db.execute<{
        active_24h: number;
        active_7d: number;
        active_30d: number;
        dormant_14d: number;
        dormant_30d: number;
      }>(sql`
        WITH last_act AS (
          SELECT uid, MAX(ts) AS last_ts
          FROM (
            SELECT user_id AS uid, updated_at AS ts FROM sessions
            UNION ALL
            SELECT sender_user_id AS uid, sent_at AS ts
            FROM letters
            WHERE sender_user_id IS NOT NULL AND delivery_state NOT IN ('RECALLED', 'SHARED_LINK')
          ) events
          GROUP BY uid
        )
        SELECT
          COUNT(*) FILTER (WHERE la.last_ts >= NOW() - INTERVAL '24 hours')::int AS active_24h,
          COUNT(*) FILTER (WHERE la.last_ts >= NOW() - INTERVAL '7 days')::int AS active_7d,
          COUNT(*) FILTER (WHERE la.last_ts >= NOW() - INTERVAL '30 days')::int AS active_30d,
          COUNT(*) FILTER (
            WHERE u.created_at <= NOW() - INTERVAL '14 days'
              AND (la.last_ts IS NULL OR la.last_ts < NOW() - INTERVAL '14 days')
          )::int AS dormant_14d,
          COUNT(*) FILTER (
            WHERE u.created_at <= NOW() - INTERVAL '30 days'
              AND (la.last_ts IS NULL OR la.last_ts < NOW() - INTERVAL '30 days')
          )::int AS dormant_30d
        FROM users u
        LEFT JOIN last_act la ON la.uid = u.id
      `),
      db.execute<{
        b0: number;
        b1_2: number;
        b3_10: number;
        b11: number;
      }>(sql`
        SELECT
          COUNT(*) FILTER (WHERE COALESCE(c.sent_count, 0) = 0)::int AS b0,
          COUNT(*) FILTER (WHERE COALESCE(c.sent_count, 0) BETWEEN 1 AND 2)::int AS b1_2,
          COUNT(*) FILTER (WHERE COALESCE(c.sent_count, 0) BETWEEN 3 AND 10)::int AS b3_10,
          COUNT(*) FILTER (WHERE COALESCE(c.sent_count, 0) >= 11)::int AS b11
        FROM users u
        LEFT JOIN user_mailbox_counters c ON c.user_id = u.id
      `),
      db.execute<{
        week_start: string;
        signups: number;
        active_w1: number;
        active_w2: number;
      }>(sql`
        WITH user_cohorts AS (
          SELECT
            u.id,
            DATE_TRUNC('week', u.created_at AT TIME ZONE 'UTC') AS cohort_week
          FROM users u
          WHERE u.created_at >= DATE_TRUNC('week', NOW() AT TIME ZONE 'UTC') - INTERVAL '7 weeks'
        ),
        user_activity_weeks AS (
          SELECT DISTINCT user_id AS uid, DATE_TRUNC('week', updated_at AT TIME ZONE 'UTC') AS act_week
          FROM sessions
          UNION
          SELECT DISTINCT sender_user_id AS uid, DATE_TRUNC('week', sent_at AT TIME ZONE 'UTC') AS act_week
          FROM letters
          WHERE sender_user_id IS NOT NULL AND delivery_state NOT IN ('RECALLED', 'SHARED_LINK')
        )
        SELECT
          TO_CHAR(uc.cohort_week, 'YYYY-MM-DD') AS week_start,
          COUNT(DISTINCT uc.id)::int AS signups,
          COUNT(DISTINCT CASE WHEN ua.act_week = uc.cohort_week + INTERVAL '1 week' THEN uc.id END)::int AS active_w1,
          COUNT(DISTINCT CASE WHEN ua.act_week = uc.cohort_week + INTERVAL '2 weeks' THEN uc.id END)::int AS active_w2
        FROM user_cohorts uc
        LEFT JOIN user_activity_weeks ua ON ua.uid = uc.id
        GROUP BY uc.cohort_week
        ORDER BY uc.cohort_week DESC
      `),
      db.execute<{
        total_uncollected: number;
        users_uncollected: number;
        total_unread_inbox: number;
        users_unread_inbox: number;
        total_unread_notif: number;
        users_unread_notif: number;
      }>(sql`
        SELECT
          COALESCE(SUM(uncollected_count), 0)::int AS total_uncollected,
          COUNT(*) FILTER (WHERE uncollected_count > 0)::int AS users_uncollected,
          COALESCE(SUM(unread_inbox_count), 0)::int AS total_unread_inbox,
          COUNT(*) FILTER (WHERE unread_inbox_count > 0)::int AS users_unread_inbox,
          COALESCE(SUM(unread_notif_count), 0)::int AS total_unread_notif,
          COUNT(*) FILTER (WHERE unread_notif_count > 0)::int AS users_unread_notif
        FROM user_mailbox_counters
      `),
      db.execute<{
        provider_id: string;
        accounts_cnt: number;
        users_cnt: number;
      }>(sql`
        SELECT
          provider_id,
          COUNT(*)::int AS accounts_cnt,
          COUNT(DISTINCT user_id)::int AS users_cnt
        FROM accounts
        GROUP BY provider_id
        ORDER BY users_cnt DESC, accounts_cnt DESC
      `),
      db.execute<{
        multi_provider_users: number;
        users_without_account: number;
      }>(sql`
        WITH per_user AS (
          SELECT user_id, COUNT(DISTINCT provider_id)::int AS provider_cnt
          FROM accounts
          GROUP BY user_id
        )
        SELECT
          COUNT(*) FILTER (WHERE COALESCE(pu.provider_cnt, 0) > 1)::int AS multi_provider_users,
          COUNT(*) FILTER (WHERE COALESCE(pu.provider_cnt, 0) = 0)::int AS users_without_account
        FROM users u
        LEFT JOIN per_user pu ON pu.user_id = u.id
      `),
      db.execute<{
        total_sessions: number;
        unique_users: number;
        multi_device_users: number;
      }>(sql`
        WITH active_per_user AS (
          SELECT user_id, COUNT(*)::int AS cnt
          FROM sessions
          WHERE expires_at > NOW()
          GROUP BY user_id
        )
        SELECT
          COALESCE(SUM(cnt), 0)::int AS total_sessions,
          COUNT(*)::int AS unique_users,
          COUNT(*) FILTER (WHERE cnt > 1)::int AS multi_device_users
        FROM active_per_user
      `),
      db.execute<{
        user_agent: string | null;
        cnt: number;
      }>(sql`
        SELECT user_agent, COUNT(*)::int AS cnt
        FROM sessions
        WHERE expires_at > NOW()
        GROUP BY user_agent
      `),
      db.execute<{
        total_subs: number;
        unique_users: number;
      }>(sql`
        SELECT
          COUNT(*)::int AS total_subs,
          COUNT(DISTINCT user_id)::int AS unique_users
        FROM push_subscriptions
      `),
      db.execute<{
        user_agent: string | null;
        cnt: number;
      }>(sql`
        SELECT user_agent, COUNT(*)::int AS cnt
        FROM push_subscriptions
        GROUP BY user_agent
      `),
    ]);

    const f = funnelRows.rows?.[0];
    const fl = firstLetterRows.rows?.[0];
    const g = guestRows.rows?.[0];
    const r = retentionRows.rows?.[0];
    const b = bucketRows.rows?.[0];
    const bl = backlogRows.rows?.[0];
    const pu = providerUserRows.rows?.[0];
    const ss = sessionStatsRows.rows?.[0];
    const ps = pushStatsRows.rows?.[0];

    const totalUsers = Number(f?.total_users ?? 0);
    const sentAtLeastOne = Number(f?.sent_one ?? 0);
    const receivedAtLeastOne = Number(f?.recv_one ?? 0);
    const bidirectionalUsers = Number(f?.bidirectional ?? 0);

    const totalGuestDesks = Number(g?.total_desks ?? 0);
    const claimedGuestDesks = Number(g?.claimed_desks ?? 0);

    const activeUsers24h = Number(r?.active_24h ?? 0);
    const activeUsers7d = Number(r?.active_7d ?? 0);
    const activeUsers30d = Number(r?.active_30d ?? 0);

    const activityBuckets: AdminActivityBucket[] = [
      {
        bucket: '0',
        label: '0 letters (dormant/lurker)',
        users: Number(b?.b0 ?? 0),
        pct: roundPct(Number(b?.b0 ?? 0), totalUsers),
      },
      {
        bucket: '1-2',
        label: '1–2 letters (new sender)',
        users: Number(b?.b1_2 ?? 0),
        pct: roundPct(Number(b?.b1_2 ?? 0), totalUsers),
      },
      {
        bucket: '3-10',
        label: '3–10 letters (regular)',
        users: Number(b?.b3_10 ?? 0),
        pct: roundPct(Number(b?.b3_10 ?? 0), totalUsers),
      },
      {
        bucket: '11+',
        label: '11+ letters (core)',
        users: Number(b?.b11 ?? 0),
        pct: roundPct(Number(b?.b11 ?? 0), totalUsers),
      },
    ];

    const currentWeekMs = getCurrentUtcWeekStartMs();
    const cohorts: AdminCohortRow[] = (cohortRows.rows ?? []).map((row) => {
      const signups = Number(row.signups ?? 0);
      const activeWeek1 = Number(row.active_w1 ?? 0);
      const activeWeek2 = Number(row.active_w2 ?? 0);
      const cohortMs = Date.parse(`${row.week_start}T00:00:00.000Z`);
      const hasWeek1 = Number.isFinite(cohortMs) && currentWeekMs >= cohortMs + WEEK_MS;
      const hasWeek2 = Number.isFinite(cohortMs) && currentWeekMs >= cohortMs + WEEK_MS * 2;
      return {
        weekStart: row.week_start,
        signups,
        activeWeek1,
        activeWeek2,
        week1Pct: hasWeek1 ? roundPct(activeWeek1, signups) : null,
        week2Pct: hasWeek2 ? roundPct(activeWeek2, signups) : null,
      };
    });

    const totalAccountRows = (providerRows.rows ?? []).reduce(
      (sum, row) => sum + (Number(row.accounts_cnt) || 0),
      0
    );
    const providers: AdminProviderStat[] = (providerRows.rows ?? []).map((row) => {
      const accounts = Number(row.accounts_cnt ?? 0);
      const users = Number(row.users_cnt ?? 0);
      return {
        providerId: row.provider_id,
        label: formatProviderLabel(row.provider_id),
        accounts,
        users,
        pct: roundPct(accounts, totalAccountRows),
      };
    });

    const pushUniqueUsers = Number(ps?.unique_users ?? 0);

    return {
      generatedAt: new Date().toISOString(),
      funnel: {
        totalUsers,
        sentAtLeastOne,
        sentActivationPct: roundPct(sentAtLeastOne, totalUsers),
        receivedAtLeastOne,
        receivedPct: roundPct(receivedAtLeastOne, totalUsers),
        bidirectionalUsers,
        bidirectionalPct: roundPct(bidirectionalUsers, totalUsers),
        medianHoursToFirstLetter: roundHours(fl?.median_hours),
        avgHoursToFirstLetter: roundHours(fl?.avg_hours),
        totalGuestDesks,
        claimedGuestDesks,
        guestConversionPct: roundPct(claimedGuestDesks, totalGuestDesks),
        activeGuestDesks24h: Number(g?.active_24h ?? 0),
        activeGuestDesks7d: Number(g?.active_7d ?? 0),
        unclaimedActiveGuestDesks7d: Number(g?.unclaimed_active_7d ?? 0),
      },
      retention: {
        activeUsers24h,
        activeUsers7d,
        activeUsers30d,
        dauWauPct: roundPct(activeUsers24h, activeUsers7d),
        dauMauPct: roundPct(activeUsers24h, activeUsers30d),
        wauMauPct: roundPct(activeUsers7d, activeUsers30d),
        dormant14d: Number(r?.dormant_14d ?? 0),
        dormant30d: Number(r?.dormant_30d ?? 0),
        activityBuckets,
        cohorts,
        backlog: {
          totalUncollected: Number(bl?.total_uncollected ?? 0),
          usersWithUncollected: Number(bl?.users_uncollected ?? 0),
          totalUnreadInbox: Number(bl?.total_unread_inbox ?? 0),
          usersWithUnreadInbox: Number(bl?.users_unread_inbox ?? 0),
          totalUnreadNotif: Number(bl?.total_unread_notif ?? 0),
          usersWithUnreadNotif: Number(bl?.users_unread_notif ?? 0),
        },
      },
      devices: {
        providers,
        multiProviderUsers: Number(pu?.multi_provider_users ?? 0),
        usersWithoutAccountRow: Number(pu?.users_without_account ?? 0),
        activeSessionsTotal: Number(ss?.total_sessions ?? 0),
        activeSessionUsers: Number(ss?.unique_users ?? 0),
        multiDeviceUsers: Number(ss?.multi_device_users ?? 0),
        sessionPlatforms: aggregatePlatforms(sessionUaRows.rows ?? []),
        pushSubscriptionsTotal: Number(ps?.total_subs ?? 0),
        pushUniqueUsers,
        pushReachOfTotalPct: roundPct(pushUniqueUsers, totalUsers),
        pushReachOfMauPct: roundPct(pushUniqueUsers, activeUsers30d),
        pushPlatforms: aggregatePlatforms(pushUaRows.rows ?? []),
      },
    };
  });
}

export async function getAdminInsights(options?: {
  forceFresh?: boolean;
}): Promise<AdminInsightsSnapshot> {
  const now = Date.now();
  const cached = globalInsightsState.insightsCache;
  if (!options?.forceFresh && cached && now - cached.fetchedAtMs < INSIGHTS_CACHE_TTL_MS) {
    return cached.data;
  }

  if (!options?.forceFresh && globalInsightsState.insightsInFlight) {
    return globalInsightsState.insightsInFlight;
  }

  const pending = computeAdminInsights()
    .then((data) => {
      globalInsightsState.insightsCache = { data, fetchedAtMs: Date.now() };
      return data;
    })
    .finally(() => {
      if (globalInsightsState.insightsInFlight === pending) {
        globalInsightsState.insightsInFlight = undefined;
      }
    });

  globalInsightsState.insightsInFlight = pending;
  return pending;
}
