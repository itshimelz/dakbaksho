import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { db, withDbSession } from '@/db';
import { users } from '@/db/schema';
import { auth } from '@/lib/auth';

export type AdminRole = 'SUPER_ADMIN' | 'ADMIN' | 'MODERATOR' | 'ANALYST';

export type AdminPermission =
  | 'overview:read'
  | 'users:read'
  | 'users:write'
  | 'activity:read'
  | 'system:read'
  | 'system:write'
  | 'moderation:read'
  | 'moderation:write'
  | 'content:read'
  | 'content:write';

export const ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  SUPER_ADMIN: [
    'overview:read',
    'users:read',
    'users:write',
    'activity:read',
    'system:read',
    'system:write',
    'moderation:read',
    'moderation:write',
    'content:read',
    'content:write',
  ],
  ADMIN: [
    'overview:read',
    'users:read',
    'users:write',
    'activity:read',
    'system:read',
    'system:write',
    'moderation:read',
    'moderation:write',
    'content:read',
    'content:write',
  ],
  MODERATOR: [
    'overview:read',
    'users:read',
    'users:write',
    'activity:read',
    'moderation:read',
    'moderation:write',
    'content:read',
  ],
  ANALYST: ['overview:read', 'activity:read', 'moderation:read', 'content:read'],
};

export interface AdminPrincipal {
  userId: string;
  email: string;
  name: string;
  role: AdminRole;
  permissions: readonly AdminPermission[];
}

export function normalizeAdminEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function parseEmailAllowlist(raw: string | undefined): Set<string> {
  if (!raw) return new Set();
  const result = new Set<string>();
  for (const part of raw.split(/[\s,;]+/)) {
    const normalized = normalizeAdminEmail(part);
    if (normalized && normalized.includes('@')) {
      result.add(normalized);
    }
  }
  return result;
}

export function resolveAdminRoleForEmail(
  email: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env
): AdminRole | null {
  const normalized = normalizeAdminEmail(email);
  if (!normalized) return null;

  const superAdmins = parseEmailAllowlist(env.ADMIN_EMAILS);
  if (superAdmins.has(normalized)) return 'SUPER_ADMIN';

  const moderators = parseEmailAllowlist(env.ADMIN_MODERATOR_EMAILS);
  if (moderators.has(normalized)) return 'MODERATOR';

  const analysts = parseEmailAllowlist(env.ADMIN_ANALYST_EMAILS);
  if (analysts.has(normalized)) return 'ANALYST';

  return null;
}

export function getConfiguredAdminCount(env: NodeJS.ProcessEnv = process.env): number {
  const unique = new Set<string>([
    ...parseEmailAllowlist(env.ADMIN_EMAILS),
    ...parseEmailAllowlist(env.ADMIN_MODERATOR_EMAILS),
    ...parseEmailAllowlist(env.ADMIN_ANALYST_EMAILS),
  ]);
  return unique.size;
}

export function hasAdminPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export type AdminSessionResolution =
  | { status: 'authorized'; principal: AdminPrincipal }
  | { status: 'unauthenticated' }
  | { status: 'forbidden'; email: string };

export async function resolveAdminSession(
  requestHeaders: Headers
): Promise<AdminSessionResolution> {
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session?.user) {
    return { status: 'unauthenticated' };
  }

  const email = normalizeAdminEmail(session.user.email);
  const requireVerified =
    process.env.NODE_ENV === 'production'
      ? process.env.ADMIN_REQUIRE_EMAIL_VERIFIED !== 'false'
      : process.env.ADMIN_REQUIRE_EMAIL_VERIFIED === 'true';
  if (requireVerified && !session.user.emailVerified) {
    return { status: 'forbidden', email };
  }

  const role = resolveAdminRoleForEmail(email);
  if (!role) {
    return { status: 'forbidden', email };
  }

  const [account] = await withDbSession(async () =>
    db
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1)
  );
  if (!account || account.status !== 'ACTIVE') {
    return { status: 'forbidden', email };
  }

  return {
    status: 'authorized',
    principal: {
      userId: session.user.id,
      email,
      name: session.user.name || email,
      role,
      permissions: ROLE_PERMISSIONS[role],
    },
  };
}

export async function requireAdminApi(
  requestHeaders: Headers,
  permission: AdminPermission
): Promise<{ ok: true; principal: AdminPrincipal } | { ok: false; response: NextResponse }> {
  const resolution = await resolveAdminSession(requestHeaders);
  if (resolution.status === 'unauthenticated') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Authentication required.' },
        { status: 401, headers: { 'Cache-Control': 'private, no-store' } }
      ),
    };
  }
  if (
    resolution.status === 'forbidden' ||
    !hasAdminPermission(resolution.principal.role, permission)
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Admin access required.' },
        { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
      ),
    };
  }
  return { ok: true, principal: resolution.principal };
}
