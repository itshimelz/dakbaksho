import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import * as schema from '@/db/schema';
import { buildCanonicalPoBoxCode } from '@/lib/postal/addressing';
import { hashEmailLookup } from '@/lib/security/crypto';
import {
  describeEmailBlockReason,
  extractEmailDomain,
  isBlockedTestOrDisposableEmail,
  normalizeCanonicalEmail,
} from '@/lib/security/email-policy';
import { formatMonogram } from '@/lib/postal/transit';
import { checkNameModeration } from '@/lib/security/moderation-store';
import {
  getEmailControlSettings,
  sendGuardedEmail,
  type GuardedEmailSendResult,
} from '@/lib/email/controls';
import {
  buildPasswordResetEmail,
  buildVerificationEmail,
  buildWelcomeEmail,
} from '@/lib/email/templates';
import { CITY_MAP } from '@/lib/constants/cities';

const SECONDS_PER_DAY = 60 * 60 * 24;
const SESSION_TTL_DAYS = 14;
const MAX_POBOX_GENERATION_ATTEMPTS = 5;

const DEFAULT_AUTH_BASE_URL = (
  process.env.BETTER_AUTH_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.NODE_ENV === 'production' ? 'https://dakbaksho.org' : 'http://localhost:3000')
)
  .trim()
  .replace(/\/+$/, '');

const TRUSTED_AUTH_ORIGINS = Array.from(
  new Set(
    [
      DEFAULT_AUTH_BASE_URL,
      'https://dakbaksho.org',
      'https://www.dakbaksho.org',
      ...(process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3000']),
    ].filter(Boolean)
  )
);

function throwEmailSendError(result: GuardedEmailSendResult): never {
  const message = result.error || 'Could not send email right now. Please try again shortly.';
  switch (result.status) {
    case 'blocked_missing_key':
    case 'blocked_disabled':
      throw new APIError('SERVICE_UNAVAILABLE', { message });
    case 'blocked_quota':
    case 'blocked_cooldown':
      throw new APIError('TOO_MANY_REQUESTS', { message });
    case 'blocked_domain':
      throw new APIError('BAD_REQUEST', { message });
    case 'failed':
    case 'sent':
      throw new APIError('BAD_GATEWAY', { message });
  }
}

async function generateUniquePoBoxForCity(citySlug: string): Promise<string> {
  for (let attempt = 0; attempt < MAX_POBOX_GENERATION_ATTEMPTS; attempt++) {
    const candidate = buildCanonicalPoBoxCode(citySlug);
    const [existing] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.poBoxCode, candidate))
      .limit(1);
    if (!existing) {
      return candidate;
    }
  }
  return buildCanonicalPoBoxCode(citySlug);
}

