import { geoDistance, geoInterpolate } from 'd3-geo';
import { CITIES, getCityById, type PostalCity } from '@/lib/constants/cities';
import { calculate1886Transit, formatDurationMinutes, haversineKm } from '@/lib/postal/transit';
import type { CarrierMode, LetterRecord } from '@/types/postal';

export type AtlasDim = '2d' | '3d';
export type AtlasScale = 'world' | 'country' | 'city';
export type AtlasFocus = 'route' | 'sender' | 'receiver';

export const ATLAS_ZOOM_LIMITS: Record<AtlasDim, { min: number; max: number }> = {
  '2d': { min: 0.85, max: 180 },
  '3d': { min: 0.65, max: 48 },
};

export interface RouteEndpoints {
  from: PostalCity;
  to: PostalCity;
  carrier: CarrierMode;
  distanceKm: number;
  leagues: number;
  totalMinutes: number;
  totalHours: number;
  postage: string;
}

export interface CameraTarget {
  lon: number;
  lat: number;
  zoom: number;
}

export interface ScalebarInfo {
  widthPx: number;
  label: string;
  km: number;
}

export interface TransitWaypoint {
  id: string;
  title: string;
  detail: string;
  threshold: number;
  status: 'done' | 'active' | 'pending';
}

export interface SampledRoutePoint {
  lon: number;
  lat: number;
  t: number;
}

export const HUB_CITIES: readonly PostalCity[] = CITIES.filter((c) => c.hub);

export const CORE_ATLAS_CITIES: readonly PostalCity[] = CITIES.filter((c) => c.tier !== 'upazila');

export const DISTRICT_CITIES: readonly PostalCity[] = CITIES.filter(
  (c) => !c.hub && c.tier !== 'upazila'
);

export const UPAZILA_CITIES: readonly PostalCity[] = CITIES.filter((c) => c.tier === 'upazila');

const EARTH_RADIUS_KM = 6371;
const NICE_SCALE_KM = [1, 2, 5, 10, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];

export function isBangladeshCity(city: PostalCity): boolean {
  return city.region.endsWith('Div.');
}

export function isDomesticBangladeshRoute(endpoints: RouteEndpoints): boolean {
  return isBangladeshCity(endpoints.from) && isBangladeshCity(endpoints.to);
}

export function shortCityName(city: PostalCity): string {
  const idx = city.name.indexOf(' (');
  return idx === -1 ? city.name : city.name.slice(0, idx);
}

export function resolveRouteEndpoints(
  activeLetter: LetterRecord | null,
  draftRoute?: { senderCity: string; recipientCity: string; carrier?: CarrierMode; distanceKm?: number } | null
): RouteEndpoints {
  if (activeLetter) {
    const from = getCityById(activeLetter.senderCity);
    const to = getCityById(activeLetter.recipientCity);
    return {
      from,
      to,
      carrier: activeLetter.carrier,
      distanceKm: activeLetter.distanceKm,
      leagues: activeLetter.leagues,
      totalMinutes: Math.max(1, Math.round((activeLetter.arrivesAtMs - activeLetter.sentAtMs) / 60000)),
      totalHours: activeLetter.totalHours,
      postage: activeLetter.postage,
    };
  }

  const senderId = draftRoute?.senderCity || 'dhaka';
  const recipientId = draftRoute?.recipientCity || 'london';
  const estimate = calculate1886Transit(senderId, recipientId);
  return {
    from: estimate.origin,
    to: estimate.dest,
    carrier: draftRoute?.carrier || estimate.carrier,
    distanceKm: draftRoute?.distanceKm && draftRoute.distanceKm > 0 ? draftRoute.distanceKm : estimate.distanceKm,
    leagues: estimate.leagues,
    totalMinutes: estimate.totalMinutes,
    totalHours: estimate.totalHours,
    postage: estimate.postage,
  };
}

