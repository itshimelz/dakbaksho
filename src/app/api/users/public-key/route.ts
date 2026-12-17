import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';
import { constantTimePadding, hashAnonFingerprint } from '@/lib/security/crypto';
import { checkRateLimit } from '@/lib/security/rate-limit';

/**
 * GET /api/users/public-key?poBox=BD-1000-XXXXX
 * Public-key lookup by PO Box code for client-side E2EE encryption.
 * Rate-limited and constant-time padded to resist PO Box enumeration.
 * Raw email lookup is intentionally disallowed here to protect user privacy.
 */
export async function GET(request: NextRequest) {
  const startedAt = Date.now();
  const poBox = request.nextUrl.searchParams.get('poBox')?.trim().toUpperCase();

  if (!poBox || poBox.length < 5 || poBox.length > 32 || poBox.includes('@')) {
    return NextResponse.json({ error: 'Valid PO Box code required' }, { status: 400 });
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  const ua = request.headers.get('user-agent') || 'unknown';
  const fp = hashAnonFingerprint(ip, ua);
  const rl = await checkRateLimit(`rl:pubkey:${fp}`, 20, 20 / 300);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many key lookups. Please wait.' }, { status: 429 });
  }

  const [row] = await db
    .select({
      publicKeyJwk: users.publicKeyJwk,
      keyVersion: users.keyVersion,
    })
    .from(users)
    .where(eq(users.poBoxCode, poBox))
    .limit(1);

  await constantTimePadding(startedAt, 120);

  if (!row?.publicKeyJwk) {
    return NextResponse.json({ error: 'Public key not found' }, { status: 404 });
  }

  return NextResponse.json(
    {
      publicKeyJwk: row.publicKeyJwk,
      keyVersion: row.keyVersion,
    },
    {
      headers: {
        'Cache-Control': 'private, max-age=300',
      },
    }
  );
}
