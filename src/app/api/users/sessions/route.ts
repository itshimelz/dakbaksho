import { and, desc, eq, gt, ne } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { db, withDbSession } from '@/db';
import { sessions } from '@/db/schema';
import { auth } from '@/lib/auth';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

export interface ActiveSessionDevice {
  id: string;
  deviceLabel: string;
  platform: 'mobile' | 'desktop' | 'unknown';
  ipMasked: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

function parseUserAgentDevice(uaRaw: string | null | undefined): {
  label: string;
  platform: 'mobile' | 'desktop' | 'unknown';
} {
  const ua = uaRaw || '';
  if (!ua) return { label: 'Unknown device', platform: 'unknown' };

  let os = 'Unknown OS';
  let platform: 'mobile' | 'desktop' | 'unknown' = 'desktop';
  if (/iPhone/i.test(ua)) {
    os = 'iPhone';
    platform = 'mobile';
  } else if (/iPad/i.test(ua)) {
    os = 'iPad';
    platform = 'mobile';
  } else if (/Android/i.test(ua)) {
    os = 'Android';
    platform = 'mobile';
  } else if (/Windows/i.test(ua)) {
    os = 'Windows PC';
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    os = 'macOS';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Chrome\/|CriOS/i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return { label: `${os} · ${browser}`, platform };
}

function maskIp(ipRaw: string | null | undefined): string {
  if (!ipRaw) return 'Private network';
  const ip = ipRaw.trim();
  if (ip.includes('.')) {
    const parts = ip.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.*.*`;
    }
  }
  if (ip.includes(':')) {
    const parts = ip.split(':').filter(Boolean);
    return parts.length >= 2 ? `${parts[0]}:${parts[1]}::*` : 'IPv6';
  }
  return 'Private network';
}

export async function GET(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user || !session.session) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const rl = await checkRateLimit(`rl:sessions:list:${session.user.id}`, 30, 1);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
    }

    const rows = await db
      .select({
        id: sessions.id,
        ipAddress: sessions.ipAddress,
        userAgent: sessions.userAgent,
        createdAt: sessions.createdAt,
        updatedAt: sessions.updatedAt,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .where(and(eq(sessions.userId, session.user.id), gt(sessions.expiresAt, new Date())))
      .orderBy(desc(sessions.updatedAt))
      .limit(20);

    const activeSessions: ActiveSessionDevice[] = rows.map((row) => {
      const parsed = parseUserAgentDevice(row.userAgent);
      return {
        id: row.id,
        deviceLabel: parsed.label,
        platform: parsed.platform,
        ipMasked: maskIp(row.ipAddress),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
        isCurrent: row.id === session.session.id,
      };
    });

    return NextResponse.json(
      { sessions: activeSessions },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}

export async function DELETE(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user || !session.session) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const rl = await checkRateLimit(`rl:sessions:revoke:${session.user.id}`, 20, 1);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      sessionId?: string;
      revokeOthers?: boolean;
    };

    if (body.revokeOthers) {
      await db
        .delete(sessions)
        .where(
          and(eq(sessions.userId, session.user.id), ne(sessions.id, session.session.id))
        );
      return NextResponse.json(
        { ok: true, revokedAllOthers: true },
        { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const targetId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
    if (!targetId || targetId === session.session.id) {
      return NextResponse.json(
        { error: 'Provide a valid non-current sessionId or set revokeOthers.' },
        { status: 400 }
      );
    }

    await db
      .delete(sessions)
      .where(and(eq(sessions.userId, session.user.id), eq(sessions.id, targetId)));

    return NextResponse.json(
      { ok: true, revokedSessionId: targetId },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  });
}
