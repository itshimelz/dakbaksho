import { inArray, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { notifications, pushSubscriptions, userMailboxCounters } from '@/db/schema';
import { recordAdminAuditLog } from '@/lib/admin/audit';
import type { AdminPrincipal } from '@/lib/admin/rbac';
import { isFcmConfigured } from '@/lib/security/fcm-push';
import {
  hasVapidKeys,
  isWebPushConfigured,
  sendWebPushNotification,
} from '@/lib/security/web-push';

export type BroadcastAudience =
  | 'self'
  | 'all'
  | 'active_7d'
  | 'active_30d'
  | 'android'
  | 'web';

export type BroadcastCategory = 'event' | 'update' | 'congratulations' | 'general';

export interface BroadcastAudienceOption {
  id: BroadcastAudience;
  label: string;
  description: string;
  subscriptions: number;
  uniqueUsers: number;
}

export interface BroadcastHistoryRow {
  id: string;
  createdAt: string;
  actorEmail: string;
  title: string;
  body: string;
  category: BroadcastCategory;
  audience: BroadcastAudience;
  url: string;
  sent: number;
  failed: number;
  expiredPruned: number;
  totalTargets: number;
  uniqueUsers: number;
}

export interface AdminBroadcastSnapshot {
  generatedAt: string;
  pushConfigured: boolean;
  vapidConfigured: boolean;
  fcmConfigured: boolean;
  audiences: BroadcastAudienceOption[];
  recentBroadcasts: BroadcastHistoryRow[];
}

export interface SendBroadcastInput {
  actor: AdminPrincipal;
  title: string;
  body: string;
  category: BroadcastCategory;
  audience: BroadcastAudience;
  url: string;
}

export interface SendBroadcastResult {
  sent: number;
  failed: number;
  expiredPruned: number;
  totalTargets: number;
  uniqueUsers: number;
}

const VALID_AUDIENCES = new Set<BroadcastAudience>([
  'self',
  'all',
  'active_7d',
  'active_30d',
  'android',
  'web',
]);

const VALID_CATEGORIES = new Set<BroadcastCategory>([
  'event',
  'update',
  'congratulations',
  'general',
]);

export function parseBroadcastAudience(raw: unknown): BroadcastAudience | null {
  if (typeof raw !== 'string') return null;
  const v = raw.trim() as BroadcastAudience;
  return VALID_AUDIENCES.has(v) ? v : null;
}

export function parseBroadcastCategory(raw: unknown): BroadcastCategory {
  if (typeof raw === 'string' && VALID_CATEGORIES.has(raw.trim() as BroadcastCategory)) {
    return raw.trim() as BroadcastCategory;
  }
  return 'general';
}

export function normalizeBroadcastUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return '/';
  }
  return trimmed.slice(0, 200);
}

