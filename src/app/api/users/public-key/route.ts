import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { userPoBoxAliases, users } from '@/db/schema';
import { isAcceptedPoBoxCode, normalizePoBoxCode } from '@/lib/postal/addressing';
import { constantTimePadding, hashAnonFingerprint } from '@/lib/security/crypto';
import { getClientIp } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

export async function GET(request: NextRequest) {
  const startedAt = Date.now();
  const rawPoBox = request.nextUrl.searchParams.get('poBox') ?? '';

  if (!rawPoBox || !isAcceptedPoBoxCode(rawPoBox)) {
    return NextResponse.json({ error: 'Valid PO Box code required' }, { status: 400 });
  }

  const poBox = normalizePoBoxCode(rawPoBox);

  const ip = getClientIp(request);
  const ua = request.headers.get('user-agent') || 'unknown';
  const fp = hashAnonFingerprint(ip, ua);
  const rl = await checkRateLimit(`rl:pubkey:${fp}`, 20, 20 / 300);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many key lookups. Please wait.' }, { status: 429 });
  }

  let [row] = await db
    .select({
      publicKeyJwk: users.publicKeyJwk,
      keyVersion: users.keyVersion,
    })
    .from(users)
    .where(eq(users.poBoxCode, poBox))
    .limit(1);

  if (!row) {
    const [alias] = await db
      .select({ userId: userPoBoxAliases.userId })
      .from(userPoBoxAliases)
      .where(eq(userPoBoxAliases.poBoxCode, poBox))
      .limit(1);
    if (alias) {
      [row] = await db
        .select({
          publicKeyJwk: users.publicKeyJwk,
          keyVersion: users.keyVersion,
        })
        .from(users)
        .where(eq(users.id, alias.userId))
        .limit(1);
    }
  }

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
