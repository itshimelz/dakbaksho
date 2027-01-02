import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { users } from '@/db/schema';
import { auth } from '@/lib/auth';
import { CACHE_CONTROL, readJsonBody, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { registerUserKeysSchema, toggleE2eeSchema } from '@/lib/security/validation';

export async function GET(request: NextRequest) {
  const response = await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [row] = await db
      .select({
        e2eeEnabled: users.e2eeEnabled,
        publicKeyJwk: users.publicKeyJwk,
        encryptedPrivateKey: users.encryptedPrivateKey,
        privateKeySalt: users.privateKeySalt,
        privateKeyIv: users.privateKeyIv,
        keyVersion: users.keyVersion,
        keyHistory: users.keyHistory,
      })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);

    if (!row || !row.publicKeyJwk) {
      return NextResponse.json({ configured: false, e2eeEnabled: false, keyHistory: [] }, { status: 200 });
    }

    return NextResponse.json({
      configured: true,
      e2eeEnabled: Boolean(row.e2eeEnabled),
      publicKeyJwk: row.publicKeyJwk,
      encryptedPrivateKey: row.encryptedPrivateKey,
      privateKeySalt: row.privateKeySalt,
      privateKeyIv: row.privateKeyIv,
      keyVersion: row.keyVersion,
      keyHistory: Array.isArray(row.keyHistory) ? row.keyHistory : [],
    });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}

export async function POST(request: NextRequest) {
  const response = await withDbSession(async () => {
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

    const { publicKeyJwk, encryptedPrivateKey, privateKeySalt, privateKeyIv, keyVersion, e2eeEnabled } =
      parsed.data;

    const [existing] = await db
      .select({
        encryptedPrivateKey: users.encryptedPrivateKey,
        privateKeySalt: users.privateKeySalt,
        privateKeyIv: users.privateKeyIv,
        keyVersion: users.keyVersion,
        keyHistory: users.keyHistory,
      })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);

    const priorHistory = Array.isArray(existing?.keyHistory) ? existing.keyHistory : [];
    const nextHistory = [...priorHistory];
    let nextKeyVersion = keyVersion;

    if (
      existing?.encryptedPrivateKey &&
      existing.privateKeySalt &&
      existing.privateKeyIv
    ) {
      const prevVersion = existing.keyVersion ?? 1;
      const alreadyArchived = nextHistory.some(
        (entry) =>
          entry.keyVersion === prevVersion &&
          entry.encryptedPrivateKey === existing.encryptedPrivateKey
      );
      if (!alreadyArchived) {
        nextHistory.push({
          encryptedPrivateKey: existing.encryptedPrivateKey,
          privateKeySalt: existing.privateKeySalt,
          privateKeyIv: existing.privateKeyIv,
          keyVersion: prevVersion,
        });
      }
      if (nextKeyVersion <= prevVersion) {
        nextKeyVersion = Math.min(100, prevVersion + 1);
      }
    }

    const trimmedHistory = nextHistory.slice(-10);
    const nextEnabled = e2eeEnabled ?? true;

    await db
      .update(users)
      .set({
        e2eeEnabled: nextEnabled,
        publicKeyJwk,
        encryptedPrivateKey,
        privateKeySalt,
        privateKeyIv,
        keyVersion: nextKeyVersion,
        keyHistory: trimmedHistory,
        updatedAt: new Date(),
      })
      .where(eq(users.id, session.user.id));

    return NextResponse.json(
      {
        status: 'saved',
        keyVersion: nextKeyVersion,
        e2eeEnabled: nextEnabled,
        historyCount: trimmedHistory.length,
      },
      { status: 200 }
    );
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}

export async function PATCH(request: NextRequest) {
  const response = await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit(`rl:keys:toggle:${session.user.id}`, 20, 20 / 300);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many encryption preference updates.' }, { status: 429 });
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = toggleE2eeSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid toggle payload' }, { status: 400 });
    }

    const [row] = await db
      .select({
        publicKeyJwk: users.publicKeyJwk,
        keyVersion: users.keyVersion,
      })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);

    if (parsed.data.e2eeEnabled && !row?.publicKeyJwk) {
      return NextResponse.json(
        { error: 'Set up your encryption vault key before enabling end-to-end encryption.' },
        { status: 400 }
      );
    }

    await db
      .update(users)
      .set({
        e2eeEnabled: parsed.data.e2eeEnabled,
        updatedAt: new Date(),
      })
      .where(eq(users.id, session.user.id));

    return NextResponse.json(
      {
        status: 'updated',
        e2eeEnabled: parsed.data.e2eeEnabled,
        keyVersion: row?.keyVersion ?? 1,
      },
      { status: 200 }
    );
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
