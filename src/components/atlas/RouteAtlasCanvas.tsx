'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { feature } from 'topojson-client';
import { CITIES, getCityById } from '@/lib/constants/cities';
import { formatDurationHours, formatLatLng } from '@/lib/postal/transit';
import type { LetterRecord } from '@/types/postal';

type AtlasDim = '2d' | '3d';
type AtlasScale = 'world' | 'country' | 'city';
type AtlasFocus = 'route' | 'sender' | 'receiver';

function AtlasRouteDropdown({
  routeId,
  options,
  onChange,
}: {
  routeId: string;
  options: { id: string; label: string; region: string }[];
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const current = options.find((o) => o.id === routeId) || options[0];

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="custom-dropdown atlas-route-select" id="atlasRouteDropdown" ref={rootRef}>
      <button
        type="button"
        className={`dropdown-trigger${open ? ' open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Atlas route"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="dropdown-trigger-text">{current?.label || 'Select Route'}</span>
        <span className="dropdown-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      <div className={`dropdown-menu${open ? ' open' : ''}`}>
        <ul className="dropdown-list" role="listbox">
          {options.map((o) => (
            <li
              key={o.id}
              role="option"
              aria-selected={o.id === routeId}
              className={`dropdown-item${o.id === routeId ? ' selected' : ''}`}
              onClick={() => {
                onChange(o.id);
                setOpen(false);
              }}
            >
              <span>{o.label}</span>
              <span className="dropdown-item-region">{o.region}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function RouteAtlasCanvas({
  letters,
  draftRoute,
  selectedLetterId,
  onSelectLetter,
}: {
  letters: LetterRecord[];
  draftRoute?: { senderCity: string; recipientCity: string; carrier?: string; distanceKm?: number } | null;
  selectedLetterId?: string | null;
  onSelectLetter?: (id: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dim, setDim] = useState<AtlasDim>('2d');
  const [scale, setScale] = useState<AtlasScale>('world');
  const [focus, setFocus] = useState<AtlasFocus>('route');
  const [playing, setPlaying] = useState(true);
  const [live, setLive] = useState(false);
  const [progress, setProgress] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [routeId, setRouteId] = useState<string>(selectedLetterId || letters[0]?.id || 'desk_draft');
  const [status, setStatus] = useState('Loading 1886 Cartographic Atlas...');
  const animRef = useRef(0);

  useEffect(() => {
    if (selectedLetterId) setRouteId(selectedLetterId);
  }, [selectedLetterId]);

  const activeLetter = useMemo(() => {
    if (routeId === 'desk_draft') return null;
    return letters.find((l) => l.id === routeId) || null;
  }, [letters, routeId]);

  const endpoints = useMemo(() => {
    if (activeLetter) {
      return {
        from: getCityById(activeLetter.senderCity),
        to: getCityById(activeLetter.recipientCity),
        carrier: activeLetter.carrier,
        distanceKm: activeLetter.distanceKm,
        totalHours: activeLetter.totalHours,
      };
    }
    if (draftRoute) {
      return {
        from: getCityById(draftRoute.senderCity),
        to: getCityById(draftRoute.recipientCity),
        carrier: draftRoute.carrier || 'Ocean Mail Steamer',
        distanceKm: draftRoute.distanceKm || 0,
        totalHours: 0,
      };
    }
    return {
      from: getCityById('dhaka'),
      to: getCityById('london'),
      carrier: 'Ocean Mail Steamer',
      distanceKm: 0,
      totalHours: 0,
    };
  }, [activeLetter, draftRoute]);

  useEffect(() => {
    let rafId = 0;
    let landFeature: GeoJSON.FeatureCollection | null = null;
    let rotate = -45;

    fetch('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json')
      .then((r) => r.json())
      .then((topo) => {
        landFeature = feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection;
        setStatus('1886 Cartographic Atlas Ready');
      })
      .catch(() => setStatus('Atlas coastline unavailable — plotting cities only'));

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || 800;
      const h = 440;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#E5D5B6';
      ctx.fillRect(0, 0, w, h);

      const baseScale =
        scale === 'city' ? w / 2.2 : scale === 'country' ? w / 3.6 : w / 6.3;
      const focusLon =
        focus === 'sender'
          ? endpoints.from.lng
          : focus === 'receiver'
            ? endpoints.to.lng
            : (endpoints.from.lng + endpoints.to.lng) / 2;
      const focusLat =
        focus === 'sender'
          ? endpoints.from.lat
          : focus === 'receiver'
            ? endpoints.to.lat
            : (endpoints.from.lat + endpoints.to.lat) / 2;

      const proj =
        dim === '3d'
          ? d3
              .geoOrthographic()
              .scale(h * 0.42 * zoom)
              .translate([w / 2, h / 2])
              .rotate([-focusLon + (playing ? rotate * 0.15 : 0), -focusLat * 0.35, 0])
          : d3
              .geoEquirectangular()
              .scale(baseScale * zoom)
              .translate([w / 2, h / 2])
              .center([focusLon, focusLat]);

      const path = d3.geoPath(proj, ctx);
      if (landFeature) {
        ctx.beginPath();
        path(landFeature);
        ctx.fillStyle = '#F6EFE0';
        ctx.fill();
        ctx.strokeStyle = '#534438';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      const interp = d3.geoInterpolate(
        [endpoints.from.lng, endpoints.from.lat],
        [endpoints.to.lng, endpoints.to.lat]
      );
      const t = live && activeLetter
        ? Math.min(
            0.99,
            Math.max(
              0,
              (Date.now() - activeLetter.sentAtMs) /
                Math.max(1, activeLetter.arrivesAtMs - activeLetter.sentAtMs)
            )
          )
        : progress / 100;

      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const p = proj(interp(i / 64));
        if (!p) continue;
        if (i === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
      ctx.strokeStyle = '#86201D';
      ctx.lineWidth = 2;
      ctx.stroke();

      const cur = interp(t);
      const pt = proj(cur);
      if (pt) {
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 5, 0, Math.PI * 2);
        ctx.fillStyle = '#86201D';
        ctx.fill();
      }

      CITIES.filter((c) => c.hub).forEach((city) => {
        const hp = proj([city.lng, city.lat]);
        if (!hp) return;
        ctx.beginPath();
        ctx.arc(hp[0], hp[1], 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#211914';
        ctx.fill();
      });

      if (playing && !live) {
        animRef.current = (animRef.current + 0.002) % 1;
        setProgress(Math.round(animRef.current * 100));
        if (dim === '3d') rotate += 0.25;
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [dim, scale, focus, playing, live, zoom, progress, endpoints, activeLetter]);

  const routeOptions = useMemo(() => {
    const opts: { id: string; label: string; region: string }[] = [
      {
        id: 'desk_draft',
        label: draftRoute
          ? `${getCityById(draftRoute.senderCity).name.split(' (')[0]} → ${getCityById(draftRoute.recipientCity).name.split(' (')[0]}`
          : 'Current Desk Draft Route',
        region: 'DRAFT',
      },
    ];
    letters.forEach((l) => {
      opts.push({
        id: l.id,
        label: `${getCityById(l.senderCity).name.split(' (')[0]} → ${getCityById(l.recipientCity).name.split(' (')[0]}`,
        region: l.arrivesAtMs > Date.now() ? 'IN TRANSIT' : l.archived ? 'KEEPSAKE' : 'DELIVERED',
      });
    });
    return opts;
  }, [letters, draftRoute]);

  const curCoords = useMemo(() => {
    const interp = d3.geoInterpolate(
      [endpoints.from.lng, endpoints.from.lat],
      [endpoints.to.lng, endpoints.to.lat]
    );
    const [lon, lat] = interp(progress / 100);
    return formatLatLng(lon, lat);
  }, [endpoints, progress]);

  return (
    <div className="atlas-shell">
      <div className="atlas-controls">
        <div className="atlas-control-group">
          <AtlasRouteDropdown
            routeId={routeId}
            options={routeOptions}
            onChange={(id) => {
              setRouteId(id);
              if (id !== 'desk_draft') onSelectLetter?.(id);
            }}
          />
        </div>
        <div className="atlas-control-group">
          <div className="seg-group" role="group" aria-label="Map Dimension">
            <button type="button" className={`seg-btn${dim === '2d' ? ' active' : ''}`} onClick={() => setDim('2d')}>
              2D Atlas
            </button>
            <button type="button" className={`seg-btn${dim === '3d' ? ' active' : ''}`} onClick={() => setDim('3d')}>
              3D Globe
            </button>
          </div>
          <div className="seg-group" role="group" aria-label="Map Zoom Scale">
            {(['world', 'country', 'city'] as AtlasScale[]).map((s) => (
              <button
                key={s}
                type="button"
                className={`seg-btn${scale === s ? ' active' : ''}`}
                onClick={() => setScale(s)}
              >
                {s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
          <div className="seg-group" role="group" aria-label="Auto-Zoom Postal Focus">
            {(
              [
                ['route', 'Full Route'],
                ['sender', 'Sender Code'],
                ['receiver', 'Receiver Code'],
              ] as [AtlasFocus, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`seg-btn${focus === id ? ' active' : ''}`}
                onClick={() => setFocus(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="atlas-control-group">
          <button
            type="button"
            id="atlasPlayBtn"
            className={`icon-btn${playing ? ' active' : ''}`}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? 'Pause Voyage' : 'Play Voyage'}
          </button>
          <button
            type="button"
            id="atlasLiveBtn"
            className={`icon-btn${live ? ' active' : ''}`}
            onClick={() => setLive((v) => !v)}
          >
            Live Position
          </button>
        </div>
      </div>

      <div id="atlasStage" className="atlas-stage">
        <canvas id="atlasCanvas" ref={canvasRef} className="atlas-canvas" aria-label="Interactive 1886 Postal Route Map" />
        <div id="atlasOverlayBadge" className="atlas-overlay-badge">
          {status}
        </div>
        <div id="atlasBulletin" className="atlas-bulletin">
          1886 Dispatch Bulletin · {endpoints.carrier} · {endpoints.distanceKm.toLocaleString()} km
        </div>
        <div className="atlas-zoom-controls" aria-label="Map Zoom Controls">
          <button type="button" id="atlasZoomInBtn" className="atlas-zoom-btn" onClick={() => setZoom((z) => Math.min(4, z + 0.2))}>
            +
          </button>
          <button type="button" id="atlasZoomOutBtn" className="atlas-zoom-btn" onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}>
            −
          </button>
          <button type="button" id="atlasCenterBtn" className="atlas-zoom-btn" onClick={() => setZoom(1)} title="Center on Letter">
            ⌂
          </button>
        </div>
        <div id="atlasScalebar" className="atlas-scalebar" aria-hidden="true">
          <span id="scalebarRule" className="scalebar-rule" style={{ width: 56 }} />
          <span id="scalebarLabel">1,000 km</span>
        </div>
        <div id="atlasHint" className="atlas-hint">
          {dim === '2d' ? '2D Atlas · Scale & Focus controls active' : '3D Globe · Voyage rotation active'}
        </div>
      </div>

      <div className="atlas-telemetry">
        <div className="telemetry-cell">
          <span className="field-caption">Active Dispatch Route</span>
          <div id="telRoute" className="telemetry-value">
            {endpoints.from.name.split(' (')[0]} → {endpoints.to.name.split(' (')[0]}
          </div>
        </div>
        <div className="telemetry-cell">
          <span className="field-caption">1886 Carrier &amp; Distance</span>
          <div id="telCarrier" className="telemetry-value">
            {endpoints.carrier} · {endpoints.distanceKm.toLocaleString()} km
          </div>
        </div>
        <div className="telemetry-cell">
          <span className="field-caption">Letter Coordinates</span>
          <div id="telCoords" className="telemetry-value">
            {curCoords}
          </div>
        </div>
        <div className="telemetry-cell">
          <span className="field-caption">Voyage Progress</span>
          <div id="telProgress" className="telemetry-value">
            {progress}%{endpoints.totalHours ? ` · ${formatDurationHours(endpoints.totalHours)}` : ''}
          </div>
        </div>
      </div>

      <div className="atlas-scrubber-bar">
        <span className="field-caption" style={{ margin: 0 }}>
          Voyage Scrubber
        </span>
        <input
          id="atlasScrubber"
          type="range"
          min={0}
          max={100}
          value={progress}
          className="atlas-scrubber-input"
          aria-label="Scrub letter position along route"
          onChange={(e) => {
            setPlaying(false);
            setLive(false);
            const v = Number(e.target.value);
            setProgress(v);
            animRef.current = v / 100;
          }}
        />
        <span id="atlasScrubberPct" className="word-count">
          {progress}%
        </span>
      </div>

      <div className="transit-log-card">
        <h3 className="section-heading" style={{ marginBottom: 4 }}>
          1886 Historical Transit Log
        </h3>
        <div id="transitLogList" className="transit-log-list">
          <div className="transit-log-item">Departed {endpoints.from.name} by {endpoints.carrier}</div>
          <div className="transit-log-item">En route — {progress}% complete</div>
          <div className="transit-log-item">Destination {endpoints.to.name} ({endpoints.to.postCode})</div>
        </div>
      </div>
    </div>
  );
}
