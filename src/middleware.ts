import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isSameOriginRequest, MAX_API_BODY_BYTES } from '@/lib/security/http';

const DEMO_API_PREFIXES = [
  '/api/auth',
  '/api/letters',
  '/api/users',
  '/api/address',
  '/api/handles',
  '/api/ai',
  '/api/cron',
];

const JSON_API_PREFIXES = ['/api/letters', '/api/users', '/api/address', '/api/handles', '/api/ai'];
const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

function applySecurityHeaders(response: NextResponse): NextResponse {
  const isProd = process.env.NODE_ENV === 'production';

  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  response.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), interest-cohort=()'
  );
  if (isProd) {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=63072000; includeSubDomains; preload'
    );
  }
  response.headers.set(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      isProd
        ? "script-src 'self' 'unsafe-inline'"
        : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob:",
      "connect-src 'self' https://cdn.jsdelivr.net",
      "worker-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );
  return response;
}

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isDemoApi =
    !process.env.DATABASE_URL && DEMO_API_PREFIXES.some((p) => pathname.startsWith(p));

  if (isDemoApi) {
    return applySecurityHeaders(
      NextResponse.json(
        { error: 'Demo mode: backend services are not configured yet.', demo: true },
        { status: 503, headers: { 'Retry-After': '3600' } }
      )
    );
  }

  const isMutating = MUTATING_METHODS.has(request.method);
  const isApi = pathname.startsWith('/api/');
  const isCron = pathname.startsWith('/api/cron');

  if (isApi && isMutating && !isCron) {
    if (!isSameOriginRequest(request)) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Cross-origin mutation rejected.' }, { status: 403 })
      );
    }

    const declaredLen = request.headers.get('content-length');
    if (declaredLen) {
      const bytes = Number(declaredLen);
      if (Number.isFinite(bytes) && bytes > MAX_API_BODY_BYTES) {
        return applySecurityHeaders(
          NextResponse.json({ error: 'Request payload too large.' }, { status: 413 })
        );
      }
    }
  }

  if (
    isMutating &&
    request.method !== 'DELETE' &&
    JSON_API_PREFIXES.some((p) => pathname.startsWith(p))
  ) {
    const ct = request.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Content-Type must be application/json' }, { status: 415 })
      );
    }
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|assets/|icons/).*)'],
};
