import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import {
  contacts,
  letters,
  notifications,
  outboxEvents,
  pushSubscriptions,
  sharedLetterLinks,
  userBlockedSenders,
  userMailboxCounters,
  users,
} from '@/db/schema';
import { isWebPushConfigured, sendWebPushNotification } from '@/lib/security/web-push';
import { auth } from '@/lib/auth';
import {
  DEFAULT_ANON_DAILY_CAP,
  DEFAULT_ANONYMOUS_SENDER_NAME,
  evaluateReceivingDecision,
  normalizeAnonymousSenderName,
  RECALL_WINDOW_MS,
  resolveSafeCitySlug,
  UNDISCLOSED_ORIGIN_SLUG,
} from '@/lib/postal/addressing';
import {
  formatPostalEmail,
  getPostalEmailCandidates,
  parsePostalAddress,
} from '@/lib/postal/handles';
import { resolveRecipientByAddress } from '@/lib/postal/handle-registry';
import { buildDispatchNotificationCopy } from '@/lib/postal/notifications';
import { calculate1886Transit } from '@/lib/postal/transit';
import { areMutualContacts } from '@/lib/postal/mutual-contact';
import {
  SEALED_CLAIM_COOKIE_NAME,
  getClaimTokenForSlug,
  verifyRecipientClaimToken,
} from '@/lib/postal/shared-link-claim';
import {
  constantTimePadding,
  hashAnonFingerprint,
  hashEmailLookup,
} from '@/lib/security/crypto';
import {
  GUEST_DESK_HEADER,
  resolveOrCreateGuestDesk,
  resolvePostalActor,
} from '@/lib/security/actor';
import { getClientIp, readJsonBody } from '@/lib/security/http';
import {
  verifyBotHeuristics,
  verifyTurnstileToken,
} from '@/lib/security/human-verify';
import { checkPersistentRateLimit, checkRateLimit } from '@/lib/security/rate-limit';
import {
  getCachedIdempotentResponse,
  getInFlightIdempotentRequest,
  normalizeIdempotencyKey,
  trackIdempotentExecution,
} from '@/lib/security/idempotency';
import { runDispatchModeration } from '@/lib/postal/dispatch-moderation';
import { dispatchLetterSchema } from '@/lib/security/validation';
import type { ReceivingPolicy } from '@/types/postal';

const LOCAL_DEV_TRANSIT_MS = 3 * 60 * 1000;

