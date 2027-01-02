import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { emailControlSettings, emailDeliveryLogs, users } from '@/db/schema';
import {
  getResendFromEmail,
  getResendReplyTo,
  isResendConfigured,
  sendResendBatch,
  sendResendEmail,
} from '@/lib/email/resend';
import {
  buildAdminCustomEmail,
  type AdminEmailTemplateId,
} from '@/lib/email/templates';
import { hashAnonFingerprint, hashEmailLookup } from '@/lib/security/crypto';
import {
  describeEmailBlockReason,
  isBlockedTestOrDisposableEmail,
  maskEmailAddress,
  parseBlockedDomainsInput,
} from '@/lib/security/email-policy';
import { normalizeHandleInput } from '@/lib/postal/handles';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

export type EmailPurpose =
  | 'verification'
  | 'password_reset'
  | 'welcome'
  | 'admin_test'
  | 'admin_announcement';

export type AdminEmailSegment = 'verified_users' | 'active_7d' | 'all_active';

export interface AdminEmailRecipient {
  email: string;
  name: string | null;
}

export const AUTH_RESERVE_BUFFER = 20;
export const ADMIN_BATCH_CAP = 50;

export type EmailDeliveryStatus =
  | 'sent'
  | 'blocked_disabled'
  | 'blocked_quota'
  | 'blocked_cooldown'
  | 'blocked_domain'
  | 'blocked_missing_key'
  | 'failed';

export interface EmailControlSettingsData {
  emailSendingEnabled: boolean;
  verificationEnabled: boolean;
  passwordResetEnabled: boolean;
  welcomeEnabled: boolean;
  requireVerifiedEmail: boolean;
  dailySendCap: number;
  cooldownSeconds: number;
  hourlyPerEmailCap: number;
  hourlyPerIpCap: number;
  blockedDomains: string[];
  updatedByUserId: string | null;
  updatedAt: string | null;
}

export interface EmailDeliveryLogRow {
  logId: string;
  purpose: EmailPurpose;
  status: EmailDeliveryStatus;
  recipientMasked: string;
  reason: string | null;
  resendId: string | null;
  createdAt: string;
}

export interface EmailAdminSnapshot {
  resendConfigured: boolean;
  fromEmail: string;
  replyTo: string | null;
  settings: EmailControlSettingsData;
  todayStats: {
    sentTotal: number;
    blockedTotal: number;
    failedTotal: number;
    byPurpose: Record<EmailPurpose, number>;
  };
  recentLogs: EmailDeliveryLogRow[];
}

export interface GuardedEmailSendResult {
  ok: boolean;
  status: EmailDeliveryStatus;
  error?: string;
  retryAfterSec?: number;
  resendId?: string;
}

const SETTINGS_CACHE_TTL_MS = 15_000;
const SETTINGS_ID = 'default';

const globalForEmailSettings = globalThis as unknown as {
  emailControlsCache?: { data: EmailControlSettingsData; expiresAt: number };
};

