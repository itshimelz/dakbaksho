import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withDbSession } from '@/db';
import { recordAdminAuditLog } from '@/lib/admin/audit';
import { getAdminDbHealth } from '@/lib/admin/db-health';
import {
  getAdminQueueSnapshot,
  markAllOutboxProcessed,
  markOutboxEventProcessed,
  pruneExpiredSessions,
} from '@/lib/admin/queues';
import { requireAdminApi } from '@/lib/admin/rbac';
import { runArrivalSweepTick } from '@/lib/postal/background-sweeper';
import { readJsonBody } from '@/lib/security/http';
import { checkPersistentRateLimit, checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const queueActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('run_sweeper') }),
  z.object({ action: z.literal('prune_sessions') }),
  z.object({ action: z.literal('mark_outbox_processed'), eventId: z.number().int().positive() }),
  z.object({ action: z.literal('mark_all_outbox_processed') }),
]);

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'system:read');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkRateLimit(`rl:admin:queues:get:${authResult.principal.userId}`, 40, 1);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many queue requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const snapshot = await getAdminQueueSnapshot();
    return NextResponse.json(
      {
        snapshot,
        canWrite: authResult.principal.permissions.includes('system:write'),
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'system:write');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkPersistentRateLimit(`rl:admin:queues:post:${authResult.principal.userId}`, 15, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many queue actions. Wait a moment and retry.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json(
        { error: rawBody.error },
        { status: rawBody.status, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const parsed = queueActionSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid queue action payload.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    let message = '';
    if (parsed.data.action === 'run_sweeper') {
      const summary = await runArrivalSweepTick();
      message = `Sweeper finished in ${summary.durationMs}ms: ${summary.departedCount} departed, ${summary.arrivedCount} arrived, ${summary.pushSentCount} pushes sent, ${summary.expiredClaimCount} claims returned, ${summary.prunedRateBuckets} rate buckets pruned.`;
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'queue.run_sweeper',
        targetType: 'queue',
        summary: message,
        metadata: {
          durationMs: summary.durationMs,
          departedCount: summary.departedCount,
          arrivedCount: summary.arrivedCount,
          pushSentCount: summary.pushSentCount,
          expiredClaimCount: summary.expiredClaimCount,
        },
      });
    } else if (parsed.data.action === 'prune_sessions') {
      const result = await pruneExpiredSessions();
      message = `Pruned ${result.deletedCount} expired session(s).`;
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'queue.prune_sessions',
        targetType: 'queue',
        summary: message,
        metadata: { deletedCount: result.deletedCount },
      });
    } else if (parsed.data.action === 'mark_outbox_processed') {
      const updated = await markOutboxEventProcessed(parsed.data.eventId);
      if (!updated) {
        return NextResponse.json(
          { error: 'Outbox event was already processed or not found.' },
          { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
        );
      }
      message = `Marked outbox event #${parsed.data.eventId} as processed.`;
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'queue.mark_outbox_processed',
        targetType: 'outbox',
        targetId: String(parsed.data.eventId),
        summary: message,
      });
    } else {
      const result = await markAllOutboxProcessed();
      message = `Acknowledged ${result.updatedCount} unprocessed outbox event(s).`;
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'queue.mark_all_outbox_processed',
        targetType: 'outbox',
        summary: message,
        metadata: { updatedCount: result.updatedCount },
      });
    }

    const [snapshot, health] = await Promise.all([
      getAdminQueueSnapshot(),
      getAdminDbHealth({ forceFresh: true }),
    ]);

    return NextResponse.json(
      { ok: true, message, snapshot, health },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}
