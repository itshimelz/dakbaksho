import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import { contacts, users } from '@/db/schema';
import { auth } from '@/lib/auth';
import { getPostalEmailCandidates } from '@/lib/postal/handles';
import { CACHE_CONTROL, readJsonBody, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

const deleteContactSchema = z.object({
  name: z.string().trim().min(1).max(80),
  city: z.string().trim().min(2).max(48),
  poBox: z.string().trim().max(160).optional(),
});

export async function GET(request: NextRequest) {
  const response = await withDbSession(async () => {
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
        poBoxCode: r.poBoxCode ?? null,
        postalAddress: r.postalAddress ?? null,
      })),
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
    return NextResponse.json(
      {
        error:
          'Direct contact adding is disabled. Send a contact request and wait for approval.',
      },
      { status: 403 }
    );
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}

export async function DELETE(request: NextRequest) {
  const response = await withDbSession(async () => {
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

    const [selfRow] = await db
      .select({ poBoxCode: users.poBoxCode, handle: users.handle })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);

    let deletedPeerPoBox: string | null = null;
    let deletedPeerPostal: string | null = null;

    if (trimmedAddr) {
      const addrCond = trimmedAddr.includes('@')
        ? inArray(contacts.postalAddress, getPostalEmailCandidates(trimmedAddr))
        : eq(contacts.poBoxCode, trimmedAddr.toUpperCase());
      const deleted = await db
        .delete(contacts)
        .where(and(eq(contacts.userId, session.user.id), addrCond))
        .returning({ poBoxCode: contacts.poBoxCode, postalAddress: contacts.postalAddress });
      if (deleted[0]) {
        deletedPeerPoBox = deleted[0].poBoxCode;
        deletedPeerPostal = deleted[0].postalAddress;
      } else if (trimmedAddr.includes('@')) {
        deletedPeerPostal = trimmedAddr.toLowerCase();
      } else {
        deletedPeerPoBox = trimmedAddr.toUpperCase();
      }
    } else {
      const deleted = await db
        .delete(contacts)
        .where(
          and(
            eq(contacts.userId, session.user.id),
            eq(contacts.name, name),
            eq(contacts.citySlug, city)
          )
        )
        .returning({ poBoxCode: contacts.poBoxCode, postalAddress: contacts.postalAddress });
      if (deleted[0]) {
        deletedPeerPoBox = deleted[0].poBoxCode;
        deletedPeerPostal = deleted[0].postalAddress;
      }
    }

    if (selfRow && (deletedPeerPoBox || deletedPeerPostal)) {
      const peerConds = [];
      if (deletedPeerPoBox) {
        peerConds.push(eq(users.poBoxCode, deletedPeerPoBox));
      }
      if (deletedPeerPostal) {
        const localHandle = deletedPeerPostal.split('@')[0];
        if (localHandle) {
          peerConds.push(eq(users.handle, localHandle));
        }
      }
      if (peerConds.length > 0) {
        const [peerUser] = await db
          .select({ id: users.id })
          .from(users)
          .where(peerConds.length === 1 ? peerConds[0] : or(...peerConds))
          .limit(1);

        if (peerUser && peerUser.id !== session.user.id) {
          const selfCandidates = selfRow.handle ? getPostalEmailCandidates(selfRow.handle) : [];
          const selfMatch = selfCandidates.length > 0
            ? or(
                eq(contacts.poBoxCode, selfRow.poBoxCode),
                inArray(contacts.postalAddress, selfCandidates)
              )
            : eq(contacts.poBoxCode, selfRow.poBoxCode);
          await db
            .delete(contacts)
            .where(and(eq(contacts.userId, peerUser.id), selfMatch));
        }
      }
    }

    return NextResponse.json({ ok: true });
  });
  return withCacheControl(response, CACHE_CONTROL.privateNoStore);
}
