import { desc, eq, gte, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { emailControlSettings, emailDeliveryLogs } from '@/db/schema';
import {
  getResendFromEmail,
  getResendReplyTo,
  isResendConfigured,
  sendResendEmail,
} from '@/lib/email/resend';
import { hashAnonFingerprint, hashEmailLookup } from '@/lib/security/crypto';
import {
  describeEmailBlockReason,
  isBlockedTestOrDisposableEmail,
  maskEmailAddress,
  parseBlockedDomainsInput,
} from '@/lib/security/email-policy';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

export type EmailPurpose = 'verification' | 'password_reset' | 'welcome' | 'admin_test';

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

async function recordEmailLog(input: {
  purpose: EmailPurpose;
  status: EmailDeliveryStatus;
  to: string;
  ipHash?: string | null;
  reason?: string | null;
  resendId?: string | null;
}): Promise<void> {
  try {
    await withDbSession(async () => {
      await db.insert(emailDeliveryLogs).values({
        purpose: input.purpose,
        status: input.status,
        recipientMasked: maskEmailAddress(input.to),
        recipientHash: hashEmailLookup(input.to),
        ipHash: input.ipHash ?? null,
        reason: input.reason ? input.reason.slice(0, 240) : null,
        resendId: input.resendId ?? null,
      });
    });
  } catch {
    return;
  }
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
  if (purpose === 'admin_test') return true;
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
      error: 'Could not send email right now. Please try again shortly.',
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
          row.purpose === 'admin_test'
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
