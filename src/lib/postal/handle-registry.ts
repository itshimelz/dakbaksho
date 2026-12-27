import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  letters,
  postalHandles,
  userMailboxCounters,
  userPoBoxAliases,
  users,
} from '@/db/schema';
import {
  formatPostalEmail,
  parsePostalAddress,
  PROVISIONAL_HOLD_MS,
  validateHandle,
} from './handles';
import { checkNameModeration } from '@/lib/security/moderation-store';

export function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: string; cause?: { code?: string } };
  return record.code === '23505' || record.cause?.code === '23505';
}

export interface HandleCheckResult {
  available: boolean;
  handle?: string;
  canonical?: string;
  postalEmail?: string;
  reason?: string;
  code?: string;
}

export async function checkHandleAvailability(
  rawHandle: string,
  options: { isGuest?: boolean; guestSessionHash?: string | null } = {}
): Promise<HandleCheckResult> {
  const validation = validateHandle(rawHandle, { isGuest: options.isGuest });
  if (!validation.valid || !validation.handle || !validation.canonical) {
    return {
      available: false,
      code: validation.code ?? 'INVALID_FORMAT',
      reason: validation.error ?? 'Invalid postal handle.',
    };
  }

  const modCheck = await checkNameModeration({
    handle: validation.handle,
    canonical: validation.canonical,
  });
  if (!modCheck.allowed) {
    return {
      available: false,
      handle: validation.handle,
      canonical: validation.canonical,
      postalEmail: validation.postalEmail,
      code: 'RESERVED_HANDLE',
      reason: 'This postal address is not permitted under Dakbaksho community safety guidelines.',
    };
  }

  const [existing] = await db
    .select({
      kind: postalHandles.kind,
      expiresAt: postalHandles.expiresAt,
      guestSessionHash: postalHandles.guestSessionHash,
    })
    .from(postalHandles)
    .where(eq(postalHandles.handleCanonical, validation.canonical))
    .limit(1);

  if (!existing) {
    return {
      available: true,
      handle: validation.handle,
      canonical: validation.canonical,
      postalEmail: validation.postalEmail,
    };
  }

  const now = new Date();
  if (existing.kind === 'PROVISIONAL') {
    const expired = !existing.expiresAt || existing.expiresAt <= now;
    const ownedBySameGuest =
      Boolean(options.guestSessionHash) &&
      existing.guestSessionHash === options.guestSessionHash;
    if (expired || ownedBySameGuest) {
      return {
        available: true,
        handle: validation.handle,
        canonical: validation.canonical,
        postalEmail: validation.postalEmail,
      };
    }
  }

  return {
    available: false,
    handle: validation.handle,
    canonical: validation.canonical,
    postalEmail: validation.postalEmail,
    code: existing.kind === 'RESERVED' || existing.kind === 'BANNED' ? 'RESERVED_HANDLE' : 'HANDLE_TAKEN',
    reason:
      existing.kind === 'RESERVED' || existing.kind === 'BANNED'
        ? 'This postal address is reserved by the Dakbaksho General Post Office.'
        : 'This @dakbaksho.org address is already claimed.',
  };
}

export interface ClaimHandleResult {
  ok: boolean;
  status: number;
  handle?: string;
  postalEmail?: string;
  expiresAt?: string | null;
  code?: string;
  error?: string;
}

