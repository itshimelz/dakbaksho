import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { userPoBoxAliases, users } from '@/db/schema';
import { auth } from '@/lib/auth';
import { buildCanonicalPoBoxCode } from '@/lib/postal/addressing';
import { formatPostalEmail } from '@/lib/postal/handles';
import { CACHE_CONTROL, readJsonBody, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { checkNameModeration } from '@/lib/security/moderation-store';
import { updatePreferencesSchema } from '@/lib/security/validation';

export async function GET(request: NextRequest) {
  const response = await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [row] = await db
      .select({
        name: users.name,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
        homeCitySlug: users.homeCitySlug,
        receivingPolicy: users.receivingPolicy,
        allowAnonymousMail: users.allowAnonymousMail,
        hideHandle: users.hideHandle,
        nameVisibility: users.nameVisibility,
        anonDailyCap: users.anonDailyCap,
        defaultPaper: users.defaultPaper,
        defaultFrame: users.defaultFrame,
        defaultInk: users.defaultInk,
        defaultFont: users.defaultFont,
      })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);

    if (!row) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const aliases = await db
      .select({
        poBoxCode: userPoBoxAliases.poBoxCode,
        retiredAt: userPoBoxAliases.retiredAt,
      })
      .from(userPoBoxAliases)
      .where(eq(userPoBoxAliases.userId, session.user.id));

    return NextResponse.json({
      preferences: {
        ...row,
        postalEmail: row.handle ? formatPostalEmail(row.handle) : null,
      },
      aliases,
    });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}

export async function PATCH(request: NextRequest) {
  const response = await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rl = await checkRateLimit(`rl:prefs:${session.user.id}`, 20, 20 / 300);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many preference updates.' }, { status: 429 });
  }

  const rawBody = await readJsonBody(request);
  if (!rawBody.ok) {
    return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
  }

  const parsed = updatePreferencesSchema.safeParse(rawBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid preferences payload', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;

  if (data.name !== undefined) {
    const nameCheck = await checkNameModeration({ name: data.name });
    if (!nameCheck.allowed) {
      return NextResponse.json(
        { error: 'That display name is not permitted on Dakbaksho. Please choose a respectful name.' },
        { status: 400 }
      );
    }
  }

  const updated = await db.transaction(async (tx) => {
    const [current] = await tx
      .select({
        poBoxCode: users.poBoxCode,
        homeCitySlug: users.homeCitySlug,
      })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);

    if (!current) return null;

    const targetCity = data.homeCitySlug ?? current.homeCitySlug;
    let nextPoBoxCode = current.poBoxCode;

    if (data.rotatePoBox || (data.homeCitySlug && data.homeCitySlug !== current.homeCitySlug)) {
      nextPoBoxCode = buildCanonicalPoBoxCode(targetCity);
      await tx
        .insert(userPoBoxAliases)
        .values({
          userId: session.user.id,
          poBoxCode: current.poBoxCode,
        })
        .onConflictDoNothing();
    }

      const [row] = await tx
        .update(users)
        .set({
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.receivingPolicy !== undefined
            ? {
                receivingPolicy: data.receivingPolicy,
                allowAnonymousMail: data.receivingPolicy === 'EVERYONE',
              }
            : data.allowAnonymousMail !== undefined
              ? { allowAnonymousMail: data.allowAnonymousMail }
              : {}),
          ...(data.hideHandle !== undefined ? { hideHandle: data.hideHandle } : {}),
          ...(data.nameVisibility !== undefined ? { nameVisibility: data.nameVisibility } : {}),
          ...(data.anonDailyCap !== undefined ? { anonDailyCap: data.anonDailyCap } : {}),
          ...(data.homeCitySlug !== undefined ? { homeCitySlug: data.homeCitySlug } : {}),
          ...(data.defaultPaper !== undefined ? { defaultPaper: data.defaultPaper } : {}),
          ...(data.defaultFrame !== undefined ? { defaultFrame: data.defaultFrame } : {}),
          ...(data.defaultInk !== undefined ? { defaultInk: data.defaultInk } : {}),
          ...(data.defaultFont !== undefined ? { defaultFont: data.defaultFont } : {}),
          poBoxCode: nextPoBoxCode,
          updatedAt: new Date(),
        })
        .where(eq(users.id, session.user.id))
        .returning({
          name: users.name,
          poBoxCode: users.poBoxCode,
          homeCitySlug: users.homeCitySlug,
          receivingPolicy: users.receivingPolicy,
          allowAnonymousMail: users.allowAnonymousMail,
          hideHandle: users.hideHandle,
          nameVisibility: users.nameVisibility,
          anonDailyCap: users.anonDailyCap,
          defaultPaper: users.defaultPaper,
          defaultFrame: users.defaultFrame,
          defaultInk: users.defaultInk,
          defaultFont: users.defaultFont,
        });

      return row;
    });

    if (!updated) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json({ preferences: updated });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