export async function getAdminBroadcastSnapshot(
  actorUserId: string
): Promise<AdminBroadcastSnapshot> {
  return withDbSession(async () => {
    const [countsRows, auditRows] = await Promise.all([
      db.execute<{
        all_subs: number;
        all_users: number;
        active7_subs: number;
        active7_users: number;
        active30_subs: number;
        active30_users: number;
        android_subs: number;
        android_users: number;
        web_subs: number;
        web_users: number;
        self_subs: number;
        self_users: number;
      }>(sql`
        SELECT
          COUNT(*)::int AS all_subs,
          COUNT(DISTINCT ps.user_id)::int AS all_users,
          COUNT(*) FILTER (
            WHERE EXISTS (
              SELECT 1 FROM sessions s
              WHERE s.user_id = ps.user_id AND s.updated_at >= NOW() - INTERVAL '7 days'
            )
          )::int AS active7_subs,
          COUNT(DISTINCT ps.user_id) FILTER (
            WHERE EXISTS (
              SELECT 1 FROM sessions s
              WHERE s.user_id = ps.user_id AND s.updated_at >= NOW() - INTERVAL '7 days'
            )
          )::int AS active7_users,
          COUNT(*) FILTER (
            WHERE EXISTS (
              SELECT 1 FROM sessions s
              WHERE s.user_id = ps.user_id AND s.updated_at >= NOW() - INTERVAL '30 days'
            )
          )::int AS active30_subs,
          COUNT(DISTINCT ps.user_id) FILTER (
            WHERE EXISTS (
              SELECT 1 FROM sessions s
              WHERE s.user_id = ps.user_id AND s.updated_at >= NOW() - INTERVAL '30 days'
            )
          )::int AS active30_users,
          COUNT(*) FILTER (WHERE ps.endpoint LIKE 'fcm:%')::int AS android_subs,
          COUNT(DISTINCT ps.user_id) FILTER (WHERE ps.endpoint LIKE 'fcm:%')::int AS android_users,
          COUNT(*) FILTER (WHERE ps.endpoint NOT LIKE 'fcm:%')::int AS web_subs,
          COUNT(DISTINCT ps.user_id) FILTER (WHERE ps.endpoint NOT LIKE 'fcm:%')::int AS web_users,
          COUNT(*) FILTER (WHERE ps.user_id = ${actorUserId})::int AS self_subs,
          COUNT(DISTINCT ps.user_id) FILTER (WHERE ps.user_id = ${actorUserId})::int AS self_users
        FROM push_subscriptions ps
      `),
      db.execute<{
        audit_id: string;
        created_at: string | Date;
        actor_email: string;
        metadata: Record<string, unknown> | null;
      }>(sql`
        SELECT audit_id, created_at, actor_email, metadata
        FROM admin_audit_logs
        WHERE action = 'push_broadcast_sent'
        ORDER BY created_at DESC
        LIMIT 15
      `),
    ]);

    const c = countsRows.rows?.[0];
    const audiences: BroadcastAudienceOption[] = [
      {
        id: 'self',
        label: 'My Devices (Test Only)',
        description: 'Send only to your own subscribed browser or Android app.',
        subscriptions: Number(c?.self_subs ?? 0),
        uniqueUsers: Number(c?.self_users ?? 0),
      },
      {
        id: 'all',
        label: 'All Subscribed Users',
        description: 'Every user with an active web or Android push subscription.',
        subscriptions: Number(c?.all_subs ?? 0),
        uniqueUsers: Number(c?.all_users ?? 0),
      },
      {
        id: 'active_7d',
        label: 'Active Users (Last 7 Days)',
        description: 'Subscribed users who opened Dakbaksho in the past 7 days.',
        subscriptions: Number(c?.active7_subs ?? 0),
        uniqueUsers: Number(c?.active7_users ?? 0),
      },
      {
        id: 'active_30d',
        label: 'Active Users (Last 30 Days)',
        description: 'Subscribed users active within the past 30 days.',
        subscriptions: Number(c?.active30_subs ?? 0),
        uniqueUsers: Number(c?.active30_users ?? 0),
      },
      {
        id: 'android',
        label: 'Android App Subscribers',
        description: 'Users registered via Firebase Cloud Messaging on Android.',
        subscriptions: Number(c?.android_subs ?? 0),
        uniqueUsers: Number(c?.android_users ?? 0),
      },
      {
        id: 'web',
        label: 'Web Push Subscribers',
        description: 'Users subscribed via desktop or mobile web browsers.',
        subscriptions: Number(c?.web_subs ?? 0),
        uniqueUsers: Number(c?.web_users ?? 0),
      },
    ];

    const recentBroadcasts: BroadcastHistoryRow[] = (auditRows.rows ?? []).map((row) => {
      const meta = (row.metadata ?? {}) as Record<string, unknown>;
      const createdAt =
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at);
      return {
        id: String(row.audit_id),
        createdAt,
        actorEmail: row.actor_email,
        title: typeof meta.title === 'string' ? meta.title : 'Announcement',
        body: typeof meta.body === 'string' ? meta.body : '',
        category: parseBroadcastCategory(meta.category),
        audience: parseBroadcastAudience(meta.audience) ?? 'all',
        url: normalizeBroadcastUrl(meta.url),
        sent: Number(meta.sent ?? 0),
        failed: Number(meta.failed ?? 0),
        expiredPruned: Number(meta.expiredPruned ?? 0),
        totalTargets: Number(meta.totalTargets ?? 0),
        uniqueUsers: Number(meta.uniqueUsers ?? 0),
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      pushConfigured: isWebPushConfigured(),
      vapidConfigured: hasVapidKeys(),
      fcmConfigured: isFcmConfigured(),
      audiences,
      recentBroadcasts,
    };
  });
}

export async function sendAdminPushBroadcast(
  input: SendBroadcastInput
): Promise<SendBroadcastResult> {
  return withDbSession(async () => {
    const query =
      input.audience === 'self'
        ? sql`
            SELECT id, user_id, endpoint, p256dh, auth
            FROM push_subscriptions
            WHERE user_id = ${input.actor.userId}
          `
        : input.audience === 'active_7d'
          ? sql`
              SELECT ps.id, ps.user_id, ps.endpoint, ps.p256dh, ps.auth
              FROM push_subscriptions ps
              WHERE EXISTS (
                SELECT 1 FROM sessions s
                WHERE s.user_id = ps.user_id AND s.updated_at >= NOW() - INTERVAL '7 days'
              )
            `
          : input.audience === 'active_30d'
            ? sql`
                SELECT ps.id, ps.user_id, ps.endpoint, ps.p256dh, ps.auth
                FROM push_subscriptions ps
                WHERE EXISTS (
                  SELECT 1 FROM sessions s
                  WHERE s.user_id = ps.user_id AND s.updated_at >= NOW() - INTERVAL '30 days'
                )
              `
            : input.audience === 'android'
              ? sql`
                  SELECT id, user_id, endpoint, p256dh, auth
                  FROM push_subscriptions
                  WHERE endpoint LIKE 'fcm:%'
                `
              : input.audience === 'web'
                ? sql`
                    SELECT id, user_id, endpoint, p256dh, auth
                    FROM push_subscriptions
                    WHERE endpoint NOT LIKE 'fcm:%'
                  `
                : sql`
                    SELECT id, user_id, endpoint, p256dh, auth
                    FROM push_subscriptions
                  `;

    const result = await db.execute<{
      id: string;
      user_id: string;
      endpoint: string;
      p256dh: string;
      auth: string;
    }>(query);

    const targets = result.rows ?? [];
    const uniqueUserIds = Array.from(new Set(targets.map((t) => t.user_id)));
    const uniqueUsers = uniqueUserIds.length;
    const tag = `dakbaksho-announcement-${input.category}-${Date.now()}`;
    const timestamp = Date.now();

    let sent = 0;
    let failed = 0;
    const expiredIds: string[] = [];
    const batchSize = 20;

    for (let i = 0; i < targets.length; i += batchSize) {
      const batch = targets.slice(i, i + batchSize);
      const settled = await Promise.all(
        batch.map(async (sub) => {
          try {
            const res = await sendWebPushNotification(
              { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
              {
                title: input.title,
                body: input.body,
                url: input.url,
                tag,
                kind: 'announcement',
                count: 1,
                timestamp,
              }
            );
            return { id: sub.id, ...res };
          } catch {
            return { id: sub.id, ok: false, status: 0, expired: false };
          }
        })
      );

      for (const item of settled) {
        if (item.ok) {
          sent += 1;
        } else {
          failed += 1;
          if (item.expired) {
            expiredIds.push(item.id);
          }
        }
      }
    }

    if (expiredIds.length > 0) {
      await db
        .delete(pushSubscriptions)
        .where(inArray(pushSubscriptions.id, expiredIds));
    }

    if (uniqueUserIds.length > 0) {
      await db.transaction(async (tx) => {
        await tx.insert(notifications).values(
          uniqueUserIds.map((userId) => ({
            userId,
            letterId: null,
            title: input.title,
            message: input.body,
            isRead: false,
          }))
        );
        await tx
          .update(userMailboxCounters)
          .set({
            unreadNotifCount: sql`${userMailboxCounters.unreadNotifCount} + 1`,
            updatedAt: new Date(),
          })
          .where(inArray(userMailboxCounters.userId, uniqueUserIds));
      });
    }

    await recordAdminAuditLog({
      actor: input.actor,
      action: 'push_broadcast_sent',
      targetType: 'push_broadcast',
      targetId: input.audience,
      summary: `Sent ${input.category} push "${input.title}" to ${input.audience} (${sent}/${targets.length} delivered)`,
      metadata: {
        title: input.title,
        body: input.body,
        category: input.category,
        audience: input.audience,
        url: input.url,
        sent,
        failed,
        expiredPruned: expiredIds.length,
        totalTargets: targets.length,
        uniqueUsers,
      },
    });

    return {
      sent,
      failed,
      expiredPruned: expiredIds.length,
      totalTargets: targets.length,
      uniqueUsers,
    };
  });
}
