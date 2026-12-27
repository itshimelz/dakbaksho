'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/primitives';
import { useIsMobile } from '@/lib/hooks/useIsMobile';
import { useModalLock } from '@/lib/hooks/useModalLock';
import { useSheetDrag } from '@/lib/hooks/useSheetDrag';
import {
  hasNativeBottomSheets,
  openNativePickerSheet,
  registerNativeBackHandler,
  triggerNativeHaptic,
} from '@/lib/native-bridge';
import {
  geoEquirectangular,
  geoGraticule10,
  geoInterpolate,
  geoOrthographic,
  geoPath,
  type GeoProjection,
} from 'd3-geo';
import { getCityById, type PostalCity } from '@/lib/constants/cities';
import {
  isDestinationHidden,
  isOriginHidden,
  UNDISCLOSED_ORIGIN_SLUG,
} from '@/lib/postal/addressing';
import {
  computeTransitProgress,
  formatDurationMinutes,
  formatDurationMs,
  formatLatLng,
  haversineKm,
} from '@/lib/postal/transit';
import {
  ATLAS_ZOOM_LIMITS,
  buildHistoricalTransitLog,
  clamp,
  clamp2DLatitude,
  computeCameraTarget,
  computeCarrierBearingRad,
  computeScalebar,
  findNearestProjectedCity,
  getVisibleCitiesForZoom,
  isDomesticBangladeshRoute,
  isOrthographicVisible,
  normalizeLon,
  resolveRouteEndpoints,
  sampleGreatCircleRoute,
  shortCityName,
  shortestLonDelta,
  type AtlasDim,
  type AtlasFocus,
  type AtlasScale,
} from '@/lib/atlas/atlas-engine';
import {
  BENGAL_RIVERS_GEO,
  getCachedDetailedWorldAtlasGeometry,
  getCachedWorldAtlasGeometry,
  loadDetailedWorldAtlasGeometry,
  loadWorldAtlasGeometry,
  type WorldAtlasGeometry,
} from '@/lib/atlas/world-data';
import { ChevronDownIcon, ChevronUpIcon } from '@/components/icons/PostalIcons';
import type { CarrierMode, LetterRecord } from '@/types/postal';

interface AtlasOption {
  id: string;
  label: string;
  region: string;
}

interface ProjectedCity {
  city: PostalCity;
  x: number;
  y: number;
}

interface TooltipState {
  city: PostalCity;
  x: number;
  y: number;
  distFromOriginKm: number;
  role: 'origin' | 'destination' | 'hub';
}

const GRATICULE = geoGraticule10();
const EQUATOR_LINE: GeoJSON.LineString = {
  type: 'LineString',
  coordinates: Array.from({ length: 73 }, (_, i) => [-180 + i * 5, 0]),
};

