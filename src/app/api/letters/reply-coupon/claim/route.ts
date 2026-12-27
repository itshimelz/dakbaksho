import { NextRequest, NextResponse } from 'next/server';
import { and, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbSession } from '@/db';
import { letters } from '@/db/schema';
import { auth } from '@/lib/auth';
import { hashAnonReplyToken } from '@/lib/security/crypto';
import { readJsonBody } from '@/lib/security/http';

export const dynamic = 'force-dynamic';

const claimSchema = z.object({
  tokens: z.array(z.string().trim().min(12).max(128)).min(1).max(15),
});

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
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
      return NextResponse.json({ claimedSent: 0, claimedReplies: 0 });
    }

    const hashes = validTokens.map((t) => hashAnonReplyToken(t));
    const userId = session.user.id;

    const result = await db.transaction(async (tx) => {
      const unclaimedOriginals = await tx
        .select({ letterId: letters.letterId })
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

      const originalIds = unclaimedOriginals.map((r) => r.letterId);
      await tx
        .update(letters)
        .set({
          senderUserId: userId,
          anonReplyTokenHash: null,
        })
        .where(inArray(letters.letterId, originalIds));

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
        .returning({ letterId: letters.letterId });

      return {
        claimedSent: originalIds.length,
        claimedReplies: claimedReplyRows.length,
      };
    });

    return NextResponse.json(result, { status: 200 });
  });
}
