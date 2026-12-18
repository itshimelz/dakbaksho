import test from 'node:test';
import assert from 'node:assert/strict';
import { geoEquirectangular, geoInterpolate } from 'd3-geo';
import { CITIES, getCityById, UPAZILA_OFFICES } from '../constants/cities';
import { calculate1886Transit, formatDurationMinutes } from '../postal/transit';
import {
  ATLAS_ZOOM_LIMITS,
  buildHistoricalTransitLog,
  computeCameraTarget,
  computeCarrierBearingRad,
  computeScalebar,
  CORE_ATLAS_CITIES,
  countWords,
  findNearestProjectedCity,
  getVisibleCitiesForZoom,
  isOrthographicVisible,
  normalizeLon,
  resolveRouteEndpoints,
  sampleGreatCircleRoute,
  shortestLonDelta,
} from './atlas-engine';

test('resolveRouteEndpoints calculates real distance and carrier for desk draft without 0 km fallback', () => {
  const endpoints = resolveRouteEndpoints(null, {
    senderCity: 'dhaka',
    recipientCity: 'london',
  });
  assert.equal(endpoints.from.id, 'dhaka');
  assert.equal(endpoints.to.id, 'london');
  assert.ok(endpoints.distanceKm > 7000, `expected > 7000 km, got ${endpoints.distanceKm}`);
  assert.equal(endpoints.carrier, 'Ocean Mail Steamer');
  assert.ok(endpoints.totalMinutes >= 1440 && endpoints.totalMinutes <= 2400);
});

test('sampleGreatCircleRoute starts at origin and ends at destination', () => {
  const dhaka = getCityById('dhaka');
  const london = getCityById('london');
  const pts = sampleGreatCircleRoute(dhaka, london, 32);
  assert.equal(pts.length, 33);
  assert.ok(Math.abs(pts[0].lon - dhaka.lng) < 0.01);
  assert.ok(Math.abs(pts[0].lat - dhaka.lat) < 0.01);
  assert.ok(Math.abs(pts[32].lon - london.lng) < 0.01);
  assert.ok(Math.abs(pts[32].lat - london.lat) < 0.01);
});

test('computeCameraTarget frames sender, receiver, and route scales sensibly in 2D and 3D', () => {
  const endpoints = resolveRouteEndpoints(null, { senderCity: 'dhaka', recipientCity: 'kolkata' });
  const sender2d = computeCameraTarget(endpoints, '2d', 'city', 'sender');
  assert.equal(sender2d.lon, endpoints.from.lng);
  assert.equal(sender2d.lat, endpoints.from.lat);
  assert.ok(sender2d.zoom >= 8);

  const receiver3d = computeCameraTarget(endpoints, '3d', 'country', 'receiver');
  assert.equal(receiver3d.lon, endpoints.to.lng);
  assert.equal(receiver3d.lat, endpoints.to.lat);
  assert.ok(receiver3d.zoom > 1.5);

  const shortRoute2d = computeCameraTarget(endpoints, '2d', 'world', 'route');
  const longEndpoints = resolveRouteEndpoints(null, { senderCity: 'dhaka', recipientCity: 'new_york' });
  const longRoute2d = computeCameraTarget(longEndpoints, '2d', 'world', 'route');
  assert.ok(shortRoute2d.zoom > longRoute2d.zoom, 'short routes should frame tighter than trans-oceanic routes');
});

test('computeScalebar produces clean cartographic steps that shrink as zoom increases', () => {
  const worldBar = computeScalebar(140, 23, '2d');
  const zoomedBar = computeScalebar(1400, 23, '2d');
  const deepZoomBar = computeScalebar(28000, 23, '2d');
  assert.ok(worldBar.km > zoomedBar.km);
  assert.ok(zoomedBar.km > deepZoomBar.km);
  assert.ok(worldBar.widthPx >= 38 && worldBar.widthPx <= 124);
  assert.match(zoomedBar.label, /km$/);
  assert.ok(deepZoomBar.km <= 25);
});

test('isOrthographicVisible culls cities on the far hemisphere', () => {
  assert.equal(isOrthographicVisible(90.4, 23.8, 90.4, 23.8), true);
  assert.equal(isOrthographicVisible(-90, -23.8, 90.4, 23.8), false);
});

test('getVisibleCitiesForZoom applies 3-tier LOD culling and always keeps active endpoints', () => {
  const lowZoom = getVisibleCitiesForZoom('2d', 1.2, 'savar', 'london');
  assert.ok(lowZoom.some((c) => c.id === 'savar'));
  assert.ok(lowZoom.length < 30);

  const midZoom = getVisibleCitiesForZoom('2d', 4.5, 'coxs_bazar', 'london');
  assert.equal(midZoom.length, CORE_ATLAS_CITIES.length);

  const midZoomWithUpazila = getVisibleCitiesForZoom('2d', 4.5, 'savar', 'london');
  assert.equal(midZoomWithUpazila.length, CORE_ATLAS_CITIES.length + 1);
  assert.ok(midZoomWithUpazila.some((c) => c.id === 'savar'));

  const highZoom2d = getVisibleCitiesForZoom('2d', 14, 'coxs_bazar', 'london');
  assert.equal(highZoom2d.length, CITIES.length);

  const highZoom3d = getVisibleCitiesForZoom('3d', 8, 'coxs_bazar', 'london');
  assert.equal(highZoom3d.length, CITIES.length);
});

test('ATLAS_ZOOM_LIMITS supports deep 2D and 3D upazila-level zoom', () => {
  assert.ok(ATLAS_ZOOM_LIMITS['2d'].max >= 150);
  assert.ok(ATLAS_ZOOM_LIMITS['3d'].max >= 40);
  assert.ok(ATLAS_ZOOM_LIMITS['2d'].min > 0 && ATLAS_ZOOM_LIMITS['3d'].min > 0);
});

