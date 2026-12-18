import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import { contacts } from '@/db/schema';
import { auth } from '@/lib/auth';
import { readJsonBody } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

const createContactSchema = z.object({
  name: z.string().trim().min(1).max(80),
  city: z.string().trim().min(2).max(48),
  poBox: z.string().trim().min(2).max(160),
});

const deleteContactSchema = z.object({
  name: z.string().trim().min(1).max(80),
  city: z.string().trim().min(2).max(48),
  poBox: z.string().trim().max(160).optional(),
});

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rl = await checkRateLimit(`rl:contacts:${session.user.id}`, 60, 1);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
  }

  const rows = await db
    .select({
      contactId: contacts.contactId,
      name: contacts.name,
      citySlug: contacts.citySlug,
      poBoxCode: contacts.poBoxCode,
      postalAddress: contacts.postalAddress,
    })
    .from(contacts)
    .where(eq(contacts.userId, session.user.id))
    .orderBy(desc(contacts.createdAt))
    .limit(200);

    return NextResponse.json({
      contacts: rows.map((r) => ({
        name: r.name,
        city: r.citySlug,
        poBox: r.postalAddress || r.poBoxCode || '',
      })),
    });
  });
}

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rl = await checkRateLimit(`rl:contacts:write:${session.user.id}`, 30, 30 / 300);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many contact updates.' }, { status: 429 });
  }

  const rawBody = await readJsonBody(request);
  if (!rawBody.ok) {
    return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
  }

  const parsed = createContactSchema.safeParse(rawBody.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid contact details.' }, { status: 400 });
  }

  const { name, city, poBox } = parsed.data;
  const isEmail = poBox.includes('@');
  const poBoxCode = isEmail ? null : poBox.toUpperCase();
  const postalAddress = isEmail ? poBox.toLowerCase() : null;

  const existing = await db
    .select({ contactId: contacts.contactId })
    .from(contacts)
    .where(
      and(
        eq(contacts.userId, session.user.id),
        or(
          and(eq(contacts.name, name), eq(contacts.citySlug, city)),
          ...(poBoxCode ? [eq(contacts.poBoxCode, poBoxCode)] : []),
          ...(postalAddress ? [eq(contacts.postalAddress, postalAddress)] : [])
        )
      )
    )
    .limit(1);

  if (existing[0]) {
    await db
      .update(contacts)
      .set({ name, citySlug: city, poBoxCode, postalAddress })
      .where(eq(contacts.contactId, existing[0].contactId));
  } else {
    await db.insert(contacts).values({
      userId: session.user.id,
      name,
      citySlug: city,
      poBoxCode,
      postalAddress,
    });
  }

    return NextResponse.json({
      ok: true,
      contact: {
        name,
        city,
        poBox: postalAddress || poBoxCode || poBox,
      },
    });
  });
}

export async function DELETE(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rawBody = await readJsonBody(request);
  if (!rawBody.ok) {
    return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
  }

  const parsed = deleteContactSchema.safeParse(rawBody.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid contact.' }, { status: 400 });
  }

  const { name, city } = parsed.data;
  await db
    .delete(contacts)
    .where(
      and(
        eq(contacts.userId, session.user.id),
        eq(contacts.name, name),
        eq(contacts.citySlug, city)
      )
    );

    return NextResponse.json({ ok: true });
  });
}
