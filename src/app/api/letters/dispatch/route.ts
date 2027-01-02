import { NextRequest, NextResponse } from 'next/server';
import { withDbSession } from '@/db';
import { auth } from '@/lib/auth';
import {
  normalizeAnonymousSenderName,
  RECALL_WINDOW_MS,
  resolveSafeCitySlug,
  UNDISCLOSED_ORIGIN_SLUG,
} from '@/lib/postal/addressing';
import {
  moderateDispatchInput,
  parseDispatchInput,
  verifySenderGuards,
} from '@/lib/postal/dispatch/guards';
import { dispatchWebPushForLetter } from '@/lib/postal/dispatch/notify';
import { persistDispatchedLetter } from '@/lib/postal/dispatch/persist';
import { resolveDispatchRecipient } from '@/lib/postal/dispatch/recipient';
import { resolveTransitDurationMs } from '@/lib/postal/dispatch/types';
import { areMutualContacts } from '@/lib/postal/mutual-contact';
import { buildDispatchNotificationCopy } from '@/lib/postal/notifications';
import { calculate1886Transit } from '@/lib/postal/transit';
import { GUEST_DESK_HEADER, resolveOrCreateGuestDesk } from '@/lib/security/actor';
import { constantTimePadding } from '@/lib/security/crypto';
import { CACHE_CONTROL, getClientIp, withCacheControl } from '@/lib/security/http';
import {
  getCachedIdempotentResponse,
  getInFlightIdempotentRequest,
  normalizeIdempotencyKey,
  trackIdempotentExecution,
} from '@/lib/security/idempotency';

