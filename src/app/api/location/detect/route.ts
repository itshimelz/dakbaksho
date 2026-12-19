import { NextRequest, NextResponse } from 'next/server';
import { findNearestCityByCoords } from '@/lib/constants/cities';

export async function GET(request: NextRequest) {
  const cf = (request as NextRequest & { cf?: { latitude?: string | number; longitude?: string | number } }).cf;
  const rawLat = request.headers.get('cf-iplatitude') ?? cf?.latitude;
  const rawLng = request.headers.get('cf-iplongitude') ?? cf?.longitude;

  const lat = rawLat !== null && rawLat !== undefined && rawLat !== '' ? Number(rawLat) : Number.NaN;
  const lng = rawLng !== null && rawLng !== undefined && rawLng !== '' ? Number(rawLng) : Number.NaN;

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json(
      { detected: false, cityId: null, distanceKm: null, source: 'default' },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const { city, distanceKm } = findNearestCityByCoords(lat, lng);
  return NextResponse.json(
    { detected: true, cityId: city.id, distanceKm, source: 'network' },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
