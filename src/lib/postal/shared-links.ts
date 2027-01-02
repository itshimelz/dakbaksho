import { cache } from 'react';
import { and, desc, eq, gte, inArray, lt, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  letters,
  sharedLetterLinkOpens,
  sharedLetterLinks,
  sharedLinkQuotaResets,
  users,
} from '@/db/schema';
import { resolveAdminRoleForEmail } from '@/lib/admin/rbac';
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
  type SharedLinkAccessMode,
  type SharedLinkListItem,
  type SharedLinkOpenDeviceType,
  type SharedLinkOpenInsightEvent,
  type SharedLinkQuota,
} from '@/lib/postal/shared-link-types';
import {
  buildPublicSealedLinkPayload,
  buildShareUrl,
  computeQuotaSummary,
  computeSharedLinkStatus,
  generateShareSlug,
  getUtcQuotaWindows,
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
const OPEN_EVENT_COOLDOWN_MS = 60 * 1000;
const MAX_RECENT_OPENS_PER_LINK = 8;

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

function isTransientDbConnectionError(err: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = err;
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    const msg = 'message' in current && typeof current.message === 'string' ? current.message : '';
    const code = 'code' in current && typeof current.code === 'string' ? current.code : '';
    if (
      /Connection terminated|connection timeout|ECONNRESET|ETIMEDOUT|EPIPE|57P01|08006|08003/i.test(
        `${msg} ${code}`
      )
    ) {
      return true;
    }
    current = 'cause' in current ? current.cause : null;
  }
  return false;
}

async function withTransientDbRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= maxRetries || !isTransientDbConnectionError(err)) {
        throw err;
      }
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }
}

export async function getSharedLinkQuota(
  userId: string,
  executor: DbExecutor = db
): Promise<SharedLinkQuota> {
  const nowMs = Date.now();
  const windows = getUtcQuotaWindows(nowMs);

  const [[userRow], [latestReset]] = await withTransientDbRetry(() =>
    Promise.all([
      executor
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1),
      executor
        .select({ resetAt: sharedLinkQuotaResets.resetAt })
        .from(sharedLinkQuotaResets)
        .where(
          or(
            eq(sharedLinkQuotaResets.scope, 'ALL'),
            and(
              eq(sharedLinkQuotaResets.scope, 'USER'),
              eq(sharedLinkQuotaResets.targetUserId, userId)
            )
          )
        )
        .orderBy(desc(sharedLinkQuotaResets.resetAt))
        .limit(1),
    ])
  );

  const isAdminExempt = Boolean(userRow?.email && resolveAdminRoleForEmail(userRow.email));
  const lastAdminResetAtMs = latestReset?.resetAt ? latestReset.resetAt.getTime() : null;

  const effectiveDailyStart =
    lastAdminResetAtMs !== null && lastAdminResetAtMs > windows.dailyStart.getTime()
      ? new Date(lastAdminResetAtMs)
      : windows.dailyStart;
  const effectiveMonthlyStart =
    lastAdminResetAtMs !== null && lastAdminResetAtMs > windows.monthlyStart.getTime()
      ? new Date(lastAdminResetAtMs)
      : windows.monthlyStart;

  const [row] = await executor
    .select({
      usedToday: sql<number>`count(*) filter (where ${sharedLetterLinks.createdAt} >= ${effectiveDailyStart})::int`,
      usedThisMonth: sql<number>`count(*)::int`,
    })
    .from(sharedLetterLinks)
    .where(
      and(
        eq(sharedLetterLinks.senderUserId, userId),
        gte(sharedLetterLinks.createdAt, effectiveMonthlyStart)
      )
    );

  const summary = computeQuotaSummary(
    Number(row?.usedToday ?? 0),
    Number(row?.usedThisMonth ?? 0),
    {
      nowMs,
      isExempt: isAdminExempt,
      lastAdminResetAtMs,
    }
  );
  if (IS_LOCAL_DEV && !isAdminExempt) {
    return {
      ...summary,
      remainingToday: Math.max(summary.remainingToday, SHARED_LINK_DAILY_LIMIT),
      remainingThisMonth: Math.max(summary.remainingThisMonth, SHARED_LINK_MONTHLY_LIMIT),
      canCreate: true,
    };
  }
  return summary;
}

export async function resetSharedLinkQuotas(input: {
  scope: 'ALL' | 'USER';
  targetUserId?: string | null;
  resetByUserId: string;
  reason?: string | null;
}): Promise<{ resetId: string; resetAtMs: number }> {
  const [inserted] = await db
    .insert(sharedLinkQuotaResets)
    .values({
      scope: input.scope,
      targetUserId: input.scope === 'USER' ? (input.targetUserId ?? null) : null,
      resetByUserId: input.resetByUserId,
      reason: input.reason?.trim() || null,
    })
    .returning({
      resetId: sharedLinkQuotaResets.resetId,
      resetAt: sharedLinkQuotaResets.resetAt,
    });

  return {
    resetId: inserted.resetId,
    resetAtMs: inserted.resetAt.getTime(),
  };
}

