import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { getAdminInsights } from '@/lib/admin/insights';
import { requireAdminApi } from '@/lib/admin/rbac';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'overview:read');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkRateLimit(`rl:admin:insights:get:${authResult.principal.userId}`, 40, 1);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const forceFresh = request.nextUrl.searchParams.get('fresh') === '1';
    const snapshot = await getAdminInsights({ forceFresh });
    return NextResponse.json(
      { snapshot },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}
