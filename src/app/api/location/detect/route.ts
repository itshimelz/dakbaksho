import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { CITIES, CITY_MAP, findNearestCityByCoords } from '@/lib/constants/cities';
import { resolveCityIdFromTimezone } from '@/lib/location/timezone';
import { hashAnonFingerprint } from '@/lib/security/crypto';
import { CACHE_CONTROL, getClientIp, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

interface CfGeoFields {
  latitude?: string | number;
  longitude?: string | number;
  city?: string;
  region?: string;
  country?: string;
  timezone?: string;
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
  BD: 'dhaka', IN: 'kolkata', SG: 'singapore', JP: 'tokyo', EG: 'cairo', TR: 'istanbul',
  AT: 'vienna', IT: 'rome', FR: 'paris', GB: 'london', US: 'new_york', AU: 'sydney',
  SA: 'riyadh', AE: 'dubai', QA: 'doha', KW: 'kuwait_city', OM: 'muscat', BH: 'manama',
  MY: 'kuala_lumpur', ID: 'jakarta', TH: 'bangkok', VN: 'hanoi', PH: 'manila', LK: 'colombo',
  NP: 'kathmandu', PK: 'karachi', CA: 'toronto', DE: 'berlin', ES: 'madrid', PT: 'lisbon',
  NL: 'amsterdam', CH: 'zurich', SE: 'stockholm', NO: 'oslo', DK: 'copenhagen', FI: 'helsinki',
  PL: 'warsaw', GR: 'athens', IE: 'dublin', NZ: 'auckland', ZA: 'cape_town', KE: 'nairobi',
  NG: 'lagos', BR: 'sao_paulo', MX: 'mexico_city', AR: 'buenos_aires', CL: 'santiago',
  CO: 'bogota', PE: 'lima', KR: 'seoul', CN: 'beijing', HK: 'hong_kong', TW: 'taipei',
};

function normalizeCityName(value: string | undefined): string {
  return (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function matchCityByName(name: string | undefined) {
  const normalized = normalizeCityName(name);
  if (!normalized) return null;
  return CITIES.find((city) => normalizeCityName(city.name) === normalized || normalizeCityName(city.id) === normalized) ?? null;
}

function resolveKnownCityId(cityId: string | null | undefined): string | null {
  return cityId && CITY_MAP[cityId] ? cityId : null;
}

function isPublicIp(ip: string): boolean {
  if (!ip || ip === '::1') return false;
  if (ip.includes(':')) {
    const lower = ip.toLowerCase();
    return !lower.startsWith('fe80') && !lower.startsWith('fc') && !lower.startsWith('fd');
  }
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  return !(a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254));
}

async function resolveFromClientIp(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    if (!isPublicIp(ip)) return null;
    const rl = await checkRateLimit(`rl:loc:ip:${hashAnonFingerprint(ip, 'loc')}`, 20, 20 / 300);
    if (!rl.allowed) return null;
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, { signal: AbortSignal.timeout(3000) });
    if (!response.ok) return null;
    const data = (await response.json()) as IpWhoFields;
    if (data.success === false) return null;
    if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
      const nearest = findNearestCityByCoords(data.latitude, data.longitude);
      return { cityId: nearest.city.id, distanceKm: nearest.distanceKm };
    }
    const cityId = resolveKnownCityId(matchCityByName(data.city)?.id) ?? resolveKnownCityId(matchCityByName(data.region)?.id) ?? (data.country_code ? resolveKnownCityId(COUNTRY_TO_CITY_ID[data.country_code.toUpperCase()]) : null);
    return cityId ? { cityId, distanceKm: null } : null;
  } catch {
    return null;
  }
}

function resolveCfGeo(request: NextRequest): CfGeoFields {
  try {
    const { cf } = getCloudflareContext();
    if (cf) return cf as CfGeoFields;
  } catch {
  }
  return {
    latitude: request.headers.get('cf-iplatitude') ?? undefined,
    longitude: request.headers.get('cf-iplongitude') ?? undefined,
    city: request.headers.get('cf-ipcity') ?? undefined,
    region: request.headers.get('cf-region') ?? undefined,
    country: request.headers.get('cf-ipcountry') ?? undefined,
  };
}

async function detectLocation(request: NextRequest) {
  const geo = resolveCfGeo(request);
  const latitude = Number(geo.latitude);
  const longitude = Number(geo.longitude);
  if (geo.latitude !== undefined && geo.longitude !== undefined && Number.isFinite(latitude) && Number.isFinite(longitude)) {
    const nearest = findNearestCityByCoords(latitude, longitude);
    return NextResponse.json({ detected: true, cityId: nearest.city.id, distanceKm: nearest.distanceKm, source: 'network' });
  }
  const namedCity = matchCityByName(geo.city) ?? matchCityByName(geo.region);
  if (namedCity) {
    return NextResponse.json({ detected: true, cityId: namedCity.id, distanceKm: null, source: 'network' });
  }
  const timezone = request.nextUrl.searchParams.get('tz') ?? geo.timezone;
  const timezoneCityId = resolveKnownCityId(resolveCityIdFromTimezone(timezone));
  if (timezoneCityId) {
    return NextResponse.json({ detected: true, cityId: timezoneCityId, distanceKm: null, source: 'timezone' });
  }
  const ipGeo = await resolveFromClientIp(request);
  if (ipGeo) {
    return NextResponse.json({ detected: true, cityId: ipGeo.cityId, distanceKm: ipGeo.distanceKm, source: 'network' });
  }
  const countryCityId = geo.country ? resolveKnownCityId(COUNTRY_TO_CITY_ID[geo.country.toUpperCase()]) : null;
  if (countryCityId) {
    return NextResponse.json({ detected: true, cityId: countryCityId, distanceKm: null, source: 'network' });
  }
  return NextResponse.json({ detected: false, cityId: null, distanceKm: null, source: null });
}

export async function GET(request: NextRequest) {
  return withCacheControl(await detectLocation(request), CACHE_CONTROL.privateNoStore);
}
