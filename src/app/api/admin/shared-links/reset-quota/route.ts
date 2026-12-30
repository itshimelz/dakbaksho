import { NextRequest, NextResponse } from 'next/server';
import { desc, eq, ilike, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import { sharedLinkQuotaResets, users } from '@/db/schema';
import { recordAdminAuditLog } from '@/lib/admin/audit';
import { requireAdminApi } from '@/lib/admin/rbac';
import { resetSharedLinkQuotas } from '@/lib/postal/shared-links';
import { readJsonBody } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };

const resetQuotaSchema = z
  .object({
    scope: z.enum(['ALL', 'USER']),
    targetQuery: z.string().trim().max(160).optional(),
    reason: z.string().trim().max(240).optional(),
  })
  .refine((data) => data.scope === 'ALL' || Boolean(data.targetQuery && data.targetQuery.length > 0), {
    message: 'targetQuery (user ID, email, PO Box, or handle) is required when scope is USER.',
    path: ['targetQuery'],
  });

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'users:read');
    if (!authResult.ok) {
      return authResult.response;
    }

    const recent = await db
      .select({
        resetId: sharedLinkQuotaResets.resetId,
        scope: sharedLinkQuotaResets.scope,
        targetUserId: sharedLinkQuotaResets.targetUserId,
        resetByUserId: sharedLinkQuotaResets.resetByUserId,
        reason: sharedLinkQuotaResets.reason,
        resetAt: sharedLinkQuotaResets.resetAt,
      })
      .from(sharedLinkQuotaResets)
      .orderBy(desc(sharedLinkQuotaResets.resetAt))
      .limit(10);

    const latestGlobal = recent.find((r) => r.scope === 'ALL') ?? null;

    return NextResponse.json(
      {
        latestGlobalResetAtMs: latestGlobal ? latestGlobal.resetAt.getTime() : null,
        recentResets: recent.map((r) => ({
          resetId: r.resetId,
          scope: r.scope,
          targetUserId: r.targetUserId,
          resetByUserId: r.resetByUserId,
          reason: r.reason,
          resetAtMs: r.resetAt.getTime(),
        })),
      },
      { headers: NO_STORE_HEADERS }
    );
  });
}

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'users:write');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkPersistentRateLimit(
      `rl:admin:shared_quota_reset:${authResult.principal.userId}`,
      10,
      60
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many reset requests. Please wait a minute and try again.' },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json(
        { error: rawBody.error },
        { status: rawBody.status, headers: NO_STORE_HEADERS }
      );
    }

    const parsed = resetQuotaSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid reset request.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    let resolvedTargetUserId: string | null = null;
    let resolvedTargetLabel: string | null = null;

    if (parsed.data.scope === 'USER' && parsed.data.targetQuery) {
      const q = parsed.data.targetQuery.trim();
      const handleCandidate = q.replace(/@dakbaksho\.org$/i, '').replace(/^@/, '');
      const [found] = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          poBoxCode: users.poBoxCode,
        })
        .from(users)
        .where(
          or(
            eq(users.id, q),
            ilike(users.email, q),
            ilike(users.poBoxCode, q),
            ilike(users.handle, handleCandidate)
          )
        )
        .limit(1);

      if (!found) {
        return NextResponse.json(
          { error: 'No correspondent found matching that user ID, email, PO Box, or handle.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      resolvedTargetUserId = found.id;
      resolvedTargetLabel = found.poBoxCode || found.email || found.name;
    }

    const result = await resetSharedLinkQuotas({
      scope: parsed.data.scope,
      targetUserId: resolvedTargetUserId,
      resetByUserId: authResult.principal.userId,
      reason: parsed.data.reason ?? null,
    });

    await recordAdminAuditLog({
      actor: authResult.principal,
      action:
        parsed.data.scope === 'ALL'
          ? 'shared_links.reset_quota_all'
          : 'shared_links.reset_quota_user',
      targetType: parsed.data.scope === 'ALL' ? 'gpo' : 'user',
      targetId: resolvedTargetUserId ?? 'all',
      summary:
        parsed.data.scope === 'ALL'
          ? 'Reset sealed link quotas for all users'
          : `Reset sealed link quota for ${resolvedTargetLabel ?? resolvedTargetUserId ?? 'user'}`,
      metadata: {
        scope: parsed.data.scope,
        targetLabel: resolvedTargetLabel,
        reason: parsed.data.reason ?? null,
        resetAt: new Date(result.resetAtMs).toISOString(),
      },
    });

    return NextResponse.json(
      {
        ok: true,
        resetId: result.resetId,
        scope: parsed.data.scope,
        targetUserId: resolvedTargetUserId,
        targetLabel: resolvedTargetLabel,
        resetAtMs: result.resetAtMs,
      },
      { headers: NO_STORE_HEADERS }
    );
  });
}
