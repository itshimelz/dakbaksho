import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import { contentModerationTerms } from '@/db/schema';
import { recordAdminAuditLog } from '@/lib/admin/audit';
import { hasAdminPermission, requireAdminApi } from '@/lib/admin/rbac';
import { readJsonBody } from '@/lib/security/http';
import { checkPersistentRateLimit, checkRateLimit } from '@/lib/security/rate-limit';
import {
  MODERATION_CATEGORIES,
  MODERATION_MATCH_MODES,
  MODERATION_SCOPES,
  MODERATION_SEVERITIES,
  normalizeModerationTerm,
} from '@/lib/security/moderation';
import {
  invalidateModerationCache,
  listModerationTerms,
  seedDefaultModerationTerms,
  testTextAgainstActiveRules,
} from '@/lib/security/moderation-store';

export const dynamic = 'force-dynamic';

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

const createTermSchema = z.object({
  action: z.literal('create').optional(),
  term: z.string().trim().min(2).max(120),
  category: categoryEnum.default('SLANG'),
  matchMode: matchModeEnum.default('WORD'),
  scope: scopeEnum.default('ALL'),
  severity: severityEnum.default('BLOCK'),
  notes: z.string().trim().max(300).optional(),
});

const bulkCreateSchema = z.object({
  action: z.literal('bulk'),
  rawTerms: z.string().trim().min(2).max(12000),
  category: categoryEnum.default('SLANG'),
  matchMode: matchModeEnum.default('WORD'),
  scope: scopeEnum.default('ALL'),
  severity: severityEnum.default('BLOCK'),
  notes: z.string().trim().max(300).optional(),
});

const seedDefaultsSchema = z.object({
  action: z.literal('seed_defaults'),
});

const testTextSchema = z.object({
  action: z.literal('test'),
  text: z.string().max(4000),
  target: z.enum(['NAMES', 'LETTERS']).default('NAMES'),
});

function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: string; cause?: { code?: string } };
  return record.code === '23505' || record.cause?.code === '23505';
}

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'moderation:read');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkRateLimit(`rl:admin:mod:get:${authResult.principal.userId}`, 60, 1);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const terms = await listModerationTerms();
    return NextResponse.json(
      {
        terms,
        canWrite: authResult.principal.permissions.includes('moderation:write'),
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'private, no-store' },
      }
    );
  });
}

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'moderation:read');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkPersistentRateLimit(`rl:admin:mod:post:${authResult.principal.userId}`, 40, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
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

    const action =
      rawBody.data && typeof rawBody.data === 'object' && 'action' in rawBody.data
        ? (rawBody.data as { action?: unknown }).action
        : 'create';

    if (action !== 'test' && !hasAdminPermission(authResult.principal.role, 'moderation:write')) {
      return NextResponse.json(
        { error: 'Admin access required.' },
        { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (action === 'test') {
      const parsed = testTextSchema.safeParse(rawBody.data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Invalid test payload.' },
          { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
        );
      }
      const decision = await testTextAgainstActiveRules(parsed.data.text, parsed.data.target);
      return NextResponse.json(
        { decision },
        { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (action === 'seed_defaults') {
      const parsed = seedDefaultsSchema.safeParse(rawBody.data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Invalid seed payload.' },
          { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
        );
      }
      const result = await seedDefaultModerationTerms(authResult.principal.email);
      const terms = await listModerationTerms();
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'moderation.seed_defaults',
        targetType: 'moderation_term',
        summary: `Seeded ${result.inserted} starter moderation term(s)`,
        metadata: { inserted: result.inserted, totalSeeds: result.totalSeeds },
      });
      return NextResponse.json(
        { ok: true, ...result, terms },
        { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (action === 'bulk') {
      const parsed = bulkCreateSchema.safeParse(rawBody.data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Invalid bulk import payload.', details: parsed.error.flatten() },
          { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
        );
      }

      const rawItems = parsed.data.rawTerms
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && s.length <= 120);

      const seen = new Set<string>();
      const values: Array<{
        term: string;
        normalizedTerm: string;
        category: string;
        matchMode: string;
        scope: string;
        severity: string;
        isActive: boolean;
        notes: string | null;
        createdByEmail: string;
      }> = [];

      for (const item of rawItems) {
        const normalizedTerm = normalizeModerationTerm(item);
        if (!normalizedTerm || normalizedTerm.length < 2 || seen.has(normalizedTerm)) continue;
        seen.add(normalizedTerm);
        const inferredMode =
          parsed.data.matchMode === 'WORD' && normalizedTerm.includes(' ')
            ? 'PHRASE'
            : parsed.data.matchMode;
        values.push({
          term: item,
          normalizedTerm,
          category: parsed.data.category,
          matchMode: inferredMode,
          scope: parsed.data.scope,
          severity: parsed.data.severity,
          isActive: true,
          notes: parsed.data.notes || null,
          createdByEmail: authResult.principal.email,
        });
      }

      if (values.length === 0) {
        return NextResponse.json(
          { error: 'No valid words or phrases found to add.' },
          { status: 400 }
        );
      }

      const inserted = await db
        .insert(contentModerationTerms)
        .values(values)
        .onConflictDoNothing({ target: contentModerationTerms.normalizedTerm })
        .returning({ termId: contentModerationTerms.termId });

      invalidateModerationCache();
      const terms = await listModerationTerms();
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'moderation.bulk',
        targetType: 'moderation_term',
        summary: `Bulk imported ${inserted.length} moderation term(s) (${values.length - inserted.length} skipped)`,
        metadata: { inserted: inserted.length, skipped: values.length - inserted.length },
      });

      return NextResponse.json(
        {
          ok: true,
          inserted: inserted.length,
          skipped: values.length - inserted.length,
          terms,
        },
        { status: 201, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const parsed = createTermSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid term payload.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const normalizedTerm = normalizeModerationTerm(parsed.data.term);
    if (!normalizedTerm || normalizedTerm.length < 2) {
      return NextResponse.json(
        { error: 'Term must contain at least 2 letters or digits.' },
        { status: 400 }
      );
    }

    const effectiveMatchMode =
      parsed.data.matchMode === 'WORD' && normalizedTerm.includes(' ')
        ? 'PHRASE'
        : parsed.data.matchMode;

    try {
      const [created] = await db
        .insert(contentModerationTerms)
        .values({
          term: parsed.data.term,
          normalizedTerm,
          category: parsed.data.category,
          matchMode: effectiveMatchMode,
          scope: parsed.data.scope,
          severity: parsed.data.severity,
          isActive: true,
          notes: parsed.data.notes || null,
          createdByEmail: authResult.principal.email,
        })
        .returning();

      invalidateModerationCache();
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'moderation.create',
        targetType: 'moderation_term',
        targetId: created.termId,
        summary: `Added moderation term (${created.category} / ${created.severity})`,
        metadata: { category: created.category, severity: created.severity, scope: created.scope },
      });
      return NextResponse.json(
        {
          ok: true,
          term: {
            ...created,
            createdAt: created.createdAt.toISOString(),
            updatedAt: created.updatedAt.toISOString(),
          },
        },
        { status: 201, headers: { 'Cache-Control': 'private, no-store' } }
      );
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return NextResponse.json(
          { error: 'This word or an equivalent spelling already exists in the filter list.' },
          { status: 409 }
        );
      }
      throw err;
    }
  });
}
