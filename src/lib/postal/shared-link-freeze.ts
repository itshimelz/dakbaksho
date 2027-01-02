import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  notifications,
  pushSubscriptions,
  sharedLetterLinks,
  userMailboxCounters,
} from '@/db/schema';
import { isValidShareSlug } from '@/lib/postal/shared-link-utils';
import { isWebPushConfigured, sendWebPushNotification } from '@/lib/security/web-push';

export const AUTO_FREEZE_DISTINCT_IP_THRESHOLD = 12;
export const AUTO_FREEZE_WINDOW_SEC = 600;

export function shouldTripAutoFreeze(distinctIpCount: number): boolean {
  return distinctIpCount >= AUTO_FREEZE_DISTINCT_IP_THRESHOLD;
}

export async function recordSharedLinkVisitorAndCheckFreeze(
  slug: string,
  ipHash: string
): Promise<boolean> {
  if (!isValidShareSlug(slug)) return false;
  if (process.env.NODE_ENV === 'development') return false;
  try {
    const seenKey = `sl_seen:${slug}:${ipHash.slice(0, 16)}`;
    const seenRes = await db.execute(sql`
      INSERT INTO security_rate_buckets (bucket_key, hit_count, reset_at)
      VALUES (${seenKey}, 1, NOW() + (${AUTO_FREEZE_WINDOW_SEC} * INTERVAL '1 second'))
      ON CONFLICT (bucket_key) DO UPDATE SET
        hit_count = CASE
          WHEN security_rate_buckets.reset_at <= NOW() THEN 1
          ELSE security_rate_buckets.hit_count + 1
        END,
        reset_at = CASE
          WHEN security_rate_buckets.reset_at <= NOW() THEN NOW() + (${AUTO_FREEZE_WINDOW_SEC} * INTERVAL '1 second')
          ELSE security_rate_buckets.reset_at
        END
      RETURNING hit_count
    `);
    const seenRow = seenRes.rows[0] as { hit_count?: number | string } | undefined;
    if (Number(seenRow?.hit_count ?? 1) !== 1) {
      return false;
    }

    const uipKey = `sl_uip:${slug}`;
    const uipRes = await db.execute(sql`
      INSERT INTO security_rate_buckets (bucket_key, hit_count, reset_at)
      VALUES (${uipKey}, 1, NOW() + (${AUTO_FREEZE_WINDOW_SEC} * INTERVAL '1 second'))
      ON CONFLICT (bucket_key) DO UPDATE SET
        hit_count = CASE
          WHEN security_rate_buckets.reset_at <= NOW() THEN 1
          ELSE security_rate_buckets.hit_count + 1
        END,
        reset_at = CASE
          WHEN security_rate_buckets.reset_at <= NOW() THEN NOW() + (${AUTO_FREEZE_WINDOW_SEC} * INTERVAL '1 second')
          ELSE security_rate_buckets.reset_at
        END
      RETURNING hit_count
    `);
    const uipRow = uipRes.rows[0] as { hit_count?: number | string } | undefined;
    return shouldTripAutoFreeze(Number(uipRow?.hit_count ?? 1));
  } catch {
    return false;
  }
}

export async function freezeSealedLinkAtomic(slug: string): Promise<boolean> {
  if (!isValidShareSlug(slug)) return false;
  const now = new Date();

  const frozen = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(sharedLetterLinks)
      .set({ frozenAt: now })
      .where(
        and(
          eq(sharedLetterLinks.slug, slug),
          isNull(sharedLetterLinks.frozenAt),
          isNull(sharedLetterLinks.revokedAt)
        )
      )
      .returning({
        linkId: sharedLetterLinks.linkId,
        letterId: sharedLetterLinks.letterId,
        senderUserId: sharedLetterLinks.senderUserId,
        recipientLabel: sharedLetterLinks.recipientLabel,
      });

    if (!updated) return null;

    const targetText = updated.recipientLabel
      ? `to ${updated.recipientLabel}`
      : 'via sealed link';
    await tx.insert(notifications).values({
      userId: updated.senderUserId,
      letterId: updated.letterId,
      title: 'Sealed link paused',
      message: `Unusual traffic was detected on your sealed letter ${targetText}. It has been paused to protect your privacy.`,
    });
    await tx
      .insert(userMailboxCounters)
      .values({
        userId: updated.senderUserId,
        unreadNotifCount: 1,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: userMailboxCounters.userId,
        set: {
          unreadNotifCount: sql`${userMailboxCounters.unreadNotifCount} + 1`,
          updatedAt: now,
        },
      });
    return updated;
  });

  if (!frozen) return false;

  if (isWebPushConfigured()) {
    try {
      const targetText = frozen.recipientLabel
        ? `to ${frozen.recipientLabel}`
        : 'via sealed link';
      const subs = await db
        .select({
          id: pushSubscriptions.id,
          endpoint: pushSubscriptions.endpoint,
          p256dh: pushSubscriptions.p256dh,
          auth: pushSubscriptions.auth,
        })
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.userId, frozen.senderUserId));
      const expiredIds: string[] = [];
      await Promise.all(
        subs.map(async (sub) => {
          try {
            const res = await sendWebPushNotification(sub, {
              title: 'Sealed link paused',
              body: `Unusual traffic detected on your sealed letter ${targetText}.`,
              url: '/profile/shared',
              tag: `dakbaksho-seal-frozen-${slug}`,
              kind: 'sealed_link_frozen',
              timestamp: now.getTime(),
            });
            if (res.expired) expiredIds.push(sub.id);
          } catch {}
        })
      );
      if (expiredIds.length > 0) {
        await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, expiredIds));
      }
    } catch {}
  }

  return true;
}

export async function unfreezeSealedLink(
  slug: string,
  userId: string
): Promise<'unfrozen' | 'not_found'> {
  if (!isValidShareSlug(slug)) return 'not_found';

  const [updated] = await db
    .update(sharedLetterLinks)
    .set({ frozenAt: null })
    .where(
      and(
        eq(sharedLetterLinks.slug, slug),
        eq(sharedLetterLinks.senderUserId, userId),
        isNull(sharedLetterLinks.revokedAt)
      )
    )
    .returning({ linkId: sharedLetterLinks.linkId });

  if (!updated) return 'not_found';

  await db
    .execute(
      sql`DELETE FROM security_rate_buckets WHERE bucket_key = ${`sl_uip:${slug}`} OR bucket_key LIKE ${`sl_seen:${slug}:%`}`
    )
    .catch(() => {});

  return 'unfrozen';
}
