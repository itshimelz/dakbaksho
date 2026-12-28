import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withDbSession } from '@/db';
import { getAdminAtlasSnapshot, setCountryActive, setGpoActive } from '@/lib/admin/atlas';
import { requireAdminApi } from '@/lib/admin/rbac';
import { readJsonBody } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const patchAtlasSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('country'),
    countryCode: z.string().trim().length(2),
    isActive: z.boolean(),
  }),
  z.object({
    kind: z.literal('gpo'),
    gpoId: z.string().uuid(),
    isActive: z.boolean(),
  }),
]);

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'content:read');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkRateLimit(`rl:admin:atlas:get:${authResult.principal.userId}`, 40, 1);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const snapshot = await getAdminAtlasSnapshot();
    return NextResponse.json(
      {
        snapshot,
        canWrite: authResult.principal.permissions.includes('content:write'),
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}

export async function PATCH(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'content:write');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkRateLimit(`rl:admin:atlas:patch:${authResult.principal.userId}`, 30, 1);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = patchAtlasSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid atlas update payload.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const ok =
      parsed.data.kind === 'country'
        ? await setCountryActive(parsed.data.countryCode, parsed.data.isActive)
        : await setGpoActive(parsed.data.gpoId, parsed.data.isActive);

    if (!ok) {
      return NextResponse.json(
        { error: 'Record not found.' },
        { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const snapshot = await getAdminAtlasSnapshot();
    return NextResponse.json(
      { ok: true, snapshot },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}
