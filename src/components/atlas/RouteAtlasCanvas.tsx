'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, IconButton, SegmentedControl, Slider } from '@/components/ui/primitives';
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
} from '@/lib/atlas/atlas-engine';
import {
  BENGAL_RIVERS_GEO,
  getCachedDetailedWorldAtlasGeometry,
  getCachedWorldAtlasGeometry,
  loadDetailedWorldAtlasGeometry,
  loadWorldAtlasGeometry,
  type WorldAtlasGeometry,
} from '@/lib/atlas/world-data';
import { ChevronDownIcon } from '@/components/icons/PostalIcons';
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

type CameraMode = 'auto' | 'follow' | 'free';

const GRATICULE = geoGraticule10();
const EQUATOR_LINE: GeoJSON.LineString = {
  type: 'LineString',
  coordinates: Array.from({ length: 73 }, (_, i) => [-180 + i * 5, 0]),
};

const OCEAN_LABELS: ReadonlyArray<{
  name: string;
  lon: number;
  lat: number;
  minZoom2d: number;
  minZoom3d: number;
  size: number;
}> = [
  { name: 'ATLANTIC OCEAN', lon: -32, lat: 24, minZoom2d: 1.0, minZoom3d: 0.9, size: 10 },
  { name: 'INDIAN OCEAN', lon: 76, lat: -14, minZoom2d: 1.0, minZoom3d: 0.9, size: 10 },
  { name: 'PACIFIC OCEAN', lon: -145, lat: 8, minZoom2d: 1.0, minZoom3d: 0.9, size: 10 },
  { name: 'BAY OF BENGAL', lon: 88.8, lat: 15.2, minZoom2d: 1.5, minZoom3d: 1.2, size: 9 },
  { name: 'ARABIAN SEA', lon: 64.5, lat: 15.5, minZoom2d: 1.6, minZoom3d: 1.3, size: 9 },
  { name: 'MEDITERRANEAN SEA', lon: 18.5, lat: 35.2, minZoom2d: 1.8, minZoom3d: 1.4, size: 8.5 },
  { name: 'SOUTH CHINA SEA', lon: 114.2, lat: 12.8, minZoom2d: 1.8, minZoom3d: 1.4, size: 8.5 },
];

let chartPaperImage: HTMLImageElement | null = null;
let chartPaperState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
const chartPaperListeners = new Set<() => void>();