function resolveTransitDurationMs(durationMs: number): number {
  return process.env.NODE_ENV === 'development' ? LOCAL_DEV_TRANSIT_MS : durationMs;
}

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const startedAt = Date.now();
    try {
    const rawBody = await readJsonBody(request);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }

    const parsed = dispatchLetterSchema.safeParse(rawBody.data);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const fieldName = firstIssue?.path?.join('.') || 'payload';
      const issueMsg = firstIssue?.message || 'Invalid letter payload';
      return NextResponse.json(
        { error: `Invalid ${fieldName}: ${issueMsg}`, details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const session = await auth.api.getSession({ headers: request.headers });
    const isAnon = input.anonymous || !session?.user;
    const hideOrigin = Boolean(input.anonymous);
    const rawIdemKey = normalizeIdempotencyKey(request.headers.get('idempotency-key'));
    const idemScope = rawIdemKey
      ? `dispatch:${session?.user?.id ?? getClientIp(request)}:${rawIdemKey}`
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

    const moderation = await runDispatchModeration(
      input.encryptionVersion === 0
        ? {
            senderName: input.senderName,
            recipientName: input.recipientName,
            encryptionVersion: input.encryptionVersion,
            salutation: input.salutation,
            body: input.body,
            closing: input.closing,
          }
        : {
            senderName: input.senderName,
            recipientName: input.recipientName,
            encryptionVersion: input.encryptionVersion,
          }
    );
    if (!moderation.ok) {
      return NextResponse.json({ error: moderation.error }, { status: 400 });
    }

    const ip = getClientIp(request);
    const ua = request.headers.get('user-agent') || 'unknown';
    const anonFpHash = isAnon ? hashAnonFingerprint(ip, ua) : null;

    if (!session?.user) {
      const botCheck = verifyBotHeuristics({
        honeypot: input.honeypot,
        formLoadedAtMs: input.formLoadedAtMs,
      });
      if (!botCheck.ok) {
        return NextResponse.json(
          { error: 'Unable to verify human dispatch. Please compose and try again.' },
          { status: 400 }
        );
      }

      const turnstile = await verifyTurnstileToken(input.turnstileToken, ip);
      if (!turnstile.ok) {
        return NextResponse.json({ error: turnstile.error }, { status: 400 });
      }
    } else if (input.anonymous) {
      const rl = await checkPersistentRateLimit(`rl:dispatch:anon_usr:${session.user.id}`, 2, 900);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Post box temporarily busy. Please wait before posting another anonymous letter.' },
          { status: 429 }
        );
      }
    }

    let senderPostalAddress: string | null = null;
    let senderPoBoxCode: string | null = null;

    if (!isAnon && session?.user) {
      const rl = await checkRateLimit(`rl:dispatch:usr:${session.user.id}`, 10, 10 / 600);
      if (!rl.allowed) {
        return NextResponse.json({ error: 'Dispatch rate limit reached.' }, { status: 429 });
      }
      const [senderRow] = await db
        .select({ handle: users.handle, poBoxCode: users.poBoxCode })
        .from(users)
        .where(eq(users.id, session.user.id))
        .limit(1);
      if (senderRow) {
        senderPoBoxCode = senderRow.poBoxCode;
        if (senderRow.handle) {
          senderPostalAddress = formatPostalEmail(senderRow.handle);
        }
      }
    } else if (hideOrigin) {
      const rl = await checkPersistentRateLimit(`rl:dispatch:anon_ip:${anonFpHash}`, 2, 900);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Post box temporarily busy. Please wait before posting another anonymous letter.' },
          { status: 429 }
        );
      }
    } else {
      const rl = await checkPersistentRateLimit(`rl:dispatch:guest_ip:${anonFpHash}`, 5, 900);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Please wait a few minutes before posting another guest letter.' },
          { status: 429 }
        );
      }
    }

    let recipientUser: typeof users.$inferSelect | undefined;
    let recipientEmailHash: string | null = null;
    let recipientPoBoxCode: string | null = null;
    let recipientPostalAddress: string | null = null;
    let recipientAddressedByHandle = false;
    let isProvisionalRecipient = false;
    let recipientGuestDeskId: string | null = null;
    let couponTargetDisplayName: string | null = null;
    let couponTargetCitySlug: string | null = null;
    let hideReplyDestination = false;
    let deliveryState: string = 'PENDING_CLAIM';
    let validatedReplyToLetterId: string | null = null;
    let isReplyingToSharedLink = false;

    if (input.replyViaCoupon && input.replyToLetterId) {
      const actor = await resolvePostalActor(request);
      const [orig] = await db
        .select({
          letterId: letters.letterId,
          senderType: letters.senderType,
          isAnonymous: letters.isAnonymous,
          senderUserId: letters.senderUserId,
          senderGuestDeskId: letters.senderGuestDeskId,
          recipientUserId: letters.recipientUserId,
          recipientGuestDeskId: letters.recipientGuestDeskId,
          anonReplyTokenHash: letters.anonReplyTokenHash,
          senderDisplayName: letters.senderDisplayName,
          senderCitySlug: letters.senderCitySlug,
        })
        .from(letters)
        .where(eq(letters.letterId, input.replyToLetterId))
        .limit(1);

      const canBlindReplyToAccount = Boolean(
        orig && (orig.isAnonymous || orig.senderType === 'ANONYMOUS') && orig.senderUserId
      );
      const canReplyViaGuestDesk = Boolean(orig?.senderGuestDeskId || orig?.anonReplyTokenHash);

      if (!orig || (!canBlindReplyToAccount && !canReplyViaGuestDesk)) {
        return NextResponse.json(
          { error: 'This letter cannot receive an anonymous reply.' },
          { status: 404 }
        );
      }

      const isAuthorizedRecipient =
        (actor.scope === 'ACCOUNT' && Boolean(orig.recipientUserId) && orig.recipientUserId === actor.userId) ||
        (actor.scope === 'GUEST' && Boolean(orig.recipientGuestDeskId) && orig.recipientGuestDeskId === actor.guestDeskId);
      if (!isAuthorizedRecipient) {
        return NextResponse.json(
          { error: 'Only the original recipient can reply privately to this letter.' },
          { status: 403 }
        );
      }

      if (orig.senderUserId) {
        if (session?.user?.id && session.user.id === orig.senderUserId) {
          return NextResponse.json(
            { error: 'You cannot reply to your own letter.', code: 'SELF_SEND_FORBIDDEN' },
            { status: 400 }
          );
        }
        const [origSender] = await db
          .select()
          .from(users)
          .where(eq(users.id, orig.senderUserId))
          .limit(1);
        if (!origSender) {
          return NextResponse.json(
            { error: 'The original sender account is no longer available.' },
            { status: 404 }
          );
        }
        recipientUser = origSender;
        recipientPoBoxCode = null;
        recipientPostalAddress = null;
      } else if (orig.senderGuestDeskId) {
        recipientGuestDeskId = orig.senderGuestDeskId;
      }

      couponTargetDisplayName = orig.isAnonymous
        ? normalizeAnonymousSenderName(orig.senderDisplayName)
        : orig.senderDisplayName || DEFAULT_ANONYMOUS_SENDER_NAME;
      hideReplyDestination =
        orig.isAnonymous ||
        Boolean(orig.senderUserId && orig.senderType === 'ANONYMOUS') ||
        !orig.senderCitySlug ||
        orig.senderCitySlug === UNDISCLOSED_ORIGIN_SLUG;
      couponTargetCitySlug = resolveSafeCitySlug(orig.senderCitySlug, input.senderCity);
      deliveryState = 'QUEUED';
      validatedReplyToLetterId = orig.letterId;
    } else {
      if (!input.recipientIdentifier) {
        return NextResponse.json(
          { error: 'Recipient PO Box code or @dakbaksho.org address is required.' },
          { status: 400 }
        );
      }

      const parsedAddr = parsePostalAddress(input.recipientIdentifier);
      if (parsedAddr.kind === 'invalid') {
        return NextResponse.json({ error: parsedAddr.error }, { status: 400 });
      }

      if (parsedAddr.kind === 'external_email') {
        if (
          session?.user?.email &&
          parsedAddr.email.trim().toLowerCase() === session.user.email.trim().toLowerCase()
        ) {
          return NextResponse.json(
            {
              error: 'You cannot send mail to your own email address.',
              code: 'SELF_SEND_FORBIDDEN',
            },
            { status: 400 }
          );
        }
        recipientEmailHash = hashEmailLookup(parsedAddr.email);
        const rows = await db
          .select()
          .from(users)
          .where(eq(users.emailLookupHash, recipientEmailHash))
          .limit(1);
        recipientUser = rows[0];
        if (recipientUser?.handle) {
          recipientPostalAddress = formatPostalEmail(recipientUser.handle);
        }
      } else {
        const resolved = await resolveRecipientByAddress(input.recipientIdentifier);
        recipientUser = resolved?.user;
        recipientAddressedByHandle = parsedAddr.kind === 'postal_email';
        recipientPoBoxCode =
          resolved?.poBoxCode ?? (parsedAddr.kind === 'po_box' ? parsedAddr.code : null);
        recipientPostalAddress =
          parsedAddr.kind === 'postal_email'
            ? (resolved?.postalAddress ?? parsedAddr.address)
            : null;
        isProvisionalRecipient = Boolean(resolved?.provisionalHandle);
      }

      if (!recipientUser && !isProvisionalRecipient) {
        const fallbackTransit = calculate1886Transit(
          input.senderCity,
          resolveSafeCitySlug(input.recipientCity, input.senderCity)
        );
        const fallbackArrival = new Date(
          Date.now() + resolveTransitDurationMs(fallbackTransit.durationMs)
        );
        if (isAnon) {
          await constantTimePadding(startedAt, 150);
          return NextResponse.json(
            {
              status: 'accepted',
              letterId: null,
              encrypted: input.encryptionVersion === 1,
              carrier: fallbackTransit.carrier,
              postage: fallbackTransit.postage,
              arrivesAt: fallbackArrival.toISOString(),
            },
            { status: 202 }
          );
        }
        return NextResponse.json(
          {
            error:
              parsedAddr.kind === 'postal_email'
                ? 'Recipient @dakbaksho.org address not found.'
                : parsedAddr.kind === 'po_box'
                  ? 'Recipient PO Box not found.'
                  : 'Mail can only be sent to an existing PO Box or @dakbaksho.org handle.',
          },
          { status: 404 }
        );
      }

      if (recipientUser && parsedAddr.kind === 'postal_email' && recipientUser.hideHandle) {
        if (isAnon) {
          await constantTimePadding(startedAt, 150);
          return NextResponse.json(
            {
              status: 'accepted',
              letterId: null,
              encrypted: input.encryptionVersion === 1,
              carrier: 'City Foot Post',
              postage: '1d',
              arrivesAt: new Date(
                Date.now() + resolveTransitDurationMs(20 * 60 * 1000)
              ).toISOString(),
            },
            { status: 202 }
          );
        }
        return NextResponse.json(
          { error: 'Recipient @dakbaksho.org address not found.' },
          { status: 404 }
        );
      }

      deliveryState = isProvisionalRecipient ? 'QUEUED' : 'PENDING_CLAIM';

      if (recipientUser) {
        const isSelf = Boolean(session?.user && session.user.id === recipientUser.id);

        let isBlocked = false;
        const blockConditions = [];
        if (session?.user?.id) {
          blockConditions.push(eq(userBlockedSenders.blockedUserId, session.user.id));
        }
        if (anonFpHash) {
          blockConditions.push(eq(userBlockedSenders.blockedAnonFpHash, anonFpHash));
        }
        if (blockConditions.length > 0) {
          const blocked = await db
            .select({ id: userBlockedSenders.id })
            .from(userBlockedSenders)
            .where(
              and(
                eq(userBlockedSenders.userId, recipientUser.id),
                blockConditions.length === 1 ? blockConditions[0] : or(...blockConditions)
              )
            )
            .limit(1);
          isBlocked = blocked.length > 0;
        }

        const policy: ReceivingPolicy = recipientUser.receivingPolicy ?? 'EVERYONE';

        let isContact = false;
        if (!isAnon && session?.user && policy === 'CONTACTS_ONLY' && senderPoBoxCode) {
          const senderCandidates = senderPostalAddress
            ? getPostalEmailCandidates(senderPostalAddress)
            : [];
          const matchCondition = senderCandidates.length > 0
            ? or(
                eq(contacts.poBoxCode, senderPoBoxCode),
                inArray(contacts.postalAddress, senderCandidates)
              )
            : eq(contacts.poBoxCode, senderPoBoxCode);
          const [contactRow] = await db
            .select({ contactId: contacts.contactId })
            .from(contacts)
            .where(and(eq(contacts.userId, recipientUser.id), matchCondition))
            .limit(1);
          isContact = Boolean(contactRow);
        }

        let withinAnonCap = true;
        if (isAnon && !isBlocked && policy === 'EVERYONE' && recipientUser.allowAnonymousMail) {
          const rawCap =
            typeof recipientUser.anonDailyCap === 'number' &&
            Number.isFinite(recipientUser.anonDailyCap)
              ? Math.floor(recipientUser.anonDailyCap)
              : DEFAULT_ANON_DAILY_CAP;
          const dailyAllowance = Math.max(0, Math.min(rawCap, 1000));
          if (dailyAllowance === 0) {
            withinAnonCap = false;
          } else {
            const shield = await checkPersistentRateLimit(
              `rl:inbox:anon_rcpt:${recipientUser.id}`,
              dailyAllowance,
              86400
            );
            withinAnonCap = shield.allowed;
          }
        }

        if (input.replyToLetterId) {
          const [refLetter] = await db
            .select({
              letterId: letters.letterId,
              deliveryState: letters.deliveryState,
              senderUserId: letters.senderUserId,
              recipientUserId: letters.recipientUserId,
              recipientGuestDeskId: letters.recipientGuestDeskId,
            })
            .from(letters)
            .where(eq(letters.letterId, input.replyToLetterId))
            .limit(1);

          if (refLetter && refLetter.deliveryState === 'SHARED_LINK') {
            const [refLink] = await db
              .select({
                slug: sharedLetterLinks.slug,
                accessMode: sharedLetterLinks.accessMode,
                unlockAt: sharedLetterLinks.unlockAt,
                openedAt: sharedLetterLinks.openedAt,
                claimedTokenHash: sharedLetterLinks.claimedTokenHash,
                frozenAt: sharedLetterLinks.frozenAt,
                revokedAt: sharedLetterLinks.revokedAt,
              })
              .from(sharedLetterLinks)
              .where(eq(sharedLetterLinks.letterId, refLetter.letterId))
              .limit(1);
            if (refLink?.accessMode === 'PUBLIC') {
              return NextResponse.json(
                {
                  error: 'Replies are disabled for public sealed links.',
                  code: 'PUBLIC_LINK_NO_REPLY',
                },
                { status: 403 }
              );
            }
            const unlocked = !refLink?.unlockAt || refLink.unlockAt.getTime() <= Date.now();
            const claimToken = refLink
              ? getClaimTokenForSlug(
                  request.cookies.get(SEALED_CLAIM_COOKIE_NAME)?.value,
                  refLink.slug
                )
              : null;
            const claimAuthorized = Boolean(
              refLink &&
                (!refLink.claimedTokenHash ||
                  verifyRecipientClaimToken(refLink.slug, claimToken, refLink.claimedTokenHash))
            );
            if (
              refLink &&
              !refLink.revokedAt &&
              !refLink.frozenAt &&
              unlocked &&
              Boolean(refLink.openedAt) &&
              claimAuthorized &&
              refLetter.senderUserId === recipientUser.id
            ) {
              validatedReplyToLetterId = refLetter.letterId;
              isReplyingToSharedLink = true;
            }
          } else if (refLetter) {
            const actor = await resolvePostalActor(request);
            const matchesPair =
              refLetter.senderUserId === recipientUser.id &&
              ((actor.scope === 'ACCOUNT' && refLetter.recipientUserId === actor.userId) ||
                (actor.scope === 'GUEST' && refLetter.recipientGuestDeskId === actor.guestDeskId));
            if (matchesPair) {
              validatedReplyToLetterId = refLetter.letterId;
            }
          }
        }

        const decision = evaluateReceivingDecision({
          isAnon,
          isSelf,
          isBlocked,
          isContact,
          policy,
          allowAnonymousMail: recipientUser.allowAnonymousMail,
          withinAnonCap,
        });

        if (decision.outcome === 'REJECT') {
          const message =
            decision.reason === 'SELF_SEND_FORBIDDEN'
              ? 'You cannot send mail to your own handle or PO Box.'
              : 'This correspondent has paused incoming mail.';
          return NextResponse.json(
            { error: message, code: decision.reason },
            { status: decision.httpStatus ?? 403 }
          );
        }

        if (decision.outcome === 'SILENT_DROP') {
          if (isReplyingToSharedLink && !session?.user && decision.reason !== 'SENDER_BLOCKED') {
            if (decision.reason === 'ANONYMOUS_DISALLOWED') {
              return NextResponse.json(
                {
                  error:
                    'This correspondent only accepts replies from signed-in Dakbaksho accounts. Please sign in to reply.',
                  code: decision.reason,
                },
                { status: 403 }
              );
            }
            if (decision.reason === 'MAILBOX_PAUSED') {
              return NextResponse.json(
                { error: 'This correspondent has paused incoming mail.', code: decision.reason },
                { status: 403 }
              );
            }
            if (decision.reason === 'ANON_CAP_EXCEEDED') {
              return NextResponse.json(
                {
                  error:
                    "This correspondent's inbox has reached today's guest reply limit. Please try again tomorrow or sign in.",
                  code: decision.reason,
                },
                { status: 429 }
              );
            }
          }
          await constantTimePadding(startedAt, 150);
          return NextResponse.json(
            {
              status: 'accepted',
              letterId: null,
              encrypted: input.encryptionVersion === 1,
              carrier: 'City Foot Post',
              postage: '1d',
              arrivesAt: new Date(
                Date.now() + resolveTransitDurationMs(20 * 60 * 1000)
              ).toISOString(),
            },
            { status: 202 }
          );
        }

        deliveryState = decision.deliveryState ?? 'QUEUED';
      }
    }

    if (moderation.quarantine) {
      deliveryState = 'QUARANTINED';
    }

    const guestDesk =
      !session?.user && !senderPostalAddress
        ? await resolveOrCreateGuestDesk(
            input.guestCouponToken || request.headers.get(GUEST_DESK_HEADER)
          )
        : null;
    const replyCoupon = guestDesk ? guestDesk.token : null;
    const replyCouponIsNew = Boolean(guestDesk?.isNew);
    const anonReplyTokenHash = guestDesk ? guestDesk.tokenHash : null;
    const senderGuestDeskId = guestDesk ? guestDesk.guestDeskId : null;

    const effectiveRecipientCity = resolveSafeCitySlug(
      couponTargetCitySlug || recipientUser?.homeCitySlug || input.recipientCity,
      input.senderCity
    );
    const useExpress = Boolean(
      input.expressDelivery &&
        !input.anonymous &&
        !input.replyViaCoupon &&
        session?.user &&
        recipientUser &&
        (await areMutualContacts(session.user.id, recipientUser.id))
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

    const created = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(letters)
        .values({
          sentAt,
          clientDispatchId: input.clientDispatchId,
          senderType: isAnon ? 'ANONYMOUS' : 'USER',
          isAnonymous: hideOrigin,
          senderUserId: session?.user ? session.user.id : null,
          senderGuestDeskId,
          senderPostalAddress: input.anonymous ? null : senderPostalAddress,
          senderGuestSessionHash: null,
          senderDisplayName: resolvedSenderDisplayName,
          senderCitySlug: input.senderCity,
          senderAnonFpHash: anonFpHash,
          anonReplyTokenHash,
          recipientUserId: recipientUser?.id ?? null,
          recipientGuestDeskId,
          hideDestination: hideReplyDestination,
          recipientPoBoxCode: input.replyViaCoupon
            ? null
            : (recipientUser?.poBoxCode ?? recipientPoBoxCode),
          recipientPostalAddress,
          recipientEmailHash,
          recipientDisplayName:
            couponTargetDisplayName ||
            input.recipientName ||
            (recipientUser?.hideHandle ? undefined : recipientPostalAddress) ||
            recipientPoBoxCode ||
            'Correspondent',
          recipientCitySlug: effectiveRecipientCity,
          distanceKm: transit.distanceKm,
          leagues: transit.leagues,
          carrierMode: transit.carrier,
          totalHours: transit.totalHours,
          postageTariff: transit.postage,
          arrivesAt,
          salutation: isEncrypted ? null : input.salutation,
          bodyText: isEncrypted ? null : input.body,
          wordCount,
          closing: isEncrypted ? null : input.closing,
          encryptionVersion: isEncrypted ? 1 : 0,
          encryptedPayload: isEncrypted ? input.encryptedPayload : null,
          payloadIv: isEncrypted ? input.payloadIv : null,
          recipientWrappedKey: isEncrypted ? input.recipientWrappedKey : null,
          senderWrappedKey: isEncrypted ? (input.senderWrappedKey ?? null) : null,
          stationerySpec: input.stationery,
          replyToLetterId: validatedReplyToLetterId,
          deliveryState,
        })
        .onConflictDoNothing({ target: letters.clientDispatchId })
        .returning();

      if (inserted && session?.user?.id) {
        const sentDistanceKm = inserted.distanceKm ?? 0;
        await tx
          .insert(userMailboxCounters)
          .values({
            userId: session.user.id,
            sentCount: 1,
            totalDistanceKm: sentDistanceKm,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: userMailboxCounters.userId,
            set: {
              sentCount: sql`${userMailboxCounters.sentCount} + 1`,
              totalDistanceKm: sql`${userMailboxCounters.totalDistanceKm} + ${sentDistanceKm}`,
              updatedAt: new Date(),
            },
          });
      }

      if (inserted && recipientUser && deliveryState === 'QUEUED') {
        await tx
          .insert(userMailboxCounters)
          .values({
            userId: recipientUser.id,
            inTransitCount: 1,
            unreadNotifCount: 1,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: userMailboxCounters.userId,
            set: {
              inTransitCount: sql`${userMailboxCounters.inTransitCount} + 1`,
              unreadNotifCount: sql`${userMailboxCounters.unreadNotifCount} + 1`,
              updatedAt: new Date(),
            },
          });

        await tx.insert(outboxEvents).values({
          aggregateType: 'LETTER',
          aggregateId: inserted.letterId,
          eventType: 'LETTER_DISPATCHED',
          payload: {
            letterId: inserted.letterId,
            recipientUserId: recipientUser.id,
            carrier: transit.carrier,
            arrivesAt: arrivesAt.toISOString(),
            encrypted: isEncrypted,
          },
        });

        await tx.insert(notifications).values({
          userId: recipientUser.id,
          letterId: inserted.letterId,
          title: dispatchNotifCopy.title,
          message: dispatchNotifCopy.message,
        });
      }
      return inserted;
    });

    if (created && recipientUser && deliveryState === 'QUEUED' && isWebPushConfigured()) {
      try {
        const subs = await db
          .select({
            id: pushSubscriptions.id,
            endpoint: pushSubscriptions.endpoint,
            p256dh: pushSubscriptions.p256dh,
            auth: pushSubscriptions.auth,
          })
          .from(pushSubscriptions)
          .where(eq(pushSubscriptions.userId, recipientUser.id));

        const expiredIds: string[] = [];
        await Promise.all(
          subs.map(async (sub) => {
            try {
              const result = await sendWebPushNotification(sub, {
                title: dispatchNotifCopy.pushTitle,
                body: dispatchNotifCopy.pushBody,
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

    if (isAnon) {
      await constantTimePadding(startedAt, 150);
    }

    const responsePayload: Record<string, unknown> = {
      status: 'accepted',
      letterId: created?.letterId ?? null,
        deliveryState: isAnon ? 'QUEUED' : deliveryState,
        destinationCitySlug: hideReplyDestination ? UNDISCLOSED_ORIGIN_SLUG : effectiveRecipientCity,
        distanceKm: hideOrigin || hideReplyDestination ? 0 : transit.distanceKm,
        senderPostalAddress: input.anonymous ? null : senderPostalAddress,
        replyCoupon,
        replyCouponIsNew,
        guestDeskId: senderGuestDeskId,
        recipientPostalAddress:
          recipientAddressedByHandle && !recipientUser?.hideHandle
            ? recipientPostalAddress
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
  });
}
