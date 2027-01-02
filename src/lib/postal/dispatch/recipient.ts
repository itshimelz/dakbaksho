import type { NextRequest } from 'next/server';
import { and, eq, inArray, or } from 'drizzle-orm';
import { db } from '@/db';
import {
  contacts,
  letters,
  sharedLetterLinks,
  userBlockedSenders,
  users,
} from '@/db/schema';
import {
  DEFAULT_ANON_DAILY_CAP,
  DEFAULT_ANONYMOUS_SENDER_NAME,
  evaluateReceivingDecision,
  normalizeAnonymousSenderName,
  resolveSafeCitySlug,
  UNDISCLOSED_ORIGIN_SLUG,
} from '@/lib/postal/addressing';
import { resolveRecipientByAddress } from '@/lib/postal/handle-registry';
import {
  formatPostalEmail,
  getPostalEmailCandidates,
  parsePostalAddress,
} from '@/lib/postal/handles';
import {
  SEALED_CLAIM_COOKIE_NAME,
  getClaimTokenForSlug,
  verifyRecipientClaimToken,
} from '@/lib/postal/shared-link-claim';
import { calculate1886Transit } from '@/lib/postal/transit';
import { resolvePostalActor } from '@/lib/security/actor';
import { hashEmailLookup } from '@/lib/security/crypto';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';
import type { ReceivingPolicy } from '@/types/postal';
import type {
  DispatchErrorResult,
  DispatchInput,
  DispatchSessionUser,
  DispatchSilentDropResult,
  ResolvedRecipientData,
} from '@/lib/postal/dispatch/types';

type ResolveRecipientParams = {
  request: NextRequest;
  input: DispatchInput;
  sessionUser: DispatchSessionUser | null;
  isAnon: boolean;
  anonFpHash: string | null;
  senderPostalAddress: string | null;
  senderPoBoxCode: string | null;
};

type ResolveRecipientOutcome =
  | { ok: true; data: ResolvedRecipientData }
  | DispatchErrorResult
  | DispatchSilentDropResult;

async function resolveCouponReplyRecipient(params: {
  request: NextRequest;
  input: DispatchInput;
  sessionUser: DispatchSessionUser | null;
}): Promise<ResolveRecipientOutcome> {
  const { request, input, sessionUser } = params;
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
    .where(eq(letters.letterId, input.replyToLetterId!))
    .limit(1);

  const canBlindReplyToAccount = Boolean(
    orig && (orig.isAnonymous || orig.senderType === 'ANONYMOUS') && orig.senderUserId
  );
  const canReplyViaGuestDesk = Boolean(orig?.senderGuestDeskId || orig?.anonReplyTokenHash);

  if (!orig || (!canBlindReplyToAccount && !canReplyViaGuestDesk)) {
    return {
      ok: false,
      kind: 'error',
      status: 404,
      body: { error: 'This letter cannot receive an anonymous reply.' },
    };
  }

  const isAuthorizedRecipient =
    (actor.scope === 'ACCOUNT' && Boolean(orig.recipientUserId) && orig.recipientUserId === actor.userId) ||
    (actor.scope === 'GUEST' && Boolean(orig.recipientGuestDeskId) && orig.recipientGuestDeskId === actor.guestDeskId);
  if (!isAuthorizedRecipient) {
    return {
      ok: false,
      kind: 'error',
      status: 403,
      body: { error: 'Only the original recipient can reply privately to this letter.' },
    };
  }

  let recipientUser: typeof users.$inferSelect | undefined;
  let recipientGuestDeskId: string | null = null;

  if (orig.senderUserId) {
    if (sessionUser?.id && sessionUser.id === orig.senderUserId) {
      return {
        ok: false,
        kind: 'error',
        status: 400,
        body: { error: 'You cannot reply to your own letter.', code: 'SELF_SEND_FORBIDDEN' },
      };
    }
    const [origSender] = await db
      .select()
      .from(users)
      .where(eq(users.id, orig.senderUserId))
      .limit(1);
    if (!origSender) {
      return {
        ok: false,
        kind: 'error',
        status: 404,
        body: { error: 'The original sender account is no longer available.' },
      };
    }
    recipientUser = origSender;
  } else if (orig.senderGuestDeskId) {
    recipientGuestDeskId = orig.senderGuestDeskId;
  }

  const couponTargetDisplayName = orig.isAnonymous
    ? normalizeAnonymousSenderName(orig.senderDisplayName)
    : orig.senderDisplayName || DEFAULT_ANONYMOUS_SENDER_NAME;
  const hideReplyDestination =
    orig.isAnonymous ||
    Boolean(orig.senderUserId && orig.senderType === 'ANONYMOUS') ||
    !orig.senderCitySlug ||
    orig.senderCitySlug === UNDISCLOSED_ORIGIN_SLUG;
  const couponTargetCitySlug = resolveSafeCitySlug(orig.senderCitySlug, input.senderCity);

  return {
    ok: true,
    data: {
      recipientUser,
      recipientEmailHash: null,
      recipientPoBoxCode: null,
      recipientPostalAddress: null,
      recipientAddressedByHandle: false,
      recipientGuestDeskId,
      couponTargetDisplayName,
      couponTargetCitySlug,
      hideReplyDestination,
      deliveryState: 'QUEUED',
      validatedReplyToLetterId: orig.letterId,
    },
  };
}