export const auth = betterAuth({
  baseURL: DEFAULT_AUTH_BASE_URL,
  trustedOrigins: TRUSTED_AUTH_ORIGINS,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    requireEmailVerification: process.env.REQUIRE_VERIFIED_EMAIL === 'true',
    resetPasswordTokenExpiresIn: 3600,
    sendResetPassword: async ({ user, url }) => {
      const email = buildPasswordResetEmail({ name: user.name, resetUrl: url });
      const res = await sendGuardedEmail({
        purpose: 'password_reset',
        to: user.email,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });
      if (!res.ok) {
        throwEmailSendError(res);
      }
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: SECONDS_PER_DAY,
    sendVerificationEmail: async ({ user, url }, request) => {
      const email = buildVerificationEmail({ name: user.name, verificationUrl: url });
      const res = await sendGuardedEmail({
        purpose: 'verification',
        to: user.email,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });
      if (!res.ok) {
        const isSignUpRequest = Boolean(request?.url?.includes('/sign-up'));
        if (isSignUpRequest) {
          const settings = await getEmailControlSettings();
          if (!settings.requireVerifiedEmail) {
            return;
          }
        }
        throwEmailSendError(res);
      }
    },
  },
  socialProviders:
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          },
        }
      : undefined,
  user: {
    additionalFields: {
      poBoxCode: { type: 'string', required: false, input: false },
      handle: { type: 'string', required: false, input: false },
      emailLookupHash: { type: 'string', required: false, input: false },
      monogram: { type: 'string', required: false, input: false },
      homeCitySlug: { type: 'string', required: false, defaultValue: 'dhaka' },
      receivingPolicy: { type: 'string', required: false, defaultValue: 'EVERYONE', input: false },
      allowAnonymousMail: { type: 'boolean', required: false, defaultValue: true, input: false },
      hideHandle: { type: 'boolean', required: false, defaultValue: false, input: false },
      anonDailyCap: { type: 'number', required: false, defaultValue: 1000, input: false },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const settings = await getEmailControlSettings();
          const policy = isBlockedTestOrDisposableEmail(user.email, settings.blockedDomains);
          if (policy.blocked) {
            throw new APIError('BAD_REQUEST', {
              message: describeEmailBlockReason(policy.reason),
            });
          }
          const canonical = normalizeCanonicalEmail(user.email);
          const rawLower = user.email.trim().toLowerCase();
          if (canonical !== rawLower) {
            const domain = extractEmailDomain(canonical);
            const domainMatches = await db
              .select({ email: schema.users.email })
              .from(schema.users)
              .where(sql`LOWER(SPLIT_PART(${schema.users.email}, '@', 2)) IN (${domain}, 'googlemail.com')`)
              .limit(200);
            if (domainMatches.some((row) => normalizeCanonicalEmail(row.email) === canonical)) {
              throw new APIError('CONFLICT', {
                message: 'An account already exists for this email address. Please sign in instead.',
              });
            }
          }
          if (user.name) {
            const nameCheck = await checkNameModeration({ name: user.name });
            if (!nameCheck.allowed) {
              throw new APIError('BAD_REQUEST', {
                message:
                  'That display name is not permitted on Dakbaksho. Please choose a respectful name.',
              });
            }
          }
          const emailHash = hashEmailLookup(user.email);
          const rawCitySlug = (user as { homeCitySlug?: unknown }).homeCitySlug;
          const homeCitySlug =
            typeof rawCitySlug === 'string' &&
            Object.prototype.hasOwnProperty.call(CITY_MAP, rawCitySlug)
              ? rawCitySlug
              : 'dhaka';
          const poBoxCode = await generateUniquePoBoxForCity(homeCitySlug);
          const initials = formatMonogram(user.name || 'E R');
          return {
            data: {
              ...user,
              poBoxCode,
              handle: null,
              emailLookupHash: emailHash,
              monogram: initials,
              homeCitySlug,
              receivingPolicy: 'EVERYONE',
              allowAnonymousMail: true,
              hideHandle: false,
              anonDailyCap: 1000,
            },
          };
        },
        after: async (user) => {
          const emailHash = hashEmailLookup(user.email);
          await db.transaction(async (tx) => {
            await tx
              .insert(schema.userMailboxCounters)
              .values({ userId: user.id })
              .onConflictDoNothing();

            const claimed = await tx
              .update(schema.letters)
              .set({
                recipientUserId: user.id,
                deliveryState: sql`CASE WHEN ${schema.letters.arrivesAt} <= NOW() THEN 'ARRIVED_AT_POSTBOX' ELSE 'IN_TRANSIT' END`,
                version: sql`${schema.letters.version} + 1`,
              })
              .where(
                and(
                  eq(schema.letters.recipientEmailHash, emailHash),
                  eq(schema.letters.deliveryState, 'PENDING_CLAIM'),
                  isNull(schema.letters.recipientUserId)
                )
              )
              .returning({ deliveryState: schema.letters.deliveryState });

            if (claimed.length > 0) {
              const arrived = claimed.filter(
                (row) => row.deliveryState === 'ARRIVED_AT_POSTBOX'
              ).length;
              const inTransit = claimed.length - arrived;
              await tx
                .update(schema.userMailboxCounters)
                .set({
                  uncollectedCount: sql`${schema.userMailboxCounters.uncollectedCount} + ${arrived}`,
                  inTransitCount: sql`${schema.userMailboxCounters.inTransitCount} + ${inTransit}`,
                  updatedAt: new Date(),
                })
                .where(eq(schema.userMailboxCounters.userId, user.id));
            }
          });

          try {
            const appUrl =
              process.env.NEXT_PUBLIC_APP_URL ||
              process.env.BETTER_AUTH_URL ||
              'https://dakbaksho.org';
            const welcome = buildWelcomeEmail({
              name: user.name,
              poBoxCode: (user as { poBoxCode?: string | null }).poBoxCode ?? null,
              appUrl,
            });
            await sendGuardedEmail({
              purpose: 'welcome',
              to: user.email,
              subject: welcome.subject,
              html: welcome.html,
              text: welcome.text,
              idempotencyKey: `welcome-${user.id}`,
            });
          } catch {
            return;
          }
        },
      },
      update: {
        before: async (user) => {
          const allowedUpdate: Record<string, unknown> = {};
          if (typeof user.name === 'string') {
            const nameCheck = await checkNameModeration({ name: user.name });
            if (!nameCheck.allowed) {
              throw new APIError('BAD_REQUEST', {
                message:
                  'That display name is not permitted on Dakbaksho. Please choose a respectful name.',
              });
            }
            allowedUpdate.name = user.name;
          }
          if (user.image === null || typeof user.image === 'string') {
            allowedUpdate.image = user.image;
          }
          return { data: allowedUpdate };
        },
      },
    },
    session: {
      create: {
        before: async (session, ctx) => {
          const [account] = await db
            .select({
              status: schema.users.status,
              email: schema.users.email,
              emailVerified: schema.users.emailVerified,
            })
            .from(schema.users)
            .where(eq(schema.users.id, session.userId))
            .limit(1);
          if (account && account.status !== 'ACTIVE') {
            throw new APIError('FORBIDDEN', {
              message: 'This account has been suspended.',
            });
          }
          if (account && !account.emailVerified) {
            const settings = await getEmailControlSettings();
            if (settings.requireVerifiedEmail) {
              const isSignUp = ctx?.path === '/sign-up/email';
              throw new APIError('FORBIDDEN', {
                message: isSignUp
                  ? 'Account created! Please check your inbox and verify your email before signing in.'
                  : 'Please verify your email address before signing in. You can request a fresh verification link on the sign-in screen.',
              });
            }
          }
          return { data: session };
        },
      },
    },
  },
  session: {
    expiresIn: SECONDS_PER_DAY * SESSION_TTL_DAYS,
    updateAge: SECONDS_PER_DAY,
    cookieCache: {
      enabled: true,
      maxAge: 60,
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === 'production',
    ipAddress: {
      ipAddressHeaders: ['cf-connecting-ip', 'x-forwarded-for', 'x-real-ip'],
    },
  },
  plugins: [nextCookies()],
});
