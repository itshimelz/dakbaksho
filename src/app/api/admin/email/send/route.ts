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
} from '@/lib/email/controls';
import { ADMIN_EMAIL_TEMPLATE_IDS } from '@/lib/email/templates';
import { CACHE_CONTROL, getClientIp, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const sendEmailSchema = z.object({
  mode: z.enum(['single', 'list', 'segment']),
  singleQuery: z.string().max(200).optional(),
  emailsText: z.string().max(8000).optional(),
  segment: z.enum(['verified_users', 'active_7d', 'all_active']).optional(),
  templateId: z.enum(ADMIN_EMAIL_TEMPLATE_IDS),
  subject: z.string().trim().min(3).max(120),
  kicker: z.string().max(40).optional(),
  titleLine: z.string().max(80).optional(),
  highlightLine: z.string().max(80).optional(),
  body: z.string().trim().min(5).max(4000),
  ctaLabel: z.string().max(60).optional(),
  ctaUrl: z.string().max(300).optional(),
});

export async function GET(request: NextRequest) {
  const authResult = await requireAdminApi(request.headers, 'system:read');
  if (!authResult.ok) {
    return withCacheControl(authResult.response, CACHE_CONTROL.privateNoStore);
  }

  const lookupQuery = request.nextUrl.searchParams.get('lookup');
  if (lookupQuery !== null) {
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
}

export async function POST(request: NextRequest) {
  const authResult = await requireAdminApi(request.headers, 'system:write');
  if (!authResult.ok) {
    return withCacheControl(authResult.response, CACHE_CONTROL.privateNoStore);
  }

  const rl = await checkRateLimit(`rl:admin:email:send:${authResult.principal.userId}`, 5, 5);
  if (!rl.allowed) {
    return withCacheControl(
      NextResponse.json(
        { error: 'Rate limit reached. Please wait a few minutes before sending another batch.' },
        { status: 429 }
      ),
      CACHE_CONTROL.privateNoStore
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = sendEmailSchema.safeParse(rawBody);
  if (!parsed.success) {
    return withCacheControl(
      NextResponse.json({ error: 'Check required fields (subject 3–120 chars, body 5–4000 chars).' }, { status: 400 }),
      CACHE_CONTROL.privateNoStore
    );
  }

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
      : `On-demand email failed: ${result.error || 'unknown'}`,
    metadata: {
      mode: parsed.data.mode,
      templateId: parsed.data.templateId,
      sentCount: result.sentCount,
      skippedCount: result.skippedCount,
    },
  });

  const snapshot = await getEmailAdminSnapshot();
  if (!result.ok) {
    return withCacheControl(
      NextResponse.json(
        { error: result.error || 'Could not send email.', snapshot },
        { status: 400 }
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
}
