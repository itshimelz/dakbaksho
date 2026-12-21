'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { findNearestCityByCoords, getCityById, type PostalCity } from '@/lib/constants/cities';
import { detectBrowserTimezone, resolveCityIdFromTimezone } from '@/lib/location/timezone';

export type LocationPermissionStatus =
  | 'idle'
  | 'detecting'
  | 'granted'
  | 'prompt'
  | 'denied'
  | 'unavailable'
  | 'insecure';

export type LocationSource = 'gps' | 'network' | 'manual' | 'default';

export interface PostalLocationState {
  city: PostalCity;
  status: LocationPermissionStatus;
  source: LocationSource;
  distanceKm: number | null;
  accuracyMeters: number | null;
  error: string | null;
  isInAppBrowser: boolean;
  requestLocation: () => Promise<PostalCity | null>;
  setManualCity: (cityId: string) => void;
}

const GPS_CACHE_KEY = 'postal_desk_gps_city_v1';
const IN_APP_BROWSER_RE =
  /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger|Line\/|BytedanceWebview|TikTok|Snapchat|Twitter|LinkedInApp/i;

interface CachedGpsFix {
  cityId: string;
  distanceKm: number | null;
  accuracyMeters: number | null;
  savedAt: number;
  source?: 'gps' | 'manual';
}

function detectInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return IN_APP_BROWSER_RE.test(navigator.userAgent || '');
}

function readCachedFix(): CachedGpsFix | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(GPS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedGpsFix>;
    if (
      typeof parsed.cityId === 'string' &&
      typeof parsed.savedAt === 'number' &&
      Date.now() - parsed.savedAt < 30 * 60 * 1000
    ) {
      return {
        cityId: parsed.cityId,
        distanceKm: typeof parsed.distanceKm === 'number' ? parsed.distanceKm : null,
        accuracyMeters: typeof parsed.accuracyMeters === 'number' ? parsed.accuracyMeters : null,
        savedAt: parsed.savedAt,
        source: parsed.source === 'manual' ? 'manual' : 'gps',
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

function queryGeolocationPermissionWithTimeout(
  timeoutMs = 1500
): Promise<PermissionStatus | null> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((res) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(res);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(null);
        }
      });
  });
}

const IN_APP_FALLBACK_MSG =
  'In-app browser blocks GPS. Using approximate location — choose your post office below or open in Chrome/Safari for exact GPS.';
const BRAVE_FALLBACK_MSG =
  'Brave restricts automatic GPS. Using approximate location — pick your post office manually or allow Location in site settings and tap Retry GPS.';

async function detectBraveBrowser(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { brave?: { isBrave?: () => Promise<boolean> } };
  if (typeof nav.brave?.isBrave !== 'function') return false;
  try {
    return await nav.brave.isBrave();
  } catch {
    return false;
  }
}

