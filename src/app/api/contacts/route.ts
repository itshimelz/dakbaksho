import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import { contacts, users } from '@/db/schema';
import { auth } from '@/lib/auth';
import { formatPostalEmail, parsePostalAddress } from '@/lib/postal/handles';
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
  const parsedAddr = parsePostalAddress(poBox);
  if (parsedAddr.kind !== 'po_box' && parsedAddr.kind !== 'postal_email') {
    return NextResponse.json(
      { error: 'Enter a valid PO Box code or @1886post.org address.' },
      { status: 400 }
    );
  }

  const poBoxCode = parsedAddr.kind === 'po_box' ? parsedAddr.code : null;
  const postalAddress = parsedAddr.kind === 'postal_email' ? parsedAddr.address : null;

  const [selfRow] = await db
    .select({ poBoxCode: users.poBoxCode, handle: users.handle })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);

  if (selfRow) {
    const selfEmail = selfRow.handle ? formatPostalEmail(selfRow.handle).toLowerCase() : null;
    if (
      (poBoxCode && selfRow.poBoxCode?.toUpperCase() === poBoxCode) ||
      (postalAddress && selfEmail === postalAddress)
    ) {
      return NextResponse.json(
        { error: 'You cannot add your own postal address as a contact.' },
        { status: 400 }
      );
    }
  }

  const matchCond = poBoxCode
    ? eq(contacts.poBoxCode, poBoxCode)
    : eq(contacts.postalAddress, postalAddress!);

  const existing = await db
    .select({ contactId: contacts.contactId })
    .from(contacts)
    .where(and(eq(contacts.userId, session.user.id), matchCond))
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

  const { name, city, poBox } = parsed.data;
  const trimmedAddr = poBox?.trim() ?? '';

  if (trimmedAddr) {
    const addrCond = trimmedAddr.includes('@')
      ? eq(contacts.postalAddress, trimmedAddr.toLowerCase())
      : eq(contacts.poBoxCode, trimmedAddr.toUpperCase());
    await db
      .delete(contacts)
      .where(and(eq(contacts.userId, session.user.id), addrCond));
  } else {
    await db
      .delete(contacts)
      .where(
        and(
          eq(contacts.userId, session.user.id),
          eq(contacts.name, name),
          eq(contacts.citySlug, city)
        )
      );
  }

    return NextResponse.json({ ok: true });
  });
}
