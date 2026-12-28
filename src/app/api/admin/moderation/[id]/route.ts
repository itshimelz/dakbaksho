import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import { contentModerationTerms } from '@/db/schema';
import { recordAdminAuditLog } from '@/lib/admin/audit';
import { requireAdminApi } from '@/lib/admin/rbac';
import { readJsonBody } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';
import {
  MODERATION_CATEGORIES,
  MODERATION_MATCH_MODES,
  MODERATION_SCOPES,
  MODERATION_SEVERITIES,
  normalizeModerationTerm,
} from '@/lib/security/moderation';
import { invalidateModerationCache } from '@/lib/security/moderation-store';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const categoryEnum = z.enum(
  MODERATION_CATEGORIES as [typeof MODERATION_CATEGORIES[number], ...typeof MODERATION_CATEGORIES[number][]]
);
const matchModeEnum = z.enum(
  MODERATION_MATCH_MODES as [typeof MODERATION_MATCH_MODES[number], ...typeof MODERATION_MATCH_MODES[number][]]
);
const scopeEnum = z.enum(
  MODERATION_SCOPES as [typeof MODERATION_SCOPES[number], ...typeof MODERATION_SCOPES[number][]]
);
const severityEnum = z.enum(
  MODERATION_SEVERITIES as [typeof MODERATION_SEVERITIES[number], ...typeof MODERATION_SEVERITIES[number][]]
);

const updateTermSchema = z.object({
  term: z.string().trim().min(2).max(120).optional(),
  category: categoryEnum.optional(),
  matchMode: matchModeEnum.optional(),
  scope: scopeEnum.optional(),
  severity: severityEnum.optional(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
});

function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: string; cause?: { code?: string } };
  return record.code === '23505' || record.cause?.code === '23505';
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'moderation:write');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkPersistentRateLimit(`rl:admin:mod:patch:${authResult.principal.userId}`, 60, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json(
        { error: 'Invalid term identifier.' },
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

    const parsed = updateTermSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid update payload.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const data = parsed.data;
    const patch: Record<string, unknown> = { updatedAt: new Date() };

    if (data.term !== undefined) {
      const normalized = normalizeModerationTerm(data.term);
      if (!normalized || normalized.length < 2) {
        return NextResponse.json(
          { error: 'Term must contain at least 2 letters or digits.' },
          { status: 400 }
        );
      }
      patch.term = data.term;
      patch.normalizedTerm = normalized;
    }
    if (data.category !== undefined) patch.category = data.category;
    if (data.matchMode !== undefined) patch.matchMode = data.matchMode;
    if (data.scope !== undefined) patch.scope = data.scope;
    if (data.severity !== undefined) patch.severity = data.severity;
    if (data.isActive !== undefined) patch.isActive = data.isActive;
    if (data.notes !== undefined) patch.notes = data.notes;

    try {
      const [updated] = await db
        .update(contentModerationTerms)
        .set(patch)
        .where(eq(contentModerationTerms.termId, id))
        .returning();

      if (!updated) {
        return NextResponse.json({ error: 'Moderation term not found.' }, { status: 404 });
      }

      invalidateModerationCache();
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'moderation.update',
        targetType: 'moderation_term',
        targetId: updated.termId,
        summary: `Updated moderation term ${updated.termId}`,
        metadata: {
          isActive: updated.isActive,
          severity: updated.severity,
          scope: updated.scope,
        },
      });
      return NextResponse.json(
        {
          ok: true,
          term: {
            ...updated,
            createdAt: updated.createdAt.toISOString(),
            updatedAt: updated.updatedAt.toISOString(),
          },
        },
        { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
      );
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return NextResponse.json(
          { error: 'Another filter rule already uses that normalized spelling.' },
          { status: 409 }
        );
      }
      throw err;
    }
  });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'moderation:write');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkPersistentRateLimit(`rl:admin:mod:del:${authResult.principal.userId}`, 60, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json(
        { error: 'Invalid term identifier.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const [deleted] = await db
      .delete(contentModerationTerms)
      .where(eq(contentModerationTerms.termId, id))
      .returning({ termId: contentModerationTerms.termId });

    if (!deleted) {
      return NextResponse.json(
        { error: 'Moderation term not found.' },
        { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    invalidateModerationCache();
    await recordAdminAuditLog({
      actor: authResult.principal,
      action: 'moderation.delete',
      targetType: 'moderation_term',
      targetId: deleted.termId,
      summary: `Deleted moderation term ${deleted.termId}`,
    });
    return NextResponse.json(
      { ok: true, termId: deleted.termId },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}
