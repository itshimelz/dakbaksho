import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withDbSession } from '@/db';
import { recordAdminAuditLog } from '@/lib/admin/audit';
import { requireAdminApi, resolveAdminRoleForEmail } from '@/lib/admin/rbac';
import {
  findAdminTargetUser,
  revokeUserSessions,
  setUserAccountStatus,
} from '@/lib/admin/users';
import { readJsonBody } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const patchSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('revoke_sessions'),
  }),
  z.object({
    action: z.literal('set_status'),
    status: z.enum(['ACTIVE', 'SUSPENDED']),
  }),
]);

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'users:write');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkPersistentRateLimit(`rl:admin:users:patch:${authResult.principal.userId}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const { id } = await context.params;
    const userId = id?.trim();
    if (!userId || userId.length > 128) {
      return NextResponse.json(
        { error: 'Invalid user ID.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json(
        { error: rawBody.error },
        { status: rawBody.status, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const parsed = patchSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid user action payload.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (userId === authResult.principal.userId) {
      return NextResponse.json(
        { error: 'You cannot suspend or revoke sessions for your own admin account.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const target = await findAdminTargetUser(userId);
    if (!target) {
      return NextResponse.json(
        { error: 'Correspondent not found.' },
        { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const targetRole = resolveAdminRoleForEmail(target.email);
    if (targetRole !== null && authResult.principal.role !== 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'Only a Super Admin can modify an admin, moderator, or analyst account.' },
        { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (parsed.data.action === 'revoke_sessions') {
      const result = await revokeUserSessions(userId);
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'user.revoke_sessions',
        targetType: 'user',
        targetId: userId,
        summary: `Revoked ${result.revokedCount} session(s) for ${target.name}`,
        metadata: { revokedCount: result.revokedCount },
      });
      return NextResponse.json(
        { ok: true, userId, ...result },
        { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const result = await setUserAccountStatus(userId, parsed.data.status);
    if (!result) {
      return NextResponse.json(
        { error: 'Correspondent not found.' },
        { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    await recordAdminAuditLog({
      actor: authResult.principal,
      action: 'user.set_status',
      targetType: 'user',
      targetId: userId,
      summary: `Set account status to ${result.status} for ${target.name}`,
      metadata: {
        previousStatus: target.status,
        nextStatus: result.status,
        revokedCount: result.revokedCount,
      },
    });

    return NextResponse.json(
      { ok: true, userId, ...result },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}
