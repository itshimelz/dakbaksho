import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withDbSession } from '@/db';
import { requireAdminApi } from '@/lib/admin/rbac';
import { listAdminUsers } from '@/lib/admin/users';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  search: z.string().max(120).optional(),
  status: z.enum(['ALL', 'ACTIVE', 'SUSPENDED']).default('ALL'),
  e2ee: z.enum(['ALL', 'ENABLED', 'STANDARD']).default('ALL'),
  verified: z.enum(['ALL', 'VERIFIED', 'UNVERIFIED']).default('ALL'),
  sort: z.enum(['newest', 'active', 'sent', 'received', 'blocked']).default('newest'),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(50_000).default(0),
});

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'users:read');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkRateLimit(`rl:admin:users:get:${authResult.principal.userId}`, 60, 1);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const params = request.nextUrl.searchParams;
    const parsed = querySchema.safeParse({
      search: params.get('search') ?? undefined,
      status: params.get('status') ?? 'ALL',
      e2ee: params.get('e2ee') ?? 'ALL',
      verified: params.get('verified') ?? 'ALL',
      sort: params.get('sort') ?? 'newest',
      limit: params.get('limit') ?? 25,
      offset: params.get('offset') ?? 0,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid directory filter parameters.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const maskEmails =
      authResult.principal.role !== 'SUPER_ADMIN' &&
      authResult.principal.role !== 'ADMIN';
    const result = await listAdminUsers({ ...parsed.data, maskEmails });

    return NextResponse.json(
      {
        ...result,
        canWrite: authResult.principal.permissions.includes('users:write'),
        viewerId: authResult.principal.userId,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'private, no-store' },
      }
    );
  });
}
