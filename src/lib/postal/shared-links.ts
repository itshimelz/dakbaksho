import { cache } from 'react';
import { and, desc, eq, gte, inArray, lt, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import { letters, sharedLetterLinks, users } from '@/db/schema';
import { formatPostalEmail } from '@/lib/postal/handles';
import {
  generateRecipientClaimToken,
  hashRecipientClaimToken,
  verifyRecipientClaimToken,
} from '@/lib/postal/shared-link-claim';
import {
  SHARED_LINK_DAILY_LIMIT,
  SHARED_LINK_MONTHLY_LIMIT,
  type CreateSharedLetterResponse,
  type OpenSealedLinkResponse,
  type ProfileSharedLinksResponse,
  type PublicSealedLinkPayload,
  type SharedLinkListItem,
  type SharedLinkQuota,
} from '@/lib/postal/shared-link-types';
import {
  buildPublicSealedLinkPayload,
  buildShareUrl,
  computeQuotaSummary,
  computeSharedLinkStatus,
  generateShareSlug,
  isValidShareSlug,
} from '@/lib/postal/shared-link-utils';
import type { StationerySpec } from '@/types/postal';

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type DbExecutor = typeof db | DbTx;

const DEFAULT_PROFILE_PAGE_LIMIT = 50;
const MAX_PROFILE_PAGE_LIMIT = 100;
const MAX_SLUG_ATTEMPTS = 6;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IS_LOCAL_DEV = process.env.NODE_ENV === 'development';

function encodeCursor(createdAt: Date, linkId: string): string {
  return `${createdAt.getTime()}_${linkId}`;
}

function decodeCursor(raw: string | null | undefined): { createdAt: Date; linkId: string } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const sep = trimmed.indexOf('_');
  if (sep <= 0) return null;
  const ms = Number(trimmed.slice(0, sep));
  const linkId = trimmed.slice(sep + 1);
  if (!Number.isFinite(ms) || ms <= 0 || !UUID_REGEX.test(linkId)) return null;
  return { createdAt: new Date(ms), linkId };
}

export async function getSharedLinkQuota(
  userId: string,
  executor: DbExecutor = db
): Promise<SharedLinkQuota> {
  const nowMs = Date.now();
  const dayAgo = new Date(nowMs - 24 * 60 * 60 * 1000);
  const monthAgo = new Date(nowMs - 30 * 24 * 60 * 60 * 1000);

  const [row] = await executor
    .select({
      usedToday: sql<number>`count(*) filter (where ${sharedLetterLinks.createdAt} >= ${dayAgo})::int`,
      usedThisMonth: sql<number>`count(*)::int`,
    })
    .from(sharedLetterLinks)
    .where(
      and(
        eq(sharedLetterLinks.senderUserId, userId),
        gte(sharedLetterLinks.createdAt, monthAgo)
      )
    );

  const summary = computeQuotaSummary(Number(row?.usedToday ?? 0), Number(row?.usedThisMonth ?? 0));
  if (IS_LOCAL_DEV) {
    return {
      ...summary,
      remainingToday: Math.max(summary.remainingToday, SHARED_LINK_DAILY_LIMIT),
      remainingThisMonth: Math.max(summary.remainingThisMonth, SHARED_LINK_MONTHLY_LIMIT),
      canCreate: true,
    };
  }
  return summary;
}

export interface CreateSharedLetterInput {
  userId: string;
  fallbackName: string;
  clientDispatchId: string;
  senderName: string;
  senderCity: string;
  recipientLabel: string | null;
  unlockAt: Date | null;
  salutation: string;
  body: string;
  closing: string;
  stationery: StationerySpec;
}

export type CreateSharedLetterOutcome =
  | { ok: true; replayed: boolean; data: CreateSharedLetterResponse }
  | { ok: false; status: 409 | 429 | 500; error: string; quota?: SharedLinkQuota };

