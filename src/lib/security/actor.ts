import type { NextRequest } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { guestDesks } from '@/db/schema';
import { auth } from '@/lib/auth';
import { hashAnonReplyToken } from '@/lib/security/crypto';
import {
  generateSignedGuestCoupon,
  isServerSignedGuestCoupon,
  isValidCouponFormat,
} from '@/lib/security/guest-token';

export const GUEST_DESK_HEADER = 'x-guest-desk-token';

const LAST_SEEN_COOLDOWN_MS = 10 * 60_000;
const MAX_TRACKED_DESKS = 5_000;

const globalActorState = globalThis as unknown as {
  guestDeskLastSeenMs?: Map<string, number>;
};

export type PostalActor =
  | { scope: 'ACCOUNT'; userId: string; email: string | null }
  | { scope: 'GUEST'; guestDeskId: string; tokenHash: string }
  | { scope: 'UNINITIALIZED_GUEST' };

function shouldTouchLastSeen(deskId: string, nowMs: number): boolean {
  const store = (globalActorState.guestDeskLastSeenMs ??= new Map());
  const prev = store.get(deskId);
  if (prev !== undefined && nowMs - prev < LAST_SEEN_COOLDOWN_MS) {
    return false;
  }
  store.delete(deskId);
  store.set(deskId, nowMs);
  if (store.size > MAX_TRACKED_DESKS) {
    const oldest = store.keys().next().value;
    if (oldest !== undefined) {
      store.delete(oldest);
    }
  }
  return true;
}

export async function resolvePostalActor(request: NextRequest): Promise<PostalActor> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (session?.user?.id) {
    return {
      scope: 'ACCOUNT',
      userId: session.user.id,
      email: session.user.email ?? null,
    };
  }

  const rawToken = request.headers.get(GUEST_DESK_HEADER)?.trim() ?? '';
  if (!rawToken || !isValidCouponFormat(rawToken)) {
    return { scope: 'UNINITIALIZED_GUEST' };
  }

  const tokenHash = hashAnonReplyToken(rawToken);
  const [desk] = await db
    .select({ deskId: guestDesks.deskId })
    .from(guestDesks)
    .where(and(eq(guestDesks.tokenHash, tokenHash), isNull(guestDesks.claimedByUserId)))
    .limit(1);

  if (!desk) {
    return { scope: 'UNINITIALIZED_GUEST' };
  }

  if (shouldTouchLastSeen(desk.deskId, Date.now())) {
    void db
      .update(guestDesks)
      .set({ lastSeenAt: new Date() })
      .where(eq(guestDesks.deskId, desk.deskId))
      .catch(() => undefined);
  }

  return {
    scope: 'GUEST',
    guestDeskId: desk.deskId,
    tokenHash,
  };
}

export async function resolveOrCreateGuestDesk(rawToken?: string | null): Promise<{
  guestDeskId: string;
  token: string;
  tokenHash: string;
  isNew: boolean;
}> {
  const candidate = (rawToken ?? '').trim();
  if (candidate && isServerSignedGuestCoupon(candidate)) {
    const tokenHash = hashAnonReplyToken(candidate);
    const [existing] = await db
      .select({
        deskId: guestDesks.deskId,
        claimedByUserId: guestDesks.claimedByUserId,
      })
      .from(guestDesks)
      .where(eq(guestDesks.tokenHash, tokenHash))
      .limit(1);

    if (existing && !existing.claimedByUserId) {
      return {
        guestDeskId: existing.deskId,
        token: candidate,
        tokenHash,
        isNew: false,
      };
    }

    if (!existing) {
      const [inserted] = await db
        .insert(guestDesks)
        .values({ tokenHash })
        .onConflictDoNothing({ target: guestDesks.tokenHash })
        .returning({ deskId: guestDesks.deskId });

      if (inserted) {
        return {
          guestDeskId: inserted.deskId,
          token: candidate,
          tokenHash,
          isNew: false,
        };
      }

      const [raced] = await db
        .select({
          deskId: guestDesks.deskId,
          claimedByUserId: guestDesks.claimedByUserId,
        })
        .from(guestDesks)
        .where(eq(guestDesks.tokenHash, tokenHash))
        .limit(1);

      if (raced && !raced.claimedByUserId) {
        return {
          guestDeskId: raced.deskId,
          token: candidate,
          tokenHash,
          isNew: false,
        };
      }
    }
  }

  const freshToken = generateSignedGuestCoupon();
  const freshHash = hashAnonReplyToken(freshToken);
  const [created] = await db
    .insert(guestDesks)
    .values({ tokenHash: freshHash })
    .returning({ deskId: guestDesks.deskId });

  return {
    guestDeskId: created.deskId,
    token: freshToken,
    tokenHash: freshHash,
    isNew: true,
  };
}