test('Bangladesh upazila post offices have unique IDs, 4-digit post codes, and valid coordinates', () => {
  assert.ok(UPAZILA_OFFICES.length >= 200, `expected >= 200 upazila offices, got ${UPAZILA_OFFICES.length}`);
  const ids = new Set<string>();
  const districts = new Set<string>();
  for (const city of CITIES) {
    assert.ok(!ids.has(city.id), `duplicate city id: ${city.id}`);
    ids.add(city.id);
  }
  for (const po of UPAZILA_OFFICES) {
    assert.equal(po.tier, 'upazila');
    assert.ok(po.region.endsWith('Div.'), `expected BD division for ${po.id}`);
    assert.ok(po.district && po.district.length > 0, `missing district for ${po.id}`);
    districts.add(po.district);
    assert.match(po.postCode, /^\d{4}$/, `invalid BD postCode ${po.postCode} for ${po.id}`);
    assert.ok(po.lat >= 20.5 && po.lat <= 26.7, `out-of-bounds lat ${po.lat} for ${po.id}`);
    assert.ok(po.lng >= 88.0 && po.lng <= 92.8, `out-of-bounds lng ${po.lng} for ${po.id}`);
  }
  assert.equal(districts.size, 64, `expected all 64 districts covered, got ${districts.size}`);
});

test('findNearestProjectedCity returns closest city within hit radius', () => {
  const dhaka = getCityById('dhaka');
  const london = getCityById('london');
  const hit = findNearestProjectedCity(
    102,
    98,
    [
      { city: dhaka, x: 100, y: 100 },
      { city: london, x: 300, y: 120 },
    ],
    14
  );
  assert.equal(hit?.city.id, 'dhaka');
  const miss = findNearestProjectedCity(200, 200, [{ city: dhaka, x: 100, y: 100 }], 14);
  assert.equal(miss, null);
});

test('computeCarrierBearingRad returns valid angle along projected route', () => {
  const proj = geoEquirectangular().scale(150).translate([400, 220]);
  const interp = geoInterpolate([90.4, 23.8], [-0.1, 51.5]);
  const angle = computeCarrierBearingRad((c) => proj(c), interp, 0.5);
  assert.ok(Number.isFinite(angle));
  assert.ok(angle < -Math.PI / 2 && angle > -Math.PI);
});

test('buildHistoricalTransitLog advances milestone statuses with progress', () => {
  const endpoints = resolveRouteEndpoints(null, { senderCity: 'dhaka', recipientCity: 'london' });
  const startLog = buildHistoricalTransitLog(endpoints, 5);
  assert.equal(startLog[0].status, 'active');
  assert.equal(startLog[1].status, 'pending');

  const midLog = buildHistoricalTransitLog(endpoints, 70);
  assert.equal(midLog[0].status, 'done');
  assert.equal(midLog[1].status, 'done');
  assert.equal(midLog[2].status, 'active');
  assert.equal(midLog[3].status, 'pending');

  const endLog = buildHistoricalTransitLog(endpoints, 100);
  assert.ok(endLog.every((s) => s.status === 'done'));
});

test('longitude wrap and word counter helpers handle edge cases', () => {
  assert.equal(normalizeLon(190), -170);
  assert.equal(normalizeLon(-190), 170);
  assert.equal(shortestLonDelta(170, -170), 20);
  assert.equal(shortestLonDelta(-170, 170), -20);
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n\t  '), 0);
  assert.equal(countWords('Dear friend,\nWrite by candlelight.'), 5);
});

test('clamp2DLatitude eliminates empty polar gaps at world zoom and unlocks panning when zoomed in', async () => {
  const { clamp2DLatitude } = await import('./atlas-engine');
  const worldClamped = clamp2DLatitude(50, 460, 170);
  assert.ok(worldClamped <= 10, `expected <= 10 deg at world zoom, got ${worldClamped}`);
  const zoomedClamped = clamp2DLatitude(51.5, 460, 700);
  assert.equal(zoomedClamped, 51.5);
});

test('calculate1886Transit scales domestic and international routes monotonically with distance', () => {
  const local = calculate1886Transit('dhaka', 'dhaka');
  const narayanganj = calculate1886Transit('dhaka', 'narayanganj');
  const sylhet = calculate1886Transit('dhaka', 'sylhet');
  const chattogram = calculate1886Transit('dhaka', 'chittagong');
  const delhi = calculate1886Transit('dhaka', 'delhi');
  const london = calculate1886Transit('dhaka', 'london');
  const newYork = calculate1886Transit('dhaka', 'new_york');

  assert.equal(local.totalMinutes, 20);
  assert.ok(narayanganj.totalMinutes >= 40 && narayanganj.totalMinutes <= 55);
  assert.ok(local.totalMinutes < narayanganj.totalMinutes);
  assert.ok(narayanganj.totalMinutes < sylhet.totalMinutes);
  assert.ok(sylhet.totalMinutes < chattogram.totalMinutes);
  assert.ok(chattogram.totalMinutes < delhi.totalMinutes);
  assert.ok(delhi.totalMinutes < london.totalMinutes);
  assert.ok(london.totalMinutes < newYork.totalMinutes);
  assert.ok(newYork.totalMinutes <= 3000);
  assert.equal(formatDurationMinutes(48), '48 min');
  assert.equal(formatDurationMinutes(207), '3h 27m');
  assert.equal(formatDurationMinutes(1892), '1d 7h');
});
