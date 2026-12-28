import { eq, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { guestDesks, sessions, users } from '@/db/schema';

export type AdminUserStatusFilter = 'ALL' | 'ACTIVE' | 'SUSPENDED';
export type AdminUserE2eeFilter = 'ALL' | 'ENABLED' | 'STANDARD';
export type AdminUserVerifiedFilter = 'ALL' | 'VERIFIED' | 'UNVERIFIED';
export type AdminUserSort = 'newest' | 'active' | 'sent' | 'received' | 'blocked';

export interface AdminUserRecord {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  poBoxCode: string;
  handle: string | null;
  homeCitySlug: string;
  receivingPolicy: string;
  allowAnonymousMail: boolean;
  e2eeEnabled: boolean;
  status: string;
  sentCount: number;
  receivedCount: number;
  inTransitCount: number;
  keepsakeCount: number;
  activeSessions: number;
  blockedByCount: number;
  aliasCount: number;
  lastActiveAt: string | null;
  createdAt: string;
}

export interface AdminUsersSummary {
  totalUsers: number;
  verifiedUsers: number;
  e2eeUsers: number;
  suspendedUsers: number;
  activeGuestDesks: number;
}

export interface ListAdminUsersResult {
  users: AdminUserRecord[];
  total: number;
  limit: number;
  offset: number;
  summary: AdminUsersSummary;
}

export interface ListAdminUsersOptions {
  search?: string;
  status?: AdminUserStatusFilter;
  e2ee?: AdminUserE2eeFilter;
  verified?: AdminUserVerifiedFilter;
  sort?: AdminUserSort;
  limit?: number;
  offset?: number;
  maskEmails?: boolean;
}

export function maskEmailForDisplay(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return '***';
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export async function listAdminUsers(
  options: ListAdminUsersOptions = {}
): Promise<ListAdminUsersResult> {
  const limit = Math.min(100, Math.max(1, Math.floor(options.limit ?? 25)));
  const offset = Math.max(0, Math.floor(options.offset ?? 0));
  const search = (options.search ?? '').trim();
  const status = options.status ?? 'ALL';
  const e2ee = options.e2ee ?? 'ALL';
  const verified = options.verified ?? 'ALL';
  const sort = options.sort ?? 'newest';

  return withDbSession(async () => {
    const conditions = [sql`TRUE`];

    if (status === 'ACTIVE') {
      conditions.push(sql`u.status = 'ACTIVE'`);
    } else if (status === 'SUSPENDED') {
      conditions.push(sql`u.status <> 'ACTIVE'`);
    }

    if (e2ee === 'ENABLED') {
      conditions.push(sql`u.e2ee_enabled = TRUE`);
    } else if (e2ee === 'STANDARD') {
      conditions.push(sql`u.e2ee_enabled = FALSE`);
    }

    if (verified === 'VERIFIED') {
      conditions.push(sql`u.email_verified = TRUE`);
    } else if (verified === 'UNVERIFIED') {
      conditions.push(sql`u.email_verified = FALSE`);
    }

    if (search.length > 0) {
      const pattern = `%${search.replace(/[%_\\]/g, '\\$&')}%`;
      conditions.push(
        sql`(u.name ILIKE ${pattern} ESCAPE '\\' OR u.email ILIKE ${pattern} ESCAPE '\\' OR u.po_box_code ILIKE ${pattern} ESCAPE '\\' OR COALESCE(u.handle, '') ILIKE ${pattern} ESCAPE '\\')`
      );
    }

    const whereClause = sql.join(conditions, sql` AND `);

    const orderByClause =
      sort === 'active'
        ? sql`last_active_at DESC NULLS LAST, u.created_at DESC`
        : sort === 'sent'
          ? sql`COALESCE(c.sent_count, 0) DESC, u.created_at DESC`
          : sort === 'received'
            ? sql`COALESCE(c.received_count, 0) DESC, u.created_at DESC`
            : sort === 'blocked'
              ? sql`blocked_by_count DESC, u.created_at DESC`
              : sql`u.created_at DESC`;

    const [summaryRows, guestRows, countRows, dataRows] = await Promise.all([
      db.execute<{
        total_users: number;
        verified_users: number;
        e2ee_users: number;
        suspended_users: number;
      }>(sql`
        SELECT
          COUNT(*)::int AS total_users,
          COUNT(*) FILTER (WHERE email_verified = TRUE)::int AS verified_users,
          COUNT(*) FILTER (WHERE e2ee_enabled = TRUE)::int AS e2ee_users,
          COUNT(*) FILTER (WHERE status <> 'ACTIVE')::int AS suspended_users
        FROM users
      `),
      db
        .select({
          cnt: sql<number>`COUNT(*) FILTER (WHERE ${guestDesks.claimedByUserId} IS NULL)::int`,
        })
        .from(guestDesks),
      db.execute<{ cnt: number }>(sql`
        SELECT COUNT(*)::int AS cnt
        FROM users u
        WHERE ${whereClause}
      `),
      db.execute<{
        id: string;
        name: string;
        email: string;
        email_verified: boolean;
        po_box_code: string;
        handle: string | null;
        home_city_slug: string;
        receiving_policy: string;
        allow_anonymous_mail: boolean;
        e2ee_enabled: boolean;
        status: string;
        sent_count: number;
        received_count: number;
        in_transit_count: number;
        keepsake_count: number;
        active_sessions: number;
        blocked_by_count: number;
        alias_count: number;
        last_active_at: string | Date | null;
        created_at: string | Date;
      }>(sql`
        SELECT
          u.id,
          u.name,
          u.email,
          u.email_verified,
          u.po_box_code,
          u.handle,
          u.home_city_slug,
          u.receiving_policy,
          u.allow_anonymous_mail,
          u.e2ee_enabled,
          u.status,
          COALESCE(c.sent_count, 0)::int AS sent_count,
          COALESCE(c.received_count, 0)::int AS received_count,
          COALESCE(c.in_transit_count, 0)::int AS in_transit_count,
          COALESCE(c.keepsake_count, 0)::int AS keepsake_count,
          COALESCE((
            SELECT COUNT(*)::int
            FROM sessions s
            WHERE s.user_id = u.id AND s.expires_at > NOW()
          ), 0)::int AS active_sessions,
          COALESCE((
            SELECT COUNT(*)::int
            FROM user_blocked_senders b
            WHERE b.blocked_user_id = u.id
          ), 0)::int AS blocked_by_count,
          COALESCE((
            SELECT COUNT(*)::int
            FROM user_po_box_aliases a
            WHERE a.user_id = u.id
          ), 0)::int AS alias_count,
          (
            SELECT MAX(s.updated_at)
            FROM sessions s
            WHERE s.user_id = u.id
          ) AS last_active_at,
          u.created_at
        FROM users u
        LEFT JOIN user_mailbox_counters c ON c.user_id = u.id
        WHERE ${whereClause}
        ORDER BY ${orderByClause}
        LIMIT ${limit}
        OFFSET ${offset}
      `),
    ]);

    const summaryRow = summaryRows.rows?.[0];
    const records: AdminUserRecord[] = (dataRows.rows ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      email: options.maskEmails ? maskEmailForDisplay(row.email) : row.email,
      emailVerified: Boolean(row.email_verified),
      poBoxCode: row.po_box_code,
      handle: row.handle,
      homeCitySlug: row.home_city_slug,
      receivingPolicy: row.receiving_policy,
      allowAnonymousMail: Boolean(row.allow_anonymous_mail),
      e2eeEnabled: Boolean(row.e2ee_enabled),
      status: row.status,
      sentCount: Number(row.sent_count) || 0,
      receivedCount: Number(row.received_count) || 0,
      inTransitCount: Number(row.in_transit_count) || 0,
      keepsakeCount: Number(row.keepsake_count) || 0,
      activeSessions: Number(row.active_sessions) || 0,
      blockedByCount: Number(row.blocked_by_count) || 0,
      aliasCount: Number(row.alias_count) || 0,
      lastActiveAt:
        row.last_active_at instanceof Date
          ? row.last_active_at.toISOString()
          : row.last_active_at ?? null,
      createdAt:
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    }));

    return {
      users: records,
      total: Number(countRows.rows?.[0]?.cnt ?? 0),
      limit,
      offset,
      summary: {
        totalUsers: Number(summaryRow?.total_users ?? 0),
        verifiedUsers: Number(summaryRow?.verified_users ?? 0),
        e2eeUsers: Number(summaryRow?.e2ee_users ?? 0),
        suspendedUsers: Number(summaryRow?.suspended_users ?? 0),
        activeGuestDesks: guestRows[0]?.cnt ?? 0,
      },
    };
  });
}

export async function findAdminTargetUser(
  userId: string
): Promise<{ id: string; email: string; name: string; status: string } | null> {
  return withDbSession(async () => {
    const [row] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        status: users.status,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return row ?? null;
  });
}

export async function revokeUserSessions(userId: string): Promise<{ revokedCount: number }> {
  return withDbSession(async () => {
    const deleted = await db
      .delete(sessions)
      .where(eq(sessions.userId, userId))
      .returning({ id: sessions.id });
    return { revokedCount: deleted.length };
  });
}

export async function setUserAccountStatus(
  userId: string,
  status: 'ACTIVE' | 'SUSPENDED'
): Promise<{ status: string; revokedCount: number } | null> {
  return withDbSession(async () => {
    const [updated] = await db
      .update(users)
      .set({
        status,
        version: sql`${users.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning({ status: users.status });

    if (!updated) return null;

    let revokedCount = 0;
    if (status === 'SUSPENDED') {
      const deleted = await db
        .delete(sessions)
        .where(eq(sessions.userId, userId))
        .returning({ id: sessions.id });
      revokedCount = deleted.length;
    }

    return { status: updated.status, revokedCount };
  });
}
