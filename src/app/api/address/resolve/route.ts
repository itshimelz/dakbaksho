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
  const rawCode = request.nextUrl.searchParams.get('code') ?? '';

  if (!rawCode || !isAcceptedPoBoxCode(rawCode)) {
    return NextResponse.json({ valid: false, error: 'Invalid PO Box format.' }, { status: 400 });
  }

  const ip = getClientIp(request);
  const ua = request.headers.get('user-agent') || 'unknown';
  const fp = hashAnonFingerprint(ip, ua);
  const rl = await checkRateLimit(`rl:addr:resolve:${fp}`, 25, 25 / 300);
  if (!rl.allowed) {
    return NextResponse.json(
      { valid: false, error: 'Too many address verifications. Please wait.' },
      { status: 429 }
    );
  }

  const normalized = normalizePoBoxCode(rawCode);

  let [row] = await db
    .select({
      poBoxCode: users.poBoxCode,
      homeCitySlug: users.homeCitySlug,
      receivingPolicy: users.receivingPolicy,
      allowAnonymousMail: users.allowAnonymousMail,
      publicKeyJwk: users.publicKeyJwk,
      keyVersion: users.keyVersion,
      status: users.status,
    })
    .from(users)
    .where(eq(users.poBoxCode, normalized))
    .limit(1);

  if (!row) {
    const [alias] = await db
      .select({ userId: userPoBoxAliases.userId })
      .from(userPoBoxAliases)
      .where(eq(userPoBoxAliases.poBoxCode, normalized))
      .limit(1);
    if (alias) {
      [row] = await db
        .select({
          poBoxCode: users.poBoxCode,
          homeCitySlug: users.homeCitySlug,
          receivingPolicy: users.receivingPolicy,
          allowAnonymousMail: users.allowAnonymousMail,
          publicKeyJwk: users.publicKeyJwk,
          keyVersion: users.keyVersion,
          status: users.status,
        })
        .from(users)
        .where(eq(users.id, alias.userId))
        .limit(1);
    }
  }

  await constantTimePadding(startedAt, 120);

  if (!row || row.status !== 'ACTIVE') {
    return NextResponse.json({ valid: false }, { status: 404 });
  }

  return NextResponse.json(
    {
      valid: true,
      canonicalCode: row.poBoxCode,
      destinationCitySlug: row.homeCitySlug,
      receivingPolicy: row.receivingPolicy,
      acceptsAnonymous: row.allowAnonymousMail && row.receivingPolicy === 'EVERYONE',
      hasPublicKey: Boolean(row.publicKeyJwk),
      keyVersion: row.keyVersion,
    },
    {
      headers: {
        'Cache-Control': 'private, max-age=120',
      },
    }
  );
}
