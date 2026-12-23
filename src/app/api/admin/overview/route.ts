import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { requireAdminApi } from '@/lib/admin/rbac';
import { getAdminOverviewStats } from '@/lib/admin/stats';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'overview:read');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkRateLimit(`rl:admin:overview:${authResult.principal.userId}`, 40, 1);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many admin overview requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const forceFresh = request.nextUrl.searchParams.get('fresh') === '1';
    const stats = await getAdminOverviewStats({ forceFresh });
    return NextResponse.json(
      {
        viewer: {
          email: authResult.principal.email,
          name: authResult.principal.name,
          role: authResult.principal.role,
        },
        stats,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'private, no-store',
        },
      }
    );
  });
}
