import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { auth } from '@/lib/auth';
import { listProfileSharedLinks } from '@/lib/postal/shared-links';

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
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
        headers: { 'Cache-Control': 'no-store' },
      });
    } catch (err) {
      console.error('List profile shared links error:', err);
      return NextResponse.json(
        { error: 'Unable to load sealed links.' },
        { status: 500 }
      );
    }
  });
}
