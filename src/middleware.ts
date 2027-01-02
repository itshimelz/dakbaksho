import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';
import { isSameOriginRequest, MAX_API_BODY_BYTES } from '@/lib/security/http';
import { sanitizeRedirectPath } from '@/lib/security/session-sync';
import { isWorkspaceTab, WORKSPACE_TAB_PATHS } from '@/lib/postal/routes';

const JSON_API_PREFIXES = ['/api/letters', '/api/users', '/api/address', '/api/handles', '/api/ai'];
const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
const AUTH_PROTECTED_PREFIXES = [
  '/profile',
  '/contacts',
  '/collection',
  '/settings',
];
const GUEST_DESK_NO_STORE_PREFIXES = ['/letterbox', '/transit', '/keepsakes'];
const AUTH_ENTRY_PATHS = new Set(['/login', '/signup']);

function isProtectedPath(pathname: string): boolean {
  return AUTH_PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isGuestDeskNoStorePath(pathname: string): boolean {
  return GUEST_DESK_NO_STORE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isPrivateNoStorePath(pathname: string): boolean {
  return (
    isProtectedPath(pathname) ||
    isGuestDeskNoStorePath(pathname) ||
    AUTH_ENTRY_PATHS.has(pathname) ||
    pathname === '/l' ||
    pathname.startsWith('/l/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  );
}

const LINK_PREVIEW_BOT_RE =
  /facebookexternalhit|facebookcatalog|Facebot|meta-externalagent|meta-externalfetcher|WhatsApp|TelegramBot|Twitterbot|Discordbot|Slackbot|LinkedInBot|Applebot|Signal|Viber|Line/i;

function isLinkPreviewBot(userAgent: string | null): boolean {
  return Boolean(userAgent && LINK_PREVIEW_BOT_RE.test(userAgent));
}

function isSealedSharePath(pathname: string): boolean {
  return (
    pathname === '/l' ||
    pathname.startsWith('/l/') ||
    pathname.startsWith('/api/share/')
  );
}

const CSP_DIRECTIVES_SHARED = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://*.mzstatic.com",
  "media-src 'self' blob: https://*.itunes.apple.com https://*.mzstatic.com",
  "connect-src 'self' https://cdn.jsdelivr.net",
  "frame-src 'self' https://challenges.cloudflare.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];
const CSP_PROD = [
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
  ...CSP_DIRECTIVES_SHARED,
].join('; ');
const CSP_DEV = [
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com",
  ...CSP_DIRECTIVES_SHARED,
].join('; ');

function applySecurityHeaders(
  response: NextResponse,
  noStore = false,
  corp: 'same-origin' | 'cross-origin' = 'same-origin',
  sealedShare = false
): NextResponse {
  const isProd = process.env.NODE_ENV === 'production';

  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set(
    'Referrer-Policy',
    sealedShare ? 'no-referrer' : 'strict-origin-when-cross-origin'
  );
  if (sealedShare) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  response.headers.set('Cross-Origin-Resource-Policy', corp);
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(self), interest-cohort=()'
  );
  if (noStore) {
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    response.headers.set('Vary', 'Cookie');
  } else if (sealedShare) {
    response.headers.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  }
  if (isProd) {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=63072000; includeSubDomains; preload'
    );
  }
  response.headers.set('Content-Security-Policy', isProd ? CSP_PROD : CSP_DEV);
  return response;
}

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const noStore = isPrivateNoStorePath(pathname);

  if (request.method === 'GET') {
    const hasSessionCookie = Boolean(getSessionCookie(request));

    if ((pathname === '/admin' || pathname.startsWith('/admin/')) && !hasSessionCookie) {
      return applySecurityHeaders(NextResponse.redirect(new URL('/', request.url)), true);
    }

    if (isProtectedPath(pathname) && !hasSessionCookie) {
      const target = request.nextUrl.clone();
      const nextUrl = `${pathname}${request.nextUrl.search}`;
      target.pathname = '/login';
      target.search = '';
      target.searchParams.set('next', sanitizeRedirectPath(nextUrl, '/profile'));
      return applySecurityHeaders(NextResponse.redirect(target), true);
    }

    if (AUTH_ENTRY_PATHS.has(pathname) && hasSessionCookie) {
      const safeNext = sanitizeRedirectPath(request.nextUrl.searchParams.get('next'), '/profile');
      const target = new URL(safeNext, request.url);
      return applySecurityHeaders(NextResponse.redirect(target), true);
    }
  }

  if (request.method === 'GET' && (pathname === '/' || pathname === '/profile')) {
    const legacyProfileTab = request.nextUrl.searchParams.get('profileTab');
    if (legacyProfileTab === 'contacts' || legacyProfileTab === 'collection') {
      const target = request.nextUrl.clone();
      target.pathname = WORKSPACE_TAB_PATHS[legacyProfileTab];
      target.searchParams.delete('profileTab');
      target.searchParams.delete('tab');
      return applySecurityHeaders(NextResponse.redirect(target), true);
    }
    if (pathname === '/') {
      const legacyTab = request.nextUrl.searchParams.get('tab');
      if (isWorkspaceTab(legacyTab)) {
        const target = request.nextUrl.clone();
        target.pathname = WORKSPACE_TAB_PATHS[legacyTab];
        target.searchParams.delete('tab');
        return applySecurityHeaders(NextResponse.redirect(target), true);
      }
    }
  }

  const isMutating = MUTATING_METHODS.has(request.method);
  const isApi = pathname.startsWith('/api/');
  const isCron = pathname.startsWith('/api/cron');

  if (isApi && isMutating && !isCron) {
    if (!isSameOriginRequest(request)) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Cross-origin mutation rejected.' }, { status: 403 }),
        true
      );
    }

    const declaredLen = request.headers.get('content-length');
    if (declaredLen) {
      const bytes = Number(declaredLen);
      if (Number.isFinite(bytes) && bytes > MAX_API_BODY_BYTES) {
        return applySecurityHeaders(
          NextResponse.json({ error: 'Request payload too large.' }, { status: 413 }),
          true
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
        NextResponse.json({ error: 'Content-Type must be application/json' }, { status: 415 }),
        true
      );
    }
  }

  const isShareOgImage =
    (request.method === 'GET' || request.method === 'HEAD') &&
    /^\/api\/share\/[^/]+\/og$/.test(pathname);
  const isSealedLinkPage =
    (request.method === 'GET' || request.method === 'HEAD') &&
    pathname.startsWith('/l/');
  const previewBot = isLinkPreviewBot(request.headers.get('user-agent'));
  const hasCookieHeader = Boolean(request.headers.get('cookie'));
  const effectiveNoStore =
    isSealedLinkPage && previewBot && !hasCookieHeader ? false : noStore;

  return applySecurityHeaders(
    NextResponse.next(),
    effectiveNoStore,
    isShareOgImage || (isSealedLinkPage && previewBot && !hasCookieHeader)
      ? 'cross-origin'
      : 'same-origin',
    isSealedSharePath(pathname)
  );
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.png|og-image.jpg|robots.txt|sitemap.xml|sw.js|manifest.webmanifest|assets/|icons/|fonts/|downloads/|\\.well-known/).*)'],
};