export interface CreateSharedLetterInput {
  userId: string;
  fallbackName: string;
  clientDispatchId: string;
  senderName: string;
  senderCity: string;
  recipientLabel: string | null;
  accessMode?: SharedLinkAccessMode;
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
            accessMode: sharedLetterLinks.accessMode,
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
              accessMode:
                existingLink.accessMode === 'PUBLIC' ? 'PUBLIC' : 'SINGLE_RECIPIENT',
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
    if (!IS_LOCAL_DEV && !quotaBefore.isExempt && quotaBefore.remainingToday <= 0) {
      return {
        ok: false,
        status: 429,
        error: `Daily sealed link limit reached (${SHARED_LINK_DAILY_LIMIT} per day). Resets at 00:00 UTC.`,
        quota: quotaBefore,
      };
    }
    if (!IS_LOCAL_DEV && !quotaBefore.isExempt && quotaBefore.remainingThisMonth <= 0) {
      return {
        ok: false,
        status: 429,
        error: `Monthly sealed link limit reached (${SHARED_LINK_MONTHLY_LIMIT} per month). Resets on the 1st at 00:00 UTC.`,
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

    const resolvedAccessMode: SharedLinkAccessMode =
      input.accessMode === 'PUBLIC' ? 'PUBLIC' : 'SINGLE_RECIPIENT';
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
          accessMode: resolvedAccessMode,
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
        accessMode: resolvedAccessMode,
        unlockAt: input.unlockAt ? input.unlockAt.toISOString() : null,
        unlockAtMs: input.unlockAt ? input.unlockAt.getTime() : null,
        quota: quotaAfter,
      },
    };
  });
}

