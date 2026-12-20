import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { CITIES, findNearestCityByCoords } from '@/lib/constants/cities';

interface CfGeoFields {
  latitude?: string | number;
  longitude?: string | number;
  city?: string;
}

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

  const rawCity = request.headers.get('cf-ipcity') ?? cfFromContext?.city ?? requestCf?.city;
  if (typeof rawCity === 'string' && rawCity.trim()) {
    const matched = findCityByName(rawCity);
    if (matched) {
      return NextResponse.json(
        { detected: true, cityId: matched.id, distanceKm: null, source: 'network' },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
  }

  return NextResponse.json(
    { detected: false, cityId: null, distanceKm: null, source: 'default' },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
