'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { findNearestCityByCoords, getCityById, type PostalCity } from '@/lib/constants/cities';

export type LocationPermissionStatus =
  | 'idle'
  | 'detecting'
  | 'granted'
  | 'prompt'
  | 'denied'
  | 'unavailable'
  | 'insecure';

export type LocationSource = 'gps' | 'network' | 'default';

export interface PostalLocationState {
  city: PostalCity;
  status: LocationPermissionStatus;
  source: LocationSource;
  distanceKm: number | null;
  accuracyMeters: number | null;
  error: string | null;
  requestLocation: () => Promise<PostalCity | null>;
}

const GPS_CACHE_KEY = 'postal_desk_gps_city_v1';

interface CachedGpsFix {
  cityId: string;
  distanceKm: number;
  accuracyMeters: number | null;
  savedAt: number;
}

function readCachedFix(): CachedGpsFix | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(GPS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedGpsFix>;
    if (
      typeof parsed.cityId === 'string' &&
      typeof parsed.distanceKm === 'number' &&
      typeof parsed.savedAt === 'number' &&
      Date.now() - parsed.savedAt < 30 * 60 * 1000
    ) {
      return {
        cityId: parsed.cityId,
        distanceKm: parsed.distanceKm,
        accuracyMeters: typeof parsed.accuracyMeters === 'number' ? parsed.accuracyMeters : null,
        savedAt: parsed.savedAt,
      };
    }
  } catch {}
  return null;
}

function writeCachedFix(fix: CachedGpsFix): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(GPS_CACHE_KEY, JSON.stringify(fix));
  } catch {}
}

function getCurrentPositionPromise(
  options: PositionOptions
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

export function usePostalLocation(): PostalLocationState {
  const [city, setCity] = useState<PostalCity>(() => getCityById('dhaka'));
  const [status, setStatus] = useState<LocationPermissionStatus>('idle');
  const [source, setSource] = useState<LocationSource>('default');
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasGpsRef = useRef(false);
  const inFlightRef = useRef<Promise<PostalCity | null> | null>(null);

  const fetchNetworkFallback = useCallback(async () => {
    try {
      const res = await fetch('/api/location/detect', { cache: 'no-store' });
      if (!res.ok || hasGpsRef.current) return;
      const data = (await res.json()) as {
        detected?: boolean;
        cityId?: string | null;
        distanceKm?: number | null;
      };
      if (hasGpsRef.current || !data.detected || !data.cityId) return;
      const resolved = getCityById(data.cityId);
      setCity(resolved);
      setSource('network');
      setDistanceKm(typeof data.distanceKm === 'number' ? data.distanceKm : null);
    } catch {}
  }, []);

  const requestLocation = useCallback(async (): Promise<PostalCity | null> => {
    if (typeof window === 'undefined') return null;
    if (!window.isSecureContext) {
      setStatus('insecure');
      setError('Exact GPS requires HTTPS. Using approximate network location instead.');
      void fetchNetworkFallback();
      return null;
    }
    if (!('geolocation' in navigator) || !navigator.geolocation) {
      setStatus('unavailable');
      setError('Geolocation is unavailable on this device. Using approximate network location.');
      void fetchNetworkFallback();
      return null;
    }
    if (inFlightRef.current) return inFlightRef.current;

    const task = (async (): Promise<PostalCity | null> => {
      setStatus('detecting');
      setError(null);
      try {
        let pos: GeolocationPosition;
        try {
          pos = await getCurrentPositionPromise({
            enableHighAccuracy: true,
            timeout: 12_000,
            maximumAge: 60_000,
          });
        } catch (err) {
          const code = (err as GeolocationPositionError | null)?.code;
          if (code === 1) throw err;
          pos = await getCurrentPositionPromise({
            enableHighAccuracy: false,
            timeout: 10_000,
            maximumAge: 120_000,
          });
        }

        const nearest = findNearestCityByCoords(pos.coords.latitude, pos.coords.longitude);
        const accuracy = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : null;
        hasGpsRef.current = true;
        setCity(nearest.city);
        setSource('gps');
        setStatus('granted');
        setDistanceKm(nearest.distanceKm);
        setAccuracyMeters(accuracy);
        setError(null);
        writeCachedFix({
          cityId: nearest.city.id,
          distanceKm: nearest.distanceKm,
          accuracyMeters: accuracy,
          savedAt: Date.now(),
        });
        return nearest.city;
      } catch (err) {
        const code = (err as GeolocationPositionError | null)?.code;
        if (code === 1) {
          setStatus('denied');
          setError(
            'Location access is blocked. Enable Location for this site in your browser settings, then tap Retry GPS.'
          );
          if (!hasGpsRef.current) void fetchNetworkFallback();
          return null;
        }
        setStatus(hasGpsRef.current ? 'granted' : 'unavailable');
        setError(
          code === 3
            ? 'GPS request timed out. Move near a window or tap Retry GPS.'
            : 'Unable to determine your exact GPS position right now. Tap Retry GPS.'
        );
        if (!hasGpsRef.current) void fetchNetworkFallback();
        return null;
      } finally {
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = task;
    return task;
  }, [fetchNetworkFallback]);

  useEffect(() => {
    const cached = readCachedFix();
    if (cached) {
      hasGpsRef.current = true;
      setCity(getCityById(cached.cityId));
      setSource('gps');
      setStatus('granted');
      setDistanceKm(cached.distanceKm);
      setAccuracyMeters(cached.accuracyMeters);
    }

    if (typeof window === 'undefined') return;
    if (!window.isSecureContext) {
      setStatus('insecure');
      setError('Exact GPS requires HTTPS. Using approximate network location instead.');
      void fetchNetworkFallback();
      return;
    }
    if (!('geolocation' in navigator) || !navigator.geolocation) {
      setStatus('unavailable');
      setError('Geolocation is unavailable on this device. Using approximate network location.');
      void fetchNetworkFallback();
      return;
    }

    let permStatus: PermissionStatus | null = null;
    let cancelled = false;

    const init = async () => {
      try {
        if (navigator.permissions?.query) {
          permStatus = await navigator.permissions.query({ name: 'geolocation' });
          if (cancelled) return;
          permStatus.onchange = () => {
            if (permStatus?.state === 'granted') {
              void requestLocation();
            } else if (permStatus?.state === 'denied') {
              setStatus('denied');
              setError(
                'Location access is blocked. Enable Location for this site in your browser settings, then tap Retry GPS.'
              );
              if (!hasGpsRef.current) void fetchNetworkFallback();
            } else if (permStatus?.state === 'prompt') {
              setStatus('prompt');
            }
          };

          if (permStatus.state === 'granted') {
            void requestLocation();
            return;
          }
          if (permStatus.state === 'denied') {
            setStatus('denied');
            setError(
              'Location access is blocked. Enable Location for this site in your browser settings, then tap Retry GPS.'
            );
            if (!hasGpsRef.current) void fetchNetworkFallback();
            return;
          }
          setStatus('prompt');
          if (!hasGpsRef.current) void fetchNetworkFallback();
          void requestLocation();
          return;
        }
      } catch {}

      if (!hasGpsRef.current) void fetchNetworkFallback();
      void requestLocation();
    };

    void init();

    return () => {
      cancelled = true;
      if (permStatus) permStatus.onchange = null;
    };
  }, [fetchNetworkFallback, requestLocation]);

  return {
    city,
    status,
    source,
    distanceKm,
    accuracyMeters,
    error,
    requestLocation,
  };
}
