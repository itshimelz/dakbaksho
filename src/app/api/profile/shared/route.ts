import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { auth } from '@/lib/auth';
import { listProfileSharedLinks } from '@/lib/postal/shared-links';
import { CACHE_CONTROL, PRIVATE_NO_STORE_HEADERS, withCacheControl } from '@/lib/security/http';

export async function GET(request: NextRequest) {
  const response = await withDbSession(async () => {
    try {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session?.user) {
        return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
      }

      const before = request.nextUrl.searchParams.get('before');
      const rawLimit = request.nextUrl.searchParams.get('limit');
      const parsedLimit = rawLimit ? Number(rawLimit) : null;

      const payload = await listProfileSharedLinks(session.user.id, {
        before,
        limit: parsedLimit,
      });

      return NextResponse.json(payload, {
        headers: PRIVATE_NO_STORE_HEADERS,
      });
    } catch (err) {
      console.error('List profile shared links error:', err);
      return NextResponse.json(
        { error: 'Unable to load sealed links.' },
        { status: 500 }
      );
    }
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
