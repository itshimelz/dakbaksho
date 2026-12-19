import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { users } from '@/db/schema';
import { auth } from '@/lib/auth';
import { readJsonBody } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { registerUserKeysSchema } from '@/lib/security/validation';

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [row] = await db
      .select({
        publicKeyJwk: users.publicKeyJwk,
        encryptedPrivateKey: users.encryptedPrivateKey,
        privateKeySalt: users.privateKeySalt,
        privateKeyIv: users.privateKeyIv,
        keyVersion: users.keyVersion,
      })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);

    if (!row || !row.publicKeyJwk) {
      return NextResponse.json({ configured: false }, { status: 200 });
    }

    return NextResponse.json({
      configured: true,
      publicKeyJwk: row.publicKeyJwk,
      encryptedPrivateKey: row.encryptedPrivateKey,
      privateKeySalt: row.privateKeySalt,
      privateKeyIv: row.privateKeyIv,
      keyVersion: row.keyVersion,
    });
  });
}

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit(`rl:keys:${session.user.id}`, 10, 10 / 600);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many key updates.' }, { status: 429 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = registerUserKeysSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid key bundle payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { publicKeyJwk, encryptedPrivateKey, privateKeySalt, privateKeyIv, keyVersion } =
      parsed.data;

    await db
      .update(users)
      .set({
        publicKeyJwk,
        encryptedPrivateKey,
        privateKeySalt,
        privateKeyIv,
        keyVersion,
        updatedAt: new Date(),
      })
      .where(eq(users.id, session.user.id));

    return NextResponse.json({ status: 'saved', keyVersion }, { status: 200 });
  });
}
