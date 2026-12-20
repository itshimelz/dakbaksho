import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { CITIES, CITY_MAP, findNearestCityByCoords } from '@/lib/constants/cities';

export const dynamic = 'force-dynamic';

interface CfGeoFields {
  latitude?: string | number;
  longitude?: string | number;
  city?: string;
  region?: string;
  colo?: string;
  country?: string;
}

const COLO_TO_CITY_ID: Readonly<Record<string, string>> = {
  DAC: 'dhaka',
  CGP: 'chittagong',
  ZYL: 'sylhet',
  CCU: 'kolkata',
  DEL: 'delhi',
  BOM: 'mumbai',
  SIN: 'singapore',
  NRT: 'tokyo',
  HND: 'tokyo',
  CAI: 'cairo',
  IST: 'istanbul',
  VIE: 'vienna',
  FCO: 'rome',
  CDG: 'paris',
  LHR: 'london',
  MAN: 'manchester',
  EDI: 'edinburgh',
  JFK: 'new_york',
  EWR: 'new_york',
  BOS: 'boston',
  SFO: 'san_francisco',
  LAX: 'los_angeles',
  IAD: 'washington_dc',
  ORD: 'chicago',
  IAH: 'houston',
  DFW: 'dallas',
  ATL: 'atlanta',
  MIA: 'miami',
  SEA: 'seattle',
  SYD: 'sydney',
  RUH: 'riyadh',
  JED: 'jeddah',
  DMM: 'dammam',
  DXB: 'dubai',
  AUH: 'abu_dhabi',
  DOH: 'doha',
  KWI: 'kuwait_city',
  MCT: 'muscat',
  BAH: 'manama',
};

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
  KW: 'kuwait_city',
  OM: 'muscat',
  BH: 'manama',
};

function findCityByName(rawCity: string) {
  const normalized = rawCity.trim().toLowerCase();
  if (!normalized) return null;
  return (
    CITIES.find((c) => c.name.split(' (')[0].trim().toLowerCase() === normalized) ??
    CITIES.find((c) => (c.district ?? '').trim().toLowerCase() === normalized) ??
    CITIES.find((c) => c.name.toLowerCase().startsWith(normalized)) ??
    null
  );
}

function resolveKnownCityId(candidate: string | undefined): string | null {
  if (!candidate) return null;
  return Object.prototype.hasOwnProperty.call(CITY_MAP, candidate) ? candidate : null;
}

export async function GET(request: NextRequest) {
  let cfFromContext: CfGeoFields | undefined;
  try {
    const ctx = await getCloudflareContext({ async: true });
    cfFromContext = ctx.cf as CfGeoFields | undefined;
  } catch {}

  const requestCf = (request as NextRequest & { cf?: CfGeoFields }).cf;
  const rawLat =
    request.headers.get('cf-iplatitude') ?? cfFromContext?.latitude ?? requestCf?.latitude;
  const rawLng =
    request.headers.get('cf-iplongitude') ?? cfFromContext?.longitude ?? requestCf?.longitude;

  const lat = rawLat !== null && rawLat !== undefined && rawLat !== '' ? Number(rawLat) : Number.NaN;
  const lng = rawLng !== null && rawLng !== undefined && rawLng !== '' ? Number(rawLng) : Number.NaN;

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    const { city, distanceKm } = findNearestCityByCoords(lat, lng);
    return NextResponse.json(
      { detected: true, cityId: city.id, distanceKm, source: 'network' },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const rawCity =
    request.headers.get('cf-ipcity') ??
    cfFromContext?.city ??
    requestCf?.city ??
    cfFromContext?.region ??
    requestCf?.region;
  if (typeof rawCity === 'string' && rawCity.trim()) {
    const matched = findCityByName(rawCity);
    if (matched) {
      return NextResponse.json(
        { detected: true, cityId: matched.id, distanceKm: null, source: 'network' },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
  }

  const cfRay = request.headers.get('cf-ray');
  const rayColo = cfRay && cfRay.includes('-') ? cfRay.split('-').pop()?.trim() : undefined;
  const rawColo = cfFromContext?.colo ?? requestCf?.colo ?? rayColo;
  if (typeof rawColo === 'string' && rawColo.trim()) {
    const cityId = resolveKnownCityId(COLO_TO_CITY_ID[rawColo.trim().toUpperCase()]);
    if (cityId) {
      return NextResponse.json(
        { detected: true, cityId, distanceKm: null, source: 'network' },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
  }

  const rawCountry =
    request.headers.get('cf-ipcountry') ?? cfFromContext?.country ?? requestCf?.country;
  if (typeof rawCountry === 'string' && rawCountry.trim()) {
    const cityId = resolveKnownCityId(COUNTRY_TO_CITY_ID[rawCountry.trim().toUpperCase()]);
    if (cityId) {
      return NextResponse.json(
        { detected: true, cityId, distanceKm: null, source: 'network' },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
  }

  return NextResponse.json(
    { detected: false, cityId: null, distanceKm: null, source: 'default' },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
