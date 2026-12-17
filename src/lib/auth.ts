const SECONDS_PER_DAY = 60 * 60 * 24;
const SESSION_TTL_DAYS = 14;

import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { db } from '@/db';
import * as schema from '@/db/schema';
import { generatePoBoxCode, hashEmailLookup } from '@/lib/security/crypto';
import { getInitials } from '@/lib/postal/transit';

export const auth = betterAuth({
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
  },
  socialProviders: process.env.GOOGLE_CLIENT_ID
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        },
      }
    : undefined,
  user: {
    additionalFields: {
      poBoxCode: { type: 'string', required: false },
      emailLookupHash: { type: 'string', required: false },
      monogram: { type: 'string', required: false },
      homeCitySlug: { type: 'string', required: false, defaultValue: 'dhaka' },
      allowAnonymousMail: { type: 'boolean', required: false, defaultValue: true },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const emailHash = hashEmailLookup(user.email);
          const initials = getInitials(user.name || 'E R')
            .split('')
            .join('. ') + '.';
          return {
            data: {
              ...user,
              poBoxCode: (user as { poBoxCode?: string }).poBoxCode || generatePoBoxCode('BD', '1000'),
              emailLookupHash: emailHash,
              monogram: initials,
              homeCitySlug: (user as { homeCitySlug?: string }).homeCitySlug || 'dhaka',
              allowAnonymousMail: true,
            },
          };
        },
        after: async (user) => {
          await db
            .insert(schema.userMailboxCounters)
            .values({ userId: user.id })
            .onConflictDoNothing();
        },
      },
    },
  },
  session: {
    expiresIn: SECONDS_PER_DAY * SESSION_TTL_DAYS,
    updateAge: SECONDS_PER_DAY,
    cookieCache: {
      enabled: true,
      maxAge: 300,
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === 'production',
  },
});
