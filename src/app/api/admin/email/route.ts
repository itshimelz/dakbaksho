import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAdminAuditLog } from '@/lib/admin/audit';
import { requireAdminApi } from '@/lib/admin/rbac';
import {
  getEmailAdminSnapshot,
  sendGuardedEmail,
  updateEmailControlSettings,
} from '@/lib/email/controls';
import { buildVerificationEmail } from '@/lib/email/templates';
import { parseBlockedDomainsInput } from '@/lib/security/email-policy';
import { CACHE_CONTROL, getClientIp, withCacheControl } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const patchSettingsSchema = z.object({
  emailSendingEnabled: z.boolean().optional(),
  verificationEnabled: z.boolean().optional(),
  passwordResetEnabled: z.boolean().optional(),
  welcomeEnabled: z.boolean().optional(),
  requireVerifiedEmail: z.boolean().optional(),
  dailySendCap: z.number().int().min(1).max(100).optional(),
  cooldownSeconds: z.number().int().min(30).max(600).optional(),
  hourlyPerEmailCap: z.number().int().min(1).max(10).optional(),
  hourlyPerIpCap: z.number().int().min(1).max(30).optional(),
  blockedDomains: z.union([z.string(), z.array(z.string())]).optional(),
});

export async function GET(request: NextRequest) {
  const authResult = await requireAdminApi(request.headers, 'system:read');
  if (!authResult.ok) {
    return withCacheControl(authResult.response, CACHE_CONTROL.privateNoStore);
  }

  const rl = await checkPersistentRateLimit(
    `rl:admin:email:get:${authResult.principal.userId}`,
    40,
    60
  );
  if (!rl.allowed) {
    return withCacheControl(
      NextResponse.json({ error: 'Too many requests.' }, { status: 429 }),
      CACHE_CONTROL.privateNoStore
    );
  }

  try {
    const snapshot = await getEmailAdminSnapshot();
    return withCacheControl(NextResponse.json({ snapshot }), CACHE_CONTROL.privateNoStore);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Database error.';
    return withCacheControl(
      NextResponse.json({ error: `Could not load email controls: ${detail}` }, { status: 500 }),
      CACHE_CONTROL.privateNoStore
    );
  }
}

export async function PATCH(request: NextRequest) {
  const authResult = await requireAdminApi(request.headers, 'system:write');
  if (!authResult.ok) {
    return withCacheControl(authResult.response, CACHE_CONTROL.privateNoStore);
  }

  const rl = await checkPersistentRateLimit(
    `rl:admin:email:patch:${authResult.principal.userId}`,
    20,
    60
  );
  if (!rl.allowed) {
    return withCacheControl(
      NextResponse.json({ error: 'Too many updates. Please wait a moment.' }, { status: 429 }),
      CACHE_CONTROL.privateNoStore
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = patchSettingsSchema.safeParse(rawBody);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path.join('.') || 'settings';
    return withCacheControl(
      NextResponse.json(
        { error: `Invalid ${field}: ${issue?.message || 'check the entered value.'}` },
        { status: 400 }
      ),
      CACHE_CONTROL.privateNoStore
    );
  }

  const blockedDomains =
    parsed.data.blockedDomains !== undefined
      ? parseBlockedDomainsInput(parsed.data.blockedDomains)
      : undefined;

  try {
    const updated = await updateEmailControlSettings(
      {
        ...parsed.data,
        blockedDomains,
      },
      authResult.principal.userId
    );

    await recordAdminAuditLog({
      actor: authResult.principal,
      action: 'email_controls.update',
      targetType: 'email_controls',
      targetId: 'default',
      summary: `Updated email controls (sending=${updated.emailSendingEnabled}, cap=${updated.dailySendCap}/day, requireVerified=${updated.requireVerifiedEmail})`,
      metadata: {
        dailySendCap: updated.dailySendCap,
        cooldownSeconds: updated.cooldownSeconds,
        hourlyPerEmailCap: updated.hourlyPerEmailCap,
        hourlyPerIpCap: updated.hourlyPerIpCap,
        blockedDomainsCount: updated.blockedDomains.length,
      },
    });

    const snapshot = await getEmailAdminSnapshot();
    return withCacheControl(NextResponse.json({ snapshot }), CACHE_CONTROL.privateNoStore);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Database error.';
    return withCacheControl(
      NextResponse.json({ error: `Could not save email controls: ${detail}` }, { status: 500 }),
      CACHE_CONTROL.privateNoStore
    );
  }
}

export async function POST(request: NextRequest) {
  const authResult = await requireAdminApi(request.headers, 'system:write');
  if (!authResult.ok) {
    return withCacheControl(authResult.response, CACHE_CONTROL.privateNoStore);
  }

  const rl = await checkPersistentRateLimit(
    `rl:admin:email:test:${authResult.principal.userId}`,
    3,
    60
  );
  if (!rl.allowed) {
    return withCacheControl(
      NextResponse.json({ error: 'Wait before sending another test email.' }, { status: 429 }),
      CACHE_CONTROL.privateNoStore
    );
  }

  const testUrl =
    process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || 'https://dakbaksho.org';
  const email = buildVerificationEmail({
    name: authResult.principal.name,
    verificationUrl: `${testUrl.replace(/\/+$/, '')}/verify-email`,
  });

  const result = await sendGuardedEmail({
    purpose: 'admin_test',
    to: authResult.principal.email,
    subject: `[Test] ${email.subject}`,
    html: email.html,
    text: email.text,
    ip: getClientIp(request),
  });

  await recordAdminAuditLog({
    actor: authResult.principal,
    action: 'email_controls.send_test',
    targetType: 'email_controls',
    targetId: 'default',
    summary: result.ok
      ? 'Sent Resend test email to admin account'
      : `Test email blocked/failed (${result.status})`,
  });

  const snapshot = await getEmailAdminSnapshot();
  if (!result.ok) {
    const status =
      result.status === 'blocked_missing_key'
        ? 503
        : result.status === 'blocked_quota' || result.status === 'blocked_cooldown'
          ? 429
          : result.status === 'failed'
            ? 502
            : 400;
    return withCacheControl(
      NextResponse.json(
        { error: result.error || 'Failed to send test email.', snapshot },
        { status }
      ),
      CACHE_CONTROL.privateNoStore
    );
  }

  return withCacheControl(NextResponse.json({ ok: true, snapshot }), CACHE_CONTROL.privateNoStore);
}
