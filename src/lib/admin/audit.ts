import { db, withDbSession } from '@/db';
import { adminAuditLogs } from '@/db/schema';
import type { AdminPrincipal } from './rbac';

export type AdminAuditTargetType =
  | 'user'
  | 'queue'
  | 'outbox'
  | 'moderation_term'
  | 'prompt'
  | 'country'
  | 'gpo'
  | 'push_broadcast'
  | 'email_controls';

export async function recordAdminAuditLog(input: {
  actor: AdminPrincipal;
  action: string;
  targetType: AdminAuditTargetType;
  targetId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await withDbSession(async () => {
      await db.insert(adminAuditLogs).values({
        actorUserId: input.actor.userId,
        actorEmail: input.actor.email,
        actorRole: input.actor.role,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
        summary: input.summary.slice(0, 500),
        metadata: input.metadata ?? {},
      });
    });
  } catch (err) {
    console.error('Failed to record admin audit log:', input.action, err);
  }
}