export async function claimPermanentHandle(
  userId: string,
  rawHandle: string,
  guestSessionHash?: string | null
): Promise<ClaimHandleResult> {
  const validation = validateHandle(rawHandle, { isGuest: false });
  if (!validation.valid || !validation.handle || !validation.canonical) {
    return {
      ok: false,
      status: 400,
      code: validation.code ?? 'INVALID_FORMAT',
      error: validation.error ?? 'Invalid postal handle.',
    };
  }

  const modCheck = await checkNameModeration({
    handle: validation.handle,
    canonical: validation.canonical,
  });
  if (!modCheck.allowed) {
    return {
      ok: false,
      status: 400,
      code: 'RESERVED_HANDLE',
      error: 'This postal address is not permitted under Dakbaksho community safety guidelines.',
    };
  }

  const requireVerified = process.env.REQUIRE_VERIFIED_EMAIL === 'true';

  try {
    return await db.transaction(async (tx) => {
      const locked = await tx.execute(
        sql`SELECT id, handle, email_verified FROM users WHERE id = ${userId} FOR UPDATE`
      );
      const userRow = (
        locked.rows as Array<{ id: string; handle: string | null; email_verified: boolean }>
      )[0];

      if (!userRow) {
        return { ok: false, status: 404, code: 'USER_NOT_FOUND', error: 'Account not found.' };
      }
      if (userRow.handle) {
        return {
          ok: false,
          status: 409,
          code: 'HANDLE_IMMUTABLE',
          error: `Your permanent postal address (${formatPostalEmail(userRow.handle)}) is already locked and cannot be renamed.`,
        };
      }
      if (requireVerified && !userRow.email_verified) {
        return {
          ok: false,
          status: 403,
          code: 'EMAIL_VERIFICATION_REQUIRED',
          error: 'Verify your account email before locking a permanent @dakbaksho.org address.',
        };
      }

      const [claimed] = await tx
        .insert(postalHandles)
        .values({
          handleCanonical: validation.canonical!,
          handle: validation.handle!,
          kind: 'ACTIVE',
          ownerUserId: userId,
          guestSessionHash: null,
          expiresAt: null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: postalHandles.handleCanonical,
          set: {
            handle: validation.handle!,
            kind: 'ACTIVE',
            ownerUserId: userId,
            guestSessionHash: null,
            expiresAt: null,
            updatedAt: new Date(),
          },
          setWhere: and(
            eq(postalHandles.kind, 'PROVISIONAL'),
            or(
              sql`${postalHandles.expiresAt} <= NOW()`,
              eq(postalHandles.ownerUserId, userId),
              guestSessionHash
                ? eq(postalHandles.guestSessionHash, guestSessionHash)
                : sql`false`
            )
          ),
        })
        .returning({ handle: postalHandles.handle });

      if (!claimed) {
        return {
          ok: false,
          status: 409,
          code: 'HANDLE_TAKEN',
          error: 'This @dakbaksho.org address is already claimed or reserved.',
        };
      }

      const [updatedUser] = await tx
        .update(users)
        .set({
          handle: validation.handle!,
          handleCanonical: validation.canonical!,
          updatedAt: new Date(),
        })
        .where(and(eq(users.id, userId), isNull(users.handle)))
        .returning({ handle: users.handle });

      if (!updatedUser) {
        throw new Error('HANDLE_IMMUTABLE_CONFLICT');
      }

      const postalEmail = formatPostalEmail(validation.handle!);
      if (guestSessionHash) {
        await tx
          .update(letters)
          .set({ senderUserId: userId, senderType: 'USER' })
          .where(
            and(
              eq(letters.senderGuestSessionHash, guestSessionHash),
              isNull(letters.senderUserId)
            )
          );
      }

      const claimedIncoming = await tx
        .update(letters)
        .set({
          recipientUserId: userId,
          version: sql`${letters.version} + 1`,
        })
        .where(
          and(
            eq(letters.recipientPostalAddress, postalEmail),
            isNull(letters.recipientUserId)
          )
        )
        .returning({ deliveryState: letters.deliveryState });

      if (claimedIncoming.length > 0) {
        const arrived = claimedIncoming.filter(
          (r) => r.deliveryState === 'ARRIVED_AT_POSTBOX'
        ).length;
        const inTransit = claimedIncoming.filter(
          (r) => r.deliveryState === 'QUEUED' || r.deliveryState === 'IN_TRANSIT'
        ).length;
        await tx
          .update(userMailboxCounters)
          .set({
            uncollectedCount: sql`${userMailboxCounters.uncollectedCount} + ${arrived}`,
            inTransitCount: sql`${userMailboxCounters.inTransitCount} + ${inTransit}`,
            updatedAt: new Date(),
          })
          .where(eq(userMailboxCounters.userId, userId));
      }

      return {
        ok: true,
        status: 200,
        handle: validation.handle!,
        postalEmail,
        expiresAt: null,
      };
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return {
        ok: false,
        status: 409,
        code: 'HANDLE_TAKEN',
        error: 'This @dakbaksho.org address was just claimed by another correspondent.',
      };
    }
    throw err;
  }
}

export async function claimProvisionalGuestHandle(
  guestSessionHash: string,
  rawHandle: string
): Promise<ClaimHandleResult> {
  const validation = validateHandle(rawHandle, { isGuest: true });
  if (!validation.valid || !validation.handle || !validation.canonical) {
    return {
      ok: false,
      status: 400,
      code: validation.code ?? 'INVALID_FORMAT',
      error: validation.error ?? 'Invalid postal handle.',
    };
  }

  const modCheck = await checkNameModeration({
    handle: validation.handle,
    canonical: validation.canonical,
  });
  if (!modCheck.allowed) {
    return {
      ok: false,
      status: 400,
      code: 'RESERVED_HANDLE',
      error: 'This postal address is not permitted under Dakbaksho community safety guidelines.',
    };
  }

  const expiresAt = new Date(Date.now() + PROVISIONAL_HOLD_MS);

  try {
    return await db.transaction(async (tx) => {
      const existingGuestHold = await tx
        .select({
          handle: postalHandles.handle,
          handleCanonical: postalHandles.handleCanonical,
          expiresAt: postalHandles.expiresAt,
        })
        .from(postalHandles)
        .where(
          and(
            eq(postalHandles.guestSessionHash, guestSessionHash),
            eq(postalHandles.kind, 'PROVISIONAL'),
            gt(postalHandles.expiresAt, new Date())
          )
        )
        .limit(1);

      if (existingGuestHold.length > 0) {
        const held = existingGuestHold[0];
        if (held.handleCanonical !== validation.canonical) {
          return {
            ok: false,
            status: 409,
            code: 'GUEST_HOLD_EXISTS',
            error: `You already hold ${formatPostalEmail(held.handle)} as a guest. Create an account to lock it permanently and send more letters.`,
          };
        }
        return {
          ok: true,
          status: 200,
          handle: held.handle,
          postalEmail: formatPostalEmail(held.handle),
          expiresAt: held.expiresAt?.toISOString() ?? expiresAt.toISOString(),
        };
      }

      const [claimed] = await tx
        .insert(postalHandles)
        .values({
          handleCanonical: validation.canonical!,
          handle: validation.handle!,
          kind: 'PROVISIONAL',
          ownerUserId: null,
          guestSessionHash,
          expiresAt,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: postalHandles.handleCanonical,
          set: {
            handle: validation.handle!,
            kind: 'PROVISIONAL',
            ownerUserId: null,
            guestSessionHash,
            expiresAt,
            updatedAt: new Date(),
          },
          setWhere: and(
            eq(postalHandles.kind, 'PROVISIONAL'),
            sql`${postalHandles.expiresAt} <= NOW()`
          ),
        })
        .returning({
          handle: postalHandles.handle,
          expiresAt: postalHandles.expiresAt,
        });

      if (!claimed) {
        return {
          ok: false,
          status: 409,
          code: 'HANDLE_TAKEN',
          error: 'This @dakbaksho.org address is already taken or reserved.',
        };
      }

      return {
        ok: true,
        status: 200,
        handle: claimed.handle,
        postalEmail: formatPostalEmail(claimed.handle),
        expiresAt: claimed.expiresAt?.toISOString() ?? expiresAt.toISOString(),
      };
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return {
        ok: false,
        status: 409,
        code: 'HANDLE_TAKEN',
        error: 'This @dakbaksho.org address was just claimed.',
      };
    }
    throw err;
  }
}

export async function promoteGuestHandleToUser(
  userId: string,
  guestSessionHash: string
): Promise<{ promoted: boolean; handle?: string; postalEmail?: string }> {
  const [held] = await db
    .select({ handle: postalHandles.handle })
    .from(postalHandles)
    .where(
      and(
        eq(postalHandles.guestSessionHash, guestSessionHash),
        eq(postalHandles.kind, 'PROVISIONAL'),
        gt(postalHandles.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!held) return { promoted: false };

  const res = await claimPermanentHandle(userId, held.handle, guestSessionHash);
  if (!res.ok) return { promoted: false };
  return { promoted: true, handle: res.handle, postalEmail: res.postalEmail };
}

export interface ResolvedRecipient {
  user?: typeof users.$inferSelect;
  provisionalHandle?: {
    handle: string;
    postalEmail: string;
    guestSessionHash: string | null;
  };
  poBoxCode?: string;
  postalAddress?: string;
  externalEmail?: string;
}

export async function resolveRecipientByAddress(
  rawAddress: string
): Promise<ResolvedRecipient | null> {
  const parsed = parsePostalAddress(rawAddress);
  if (parsed.kind === 'invalid') return null;

  if (parsed.kind === 'external_email') {
    return { externalEmail: parsed.email };
  }

  if (parsed.kind === 'po_box') {
    const [direct] = await db
      .select()
      .from(users)
      .where(eq(users.poBoxCode, parsed.code))
      .limit(1);
    if (direct) {
      return {
        user: direct,
        poBoxCode: direct.poBoxCode,
        postalAddress: direct.handle ? formatPostalEmail(direct.handle) : undefined,
      };
    }
    const [aliasedRow] = await db
      .select({ user: users })
      .from(userPoBoxAliases)
      .innerJoin(users, eq(userPoBoxAliases.userId, users.id))
      .where(eq(userPoBoxAliases.poBoxCode, parsed.code))
      .limit(1);
    if (!aliasedRow) return { poBoxCode: parsed.code };
    const aliasedUser = aliasedRow.user;
    return {
      user: aliasedUser,
      poBoxCode: aliasedUser.poBoxCode,
      postalAddress: aliasedUser.handle ? formatPostalEmail(aliasedUser.handle) : undefined,
    };
  }

  const [joined] = await db
    .select({
      handleRow: postalHandles,
      owner: users,
    })
    .from(postalHandles)
    .leftJoin(users, eq(postalHandles.ownerUserId, users.id))
    .where(eq(postalHandles.handleCanonical, parsed.canonical))
    .limit(1);

  if (!joined) {
    return { postalAddress: parsed.address };
  }

  const { handleRow, owner } = joined;

  if (handleRow.kind === 'ACTIVE' && handleRow.ownerUserId && owner) {
    return {
      user: owner,
      poBoxCode: owner.poBoxCode,
      postalAddress: formatPostalEmail(handleRow.handle),
    };
  }

  if (
    handleRow.kind === 'PROVISIONAL' &&
    handleRow.expiresAt &&
    handleRow.expiresAt > new Date()
  ) {
    return {
      provisionalHandle: {
        handle: handleRow.handle,
        postalEmail: formatPostalEmail(handleRow.handle),
        guestSessionHash: handleRow.guestSessionHash,
      },
      postalAddress: formatPostalEmail(handleRow.handle),
    };
  }

  return { postalAddress: parsed.address };
}
