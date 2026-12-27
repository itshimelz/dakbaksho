import { NextRequest, NextResponse } from 'next/server';
import { and, asc, desc, eq, inArray, notInArray } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { letters } from '@/db/schema';
import {
  constantTimePadding,
  hashAnonFingerprint,
  hashAnonReplyToken,
} from '@/lib/security/crypto';
import { getClientIp } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

type OriginalDeliveryStatus = 'IN_TRANSIT' | 'ARRIVED' | 'OPENED' | 'RECALLED' | 'DISPATCHED';

function resolveOriginalStatus(
  deliveryState: string,
  arrivesAt: Date | string,
  openedAt: Date | string | null,
  nowMs: number
): OriginalDeliveryStatus {
  if (deliveryState === 'RECALLED') {
    return 'RECALLED';
  }
  if (deliveryState === 'QUARANTINED') {
    return 'DISPATCHED';
  }
  if (openedAt || deliveryState === 'OPENED') {
    return 'OPENED';
  }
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

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const startedAt = Date.now();
    const token = (request.nextUrl.searchParams.get('token') ?? '').trim();

    if (!token || token.length < 12 || token.length > 128 || !token.startsWith('RC-')) {
      await constantTimePadding(startedAt, 140);
      return NextResponse.json({ valid: false, error: 'Invalid return coupon format.' }, { status: 400 });
    }

    const ip = getClientIp(request);
    const ua = request.headers.get('user-agent') || 'unknown';
    const fp = hashAnonFingerprint(ip, ua);
    const rl = await checkRateLimit(`rl:coupon:${fp}`, 20, 20 / 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { valid: false, error: 'Too many coupon checks. Please wait a moment.' },
        { status: 429 }
      );
    }

    const tokenHash = hashAnonReplyToken(token);
    const originals = await db
      .select({
        letterId: letters.letterId,
        sentAt: letters.sentAt,
        arrivesAt: letters.arrivesAt,
        openedAt: letters.openedAt,
        deliveryState: letters.deliveryState,
        carrierMode: letters.carrierMode,
        distanceKm: letters.distanceKm,
        senderDisplayName: letters.senderDisplayName,
        recipientDisplayName: letters.recipientDisplayName,
        recipientCitySlug: letters.recipientCitySlug,
      })
      .from(letters)
      .where(eq(letters.anonReplyTokenHash, tokenHash))
      .orderBy(desc(letters.sentAt))
      .limit(50);

    const original = originals[0];
    if (!original) {
      await constantTimePadding(startedAt, 140);
      return NextResponse.json(
        { valid: false, error: 'Return coupon not found or expired.' },
        { status: 404 }
      );
    }

    const originalIds = originals.map((o) => o.letterId);
    const replies = await db
      .select({
        letterId: letters.letterId,
        replyToLetterId: letters.replyToLetterId,
        senderDisplayName: letters.senderDisplayName,
        carrierMode: letters.carrierMode,
        sentAt: letters.sentAt,
        arrivesAt: letters.arrivesAt,
        salutation: letters.salutation,
        bodyText: letters.bodyText,
        closing: letters.closing,
      })
      .from(letters)
      .where(
        and(
          inArray(letters.replyToLetterId, originalIds),
          notInArray(letters.deliveryState, ['RECALLED', 'QUARANTINED'])
        )
      )
      .orderBy(asc(letters.sentAt))
      .limit(100);

    const nowMs = Date.now();
    const originalStatus = resolveOriginalStatus(
      original.deliveryState,
      original.arrivesAt,
      original.openedAt,
      nowMs
    );

    const formattedReplies = replies.map((row) => {
      const replyArrivesMs = new Date(row.arrivesAt).getTime();
      const inTransit = replyArrivesMs > nowMs;
      if (inTransit) {
        return {
          letterId: row.letterId,
          senderDisplayName: row.senderDisplayName,
          carrierMode: row.carrierMode,
          sentAt: row.sentAt,
          arrivesAt: row.arrivesAt,
          inTransit: true,
          salutation: null,
          bodyText: null,
          closing: null,
        };
      }
      return {
        letterId: row.letterId,
        senderDisplayName: row.senderDisplayName,
        carrierMode: row.carrierMode,
        sentAt: row.sentAt,
        arrivesAt: row.arrivesAt,
        inTransit: false,
        salutation: row.salutation,
        bodyText: row.bodyText,
        closing: row.closing,
      };
    });

    await constantTimePadding(startedAt, 140);

    return NextResponse.json({
      valid: true,
      serverNowMs: nowMs,
      original: {
        letterId: original.letterId,
        sentAt: original.sentAt,
        arrivesAt: original.arrivesAt,
        carrierMode: original.carrierMode,
        distanceKm: original.distanceKm,
        status: originalStatus,
        senderDisplayName: original.senderDisplayName,
        recipientDisplayName: original.recipientDisplayName,
        recipientCitySlug: original.recipientCitySlug,
      },
      replies: formattedReplies,
    });
  });
}
