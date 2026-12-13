import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { hasLocation, type Library } from '@/domain/libraries';

/** Roughly the centre of Bengaluru, used before any library is pinned. */
const BENGALURU_CENTER: L.LatLngTuple = [12.9716, 77.5946];

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function markerColour() {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
  return value || '#2f4a7a';
}

/**
 * An OpenStreetMap tile map with one dot per library that has real coordinates.
 * Libraries without coordinates are not drawn; the page lists them separately.
 */
export function LibraryMap({
  libraries,
  label,
  zoom,
  className,
}: {
  libraries: Library[];
  label: string;
  zoom?: number;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, { center: BENGALURU_CENTER, zoom: zoom ?? 11, scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [zoom]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    const pinned = libraries.filter(hasLocation);
    const colour = markerColour();
    for (const lib of pinned) {
      L.circleMarker([lib.lat, lib.lng], { radius: 8, color: colour, weight: 2, fillColor: colour, fillOpacity: 0.55 })
        .bindPopup(
          `<strong>${escapeHtml(lib.name)}</strong>${lib.area ? `<br>${escapeHtml(lib.area)}` : ''}<br><a href="#/libraries/${encodeURIComponent(lib.id)}">Open library page</a>`,
        )
        .bindTooltip(lib.name)
        .addTo(layer);
    }
    const [only] = pinned;
    if (pinned.length === 1 && only) map.setView([only.lat, only.lng], zoom ?? 15);
    else if (pinned.length > 1) map.fitBounds(L.latLngBounds(pinned.map((l) => [l.lat, l.lng] as L.LatLngTuple)), { padding: [24, 24], maxZoom: 15 });
  }, [libraries, zoom]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={label}
      data-testid="library-map"
      className={className ?? 'isolate h-[22rem] w-full overflow-hidden rounded-xl border sm:h-[28rem]'}
    />
  );
}
