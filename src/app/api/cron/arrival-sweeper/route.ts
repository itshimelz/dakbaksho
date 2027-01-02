import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { runArrivalSweepTick } from '@/lib/postal/background-sweeper';
import { CACHE_CONTROL, withCacheControl } from '@/lib/security/http';

function verifyCronSecret(header: string | null, expected: string | undefined): boolean {
  if (!header || !expected) return false;
  const candidate = `Bearer ${expected}`;
  const a = Buffer.from(header);
  const b = Buffer.from(candidate);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!verifyCronSecret(authHeader, process.env.CRON_SECRET)) {
    return withCacheControl(
      NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
      CACHE_CONTROL.privateNoStore
    );
  }

  const summary = await runArrivalSweepTick();
  return withCacheControl(
    NextResponse.json({
      ok: true,
      departedCount: summary.departedCount,
      arrivedCount: summary.arrivedCount,
      pushSentCount: summary.pushSentCount,
      expiredCount: summary.expiredClaimCount,
      prunedRateBuckets: summary.prunedRateBuckets,
      durationMs: summary.durationMs,
    }),
    CACHE_CONTROL.privateNoStore
  );
}