export function getDefaultEmailControlSettings(): EmailControlSettingsData {
  return {
    emailSendingEnabled: true,
    verificationEnabled: true,
    passwordResetEnabled: true,
    welcomeEnabled: true,
    requireVerifiedEmail: process.env.REQUIRE_VERIFIED_EMAIL === 'true',
    dailySendCap: 85,
    cooldownSeconds: 60,
    hourlyPerEmailCap: 3,
    hourlyPerIpCap: 5,
    blockedDomains: [],
    updatedByUserId: null,
    updatedAt: null,
  };
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function invalidateEmailControlSettingsCache(): void {
  globalForEmailSettings.emailControlsCache = undefined;
}

export async function getEmailControlSettings(
  options: { bypassCache?: boolean } = {}
): Promise<EmailControlSettingsData> {
  const now = Date.now();
  const cached = globalForEmailSettings.emailControlsCache;
  if (!options.bypassCache && cached && cached.expiresAt > now) {
    return cached.data;
  }

  try {
    const rows = await withDbSession(async () =>
      db
        .select()
        .from(emailControlSettings)
        .where(eq(emailControlSettings.id, SETTINGS_ID))
        .limit(1)
    );
    const row = rows[0];
    const data: EmailControlSettingsData = row
      ? {
          emailSendingEnabled: row.emailSendingEnabled,
          verificationEnabled: row.verificationEnabled,
          passwordResetEnabled: row.passwordResetEnabled,
          welcomeEnabled: row.welcomeEnabled,
          requireVerifiedEmail: row.requireVerifiedEmail,
          dailySendCap: clampInt(row.dailySendCap, 1, 100, 85),
          cooldownSeconds: clampInt(row.cooldownSeconds, 30, 600, 60),
          hourlyPerEmailCap: clampInt(row.hourlyPerEmailCap, 1, 10, 3),
          hourlyPerIpCap: clampInt(row.hourlyPerIpCap, 1, 30, 5),
          blockedDomains: Array.isArray(row.blockedDomains) ? row.blockedDomains : [],
          updatedByUserId: row.updatedByUserId ?? null,
          updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
        }
      : getDefaultEmailControlSettings();

    globalForEmailSettings.emailControlsCache = {
      data,
      expiresAt: now + SETTINGS_CACHE_TTL_MS,
    };
    return data;
  } catch {
    return getDefaultEmailControlSettings();
  }
}

export async function updateEmailControlSettings(
  patch: Partial<{
    emailSendingEnabled: boolean;
    verificationEnabled: boolean;
    passwordResetEnabled: boolean;
    welcomeEnabled: boolean;
    requireVerifiedEmail: boolean;
    dailySendCap: number;
    cooldownSeconds: number;
    hourlyPerEmailCap: number;
    hourlyPerIpCap: number;
    blockedDomains: string[];
  }>,
  actorUserId: string
): Promise<EmailControlSettingsData> {
  const current = await getEmailControlSettings({ bypassCache: true });
  const next: EmailControlSettingsData = {
    emailSendingEnabled:
      typeof patch.emailSendingEnabled === 'boolean'
        ? patch.emailSendingEnabled
        : current.emailSendingEnabled,
    verificationEnabled:
      typeof patch.verificationEnabled === 'boolean'
        ? patch.verificationEnabled
        : current.verificationEnabled,
    passwordResetEnabled:
      typeof patch.passwordResetEnabled === 'boolean'
        ? patch.passwordResetEnabled
        : current.passwordResetEnabled,
    welcomeEnabled:
      typeof patch.welcomeEnabled === 'boolean' ? patch.welcomeEnabled : current.welcomeEnabled,
    requireVerifiedEmail:
      typeof patch.requireVerifiedEmail === 'boolean'
        ? patch.requireVerifiedEmail
        : current.requireVerifiedEmail,
    dailySendCap:
      typeof patch.dailySendCap === 'number'
        ? clampInt(patch.dailySendCap, 1, 100, current.dailySendCap)
        : current.dailySendCap,
    cooldownSeconds:
      typeof patch.cooldownSeconds === 'number'
        ? clampInt(patch.cooldownSeconds, 30, 600, current.cooldownSeconds)
        : current.cooldownSeconds,
    hourlyPerEmailCap:
      typeof patch.hourlyPerEmailCap === 'number'
        ? clampInt(patch.hourlyPerEmailCap, 1, 10, current.hourlyPerEmailCap)
        : current.hourlyPerEmailCap,
    hourlyPerIpCap:
      typeof patch.hourlyPerIpCap === 'number'
        ? clampInt(patch.hourlyPerIpCap, 1, 30, current.hourlyPerIpCap)
        : current.hourlyPerIpCap,
    blockedDomains:
      patch.blockedDomains !== undefined
        ? parseBlockedDomainsInput(patch.blockedDomains)
        : current.blockedDomains,
    updatedByUserId: actorUserId,
    updatedAt: new Date().toISOString(),
  };

  await withDbSession(async () => {
    await db
      .insert(emailControlSettings)
      .values({
        id: SETTINGS_ID,
        emailSendingEnabled: next.emailSendingEnabled,
        verificationEnabled: next.verificationEnabled,
        passwordResetEnabled: next.passwordResetEnabled,
        welcomeEnabled: next.welcomeEnabled,
        requireVerifiedEmail: next.requireVerifiedEmail,
        dailySendCap: next.dailySendCap,
        cooldownSeconds: next.cooldownSeconds,
        hourlyPerEmailCap: next.hourlyPerEmailCap,
        hourlyPerIpCap: next.hourlyPerIpCap,
        blockedDomains: next.blockedDomains,
        updatedByUserId: actorUserId,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: emailControlSettings.id,
        set: {
          emailSendingEnabled: next.emailSendingEnabled,
          verificationEnabled: next.verificationEnabled,
          passwordResetEnabled: next.passwordResetEnabled,
          welcomeEnabled: next.welcomeEnabled,
          requireVerifiedEmail: next.requireVerifiedEmail,
          dailySendCap: next.dailySendCap,
          cooldownSeconds: next.cooldownSeconds,
          hourlyPerEmailCap: next.hourlyPerEmailCap,
          hourlyPerIpCap: next.hourlyPerIpCap,
          blockedDomains: next.blockedDomains,
          updatedByUserId: actorUserId,
          updatedAt: new Date(),
        },
      });
  });

  invalidateEmailControlSettingsCache();
  return next;
}

function getUtcStartOfToday(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
}

async function recordEmailLogsBatch(
  entries: Array<{
    purpose: EmailPurpose;
    status: EmailDeliveryStatus;
    to: string;
    ipHash?: string | null;
    reason?: string | null;
    resendId?: string | null;
  }>
): Promise<void> {
  if (entries.length === 0) return;
  try {
    await withDbSession(async () => {
      await db.insert(emailDeliveryLogs).values(
        entries.map((input) => ({
          purpose: input.purpose,
          status: input.status,
          recipientMasked: maskEmailAddress(input.to),
          recipientHash: hashEmailLookup(input.to),
          ipHash: input.ipHash ?? null,
          reason: input.reason ? input.reason.slice(0, 240) : null,
          resendId: input.resendId ?? null,
        }))
      );
    });
  } catch {
    return;
  }
}

async function recordEmailLog(input: {
  purpose: EmailPurpose;
  status: EmailDeliveryStatus;
  to: string;
  ipHash?: string | null;
  reason?: string | null;
  resendId?: string | null;
}): Promise<void> {
  await recordEmailLogsBatch([input]);
}

async function getTodaySentCount(): Promise<number> {
  try {
    const startOfDay = getUtcStartOfToday();
    const rows = await withDbSession(async () =>
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(emailDeliveryLogs)
        .where(
          sql`${emailDeliveryLogs.status} = 'sent' AND ${emailDeliveryLogs.createdAt} >= ${startOfDay}`
        )
    );
    return Number(rows[0]?.count ?? 0);
  } catch {
    return 0;
  }
}

function isPurposeEnabled(settings: EmailControlSettingsData, purpose: EmailPurpose): boolean {
  if (purpose === 'admin_test' || purpose === 'admin_announcement') return true;
  if (!settings.emailSendingEnabled) return false;
  if (purpose === 'verification') return settings.verificationEnabled;
  if (purpose === 'password_reset') return settings.passwordResetEnabled;
  return settings.welcomeEnabled;
}

export async function sendGuardedEmail(input: {
  purpose: EmailPurpose;
  to: string;
  subject: string;
  html: string;
  text: string;
  ip?: string | null;
  idempotencyKey?: string;
}): Promise<GuardedEmailSendResult> {
  const recipient = input.to.trim().toLowerCase();
  const ipHash = input.ip ? hashAnonFingerprint(input.ip, 'email') : null;

  if (!isResendConfigured()) {
    await recordEmailLog({
      purpose: input.purpose,
      status: 'blocked_missing_key',
      to: recipient,
      ipHash,
      reason: 'RESEND_API_KEY not configured',
    });
    return {
      ok: false,
      status: 'blocked_missing_key',
      error: 'Email service is not configured yet.',
    };
  }

  const settings = await getEmailControlSettings();
  if (!isPurposeEnabled(settings, input.purpose)) {
    await recordEmailLog({
      purpose: input.purpose,
      status: 'blocked_disabled',
      to: recipient,
      ipHash,
      reason: `Disabled by admin controls (${input.purpose})`,
    });
    return {
      ok: false,
      status: 'blocked_disabled',
      error: 'Automated sending for this email type is currently paused.',
    };
  }

  if (input.purpose !== 'admin_test') {
    const policy = isBlockedTestOrDisposableEmail(recipient, settings.blockedDomains);
    if (policy.blocked) {
      await recordEmailLog({
        purpose: input.purpose,
        status: 'blocked_domain',
        to: recipient,
        ipHash,
        reason: policy.reason ?? 'blocked_domain',
      });
      return {
        ok: false,
        status: 'blocked_domain',
        error: describeEmailBlockReason(policy.reason),
      };
    }
  }

  const recipientHash = hashEmailLookup(recipient);
  const cooldownRl = await checkPersistentRateLimit(
    `rl:email:cd:${input.purpose}:${recipientHash}`,
    1,
    settings.cooldownSeconds
  );
  if (!cooldownRl.allowed) {
    await recordEmailLog({
      purpose: input.purpose,
      status: 'blocked_cooldown',
      to: recipient,
      ipHash,
      reason: `Cooldown (${cooldownRl.retryAfterSec}s remaining)`,
    });
    return {
      ok: false,
      status: 'blocked_cooldown',
      retryAfterSec: cooldownRl.retryAfterSec,
      error: `Please wait ${cooldownRl.retryAfterSec}s before requesting another email.`,
    };
  }

  if (input.purpose !== 'welcome' && input.purpose !== 'admin_test') {
    const emailHourRl = await checkPersistentRateLimit(
      `rl:email:hr:${input.purpose}:${recipientHash}`,
      settings.hourlyPerEmailCap,
      3600
    );
    if (!emailHourRl.allowed) {
      await recordEmailLog({
        purpose: input.purpose,
        status: 'blocked_cooldown',
        to: recipient,
        ipHash,
        reason: `Hourly per-email cap (${settings.hourlyPerEmailCap})`,
      });
      return {
        ok: false,
        status: 'blocked_cooldown',
        retryAfterSec: emailHourRl.retryAfterSec,
        error: 'Hourly email limit reached for this address. Please try again later.',
      };
    }

    if (ipHash) {
      const ipHourRl = await checkPersistentRateLimit(
        `rl:email:ip:${input.purpose}:${ipHash}`,
        settings.hourlyPerIpCap,
        3600
      );
      if (!ipHourRl.allowed) {
        await recordEmailLog({
          purpose: input.purpose,
          status: 'blocked_cooldown',
          to: recipient,
          ipHash,
          reason: `Hourly per-IP cap (${settings.hourlyPerIpCap})`,
        });
        return {
          ok: false,
          status: 'blocked_cooldown',
          retryAfterSec: ipHourRl.retryAfterSec,
          error: 'Too many email requests from this network. Please try again later.',
        };
      }
    }
  }

  const sentToday = await getTodaySentCount();
  if (sentToday >= settings.dailySendCap) {
    await recordEmailLog({
      purpose: input.purpose,
      status: 'blocked_quota',
      to: recipient,
      ipHash,
      reason: `Daily cap reached (${sentToday}/${settings.dailySendCap})`,
    });
    return {
      ok: false,
      status: 'blocked_quota',
      error: 'Daily automated email quota reached. Please try again tomorrow.',
    };
  }

  const result = await sendResendEmail({
    to: recipient,
    subject: input.subject,
    html: input.html,
    text: input.text,
    idempotencyKey: input.idempotencyKey,
  });

  if (!result.ok) {
    await recordEmailLog({
      purpose: input.purpose,
      status: 'failed',
      to: recipient,
      ipHash,
      reason: result.message,
    });
    return {
      ok: false,
      status: 'failed',
      error:
        input.purpose === 'admin_test'
          ? result.message
          : 'Could not send email right now. Please try again shortly.',
    };
  }

  await recordEmailLog({
    purpose: input.purpose,
    status: 'sent',
    to: recipient,
    ipHash,
    resendId: result.id,
  });

  return {
    ok: true,
    status: 'sent',
    resendId: result.id,
  };
}

export async function getEmailAdminSnapshot(): Promise<EmailAdminSnapshot> {
  const settings = await getEmailControlSettings({ bypassCache: true });
  const startOfDay = getUtcStartOfToday();

  const byPurpose: Record<EmailPurpose, number> = {
    verification: 0,
    password_reset: 0,
    welcome: 0,
    admin_test: 0,
    admin_announcement: 0,
  };
  let sentTotal = 0;
  let blockedTotal = 0;
  let failedTotal = 0;
  let recentLogs: EmailDeliveryLogRow[] = [];

  try {
    const [counts, logs] = await withDbSession(async () =>
      Promise.all([
        db
          .select({
            purpose: emailDeliveryLogs.purpose,
            status: emailDeliveryLogs.status,
            count: sql<number>`count(*)::int`,
          })
          .from(emailDeliveryLogs)
          .where(gte(emailDeliveryLogs.createdAt, startOfDay))
          .groupBy(emailDeliveryLogs.purpose, emailDeliveryLogs.status),
        db
          .select()
          .from(emailDeliveryLogs)
          .orderBy(desc(emailDeliveryLogs.createdAt))
          .limit(40),
      ])
    );

    for (const row of counts) {
      const n = Number(row.count ?? 0);
      if (row.status === 'sent') {
        sentTotal += n;
        if (
          row.purpose === 'verification' ||
          row.purpose === 'password_reset' ||
          row.purpose === 'welcome' ||
          row.purpose === 'admin_test' ||
          row.purpose === 'admin_announcement'
        ) {
          byPurpose[row.purpose] += n;
        }
      } else if (row.status === 'failed') {
        failedTotal += n;
      } else {
        blockedTotal += n;
      }
    }

    recentLogs = logs.map((row) => ({
      logId: row.logId,
      purpose: row.purpose as EmailPurpose,
      status: row.status as EmailDeliveryStatus,
      recipientMasked: row.recipientMasked,
      reason: row.reason ?? null,
      resendId: row.resendId ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  } catch {
    recentLogs = [];
  }

  return {
    resendConfigured: isResendConfigured(),
    fromEmail: getResendFromEmail(),
    replyTo: getResendReplyTo(),
    settings,
    todayStats: {
      sentTotal,
      blockedTotal,
      failedTotal,
      byPurpose,
    },
    recentLogs,
  };
}

export async function getAdminSegmentCounts(): Promise<Record<AdminEmailSegment, number>> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  try {
    const [verifiedRow, active7dRow, allActiveRow] = await withDbSession(async () =>
      Promise.all([
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(users)
          .where(and(eq(users.status, 'ACTIVE'), eq(users.emailVerified, true))),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(users)
          .where(and(eq(users.status, 'ACTIVE'), gte(users.updatedAt, sevenDaysAgo))),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(users)
          .where(eq(users.status, 'ACTIVE')),
      ])
    );
    return {
      verified_users: Math.min(ADMIN_BATCH_CAP, Number(verifiedRow[0]?.count ?? 0)),
      active_7d: Math.min(ADMIN_BATCH_CAP, Number(active7dRow[0]?.count ?? 0)),
      all_active: Math.min(ADMIN_BATCH_CAP, Number(allActiveRow[0]?.count ?? 0)),
    };
  } catch {
    return { verified_users: 0, active_7d: 0, all_active: 0 };
  }
}

export interface AdminEmailLookupUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  poBoxCode: string;
  handle: string | null;
  homeCitySlug: string;
  status: string;
}

export type AdminEmailLookupResult =
  | {
      found: true;
      kind: 'user';
      user: AdminEmailLookupUser;
      blockedReason: string | null;
    }
  | {
      found: true;
      kind: 'external';
      email: string;
      blockedReason: string | null;
    }
  | {
      found: false;
      error: string;
    };

export async function lookupAdminEmailUser(rawQuery: string): Promise<AdminEmailLookupResult> {
  const raw = rawQuery.trim();
  if (!raw) {
    return { found: false, error: 'Enter a user email, PO Box, or @handle.' };
  }
  const settings = await getEmailControlSettings();
  const cleanHandle = normalizeHandleInput(raw);
  const upper = raw.toUpperCase();

  const matched = await withDbSession(async () =>
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        emailVerified: users.emailVerified,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
        homeCitySlug: users.homeCitySlug,
        status: users.status,
      })
      .from(users)
      .where(
        sql`${users.id} = ${raw} OR LOWER(${users.email}) = ${raw.toLowerCase()} OR UPPER(${users.poBoxCode}) = ${upper} OR (${cleanHandle} <> '' AND LOWER(${users.handle}) = ${cleanHandle})`
      )
      .limit(1)
  );

  if (matched[0]) {
    const policy = isBlockedTestOrDisposableEmail(matched[0].email, settings.blockedDomains);
    const inactiveReason =
      matched[0].status !== 'ACTIVE'
        ? `Account is ${matched[0].status} and cannot receive on-demand email.`
        : null;
    return {
      found: true,
      kind: 'user',
      user: {
        ...matched[0],
        email: matched[0].email.trim().toLowerCase(),
      },
      blockedReason:
        inactiveReason ?? (policy.blocked ? describeEmailBlockReason(policy.reason) : null),
    };
  }

  if (raw.includes('@') && !raw.startsWith('@')) {
    const policy = isBlockedTestOrDisposableEmail(raw, settings.blockedDomains);
    return {
      found: true,
      kind: 'external',
      email: raw.toLowerCase(),
      blockedReason: policy.blocked ? describeEmailBlockReason(policy.reason) : null,
    };
  }

  return {
    found: false,
    error: 'No matching correspondent found for that ID, PO Box, or @handle.',
  };
}