export function sampleGreatCircleRoute(
  from: PostalCity,
  to: PostalCity,
  segments = 96
): SampledRoutePoint[] {
  const count = Math.max(8, segments);
  const interp = geoInterpolate([from.lng, from.lat], [to.lng, to.lat]);
  const pts: SampledRoutePoint[] = Array.from({ length: count + 1 });
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const [lon, lat] = interp(t);
    pts[i] = { lon, lat, t };
  }
  return pts;
}

export function computeCameraTarget(
  endpoints: RouteEndpoints,
  dim: AtlasDim,
  scale: AtlasScale,
  focus: AtlasFocus
): CameraTarget {
  const { from, to } = endpoints;
  const interp = geoInterpolate([from.lng, from.lat], [to.lng, to.lat]);
  const [midLon, midLat] = interp(0.5);

  const lon =
    focus === 'sender' ? from.lng : focus === 'receiver' ? to.lng : midLon;
  const lat =
    focus === 'sender' ? from.lat : focus === 'receiver' ? to.lat : midLat;

  const angularDistRad = geoDistance([from.lng, from.lat], [to.lng, to.lat]);
  const angularDistDeg = (angularDistRad * 180) / Math.PI;
  const isDomesticBD = isDomesticBangladeshRoute(endpoints);
  const focusedBD =
    (focus === 'sender' && isBangladeshCity(from)) ||
    (focus === 'receiver' && isBangladeshCity(to)) ||
    isDomesticBD;
  const focusedUpazila =
    (focus === 'sender' && from.tier === 'upazila') ||
    (focus === 'receiver' && to.tier === 'upazila') ||
    (focus === 'route' && (from.tier === 'upazila' || to.tier === 'upazila'));

  if (dim === '3d') {
    if (scale === 'city') {
      return { lon, lat, zoom: focusedUpazila ? 14 : focusedBD ? 9.5 : 5.2 };
    }
    if (scale === 'country') {
      if (isDomesticBD) {
        return { lon, lat, zoom: clamp(18 / Math.max(angularDistDeg, 0.9), 4.5, 16) };
      }
      return { lon, lat, zoom: focusedBD ? 5.2 : 2.3 };
    }
    if (focus === 'route') {
      if (angularDistDeg < 0.45) return { lon, lat, zoom: 16 };
      if (angularDistDeg < 4.5) return { lon, lat, zoom: clamp(16 / Math.max(angularDistDeg, 1.2), 3.8, 12) };
      if (angularDistDeg < 15) return { lon, lat, zoom: 2.3 };
      if (angularDistDeg < 45) return { lon, lat, zoom: 1.45 };
      return { lon, lat, zoom: 1.02 };
    }
    return { lon, lat, zoom: 1.25 };
  }

  if (scale === 'city') {
    return { lon, lat, zoom: focusedUpazila ? 46 : focusedBD ? 30 : 14 };
  }
  if (scale === 'country') {
    if (isDomesticBD && focus === 'route') {
      return { lon, lat, zoom: clamp(68 / Math.max(angularDistDeg, 0.9), 11.5, 52) };
    }
    if (focusedBD) {
      return { lon: 90.35, lat: 23.75, zoom: 13.5 };
    }
    if (focus === 'route' && angularDistDeg > 18) {
      return { lon, lat, zoom: clamp(110 / angularDistDeg, 1.8, 5.2) };
    }
    return { lon, lat, zoom: 5.5 };
  }

  if (focus === 'route') {
    if (angularDistDeg < 0.35) return { lon, lat, zoom: 52 };
    if (angularDistDeg < 0.8) return { lon, lat, zoom: 32 };
    if (angularDistDeg < 4.5) {
      return { lon, lat, zoom: clamp(64 / Math.max(angularDistDeg, 1.4), 11, 28) };
    }
    if (angularDistDeg < 12) return { lon, lat, zoom: clamp(78 / angularDistDeg, 5.2, 10.5) };
    if (angularDistDeg < 26) return { lon, lat, zoom: 3.1 };
    if (angularDistDeg < 65) return { lon, lat, zoom: 1.65 };
    return { lon, lat, zoom: 1.05 };
  }
  return { lon, lat, zoom: focusedBD ? 9.5 : 1.6 };
}

