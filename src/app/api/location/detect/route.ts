import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { CITIES, CITY_MAP, findNearestCityByCoords } from '@/lib/constants/cities';
import { resolveCityIdFromTimezone } from '@/lib/location/timezone';

export const dynamic = 'force-dynamic';

interface CfGeoFields {
  latitude?: string | number;
  longitude?: string | number;
  city?: string;
  region?: string;
  country?: string;
}

interface IpWhoFields {
  success?: boolean;
  latitude?: number;
  longitude?: number;
  city?: string;
  region?: string;
  country_code?: string;
}

const COUNTRY_TO_CITY_ID: Readonly<Record<string, string>> = {
  BD: 'dhaka',
  IN: 'kolkata',
  SG: 'singapore',
  JP: 'tokyo',
  EG: 'cairo',
  TR: 'istanbul',
  AT: 'vienna',
  IT: 'rome',
  FR: 'paris',
  GB: 'london',
  US: 'new_york',
  AU: 'sydney',
  SA: 'riyadh',
  AE: 'dubai',
  QA: 'doha',
  MY: 'kuala_lumpur',
  ID: 'jakarta',
  TH: 'bangkok',
  VN: 'hanoi',
  PH: 'manila',
  LK: 'colombo',
  NP: 'kathmandu',
  PK: 'karachi',
  CA: 'toronto',
  DE: 'berlin',
  ES: 'madrid',
  PT: 'lisbon',
  NL: 'amsterdam',
  CH: 'zurich',
  SE: 'stockholm',
  NO: 'oslo',
  DK: 'copenhagen',
  FI: 'helsinki',
  PL: 'warsaw',
  GR: 'athens',
  IE: 'dublin',
  NZ: 'auckland',
  ZA: 'cape_town',
  KE: 'nairobi',
  NG: 'lagos',
  BR: 'sao_paulo',
  MX: 'mexico_city',
  AR: 'buenos_aires',
  CL: 'santiago',
  CO: 'bogota',
  PE: 'lima',
  KR: 'seoul',
  CN: 'beijing',
  HK: 'hong_kong',
  TW: 'taipei',
};

function normalize(value: string | undefined): string {
  return (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function matchCityByName(name: string | undefined): string | null {
  const normalized = normalize(name);
  if (!normalized) return null;
  for (const city of CITIES) {
    if (
      normalize(city.name) === normalized ||
      normalize(city.id) === normalized ||
      normalize(city.name) === normalized.replace(/city$/, '')
    ) {
      return city.id;
    }
  }
  return null;
}

function isPublicIp(ip: string): boolean {
  if (!ip || ip === '::1') return false;
  if (ip.includes(':')) return !ip.toLowerCase().startsWith('fe80') && !ip.toLowerCase().startsWith('fc') && !ip.toLowerCase().startsWith('fd');
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  return !(a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254));
}

async function resolveCityIdFromClientIp(request: NextRequest): Promise<string | null> {
  try {
    const ip =
      request.headers.get('cf-connecting-ip')?.trim() ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      '';
    if (!isPublicIp(ip)) return null;
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as IpWhoFields;
    if (data.success === false) return null;
    if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
      return findNearestCityByCoords(data.latitude, data.longitude).id;
    }
    return (
      matchCityByName(data.city) ??
      matchCityByName(data.region) ??
      (data.country_code ? COUNTRY_TO_CITY_ID[data.country_code.toUpperCase()] ?? null : null)
    );
  } catch {
    return null;
  }
}

function resolveCfGeo(request: NextRequest): CfGeoFields {
  try {
    const { cf } = getCloudflareContext();
    if (cf) return cf as CfGeoFields;
  } catch {
    // Not running on Cloudflare (e.g. local dev) - fall through to headers.
  }

  // Some proxies (including Cloudflare's own IP-geolocation header toggle) expose
  // visitor country through a plain header instead of request.cf.
  const country = request.headers.get('cf-ipcountry') ?? undefined;
  return country ? { country } : {};
}

export async function GET(request: NextRequest) {
  const geo = resolveCfGeo(request);

  const latitude = Number(geo.latitude);
  const longitude = Number(geo.longitude);
  let cityId: string | null = null;

  if (geo.latitude !== undefined && geo.longitude !== undefined && Number.isFinite(latitude) && Number.isFinite(longitude)) {
    cityId = findNearestCityByCoords(latitude, longitude).id;
  }

  if (!cityId) {
    cityId = matchCityByName(geo.city) ?? matchCityByName(geo.region);
  }

  if (!cityId) {
    const timezone = request.nextUrl.searchParams.get('tz') ?? undefined;
    cityId = resolveCityIdFromTimezone(timezone);
  }

  if (!cityId) {
    cityId = await resolveCityIdFromClientIp(request);
  }

  if (!cityId && geo.country) {
    cityId = COUNTRY_TO_CITY_ID[geo.country.toUpperCase()] ?? null;
  }

  if (!cityId || !CITY_MAP[cityId]) {
    return NextResponse.json({ cityId: null });
  }

  return NextResponse.json({ cityId });
}
