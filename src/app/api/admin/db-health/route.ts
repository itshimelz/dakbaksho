import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { getAdminDbHealth } from '@/lib/admin/db-health';
import { requireAdminApi } from '@/lib/admin/rbac';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'system:read');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkRateLimit(`rl:admin:db-health:${authResult.principal.userId}`, 40, 1);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many DB health requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const forceFresh = request.nextUrl.searchParams.get('fresh') === '1';
    const health = await getAdminDbHealth({ forceFresh });

    return NextResponse.json(
      {
        viewer: {
          email: authResult.principal.email,
          name: authResult.principal.name,
          role: authResult.principal.role,
        },
        health,
      },
      {
        status: health.status === 'DOWN' ? 503 : 200,
        headers: {
          'Cache-Control': 'private, no-store',
        },
      }
    );
  });
}