export async function createSharedLetterLink(
  input: CreateSharedLetterInput
): Promise<CreateSharedLetterOutcome> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`shared_link:${input.userId}`}))`
    );

    const [existingLetter] = await tx
      .select({
        letterId: letters.letterId,
        senderUserId: letters.senderUserId,
        deliveryState: letters.deliveryState,
      })
      .from(letters)
      .where(eq(letters.clientDispatchId, input.clientDispatchId))
      .limit(1);

    if (existingLetter) {
      if (
        existingLetter.senderUserId === input.userId &&
        existingLetter.deliveryState === 'SHARED_LINK'
      ) {
        const [existingLink] = await tx
          .select({
            slug: sharedLetterLinks.slug,
            unlockAt: sharedLetterLinks.unlockAt,
          })
          .from(sharedLetterLinks)
          .where(eq(sharedLetterLinks.letterId, existingLetter.letterId))
          .limit(1);

        if (existingLink) {
          const quota = await getSharedLinkQuota(input.userId, tx);
          return {
            ok: true,
            replayed: true,
            data: {
              letterId: existingLetter.letterId,
              slug: existingLink.slug,
              sharePath: `/l/${existingLink.slug}`,
              shareUrl: buildShareUrl(existingLink.slug),
              unlockAt: existingLink.unlockAt ? existingLink.unlockAt.toISOString() : null,
              unlockAtMs: existingLink.unlockAt ? existingLink.unlockAt.getTime() : null,
              quota,
            },
          };
        }
      }

      return {
        ok: false,
        status: 409,
        error: 'A letter with this dispatch ID already exists.',
      };
    }

    const quotaBefore = await getSharedLinkQuota(input.userId, tx);
    if (!IS_LOCAL_DEV && quotaBefore.remainingToday <= 0) {
      return {
        ok: false,
        status: 429,
        error: `Daily sealed link limit reached (${SHARED_LINK_DAILY_LIMIT} per 24 hours). Send regular postal mail or try again tomorrow.`,
        quota: quotaBefore,
      };
    }
    if (!IS_LOCAL_DEV && quotaBefore.remainingThisMonth <= 0) {
      return {
        ok: false,
        status: 429,
        error: `Monthly sealed link limit reached (${SHARED_LINK_MONTHLY_LIMIT} per 30 days).`,
        quota: quotaBefore,
      };
    }

    const [senderRow] = await tx
      .select({
        name: users.name,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
        hideHandle: users.hideHandle,
        homeCitySlug: users.homeCitySlug,
      })
      .from(users)
      .where(eq(users.id, input.userId))
      .limit(1);

    const senderDisplayName =
      input.senderName.trim() || senderRow?.name?.trim() || input.fallbackName || 'Correspondent';
    const senderPoBoxCode = senderRow?.poBoxCode ?? null;
    const senderPostalAddress =
      senderRow?.handle && !senderRow.hideHandle
        ? formatPostalEmail(senderRow.handle)
        : senderPoBoxCode;
    const senderCitySlug = input.senderCity || senderRow?.homeCitySlug || 'dhaka';
    const wordCount = input.body.trim().split(/\s+/).filter(Boolean).length;
    const now = new Date();

    const [insertedLetter] = await tx
      .insert(letters)
      .values({
        sentAt: now,
        clientDispatchId: input.clientDispatchId,
        senderType: 'USER',
        isAnonymous: false,
        senderUserId: input.userId,
        senderPostalAddress,
        senderDisplayName,
        senderCitySlug,
        recipientDisplayName: input.recipientLabel || 'Sealed Link Recipient',
        recipientCitySlug: senderCitySlug,
        distanceKm: 0,
        leagues: 0,
        carrierMode: 'Sealed Link',
        totalHours: 0,
        postageTariff: 'Special Seal',
        arrivesAt: now,
        salutation: input.salutation,
        bodyText: input.body,
        wordCount,
        closing: input.closing,
        encryptionVersion: 0,
        stationerySpec: input.stationery,
        deliveryState: 'SHARED_LINK',
      })
      .returning({ letterId: letters.letterId });

    let createdSlug: string | null = null;
    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt++) {
      const candidate = generateShareSlug(12);
      const [insertedLink] = await tx
        .insert(sharedLetterLinks)
        .values({
          letterId: insertedLetter.letterId,
          senderUserId: input.userId,
          slug: candidate,
          recipientLabel: input.recipientLabel,
          unlockAt: input.unlockAt,
        })
        .onConflictDoNothing({ target: sharedLetterLinks.slug })
        .returning({ slug: sharedLetterLinks.slug });

      if (insertedLink) {
        createdSlug = insertedLink.slug;
        break;
      }
    }

    if (!createdSlug) {
      throw new Error('Unable to allocate a unique sealed link slug.');
    }

    const quotaAfter = await getSharedLinkQuota(input.userId, tx);
    return {
      ok: true,
      replayed: false,
      data: {
        letterId: insertedLetter.letterId,
        slug: createdSlug,
        sharePath: `/l/${createdSlug}`,
        shareUrl: buildShareUrl(createdSlug),
        unlockAt: input.unlockAt ? input.unlockAt.toISOString() : null,
        unlockAtMs: input.unlockAt ? input.unlockAt.getTime() : null,
        quota: quotaAfter,
      },
    };
  });
}

export type PublicSealedLinkLookupResult =
  | { status: 'ok'; payload: PublicSealedLinkPayload }
  | { status: 'claimed' }
  | { status: 'frozen' }
  | { status: 'revoked' }
  | { status: 'missing' };

export async function fetchPublicSealedLink(
  slug: string,
  viewer?: { claimToken?: string | null; viewerUserId?: string | null }
): Promise<PublicSealedLinkLookupResult> {
  if (!isValidShareSlug(slug)) {
    return { status: 'missing' };
  }

  const [row] = await db
    .select({
      slug: sharedLetterLinks.slug,
      senderUserId: sharedLetterLinks.senderUserId,
      recipientLabel: sharedLetterLinks.recipientLabel,
      unlockAt: sharedLetterLinks.unlockAt,
      openedAt: sharedLetterLinks.openedAt,
      claimedTokenHash: sharedLetterLinks.claimedTokenHash,
      frozenAt: sharedLetterLinks.frozenAt,
      revokedAt: sharedLetterLinks.revokedAt,
      letterId: letters.letterId,
      sentAt: letters.sentAt,
      senderDisplayName: letters.senderDisplayName,
      senderCitySlug: letters.senderCitySlug,
      stationerySpec: letters.stationerySpec,
      salutation: letters.salutation,
      bodyText: letters.bodyText,
      closing: letters.closing,
      userPoBoxCode: users.poBoxCode,
      userHandle: users.handle,
      userHideHandle: users.hideHandle,
    })
    .from(sharedLetterLinks)
    .innerJoin(
      letters,
      and(
        eq(sharedLetterLinks.letterId, letters.letterId),
        eq(letters.deliveryState, 'SHARED_LINK')
      )
    )
    .leftJoin(users, eq(sharedLetterLinks.senderUserId, users.id))
    .where(eq(sharedLetterLinks.slug, slug))
    .limit(1);

  if (!row) {
    return { status: 'missing' };
  }
  if (row.revokedAt) {
    return { status: 'revoked' };
  }

  const isSender = Boolean(viewer?.viewerUserId && viewer.viewerUserId === row.senderUserId);
  const isClaimant = verifyRecipientClaimToken(row.slug, viewer?.claimToken, row.claimedTokenHash);
  if (row.frozenAt && !isSender && !isClaimant) {
    return { status: 'frozen' };
  }
  if (row.claimedTokenHash !== null && !isSender && !isClaimant) {
    return { status: 'claimed' };
  }

  const senderPoBoxCode = row.userPoBoxCode ?? null;
  const senderPostalAddress =
    row.userHandle && !row.userHideHandle
      ? formatPostalEmail(row.userHandle)
      : senderPoBoxCode;

  return {
    status: 'ok',
    payload: buildPublicSealedLinkPayload(
      {
        slug: row.slug,
        letterId: row.letterId,
        recipientLabel: row.recipientLabel,
        senderDisplayName: row.senderDisplayName,
        senderPoBoxCode,
        senderPostalAddress,
        senderCitySlug: row.senderCitySlug,
        sentAt: row.sentAt,
        unlockAt: row.unlockAt,
        openedAt: row.openedAt,
        stationerySpec: row.stationerySpec,
        salutation: row.salutation,
        bodyText: row.bodyText,
        closing: row.closing,
      },
      Date.now(),
      {
        exposeReplyLetterId: isClaimant || (row.claimedTokenHash === null && row.openedAt !== null),
      }
    ),
  };
}

export const getCachedPublicSealedLink = cache(
  (slug: string, claimToken: string | null = null, viewerUserId: string | null = null) =>
    fetchPublicSealedLink(slug, { claimToken, viewerUserId })
);

export type OpenSealedLinkAtomicResult =
  | {
      status: 'ok';
      linkId: string;
      senderUserId: string;
      recipientLabel: string | null;
      newClaimToken: string | null;
      senderPreview: boolean;
      response: OpenSealedLinkResponse;
    }
  | { status: 'claimed' }
  | { status: 'frozen' }
  | { status: 'locked'; unlockAtMs: number; serverNowMs: number }
  | { status: 'revoked' }
  | { status: 'missing' };

export async function openSealedLinkAtomic(
  slug: string,
  viewer?: { claimToken?: string | null; viewerUserId?: string | null }
): Promise<OpenSealedLinkAtomicResult> {
  if (!isValidShareSlug(slug)) {
    return { status: 'missing' };
  }

  return db.transaction(async (tx) => {
    const [link] = await tx
      .select({
        linkId: sharedLetterLinks.linkId,
        letterId: sharedLetterLinks.letterId,
        senderUserId: sharedLetterLinks.senderUserId,
        recipientLabel: sharedLetterLinks.recipientLabel,
        unlockAt: sharedLetterLinks.unlockAt,
        openedAt: sharedLetterLinks.openedAt,
        claimedTokenHash: sharedLetterLinks.claimedTokenHash,
        frozenAt: sharedLetterLinks.frozenAt,
        revokedAt: sharedLetterLinks.revokedAt,
      })
      .from(sharedLetterLinks)
      .where(eq(sharedLetterLinks.slug, slug))
      .for('update')
      .limit(1);

    if (!link) {
      return { status: 'missing' };
    }
    if (link.revokedAt) {
      return { status: 'revoked' };
    }

    const [letter] = await tx
      .select({
        letterId: letters.letterId,
        salutation: letters.salutation,
        bodyText: letters.bodyText,
        closing: letters.closing,
        stationerySpec: letters.stationerySpec,
      })
      .from(letters)
      .where(
        and(eq(letters.letterId, link.letterId), eq(letters.deliveryState, 'SHARED_LINK'))
      )
      .limit(1);

    if (!letter) {
      return { status: 'missing' };
    }

    const now = new Date();
    const serverNowMs = now.getTime();
    if (link.unlockAt && link.unlockAt.getTime() > serverNowMs) {
      return {
        status: 'locked',
        unlockAtMs: link.unlockAt.getTime(),
        serverNowMs,
      };
    }

    const isSender = Boolean(viewer?.viewerUserId && viewer.viewerUserId === link.senderUserId);
    if (isSender) {
      return {
        status: 'ok',
        linkId: link.linkId,
        senderUserId: link.senderUserId,
        recipientLabel: link.recipientLabel,
        newClaimToken: null,
        senderPreview: true,
        response: {
          ok: true,
          firstOpen: false,
          senderPreview: true,
          letterId: letter.letterId,
          salutation: letter.salutation ?? 'Dear Friend,',
          bodyText: letter.bodyText ?? '',
          closing: letter.closing ?? 'Yours faithfully,',
          openedAtMs: link.openedAt?.getTime() ?? serverNowMs,
          serverNowMs,
          attachedTrack: letter.stationerySpec?.attachedTrack ?? null,
        },
      };
    }

    let newClaimToken: string | null = null;
    let firstOpen = false;
    let nextClaimHash: string | null = link.claimedTokenHash;

    if (link.claimedTokenHash !== null) {
      const validClaim = verifyRecipientClaimToken(slug, viewer?.claimToken, link.claimedTokenHash);
      if (!validClaim) {
        return { status: link.frozenAt ? 'frozen' : 'claimed' };
      }
    } else if (link.frozenAt) {
      return { status: 'frozen' };
    } else {
      firstOpen = link.openedAt === null;
      newClaimToken = generateRecipientClaimToken();
      nextClaimHash = hashRecipientClaimToken(slug, newClaimToken);
    }

    const [updated] = await tx
      .update(sharedLetterLinks)
      .set({
        openedAt: sql`COALESCE(${sharedLetterLinks.openedAt}, ${now})`,
        openCount: sql`${sharedLetterLinks.openCount} + 1`,
        claimedTokenHash: nextClaimHash,
      })
      .where(eq(sharedLetterLinks.linkId, link.linkId))
      .returning({
        openedAt: sharedLetterLinks.openedAt,
      });

    return {
      status: 'ok',
      linkId: link.linkId,
      senderUserId: link.senderUserId,
      recipientLabel: link.recipientLabel,
      newClaimToken,
      senderPreview: false,
      response: {
        ok: true,
        firstOpen,
        senderPreview: false,
        letterId: letter.letterId,
        salutation: letter.salutation ?? 'Dear Friend,',
        bodyText: letter.bodyText ?? '',
        closing: letter.closing ?? 'Yours faithfully,',
        openedAtMs: updated?.openedAt?.getTime() ?? serverNowMs,
        serverNowMs,
        attachedTrack: letter.stationerySpec?.attachedTrack ?? null,
      },
    };
  });
}

export async function revokeSealedLink(
  slug: string,
  userId: string
): Promise<'revoked' | 'not_found'> {
  if (!isValidShareSlug(slug)) {
    return 'not_found';
  }

  const [updated] = await db
    .update(sharedLetterLinks)
    .set({
      revokedAt: sql`COALESCE(${sharedLetterLinks.revokedAt}, NOW())`,
    })
    .where(
      and(
        eq(sharedLetterLinks.slug, slug),
        eq(sharedLetterLinks.senderUserId, userId)
      )
    )
    .returning({ linkId: sharedLetterLinks.linkId });

  return updated ? 'revoked' : 'not_found';
}

export async function listProfileSharedLinks(
  userId: string,
  options: { before?: string | null; limit?: number | null } = {}
): Promise<ProfileSharedLinksResponse> {
  const nowMs = Date.now();
  const rawLimit = options.limit ?? DEFAULT_PROFILE_PAGE_LIMIT;
  const pageSize = Number.isFinite(rawLimit)
    ? Math.min(Math.max(1, Math.floor(rawLimit)), MAX_PROFILE_PAGE_LIMIT)
    : DEFAULT_PROFILE_PAGE_LIMIT;
  const cursor = decodeCursor(options.before);

  const whereClause = cursor
    ? and(
        eq(sharedLetterLinks.senderUserId, userId),
        or(
          lt(sharedLetterLinks.createdAt, cursor.createdAt),
          and(
            eq(sharedLetterLinks.createdAt, cursor.createdAt),
            lt(sharedLetterLinks.linkId, cursor.linkId)
          )
        )
      )
    : eq(sharedLetterLinks.senderUserId, userId);

  const [rows, quota] = await Promise.all([
    db
      .select({
        linkId: sharedLetterLinks.linkId,
        letterId: sharedLetterLinks.letterId,
        slug: sharedLetterLinks.slug,
        recipientLabel: sharedLetterLinks.recipientLabel,
        unlockAt: sharedLetterLinks.unlockAt,
        openedAt: sharedLetterLinks.openedAt,
        openCount: sharedLetterLinks.openCount,
        frozenAt: sharedLetterLinks.frozenAt,
        revokedAt: sharedLetterLinks.revokedAt,
        createdAt: sharedLetterLinks.createdAt,
        sentAt: letters.sentAt,
        senderDisplayName: letters.senderDisplayName,
        senderCitySlug: letters.senderCitySlug,
        salutation: letters.salutation,
        bodyText: letters.bodyText,
        closing: letters.closing,
        stationerySpec: letters.stationerySpec,
        userPoBoxCode: users.poBoxCode,
        userHandle: users.handle,
      })
      .from(sharedLetterLinks)
      .innerJoin(
        letters,
        and(
          eq(sharedLetterLinks.letterId, letters.letterId),
          eq(letters.deliveryState, 'SHARED_LINK')
        )
      )
      .leftJoin(users, eq(sharedLetterLinks.senderUserId, users.id))
      .where(whereClause)
      .orderBy(desc(sharedLetterLinks.createdAt), desc(sharedLetterLinks.linkId))
      .limit(pageSize + 1),
    getSharedLinkQuota(userId),
  ]);

  const hasMore = rows.length > pageSize;
  const pageRows = hasMore ? rows.slice(0, pageSize) : rows;
  const letterIds = pageRows.map((r) => r.letterId);
  const replyMap = new Map<string, { count: number; latestAtMs: number | null }>();

  if (letterIds.length > 0) {
    const replyRows = await db
      .select({
        replyToLetterId: letters.replyToLetterId,
        cnt: sql<number>`count(*)::int`,
        latestAt: sql<Date | string | null>`max(${letters.sentAt})`,
      })
      .from(letters)
      .where(
        and(
          inArray(letters.replyToLetterId, letterIds),
          eq(letters.recipientUserId, userId),
          sql`${letters.deliveryState} NOT IN ('RECALLED', 'QUARANTINED', 'SHARED_LINK')`
        )
      )
      .groupBy(letters.replyToLetterId);

    for (const rr of replyRows) {
      if (!rr.replyToLetterId) continue;
      replyMap.set(rr.replyToLetterId, {
        count: Number(rr.cnt ?? 0),
        latestAtMs: rr.latestAt ? new Date(rr.latestAt).getTime() : null,
      });
    }
  }

  const items: SharedLinkListItem[] = pageRows.map((row) => {
    const replyInfo = replyMap.get(row.letterId) ?? { count: 0, latestAtMs: null };
    const unlockAtMs = row.unlockAt ? row.unlockAt.getTime() : null;
    const openedAtMs = row.openedAt ? row.openedAt.getTime() : null;
    const frozenAtMs = row.frozenAt ? row.frozenAt.getTime() : null;
    const revokedAtMs = row.revokedAt ? row.revokedAt.getTime() : null;

    return {
      linkId: row.linkId,
      letterId: row.letterId,
      slug: row.slug,
      sharePath: `/l/${row.slug}`,
      shareUrl: buildShareUrl(row.slug),
      recipientLabel: row.recipientLabel,
      status: computeSharedLinkStatus({
        revokedAtMs,
        frozenAtMs,
        replied: replyInfo.count > 0,
        openedAtMs,
        unlockAtMs,
        nowMs,
      }),
      unlockAtMs,
      openedAtMs,
      openCount: row.openCount,
      frozenAtMs,
      revokedAtMs,
      createdAtMs: row.createdAt.getTime(),
      sentAtMs: row.sentAt.getTime(),
      replyCount: replyInfo.count,
      latestReplyAtMs: replyInfo.latestAtMs,
      senderDisplayName: row.senderDisplayName,
      senderPoBoxCode: row.userPoBoxCode ?? null,
      senderPostalAddress: row.userHandle
        ? formatPostalEmail(row.userHandle)
        : (row.userPoBoxCode ?? null),
      senderCitySlug: row.senderCitySlug,
      salutation: row.salutation ?? 'Dear Friend,',
      bodyText: row.bodyText ?? '',
      closing: row.closing ?? 'Yours faithfully,',
      stationery: row.stationerySpec,
    };
  });

  const last = pageRows[pageRows.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.linkId) : null;

  return {
    items,
    quota,
    serverNowMs: nowMs,
    nextCursor,
  };
}
