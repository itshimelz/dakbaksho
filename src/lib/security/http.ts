import { NextRequest } from 'next/server';

export const CACHE_CONTROL = {
  privateNoStore: 'private, no-store',
  privateNoCache: 'private, no-cache',
  publicShort: 'public, max-age=300, stale-while-revalidate=600',
  publicMedium: 'public, max-age=1800, stale-while-revalidate=86400',
} as const;

export const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': CACHE_CONTROL.privateNoStore,
} as const;

export function withCacheControl<T extends Response>(
  response: T,
  cacheControl: string = CACHE_CONTROL.privateNoStore
): T | Response {
  if (response.headers.has('Cache-Control')) {
    return response;
  }
  try {
    response.headers.set('Cache-Control', cacheControl);
    return response;
  } catch {
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', cacheControl);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
}

export const MAX_API_BODY_BYTES = 65_536;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function getClientIp(request: NextRequest): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (xff) return xff;
  return request.headers.get('x-real-ip')?.trim() || '127.0.0.1';
}

export function isSameOriginRequest(request: NextRequest): boolean {
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || request.headers.get('host')?.trim();
  if (!host) return false;

  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const origin = request.headers.get('origin');
  if (origin) {
    try {
      const originUrl = new URL(origin);
      return originUrl.host === host;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get('referer');
  if (referer) {
    try {
      const refUrl = new URL(referer);
      return refUrl.host === host;
    } catch {
      return false;
    }
  }

  return true;
}

export type JsonBodyResult =
  | { ok: true; data: unknown }
  | { ok: false; status: 400 | 413; error: string };

export async function readJsonBody(
  request: NextRequest,
  maxBytes = MAX_API_BODY_BYTES
): Promise<JsonBodyResult> {
  const declaredLen = request.headers.get('content-length');
  if (declaredLen) {
    const parsedLen = Number(declaredLen);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return { ok: false, status: 413, error: 'Request payload exceeds maximum allowed size.' };
    }
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return { ok: false, status: 400, error: 'Unable to read request body.' };
  }

  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
    return { ok: false, status: 413, error: 'Request payload exceeds maximum allowed size.' };
  }

  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false, status: 400, error: 'Malformed JSON body.' };
  }
}