function AtlasRouteDropdown({
  routeId,
  options,
  onChange,
}: {
  routeId: string;
  options: AtlasOption[];
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const current = options.find((o) => o.id === routeId) || options[0];
  const close = useCallback(() => setOpen(false), []);
  const { dragHandlers, dragStyle } = useSheetDrag(open && isMobile, close);

  useModalLock(open && isMobile);

  useEffect(() => {
    if (!open) return;
    if (isMobile) triggerNativeHaptic('tap');
    const unregisterBack = registerNativeBackHandler(() => {
      close();
      return true;
    });
    const onPointer = (e: MouseEvent) => {
      if (isMobile) return;
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      unregisterBack();
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, isMobile, close]);

  const dropdownList = (
    <ul className="dropdown-list" role="listbox">
      {options.map((o) => (
        <li
          key={o.id}
          role="option"
          aria-selected={o.id === routeId}
          className={`dropdown-item${o.id === routeId ? ' selected' : ''}`}
          onClick={() => {
            onChange(o.id);
            close();
          }}
        >
          <span>{o.label}</span>
          <span className="dropdown-item-region">{o.region}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="custom-dropdown atlas-route-select" id="atlasRouteDropdown" ref={rootRef}>
      <button
        type="button"
        className={`dropdown-trigger${open ? ' open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Atlas route"
        onClick={() => {
          if (isMobile && hasNativeBottomSheets()) {
            void openNativePickerSheet({
              title: 'Atlas Route',
              selectedId: routeId,
              searchable: options.length > 6,
              options: options.map((o) => ({
                id: o.id,
                label: o.label,
                subtitle: o.region,
              })),
            }).then((picked) => {
              if (picked) onChange(picked);
            });
            return;
          }
          setOpen((o) => !o);
        }}
      >
        <span className="dropdown-trigger-text">{current?.label || 'Select Route'}</span>
        <ChevronDownIcon className="dropdown-caret btn-svg-ico btn-ico-xs" />
      </button>
      {open &&
        (isMobile && typeof document !== 'undefined' ? (
          createPortal(
            <>
              <div
                className="mobile-sheet-backdrop visible"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  close();
                }}
              />
              <div
                className="popover-panel open mobile-fixed"
                role="dialog"
                aria-label="Select route"
                style={dragStyle}
              >
                <div className="popover-header" {...dragHandlers}>
                  <span className="popover-title">Atlas Route</span>
                  <Button variant="ghost" size="sm" className="popover-close" onClick={close}>
                    Done
                  </Button>
                </div>
                {dropdownList}
              </div>
            </>,
            document.body
          )
        ) : (
          <div className="dropdown-menu open">{dropdownList}</div>
        ))}
    </div>
  );
}

function drawCarrierMedallion(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bearingRad: number,
  carrier: CarrierMode,
  pulsePhase: number
) {
  const pulseR = 11 + pulsePhase * 11;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, pulseR, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(134, 32, 29, ${(1 - pulsePhase) * 0.55})`;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
  ctx.fillStyle = '#86201D';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#F6EFE0';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 12.2, 0, Math.PI * 2);
  ctx.strokeStyle = '#211914';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.save();
  ctx.rotate(bearingRad);
  ctx.beginPath();
  ctx.moveTo(16.5, 0);
  ctx.lineTo(11.5, -3.4);
  ctx.lineTo(11.5, 3.4);
  ctx.closePath();
  ctx.fillStyle = '#211914';
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#F6EFE0';
  ctx.fillStyle = '#F6EFE0';
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (carrier === 'Ocean Mail Steamer') {
    ctx.beginPath();
    ctx.moveTo(-5.5, 1.5);
    ctx.lineTo(5.5, 1.5);
    ctx.lineTo(3.8, 4.5);
    ctx.lineTo(-4, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-1.5, 1.5);
    ctx.lineTo(-1.5, -3.5);
    ctx.lineTo(1.5, -3.5);
    ctx.lineTo(1.5, 1.5);
    ctx.stroke();
  } else if (carrier === 'Steam Railway Post') {
    ctx.fillRect(-4.8, -1.8, 9.6, 4.2);
    ctx.fillRect(1.2, -4.6, 2.2, 3);
    ctx.beginPath();
    ctx.arc(-2.5, 3.6, 1.6, 0, Math.PI * 2);
    ctx.arc(2.5, 3.6, 1.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (carrier === 'Horse Mail Coach') {
    ctx.beginPath();
    ctx.arc(0, 0.5, 4.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-5.5, -2.8);
    ctx.lineTo(5.5, -2.8);
    ctx.stroke();
  } else {
    ctx.strokeRect(-4.8, -3.2, 9.6, 6.4);
    ctx.beginPath();
    ctx.moveTo(-4.8, -3.2);
    ctx.lineTo(0, 0.6);
    ctx.lineTo(4.8, -3.2);
    ctx.stroke();
  }

  ctx.restore();
}

export const RouteAtlasCanvas = React.memo(function RouteAtlasCanvas({
  letters,
  draftRoute,
  selectedLetterId,
  eraMs,
  gaslampEnabled = false,
  onSelectLetter,
}: {
  letters: LetterRecord[];
  draftRoute?: { senderCity: string; recipientCity: string; carrier?: CarrierMode; distanceKm?: number } | null;
  selectedLetterId?: string | null;
  eraMs?: number;
  gaslampEnabled?: boolean;
  onSelectLetter?: (id: string) => void;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const baseCacheKeyRef = useRef<string>('');

  const coordsDomRef = useRef<HTMLDivElement | null>(null);
  const progressDomRef = useRef<HTMLDivElement | null>(null);
  const scrubberDomRef = useRef<HTMLInputElement | null>(null);
  const scrubberPctDomRef = useRef<HTMLSpanElement | null>(null);
  const scalebarRuleDomRef = useRef<HTMLSpanElement | null>(null);
  const scalebarLabelDomRef = useRef<HTMLSpanElement | null>(null);
  const zoomLabelDomRef = useRef<HTMLSpanElement | null>(null);

  const [dim, setDim] = useState<AtlasDim>('2d');
  const [scale, setScale] = useState<AtlasScale>('world');
  const [focus, setFocus] = useState<AtlasFocus>('route');
  const [playing, setPlaying] = useState(false);
  const [live, setLive] = useState(() => {
    const now = eraMs ?? Date.now();
    return letters.some((l) => l.arrivesAtMs > now && !isOriginHidden(l) && !isDestinationHidden(l));
  });
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [routeId, setRouteId] = useState<string>(() => {
    if (selectedLetterId) {
      const sel = letters.find((l) => l.id === selectedLetterId);
      if (sel && (isOriginHidden(sel) || isDestinationHidden(sel))) return 'atlas_overview';
      return selectedLetterId;
    }
    const now = eraMs ?? Date.now();
    const visibleLetters = letters.filter((l) => !isOriginHidden(l) && !isDestinationHidden(l));
    if (visibleLetters.some((l) => l.arrivesAtMs > now)) return 'all_in_transit';
    if (visibleLetters[0]?.id) return visibleLetters[0].id;
    if (
      draftRoute &&
      draftRoute.senderCity !== UNDISCLOSED_ORIGIN_SLUG &&
      draftRoute.recipientCity !== UNDISCLOSED_ORIGIN_SLUG &&
      draftRoute.senderCity !== draftRoute.recipientCity
    ) {
      return 'desk_draft';
    }
    return 'atlas_overview';
  });
  const [geoReady, setGeoReady] = useState<boolean>(() => Boolean(getCachedWorldAtlasGeometry()));
  const [status, setStatus] = useState<string>(() =>
    getCachedWorldAtlasGeometry() ? '1886 Cartographic Atlas Ready' : 'Engraving 1886 Cartographic Plate...'
  );
  const [milestoneStage, setMilestoneStage] = useState<number>(0);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const geoRef = useRef<WorldAtlasGeometry | null>(getCachedWorldAtlasGeometry());
  const geo50Ref = useRef<WorldAtlasGeometry | null>(getCachedDetailedWorldAtlasGeometry());
  const projectedRouteRef = useRef<([number, number] | null)[]>([]);
  const lowPowerRef = useRef<boolean>(false);
  const reducedMotionRef = useRef<boolean>(false);
  const detailedRequestedRef = useRef<boolean>(Boolean(getCachedDetailedWorldAtlasGeometry()));
  const progressRef = useRef<number>(0);
  const lastReportedPctRef = useRef<number>(-1);
  const lastMilestoneRef = useRef<number>(-1);
  const lastZoomLabelRef = useRef<string>('1.0×');
  const pulseRef = useRef<number>(0);
  const hoveredCityIdRef = useRef<string | null>(null);
  const projectedCitiesRef = useRef<ProjectedCity[]>([]);
  const stageSizeRef = useRef<{ w: number; h: number }>({ w: 800, h: 460 });

  const cameraRef = useRef<{
    lon: number;
    lat: number;
    zoom: number;
    velLon: number;
    velLat: number;
    tween: {
      startMs: number;
      durationMs: number;
      fromLon: number;
      fromLat: number;
      fromZoom: number;
      toLon: number;
      toLat: number;
      toZoom: number;
    } | null;
  }>({
    lon: 45,
    lat: 34,
    zoom: 1.35,
    velLon: 0,
    velLat: 0,
    tween: null,
  });

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
    pointers: Map<number, { x: number; y: number }>;
    pinchStartDist: number;
    pinchStartZoom: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    pointers: new Map(),
    pinchStartDist: 0,
    pinchStartZoom: 1,
  });

  const dirtyRef = useRef<boolean>(true);
  const rafRef = useRef<number>(0);
  const scheduleRenderRef = useRef<() => void>(() => {});

  const safeDraftRoute = useMemo(
    () =>
      draftRoute &&
      draftRoute.senderCity !== UNDISCLOSED_ORIGIN_SLUG &&
      draftRoute.recipientCity !== UNDISCLOSED_ORIGIN_SLUG
        ? draftRoute
        : null,
    [draftRoute]
  );

  useEffect(() => {
    if (!selectedLetterId) return;
    if (
      selectedLetterId === 'desk_draft' ||
      selectedLetterId === 'all_in_transit' ||
      selectedLetterId === 'atlas_overview'
    ) {
      setRouteId(selectedLetterId);
      return;
    }
    const found = letters.find((l) => l.id === selectedLetterId);
    if (found && (isOriginHidden(found) || isDestinationHidden(found))) {
      setRouteId('atlas_overview');
      return;
    }
    setRouteId(selectedLetterId);
  }, [selectedLetterId, letters]);

  const hiddenInTransitCount = useMemo(() => {
    const now = eraMs ?? Date.now();
    return letters.filter(
      (l) =>
        l.arrivesAtMs > now &&
        !l.quarantined &&
        l.deliveryState !== 'RECALLED' &&
        l.deliveryState !== 'QUARANTINED' &&
        (isOriginHidden(l) || isDestinationHidden(l))
    ).length;
  }, [letters, eraMs]);

  const inTransitItems = useMemo(() => {
    const now = eraMs ?? Date.now();
    return letters
      .filter((l) => l.arrivesAtMs > now && !isOriginHidden(l) && !isDestinationHidden(l))
      .map((l) => {
        const from = getCityById(l.senderCity);
        const to = getCityById(l.recipientCity);
        return {
          letter: l,
          from,
          to,
          sampledPts: sampleGreatCircleRoute(from, to, 64),
          interpolator: geoInterpolate([from.lng, from.lat], [to.lng, to.lat]),
        };
      });
  }, [letters, eraMs]);

  const isAllInTransit = routeId === 'all_in_transit' && inTransitItems.length > 0;

  const activeLetter = useMemo(() => {
    if (routeId === 'desk_draft' || routeId === 'all_in_transit' || routeId === 'atlas_overview') {
      return null;
    }
    const found = letters.find((l) => l.id === routeId) || null;
    return found && !isOriginHidden(found) && !isDestinationHidden(found) ? found : null;
  }, [letters, routeId]);

  const endpoints = useMemo(
    () =>
      resolveRouteEndpoints(
        activeLetter || (isAllInTransit ? inTransitItems[0]?.letter || null : null),
        safeDraftRoute
      ),
    [activeLetter, isAllInTransit, inTransitItems, safeDraftRoute]
  );

  const hasActiveRoute =
    isAllInTransit ||
    Boolean(activeLetter) ||
    (routeId === 'desk_draft' && endpoints.from.id !== endpoints.to.id);

  const sampledRoute = useMemo(
    () => sampleGreatCircleRoute(endpoints.from, endpoints.to, 96),
    [endpoints.from, endpoints.to]
  );

  const routeInterpolator = useMemo(
    () =>
      geoInterpolate(
        [endpoints.from.lng, endpoints.from.lat],
        [endpoints.to.lng, endpoints.to.lat]
      ),
    [endpoints.from, endpoints.to]
  );

  const stateRef = useRef({
    dim,
    scale,
    focus,
    playing,
    live,
    endpoints,
    sampledRoute,
    routeInterpolator,
    activeLetter,
    inTransitItems,
    isAllInTransit,
    hasActiveRoute,
    eraMs,
    gaslampEnabled,
  });
  stateRef.current = {
    dim,
    scale,
    focus,
    playing,
    live,
    endpoints,
    sampledRoute,
    routeInterpolator,
    activeLetter,
    inTransitItems,
    isAllInTransit,
    hasActiveRoute,
    eraMs,
    gaslampEnabled,
  };

  useEffect(() => {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const cores = nav.hardwareConcurrency ?? 4;
    const mem = nav.deviceMemory ?? 4;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    reducedMotionRef.current = reduced;
    lowPowerRef.current = reduced || cores <= 4 || mem <= 4 || window.innerWidth <= 768;
  }, []);

  const ensureDetailedGeometry = useCallback(() => {
    if (detailedRequestedRef.current || geo50Ref.current) return;
    detailedRequestedRef.current = true;
    loadDetailedWorldAtlasGeometry().then((geo50) => {
      if (!geo50) return;
      geo50Ref.current = geo50;
      baseCacheKeyRef.current = '';
      dirtyRef.current = true;
      scheduleRenderRef.current();
    });
  }, []);

  useEffect(() => {
    if (geoRef.current) return;
    let alive = true;
    loadWorldAtlasGeometry()
      .then((geo) => {
        if (!alive) return;
        geoRef.current = geo;
        baseCacheKeyRef.current = '';
        setGeoReady(true);
        setStatus('1886 Cartographic Atlas Ready');
        dirtyRef.current = true;
        scheduleRenderRef.current();
      })
      .catch(() => {
        if (!alive) return;
        setStatus('Atlas coastline unavailable — plotting postal hubs');
      });
    return () => {
      alive = false;
    };
  }, []);

  const tweenCameraTo = useCallback((target: { lon: number; lat: number; zoom: number }, durationMs = 420) => {
    const cam = cameraRef.current;
    cam.velLon = 0;
    cam.velLat = 0;
    cam.tween = {
      startMs: performance.now(),
      durationMs,
      fromLon: cam.lon,
      fromLat: cam.lat,
      fromZoom: cam.zoom,
      toLon: normalizeLon(target.lon),
      toLat: clamp(target.lat, -78, 78),
      toZoom: target.zoom,
    };
    dirtyRef.current = true;
    scheduleRenderRef.current();
  }, []);

  useEffect(() => {
    const target = computeCameraTarget(endpoints, dim, scale, focus);
    if (isDomesticBangladeshRoute(endpoints) || target.zoom >= 4.8) {
      ensureDetailedGeometry();
    }
    tweenCameraTo(target, reducedMotionRef.current ? 1 : 420);
  }, [endpoints, dim, scale, focus, tweenCameraTo, ensureDetailedGeometry]);

  useEffect(() => {
    baseCacheKeyRef.current = '';
    dirtyRef.current = true;
    scheduleRenderRef.current();
  }, [gaslampEnabled, playing, live, geoReady]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const updateSize = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width));
      const h = Math.max(260, Math.round(rect.height));
      if (stageSizeRef.current.w !== w || stageSizeRef.current.h !== h) {
        stageSizeRef.current = { w, h };
        baseCacheKeyRef.current = '';
        dirtyRef.current = true;
        scheduleRenderRef.current();
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  const buildProjection = useCallback(
    (w: number, h: number, currentDim: AtlasDim, fastPrecision = false): { proj: GeoProjection; projScale: number; centerLat: number } => {
      const cam = cameraRef.current;
      if (currentDim === '3d') {
        const projScale = Math.min(w, h) * 0.43 * cam.zoom;
        const proj = geoOrthographic()
          .scale(projScale)
          .translate([w / 2, h / 2])
          .rotate([-cam.lon, -cam.lat, 0])
          .clipAngle(90)
          .precision(fastPrecision ? 1.5 : cam.zoom >= 14 ? 0.15 : 0.35);
        return { proj, projScale, centerLat: cam.lat };
      }
      const baseScale = w / (2 * Math.PI);
      const projScale = baseScale * cam.zoom;
      const centerLat = clamp2DLatitude(cam.lat, h, projScale, 84);
      const proj = geoEquirectangular()
        .scale(projScale)
        .translate([w / 2, h / 2])
        .rotate([-cam.lon, 0, 0])
        .center([0, centerLat])
        .clipExtent([[-36, -36], [w + 36, h + 36]])
        .precision(fastPrecision ? 1.6 : cam.zoom >= 35 ? 0.15 : 0.35);
      return { proj, projScale, centerLat };
    },
    []
  );

  useEffect(() => {
    let lastFrameTime = performance.now();
    let lastPlaybackDraw = 0;
    let hidden = typeof document !== 'undefined' ? document.hidden : false;

    const projectVisibleWith = (
      proj: GeoProjection,
      currentDim: AtlasDim,
      lon: number,
      lat: number
    ): [number, number] | null => {
      const cam = cameraRef.current;
      if (currentDim === '3d' && !isOrthographicVisible(lon, lat, cam.lon, cam.lat)) {
        return null;
      }
      return proj([lon, lat]);
    };

    const renderBaseLayer = (
      w: number,
      h: number,
      dpr: number,
      proj: GeoProjection,
      currentDim: AtlasDim,
      gaslamp: boolean,
      fastPrecision: boolean
    ): HTMLCanvasElement => {
      let off = offscreenRef.current;
      if (!off) {
        off = document.createElement('canvas');
        offscreenRef.current = off;
      }
      const s = stateRef.current;
      const cam = cameraRef.current;
      const detailZoomThreshold = currentDim === '3d' ? 2.8 : 4.8;
      if (!fastPrecision && cam.zoom >= detailZoomThreshold) {
        ensureDetailedGeometry();
      }
      const useDetailed = !fastPrecision && cam.zoom >= detailZoomThreshold && Boolean(geo50Ref.current);
      const geo = useDetailed ? geo50Ref.current : geoRef.current;
      const detailTag = geo ? geo.detail : 'none';
      const routeKey = `${s.endpoints.from.id}>${s.endpoints.to.id}`;
      const cacheKey = `${currentDim}|${w}|${h}|${dpr}|${cam.lon.toFixed(4)}|${cam.lat.toFixed(4)}|${cam.zoom.toFixed(4)}|${gaslamp ? 1 : 0}|${detailTag}|${fastPrecision ? 1 : 0}|${routeKey}`;
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (baseCacheKeyRef.current === cacheKey && off.width === targetW && off.height === targetH) {
        return off;
      }

      baseCacheKeyRef.current = cacheKey;
      if (off.width !== targetW || off.height !== targetH) {
        off.width = targetW;
        off.height = targetH;
      }

      const octx = off.getContext('2d', { alpha: false });
      if (!octx) return off;
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const oceanColor = gaslamp ? '#D0BC96' : '#E3D4B7';
      const deepBackdrop = gaslamp ? '#C4AE86' : '#D8C7A6';
      const landColor = gaslamp ? '#E9DCC2' : '#F6EFE0';
      const borderColor = gaslamp ? '#7E6C57' : '#8A7863';
      const coastColor = '#3A2D24';
      const graticuleColor = 'rgba(75, 59, 46, 0.18)';

      const path = geoPath(proj, octx);

      if (currentDim === '3d') {
        octx.fillStyle = deepBackdrop;
        octx.fillRect(0, 0, w, h);

        octx.strokeStyle = 'rgba(58, 45, 36, 0.08)';
        octx.lineWidth = 1;
        octx.beginPath();
        for (let gx = 24; gx < w; gx += 32) {
          octx.moveTo(gx, 0);
          octx.lineTo(gx, h);
        }
        for (let gy = 24; gy < h; gy += 32) {
          octx.moveTo(0, gy);
          octx.lineTo(w, gy);
        }
        octx.stroke();

        octx.beginPath();
        path({ type: 'Sphere' });
        octx.fillStyle = oceanColor;
        octx.fill();

        octx.beginPath();
        path(GRATICULE);
        octx.strokeStyle = graticuleColor;
        octx.lineWidth = 0.7;
        octx.stroke();

        octx.save();
        octx.setLineDash([4, 4]);
        octx.beginPath();
        path(EQUATOR_LINE);
        octx.strokeStyle = 'rgba(134, 32, 29, 0.25)';
        octx.lineWidth = 0.9;
        octx.stroke();
        octx.restore();

        if (geo) {
          octx.beginPath();
          path(geo.land);
          octx.fillStyle = landColor;
          octx.fill();

          if (geo.bangladesh && cam.zoom >= 2.8) {
            octx.beginPath();
            path(geo.bangladesh);
            octx.fillStyle = gaslamp ? 'rgba(186, 152, 92, 0.28)' : 'rgba(198, 168, 108, 0.24)';
            octx.fill();
          }

          if (cam.zoom >= 5.0) {
            octx.save();
            octx.beginPath();
            path(BENGAL_RIVERS_GEO);
            octx.strokeStyle = gaslamp ? 'rgba(48, 84, 108, 0.36)' : 'rgba(46, 88, 118, 0.34)';
            octx.lineWidth = cam.zoom >= 12 ? 1.35 : 1.0;
            octx.lineCap = 'round';
            octx.lineJoin = 'round';
            octx.stroke();
            octx.restore();
          }

          octx.beginPath();
          path(geo.borders);
          octx.strokeStyle = borderColor;
          octx.lineWidth = cam.zoom >= 8 ? 0.85 : 0.55;
          octx.stroke();

          if (geo.bangladesh && cam.zoom >= 2.8) {
            octx.beginPath();
            path(geo.bangladesh);
            octx.strokeStyle = 'rgba(134, 32, 29, 0.55)';
            octx.lineWidth = cam.zoom >= 8 ? 1.3 : 0.95;
            octx.stroke();
          }

          octx.beginPath();
          path(geo.land);
          octx.strokeStyle = coastColor;
          octx.lineWidth = 0.9;
          octx.stroke();
        }

        octx.beginPath();
        path({ type: 'Sphere' });
        octx.strokeStyle = '#211914';
        octx.lineWidth = 1.6;
        octx.stroke();
      } else {
        octx.fillStyle = oceanColor;
        octx.fillRect(0, 0, w, h);

        octx.beginPath();
        path(GRATICULE);
        octx.strokeStyle = graticuleColor;
        octx.lineWidth = 0.7;
        octx.stroke();

        octx.save();
        octx.setLineDash([4, 4]);
        octx.beginPath();
        path(EQUATOR_LINE);
        octx.strokeStyle = 'rgba(134, 32, 29, 0.24)';
        octx.lineWidth = 0.9;
        octx.stroke();
        octx.restore();

        if (geo) {
          octx.beginPath();
          path(geo.land);
          octx.fillStyle = landColor;
          octx.fill();

          if (geo.bangladesh && cam.zoom >= 4.2) {
            octx.beginPath();
            path(geo.bangladesh);
            octx.fillStyle = gaslamp ? 'rgba(186, 152, 92, 0.28)' : 'rgba(198, 168, 108, 0.24)';
            octx.fill();
          }

          if (cam.zoom >= 7.5) {
            octx.save();
            octx.beginPath();
            path(BENGAL_RIVERS_GEO);
            octx.strokeStyle = gaslamp ? 'rgba(48, 84, 108, 0.36)' : 'rgba(46, 88, 118, 0.34)';
            octx.lineWidth = cam.zoom >= 16 ? 1.35 : 1.0;
            octx.lineCap = 'round';
            octx.lineJoin = 'round';
            octx.stroke();
            octx.restore();
          }

          octx.beginPath();
          path(geo.borders);
          octx.strokeStyle = borderColor;
          octx.lineWidth = cam.zoom >= 10 ? 0.9 : 0.6;
          octx.stroke();

          if (geo.bangladesh && cam.zoom >= 4.2) {
            octx.beginPath();
            path(geo.bangladesh);
            octx.strokeStyle = 'rgba(134, 32, 29, 0.55)';
            octx.lineWidth = cam.zoom >= 12 ? 1.35 : 1.0;
            octx.stroke();
          }

          octx.beginPath();
          path(geo.land);
          octx.strokeStyle = coastColor;
          octx.lineWidth = 0.95;
          octx.stroke();
        }
      }

      if (s.hasActiveRoute && !s.isAllInTransit) {
        const routePts = s.sampledRoute;
        const cachedPts: ([number, number] | null)[] = Array.from({ length: routePts.length });
        octx.save();
        octx.beginPath();
        octx.setLineDash([5, 5]);
        let penDown = false;
        let prevX = 0;
        for (let i = 0; i < routePts.length; i++) {
          const rp = routePts[i];
          const p = projectVisibleWith(proj, currentDim, rp.lon, rp.lat);
          cachedPts[i] = p ? [p[0], p[1]] : null;
          if (!p) {
            penDown = false;
            continue;
          }
          if (penDown && Math.abs(p[0] - prevX) > w * 0.45) {
            penDown = false;
          }
          if (!penDown) {
            octx.moveTo(p[0], p[1]);
            penDown = true;
          } else {
            octx.lineTo(p[0], p[1]);
          }
          prevX = p[0];
        }
        projectedRouteRef.current = cachedPts;
        octx.strokeStyle = 'rgba(33, 25, 20, 0.58)';
        octx.lineWidth = 1.6;
        octx.lineCap = 'round';
        octx.stroke();
        octx.restore();
      } else {
        projectedRouteRef.current = [];
      }

      const visibleCities = getVisibleCitiesForZoom(currentDim, cam.zoom, s.endpoints.from.id, s.endpoints.to.id);
      const projectedList: ProjectedCity[] = [];
      const placedLabels: { x: number; y: number; w: number; h: number }[] = [];

      const reserveLabel = (lx: number, ly: number, text: string, fontSize: number): boolean => {
        const approxW = text.length * (fontSize * 0.58) + 8;
        const approxH = fontSize + 4;
        for (let i = 0; i < placedLabels.length; i++) {
          const b = placedLabels[i];
          if (lx < b.x + b.w && lx + approxW > b.x && ly - approxH < b.y && ly > b.y - b.h) {
            return false;
          }
        }
        placedLabels.push({ x: lx, y: ly, w: approxW, h: approxH });
        return true;
      };

      for (let i = 0; i < visibleCities.length; i++) {
        const city = visibleCities[i];
        const p = projectVisibleWith(proj, currentDim, city.lng, city.lat);
        if (!p || p[0] < -20 || p[0] > w + 20 || p[1] < -20 || p[1] > h + 20) continue;
        projectedList.push({ city, x: p[0], y: p[1] });
        if (city.id === s.endpoints.from.id || city.id === s.endpoints.to.id) continue;

        const isUpazila = city.tier === 'upazila';
        const r = city.hub ? 3 : isUpazila ? 1.7 : 2.1;
        octx.beginPath();
        octx.arc(p[0], p[1], r + 1.3, 0, Math.PI * 2);
        octx.fillStyle = 'rgba(246, 239, 224, 0.85)';
        octx.fill();

        octx.beginPath();
        octx.arc(p[0], p[1], r, 0, Math.PI * 2);
        octx.fillStyle = city.hub ? '#211914' : isUpazila ? '#7B5E4B' : '#534438';
        octx.fill();

        const showDistrictLabel =
          !city.hub &&
          !isUpazila &&
          ((currentDim === '2d' && cam.zoom >= 10.5) || (currentDim === '3d' && cam.zoom >= 5.5));
        const showUpazilaLabel =
          isUpazila &&
          ((currentDim === '2d' && cam.zoom >= 24) || (currentDim === '3d' && cam.zoom >= 11));

        if ((city.hub && cam.zoom >= 1.15) || showDistrictLabel || showUpazilaLabel) {
          const label = shortCityName(city);
          const fontSize = city.hub ? 9.5 : isUpazila ? 8 : 8.5;
          const lx = p[0] + 6;
          const ly = p[1] + 3;
          if (reserveLabel(lx, ly, label, fontSize)) {
            octx.font = `500 ${fontSize}px Georgia, serif`;
            octx.fillStyle = 'rgba(246, 239, 224, 0.86)';
            octx.fillText(label, lx + 0.8, ly + 0.8);
            octx.fillStyle = isUpazila ? '#5A4638' : '#3A2D24';
            octx.fillText(label, lx, ly);
          }
        }
      }
      projectedCitiesRef.current = projectedList;

      const fromPt = projectVisibleWith(proj, currentDim, s.endpoints.from.lng, s.endpoints.from.lat);
      const toPt = projectVisibleWith(proj, currentDim, s.endpoints.to.lng, s.endpoints.to.lat);
      const pinsClose =
        Boolean(fromPt && toPt) &&
        Math.hypot(fromPt![0] - toPt![0], fromPt![1] - toPt![1]) < 140;

      const drawEndpointPin = (
        city: PostalCity,
        role: 'origin' | 'destination',
        p: [number, number] | null
      ) => {
        if (!p) return;
        const color = role === 'origin' ? '#20364F' : '#86201D';
        const tag = `${shortCityName(city)} · ${city.postCode}`;

        octx.beginPath();
        octx.arc(p[0], p[1], 7.5, 0, Math.PI * 2);
        octx.fillStyle = '#F6EFE0';
        octx.fill();
        octx.strokeStyle = color;
        octx.lineWidth = 2;
        octx.stroke();

        octx.beginPath();
        octx.arc(p[0], p[1], 3.3, 0, Math.PI * 2);
        octx.fillStyle = color;
        octx.fill();

        octx.font = '700 10.5px "Courier New", monospace';
        const tw = octx.measureText(tag).width;
        const boxW = tw + 12;
        const boxH = 18;
        let bx = clamp(p[0] - boxW / 2, 10, w - boxW - 10);
        let by = p[1] < 44 ? p[1] + 12 : p[1] - 28;
        if (pinsClose) {
          by = role === 'origin' ? Math.max(10, p[1] - 30) : Math.min(h - boxH - 10, p[1] + 12);
          bx = clamp(
            role === 'origin' ? p[0] - boxW * 0.65 : p[0] - boxW * 0.35,
            10,
            w - boxW - 10
          );
        }

        octx.fillStyle = 'rgba(246, 239, 224, 0.96)';
        octx.fillRect(bx, by, boxW, boxH);
        octx.strokeStyle = color;
        octx.lineWidth = 1.2;
        octx.strokeRect(bx, by, boxW, boxH);

        octx.fillStyle = '#211914';
        octx.fillText(tag, bx + 6, by + 12.5);
      };

      drawEndpointPin(s.endpoints.from, 'origin', fromPt);
      drawEndpointPin(s.endpoints.to, 'destination', toPt);

      octx.strokeStyle = 'rgba(33, 25, 20, 0.35)';
      octx.lineWidth = 1;
      octx.strokeRect(5.5, 5.5, w - 11, h - 11);

      return off;
    };

    const syncDomTelemetry = (t: number, projScale: number, centerLat: number) => {
      const s = stateRef.current;
      const clampedT = clamp(t, 0, 1);
      const pct =
        s.live && s.activeLetter
          ? computeTransitProgress(
              s.activeLetter.sentAtMs,
              s.activeLetter.arrivesAtMs,
              s.eraMs ?? Date.now()
            ).percent
          : Math.round(clampedT * 100);
      const cam = cameraRef.current;

      const bar = computeScalebar(projScale, centerLat, s.dim, 88);
      if (scalebarRuleDomRef.current) {
        scalebarRuleDomRef.current.style.width = `${bar.widthPx}px`;
      }
      if (scalebarLabelDomRef.current && scalebarLabelDomRef.current.textContent !== bar.label) {
        scalebarLabelDomRef.current.textContent = bar.label;
      }

      const nextZoomLabel = cam.zoom >= 100 ? `${Math.round(cam.zoom)}×` : `${cam.zoom.toFixed(1)}×`;
      if (lastZoomLabelRef.current !== nextZoomLabel) {
        lastZoomLabelRef.current = nextZoomLabel;
        if (zoomLabelDomRef.current) {
          zoomLabelDomRef.current.textContent = nextZoomLabel;
        }
      }

      if (lastReportedPctRef.current !== pct) {
        lastReportedPctRef.current = pct;
        const [lon, lat] = s.routeInterpolator(clamp(t, 0, 1));
        if (coordsDomRef.current) {
          coordsDomRef.current.textContent = formatLatLng(lon, lat);
        }
        if (progressDomRef.current) {
          const durationLabel = s.activeLetter
            ? formatDurationMs(s.activeLetter.arrivesAtMs - s.activeLetter.sentAtMs)
            : s.endpoints.totalHours
              ? formatDurationMinutes(s.endpoints.totalMinutes)
              : '';
          const suffix = durationLabel ? ` · ${durationLabel}` : '';
          progressDomRef.current.textContent = `${pct}%${suffix}`;
        }
        if (scrubberDomRef.current) {
          scrubberDomRef.current.value = String(pct);
        }
        if (scrubberPctDomRef.current) {
          scrubberPctDomRef.current.textContent = `${pct}%`;
        }

        const stage = pct >= 100 ? 3 : pct >= 62 ? 2 : pct >= 25 ? 1 : 0;
        if (lastMilestoneRef.current !== stage) {
          lastMilestoneRef.current = stage;
          setMilestoneStage(stage);
        }
      }
    };

    const drawFrame = (now: number) => {
      rafRef.current = 0;
      if (hidden) return;

      const s = stateRef.current;
      const cam = cameraRef.current;
      const isInteracting =
        Boolean(cam.tween) ||
        dragRef.current.active ||
        Math.abs(cam.velLon) > 0.02 ||
        Math.abs(cam.velLat) > 0.02;

      const frameBudgetMs = s.live
        ? lowPowerRef.current
          ? 90
          : 50
        : lowPowerRef.current
          ? 42
          : 32;
      if (!isInteracting && !dirtyRef.current && now - lastPlaybackDraw < frameBudgetMs) {
        if (s.playing || s.live) {
          rafRef.current = requestAnimationFrame(drawFrame);
        }
        return;
      }
      lastPlaybackDraw = now;

      const dt = Math.min(0.06, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;

      let needsNextFrame = false;

      if (cam.tween) {
        const elapsed = now - cam.tween.startMs;
        const u = clamp(elapsed / cam.tween.durationMs, 0, 1);
        const eased = 1 - Math.pow(1 - u, 3);
        const dLon = shortestLonDelta(cam.tween.fromLon, cam.tween.toLon);
        cam.lon = normalizeLon(cam.tween.fromLon + dLon * eased);
        cam.lat = cam.tween.fromLat + (cam.tween.toLat - cam.tween.fromLat) * eased;
        cam.zoom = cam.tween.fromZoom + (cam.tween.toZoom - cam.tween.fromZoom) * eased;
        if (u >= 1) {
          cam.lon = cam.tween.toLon;
          cam.lat = cam.tween.toLat;
          cam.zoom = cam.tween.toZoom;
          cam.tween = null;
        } else {
          needsNextFrame = true;
        }
        dirtyRef.current = true;
      } else if (!dragRef.current.active && (Math.abs(cam.velLon) > 0.02 || Math.abs(cam.velLat) > 0.02)) {
        cam.lon = normalizeLon(cam.lon + cam.velLon * dt);
        cam.lat = clamp(cam.lat + cam.velLat * dt, -78, 78);
        const decay = Math.pow(0.04, dt);
        cam.velLon *= decay;
        cam.velLat *= decay;
        if (Math.abs(cam.velLon) < 0.03) cam.velLon = 0;
        if (Math.abs(cam.velLat) < 0.03) cam.velLat = 0;
        needsNextFrame = true;
        dirtyRef.current = true;
      }

      let t = progressRef.current;
      if (s.isAllInTransit) {
        pulseRef.current = (pulseRef.current + dt * 0.7) % 1;
        needsNextFrame = true;
      } else if (s.live && s.activeLetter) {
        const clockMs = s.eraMs ?? Date.now();
        t = computeTransitProgress(
          s.activeLetter.sentAtMs,
          s.activeLetter.arrivesAtMs,
          clockMs
        ).ratio;
        progressRef.current = t;
        pulseRef.current = (pulseRef.current + dt * 0.7) % 1;
        needsNextFrame = true;
      } else if (s.playing && s.hasActiveRoute) {
        t = (progressRef.current + dt / 14) % 1;
        progressRef.current = t;
        pulseRef.current = (pulseRef.current + dt * 0.85) % 1;
        needsNextFrame = true;
      }

      const { w, h } = stageSizeRef.current;
      const maxDpr = lowPowerRef.current ? (isInteracting ? 1 : 1.25) : w <= 768 ? 1.5 : 2;
      const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const { proj, projScale, centerLat } = buildProjection(w, h, s.dim, isInteracting);
      const baseCanvas = renderBaseLayer(w, h, dpr, proj, s.dim, s.gaslampEnabled, isInteracting);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(baseCanvas, 0, 0, w, h);

      const cachedPts = projectedRouteRef.current;
      const activeIdx = Math.min(cachedPts.length - 1, Math.floor(t * (cachedPts.length - 1)));
      if (activeIdx > 0) {
        const drawWake = (strokeStyle: string, lineWidth: number) => {
          ctx.beginPath();
          let penDown = false;
          let prevX = 0;
          for (let i = 0; i <= activeIdx; i++) {
            const p = cachedPts[i];
            if (!p) {
              penDown = false;
              continue;
            }
            if (penDown && Math.abs(p[0] - prevX) > w * 0.45) penDown = false;
            if (!penDown) {
              ctx.moveTo(p[0], p[1]);
              penDown = true;
            } else {
              ctx.lineTo(p[0], p[1]);
            }
            prevX = p[0];
          }
          ctx.strokeStyle = strokeStyle;
          ctx.lineWidth = lineWidth;
          ctx.lineCap = 'round';
          ctx.stroke();
        };
        drawWake('rgba(246, 239, 224, 0.85)', 4.2);
        drawWake('#86201D', 2.4);
      }

      if (hoveredCityIdRef.current) {
        const hovered = projectedCitiesRef.current.find((c) => c.city.id === hoveredCityIdRef.current);
        if (hovered) {
          ctx.beginPath();
          ctx.arc(hovered.x, hovered.y, 6.2, 0, Math.PI * 2);
          ctx.fillStyle = '#AF8E4B';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(hovered.x, hovered.y, 3.8, 0, Math.PI * 2);
          ctx.fillStyle = '#86201D';
          ctx.fill();
        }
      }

      if (s.inTransitItems.length > 0) {
        const clockMs = s.eraMs ?? Date.now();
        for (const item of s.inTransitItems) {
          if (!s.isAllInTransit && s.activeLetter?.id === item.letter.id) continue;
          const lt = computeTransitProgress(
            item.letter.sentAtMs,
            item.letter.arrivesAtMs,
            clockMs
          ).ratio;
          const pts = item.sampledPts;
          const activeCount = Math.floor(lt * (pts.length - 1));

          ctx.save();
          ctx.beginPath();
          ctx.setLineDash([4, 4]);
          let penDown = false;
          let prevX = 0;
          for (let i = 0; i < pts.length; i++) {
            const p = projectVisibleWith(proj, s.dim, pts[i].lon, pts[i].lat);
            if (!p) {
              penDown = false;
              continue;
            }
            if (penDown && Math.abs(p[0] - prevX) > w * 0.45) penDown = false;
            if (!penDown) {
              ctx.moveTo(p[0], p[1]);
              penDown = true;
            } else {
              ctx.lineTo(p[0], p[1]);
            }
            prevX = p[0];
          }
          ctx.strokeStyle = s.isAllInTransit ? 'rgba(33, 25, 20, 0.46)' : 'rgba(33, 25, 20, 0.24)';
          ctx.lineWidth = s.isAllInTransit ? 1.45 : 1.05;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();

          if (activeCount > 0) {
            ctx.beginPath();
            let wakeDown = false;
            let wakePrevX = 0;
            for (let i = 0; i <= activeCount; i++) {
              const p = projectVisibleWith(proj, s.dim, pts[i].lon, pts[i].lat);
              if (!p) {
                wakeDown = false;
                continue;
              }
              if (wakeDown && Math.abs(p[0] - wakePrevX) > w * 0.45) wakeDown = false;
              if (!wakeDown) {
                ctx.moveTo(p[0], p[1]);
                wakeDown = true;
              } else {
                ctx.lineTo(p[0], p[1]);
              }
              wakePrevX = p[0];
            }
            ctx.strokeStyle = s.isAllInTransit ? '#86201D' : 'rgba(175, 142, 75, 0.85)';
            ctx.lineWidth = s.isAllInTransit ? 2.1 : 1.4;
            ctx.lineCap = 'round';
            ctx.stroke();
          }

          if (s.isAllInTransit) {
            for (const endCity of [item.from, item.to]) {
              const ep = projectVisibleWith(proj, s.dim, endCity.lng, endCity.lat);
              if (!ep) continue;
              ctx.beginPath();
              ctx.arc(ep[0], ep[1], 4.2, 0, Math.PI * 2);
              ctx.fillStyle = '#F6EFE0';
              ctx.fill();
              ctx.beginPath();
              ctx.arc(ep[0], ep[1], 2.8, 0, Math.PI * 2);
              ctx.fillStyle = endCity.id === item.from.id ? '#211914' : '#86201D';
              ctx.fill();
            }
          }

          const [cLon, cLat] = item.interpolator(lt);
          const cPt = projectVisibleWith(proj, s.dim, cLon, cLat);
          if (cPt) {
            if (s.isAllInTransit) {
              const bearing = computeCarrierBearingRad(
                (coords) => projectVisibleWith(proj, s.dim, coords[0], coords[1]),
                item.interpolator,
                lt
              );
              drawCarrierMedallion(ctx, cPt[0], cPt[1], bearing, item.letter.carrier, pulseRef.current);
            } else {
              ctx.beginPath();
              ctx.arc(cPt[0], cPt[1], 5, 0, Math.PI * 2);
              ctx.fillStyle = '#F6EFE0';
              ctx.fill();
              ctx.beginPath();
              ctx.arc(cPt[0], cPt[1], 3.4, 0, Math.PI * 2);
              ctx.fillStyle = '#AF8E4B';
              ctx.fill();
            }
          }
        }
      }

      if (s.hasActiveRoute && !s.isAllInTransit) {
        const [curLon, curLat] = s.routeInterpolator(t);
        const carrierPt = projectVisibleWith(proj, s.dim, curLon, curLat);
        if (carrierPt) {
          const bearing = computeCarrierBearingRad(
            (coords) => projectVisibleWith(proj, s.dim, coords[0], coords[1]),
            s.routeInterpolator,
            t
          );
          drawCarrierMedallion(ctx, carrierPt[0], carrierPt[1], bearing, s.endpoints.carrier, pulseRef.current);
        }
      }

      syncDomTelemetry(t, projScale, centerLat);

      dirtyRef.current = false;
      if (needsNextFrame) {
        rafRef.current = requestAnimationFrame(drawFrame);
      }
    };

    const scheduleRender = () => {
      if (rafRef.current || hidden) return;
      lastFrameTime = performance.now();
      rafRef.current = requestAnimationFrame(drawFrame);
    };

    scheduleRenderRef.current = scheduleRender;
    scheduleRender();

    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden) {
        dirtyRef.current = true;
        scheduleRender();
      } else if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [buildProjection, ensureDetailedGeometry]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = stateRef.current;
      const cam = cameraRef.current;
      cam.tween = null;
      cam.velLon = 0;
      cam.velLat = 0;

      const factor = Math.exp(-e.deltaY * 0.0018);
      const { min: minZ, max: maxZ } = ATLAS_ZOOM_LIMITS[s.dim];
      const nextZoom = clamp(cam.zoom * factor, minZ, maxZ);

      if (Math.abs(nextZoom - cam.zoom) > 0.0001) {
        const rect = canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const { proj } = buildProjection(stageSizeRef.current.w, stageSizeRef.current.h, s.dim);
        const before = proj.invert?.([px, py]);
        cam.zoom = nextZoom;
        if (before && Number.isFinite(before[0]) && Number.isFinite(before[1])) {
          const { proj: afterProj } = buildProjection(stageSizeRef.current.w, stageSizeRef.current.h, s.dim);
          const after = afterProj.invert?.([px, py]);
          if (after && Number.isFinite(after[0]) && Number.isFinite(after[1])) {
            cam.lon = normalizeLon(cam.lon + (before[0] - after[0]));
            cam.lat = clamp(cam.lat + (before[1] - after[1]), -78, 78);
          }
        }
      } else {
        cam.zoom = nextZoom;
      }

      dirtyRef.current = true;
      scheduleRenderRef.current();
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [buildProjection]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const drag = dragRef.current;
    drag.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (drag.pointers.size === 2) {
      const pts = Array.from(drag.pointers.values());
      drag.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      drag.pinchStartZoom = cameraRef.current.zoom;
      drag.active = false;
      cameraRef.current.tween = null;
      return;
    }

    drag.active = true;
    drag.pointerId = e.pointerId;
    drag.startX = e.clientX;
    drag.startY = e.clientY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.moved = false;
    cameraRef.current.tween = null;
    cameraRef.current.velLon = 0;
    cameraRef.current.velLat = 0;
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const drag = dragRef.current;

      if (drag.pointers.has(e.pointerId)) {
        drag.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (drag.pointers.size === 2) {
        const pts = Array.from(drag.pointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (drag.pinchStartDist > 0) {
          const s = stateRef.current;
          const { min: minZ, max: maxZ } = ATLAS_ZOOM_LIMITS[s.dim];
          cameraRef.current.velLon = 0;
          cameraRef.current.velLat = 0;
          cameraRef.current.zoom = clamp(
            drag.pinchStartZoom * (dist / drag.pinchStartDist),
            minZ,
            maxZ
          );
          dirtyRef.current = true;
          scheduleRenderRef.current();
        }
        return;
      }

      if (drag.active && drag.pointerId === e.pointerId) {
        const dx = e.clientX - drag.lastX;
        const dy = e.clientY - drag.lastY;
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4) {
          drag.moved = true;
          setTooltip(null);
        }
        const s = stateRef.current;
        const { projScale } = buildProjection(stageSizeRef.current.w, stageSizeRef.current.h, s.dim);
        const degPerPx = 180 / (Math.PI * Math.max(40, projScale));
        const dLon = -dx * degPerPx;
        const dLat = dy * degPerPx;
        cameraRef.current.lon = normalizeLon(cameraRef.current.lon + dLon);
        cameraRef.current.lat = clamp(cameraRef.current.lat + dLat, -78, 78);
        cameraRef.current.velLon = dLon * 18;
        cameraRef.current.velLat = dLat * 18;
        dirtyRef.current = true;
        scheduleRenderRef.current();
        return;
      }

      if (e.pointerType === 'touch') return;

      const hit = findNearestProjectedCity(px, py, projectedCitiesRef.current, 14);
      const nextId = hit ? hit.city.id : null;
      if (hoveredCityIdRef.current !== nextId) {
        hoveredCityIdRef.current = nextId;
        dirtyRef.current = true;
        scheduleRenderRef.current();
      }

      if (hit) {
        const s = stateRef.current;
        const role =
          hit.city.id === s.endpoints.from.id
            ? 'origin'
            : hit.city.id === s.endpoints.to.id
              ? 'destination'
              : 'hub';
        const distFromOriginKm = Math.round(haversineKm(s.endpoints.from, hit.city));
        setTooltip({
          city: hit.city,
          x: clamp(hit.x + 14, 10, stageSizeRef.current.w - 220),
          y: clamp(hit.y - 54, 10, stageSizeRef.current.h - 86),
          distFromOriginKm,
          role,
        });
      } else {
        setTooltip((prev) => (prev ? null : prev));
      }
    },
    [buildProjection]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const drag = dragRef.current;
      drag.pointers.delete(e.pointerId);
      if (drag.active && drag.pointerId === e.pointerId) {
        const wasClick = !drag.moved;
        drag.active = false;
        if (wasClick && canvasRef.current) {
          const rect = canvasRef.current.getBoundingClientRect();
          const hit = findNearestProjectedCity(
            e.clientX - rect.left,
            e.clientY - rect.top,
            projectedCitiesRef.current,
            16
          );
          if (hit) {
            const isUpazila = hit.city.tier === 'upazila';
            const minFocusZoom =
              stateRef.current.dim === '3d'
                ? isUpazila
                  ? 14
                  : 4.5
                : isUpazila
                  ? 42
                  : 12;
            const targetZoom = clamp(
              Math.max(cameraRef.current.zoom, minFocusZoom),
              ATLAS_ZOOM_LIMITS[stateRef.current.dim].min,
              ATLAS_ZOOM_LIMITS[stateRef.current.dim].max
            );
            tweenCameraTo({ lon: hit.city.lng, lat: hit.city.lat, zoom: targetZoom }, 380);
          }
        }
      }
    },
    [tweenCameraTo]
  );

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const s = stateRef.current;
      const maxZ = ATLAS_ZOOM_LIMITS[s.dim].max;
      const nextZoom = clamp(cameraRef.current.zoom * 1.8, 1, maxZ);
      const { proj } = buildProjection(stageSizeRef.current.w, stageSizeRef.current.h, s.dim);
      const inverted = proj.invert?.([px, py]);
      if (inverted && Number.isFinite(inverted[0]) && Number.isFinite(inverted[1])) {
        tweenCameraTo({ lon: inverted[0], lat: inverted[1], zoom: nextZoom }, 320);
      } else {
        tweenCameraTo({ lon: cameraRef.current.lon, lat: cameraRef.current.lat, zoom: nextZoom }, 320);
      }
    },
    [buildProjection, tweenCameraTo]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLCanvasElement>) => {
      const s = stateRef.current;
      const cam = cameraRef.current;
      const step = 12 / Math.max(1, cam.zoom);
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        tweenCameraTo({ lon: cam.lon, lat: cam.lat, zoom: clamp(cam.zoom * 1.35, ATLAS_ZOOM_LIMITS[s.dim].min, ATLAS_ZOOM_LIMITS[s.dim].max) }, 220);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        tweenCameraTo({ lon: cam.lon, lat: cam.lat, zoom: clamp(cam.zoom / 1.35, ATLAS_ZOOM_LIMITS[s.dim].min, ATLAS_ZOOM_LIMITS[s.dim].max) }, 220);
      } else if (e.key === '0') {
        e.preventDefault();
        tweenCameraTo(computeCameraTarget(s.endpoints, s.dim, s.scale, s.focus), 360);
      } else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        tweenCameraTo({ lon: cam.lon - step, lat: cam.lat, zoom: cam.zoom }, 160);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        tweenCameraTo({ lon: cam.lon + step, lat: cam.lat, zoom: cam.zoom }, 160);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        tweenCameraTo({ lon: cam.lon, lat: cam.lat + step * 0.75, zoom: cam.zoom }, 160);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        tweenCameraTo({ lon: cam.lon, lat: cam.lat - step * 0.75, zoom: cam.zoom }, 160);
      }
    },
    [tweenCameraTo]
  );

  const routeOptions = useMemo<AtlasOption[]>(() => {
    const now = eraMs ?? Date.now();
    const opts: AtlasOption[] = [];
    if (inTransitItems.length > 0) {
      opts.push({
        id: 'all_in_transit',
        label: `All In-Transit Mail (${inTransitItems.length})`,
        region: 'LIVE',
      });
    }
    if (safeDraftRoute && safeDraftRoute.senderCity !== safeDraftRoute.recipientCity) {
      opts.push({
        id: 'desk_draft',
        label: `${shortCityName(getCityById(safeDraftRoute.senderCity))} → ${shortCityName(getCityById(safeDraftRoute.recipientCity))}`,
        region: 'DRAFT',
      });
    }
    for (const l of letters) {
      if (isOriginHidden(l) || isDestinationHidden(l)) continue;
      opts.push({
        id: l.id,
        label: `${shortCityName(getCityById(l.senderCity))} → ${shortCityName(getCityById(l.recipientCity))}`,
        region: l.arrivesAtMs > now ? 'IN TRANSIT' : l.archived ? 'KEEPSAKE' : 'DELIVERED',
      });
    }
    if (opts.length === 0) {
      opts.push({
        id: 'atlas_overview',
        label: 'Dakbaksho Atlas Overview',
        region: 'ATLAS',
      });
    }
    return opts;
  }, [letters, safeDraftRoute, eraMs, inTransitItems.length]);

  const transitLog = useMemo(() => {
    const pct = milestoneStage === 3 ? 100 : milestoneStage === 2 ? 70 : milestoneStage === 1 ? 35 : 5;
    return buildHistoricalTransitLog(endpoints, pct);
  }, [endpoints, milestoneStage]);

  const initialCoords = useMemo(
    () => formatLatLng(endpoints.from.lng, endpoints.from.lat),
    [endpoints.from]
  );

  const zoomStep = useCallback(
    (factor: number) => {
      const cam = cameraRef.current;
      const { min: minZ, max: maxZ } = ATLAS_ZOOM_LIMITS[dim];
      tweenCameraTo({ lon: cam.lon, lat: cam.lat, zoom: clamp(cam.zoom * factor, minZ, maxZ) }, 240);
    },
    [dim, tweenCameraTo]
  );

  const centerOnCarrier = useCallback(() => {
    const [lon, lat] = routeInterpolator(progressRef.current);
    tweenCameraTo(
      {
        lon,
        lat,
        zoom: Math.max(cameraRef.current.zoom, dim === '3d' ? 1.8 : 3.2),
      },
      360
    );
  }, [dim, routeInterpolator, tweenCameraTo]);

  const resetCamera = useCallback(() => {
    tweenCameraTo(computeCameraTarget(endpoints, dim, scale, focus), 380);
  }, [endpoints, dim, scale, focus, tweenCameraTo]);

  const jumpToProgress = useCallback((pct: number) => {
    const clamped = clamp(pct, 0, 100);
    setPlaying(false);
    setLive(false);
    progressRef.current = clamped / 100;
    lastReportedPctRef.current = -1;
    dirtyRef.current = true;
    scheduleRenderRef.current();
  }, []);

  return (
    <div className="atlas-shell">
      <div className={`atlas-controls${mobileControlsOpen ? ' mobile-expanded' : ''}`}>
        <div className="atlas-primary-bar">
          <div className="atlas-route-slot">
            <AtlasRouteDropdown
              routeId={routeId}
              options={routeOptions}
              onChange={(id) => {
                setRouteId(id);
                progressRef.current = 0;
                lastReportedPctRef.current = -1;
                if (id !== 'desk_draft' && id !== 'atlas_overview') onSelectLetter?.(id);
              }}
            />
          </div>
          <div className="atlas-quick-actions">
            <div className="seg-group atlas-dim-seg" role="group" aria-label="Map Dimension">
              <button
                type="button"
                className={`seg-btn${dim === '2d' ? ' active' : ''}`}
                aria-pressed={dim === '2d'}
                onClick={() => setDim('2d')}
              >
                2D
              </button>
              <button
                type="button"
                className={`seg-btn${dim === '3d' ? ' active' : ''}`}
                aria-pressed={dim === '3d'}
                onClick={() => setDim('3d')}
              >
                3D
              </button>
            </div>
            <button
              type="button"
              id="atlasPlayBtn"
              className={`icon-btn atlas-play-compact${playing && !live ? ' active' : ''}`}
              aria-pressed={playing && !live}
              disabled={!hasActiveRoute || isAllInTransit}
              onClick={() => {
                setLive(false);
                setPlaying((p) => !p);
              }}
            >
              {playing && !live ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              className={`icon-btn atlas-more-btn${mobileControlsOpen ? ' active' : ''}`}
              aria-expanded={mobileControlsOpen}
              onClick={() => setMobileControlsOpen((v) => !v)}
            >
              <span>{mobileControlsOpen ? 'Less' : 'Controls'}</span>
              {mobileControlsOpen ? (
                <ChevronUpIcon className="btn-svg-ico btn-ico-xs" />
              ) : (
                <ChevronDownIcon className="btn-svg-ico btn-ico-xs" />
              )}
            </button>
          </div>
        </div>

        <div className="atlas-secondary-controls">
          <div className="seg-group" role="group" aria-label="Map Zoom Scale">
            {(['world', 'country', 'city'] as AtlasScale[]).map((sc) => (
              <button
                key={sc}
                type="button"
                className={`seg-btn${scale === sc ? ' active' : ''}`}
                aria-pressed={scale === sc}
                onClick={() => setScale(sc)}
              >
                {sc[0].toUpperCase() + sc.slice(1)}
              </button>
            ))}
          </div>
          <div className="seg-group" role="group" aria-label="Auto-Zoom Postal Focus">
            {(
              [
                ['route', 'Route'],
                ['sender', 'Origin'],
                ['receiver', 'Dest'],
              ] as [AtlasFocus, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`seg-btn${focus === id ? ' active' : ''}`}
                aria-pressed={focus === id}
                onClick={() => setFocus(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            id="atlasLiveBtn"
            className={`icon-btn${live ? ' active' : ''}`}
            aria-pressed={live}
            disabled={!activeLetter}
            title={activeLetter ? 'Lock onto actual 1886 transit position' : 'Select a dispatched letter to track live position'}
            onClick={() => {
              setLive((v) => !v);
              setPlaying(false);
            }}
          >
            Live Position
          </button>
        </div>
      </div>

      <div
        id="atlasStage"
        ref={stageRef}
        className="atlas-stage"
        data-testid="atlas-stage"
        data-dim={dim}
        data-geo-ready={geoReady ? 'true' : 'false'}
      >
        <canvas
          id="atlasCanvas"
          ref={canvasRef}
          className="atlas-canvas atlas-canvas-interactive"
          tabIndex={0}
          role="img"
          aria-label={`Interactive 1886 ${dim === '3d' ? '3D Globe' : '2D Atlas'} showing ${shortCityName(endpoints.from)} to ${shortCityName(endpoints.to)}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            hoveredCityIdRef.current = null;
            setTooltip(null);
            dirtyRef.current = true;
            scheduleRenderRef.current();
          }}
          onDoubleClick={handleDoubleClick}
          onKeyDown={handleKeyDown}
        />

        <div id="atlasOverlayBadge" className="atlas-overlay-badge">
          {status} · <span ref={zoomLabelDomRef}>1.0×</span>
        </div>
        <div id="atlasBulletin" className="atlas-bulletin">
          {hasActiveRoute
            ? `1886 Dispatch · ${endpoints.carrier} · ${endpoints.distanceKm.toLocaleString()} km (${endpoints.leagues} leagues)${hiddenInTransitCount > 0 ? ` · ${hiddenInTransitCount} private ${hiddenInTransitCount === 1 ? 'route' : 'routes'} hidden` : ''}`
            : hiddenInTransitCount > 0
              ? `Private mail in transit (${hiddenInTransitCount}) · Route hidden on Atlas to protect city privacy`
              : 'Dakbaksho Atlas · Address a letter to plot a dispatch route'}
        </div>

        <div className="atlas-zoom-controls" aria-label="Map Zoom Controls">
          <button
            type="button"
            id="atlasZoomInBtn"
            className="atlas-zoom-btn"
            aria-label="Zoom in"
            title="Zoom In (+)"
            onClick={() => zoomStep(1.55)}
          >
            +
          </button>
          <button
            type="button"
            id="atlasZoomOutBtn"
            className="atlas-zoom-btn"
            aria-label="Zoom out"
            title="Zoom Out (-)"
            onClick={() => zoomStep(1 / 1.55)}
          >
            −
          </button>
          <button
            type="button"
            id="atlasCenterBtn"
            className="atlas-zoom-btn"
            aria-label="Center on carrier"
            title="Center on Letter Carrier"
            onClick={centerOnCarrier}
          >
            ◎
          </button>
          <button
            type="button"
            id="atlasResetBtn"
            className="atlas-zoom-btn"
            aria-label="Reset map view"
            title="Reset Route Framing (0)"
            onClick={resetCamera}
          >
            ⌂
          </button>
        </div>

        <div
          id="atlasTooltip"
          className={`atlas-tooltip${tooltip ? ' visible' : ''}`}
          style={tooltip ? { left: tooltip.x, top: tooltip.y } : undefined}
          role="status"
          aria-live="polite"
        >
          {tooltip && (
            <>
              <div className="atlas-tooltip-title">
                {tooltip.city.name} ({tooltip.city.postCode})
              </div>
              <div className="atlas-tooltip-meta">
                {tooltip.city.district ? `${tooltip.city.district}, ${tooltip.city.region}` : tooltip.city.region} · {formatLatLng(tooltip.city.lng, tooltip.city.lat)}
              </div>
              <div className="atlas-tooltip-role">
                {tooltip.role === 'origin'
                  ? 'Origin Post Office · Click to focus'
                  : tooltip.role === 'destination'
                    ? 'Destination Post Office · Click to focus'
                    : `${tooltip.distFromOriginKm.toLocaleString()} km from ${shortCityName(endpoints.from)} · Click to inspect`}
              </div>
            </>
          )}
        </div>

        <div id="atlasScalebar" className="atlas-scalebar" aria-hidden="true">
          <span id="scalebarRule" ref={scalebarRuleDomRef} className="scalebar-rule scalebar-rule-default" />
          <span id="scalebarLabel" ref={scalebarLabelDomRef}>
            1,000 km
          </span>
        </div>

        <div className="atlas-compass" aria-hidden="true" title="True North">
          <svg width="42" height="42" viewBox="0 0 42 42" fill="none">
            <circle cx="21" cy="21" r="18.5" stroke="#211914" strokeWidth="1" strokeDasharray="2 2" />
            <polygon points="21,4 24.2,21 21,18.2 17.8,21" fill="#86201D" />
            <polygon points="21,38 24.2,21 21,23.8 17.8,21" fill="#211914" />
            <polygon points="38,21 21,23.2 23.4,21 21,18.8" fill="#534438" />
            <polygon points="4,21 21,23.2 18.6,21 21,18.8" fill="#534438" />
            <circle cx="21" cy="21" r="2.2" fill="#F6EFE0" stroke="#211914" strokeWidth="1" />
            <text x="21" y="10.5" textAnchor="middle" fontFamily="serif" fontSize="6.5" fontWeight="700" fill="#86201D">
              N
            </text>
          </svg>
        </div>

      </div>

      {inTransitItems.length > 0 && (
        <div className="atlas-intransit-strip" aria-label="All In-Transit Dispatches">
          <button
            type="button"
            className={`atlas-intransit-chip${isAllInTransit ? ' active' : ''}`}
            onClick={() => {
              setRouteId('all_in_transit');
              setLive(true);
              setPlaying(false);
            }}
          >
            <span className="atlas-chip-dir">ALL</span>
            <span>In Transit ({inTransitItems.length})</span>
          </button>
          {inTransitItems.map((item) => {
            const now = eraMs ?? Date.now();
            const pct = computeTransitProgress(
              item.letter.sentAtMs,
              item.letter.arrivesAtMs,
              now
            ).percent;
            const active = routeId === item.letter.id;
            return (
              <button
                key={item.letter.id}
                type="button"
                className={`atlas-intransit-chip${active ? ' active' : ''}`}
                onClick={() => {
                  setRouteId(item.letter.id);
                  setLive(true);
                  setPlaying(false);
                  onSelectLetter?.(item.letter.id);
                }}
              >
                <span className="atlas-chip-dir">
                  {item.letter.direction === 'outgoing' ? 'OUT' : 'IN'}
                </span>
                <span>
                  {shortCityName(item.from)} → {shortCityName(item.to)} · {pct}%
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="atlas-telemetry">
        <div className="telemetry-cell">
          <span className="field-caption">Active Dispatch Route</span>
          <div id="telRoute" className="telemetry-value">
            {isAllInTransit
              ? `All In-Transit Mail (${inTransitItems.length})`
              : hasActiveRoute
                ? `${shortCityName(endpoints.from)} → ${shortCityName(endpoints.to)}`
                : 'No Active Dispatch'}
          </div>
        </div>
        <div className="telemetry-cell">
          <span className="field-caption">1886 Carrier &amp; Distance</span>
          <div id="telCarrier" className="telemetry-value">
            {isAllInTransit
              ? `${inTransitItems.length} Active Dispatch${inTransitItems.length === 1 ? '' : 'es'}`
              : hasActiveRoute
                ? `${endpoints.carrier} · ${endpoints.distanceKm.toLocaleString()} km`
                : 'Awaiting Destination'}
          </div>
        </div>
        <div className="telemetry-cell">
          <span className="field-caption">Letter Coordinates</span>
          <div id="telCoords" ref={coordsDomRef} className="telemetry-value">
            {isAllInTransit ? 'Multi-Route Live View' : initialCoords}
          </div>
        </div>
        <div className="telemetry-cell">
          <span className="field-caption">Voyage Progress</span>
          <div id="telProgress" ref={progressDomRef} className="telemetry-value">
            {isAllInTransit
              ? 'Live · Select a route to scrub'
              : hasActiveRoute
                ? `0%${endpoints.totalHours ? ` · ${formatDurationMinutes(endpoints.totalMinutes)}` : ''}`
                : '—'}
          </div>
        </div>
      </div>

      {hasActiveRoute && !isAllInTransit && (
        <div className="atlas-scrubber-bar">
          <span className="field-caption caption-flush">
            Voyage Scrubber
          </span>
          <input
            id="atlasScrubber"
            ref={scrubberDomRef}
            type="range"
            min={0}
            max={100}
            defaultValue={0}
            className="atlas-scrubber-input"
            aria-label="Scrub letter position along route"
            onInput={(e) => {
              const v = Number((e.target as HTMLInputElement).value);
              jumpToProgress(v);
            }}
          />
          <span id="atlasScrubberPct" ref={scrubberPctDomRef} className="word-count">
            0%
          </span>
        </div>
      )}

      {hasActiveRoute && (
        <div className="transit-log-card">
        <h3 className="section-heading transit-log-heading">
          <span>1886 Historical Transit Log</span>
          <span className="word-count">{endpoints.postage}</span>
        </h3>
        <div id="transitLogList" className="transit-log-list">
          {transitLog.map((step) => (
            <button
              key={step.id}
              type="button"
              className={`log-step log-step-btn ${step.status}`}
              onClick={() => jumpToProgress(step.threshold)}
            >
              <div className="log-step-status">
                {step.status === 'done'
                  ? 'Completed'
                  : step.status === 'active'
                    ? 'Current Relay'
                    : 'Scheduled'}
              </div>
              <div className="log-step-title">{step.title}</div>
              <div className="log-step-detail">
                {step.detail}
              </div>
            </button>
          ))}
        </div>
      </div>
      )}
    </div>
  );
});
