import { NextRequest, NextResponse } from 'next/server';
import { and, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import { letters, userMailboxCounters } from '@/db/schema';
import { auth } from '@/lib/auth';
import { UNDISCLOSED_ORIGIN_SLUG } from '@/lib/postal/addressing';
import {
  constantTimePadding,
  hashAnonFingerprint,
  hashAnonReplyToken,
} from '@/lib/security/crypto';
import { getClientIp, readJsonBody } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const claimSchema = z.object({
  tokens: z.array(z.string().trim().min(12).max(128)).min(1).max(15),
  openedReplyIds: z.array(z.string().uuid()).max(200).optional(),
  archivedReplyIds: z.array(z.string().uuid()).max(200).optional(),
});

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const startedAt = Date.now();
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const ip = getClientIp(request);
    const ua = request.headers.get('user-agent') || 'unknown';
    const fp = hashAnonFingerprint(ip, ua);
    const userRl = await checkPersistentRateLimit(
      `rl:coupon:claim:usr:${session.user.id}`,
      10,
      900
    );
    const ipRl = await checkPersistentRateLimit(
      `rl:coupon:claim:ip:${fp}`,
      20,
      900
    );
    if (!userRl.allowed || !ipRl.allowed) {
      await constantTimePadding(startedAt, 80);
      return NextResponse.json(
        { error: 'Too many claim attempts. Please wait before trying again.' },
        { status: 429 }
      );
    }

    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = claimSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid claim payload.' }, { status: 400 });
    }

    const validTokens = Array.from(
      new Set(parsed.data.tokens.filter((t) => t.startsWith('RC-')))
    ).slice(0, 15);
    if (validTokens.length === 0) {
      await constantTimePadding(startedAt, 80);
      return NextResponse.json({ claimedSent: 0, claimedReplies: 0 });
    }

    const hashes = validTokens.map((t) => hashAnonReplyToken(t));
    const userId = session.user.id;

    const result = await db.transaction(async (tx) => {
      const unclaimedOriginals = await tx
        .select({
          letterId: letters.letterId,
          senderCitySlug: letters.senderCitySlug,
          distanceKm: letters.distanceKm,
        })
        .from(letters)
        .where(
          and(
            inArray(letters.anonReplyTokenHash, hashes),
            isNull(letters.senderUserId)
          )
        );

      if (unclaimedOriginals.length === 0) {
        return { claimedSent: 0, claimedReplies: 0 };
      }

      const namedOriginals = unclaimedOriginals.filter(
        (r) => r.senderCitySlug && r.senderCitySlug !== UNDISCLOSED_ORIGIN_SLUG
      );
      const hiddenOriginals = unclaimedOriginals.filter(
        (r) => !r.senderCitySlug || r.senderCitySlug === UNDISCLOSED_ORIGIN_SLUG
      );

      if (namedOriginals.length > 0) {
        await tx
          .update(letters)
          .set({
            senderUserId: userId,
            anonReplyTokenHash: null,
            senderType: 'USER',
          })
          .where(inArray(letters.letterId, namedOriginals.map((r) => r.letterId)));
      }

      if (hiddenOriginals.length > 0) {
        await tx
          .update(letters)
          .set({
            senderUserId: userId,
            anonReplyTokenHash: null,
          })
          .where(inArray(letters.letterId, hiddenOriginals.map((r) => r.letterId)));
      }

      const originalIds = unclaimedOriginals.map((r) => r.letterId);
      const claimedReplyRows = await tx
        .update(letters)
        .set({
          recipientUserId: userId,
        })
        .where(
          and(
            inArray(letters.replyToLetterId, originalIds),
            isNull(letters.recipientUserId)
          )
        )
        .returning({
          letterId: letters.letterId,
          deliveryState: letters.deliveryState,
          distanceKm: letters.distanceKm,
          arrivesAt: letters.arrivesAt,
        });

      const openedIdSet = new Set(parsed.data.openedReplyIds ?? []);
      const archivedIdSet = new Set(parsed.data.archivedReplyIds ?? []);
      const now = new Date();
      const postStates = new Map<string, string>();
      const archivedToApply: string[] = [];
      const openedToApply: string[] = [];

      for (const r of claimedReplyRows) {
        const isInTransit = r.deliveryState === 'QUEUED' || r.deliveryState === 'IN_TRANSIT';
        if (!isInTransit && archivedIdSet.has(r.letterId)) {
          archivedToApply.push(r.letterId);
          postStates.set(r.letterId, 'ARCHIVED');
        } else if (!isInTransit && openedIdSet.has(r.letterId)) {
          openedToApply.push(r.letterId);
          postStates.set(r.letterId, 'OPENED');
        } else {
          postStates.set(r.letterId, r.deliveryState);
        }
      }

      if (archivedToApply.length > 0) {
        await tx
          .update(letters)
          .set({
            deliveryState: 'ARCHIVED',
            archivedAt: now,
            openedAt: sql`COALESCE(${letters.openedAt}, NOW())`,
            collectedAt: sql`COALESCE(${letters.collectedAt}, NOW())`,
          })
          .where(inArray(letters.letterId, archivedToApply));
      }

      if (openedToApply.length > 0) {
        await tx
          .update(letters)
          .set({
            deliveryState: 'OPENED',
            openedAt: sql`COALESCE(${letters.openedAt}, NOW())`,
            collectedAt: sql`COALESCE(${letters.collectedAt}, NOW())`,
          })
          .where(inArray(letters.letterId, openedToApply));
      }

      const sentDistanceDelta = unclaimedOriginals.reduce(
        (sum, r) => sum + Math.max(0, Number(r.distanceKm) || 0),
        0
      );
      const replyDistanceDelta = claimedReplyRows.reduce(
        (sum, r) => sum + Math.max(0, Number(r.distanceKm) || 0),
        0
      );
      let uncollectedDelta = 0;
      let keepsakeDelta = 0;
      let inTransitDelta = 0;
      for (const state of postStates.values()) {
        if (state === 'ARRIVED_AT_POSTBOX') uncollectedDelta += 1;
        else if (state === 'ARCHIVED') keepsakeDelta += 1;
        else if (state === 'QUEUED' || state === 'IN_TRANSIT') inTransitDelta += 1;
      }
      const totalDistanceDelta = sentDistanceDelta + replyDistanceDelta;

      await tx
        .insert(userMailboxCounters)
        .values({
          userId,
          sentCount: originalIds.length,
          receivedCount: claimedReplyRows.length,
          uncollectedCount: uncollectedDelta,
          keepsakeCount: keepsakeDelta,
          inTransitCount: inTransitDelta,
          totalDistanceKm: totalDistanceDelta,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: userMailboxCounters.userId,
          set: {
            sentCount: sql`${userMailboxCounters.sentCount} + ${originalIds.length}`,
            receivedCount: sql`${userMailboxCounters.receivedCount} + ${claimedReplyRows.length}`,
            uncollectedCount: sql`${userMailboxCounters.uncollectedCount} + ${uncollectedDelta}`,
            keepsakeCount: sql`${userMailboxCounters.keepsakeCount} + ${keepsakeDelta}`,
            inTransitCount: sql`${userMailboxCounters.inTransitCount} + ${inTransitDelta}`,
            totalDistanceKm: sql`${userMailboxCounters.totalDistanceKm} + ${totalDistanceDelta}`,
            updatedAt: now,
          },
        });

      return {
        claimedSent: originalIds.length,
        claimedReplies: claimedReplyRows.length,
      };
    });

    await constantTimePadding(startedAt, 80);
    return NextResponse.json(result, { status: 200 });
  });
}