export async function resolveAdminEmailRecipients(input: {
  mode: 'single' | 'list' | 'segment';
  singleQuery?: string;
  emailsText?: string;
  segment?: AdminEmailSegment;
  blockedDomains: readonly string[];
}): Promise<{ recipients: AdminEmailRecipient[]; skipped: number; error?: string }> {
  const unique = new Map<string, AdminEmailRecipient>();
  let skipped = 0;

  if (input.mode === 'single') {
    const raw = (input.singleQuery ?? '').trim();
    if (!raw) {
      return { recipients: [], skipped: 0, error: 'Enter a user email, PO Box, or @handle.' };
    }
    const cleanHandle = normalizeHandleInput(raw);
    const upper = raw.toUpperCase();
    const matched = await withDbSession(async () =>
      db
        .select({ email: users.email, name: users.name, status: users.status })
        .from(users)
        .where(
          sql`${users.id} = ${raw} OR LOWER(${users.email}) = ${raw.toLowerCase()} OR UPPER(${users.poBoxCode}) = ${upper} OR (${cleanHandle} <> '' AND LOWER(${users.handle}) = ${cleanHandle})`
        )
        .limit(1)
    );
    if (matched[0]) {
      if (matched[0].status !== 'ACTIVE') {
        return {
          recipients: [],
          skipped: 1,
          error: `Account is ${matched[0].status} and cannot receive on-demand email.`,
        };
      }
      const em = matched[0].email.trim().toLowerCase();
      const policy = isBlockedTestOrDisposableEmail(em, input.blockedDomains);
      if (policy.blocked) {
        return { recipients: [], skipped: 1, error: describeEmailBlockReason(policy.reason) };
      }
      unique.set(em, { email: em, name: matched[0].name });
    } else if (raw.includes('@') && !raw.startsWith('@')) {
      const policy = isBlockedTestOrDisposableEmail(raw, input.blockedDomains);
      if (policy.blocked) {
        return { recipients: [], skipped: 1, error: describeEmailBlockReason(policy.reason) };
      }
      const em = raw.toLowerCase();
      unique.set(em, { email: em, name: null });
    } else {
      return {
        recipients: [],
        skipped: 0,
        error: 'No matching correspondent found for that ID, PO Box, or @handle.',
      };
    }
    return { recipients: Array.from(unique.values()), skipped };
  }

  if (input.mode === 'list') {
    const tokens = (input.emailsText ?? '')
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    for (const token of tokens) {
      if (unique.size >= ADMIN_BATCH_CAP) {
        skipped += 1;
        continue;
      }
      const policy = isBlockedTestOrDisposableEmail(token, input.blockedDomains);
      if (policy.blocked) {
        skipped += 1;
        continue;
      }
      if (!unique.has(token)) {
        unique.set(token, { email: token, name: null });
      }
    }
    if (unique.size === 0) {
      return { recipients: [], skipped, error: 'No valid, non-blocked email addresses found.' };
    }
    return { recipients: Array.from(unique.values()), skipped };
  }

  const segment = input.segment ?? 'verified_users';
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const rows = await withDbSession(async () => {
    if (segment === 'verified_users') {
      return db
        .select({ email: users.email, name: users.name })
        .from(users)
        .where(and(eq(users.status, 'ACTIVE'), eq(users.emailVerified, true)))
        .orderBy(desc(users.updatedAt))
        .limit(ADMIN_BATCH_CAP);
    }
    if (segment === 'active_7d') {
      return db
        .select({ email: users.email, name: users.name })
        .from(users)
        .where(and(eq(users.status, 'ACTIVE'), gte(users.updatedAt, sevenDaysAgo)))
        .orderBy(desc(users.updatedAt))
        .limit(ADMIN_BATCH_CAP);
    }
    return db
      .select({ email: users.email, name: users.name })
      .from(users)
      .where(eq(users.status, 'ACTIVE'))
      .orderBy(desc(users.updatedAt))
      .limit(ADMIN_BATCH_CAP);
  });

  for (const row of rows) {
    const em = row.email.trim().toLowerCase();
    const policy = isBlockedTestOrDisposableEmail(em, input.blockedDomains);
    if (policy.blocked) {
      skipped += 1;
      continue;
    }
    if (!unique.has(em)) {
      unique.set(em, { email: em, name: row.name });
    }
  }

  if (unique.size === 0) {
    return { recipients: [], skipped, error: 'No eligible recipients found in that segment.' };
  }

  return { recipients: Array.from(unique.values()), skipped };
}

