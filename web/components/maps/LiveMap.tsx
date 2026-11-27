'use client';

import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, LngLatBoundsLike, MapLayerMouseEvent } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

export interface MapTrail {
  id: string;
  points: Array<{ lat: number; lng: number }>;
  active: boolean;
}

const STYLE = 'https://tiles.openfreemap.org/styles/liberty';

// Served from public/ (copied there on npm install); webpack can't bundle the worker.
maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');
const ADDIS: [number, number] = [38.7613, 9.0108];
const SOS = '#c94a63';
const MUTED = '#8a7ab8';

function geojson(trails: MapTrail[], focusId?: string | null) {
  const features: GeoJSON.Feature[] = [];
  for (const t of trails) {
    if (!t.points.length) continue;
    const coords = t.points.map((p) => [p.lng, p.lat]);
    const focused = !focusId || t.id === focusId;
    features.push({
      type: 'Feature',
      properties: { id: t.id, kind: 'trail', active: t.active, focused },
      geometry: { type: 'LineString', coordinates: coords },
    });
    features.push({
      type: 'Feature',
      properties: { id: t.id, kind: 'head', active: t.active, focused },
      geometry: { type: 'Point', coordinates: coords[coords.length - 1] },
    });
  }
  return { type: 'FeatureCollection', features } as GeoJSON.FeatureCollection;
}

function boundsOf(trails: MapTrail[]): LngLatBoundsLike | null {
  const pts = trails.flatMap((t) => t.points);
  if (!pts.length) return null;
  const lngs = pts.map((p) => p.lng);
  const lats = pts.map((p) => p.lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}

/**
 * MapLibre + OpenFreeMap map showing alert trails (line) and the latest point (dot).
 * Re-fits when the focused alert changes; keeps the user's zoom otherwise.
 */
export function LiveMap({
  trails,
  focusId,
  onSelect,
  className,
  label = 'Map of alert locations',
}: {
  trails: MapTrail[];
  focusId?: string | null;
  onSelect?: (id: string) => void;
  className?: string;
  label?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const ready = useRef(false);
  const fittedFor = useRef<string | null | undefined>(undefined);
  const latest = useRef({ trails, focusId });
  latest.current = { trails, focusId };

  useEffect(() => {
    if (!container.current) return;
    const m = new maplibregl.Map({
      container: container.current,
      style: STYLE,
      center: ADDIS,
      zoom: 12,
      attributionControl: { compact: true },
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.on('load', () => {
      m.addSource('alerts', { type: 'geojson', data: geojson(latest.current.trails, latest.current.focusId) });
      m.addLayer({
        id: 'alert-trails',
        type: 'line',
        source: 'alerts',
        filter: ['==', ['get', 'kind'], 'trail'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['case', ['get', 'active'], SOS, MUTED],
          'line-width': ['case', ['get', 'focused'], 4, 2],
          'line-opacity': ['case', ['get', 'focused'], 0.9, 0.35],
        },
      });
      m.addLayer({
        id: 'alert-heads',
        type: 'circle',
        source: 'alerts',
        filter: ['==', ['get', 'kind'], 'head'],
        paint: {
          'circle-radius': ['case', ['get', 'focused'], 9, 6],
          'circle-color': ['case', ['get', 'active'], SOS, MUTED],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 3,
        },
      });
      m.on('click', 'alert-heads', (e: MapLayerMouseEvent) => {
        const id = e.features?.[0]?.properties?.id;
        if (id && onSelect) onSelect(String(id));
      });
      m.on('mouseenter', 'alert-heads', () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', 'alert-heads', () => (m.getCanvas().style.cursor = ''));
      ready.current = true;
      sync();
    });
    map.current = m;
    return () => {
      ready.current = false;
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function sync() {
    const m = map.current;
    if (!m || !ready.current) return;
    const { trails: t, focusId: f } = latest.current;
    (m.getSource('alerts') as GeoJSONSource | undefined)?.setData(geojson(t, f));
    // Keep the newest position of the followed alert on screen as new points arrive.
    const followed = f ? t.find((x) => x.id === f) : t.find((x) => x.active);
    const head = followed?.points[followed.points.length - 1];
    if (head && fittedFor.current === f && !m.getBounds().contains([head.lng, head.lat])) {
      m.easeTo({ center: [head.lng, head.lat], duration: 600 });
    }
    if (fittedFor.current !== f) {
      const focused = f ? t.filter((x) => x.id === f) : t.filter((x) => x.active);
      const b = boundsOf(focused.length ? focused : t);
      if (b) {
        m.fitBounds(b, { padding: 60, maxZoom: 16, duration: fittedFor.current === undefined ? 0 : 600 });
        fittedFor.current = f;
      }
    }
  }

  useEffect(sync, [trails, focusId]);

  return <div ref={container} role="region" aria-label={label} className={className} />;
}
