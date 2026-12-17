import type { GeoPermissibleObjects } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';

export interface WorldAtlasGeometry {
  land: GeoPermissibleObjects;
  borders: GeoJSON.MultiLineString;
  countries: GeoJSON.FeatureCollection;
  bangladesh: GeoJSON.Feature | null;
  detail: '110m' | '50m';
}

/**
 * Lightweight 1886 Bengal River Delta courses (Padma, Jamuna, Meghna, Surma, Karnaphuli)
 * rendered only when zoomed into Bangladesh (zoom >= 7.5) for authentic regional detail
 * with near-zero CPU overhead.
 */
export const BENGAL_RIVERS_GEO: GeoJSON.MultiLineString = {
  type: 'MultiLineString',
  coordinates: [
    // Padma / Lower Ganges (Chapai Nawabganj -> Rajshahi -> Goalundo -> Chandpur -> Bay)
    [
      [88.15, 24.65],
      [88.62, 24.34],
      [89.05, 24.05],
      [89.78, 23.79],
      [90.26, 23.45],
      [90.65, 23.22],
      [90.75, 22.75],
      [90.85, 22.25],
    ],
    // Jamuna / Brahmaputra (Kurigram -> Bogura/Sirajganj -> Aricha confluence)
    [
      [89.82, 25.95],
      [89.72, 25.35],
      [89.76, 24.72],
      [89.74, 24.25],
      [89.78, 23.79],
    ],
    // Surma & Meghna (Sylhet -> Bhairab -> Chandpur -> Bay of Bengal)
    [
      [92.25, 24.92],
      [91.85, 24.89],
      [91.35, 24.75],
      [90.99, 24.05],
      [90.72, 23.62],
      [90.65, 23.22],
    ],
    // Karnaphuli (Rangamati -> Chattogram -> Bay)
    [
      [92.35, 22.78],
      [92.12, 22.52],
      [91.83, 22.31],
      [91.78, 22.22],
    ],
  ],
};

let cachedGeometry110: WorldAtlasGeometry | null = null;
let inflight110: Promise<WorldAtlasGeometry> | null = null;

let cachedGeometry50: WorldAtlasGeometry | null = null;
let inflight50: Promise<WorldAtlasGeometry | null> | null = null;

function decodeTopology(
  mod: unknown,
  detail: '110m' | '50m'
): WorldAtlasGeometry {
  const raw = (mod as { default?: unknown }).default ?? mod;
  const topo = raw as Topology<{
    countries: GeometryCollection;
    land?: GeometryCollection;
  }>;
  const countries = feature(
    topo,
    topo.objects.countries
  ) as unknown as GeoJSON.FeatureCollection;
  const land = (
    topo.objects.land ? feature(topo, topo.objects.land) : countries
  ) as unknown as GeoPermissibleObjects;
  const borders = mesh(
    topo,
    topo.objects.countries,
    (a, b) => a !== b
  ) as unknown as GeoJSON.MultiLineString;

  // ISO 3166-1 numeric code for Bangladesh is '050' (or 50)
  const bangladesh =
    countries.features.find(
      (f) => String(f.id ?? '').padStart(3, '0') === '050'
    ) ?? null;

  return { land, borders, countries, bangladesh, detail };
}

/**
 * Loads the compact 110m TopoJSON (~105 KB) immediately for instant first paint
 * on mobile and low-CPU devices.
 */
export function loadWorldAtlasGeometry(): Promise<WorldAtlasGeometry> {
  if (cachedGeometry110) return Promise.resolve(cachedGeometry110);
  if (inflight110) return inflight110;

  inflight110 = import('world-atlas/countries-110m.json').then((mod) => {
    cachedGeometry110 = decodeTopology(mod, '110m');
    return cachedGeometry110;
  });

  return inflight110;
}

/**
 * Lazily upgrades to 50m coastline & border detail only when zoomed into a country
 * (e.g. domestic Bangladesh routes), keeping initial map load instant.
 */
export function loadDetailedWorldAtlasGeometry(): Promise<WorldAtlasGeometry | null> {
  if (cachedGeometry50) return Promise.resolve(cachedGeometry50);
  if (inflight50) return inflight50;

  inflight50 = import('world-atlas/countries-50m.json')
    .then((mod) => {
      cachedGeometry50 = decodeTopology(mod, '50m');
      return cachedGeometry50;
    })
    .catch(() => null);

  return inflight50;
}

export function getCachedWorldAtlasGeometry(): WorldAtlasGeometry | null {
  return cachedGeometry110;
}

export function getCachedDetailedWorldAtlasGeometry(): WorldAtlasGeometry | null {
  return cachedGeometry50;
}
