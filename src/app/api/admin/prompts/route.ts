import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withDbSession } from '@/db';
import { recordAdminAuditLog } from '@/lib/admin/audit';
import {
  PROMPT_KINDS,
  PROMPT_LANGS,
  PROMPT_MOODS,
  bulkCreateAdminPrompts,
  createAdminPrompt,
  listAdminPrompts,
  seedStarterAdminPrompts,
} from '@/lib/admin/prompts';
import { requireAdminApi } from '@/lib/admin/rbac';
import { readJsonBody } from '@/lib/security/http';
import { checkPersistentRateLimit, checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const langEnum = z.enum(PROMPT_LANGS as [typeof PROMPT_LANGS[number], ...typeof PROMPT_LANGS[number][]]);
const kindEnum = z.enum(PROMPT_KINDS as [typeof PROMPT_KINDS[number], ...typeof PROMPT_KINDS[number][]]);
const moodEnum = z.enum(PROMPT_MOODS as [typeof PROMPT_MOODS[number], ...typeof PROMPT_MOODS[number][]]);

const createPromptSchema = z.object({
  action: z.literal('create').optional(),
  slug: z.string().trim().max(80).optional(),
  lang: langEnum.default('en'),
  kind: kindEnum.default('note'),
  mood: moodEnum.default('warm'),
  body: z.string().trim().min(4).max(500),
  isActive: z.boolean().optional(),
});

const bulkPromptSchema = z.object({
  action: z.literal('bulk'),
  rawLines: z.string().trim().min(4).max(16_000),
  lang: langEnum.default('en'),
  kind: kindEnum.default('note'),
  mood: moodEnum.default('warm'),
});

const seedPromptSchema = z.object({
  action: z.literal('seed_defaults'),
});

function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: string; cause?: { code?: string } };
  return record.code === '23505' || record.cause?.code === '23505';
}

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'content:read');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkRateLimit(`rl:admin:prompts:get:${authResult.principal.userId}`, 60, 1);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const prompts = await listAdminPrompts();
    return NextResponse.json(
      {
        prompts,
        canWrite: authResult.principal.permissions.includes('content:write'),
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'content:write');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkPersistentRateLimit(`rl:admin:prompts:post:${authResult.principal.userId}`, 40, 60);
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

    if (action === 'seed_defaults') {
      const parsed = seedPromptSchema.safeParse(rawBody.data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Invalid seed payload.' },
          { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
        );
      }
      const result = await seedStarterAdminPrompts();
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'prompt.seed_defaults',
        targetType: 'prompt',
        summary: `Seeded ${result.inserted} starter postal prompt(s)`,
        metadata: { inserted: result.inserted, totalSeeds: result.totalSeeds },
      });
      return NextResponse.json(
        { ok: true, ...result },
        { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (action === 'bulk') {
      const parsed = bulkPromptSchema.safeParse(rawBody.data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Invalid bulk import payload.' },
          { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
        );
      }
      const result = await bulkCreateAdminPrompts(parsed.data);
      if (result.inserted === 0 && result.skipped === 0) {
        return NextResponse.json(
          { error: 'No valid prompts found (each line must be 4–500 characters).' },
          { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
        );
      }
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'prompt.bulk',
        targetType: 'prompt',
        summary: `Bulk imported ${result.inserted} prompt(s) (${result.skipped} skipped)`,
        metadata: { inserted: result.inserted, skipped: result.skipped },
      });
      return NextResponse.json(
        { ok: true, ...result },
        { status: 201, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const parsed = createPromptSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid prompt payload.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    try {
      const prompt = await createAdminPrompt(parsed.data);
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'prompt.create',
        targetType: 'prompt',
        targetId: prompt.promptId,
        summary: `Created prompt ${prompt.slug}`,
        metadata: { lang: prompt.lang, kind: prompt.kind, mood: prompt.mood },
      });
      return NextResponse.json(
        { ok: true, prompt },
        { status: 201, headers: { 'Cache-Control': 'private, no-store' } }
      );
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return NextResponse.json(
          { error: 'A prompt with this slug already exists.' },
          { status: 409, headers: { 'Cache-Control': 'private, no-store' } }
        );
      }
      throw err;
    }
  });
}
