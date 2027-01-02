import { eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { pushSubscriptions } from '@/db/schema';
import { isWebPushConfigured, sendWebPushNotification } from '@/lib/security/web-push';

export async function dispatchWebPushForLetter(params: {
  recipientUserId: string;
  copy: { pushTitle: string; pushBody: string };
}): Promise<void> {
  if (!isWebPushConfigured()) return;

  try {
    const subs = await db
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
      })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, params.recipientUserId));

    const expiredIds: string[] = [];
    await Promise.all(
      subs.map(async (sub) => {
        try {
          const result = await sendWebPushNotification(sub, {
            title: params.copy.pushTitle,
            body: params.copy.pushBody,
            url: '/transit',
            tag: 'dakbaksho-dispatch',
            kind: 'dispatch',
            timestamp: Date.now(),
          });
          if (result.expired) expiredIds.push(sub.id);
        } catch {}
      })
    );
    if (expiredIds.length > 0) {
      await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, expiredIds));
    }
  } catch {}
}
