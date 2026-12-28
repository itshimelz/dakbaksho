import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withDbSession } from '@/db';
import { recordAdminAuditLog } from '@/lib/admin/audit';
import {
  PROMPT_KINDS,
  PROMPT_LANGS,
  PROMPT_MOODS,
  deleteAdminPrompt,
  updateAdminPrompt,
} from '@/lib/admin/prompts';
import { requireAdminApi } from '@/lib/admin/rbac';
import { readJsonBody } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const langEnum = z.enum(PROMPT_LANGS as [typeof PROMPT_LANGS[number], ...typeof PROMPT_LANGS[number][]]);
const kindEnum = z.enum(PROMPT_KINDS as [typeof PROMPT_KINDS[number], ...typeof PROMPT_KINDS[number][]]);
const moodEnum = z.enum(PROMPT_MOODS as [typeof PROMPT_MOODS[number], ...typeof PROMPT_MOODS[number][]]);

const uuidSchema = z.string().uuid();

const patchPromptSchema = z.object({
  slug: z.string().trim().min(2).max(80).optional(),
  lang: langEnum.optional(),
  kind: kindEnum.optional(),
  mood: moodEnum.optional(),
  body: z.string().trim().min(4).max(500).optional(),
  isActive: z.boolean().optional(),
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
    const authResult = await requireAdminApi(request.headers, 'content:write');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkPersistentRateLimit(`rl:admin:prompts:patch:${authResult.principal.userId}`, 40, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json(
        { error: 'Invalid prompt ID.' },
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

    const parsed = patchPromptSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid prompt update payload.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    try {
      const prompt = await updateAdminPrompt(id, parsed.data);
      if (!prompt) {
        return NextResponse.json(
          { error: 'Prompt not found.' },
          { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
        );
      }
      await recordAdminAuditLog({
        actor: authResult.principal,
        action: 'prompt.update',
        targetType: 'prompt',
        targetId: prompt.promptId,
        summary: `Updated prompt ${prompt.slug}`,
        metadata: { isActive: prompt.isActive, lang: prompt.lang, kind: prompt.kind },
      });
      return NextResponse.json(
        { ok: true, prompt },
        { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
      );
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return NextResponse.json(
          { error: 'Another prompt already uses that slug.' },
          { status: 409, headers: { 'Cache-Control': 'private, no-store' } }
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
    const authResult = await requireAdminApi(request.headers, 'content:write');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkPersistentRateLimit(`rl:admin:prompts:del:${authResult.principal.userId}`, 40, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json(
        { error: 'Invalid prompt ID.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const deleted = await deleteAdminPrompt(id);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Prompt not found.' },
        { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    await recordAdminAuditLog({
      actor: authResult.principal,
      action: 'prompt.delete',
      targetType: 'prompt',
      targetId: id,
      summary: `Deleted prompt ${id}`,
    });

    return NextResponse.json(
      { ok: true, promptId: id },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}
