import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { clientLetterColumns, letters } from '@/db/schema';
import { sanitizeLetterForClient } from '@/lib/postal/addressing';
import {
  constantTimePadding,
  hashAnonFingerprint,
  hashAnonReplyToken,
} from '@/lib/security/crypto';
import { getClientIp } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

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
    const [original] = await db
      .select({
        letterId: letters.letterId,
        sentAt: letters.sentAt,
        senderDisplayName: letters.senderDisplayName,
        recipientDisplayName: letters.recipientDisplayName,
        recipientCitySlug: letters.recipientCitySlug,
      })
      .from(letters)
      .where(eq(letters.anonReplyTokenHash, tokenHash))
      .limit(1);

    if (!original) {
      await constantTimePadding(startedAt, 140);
      return NextResponse.json(
        { valid: false, error: 'Return coupon not found or expired.' },
        { status: 404 }
      );
    }

    const replies = await db
      .select(clientLetterColumns)
      .from(letters)
      .where(eq(letters.replyToLetterId, original.letterId))
      .orderBy(asc(letters.sentAt))
      .limit(20);

    await constantTimePadding(startedAt, 140);

    return NextResponse.json({
      valid: true,
      original: {
        letterId: original.letterId,
        sentAt: original.sentAt,
        senderDisplayName: original.senderDisplayName,
        recipientDisplayName: original.recipientDisplayName,
        recipientCitySlug: original.recipientCitySlug,
      },
      replies: replies.map((row) => sanitizeLetterForClient(row)),
    });
  });
}