async function resolveAddressedRecipient(
  params: ResolveRecipientParams
): Promise<ResolveRecipientOutcome> {
  const {
    request,
    input,
    sessionUser,
    isAnon,
    anonFpHash,
    senderPostalAddress,
    senderPoBoxCode,
  } = params;

  if (!input.recipientIdentifier) {
    return {
      ok: false,
      kind: 'error',
      status: 400,
      body: { error: 'Recipient PO Box code or @dakbaksho.org address is required.' },
    };
  }

  const parsedAddr = parsePostalAddress(input.recipientIdentifier);
  if (parsedAddr.kind === 'invalid') {
    return { ok: false, kind: 'error', status: 400, body: { error: parsedAddr.error } };
  }

  let recipientUser: typeof users.$inferSelect | undefined;
  let recipientEmailHash: string | null = null;
  let recipientPoBoxCode: string | null = null;
  let recipientPostalAddress: string | null = null;
  let recipientAddressedByHandle = false;
  let isProvisionalRecipient = false;
  let validatedReplyToLetterId: string | null = null;
  let isReplyingToSharedLink = false;

  if (parsedAddr.kind === 'external_email') {
    if (
      sessionUser?.email &&
      parsedAddr.email.trim().toLowerCase() === sessionUser.email.trim().toLowerCase()
    ) {
      return {
        ok: false,
        kind: 'error',
        status: 400,
        body: {
          error: 'You cannot send mail to your own email address.',
          code: 'SELF_SEND_FORBIDDEN',
        },
      };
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
    if (isAnon) {
      return {
        ok: false,
        kind: 'silent_drop',
        carrier: fallbackTransit.carrier,
        postage: fallbackTransit.postage,
        durationMs: fallbackTransit.durationMs,
        encrypted: input.encryptionVersion === 1,
      };
    }
    return {
      ok: false,
      kind: 'error',
      status: 404,
      body: {
        error:
          parsedAddr.kind === 'postal_email'
            ? 'Recipient @dakbaksho.org address not found.'
            : parsedAddr.kind === 'po_box'
              ? 'Recipient PO Box not found.'
              : 'Mail can only be sent to an existing PO Box or @dakbaksho.org handle.',
      },
    };
  }

  if (recipientUser && parsedAddr.kind === 'postal_email' && recipientUser.hideHandle) {
    if (isAnon) {
      return {
        ok: false,
        kind: 'silent_drop',
        carrier: 'City Foot Post',
        postage: '1d',
        durationMs: 20 * 60 * 1000,
        encrypted: input.encryptionVersion === 1,
      };
    }
    return {
      ok: false,
      kind: 'error',
      status: 404,
      body: { error: 'Recipient @dakbaksho.org address not found.' },
    };
  }

  let deliveryState: string = isProvisionalRecipient ? 'QUEUED' : 'PENDING_CLAIM';

  if (recipientUser) {
    const isSelf = Boolean(sessionUser && sessionUser.id === recipientUser.id);

    let isBlocked = false;
    const blockConditions = [];
    if (sessionUser?.id) {
      blockConditions.push(eq(userBlockedSenders.blockedUserId, sessionUser.id));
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
    if (!isAnon && sessionUser && policy === 'CONTACTS_ONLY' && senderPoBoxCode) {
      const senderCandidates = senderPostalAddress
        ? getPostalEmailCandidates(senderPostalAddress)
        : [];
      const matchCondition =
        senderCandidates.length > 0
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
          return {
            ok: false,
            kind: 'error',
            status: 403,
            body: {
              error: 'Replies are disabled for public sealed links.',
              code: 'PUBLIC_LINK_NO_REPLY',
            },
          };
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
      return {
        ok: false,
        kind: 'error',
        status: decision.httpStatus ?? 403,
        body: { error: message, code: decision.reason },
      };
    }

    if (decision.outcome === 'SILENT_DROP') {
      if (isReplyingToSharedLink && !sessionUser && decision.reason !== 'SENDER_BLOCKED') {
        if (decision.reason === 'ANONYMOUS_DISALLOWED') {
          return {
            ok: false,
            kind: 'error',
            status: 403,
            body: {
              error:
                'This correspondent only accepts replies from signed-in Dakbaksho accounts. Please sign in to reply.',
              code: decision.reason,
            },
          };
        }
        if (decision.reason === 'MAILBOX_PAUSED') {
          return {
            ok: false,
            kind: 'error',
            status: 403,
            body: { error: 'This correspondent has paused incoming mail.', code: decision.reason },
          };
        }
        if (decision.reason === 'ANON_CAP_EXCEEDED') {
          return {
            ok: false,
            kind: 'error',
            status: 429,
            body: {
              error:
                "This correspondent's inbox has reached today's guest reply limit. Please try again tomorrow or sign in.",
              code: decision.reason,
            },
          };
        }
      }
      return {
        ok: false,
        kind: 'silent_drop',
        carrier: 'City Foot Post',
        postage: '1d',
        durationMs: 20 * 60 * 1000,
        encrypted: input.encryptionVersion === 1,
      };
    }

    deliveryState = decision.deliveryState ?? 'QUEUED';
  }

  return {
    ok: true,
    data: {
      recipientUser,
      recipientEmailHash,
      recipientPoBoxCode,
      recipientPostalAddress,
      recipientAddressedByHandle,
      recipientGuestDeskId: null,
      couponTargetDisplayName: null,
      couponTargetCitySlug: null,
      hideReplyDestination: false,
      deliveryState,
      validatedReplyToLetterId,
    },
  };
}

export async function resolveDispatchRecipient(
  params: ResolveRecipientParams
): Promise<ResolveRecipientOutcome> {
  if (params.input.replyViaCoupon && params.input.replyToLetterId) {
    return resolveCouponReplyRecipient({
      request: params.request,
      input: params.input,
      sessionUser: params.sessionUser,
    });
  }
  return resolveAddressedRecipient(params);
}
