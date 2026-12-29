import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { auth } from '@/lib/auth';
import { getSharedLinkQuota } from '@/lib/postal/shared-links';

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    try {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session?.user) {
        return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
      }
      const quota = await getSharedLinkQuota(session.user.id);
      return NextResponse.json(quota, {
        headers: { 'Cache-Control': 'no-store' },
      });
    } catch (err) {
      console.error('Share quota error:', err);
      return NextResponse.json({ error: 'Unable to load sealed link quota.' }, { status: 500 });
    }
  });
}
