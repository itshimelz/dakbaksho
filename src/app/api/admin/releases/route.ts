import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { requireAdminApi } from '@/lib/admin/rbac';
import { getAdminReleaseSnapshot } from '@/lib/admin/releases';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const authResult = await requireAdminApi(request.headers, 'system:read');
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = await checkRateLimit(`rl:admin:releases:get:${authResult.principal.userId}`, 40, 1);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const snapshot = await getAdminReleaseSnapshot();
    return NextResponse.json(
      { snapshot },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}