function ensureChartPaperTexture(onReady: () => void): HTMLImageElement | null {
  if (chartPaperState === 'ready') return chartPaperImage;
  if (chartPaperState === 'failed' || typeof window === 'undefined') return null;
  chartPaperListeners.add(onReady);
  if (chartPaperState === 'idle') {
    chartPaperState = 'loading';
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      chartPaperImage = img;
      chartPaperState = 'ready';
      chartPaperListeners.forEach((cb) => cb());
      chartPaperListeners.clear();
    };
    img.onerror = () => {
      chartPaperState = 'failed';
      chartPaperListeners.clear();
    };
    img.src = '/assets/textures/paper-parchment.webp';
  }
  return null;
}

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
  const pulseR = 11 + pulsePhase * 12;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, pulseR, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(134, 32, 29, ${(1 - pulsePhase) * 0.55})`;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
  ctx.fillStyle = '#86201D';
  ctx.fill();
  ctx.lineWidth = 1.8;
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
  ctx.moveTo(16.8, 0);
  ctx.lineTo(11.6, -3.5);
  ctx.lineTo(11.6, 3.5);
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

function drawNeatlineFrame(ctx: CanvasRenderingContext2D, w: number, h: number, gaslamp: boolean) {
  const outer = 5.5;
  const inner = 10.5;
  const ink = gaslamp ? 'rgba(38, 28, 20, 0.42)' : 'rgba(33, 25, 20, 0.36)';
  const tickInk = gaslamp ? 'rgba(38, 28, 20, 0.24)' : 'rgba(33, 25, 20, 0.2)';

  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1;
  ctx.strokeRect(outer, outer, w - outer * 2, h - outer * 2);
  ctx.lineWidth = 0.7;
  ctx.strokeRect(inner, inner, w - inner * 2, h - inner * 2);

  const step = 44;
  ctx.fillStyle = tickInk;
  for (let x = inner, idx = 0; x < w - inner; x += step, idx++) {
    if (idx % 2 === 0) {
      const segW = Math.min(step, w - inner - x);
      ctx.fillRect(x, outer + 0.5, segW, inner - outer - 1);
      ctx.fillRect(x, h - inner + 0.5, segW, inner - outer - 1);
    }
  }
  for (let y = inner, idx = 0; y < h - inner; y += step, idx++) {
    if (idx % 2 === 1) {
      const segH = Math.min(step, h - inner - y);
      ctx.fillRect(outer + 0.5, y, inner - outer - 1, segH);
      ctx.fillRect(w - inner + 0.5, y, inner - outer - 1, segH);
    }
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
  const scalebarRuleDomRef = useRef<HTMLSpanElement | null>(null);
  const scalebarLabelDomRef = useRef<HTMLSpanElement | null>(null);
  const zoomLabelDomRef = useRef<HTMLSpanElement | null>(null);
  const chipPctDomRefs = useRef<Record<string, HTMLSpanElement | null>>({});

  const eraOffsetRef = useRef<number>(eraMs !== undefined ? eraMs - Date.now() : 0);
  if (eraMs !== undefined) {
    eraOffsetRef.current = eraMs - Date.now();
  }
  const getNowMs = useCallback(() => Date.now() + eraOffsetRef.current, []);

  const [arrivalEpoch, setArrivalEpoch] = useState(0);

  const [dim, setDim] = useState<AtlasDim>('2d');
  const [playing, setPlaying] = useState(false);
  const [live, setLive] = useState(() => {
    const now = eraMs ?? Date.now();
    return letters.some((l) => l.arrivesAtMs > now && !isOriginHidden(l) && !isDestinationHidden(l));
  });
  const [cameraMode, setCameraMode] = useState<CameraMode>('auto');
  const cameraModeRef = useRef<CameraMode>('auto');
  const [logExpanded, setLogExpanded] = useState(false);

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
    getCachedWorldAtlasGeometry() ? 'Route Atlas' : 'Engraving Atlas…'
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
  const lastChipSyncMsRef = useRef<number>(0);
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

  const updateCameraMode = useCallback((next: CameraMode) => {
    if (cameraModeRef.current !== next) {
      cameraModeRef.current = next;
      setCameraMode(next);
    }
  }, []);

  useEffect(() => {
    const now = getNowMs();
    let earliest = Infinity;
    for (let i = 0; i < letters.length; i++) {
      const arrives = letters[i].arrivesAtMs;
      if (arrives > now && arrives < earliest) {
        earliest = arrives;
      }
    }
    if (!Number.isFinite(earliest)) return;
    const delayMs = Math.min(Math.max(250, earliest - now + 150), 2_147_483_640);
    const timer = window.setTimeout(() => {
      setArrivalEpoch((e) => e + 1);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [letters, arrivalEpoch, getNowMs]);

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
    const now = getNowMs();
    return letters.filter(
      (l) =>
        l.arrivesAtMs > now &&
        !l.quarantined &&
        l.deliveryState !== 'RECALLED' &&
        l.deliveryState !== 'QUARANTINED' &&
        (isOriginHidden(l) || isDestinationHidden(l))
    ).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [letters, arrivalEpoch, getNowMs]);

  const inTransitItems = useMemo(() => {
    const now = getNowMs();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [letters, arrivalEpoch, getNowMs]);

  const isAllInTransit = routeId === 'all_in_transit' && inTransitItems.length > 0;

  const activeLetter = useMemo(() => {
    if (routeId === 'desk_draft' || routeId === 'all_in_transit' || routeId === 'atlas_overview') {
      return null;
    }
    const found = letters.find((l) => l.id === routeId) || null;
    return found && !isOriginHidden(found) && !isDestinationHidden(found) ? found : null;
  }, [letters, routeId]);

  const isActiveLetterInTransit = useMemo(() => {
    if (!activeLetter) return false;
    return activeLetter.arrivesAtMs > getNowMs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLetter, arrivalEpoch, getNowMs]);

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

  const routeSignature = `${routeId}|${endpoints.from.id}|${endpoints.to.id}`;
  const endpointsRef = useRef(endpoints);
  endpointsRef.current = endpoints;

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
    playing,
    live,
    endpoints,
    sampledRoute,
    routeInterpolator,
    activeLetter,
    inTransitItems,
    isAllInTransit,
    hasActiveRoute,
    gaslampEnabled,
  });
  stateRef.current = {
    dim,
    playing,
    live,
    endpoints,
    sampledRoute,
    routeInterpolator,
    activeLetter,
    inTransitItems,
    isAllInTransit,
    hasActiveRoute,
    gaslampEnabled,
  };

  useEffect(() => {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const cores = nav.hardwareConcurrency ?? 4;
    const mem = nav.deviceMemory ?? 4;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    reducedMotionRef.current = reduced;
    lowPowerRef.current = reduced || cores <= 2 || mem <= 2;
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
    ensureChartPaperTexture(() => {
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
        setStatus('Route Atlas');
        dirtyRef.current = true;
        scheduleRenderRef.current();
      })
      .catch(() => {
        if (!alive) return;
        setStatus('Coastline offline');
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!geoReady || geo50Ref.current || detailedRequestedRef.current) return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => ensureDetailedGeometry(), { timeout: 1400 });
      return () => win.cancelIdleCallback?.(idleId);
    }
    const timer = window.setTimeout(() => ensureDetailedGeometry(), 600);
    return () => window.clearTimeout(timer);
  }, [geoReady, ensureDetailedGeometry]);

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
    const ep = endpointsRef.current;
    const target = computeCameraTarget(ep, dim, 'world', 'route');
    if (isDomesticBangladeshRoute(ep) || target.zoom >= 2.0) {
      ensureDetailedGeometry();
    }
    updateCameraMode('auto');
    tweenCameraTo(target, reducedMotionRef.current ? 1 : 420);
  }, [routeSignature, dim, tweenCameraTo, ensureDetailedGeometry, updateCameraMode]);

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
      const w = Math.max(260, Math.round(rect.width));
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
          .precision(fastPrecision ? 1.4 : cam.zoom >= 10 ? 0.15 : 0.3);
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
        .precision(fastPrecision ? 1.5 : cam.zoom >= 24 ? 0.15 : 0.3);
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
      projScale: number,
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
      const detailZoomThreshold = currentDim === '3d' ? 1.5 : 2.0;
      if (!fastPrecision && cam.zoom >= detailZoomThreshold) {
        ensureDetailedGeometry();
      }
      const useDetailed = !fastPrecision && cam.zoom >= detailZoomThreshold && Boolean(geo50Ref.current);
      const geo = useDetailed ? geo50Ref.current : geoRef.current;
      const detailTag = geo ? geo.detail : 'none';
      const texTag = chartPaperState === 'ready' ? '1' : '0';
      const routeKey = `${s.endpoints.from.id}>${s.endpoints.to.id}`;
      const cacheKey = `${currentDim}|${w}|${h}|${dpr}|${cam.lon.toFixed(4)}|${cam.lat.toFixed(4)}|${cam.zoom.toFixed(4)}|${gaslamp ? 1 : 0}|${detailTag}|${fastPrecision ? 1 : 0}|${texTag}|${routeKey}`;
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

      const oceanColor = gaslamp ? '#CFC0A0' : '#DFD3BA';
      const oceanDeep = gaslamp ? '#BCAA87' : '#CFC1A3';
      const deepBackdrop = gaslamp ? '#C0AC88' : '#D5C6A8';
      const landColor = gaslamp ? '#ECE0C6' : '#F7F0E2';
      const borderColor = gaslamp ? '#7B6953' : '#897761';
      const coastColor = '#34281F';
      const graticuleColor = gaslamp ? 'rgba(66, 51, 38, 0.16)' : 'rgba(75, 59, 46, 0.16)';
      const bathymetryOuter = gaslamp ? 'rgba(64, 90, 102, 0.08)' : 'rgba(66, 98, 114, 0.08)';
      const bathymetryInner = gaslamp ? 'rgba(64, 90, 102, 0.15)' : 'rgba(66, 98, 114, 0.14)';

      const path = geoPath(proj, octx);

      const drawGeoContent = () => {
        if (!geo) return;

        if (!fastPrecision) {
          octx.save();
          octx.lineJoin = 'round';
          octx.lineCap = 'round';
          octx.beginPath();
          path(geo.land);
          octx.strokeStyle = bathymetryOuter;
          octx.lineWidth = cam.zoom >= 6 ? 11 : 8;
          octx.stroke();

          octx.strokeStyle = bathymetryInner;
          octx.lineWidth = cam.zoom >= 6 ? 4.8 : 3.6;
          octx.stroke();
          octx.restore();
        }

        octx.beginPath();
        path(geo.land);
        octx.fillStyle = landColor;
        octx.fill();

        const bdThreshold = currentDim === '3d' ? 2.2 : 3.2;
        if (geo.bangladesh && cam.zoom >= bdThreshold) {
          octx.beginPath();
          path(geo.bangladesh);
          octx.fillStyle = gaslamp ? 'rgba(186, 152, 92, 0.28)' : 'rgba(198, 168, 108, 0.24)';
          octx.fill();
        }

        const riverThreshold = currentDim === '3d' ? 4.2 : 6.0;
        if (cam.zoom >= riverThreshold) {
          octx.save();
          octx.beginPath();
          path(BENGAL_RIVERS_GEO);
          octx.strokeStyle = gaslamp ? 'rgba(48, 84, 108, 0.4)' : 'rgba(46, 88, 118, 0.38)';
          octx.lineWidth = cam.zoom >= 12 ? 1.4 : 1.05;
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

        if (geo.bangladesh && cam.zoom >= bdThreshold) {
          octx.beginPath();
          path(geo.bangladesh);
          octx.strokeStyle = 'rgba(134, 32, 29, 0.56)';
          octx.lineWidth = cam.zoom >= 8 ? 1.3 : 0.95;
          octx.stroke();
        }

        octx.beginPath();
        path(geo.land);
        octx.strokeStyle = coastColor;
        octx.lineWidth = currentDim === '3d' ? 0.9 : 0.95;
        octx.stroke();
      };

      if (currentDim === '3d') {
        octx.fillStyle = deepBackdrop;
        octx.fillRect(0, 0, w, h);

        octx.strokeStyle = 'rgba(58, 45, 36, 0.07)';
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

        const cx = w / 2;
        const cy = h / 2;
        const sphereR = projScale;

        if (!fastPrecision) {
          const shadowGrad = octx.createRadialGradient(
            cx + sphereR * 0.06,
            cy + sphereR * 0.08,
            sphereR * 0.86,
            cx + sphereR * 0.06,
            cy + sphereR * 0.08,
            sphereR * 1.1
          );
          shadowGrad.addColorStop(0, 'rgba(33, 25, 20, 0.22)');
          shadowGrad.addColorStop(1, 'rgba(33, 25, 20, 0)');
          octx.fillStyle = shadowGrad;
          octx.beginPath();
          octx.arc(cx + sphereR * 0.06, cy + sphereR * 0.08, sphereR * 1.1, 0, Math.PI * 2);
          octx.fill();
        }

        octx.save();
        octx.beginPath();
        path({ type: 'Sphere' });
        octx.clip();

        const oceanGrad = octx.createRadialGradient(
          cx - sphereR * 0.32,
          cy - sphereR * 0.32,
          sphereR * 0.08,
          cx,
          cy,
          sphereR * 1.05
        );
        oceanGrad.addColorStop(0, gaslamp ? '#DDD0B4' : '#ECE2CC');
        oceanGrad.addColorStop(0.68, oceanColor);
        oceanGrad.addColorStop(1, oceanDeep);
        octx.fillStyle = oceanGrad;
        octx.fillRect(0, 0, w, h);

        octx.beginPath();
        path(GRATICULE);
        octx.strokeStyle = graticuleColor;
        octx.lineWidth = 0.65;
        octx.stroke();

        octx.save();
        octx.setLineDash([4, 4]);
        octx.beginPath();
        path(EQUATOR_LINE);
        octx.strokeStyle = 'rgba(134, 32, 29, 0.24)';
        octx.lineWidth = 0.85;
        octx.stroke();
        octx.restore();

        drawGeoContent();

        if (!fastPrecision && chartPaperImage) {
          const pat = octx.createPattern(chartPaperImage, 'repeat');
          if (pat) {
            octx.save();
            octx.globalCompositeOperation = 'multiply';
            octx.globalAlpha = gaslamp ? 0.16 : 0.2;
            octx.fillStyle = pat;
            octx.fillRect(0, 0, w, h);
            octx.restore();
          }
        }

        if (!fastPrecision) {
          const limbGrad = octx.createRadialGradient(
            cx - sphereR * 0.28,
            cy - sphereR * 0.28,
            sphereR * 0.15,
            cx,
            cy,
            sphereR
          );
          limbGrad.addColorStop(0, 'rgba(255, 251, 240, 0.14)');
          limbGrad.addColorStop(0.65, 'rgba(33, 25, 20, 0)');
          limbGrad.addColorStop(1, 'rgba(33, 25, 20, 0.22)');
          octx.fillStyle = limbGrad;
          octx.fillRect(0, 0, w, h);
        }

        octx.restore();

        octx.beginPath();
        path({ type: 'Sphere' });
        octx.strokeStyle = '#211914';
        octx.lineWidth = 1.5;
        octx.stroke();
      } else {
        octx.fillStyle = oceanColor;
        octx.fillRect(0, 0, w, h);

        octx.beginPath();
        path(GRATICULE);
        octx.strokeStyle = graticuleColor;
        octx.lineWidth = 0.65;
        octx.stroke();

        octx.save();
        octx.setLineDash([4, 4]);
        octx.beginPath();
        path(EQUATOR_LINE);
        octx.strokeStyle = 'rgba(134, 32, 29, 0.22)';
        octx.lineWidth = 0.85;
        octx.stroke();
        octx.restore();

        drawGeoContent();

        if (!fastPrecision && chartPaperImage) {
          const pat = octx.createPattern(chartPaperImage, 'repeat');
          if (pat) {
            octx.save();
            octx.globalCompositeOperation = 'multiply';
            octx.globalAlpha = gaslamp ? 0.16 : 0.2;
            octx.fillStyle = pat;
            octx.fillRect(0, 0, w, h);
            octx.restore();
          }
        }
      }

      if (!fastPrecision && cam.zoom <= 8) {
        octx.save();
        octx.textAlign = 'center';
        octx.textBaseline = 'middle';
        octx.fillStyle = gaslamp ? 'rgba(56, 44, 34, 0.34)' : 'rgba(58, 45, 36, 0.32)';
        for (let i = 0; i < OCEAN_LABELS.length; i++) {
          const sea = OCEAN_LABELS[i];
          const minZ = currentDim === '3d' ? sea.minZoom3d : sea.minZoom2d;
          if (cam.zoom < minZ) continue;
          const p = projectVisibleWith(proj, currentDim, sea.lon, sea.lat);
          if (!p || p[0] < 36 || p[0] > w - 36 || p[1] < 28 || p[1] > h - 28) continue;
          octx.font = `italic 500 ${sea.size}px Georgia, serif`;
          octx.fillText(sea.name, p[0], p[1]);
        }
        octx.restore();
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
        octx.strokeStyle = 'rgba(33, 25, 20, 0.56)';
        octx.lineWidth = 1.65;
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
        octx.arc(p[0], p[1], r + 1.4, 0, Math.PI * 2);
        octx.fillStyle = 'rgba(247, 240, 226, 0.9)';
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
            octx.lineWidth = 2.4;
            octx.lineJoin = 'round';
            octx.strokeStyle = 'rgba(247, 240, 226, 0.88)';
            octx.strokeText(label, lx, ly);
            octx.fillStyle = isUpazila ? '#5A4638' : '#2C2119';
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
        octx.fillStyle = '#F7F0E2';
        octx.fill();
        octx.strokeStyle = color;
        octx.lineWidth = 2.1;
        octx.stroke();

        octx.beginPath();
        octx.arc(p[0], p[1], 3.3, 0, Math.PI * 2);
        octx.fillStyle = color;
        octx.fill();

        octx.font = '700 10.5px "Courier New", monospace';
        const tw = octx.measureText(tag).width;
        const boxW = tw + 12;
        const boxH = 18;
        let bx = clamp(p[0] - boxW / 2, 12, w - boxW - 12);
        let by = p[1] < 46 ? p[1] + 12 : p[1] - 28;
        if (pinsClose) {
          by = role === 'origin' ? Math.max(12, p[1] - 30) : Math.min(h - boxH - 12, p[1] + 12);
          bx = clamp(
            role === 'origin' ? p[0] - boxW * 0.65 : p[0] - boxW * 0.35,
            12,
            w - boxW - 12
          );
        }

        octx.fillStyle = 'rgba(247, 240, 226, 0.96)';
        octx.fillRect(bx, by, boxW, boxH);
        octx.strokeStyle = color;
        octx.lineWidth = 1.2;
        octx.strokeRect(bx, by, boxW, boxH);

        octx.fillStyle = '#211914';
        octx.fillText(tag, bx + 6, by + 12.5);
      };

      drawEndpointPin(s.endpoints.from, 'origin', fromPt);
      drawEndpointPin(s.endpoints.to, 'destination', toPt);

      if (currentDim === '2d') {
        drawNeatlineFrame(octx, w, h, gaslamp);
      } else {
        octx.strokeStyle = 'rgba(33, 25, 20, 0.32)';
        octx.lineWidth = 1;
        octx.strokeRect(5.5, 5.5, w - 11, h - 11);
      }

      return off;
    };

    const syncDomTelemetry = (t: number, projScale: number, centerLat: number, nowPerf: number) => {
      const s = stateRef.current;
      const clampedT = clamp(t, 0, 1);
      const clockMs = getNowMs();
      const pct =
        s.live && s.activeLetter
          ? computeTransitProgress(s.activeLetter.sentAtMs, s.activeLetter.arrivesAtMs, clockMs).percent
          : Math.round(clampedT * 100);
      const cam = cameraRef.current;

      const bar = computeScalebar(projScale, centerLat, s.dim, 84);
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

      if (s.inTransitItems.length > 0 && nowPerf - lastChipSyncMsRef.current >= 950) {
        lastChipSyncMsRef.current = nowPerf;
        for (let i = 0; i < s.inTransitItems.length; i++) {
          const item = s.inTransitItems[i];
          const el = chipPctDomRefs.current[item.letter.id];
          if (!el) continue;
          const itemPct = computeTransitProgress(
            item.letter.sentAtMs,
            item.letter.arrivesAtMs,
            clockMs
          ).percent;
          const txt = `${itemPct}%`;
          if (el.textContent !== txt) el.textContent = txt;
        }
      }

      if (lastReportedPctRef.current !== pct) {
        lastReportedPctRef.current = pct;
        const [lon, lat] = s.routeInterpolator(clampedT);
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
          scrubberDomRef.current.parentElement?.style.setProperty('--slider-pct', String(pct));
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
          ? 70
          : 42
        : lowPowerRef.current
          ? 40
          : 28;
      if (!isInteracting && !dirtyRef.current && now - lastPlaybackDraw < frameBudgetMs) {
        if (s.playing || s.live || s.isAllInTransit) {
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

      let t = progressRef.current;
      const clockMs = getNowMs();
      if (s.isAllInTransit) {
        pulseRef.current = (pulseRef.current + dt * 0.7) % 1;
        needsNextFrame = true;
      } else if (s.live && s.activeLetter) {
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
      } else if (
        !dragRef.current.active &&
        cameraModeRef.current === 'follow' &&
        s.hasActiveRoute &&
        !s.isAllInTransit
      ) {
        const [targetLon, targetLat] = s.routeInterpolator(t);
        const dLon = shortestLonDelta(cam.lon, targetLon);
        const dLat = clamp(targetLat, -78, 78) - cam.lat;
        if (Math.abs(dLon) > 0.0006 || Math.abs(dLat) > 0.0006) {
          const smooth = 1 - Math.exp(-dt * 8);
          cam.lon = normalizeLon(cam.lon + dLon * smooth);
          cam.lat = clamp(cam.lat + dLat * smooth, -78, 78);
          dirtyRef.current = true;
        }
      }

      const { w, h } = stageSizeRef.current;
      const maxDpr = isInteracting ? (lowPowerRef.current ? 1.25 : 1.5) : 2;
      const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const { proj, projScale, centerLat } = buildProjection(w, h, s.dim, isInteracting);
      const baseCanvas = renderBaseLayer(
        w,
        h,
        dpr,
        proj,
        projScale,
        s.dim,
        s.gaslampEnabled,
        isInteracting
      );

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
        drawWake('rgba(247, 240, 226, 0.88)', 4.4);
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
            ctx.fillStyle = '#F7F0E2';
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
            ctx.fillStyle = '#F7F0E2';
            ctx.fill();
            ctx.beginPath();
            ctx.arc(cPt[0], cPt[1], 3.4, 0, Math.PI * 2);
            ctx.fillStyle = '#AF8E4B';
            ctx.fill();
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

      syncDomTelemetry(t, projScale, centerLat, now);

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
  }, [buildProjection, ensureDetailedGeometry, getNowMs]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      updateCameraMode('free');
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
  }, [buildProjection, updateCameraMode]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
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
        updateCameraMode('free');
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
    },
    [updateCameraMode]
  );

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
          updateCameraMode('free');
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
    [buildProjection, updateCameraMode]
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
            updateCameraMode('free');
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
    [tweenCameraTo, updateCameraMode]
  );

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      updateCameraMode('free');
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
    [buildProjection, tweenCameraTo, updateCameraMode]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLCanvasElement>) => {
      const s = stateRef.current;
      const cam = cameraRef.current;
      const step = 12 / Math.max(1, cam.zoom);
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        updateCameraMode('free');
        tweenCameraTo(
          {
            lon: cam.lon,
            lat: cam.lat,
            zoom: clamp(cam.zoom * 1.35, ATLAS_ZOOM_LIMITS[s.dim].min, ATLAS_ZOOM_LIMITS[s.dim].max),
          },
          220
        );
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        updateCameraMode('free');
        tweenCameraTo(
          {
            lon: cam.lon,
            lat: cam.lat,
            zoom: clamp(cam.zoom / 1.35, ATLAS_ZOOM_LIMITS[s.dim].min, ATLAS_ZOOM_LIMITS[s.dim].max),
          },
          220
        );
      } else if (e.key === '0') {
        e.preventDefault();
        updateCameraMode('auto');
        tweenCameraTo(computeCameraTarget(s.endpoints, s.dim, 'world', 'route'), 360);
      } else if (e.key === ' ') {
        e.preventDefault();
        setLive(false);
        setPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateCameraMode('free');
        tweenCameraTo({ lon: cam.lon - step, lat: cam.lat, zoom: cam.zoom }, 160);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateCameraMode('free');
        tweenCameraTo({ lon: cam.lon + step, lat: cam.lat, zoom: cam.zoom }, 160);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateCameraMode('free');
        tweenCameraTo({ lon: cam.lon, lat: cam.lat + step * 0.75, zoom: cam.zoom }, 160);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateCameraMode('free');
        tweenCameraTo({ lon: cam.lon, lat: cam.lat - step * 0.75, zoom: cam.zoom }, 160);
      }
    },
    [tweenCameraTo, updateCameraMode]
  );

  const routeOptions = useMemo<AtlasOption[]>(() => {
    const now = getNowMs();
    const opts: AtlasOption[] = [];
    if (inTransitItems.length > 0) {
      opts.push({
        id: 'all_in_transit',
        label: `All In-Transit (${inTransitItems.length})`,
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [letters, safeDraftRoute, arrivalEpoch, inTransitItems.length, getNowMs]);

  const transitLog = useMemo(() => {
    const pct = milestoneStage === 3 ? 100 : milestoneStage === 2 ? 70 : milestoneStage === 1 ? 35 : 5;
    return buildHistoricalTransitLog(endpoints, pct);
  }, [endpoints, milestoneStage]);

  const activeRelayStep = useMemo(
    () => transitLog.find((step) => step.status === 'active') || transitLog[transitLog.length - 1] || null,
    [transitLog]
  );

  const initialCoords = useMemo(
    () => formatLatLng(endpoints.from.lng, endpoints.from.lat),
    [endpoints.from]
  );

  const zoomStep = useCallback(
    (factor: number) => {
      updateCameraMode('free');
      const cam = cameraRef.current;
      const { min: minZ, max: maxZ } = ATLAS_ZOOM_LIMITS[dim];
      tweenCameraTo({ lon: cam.lon, lat: cam.lat, zoom: clamp(cam.zoom * factor, minZ, maxZ) }, 240);
    },
    [dim, tweenCameraTo, updateCameraMode]
  );

  const centerOnCarrier = useCallback(() => {
    if (!hasActiveRoute || isAllInTransit) {
      updateCameraMode('auto');
      tweenCameraTo(computeCameraTarget(endpoints, dim, 'world', 'route'), 360);
      return;
    }
    const [lon, lat] = routeInterpolator(progressRef.current);
    updateCameraMode('follow');
    tweenCameraTo(
      {
        lon,
        lat,
        zoom: Math.max(cameraRef.current.zoom, dim === '3d' ? 2.1 : 3.8),
      },
      360
    );
  }, [dim, endpoints, hasActiveRoute, isAllInTransit, routeInterpolator, tweenCameraTo, updateCameraMode]);

  const resetCamera = useCallback(() => {
    updateCameraMode('auto');
    tweenCameraTo(computeCameraTarget(endpoints, dim, 'world', 'route'), 380);
  }, [endpoints, dim, tweenCameraTo, updateCameraMode]);

  const jumpToProgress = useCallback((pct: number) => {
    const clamped = clamp(pct, 0, 100);
    setPlaying(false);
    setLive(false);
    progressRef.current = clamped / 100;
    lastReportedPctRef.current = -1;
    dirtyRef.current = true;
    scheduleRenderRef.current();
  }, []);

  const handlePrimaryMotionToggle = useCallback(() => {
    if (isActiveLetterInTransit) {
      if (live) {
        setLive(false);
        setPlaying(false);
      } else {
        setPlaying(false);
        setLive(true);
      }
      return;
    }
    setLive(false);
    setPlaying((p) => !p);
  }, [isActiveLetterInTransit, live]);

  const hudHeadline = !geoReady
    ? status
    : hasActiveRoute
      ? isAllInTransit
        ? `${inTransitItems.length} Live Dispatch${inTransitItems.length === 1 ? '' : 'es'}${hiddenInTransitCount > 0 ? ` · ${hiddenInTransitCount} private` : ''}`
        : `${endpoints.carrier} · ${endpoints.distanceKm.toLocaleString()} km`
      : hiddenInTransitCount > 0
        ? `${hiddenInTransitCount} private ${hiddenInTransitCount === 1 ? 'route' : 'routes'} hidden`
        : status;

  return (
    <div className="atlas-shell atlas-v2">
      <div className="atlas-controls atlas-v2-toolbar">
        <div className="atlas-route-slot">
          <AtlasRouteDropdown
            routeId={routeId}
            options={routeOptions}
            onChange={(id) => {
              setRouteId(id);
              progressRef.current = 0;
              lastReportedPctRef.current = -1;
              if (id === 'all_in_transit') {
                setLive(true);
                setPlaying(false);
              } else {
                const picked = letters.find((l) => l.id === id);
                if (picked && picked.arrivesAtMs > getNowMs()) {
                  setLive(true);
                  setPlaying(false);
                } else {
                  setLive(false);
                }
              }
              if (id !== 'desk_draft' && id !== 'atlas_overview') onSelectLetter?.(id);
            }}
          />
        </div>
        <div className="atlas-quick-actions">
          <SegmentedControl
            className="atlas-dim-seg"
            ariaLabel="Map Dimension"
            size="sm"
            variant="wax"
            value={dim}
            onChange={setDim}
            options={[
              { value: '2d', label: '2D' },
              { value: '3d', label: '3D' },
            ]}
          />

          {isAllInTransit ? (
            <span id="atlasLiveBtn" className="atlas-live-pill active" aria-live="polite">
              <span className="atlas-live-dot" aria-hidden="true" />
              Live
            </span>
          ) : (
            <button
              type="button"
              id="atlasPlayBtn"
              className={`icon-btn atlas-motion-btn${(isActiveLetterInTransit && live) || (!isActiveLetterInTransit && playing) ? ' active' : ''}`}
              aria-pressed={(isActiveLetterInTransit && live) || (!isActiveLetterInTransit && playing)}
              disabled={!hasActiveRoute}
              title={
                isActiveLetterInTransit
                  ? live
                    ? 'Tracking live carrier position (click to pause)'
                    : 'Resume live carrier tracking'
                  : playing
                    ? 'Pause route preview'
                    : 'Play route preview'
              }
              onClick={handlePrimaryMotionToggle}
            >
              {isActiveLetterInTransit ? (
                <>
                  <span className={`atlas-live-dot${live ? ' pulsing' : ''}`} aria-hidden="true" />
                  <span>{live ? 'Live' : 'Resume'}</span>
                </>
              ) : (
                <span>{playing ? 'Pause' : 'Play'}</span>
              )}
            </button>
          )}
        </div>
      </div>

      <div
        id="atlasStage"
        ref={stageRef}
        className="atlas-stage atlas-v2-stage"
        data-testid="atlas-stage"
        data-dim={dim}
        data-geo-ready={geoReady ? 'true' : 'false'}
        data-camera-mode={cameraMode}
      >
        <canvas
          id="atlasCanvas"
          ref={canvasRef}
          className="atlas-canvas atlas-canvas-interactive"
          tabIndex={0}
          role="img"
          aria-label={`Interactive ${dim === '3d' ? '3D Globe' : '2D Atlas'} showing ${shortCityName(endpoints.from)} to ${shortCityName(endpoints.to)}`}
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

        <div id="atlasOverlayBadge" className="atlas-overlay-badge atlas-v2-hud">
          <span className="atlas-v2-hud-text">{hudHeadline}</span>
          <span className="atlas-v2-hud-sep" aria-hidden="true">·</span>
          <span ref={zoomLabelDomRef} className="atlas-v2-hud-zoom">1.0×</span>
        </div>

        <div className="atlas-zoom-controls atlas-v2-controls-stack" role="group" aria-label="Map Controls">
          <IconButton
            id="atlasZoomInBtn"
            variant="outline"
            size="sm"
            className="atlas-overlay-icon-btn"
            aria-label="Zoom in"
            title="Zoom In (+)"
            onClick={() => zoomStep(1.55)}
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 4.5v11M4.5 10h11" />
            </svg>
          </IconButton>
          <IconButton
            id="atlasZoomOutBtn"
            variant="outline"
            size="sm"
            className="atlas-overlay-icon-btn"
            aria-label="Zoom out"
            title="Zoom Out (-)"
            onClick={() => zoomStep(1 / 1.55)}
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4.5 10h11" />
            </svg>
          </IconButton>
          <IconButton
            id="atlasCenterBtn"
            variant={cameraMode === 'follow' ? 'primary' : 'outline'}
            size="sm"
            active={cameraMode === 'follow'}
            className={`atlas-overlay-icon-btn${cameraMode === 'follow' ? ' is-following' : cameraMode === 'free' && hasActiveRoute && !isAllInTransit ? ' is-recenter' : ''}`}
            aria-label={cameraMode === 'follow' ? 'Following carrier' : 'Follow and recenter on carrier'}
            aria-pressed={cameraMode === 'follow'}
            title={cameraMode === 'follow' ? 'Following carrier (pan to explore freely)' : 'Follow & Recenter on Carrier'}
            onClick={centerOnCarrier}
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="10" cy="10" r="5.5" />
              <circle cx="10" cy="10" r="1.6" fill="currentColor" stroke="none" />
              <path d="M10 2.2v2.2M10 15.6v2.2M2.2 10h2.2M15.6 10h2.2" />
            </svg>
          </IconButton>
          <IconButton
            id="atlasResetBtn"
            variant="outline"
            size="sm"
            className="atlas-overlay-icon-btn"
            aria-label="Fit full route"
            title="Fit Full Route (0)"
            onClick={resetCamera}
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4" />
            </svg>
          </IconButton>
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
                  ? 'Origin Post Office · Tap to focus'
                  : tooltip.role === 'destination'
                    ? 'Destination Post Office · Tap to focus'
                    : `${tooltip.distFromOriginKm.toLocaleString()} km from ${shortCityName(endpoints.from)} · Tap to inspect`}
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

        <div className="atlas-compass atlas-v2-compass" aria-hidden="true">
          <svg width="36" height="36" viewBox="0 0 42 42" fill="none">
            <circle cx="21" cy="21" r="18.5" className="atlas-compass-ring" strokeWidth="1" strokeDasharray="2 2" />
            <polygon points="21,4 24.2,21 21,18.2 17.8,21" className="atlas-compass-north" />
            <polygon points="21,38 24.2,21 21,23.8 17.8,21" className="atlas-compass-south" />
            <polygon points="38,21 21,23.2 23.4,21 21,18.8" className="atlas-compass-axis" />
            <polygon points="4,21 21,23.2 18.6,21 21,18.8" className="atlas-compass-axis" />
            <circle cx="21" cy="21" r="2.2" className="atlas-compass-hub" strokeWidth="1" />
            <text x="21" y="10.5" textAnchor="middle" fontFamily="serif" fontSize="6.5" fontWeight="700" className="atlas-compass-label">
              N
            </text>
          </svg>
        </div>
      </div>

      {inTransitItems.length > 0 && (
        <div className="atlas-intransit-strip atlas-v2-chips" aria-label="In-Transit Dispatches">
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
            const pct = computeTransitProgress(
              item.letter.sentAtMs,
              item.letter.arrivesAtMs,
              getNowMs()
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
                  {shortCityName(item.from)} → {shortCityName(item.to)} ·{' '}
                  <span
                    ref={(el) => {
                      chipPctDomRefs.current[item.letter.id] = el;
                    }}
                  >
                    {pct}%
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="atlas-summary-card">
        <div className="atlas-summary-head">
          <div className="atlas-summary-main">
            <div id="telRoute" className="atlas-summary-route">
              {isAllInTransit
                ? `All In-Transit Mail (${inTransitItems.length})`
                : hasActiveRoute
                  ? `${shortCityName(endpoints.from)} → ${shortCityName(endpoints.to)}`
                  : 'Dakbaksho Route Atlas'}
            </div>
            <div id="telCarrier" className="atlas-summary-meta">
              {isAllInTransit
                ? `${inTransitItems.length} active ${inTransitItems.length === 1 ? 'dispatch' : 'dispatches'} · Tap a chip to inspect`
                : hasActiveRoute
                  ? `${endpoints.carrier} · ${endpoints.distanceKm.toLocaleString()} km`
                  : hiddenInTransitCount > 0
                    ? `Private mail in transit (${hiddenInTransitCount}) · City locations concealed`
                    : 'Address a letter to plot its dispatch route'}
            </div>
          </div>
          <div className="atlas-summary-right">
            <div id="telProgress" ref={progressDomRef} className="atlas-summary-progress">
              {isAllInTransit
                ? 'Live'
                : hasActiveRoute
                  ? `0%${endpoints.totalHours ? ` · ${formatDurationMinutes(endpoints.totalMinutes)}` : ''}`
                  : '—'}
            </div>
            <div id="telCoords" ref={coordsDomRef} className="atlas-summary-coords">
              {isAllInTransit ? 'Multi-Route' : initialCoords}
            </div>
          </div>
        </div>

        {hasActiveRoute && !isAllInTransit && (
          <div className="atlas-summary-scrubber">
            <Slider
              id="atlasScrubber"
              ref={scrubberDomRef}
              min={0}
              max={100}
              defaultValue={0}
              tone="wax"
              aria-label="Scrub letter position along route"
              onInput={(e) => {
                const v = Number(e.currentTarget.value);
                jumpToProgress(v);
              }}
            />
          </div>
        )}

        {hasActiveRoute && (
          <div className="atlas-summary-log-wrap">
            <button
              type="button"
              className="atlas-log-toggle"
              aria-expanded={logExpanded}
              aria-controls="transitLogList"
              onClick={() => setLogExpanded((v) => !v)}
            >
              <span className="atlas-log-toggle-left">
                <span className="atlas-log-toggle-kicker">Transit Log</span>
                {activeRelayStep && (
                  <span className="atlas-log-toggle-preview">{activeRelayStep.title}</span>
                )}
              </span>
              <span className="atlas-log-toggle-right">
                <ChevronDownIcon className={`btn-svg-ico btn-ico-xs atlas-log-chevron${logExpanded ? ' is-open' : ''}`} />
              </span>
            </button>

            <div
              className={`atlas-log-collapse${logExpanded ? ' is-open' : ''}`}
              aria-hidden={!logExpanded}
              inert={!logExpanded}
            >
              <div className="atlas-log-collapse-inner">
                <div id="transitLogList" className="atlas-timeline" role="list" aria-label="Transit milestones">
                  {transitLog.map((step, idx) => (
                    <div
                      key={step.id}
                      className={`atlas-timeline-item is-${step.status}${idx === transitLog.length - 1 ? ' is-last' : ''}`}
                      role="listitem"
                    >
                      <span className="atlas-timeline-rail" aria-hidden="true">
                        <span className="atlas-timeline-node">
                          {step.status === 'done' ? (
                            <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M2.5 6.2L5 8.7L9.5 3.5" />
                            </svg>
                          ) : null}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="atlas-timeline-btn"
                        aria-current={step.status === 'active' ? 'step' : undefined}
                        onClick={() => jumpToProgress(step.threshold)}
                      >
                        <span className="atlas-timeline-copy">
                          <span className="atlas-timeline-title">{step.title}</span>
                          <span className="atlas-timeline-meta">{step.detail}</span>
                        </span>
                        <span className="atlas-timeline-pct">{step.threshold}%</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
