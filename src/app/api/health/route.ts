import { NextResponse } from 'next/server';
import { checkDbHealth } from '@/db';
import { CACHE_CONTROL, withCacheControl } from '@/lib/security/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  const dbHealth = await checkDbHealth();
  const ok = !dbHealth.configured || dbHealth.ok;
  const mem =
    typeof process !== 'undefined' && typeof process.memoryUsage === 'function'
      ? Math.round(process.memoryUsage().rss / (1024 * 1024))
      : null;

  return withCacheControl(
    NextResponse.json(
      {
        ok,
        status: ok ? 'healthy' : 'degraded',
        uptimeSec:
          typeof process !== 'undefined' && typeof process.uptime === 'function'
            ? Math.floor(process.uptime())
            : null,
        memoryRssMb: mem,
        db: {
          configured: dbHealth.configured,
          ok: dbHealth.ok,
          latencyMs: dbHealth.latencyMs,
        },
        timestamp: new Date().toISOString(),
      },
      {
        status: ok ? 200 : 503,
        headers: {
          'Cache-Control': CACHE_CONTROL.privateNoStore,
        },
      }
    ),
    CACHE_CONTROL.privateNoStore
  );
}