export type AdminBatchFailureReason =
  | 'missing_key'
  | 'disabled'
  | 'validation'
  | 'quota'
  | 'http_error'
  | 'network_error';

export async function sendAdminOnDemandEmails(input: {
  mode: 'single' | 'list' | 'segment';
  singleQuery?: string;
  emailsText?: string;
  segment?: AdminEmailSegment;
  templateId: AdminEmailTemplateId;
  subject: string;
  kicker?: string;
  titleLine?: string;
  highlightLine?: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  ip?: string | null;
}): Promise<{
  ok: boolean;
  sentCount: number;
  skippedCount: number;
  reason?: AdminBatchFailureReason;
  error?: string;
}> {
  if (!isResendConfigured()) {
    return {
      ok: false,
      sentCount: 0,
      skippedCount: 0,
      reason: 'missing_key',
      error: 'RESEND_API_KEY is not configured on this server. Set it in Altare environment variables.',
    };
  }

  const settings = await getEmailControlSettings({ bypassCache: true });
  if (!settings.emailSendingEnabled) {
    return {
      ok: false,
      sentCount: 0,
      skippedCount: 0,
      reason: 'disabled',
      error: 'Email sending master switch is OFF. Re-enable it in Email & Auth Controls before sending.',
    };
  }

  const resolved = await resolveAdminEmailRecipients({
    mode: input.mode,
    singleQuery: input.singleQuery,
    emailsText: input.emailsText,
    segment: input.segment,
    blockedDomains: settings.blockedDomains,
  });

  if (resolved.error || resolved.recipients.length === 0) {
    return {
      ok: false,
      sentCount: 0,
      skippedCount: resolved.skipped,
      reason: 'validation',
      error: resolved.error || 'No recipients resolved.',
    };
  }

  const sentToday = await getTodaySentCount();
  const rawRemaining = Math.max(0, settings.dailySendCap - sentToday);
  const allowedBudget =
    resolved.recipients.length === 1
      ? rawRemaining
      : Math.max(0, rawRemaining - AUTH_RESERVE_BUFFER);

  if (resolved.recipients.length > allowedBudget) {
    return {
      ok: false,
      sentCount: 0,
      skippedCount: resolved.skipped,
      reason: 'quota',
      error:
        resolved.recipients.length === 1
          ? `Daily cap reached (${sentToday}/${settings.dailySendCap}). Try again after 00:00 UTC or raise the cap.`
          : `Insufficient headroom: ${resolved.recipients.length} selected, ${allowedBudget} available after reserving ${AUTH_RESERVE_BUFFER} emails for auth verification/reset.`,
    };
  }

  const ipHash = input.ip ? hashAnonFingerprint(input.ip, 'email') : null;
  const messages = resolved.recipients.map((recipient) => {
    const rendered = buildAdminCustomEmail({
      templateId: input.templateId,
      subject: input.subject,
      kicker: input.kicker,
      titleLine: input.titleLine,
      highlightLine: input.highlightLine,
      greetingName: recipient.name,
      body: input.body,
      ctaLabel: input.ctaLabel,
      ctaUrl: input.ctaUrl,
    });
    return {
      to: recipient.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    };
  });

  const batchResult = await sendResendBatch(messages);
  if (!batchResult.ok) {
    await recordEmailLogsBatch(
      resolved.recipients.map((r) => ({
        purpose: 'admin_announcement',
        status: 'failed',
        to: r.email,
        ipHash,
        reason: batchResult.message,
      }))
    );
    return {
      ok: false,
      sentCount: 0,
      skippedCount: resolved.skipped,
      reason: batchResult.reason === 'network_error' ? 'network_error' : 'http_error',
      error: batchResult.message,
    };
  }

  await recordEmailLogsBatch(
    resolved.recipients.map((r, idx) => ({
      purpose: 'admin_announcement',
      status: 'sent',
      to: r.email,
      ipHash,
      resendId: batchResult.ids[idx] ?? null,
    }))
  );

  return {
    ok: true,
    sentCount: resolved.recipients.length,
    skippedCount: resolved.skipped,
  };
}
