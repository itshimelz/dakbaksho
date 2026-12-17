import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Demo mode: the database / auth / AI backends are not configured yet, so the
// API answers with a clean 503 instead of crashing.
const DEMO_API_PREFIXES = ['/api/auth', '/api/letters', '/api/users', '/api/ai', '/api/cron'];

export function middleware(request: NextRequest) {
  const isDemoApi =
    !process.env.DATABASE_URL &&
    DEMO_API_PREFIXES.some((p) => request.nextUrl.pathname.startsWith(p));
  const response = isDemoApi
    ? NextResponse.json(
        { error: 'Demo mode: backend services are not configured yet.', demo: true },
        { status: 503, headers: { 'Retry-After': '3600' } }
      )
    : NextResponse.next();

  // Industry-standard security headers
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), interest-cohort=()'
  );
  if (process.env.NODE_ENV === 'production') {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=63072000; includeSubDomains; preload'
    );
  }
  response.headers.set(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob:",
      "connect-src 'self' https://cdn.jsdelivr.net",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );

  // Enforce JSON Content-Type on mutating API routes (except Better Auth & multipart)
  if (
    !isDemoApi &&
    (request.nextUrl.pathname.startsWith('/api/letters') ||
      request.nextUrl.pathname.startsWith('/api/users')) &&
    ['POST', 'PATCH', 'PUT'].includes(request.method)
  ) {
    const ct = request.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      return NextResponse.json(
        { error: 'Content-Type must be application/json' },
        { status: 415 }
      );
    }
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|assets/).*)'],
};
