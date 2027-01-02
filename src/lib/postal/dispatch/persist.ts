import { sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  letters,
  notifications,
  outboxEvents,
  userMailboxCounters,
} from '@/db/schema';
import type { TransitEstimate } from '@/lib/postal/transit';
import type {
  DispatchInput,
  DispatchSessionUser,
  ResolvedRecipientData,
} from '@/lib/postal/dispatch/types';

export async function persistDispatchedLetter(params: {
  input: DispatchInput;
  sessionUser: DispatchSessionUser | null;
  isAnon: boolean;
  hideOrigin: boolean;
  anonFpHash: string | null;
  senderPostalAddress: string | null;
  resolvedSenderDisplayName: string;
  senderGuestDeskId: string | null;
  anonReplyTokenHash: string | null;
  recipientData: ResolvedRecipientData;
  effectiveRecipientCity: string;
  transit: TransitEstimate;
  sentAt: Date;
  arrivesAt: Date;
  isEncrypted: boolean;
  wordCount: number;
  deliveryState: string;
  dispatchNotifCopy: { title: string; message: string };
}): Promise<typeof letters.$inferSelect | undefined> {
  const {
    input,
    sessionUser,
    isAnon,
    hideOrigin,
    anonFpHash,
    senderPostalAddress,
    resolvedSenderDisplayName,
    senderGuestDeskId,
    anonReplyTokenHash,
    recipientData,
    effectiveRecipientCity,
    transit,
    sentAt,
    arrivesAt,
    isEncrypted,
    wordCount,
    deliveryState,
    dispatchNotifCopy,
  } = params;

  const {
    recipientUser,
    recipientEmailHash,
    recipientPoBoxCode,
    recipientPostalAddress,
    recipientGuestDeskId,
    couponTargetDisplayName,
    hideReplyDestination,
    validatedReplyToLetterId,
  } = recipientData;

  return db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(letters)
      .values({
        sentAt,
        clientDispatchId: input.clientDispatchId,
        senderType: isAnon ? 'ANONYMOUS' : 'USER',
        isAnonymous: hideOrigin,
        senderUserId: sessionUser ? sessionUser.id : null,
        senderGuestDeskId,
        senderPostalAddress: input.anonymous ? null : senderPostalAddress,
        senderGuestSessionHash: null,
        senderDisplayName: resolvedSenderDisplayName,
        senderCitySlug: input.senderCity,
        senderAnonFpHash: anonFpHash,
        anonReplyTokenHash,
        recipientUserId: recipientUser?.id ?? null,
        recipientGuestDeskId,
        hideDestination: hideReplyDestination,
        recipientPoBoxCode: input.replyViaCoupon
          ? null
          : (recipientUser?.poBoxCode ?? recipientPoBoxCode),
        recipientPostalAddress,
        recipientEmailHash,
        recipientDisplayName:
          couponTargetDisplayName ||
          input.recipientName ||
          (recipientUser?.hideHandle ? undefined : recipientPostalAddress) ||
          recipientPoBoxCode ||
          'Correspondent',
        recipientCitySlug: effectiveRecipientCity,
        distanceKm: transit.distanceKm,
        leagues: transit.leagues,
        carrierMode: transit.carrier,
        totalHours: transit.totalHours,
        postageTariff: transit.postage,
        arrivesAt,
        salutation: input.encryptionVersion === 1 ? null : input.salutation,
        bodyText: input.encryptionVersion === 1 ? null : input.body,
        wordCount,
        closing: input.encryptionVersion === 1 ? null : input.closing,
        encryptionVersion: input.encryptionVersion === 1 ? 1 : 0,
        encryptedPayload: input.encryptionVersion === 1 ? input.encryptedPayload : null,
        payloadIv: input.encryptionVersion === 1 ? input.payloadIv : null,
        recipientWrappedKey: input.encryptionVersion === 1 ? input.recipientWrappedKey : null,
        senderWrappedKey: input.encryptionVersion === 1 ? (input.senderWrappedKey ?? null) : null,
        stationerySpec: input.stationery,
        replyToLetterId: validatedReplyToLetterId,
        deliveryState,
      })
      .onConflictDoNothing({ target: letters.clientDispatchId })
      .returning();

    if (inserted && sessionUser?.id) {
      const sentDistanceKm = inserted.distanceKm ?? 0;
      await tx
        .insert(userMailboxCounters)
        .values({
          userId: sessionUser.id,
          sentCount: 1,
          totalDistanceKm: sentDistanceKm,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userMailboxCounters.userId,
          set: {
            sentCount: sql`${userMailboxCounters.sentCount} + 1`,
            totalDistanceKm: sql`${userMailboxCounters.totalDistanceKm} + ${sentDistanceKm}`,
            updatedAt: new Date(),
          },
        });
    }

    if (inserted && recipientUser && deliveryState === 'QUEUED') {
      await tx
        .insert(userMailboxCounters)
        .values({
          userId: recipientUser.id,
          inTransitCount: 1,
          unreadNotifCount: 1,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userMailboxCounters.userId,
          set: {
            inTransitCount: sql`${userMailboxCounters.inTransitCount} + 1`,
            unreadNotifCount: sql`${userMailboxCounters.unreadNotifCount} + 1`,
            updatedAt: new Date(),
          },
        });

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

      await tx.insert(notifications).values({
        userId: recipientUser.id,
        letterId: inserted.letterId,
        title: dispatchNotifCopy.title,
        message: dispatchNotifCopy.message,
      });
    }

    return inserted;
  });
}
