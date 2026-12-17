import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  contacts,
  letters,
  outboxEvents,
  userBlockedSenders,
  userMailboxCounters,
  userPoBoxAliases,
  users,
} from '@/db/schema';
import { auth } from '@/lib/auth';
import {
  evaluateReceivingDecision,
  isAcceptedPoBoxCode,
  isValidEmailAddress,
  normalizePoBoxCode,
  RECALL_WINDOW_MS,
} from '@/lib/postal/addressing';
import { calculate1886Transit } from '@/lib/postal/transit';
import { constantTimePadding, hashAnonFingerprint, hashEmailLookup } from '@/lib/security/crypto';
import { getClientIp, readJsonBody } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { dispatchLetterSchema } from '@/lib/security/validation';
import type { ReceivingPolicy } from '@/types/postal';

async function resolveUserByPoBoxOrAlias(
  normalizedCode: string
): Promise<typeof users.$inferSelect | undefined> {
  const [direct] = await db
    .select()
    .from(users)
    .where(eq(users.poBoxCode, normalizedCode))
    .limit(1);
  if (direct) return direct;

  const [aliasRow] = await db
    .select({ userId: userPoBoxAliases.userId })
    .from(userPoBoxAliases)
    .where(eq(userPoBoxAliases.poBoxCode, normalizedCode))
    .limit(1);
  if (!aliasRow) return undefined;

  const [aliasedUser] = await db
    .select()
    .from(users)
    .where(eq(users.id, aliasRow.userId))
    .limit(1);
  return aliasedUser;
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  try {
    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = dispatchLetterSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid letter payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const session = await auth.api.getSession({ headers: request.headers });
    const isAnon = input.anonymous || !session?.user;

    const ip = getClientIp(request);
    const ua = request.headers.get('user-agent') || 'unknown';
    const anonFpHash = isAnon ? hashAnonFingerprint(ip, ua) : null;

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

    if (!input.recipientIdentifier) {
      return NextResponse.json(
        { error: 'Recipient PO Box code or email address is required.' },
        { status: 400 }
      );
    }

    let recipientUser: typeof users.$inferSelect | undefined;
    let recipientEmailHash: string | null = null;
    let recipientPoBoxCode: string | null = null;

    const ident = input.recipientIdentifier.trim();
    if (ident.includes('@')) {
      if (!isValidEmailAddress(ident)) {
        return NextResponse.json({ error: 'Invalid recipient email address.' }, { status: 400 });
      }
      recipientEmailHash = hashEmailLookup(ident);
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.emailLookupHash, recipientEmailHash))
        .limit(1);
      recipientUser = rows[0];
    } else {
      if (!isAcceptedPoBoxCode(ident)) {
        return NextResponse.json({ error: 'Invalid PO Box code format.' }, { status: 400 });
      }
      recipientPoBoxCode = normalizePoBoxCode(ident);
      recipientUser = await resolveUserByPoBoxOrAlias(recipientPoBoxCode);
    }

    if (!recipientUser && !recipientEmailHash) {
      const fallbackTransit = calculate1886Transit(input.senderCity, input.recipientCity);
      const fallbackArrival = new Date(Date.now() + fallbackTransit.durationMs);
      if (isAnon) {
        await constantTimePadding(startedAt, 150);
        return NextResponse.json(
          {
            status: 'accepted',
            letterId: null,
            encrypted: input.encryptionVersion === 1,
            carrier: fallbackTransit.carrier,
            postage: fallbackTransit.postage,
            arrivesAt: fallbackArrival.toISOString(),
          },
          { status: 202 }
        );
      }
      return NextResponse.json({ error: 'Recipient PO Box not found.' }, { status: 404 });
    }

    let deliveryState: string = 'PENDING_CLAIM';

    if (recipientUser) {
      const isSelf = !isAnon && session!.user.id === recipientUser.id;

      let isBlocked = false;
      if (isAnon && anonFpHash) {
        const blocked = await db
          .select({ id: userBlockedSenders.id })
          .from(userBlockedSenders)
          .where(
            and(
              eq(userBlockedSenders.userId, recipientUser.id),
              eq(userBlockedSenders.blockedAnonFpHash, anonFpHash)
            )
          )
          .limit(1);
        isBlocked = blocked.length > 0;
      } else if (!isAnon && session?.user) {
        const blocked = await db
          .select({ id: userBlockedSenders.id })
          .from(userBlockedSenders)
          .where(
            and(
              eq(userBlockedSenders.userId, recipientUser.id),
              eq(userBlockedSenders.blockedUserId, session.user.id)
            )
          )
          .limit(1);
        isBlocked = blocked.length > 0;
      }

      const policy: ReceivingPolicy = recipientUser.receivingPolicy ?? 'EVERYONE';

      let isContact = false;
      if (!isAnon && session?.user && policy === 'CONTACTS_ONLY') {
        const [senderRow] = await db
          .select({ poBoxCode: users.poBoxCode })
          .from(users)
          .where(eq(users.id, session.user.id))
          .limit(1);
        if (senderRow?.poBoxCode) {
          const [contactRow] = await db
            .select({ contactId: contacts.contactId })
            .from(contacts)
            .where(
              and(
                eq(contacts.userId, recipientUser.id),
                eq(contacts.poBoxCode, senderRow.poBoxCode)
              )
            )
            .limit(1);
          isContact = Boolean(contactRow);
        }
      }

      let withinAnonCap = true;
      if (isAnon && recipientUser.allowAnonymousMail) {
        if (recipientUser.anonDailyCap <= 0) {
          withinAnonCap = false;
        } else {
          const shield = await checkRateLimit(
            `rl:inbox:anon_rcpt:${recipientUser.id}`,
            recipientUser.anonDailyCap,
            recipientUser.anonDailyCap / 86400
          );
          withinAnonCap = shield.allowed;
        }
      }

      const decision = evaluateReceivingDecision({
        isAnon,
        isSelf,
        isBlocked,
        isContact,
        policy,
        allowAnonymousMail: recipientUser.allowAnonymousMail,
        withinAnonCap,
      });

      if (decision.outcome === 'REJECT') {
        const message =
          decision.reason === 'SELF_SEND_FORBIDDEN'
            ? 'You cannot dispatch a letter to your own PO Box.'
            : 'This correspondent has paused incoming mail.';
        return NextResponse.json({ error: message, code: decision.reason }, { status: decision.httpStatus ?? 403 });
      }

      deliveryState = decision.deliveryState ?? 'QUEUED';
    }

    const effectiveRecipientCity = recipientUser?.homeCitySlug || input.recipientCity;
    const transit = calculate1886Transit(input.senderCity, effectiveRecipientCity);
    const sentAt = new Date();
    const arrivesAt = new Date(sentAt.getTime() + transit.durationMs);
    const recallUntil = new Date(sentAt.getTime() + RECALL_WINDOW_MS);

    const isEncrypted = input.encryptionVersion === 1;
    const wordCount = isEncrypted
      ? input.wordCount
      : input.body.split(/\s+/).filter(Boolean).length;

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
          recipientPoBoxCode: recipientUser?.poBoxCode ?? recipientPoBoxCode,
          recipientEmailHash,
          recipientDisplayName: input.recipientName,
          recipientCitySlug: effectiveRecipientCity,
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

      if (inserted && recipientUser && deliveryState === 'QUEUED') {
        await tx
          .update(userMailboxCounters)
          .set({
            inTransitCount: sql`${userMailboxCounters.inTransitCount} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(userMailboxCounters.userId, recipientUser.id));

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

    if (isAnon) {
      await constantTimePadding(startedAt, 150);
    }

    return NextResponse.json(
      {
        status: 'accepted',
        letterId: created?.letterId ?? null,
        deliveryState: isAnon ? 'QUEUED' : deliveryState,
        destinationCitySlug: effectiveRecipientCity,
        encrypted: isEncrypted,
        carrier: transit.carrier,
        postage: transit.postage,
        arrivesAt: arrivesAt.toISOString(),
        recallUntil: !isAnon && deliveryState === 'QUEUED' ? recallUntil.toISOString() : null,
      },
      { status: 202 }
    );
  } catch (err) {
    console.error('Dispatch error:', err);
    return NextResponse.json({ error: 'Unable to dispatch letter' }, { status: 500 });
  }
}