export function usePostalLocation(): PostalLocationState {
  const [city, setCity] = useState<PostalCity>(() => getCityById('dhaka'));
  const [status, setStatus] = useState<LocationPermissionStatus>('idle');
  const [source, setSource] = useState<LocationSource>('default');
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const hasGpsRef = useRef(false);
  const manualOverrideRef = useRef(false);
  const inFlightRef = useRef<Promise<PostalCity | null> | null>(null);

  const fetchNetworkFallback = useCallback(async () => {
    const tz = detectBrowserTimezone();
    const tzFallbackCityId = resolveCityIdFromTimezone(tz);
    try {
      const qs = tz ? `?tz=${encodeURIComponent(tz)}` : '';
      const res = await fetch(`/api/location/detect${qs}`, { cache: 'no-store' });
      if (!res.ok) {
        if (tzFallbackCityId && !hasGpsRef.current && !manualOverrideRef.current) {
          setCity(getCityById(tzFallbackCityId));
          setSource('network');
          setDistanceKm(null);
        }
        return;
      }
      if (hasGpsRef.current || manualOverrideRef.current) return;
      const data = (await res.json()) as {
        detected?: boolean;
        cityId?: string | null;
        distanceKm?: number | null;
      };
      if (hasGpsRef.current || manualOverrideRef.current) return;
      const chosenCityId = data.detected && data.cityId ? data.cityId : tzFallbackCityId;
      if (!chosenCityId) return;
      const resolved = getCityById(chosenCityId);
      setCity(resolved);
      setSource('network');
      setDistanceKm(
        data.detected && typeof data.distanceKm === 'number' ? data.distanceKm : null
      );
    } catch {
      if (tzFallbackCityId && !hasGpsRef.current && !manualOverrideRef.current) {
        setCity(getCityById(tzFallbackCityId));
        setSource('network');
        setDistanceKm(null);
      }
    }
  }, []);

  const setManualCity = useCallback((cityId: string) => {
    const resolved = getCityById(cityId);
    manualOverrideRef.current = true;
    hasGpsRef.current = false;
    setCity(resolved);
    setSource('manual');
    setStatus('granted');
    setDistanceKm(null);
    setAccuracyMeters(null);
    setError(null);
    writeCachedFix({
      cityId: resolved.id,
      distanceKm: null,
      accuracyMeters: null,
      savedAt: Date.now(),
      source: 'manual',
    });
  }, []);

  const requestLocation = useCallback(async (): Promise<PostalCity | null> => {
    if (typeof window === 'undefined') return null;
    manualOverrideRef.current = false;
    const inApp = detectInAppBrowser();
    setIsInAppBrowser(inApp);

    if (!window.isSecureContext) {
      setStatus('insecure');
      setError('Exact GPS requires HTTPS. Using approximate network location instead.');
      void fetchNetworkFallback();
      return null;
    }
    if (!('geolocation' in navigator) || !navigator.geolocation) {
      setStatus('unavailable');
      setError(
        inApp
          ? IN_APP_FALLBACK_MSG
          : 'Geolocation is unavailable on this device. Using approximate network location.'
      );
      void fetchNetworkFallback();
      return null;
    }
    if (inFlightRef.current) return inFlightRef.current;

    const task = (async (): Promise<PostalCity | null> => {
      setStatus('detecting');
      setError(null);
      try {
        let pos: GeolocationPosition;
        if (inApp) {
          pos = await getCurrentPositionPromise({
            enableHighAccuracy: false,
            timeout: 5_000,
            maximumAge: 120_000,
          });
        } else {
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
        }

        const nearest = findNearestCityByCoords(pos.coords.latitude, pos.coords.longitude);
        const accuracy = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : null;
        hasGpsRef.current = true;
        manualOverrideRef.current = false;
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
          source: 'gps',
        });
        return nearest.city;
      } catch (err) {
        const code = (err as GeolocationPositionError | null)?.code;
        if (inApp) {
          setStatus(code === 1 ? 'denied' : hasGpsRef.current ? 'granted' : 'unavailable');
          setError(IN_APP_FALLBACK_MSG);
          if (!hasGpsRef.current && !manualOverrideRef.current) void fetchNetworkFallback();
          return null;
        }
        if (code === 1) {
          const isBrave = await detectBraveBrowser();
          setStatus('denied');
          setError(
            isBrave
              ? BRAVE_FALLBACK_MSG
              : 'Location access is blocked. Enable Location for this site in your browser settings, then tap Retry GPS.'
          );
          if (!hasGpsRef.current && !manualOverrideRef.current) void fetchNetworkFallback();
          return null;
        }
        const isBrave = await detectBraveBrowser();
        setStatus(hasGpsRef.current ? 'granted' : 'unavailable');
        setError(
          isBrave
            ? BRAVE_FALLBACK_MSG
            : code === 3
              ? 'GPS request timed out. Move near a window or tap Retry GPS.'
              : 'Unable to determine your exact GPS position right now. Pick manually or tap Retry GPS.'
        );
        if (!hasGpsRef.current && !manualOverrideRef.current) void fetchNetworkFallback();
        return null;
      } finally {
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = task;
    return task;
  }, [fetchNetworkFallback]);

  useEffect(() => {
    const inApp = detectInAppBrowser();
    setIsInAppBrowser(inApp);

    const cached = readCachedFix();
    if (cached) {
      if (cached.source === 'manual') {
        manualOverrideRef.current = true;
        hasGpsRef.current = false;
        setCity(getCityById(cached.cityId));
        setSource('manual');
        setStatus('granted');
        setDistanceKm(null);
        setAccuracyMeters(null);
        return;
      }
      hasGpsRef.current = true;
      setCity(getCityById(cached.cityId));
      setSource('gps');
      setStatus('granted');
      setDistanceKm(cached.distanceKm);
      setAccuracyMeters(cached.accuracyMeters);
    }

    if (typeof window === 'undefined') return;
    if (!cached) {
      void fetchNetworkFallback();
    }

    if (!window.isSecureContext) {
      setStatus('insecure');
      setError('Exact GPS requires HTTPS. Using approximate network location instead.');
      return;
    }
    if (!('geolocation' in navigator) || !navigator.geolocation) {
      setStatus('unavailable');
      setError(
        inApp
          ? IN_APP_FALLBACK_MSG
          : 'Geolocation is unavailable on this device. Using approximate network location.'
      );
      return;
    }

    if (inApp) {
      void requestLocation();
      return;
    }

    let permStatus: PermissionStatus | null = null;
    let cancelled = false;

    const init = async () => {
      permStatus = await queryGeolocationPermissionWithTimeout(1500);
      if (cancelled) return;

      if (permStatus) {
        permStatus.onchange = () => {
          if (permStatus?.state === 'granted') {
            void requestLocation();
          } else if (permStatus?.state === 'denied') {
            setStatus('denied');
            void detectBraveBrowser().then((isBrave) => {
              setError(
                isBrave
                  ? BRAVE_FALLBACK_MSG
                  : 'Location access is blocked. Enable Location for this site in your browser settings, then tap Retry GPS.'
              );
            });
            if (!hasGpsRef.current && !manualOverrideRef.current) void fetchNetworkFallback();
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
          void detectBraveBrowser().then((isBrave) => {
            setError(
              isBrave
                ? BRAVE_FALLBACK_MSG
                : 'Location access is blocked. Enable Location for this site in your browser settings, then tap Retry GPS.'
            );
          });
          if (!hasGpsRef.current && !manualOverrideRef.current) void fetchNetworkFallback();
          return;
        }
        setStatus('prompt');
        void requestLocation();
        return;
      }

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
    isInAppBrowser,
    requestLocation,
    setManualCity,
  };
}