export type PublicSealedLinkLookupResult =
  | { status: 'ok'; payload: PublicSealedLinkPayload; isAuthorizedViewer: boolean }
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
      accessMode: sharedLetterLinks.accessMode,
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

  const accessMode: SharedLinkAccessMode =
    row.accessMode === 'PUBLIC' ? 'PUBLIC' : 'SINGLE_RECIPIENT';
  const isPublic = accessMode === 'PUBLIC';
  const isSender = Boolean(viewer?.viewerUserId && viewer.viewerUserId === row.senderUserId);
  const isClaimant =
    !isPublic && verifyRecipientClaimToken(row.slug, viewer?.claimToken, row.claimedTokenHash);
  if (row.frozenAt && !isSender && !isClaimant) {
    return { status: 'frozen' };
  }
  if (!isPublic && row.claimedTokenHash !== null && !isSender && !isClaimant) {
    return { status: 'claimed' };
  }

  const senderPoBoxCode = row.userPoBoxCode ?? null;
  const senderPostalAddress =
    row.userHandle && !row.userHideHandle
      ? formatPostalEmail(row.userHandle)
      : senderPoBoxCode;

  return {
    status: 'ok',
    isAuthorizedViewer: isSender || isClaimant,
    payload: buildPublicSealedLinkPayload(
      {
        slug: row.slug,
        letterId: row.letterId,
        recipientLabel: row.recipientLabel,
        accessMode,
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
        exposeReplyLetterId:
          !isPublic && (isClaimant || (row.claimedTokenHash === null && row.openedAt !== null)),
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

export interface OpenSealedLinkInsightInput {
  visitorHash: string;
  deviceType: SharedLinkOpenDeviceType;
  countryCode: string | null;
  city: string | null;
}

export async function openSealedLinkAtomic(
  slug: string,
  viewer?: {
    claimToken?: string | null;
    viewerUserId?: string | null;
    openInsight?: OpenSealedLinkInsightInput | null;
  }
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
        accessMode: sharedLetterLinks.accessMode,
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

    const linkAccessMode: SharedLinkAccessMode =
      link.accessMode === 'PUBLIC' ? 'PUBLIC' : 'SINGLE_RECIPIENT';
    const isPublic = linkAccessMode === 'PUBLIC';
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
          accessMode: linkAccessMode,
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
    let nextClaimHash: string | null = isPublic ? null : link.claimedTokenHash;

    if (isPublic) {
      if (link.frozenAt) {
        return { status: 'frozen' };
      }
      firstOpen = link.openedAt === null;
    } else if (link.claimedTokenHash !== null) {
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

    const insight = viewer?.openInsight ?? null;
    let recordOpenEvent = true;

    if (!firstOpen && insight?.visitorHash) {
      const cooldownFloor = new Date(serverNowMs - OPEN_EVENT_COOLDOWN_MS);
      const [recentOpen] = await tx
        .select({ openId: sharedLetterLinkOpens.openId })
        .from(sharedLetterLinkOpens)
        .where(
          and(
            eq(sharedLetterLinkOpens.linkId, link.linkId),
            eq(sharedLetterLinkOpens.visitorHash, insight.visitorHash),
            gte(sharedLetterLinkOpens.openedAt, cooldownFloor)
          )
        )
        .limit(1);
      if (recentOpen) {
        recordOpenEvent = false;
      }
    }

    const [updated] = await tx
      .update(sharedLetterLinks)
      .set({
        openedAt: sql`COALESCE(${sharedLetterLinks.openedAt}, ${now})`,
        openCount: recordOpenEvent
          ? sql`${sharedLetterLinks.openCount} + 1`
          : sharedLetterLinks.openCount,
        claimedTokenHash: nextClaimHash,
      })
      .where(eq(sharedLetterLinks.linkId, link.linkId))
      .returning({
        openedAt: sharedLetterLinks.openedAt,
      });

    if (recordOpenEvent && insight?.visitorHash) {
      await tx.insert(sharedLetterLinkOpens).values({
        linkId: link.linkId,
        visitorHash: insight.visitorHash,
        deviceType: insight.deviceType,
        countryCode: insight.countryCode,
        city: insight.city,
        isFirstOpen: firstOpen,
        openedAt: now,
      });
    }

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
        accessMode: linkAccessMode,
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

  const rows = await withTransientDbRetry(() =>
    db
      .select({
        linkId: sharedLetterLinks.linkId,
        letterId: sharedLetterLinks.letterId,
        slug: sharedLetterLinks.slug,
        recipientLabel: sharedLetterLinks.recipientLabel,
        accessMode: sharedLetterLinks.accessMode,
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
      .limit(pageSize + 1)
  );
  const quota = await getSharedLinkQuota(userId);

  const hasMore = rows.length > pageSize;
  const pageRows = hasMore ? rows.slice(0, pageSize) : rows;
  const letterIds = pageRows.map((r) => r.letterId);
  const linkIds = pageRows.map((r) => r.linkId);
  const replyMap = new Map<string, { count: number; latestAtMs: number | null }>();
  const openSummaryMap = new Map<string, { uniqueCount: number; lastOpenedAtMs: number | null }>();
  const recentOpensMap = new Map<string, SharedLinkOpenInsightEvent[]>();

  if (letterIds.length > 0) {
    const [replyRows, openSummaryRows, openEventRows] = await Promise.all([
      db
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
        .groupBy(letters.replyToLetterId),
      db
        .select({
          linkId: sharedLetterLinkOpens.linkId,
          uniqueCount: sql<number>`count(distinct ${sharedLetterLinkOpens.visitorHash})::int`,
          lastOpenedAt: sql<Date | string | null>`max(${sharedLetterLinkOpens.openedAt})`,
        })
        .from(sharedLetterLinkOpens)
        .where(inArray(sharedLetterLinkOpens.linkId, linkIds))
        .groupBy(sharedLetterLinkOpens.linkId),
      db
        .select({
          linkId: sharedLetterLinkOpens.linkId,
          openedAt: sharedLetterLinkOpens.openedAt,
          deviceType: sharedLetterLinkOpens.deviceType,
          countryCode: sharedLetterLinkOpens.countryCode,
          city: sharedLetterLinkOpens.city,
          isFirstOpen: sharedLetterLinkOpens.isFirstOpen,
        })
        .from(sharedLetterLinkOpens)
        .where(inArray(sharedLetterLinkOpens.linkId, linkIds))
        .orderBy(desc(sharedLetterLinkOpens.openedAt))
        .limit(Math.min(linkIds.length * MAX_RECENT_OPENS_PER_LINK, 400)),
    ]);

    for (const rr of replyRows) {
      if (!rr.replyToLetterId) continue;
      replyMap.set(rr.replyToLetterId, {
        count: Number(rr.cnt ?? 0),
        latestAtMs: rr.latestAt ? new Date(rr.latestAt).getTime() : null,
      });
    }

    for (const os of openSummaryRows) {
      openSummaryMap.set(os.linkId, {
        uniqueCount: Number(os.uniqueCount ?? 0),
        lastOpenedAtMs: os.lastOpenedAt ? new Date(os.lastOpenedAt).getTime() : null,
      });
    }

    for (const ev of openEventRows) {
      const bucket = recentOpensMap.get(ev.linkId) ?? [];
      if (bucket.length >= MAX_RECENT_OPENS_PER_LINK) continue;
      const deviceType =
        ev.deviceType === 'mobile' ||
        ev.deviceType === 'tablet' ||
        ev.deviceType === 'desktop'
          ? ev.deviceType
          : 'unknown';
      bucket.push({
        openedAtMs: ev.openedAt.getTime(),
        deviceType,
        countryCode: ev.countryCode ?? null,
        city: ev.city ?? null,
        isFirstOpen: Boolean(ev.isFirstOpen),
      });
      recentOpensMap.set(ev.linkId, bucket);
    }
  }

  const items: SharedLinkListItem[] = pageRows.map((row) => {
    const replyInfo = replyMap.get(row.letterId) ?? { count: 0, latestAtMs: null };
    const openSummary = openSummaryMap.get(row.linkId);
    const recentOpens = recentOpensMap.get(row.linkId) ?? [];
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
      accessMode: row.accessMode === 'PUBLIC' ? 'PUBLIC' : 'SINGLE_RECIPIENT',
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
      uniqueOpenCount: openSummary?.uniqueCount ?? (row.openCount > 0 ? 1 : 0),
      lastOpenedAtMs: openSummary?.lastOpenedAtMs ?? openedAtMs,
      recentOpens,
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
