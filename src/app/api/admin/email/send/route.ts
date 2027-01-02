import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAdminAuditLog } from '@/lib/admin/audit';
import { requireAdminApi } from '@/lib/admin/rbac';
import {
  ADMIN_BATCH_CAP,
  AUTH_RESERVE_BUFFER,
  getAdminSegmentCounts,
  getEmailAdminSnapshot,
  lookupAdminEmailUser,
  sendAdminOnDemandEmails,
  type AdminBatchFailureReason,
} from '@/lib/email/controls';
import { ADMIN_EMAIL_TEMPLATE_IDS } from '@/lib/email/templates';
import { CACHE_CONTROL, getClientIp, withCacheControl } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const optionalHttpUrlSchema = z
  .string()
  .trim()
  .max(300)
  .refine(
    (value) => value === '' || value.startsWith('https://') || value.startsWith('http://'),
    'Button URL must start with https:// or http://'
  )
  .optional();

const sendEmailSchema = z.object({
  mode: z.enum(['single', 'list', 'segment']),
  singleQuery: z.string().max(200).optional(),
  emailsText: z.string().max(8000).optional(),
  segment: z.enum(['verified_users', 'active_7d', 'all_active']).optional(),
  templateId: z.enum(ADMIN_EMAIL_TEMPLATE_IDS),
  subject: z
    .string()
    .trim()
    .min(3, 'Subject must be at least 3 characters.')
    .max(120, 'Subject must be 120 characters or fewer.'),
  kicker: z.string().max(40).optional(),
  titleLine: z.string().max(80).optional(),
  highlightLine: z.string().max(80).optional(),
  body: z
    .string()
    .trim()
    .min(5, 'Message body must be at least 5 characters.')
    .max(4000, 'Message body must be 4000 characters or fewer.'),
  ctaLabel: z.string().max(60).optional(),
  ctaUrl: optionalHttpUrlSchema,
});

function statusForFailureReason(reason?: AdminBatchFailureReason): number {
  switch (reason) {
    case 'missing_key':
      return 503;
    case 'quota':
      return 429;
    case 'http_error':
    case 'network_error':
      return 502;
    case 'disabled':
    case 'validation':
    case undefined:
      return 400;
  }
}

export async function GET(request: NextRequest) {
  const authResult = await requireAdminApi(request.headers, 'system:read');
  if (!authResult.ok) {
    return withCacheControl(authResult.response, CACHE_CONTROL.privateNoStore);
  }

  try {
    const lookupQuery = request.nextUrl.searchParams.get('lookup');
    if (lookupQuery !== null) {
      const rl = await checkPersistentRateLimit(
        `rl:admin:email:lookup:${authResult.principal.userId}`,
        30,
        60
      );
      if (!rl.allowed) {
        return withCacheControl(
          NextResponse.json(
            { error: 'Too many lookups. Please wait a moment before searching again.' },
            { status: 429 }
          ),
          CACHE_CONTROL.privateNoStore
        );
      }
      const lookup = await lookupAdminEmailUser(lookupQuery);
      return withCacheControl(NextResponse.json({ lookup }), CACHE_CONTROL.privateNoStore);
    }

    const [snapshot, segmentCounts] = await Promise.all([
      getEmailAdminSnapshot(),
      getAdminSegmentCounts(),
    ]);
    const remainingToday = Math.max(0, snapshot.settings.dailySendCap - snapshot.todayStats.sentTotal);
    const batchBudget = Math.max(0, remainingToday - AUTH_RESERVE_BUFFER);

    return withCacheControl(
      NextResponse.json({
        segmentCounts,
        remainingToday,
        batchBudget,
        authReserveBuffer: AUTH_RESERVE_BUFFER,
        batchCap: ADMIN_BATCH_CAP,
      }),
      CACHE_CONTROL.privateNoStore
    );
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Database error.';
    return withCacheControl(
      NextResponse.json({ error: `Could not query email data: ${detail}` }, { status: 500 }),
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
    `rl:admin:email:send:${authResult.principal.userId}`,
    5,
    300
  );
  if (!rl.allowed) {
    return withCacheControl(
      NextResponse.json(
        { error: 'Rate limit reached (max 5 sends per 5 minutes). Please wait before sending again.' },
        { status: 429 }
      ),
      CACHE_CONTROL.privateNoStore
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = sendEmailSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return withCacheControl(
      NextResponse.json(
        { error: firstIssue?.message || 'Check required email fields and try again.' },
        { status: 400 }
      ),
      CACHE_CONTROL.privateNoStore
    );
  }

  try {
    const result = await sendAdminOnDemandEmails({
      ...parsed.data,
      ip: getClientIp(request),
    });

    await recordAdminAuditLog({
      actor: authResult.principal,
      action: 'email_controls.send_batch',
      targetType: 'email_controls',
      targetId: parsed.data.mode,
      summary: result.ok
        ? `Sent ${result.sentCount} on-demand email(s) [${parsed.data.templateId}] "${parsed.data.subject}"`
        : `On-demand email failed [${result.reason ?? 'error'}]: ${result.error || 'unknown'}`,
      metadata: {
        mode: parsed.data.mode,
        templateId: parsed.data.templateId,
        sentCount: result.sentCount,
        skippedCount: result.skippedCount,
        reason: result.reason ?? null,
      },
    });

    const snapshot = await getEmailAdminSnapshot();
    if (!result.ok) {
      return withCacheControl(
        NextResponse.json(
          { error: result.error || 'Could not send email.', snapshot },
          { status: statusForFailureReason(result.reason) }
        ),
        CACHE_CONTROL.privateNoStore
      );
    }

    return withCacheControl(
      NextResponse.json({
        ok: true,
        sentCount: result.sentCount,
        skippedCount: result.skippedCount,
        snapshot,
      }),
      CACHE_CONTROL.privateNoStore
    );
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Unexpected server error.';
    return withCacheControl(
      NextResponse.json({ error: `Email dispatch crashed: ${detail}` }, { status: 500 }),
      CACHE_CONTROL.privateNoStore
    );
  }
}