export async function POST(request: NextRequest) {
  return withCacheControl(
    await withDbSession(async () => {
      const startedAt = Date.now();
      try {
        const parsedInput = await parseDispatchInput(request);
        if (!parsedInput.ok) {
          return NextResponse.json(parsedInput.body, { status: parsedInput.status });
        }
        const { input } = parsedInput;

        const session = await auth.api.getSession({ headers: request.headers });
        const sessionUser = session?.user ?? null;
        const isAnon = input.anonymous || !sessionUser;
        const hideOrigin = Boolean(input.anonymous);

        const rawIdemKey = normalizeIdempotencyKey(request.headers.get('idempotency-key'));
        const idemScope = rawIdemKey
          ? `dispatch:${sessionUser?.id ?? getClientIp(request)}:${rawIdemKey}`
          : null;
        if (idemScope) {
          const cached = getCachedIdempotentResponse(idemScope);
          if (cached) {
            return NextResponse.json(cached.body, {
              status: cached.status,
              headers: { 'X-Idempotent-Replay': 'true' },
            });
          }
          const inFlight = getInFlightIdempotentRequest(idemScope);
          if (inFlight) {
            const replayed = await inFlight;
            return NextResponse.json(replayed.body, {
              status: replayed.status,
              headers: { 'X-Idempotent-Replay': 'true' },
            });
          }
        }

        const moderation = await moderateDispatchInput(input);
        if (!moderation.ok) {
          return NextResponse.json(moderation.body, { status: moderation.status });
        }

        const senderGuards = await verifySenderGuards({
          request,
          input,
          sessionUser,
          isAnon,
          hideOrigin,
        });
        if (!senderGuards.ok) {
          return NextResponse.json(senderGuards.body, { status: senderGuards.status });
        }
        const { anonFpHash, senderPostalAddress, senderPoBoxCode } = senderGuards;

        const recipientResult = await resolveDispatchRecipient({
          request,
          input,
          sessionUser,
          isAnon,
          anonFpHash,
          senderPostalAddress,
          senderPoBoxCode,
        });
        if (!recipientResult.ok) {
          if (recipientResult.kind === 'silent_drop') {
            await constantTimePadding(startedAt, 150);
            return NextResponse.json(
              {
                status: 'accepted',
                letterId: null,
                encrypted: recipientResult.encrypted,
                carrier: recipientResult.carrier,
                postage: recipientResult.postage,
                arrivesAt: new Date(
                  Date.now() + resolveTransitDurationMs(recipientResult.durationMs)
                ).toISOString(),
              },
              { status: 202 }
            );
          }
          return NextResponse.json(recipientResult.body, { status: recipientResult.status });
        }
        const recipientData = recipientResult.data;

        const deliveryState = moderation.quarantine ? 'QUARANTINED' : recipientData.deliveryState;

        const guestDesk =
          !sessionUser && !senderPostalAddress
            ? await resolveOrCreateGuestDesk(
                input.guestCouponToken || request.headers.get(GUEST_DESK_HEADER)
              )
            : null;
        const replyCoupon = guestDesk ? guestDesk.token : null;
        const replyCouponIsNew = Boolean(guestDesk?.isNew);
        const anonReplyTokenHash = guestDesk ? guestDesk.tokenHash : null;
        const senderGuestDeskId = guestDesk ? guestDesk.guestDeskId : null;

        const effectiveRecipientCity = resolveSafeCitySlug(
          recipientData.couponTargetCitySlug ||
            recipientData.recipientUser?.homeCitySlug ||
            input.recipientCity,
          input.senderCity
        );
        const useExpress = Boolean(
          input.expressDelivery &&
            !input.anonymous &&
            !input.replyViaCoupon &&
            sessionUser &&
            recipientData.recipientUser &&
            (await areMutualContacts(sessionUser.id, recipientData.recipientUser.id))
        );
        const transit = calculate1886Transit(input.senderCity, effectiveRecipientCity, {
          express: useExpress,
        });
        const sentAt = new Date();
        const effectiveDurationMs = resolveTransitDurationMs(transit.durationMs);
        const effectiveDurationMinutes = Math.max(1, Math.round(effectiveDurationMs / 60_000));
        const arrivesAt = new Date(sentAt.getTime() + effectiveDurationMs);
        const recallUntil = new Date(sentAt.getTime() + RECALL_WINDOW_MS);

        const resolvedSenderDisplayName = hideOrigin
          ? normalizeAnonymousSenderName(input.senderName)
          : input.senderName?.trim() ||
            senderPostalAddress ||
            senderPoBoxCode ||
            'A Guest Correspondent';

        const dispatchNotifCopy = buildDispatchNotificationCopy({
          senderName: hideOrigin ? null : resolvedSenderDisplayName,
          isAnonymous: hideOrigin,
          isExpress: useExpress,
          carrier: transit.carrier,
          distanceKm: transit.distanceKm,
          durationMinutes: effectiveDurationMinutes,
        });

        const isEncrypted = input.encryptionVersion === 1;
        const wordCount = isEncrypted
          ? input.wordCount
          : input.body.split(/\s+/).filter(Boolean).length;

        const created = await persistDispatchedLetter({
          input,
          sessionUser,
          isAnon,
          hideOrigin,
          anonFpHash,
          senderPostalAddress,
          resolvedSenderDisplayName,
          senderGuestDeskId,
          anonReplyTokenHash,
          recipientData,
          effectiveRecipientCity,
          transit,
          sentAt,
          arrivesAt,
          isEncrypted,
          wordCount,
          deliveryState,
          dispatchNotifCopy,
        });

        if (created && recipientData.recipientUser && deliveryState === 'QUEUED') {
          await dispatchWebPushForLetter({
            recipientUserId: recipientData.recipientUser.id,
            copy: dispatchNotifCopy,
          });
        }

        if (isAnon) {
          await constantTimePadding(startedAt, 150);
        }

        const responsePayload: Record<string, unknown> = {
          status: 'accepted',
          letterId: created?.letterId ?? null,
          deliveryState: isAnon ? 'QUEUED' : deliveryState,
          destinationCitySlug: recipientData.hideReplyDestination
            ? UNDISCLOSED_ORIGIN_SLUG
            : effectiveRecipientCity,
          distanceKm:
            hideOrigin || recipientData.hideReplyDestination ? 0 : transit.distanceKm,
          senderPostalAddress: input.anonymous ? null : senderPostalAddress,
          replyCoupon,
          replyCouponIsNew,
          guestDeskId: senderGuestDeskId,
          recipientPostalAddress:
            recipientData.recipientAddressedByHandle && !recipientData.recipientUser?.hideHandle
              ? recipientData.recipientPostalAddress
              : null,
          encrypted: isEncrypted,
          carrier: transit.carrier,
          postage: transit.postage,
          sentAt: sentAt.toISOString(),
          arrivesAt: arrivesAt.toISOString(),
          recallUntil: deliveryState === 'QUEUED' || isAnon ? recallUntil.toISOString() : null,
        };

        if (idemScope) {
          void trackIdempotentExecution(
            idemScope,
            Promise.resolve({ status: 202, body: responsePayload })
          );
        }
        return NextResponse.json(responsePayload, { status: 202 });
      } catch (err) {
        console.error('Dispatch error:', err);
        return NextResponse.json({ error: 'Unable to dispatch letter' }, { status: 500 });
      }
    }),
    CACHE_CONTROL.privateNoStore
  );
}
