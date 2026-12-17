import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { letters, outboxEvents, userBlockedSenders, users } from '@/db/schema';
import { auth } from '@/lib/auth';
import { calculate1886Transit } from '@/lib/postal/transit';
import { constantTimePadding, hashAnonFingerprint, hashEmailLookup } from '@/lib/security/crypto';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { dispatchLetterSchema } from '@/lib/security/validation';

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  try {
    const body = await request.json();
    const parsed = dispatchLetterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid letter payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const session = await auth.api.getSession({ headers: request.headers });
    const isAnon = input.anonymous || !session?.user;

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const ua = request.headers.get('user-agent') || 'unknown';
    const anonFpHash = isAnon ? hashAnonFingerprint(ip, ua) : null;

    // 1. Multi-tier Redis Lua Rate Limiting
    if (isAnon) {
      const rl = await checkRateLimit(`rl:dispatch:anon_ip:${anonFpHash}`, 2, 2 / 900);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Post box temporarily busy. Please wait before posting another anonymous letter.' },
          { status: 429 }
        );
      }
    } else {
      const rl = await checkRateLimit(`rl:dispatch:usr:${session!.user.id}`, 10, 10 / 600);
      if (!rl.allowed) {
        return NextResponse.json({ error: 'Dispatch rate limit reached.' }, { status: 429 });
      }
    }

    // 2. Resolve Recipient by PO Box Code or Blind Email Hash
    let recipientUser: typeof users.$inferSelect | undefined;
    let recipientEmailHash: string | null = null;
    let recipientPoBoxCode: string | null = null;

    if (input.recipientIdentifier) {
      const ident = input.recipientIdentifier.trim();
      if (ident.includes('@')) {
        recipientEmailHash = hashEmailLookup(ident);
        const rows = await db
          .select()
          .from(users)
          .where(eq(users.emailLookupHash, recipientEmailHash))
          .limit(1);
        recipientUser = rows[0];
      } else {
        recipientPoBoxCode = ident.toUpperCase();
        const rows = await db
          .select()
          .from(users)
          .where(eq(users.poBoxCode, recipientPoBoxCode))
          .limit(1);
        recipientUser = rows[0];
      }
    }

    // 3. Anonymous anti-enumeration & recipient shield checks
    let deliveryState: string = 'IN_TRANSIT';
    if (isAnon && recipientUser) {
      if (!recipientUser.allowAnonymousMail) {
        deliveryState = 'QUARANTINED';
      } else {
        const shield = await checkRateLimit(
          `rl:inbox:anon_rcpt:${recipientUser.id}`,
          recipientUser.anonDailyCap,
          recipientUser.anonDailyCap / 86400
        );
        if (!shield.allowed) deliveryState = 'QUARANTINED';

        const blocked = await db
          .select({ id: userBlockedSenders.id })
          .from(userBlockedSenders)
          .where(
            and(
              eq(userBlockedSenders.userId, recipientUser.id),
              eq(userBlockedSenders.blockedAnonFpHash, anonFpHash!)
            )
          )
          .limit(1);
        if (blocked.length > 0) deliveryState = 'QUARANTINED';
      }
    } else if (!recipientUser && recipientEmailHash) {
      deliveryState = 'PENDING_CLAIM';
    }

    const transit = calculate1886Transit(input.senderCity, input.recipientCity);
    const sentAt = new Date();
    const arrivesAt = new Date(sentAt.getTime() + transit.durationMs);

    const isEncrypted = input.encryptionVersion === 1;
    const wordCount = isEncrypted
      ? input.wordCount
      : input.body.split(/\s+/).filter(Boolean).length;

    // 4. Transactional Idempotent Insert + Outbox Event
    const created = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(letters)
        .values({
          sentAt,
          clientDispatchId: input.clientDispatchId,
          senderType: isAnon ? 'ANONYMOUS' : 'USER',
          senderUserId: isAnon ? null : session!.user.id,
          senderDisplayName: input.senderName,
          senderCitySlug: input.senderCity,
          senderAnonFpHash: anonFpHash,
          recipientUserId: recipientUser?.id ?? null,
          recipientPoBoxCode,
          recipientEmailHash,
          recipientDisplayName: input.recipientName,
          recipientCitySlug: input.recipientCity,
          distanceKm: transit.distanceKm,
          leagues: transit.leagues,
          carrierMode: transit.carrier,
          totalHours: transit.totalHours,
          postageTariff: transit.postage,
          arrivesAt,
          salutation: isEncrypted ? null : input.salutation,
          bodyText: isEncrypted ? null : input.body,
          wordCount,
          closing: isEncrypted ? null : input.closing,
          encryptionVersion: isEncrypted ? 1 : 0,
          encryptedPayload: isEncrypted ? input.encryptedPayload : null,
          payloadIv: isEncrypted ? input.payloadIv : null,
          recipientWrappedKey: isEncrypted ? input.recipientWrappedKey : null,
          senderWrappedKey: isEncrypted ? (input.senderWrappedKey ?? null) : null,
          stationerySpec: input.stationery,
          replyToLetterId: input.replyToLetterId ?? null,
          deliveryState,
        })
        .onConflictDoNothing({ target: letters.clientDispatchId })
        .returning();

      if (inserted && recipientUser && deliveryState === 'IN_TRANSIT') {
        await tx.insert(outboxEvents).values({
          aggregateType: 'LETTER',
          aggregateId: inserted.letterId,
          eventType: 'LETTER_DISPATCHED',
          payload: {
            letterId: inserted.letterId,
            recipientUserId: recipientUser.id,
            carrier: transit.carrier,
            arrivesAt: arrivesAt.toISOString(),
            encrypted: isEncrypted,
          },
        });
      }
      return inserted;
    });

    // Constant-time padding prevents account enumeration on anonymous dispatches
    if (isAnon) {
      await constantTimePadding(startedAt, 150);
    }

    return NextResponse.json(
      {
        status: 'accepted',
        letterId: created?.letterId ?? null,
        encrypted: isEncrypted,
        carrier: transit.carrier,
        postage: transit.postage,
        arrivesAt: arrivesAt.toISOString(),
      },
      { status: 202 }
    );
  } catch (err) {
    console.error('Dispatch error:', err);
    return NextResponse.json({ error: 'Unable to dispatch letter' }, { status: 500 });
  }
}
