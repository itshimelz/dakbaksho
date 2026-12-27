import { NextRequest, NextResponse } from 'next/server';
import { and, asc, desc, inArray, notInArray } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import { letters, users } from '@/db/schema';
import { formatPostalEmail } from '@/lib/postal/handles';
import {
  constantTimePadding,
  hashAnonFingerprint,
  hashAnonReplyToken,
} from '@/lib/security/crypto';
import { getClientIp, readJsonBody } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const syncSchema = z.object({
  tokens: z
    .array(z.string().trim().min(12).max(128))
    .min(1)
    .max(15),
});

type OriginalDeliveryStatus = 'IN_TRANSIT' | 'ARRIVED' | 'OPENED' | 'RECALLED' | 'DISPATCHED';

function resolveOriginalStatus(
  deliveryState: string,
  arrivesAt: Date | string,
  openedAt: Date | string | null,
  nowMs: number
): OriginalDeliveryStatus {
  if (deliveryState === 'RECALLED') return 'RECALLED';
  if (deliveryState === 'QUARANTINED') return 'DISPATCHED';
  if (openedAt || deliveryState === 'OPENED') return 'OPENED';
  const arrivesMs = new Date(arrivesAt).getTime();
  if (
    arrivesMs <= nowMs ||
    deliveryState === 'ARRIVED_AT_POSTBOX' ||
    deliveryState === 'COLLECTED'
  ) {
    return 'ARRIVED';
  }
  return 'IN_TRANSIT';
}

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const startedAt = Date.now();
    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = syncSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid coupon sync payload.' }, { status: 400 });
    }

    const ip = getClientIp(request);
    const ua = request.headers.get('user-agent') || 'unknown';
    const fp = hashAnonFingerprint(ip, ua);
    const rl = await checkRateLimit(`rl:coupon:sync:${fp}`, 40, 40 / 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many sync requests. Please wait a moment.' },
        { status: 429 }
      );
    }

    const validTokens = Array.from(
      new Set(parsed.data.tokens.filter((t) => t.startsWith('RC-')))
    ).slice(0, 15);

    if (validTokens.length === 0) {
      await constantTimePadding(startedAt, 80);
      return NextResponse.json({ serverNowMs: Date.now(), items: [] });
    }

    const hashToToken = new Map<string, string>();
    for (const token of validTokens) {
      hashToToken.set(hashAnonReplyToken(token), token);
    }
    const hashes = Array.from(hashToToken.keys());

    const originals = await db
      .select({
        letterId: letters.letterId,
        anonReplyTokenHash: letters.anonReplyTokenHash,
        sentAt: letters.sentAt,
        arrivesAt: letters.arrivesAt,
        openedAt: letters.openedAt,
        deliveryState: letters.deliveryState,
        carrierMode: letters.carrierMode,
        distanceKm: letters.distanceKm,
        postageTariff: letters.postageTariff,
        senderType: letters.senderType,
        senderDisplayName: letters.senderDisplayName,
        senderCitySlug: letters.senderCitySlug,
        recipientDisplayName: letters.recipientDisplayName,
        recipientCitySlug: letters.recipientCitySlug,
        stationerySpec: letters.stationerySpec,
      })
      .from(letters)
      .where(inArray(letters.anonReplyTokenHash, hashes))
      .orderBy(desc(letters.sentAt))
      .limit(120);

    if (originals.length === 0) {
      await constantTimePadding(startedAt, 80);
      return NextResponse.json({ serverNowMs: Date.now(), items: [] });
    }

    const originalIds = originals.map((o) => o.letterId);
    const replyRows = await db
      .select({
        letterId: letters.letterId,
        replyToLetterId: letters.replyToLetterId,
        senderType: letters.senderType,
        senderUserId: letters.senderUserId,
        senderPostalAddress: letters.senderPostalAddress,
        senderDisplayName: letters.senderDisplayName,
        senderCitySlug: letters.senderCitySlug,
        recipientDisplayName: letters.recipientDisplayName,
        recipientCitySlug: letters.recipientCitySlug,
        carrierMode: letters.carrierMode,
        distanceKm: letters.distanceKm,
        leagues: letters.leagues,
        totalHours: letters.totalHours,
        postageTariff: letters.postageTariff,
        sentAt: letters.sentAt,
        arrivesAt: letters.arrivesAt,
        salutation: letters.salutation,
        bodyText: letters.bodyText,
        closing: letters.closing,
        stationerySpec: letters.stationerySpec,
      })
      .from(letters)
      .where(
        and(
          inArray(letters.replyToLetterId, originalIds),
          notInArray(letters.deliveryState, ['RECALLED', 'QUARANTINED'])
        )
      )
      .orderBy(asc(letters.sentAt))
      .limit(200);

    const replySenderUserIds = Array.from(
      new Set(
        replyRows
          .filter((r) => r.senderType !== 'ANONYMOUS' && Boolean(r.senderUserId))
          .map((r) => r.senderUserId as string)
      )
    );
    const replySenderAddressById = new Map<string, string>();
    if (replySenderUserIds.length > 0) {
      const senderUsers = await db
        .select({
          id: users.id,
          poBoxCode: users.poBoxCode,
          handle: users.handle,
          hideHandle: users.hideHandle,
        })
        .from(users)
        .where(inArray(users.id, replySenderUserIds));
      for (const u of senderUsers) {
        const addr =
          !u.hideHandle && u.handle ? formatPostalEmail(u.handle) : u.poBoxCode;
        if (addr) {
          replySenderAddressById.set(u.id, addr);
        }
      }
    }

    const repliesByOriginal = new Map<string, typeof replyRows>();
    for (const row of replyRows) {
      if (!row.replyToLetterId) continue;
      const list = repliesByOriginal.get(row.replyToLetterId) ?? [];
      list.push(row);
      repliesByOriginal.set(row.replyToLetterId, list);
    }

    const nowMs = Date.now();
    const items = originals.map((orig) => {
      const token = orig.anonReplyTokenHash ? hashToToken.get(orig.anonReplyTokenHash) ?? '' : '';
      const origReplies = (repliesByOriginal.get(orig.letterId) ?? []).map((r) => {
        const replyArrivesMs = new Date(r.arrivesAt).getTime();
        const inTransit = replyArrivesMs > nowMs;
        const visibleSenderAddress =
          r.senderType === 'ANONYMOUS'
            ? null
            : (r.senderUserId ? replySenderAddressById.get(r.senderUserId) ?? null : null) ||
              r.senderPostalAddress ||
              null;
        return {
          letterId: r.letterId,
          replyToLetterId: orig.letterId,
          senderType: r.senderType,
          senderPostalAddress: visibleSenderAddress,
          senderDisplayName: r.senderDisplayName,
          senderCitySlug: r.senderCitySlug,
          recipientDisplayName: r.recipientDisplayName,
          recipientCitySlug: r.recipientCitySlug,
          carrierMode: r.carrierMode,
          distanceKm: r.distanceKm,
          leagues: r.leagues,
          totalHours: r.totalHours,
          postageTariff: r.postageTariff,
          sentAt: r.sentAt,
          arrivesAt: r.arrivesAt,
          inTransit,
          salutation: inTransit ? null : r.salutation,
          bodyText: inTransit ? null : r.bodyText,
          closing: inTransit ? null : r.closing,
          stationerySpec: r.stationerySpec,
        };
      });

      return {
        token,
        original: {
          letterId: orig.letterId,
          sentAt: orig.sentAt,
          arrivesAt: orig.arrivesAt,
          carrierMode: orig.carrierMode,
          distanceKm: orig.distanceKm,
          postageTariff: orig.postageTariff,
          senderType: orig.senderType,
          status: resolveOriginalStatus(orig.deliveryState, orig.arrivesAt, orig.openedAt, nowMs),
          senderDisplayName: orig.senderDisplayName,
          senderCitySlug: orig.senderCitySlug,
          recipientDisplayName: orig.recipientDisplayName,
          recipientCitySlug: orig.recipientCitySlug,
          stationerySpec: orig.stationerySpec,
        },
        replies: origReplies,
      };
    });

    await constantTimePadding(startedAt, 80);
    return NextResponse.json(
      { serverNowMs: nowMs, items },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}
