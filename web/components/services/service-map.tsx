'use client';

import { useEffect, useRef } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import type { PublicService } from '@/lib/types';

type MapLibre = typeof import('maplibre-gl');

// Depending on the bundler the API is on `default` or the module itself. MapLibre 6 loads
// its web worker from a separate file, copied to public/ on npm install
// (scripts/copy-maplibre-worker.mjs), the same way as components/maps/LiveMap.tsx.
async function loadMaplibre(): Promise<MapLibre> {
  const mod = (await import('maplibre-gl')) as MapLibre & { default?: MapLibre };
  const lib = mod.default ?? mod;
  lib.setWorkerUrl('/maplibre-gl-worker.mjs');
  return lib;
}

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const ADDIS: [number, number] = [38.7578, 9.0108];

interface Props {
  services: PublicService[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  me?: { lat: number; lng: number } | null;
  className?: string;
  zoom?: number;
}

/** OpenFreeMap + MapLibre map (free, no API key). */
export function ServiceMap({ services, selectedId, onSelect, me, className, zoom = 11.5 }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Map<string, Marker>>(new Map());
  const meMarkerRef = useRef<Marker | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    const markers = markersRef.current;
    (async () => {
      const maplibre = await loadMaplibre();
      if (cancelled || !containerRef.current) return;
      const first = services.find((s) => s.lat != null && s.lng != null);
      mapRef.current = new maplibre.Map({
        container: containerRef.current,
        style: STYLE_URL,
        center: services.length === 1 && first ? [first.lng!, first.lat!] : ADDIS,
        zoom,
        attributionControl: { compact: true },
      });
      mapRef.current.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
      renderMarkers(maplibre);
    })();
    // The map may start hidden (mobile list view); resize it when it becomes visible.
    const observer = new ResizeObserver(() => mapRef.current?.resize());
    if (containerRef.current) observer.observe(containerRef.current);
    return () => {
      cancelled = true;
      observer.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      markers.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function renderMarkers(maplibre: MapLibre) {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current.clear();
    for (const s of services) {
      if (s.lat == null || s.lng == null) continue;
      const el = document.createElement('button');
      el.type = 'button';
      el.setAttribute('aria-label', s.name);
      el.className =
        'h-4 w-4 rounded-full border-2 border-white bg-[var(--primary)] shadow-md transition-transform';
      el.addEventListener('click', () => onSelectRef.current?.(s.id));
      const marker = new maplibre.Marker({ element: el })
        .setLngLat([s.lng, s.lat])
        .setPopup(new maplibre.Popup({ offset: 12, closeButton: false }).setText(s.name))
        .addTo(map);
      markersRef.current.set(s.id, marker);
    }
  }

  // Refresh markers when the list changes.
  useEffect(() => {
    if (!mapRef.current) return;
    loadMaplibre().then(renderMarkers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [services]);

  // Highlight and fly to the selected service.
  useEffect(() => {
    markersRef.current.forEach((marker, id) => {
      const el = marker.getElement();
      el.style.transform = '';
      el.classList.toggle('scale-150', id === selectedId);
      el.style.zIndex = id === selectedId ? '2' : '';
    });
    const s = services.find((x) => x.id === selectedId);
    if (s && s.lat != null && s.lng != null && mapRef.current) {
      mapRef.current.flyTo({ center: [s.lng, s.lat], zoom: Math.max(mapRef.current.getZoom(), 13) });
    }
  }, [selectedId, services]);

  // Her own position (never sent anywhere).
  useEffect(() => {
    if (!me || !mapRef.current) return;
    loadMaplibre().then((maplibre) => {
      meMarkerRef.current?.remove();
      const el = document.createElement('div');
      el.className = 'h-3.5 w-3.5 rounded-full border-2 border-white bg-[var(--secondary)] shadow-md';
      meMarkerRef.current = new maplibre.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(mapRef.current!);
    });
  }, [me]);

  // MapLibre gives its canvas its own labelled region; a second "Map" landmark would be a duplicate.
  return <div ref={containerRef} className={className} />;
}
