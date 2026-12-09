import type { GeoPermissibleObjects } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';

export interface WorldAtlasGeometry {
  land: GeoPermissibleObjects;
  borders: GeoJSON.MultiLineString;
  countries: GeoJSON.FeatureCollection;
}

let cachedGeometry: WorldAtlasGeometry | null = null;
let inflightPromise: Promise<WorldAtlasGeometry> | null = null;

/**
 * Loads and decodes the bundled world-atlas TopoJSON exactly once per browser session.
 * Uses local package bundling (zero external CDN requests) and precomputes shared
 * interior border meshes to avoid double-stroking country boundaries.
 */
export function loadWorldAtlasGeometry(): Promise<WorldAtlasGeometry> {
  if (cachedGeometry) return Promise.resolve(cachedGeometry);
  if (inflightPromise) return inflightPromise;

  inflightPromise = import('world-atlas/countries-110m.json').then((mod) => {
    const topo = (mod.default ?? mod) as unknown as Topology<{
      countries: GeometryCollection;
      land: GeometryCollection;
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

    cachedGeometry = { land, borders, countries };
    return cachedGeometry;
  });

  return inflightPromise;
}

export function getCachedWorldAtlasGeometry(): WorldAtlasGeometry | null {
  return cachedGeometry;
}
