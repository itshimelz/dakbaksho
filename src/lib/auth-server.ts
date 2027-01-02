import { cache } from 'react';
import { headers } from 'next/headers';
import { withDbSession } from '@/db';
import { resolveAdminRoleForEmail } from '@/lib/admin/rbac';
import { auth } from '@/lib/auth';
import { buildCanonicalPoBoxCode } from '@/lib/postal/addressing';
import type { DeskUser } from '@/types/desk';

interface ExtendedSessionUser {
  id: string;
  name?: string | null;
  email: string;
  emailVerified?: boolean;
  createdAt?: Date | string;
  poBoxCode?: string | null;
  handle?: string | null;
  homeCitySlug?: string | null;
}

export const getInitialDeskUser = cache(async (): Promise<DeskUser | null> => {
  return withDbSession(async () => {
    try {
      const session = await auth.api.getSession({ headers: await headers() });
      if (!session?.user) {
        return null;
      }
      const u = session.user as ExtendedSessionUser;
      const homeCity = u.homeCitySlug || 'dhaka';
      return {
        id: u.id,
        name: u.name || 'Correspondent',
        email: u.email,
        emailVerified: Boolean(u.emailVerified),
        homeCity,
        bio: 'A Dakbaksho correspondent.',
        poBox: u.poBoxCode || buildCanonicalPoBoxCode(homeCity),
        handle: u.handle || undefined,
        defaultSeal: 'rose',
        defaultWaxColor: '#7A1F1F',
        isAdmin: Boolean(resolveAdminRoleForEmail(u.email)),
        joinedMs: u.createdAt ? new Date(u.createdAt).getTime() : Date.now(),
      };
    } catch {
      return null;
    }
  });
});