export function clamp2DLatitude(
  lat: number,
  stageHeightPx: number,
  projScalePxPerRad: number,
  maxLatDeg = 84
): number {
  const halfSpanDeg = (stageHeightPx / 2) * (180 / (Math.PI * Math.max(20, projScalePxPerRad)));
  const maxCenterLat = Math.max(0, maxLatDeg - halfSpanDeg);
  return clamp(lat, -maxCenterLat, maxCenterLat);
}

export function computeScalebar(
  projectionScalePxPerRad: number,
  centerLatDeg: number,
  dim: AtlasDim,
  targetPx = 88
): ScalebarInfo {
  const safeScale = Math.max(10, projectionScalePxPerRad);
  const cosLat = dim === '2d' ? Math.max(0.25, Math.cos((centerLatDeg * Math.PI) / 180)) : 1;
  const kmPerPx = (EARTH_RADIUS_KM * cosLat) / safeScale;
  const rawKm = kmPerPx * targetPx;

  let chosen = NICE_SCALE_KM[NICE_SCALE_KM.length - 1];
  for (let i = 0; i < NICE_SCALE_KM.length; i++) {
    if (NICE_SCALE_KM[i] >= rawKm * 0.72) {
      chosen = NICE_SCALE_KM[i];
      break;
    }
  }

  const widthPx = Math.round(clamp(chosen / kmPerPx, 38, 124));
  const label = chosen >= 1000 ? `${chosen.toLocaleString()} km` : `${chosen} km`;
  return { widthPx, label, km: chosen };
}

export function computeCarrierBearingRad(
  project: (coords: [number, number]) => [number, number] | null,
  interp: (t: number) => [number, number],
  t: number
): number {
  const t0 = clamp(t - 0.008, 0, 1);
  const t1 = clamp(t + 0.008, 0, 1);
  const p0 = project(interp(t0));
  const p1 = project(interp(t1));
  if (!p0 || !p1) return 0;
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  if (Math.hypot(dx, dy) < 0.01) return 0;
  return Math.atan2(dy, dx);
}

export function isOrthographicVisible(
  lon: number,
  lat: number,
  centerLon: number,
  centerLat: number
): boolean {
  return geoDistance([lon, lat], [centerLon, centerLat]) < Math.PI / 2 - 0.02;
}

export function getVisibleCitiesForZoom(
  dim: AtlasDim,
  zoom: number,
  fromId: string,
  toId: string
): readonly PostalCity[] {
  const showUpazilas = (dim === '2d' && zoom >= 12) || (dim === '3d' && zoom >= 6.5);
  if (showUpazilas) return CITIES;

  const from = getCityById(fromId);
  const to = getCityById(toId);
  const showDistricts = (dim === '2d' && zoom >= 3.2) || (dim === '3d' && zoom >= 2.2);
  if (showDistricts) {
    if (from.tier !== 'upazila' && to.tier !== 'upazila') return CORE_ATLAS_CITIES;
    const extra: PostalCity[] = [];
    if (from.tier === 'upazila') extra.push(from);
    if (to.tier === 'upazila' && to.id !== from.id) extra.push(to);
    return [...CORE_ATLAS_CITIES, ...extra];
  }

  if (from.hub && to.hub) return HUB_CITIES;
  const extra: PostalCity[] = [];
  if (!from.hub) extra.push(from);
  if (!to.hub && to.id !== from.id) extra.push(to);
  return [...HUB_CITIES, ...extra];
}

export function findNearestProjectedCity(
  pointerX: number,
  pointerY: number,
  projectedCities: readonly { city: PostalCity; x: number; y: number }[],
  hitRadiusPx = 14
): { city: PostalCity; x: number; y: number; dist: number } | null {
  let best: { city: PostalCity; x: number; y: number; dist: number } | null = null;
  const maxDistSq = hitRadiusPx * hitRadiusPx;
  for (let i = 0; i < projectedCities.length; i++) {
    const item = projectedCities[i];
    const dx = item.x - pointerX;
    const dy = item.y - pointerY;
    const dSq = dx * dx + dy * dy;
    if (dSq <= maxDistSq && (!best || dSq < best.dist * best.dist)) {
      best = { ...item, dist: Math.sqrt(dSq) };
    }
  }
  return best;
}

export function buildHistoricalTransitLog(
  endpoints: RouteEndpoints,
  progressPct: number
): TransitWaypoint[] {
  const p = clamp(progressPct, 0, 100);
  const fromName = shortCityName(endpoints.from);
  const toName = shortCityName(endpoints.to);

  const interp = geoInterpolate(
    [endpoints.from.lng, endpoints.from.lat],
    [endpoints.to.lng, endpoints.to.lat]
  );
  const [midLon, midLat] = interp(0.5);
  let relayHub: PostalCity | null = null;
  let bestRelayDist = Infinity;
  for (const hub of HUB_CITIES) {
    if (hub.id === endpoints.from.id || hub.id === endpoints.to.id) continue;
    const d = haversineKm(hub, { ...hub, lat: midLat, lng: midLon });
    if (d < bestRelayDist) {
      bestRelayDist = d;
      relayHub = hub;
    }
  }

  const relayName =
    relayHub && bestRelayDist < Math.max(2400, endpoints.distanceKm * 0.55)
      ? `${shortCityName(relayHub)} Sorting Post`
      : endpoints.carrier === 'Ocean Mail Steamer'
        ? 'Mid-Voyage Coaling Station'
        : endpoints.carrier === 'Steam Railway Post'
          ? 'Junction Mail Siding'
          : 'Provincial Relay Dak';

  const carrierStageTitle =
    endpoints.carrier === 'Ocean Mail Steamer'
      ? 'Royal Mail Packet Sea Leg'
      : endpoints.carrier === 'Steam Railway Post'
        ? 'Overland Travelling Post Office'
        : endpoints.carrier === 'Horse Mail Coach'
          ? 'Dak Horse-Coach Stage'
          : 'Municipal Runner Dispatch';

  const rawSteps = [
    {
      id: 'postmark',
      title: `${fromName} ${endpoints.from.tier === 'upazila' ? 'Sub-P.O.' : 'G.P.O.'} (${endpoints.from.postCode})`,
      detail: `Wax-sealed, franked (${endpoints.postage}), and entered in the 1886 dispatch ledger.`,
      threshold: 0,
    },
    {
      id: 'carrier',
      title: carrierStageTitle,
      detail: `Underway by ${endpoints.carrier} across ${endpoints.distanceKm.toLocaleString()} km (${endpoints.leagues} leagues).`,
      threshold: 25,
    },
    {
      id: 'relay',
      title: relayName,
      detail: `Mailbag transferred, customs seal verified, and logged en route to ${toName}.`,
      threshold: 62,
    },
    {
      id: 'arrival',
      title: `${toName} Post Office (${endpoints.to.postCode})`,
      detail: `Scheduled arrival after ${formatDurationMinutes(endpoints.totalMinutes)} — placed in the Red Pillar Box.`,
      threshold: 98,
    },
  ];

  return rawSteps.map((step, idx) => {
    const nextThreshold = rawSteps[idx + 1]?.threshold ?? 101;
    let status: 'done' | 'active' | 'pending';
    if (p >= nextThreshold || (idx === rawSteps.length - 1 && p >= 99)) {
      status = 'done';
    } else if (p >= step.threshold) {
      status = 'active';
    } else {
      status = 'pending';
    }
    return { ...step, status };
  });
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function normalizeLon(lon: number): number {
  let l = ((lon + 180) % 360 + 360) % 360 - 180;
  if (l === -180) l = 180;
  return l;
}

export function shortestLonDelta(fromLon: number, toLon: number): number {
  let d = ((toLon - fromLon + 540) % 360) - 180;
  if (d < -180) d += 360;
  return d;
}

export function countWords(text: string): number {
  let count = 0;
  let inWord = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    const isSpace = ch === 32 || ch === 9 || ch === 10 || ch === 13 || ch === 12 || ch === 11;
    if (isSpace) {
      inWord = false;
    } else if (!inWord) {
      inWord = true;
      count++;
    }
  }
  return count;
}
