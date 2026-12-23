import { useEffect, useMemo, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import { Crosshair, MapPin, Search, ZoomIn, ZoomOut } from 'lucide-react';
import { isMapboxConfigured, mapboxAccessToken } from '../lib/supabase';
import { BALLARI_LANDMARKS } from '../data/demoData';
import type { Department, ExcavationApplication, MapMarkerColor } from '../types/domain';
import { BALLARI_CENTER, getApplicationMarkerColor } from '../utils/workflow';
import { ApplicationStatusLabel } from './StatusText';

interface BallariMapProps {
  mode: 'select' | 'monitor';
  selectedLat?: number | null;
  selectedLng?: number | null;
  onSelectLocation?: (lat: number, lng: number, label?: string) => void;
  applications?: ExcavationApplication[];
  departments?: Department[];
  hideDeptFilter?: boolean;
  heightClass?: string;
}

const MARKER_HEX: Record<MapMarkerColor, string> = {
  green: '#16A34A',
  red: '#DC2626',
  yellow: '#D97706',
  grey: '#64748B',
};

const MARKER_LABELS: Record<MapMarkerColor, string> = {
  green: 'Active Work',
  red: 'Overdue / Critical',
  yellow: 'Approved / Pending',
  grey: 'Completed / Closed',
};

// Coordinate bounds for Ballari City fallback interactive vector grid
const BOUNDS = {
  minLat: 15.120,
  maxLat: 15.162,
  minLng: 76.900,
  maxLng: 76.942,
};

function latLngToPercent(lat: number, lng: number) {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * 100;
  const y = ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * 100;
  return {
    x: Math.max(4, Math.min(96, x)),
    y: Math.max(6, Math.min(94, y)),
  };
}

function percentToLatLng(xPercent: number, yPercent: number) {
  const lng = BOUNDS.minLng + (xPercent / 100) * (BOUNDS.maxLng - BOUNDS.minLng);
  const lat = BOUNDS.maxLat - (yPercent / 100) * (BOUNDS.maxLat - BOUNDS.minLat);
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

export function BallariMap({
  mode,
  selectedLat,
  selectedLng,
  onSelectLocation,
  applications = [],
  departments = [],
  hideDeptFilter = false,
  heightClass = 'h-[420px]',
}: BallariMapProps) {
  const mapboxReady = isMapboxConfigured();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ name: string; lat: number; lng: number; ward?: string }>
  >([]);
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [activePopupApp, setActivePopupApp] = useState<ExcavationApplication | null>(null);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  const filteredApplications = useMemo(() => {
    return applications.filter((app) => {
      if (deptFilter !== 'ALL' && app.department_id !== deptFilter) return false;
      if (statusFilter !== 'ALL' && app.status !== statusFilter) return false;
      return true;
    });
  }, [applications, deptFilter, statusFilter]);

  const deptNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departments) map.set(d.id, d.name);
    return map;
  }, [departments]);

  // Real Mapbox GL JS initialization when VITE_MAPBOX_ACCESS_TOKEN is present
  useEffect(() => {
    if (!mapboxReady || !mapContainerRef.current) return;

    mapboxgl.accessToken = mapboxAccessToken;
    const map = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [
        selectedLng ?? BALLARI_CENTER.longitude,
        selectedLat ?? BALLARI_CENTER.latitude,
      ],
      zoom: 13.5,
    });

    map.addControl(new mapboxgl.NavigationControl(), 'top-right');
    const geolocate = new mapboxgl.GeolocateControl({
      positionOptions: { enableHighAccuracy: true },
      trackUserLocation: true,
      showUserHeading: true,
    });
    map.addControl(geolocate, 'top-right');

    if (mode === 'select' && onSelectLocation) {
      map.on('click', (e) => {
        onSelectLocation(Number(e.lngLat.lat.toFixed(6)), Number(e.lngLat.lng.toFixed(6)));
      });
    }

    mapInstanceRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [mapboxReady, mode]);

  // Sync Mapbox Markers when applications or selected location change
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!mapboxReady || !map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (mode === 'select' && selectedLat != null && selectedLng != null) {
      const marker = new mapboxgl.Marker({ color: '#0F3A6E' })
        .setLngLat([selectedLng, selectedLat])
        .setPopup(
          new mapboxgl.Popup({ offset: 18 }).setHTML(
            `<div class="text-xs font-semibold text-slate-900">Selected Excavation Pin<br/><span class="font-mono text-slate-600">${selectedLat.toFixed(5)}, ${selectedLng.toFixed(5)}</span></div>`,
          ),
        )
        .addTo(map);
      markersRef.current.push(marker);
    }

    if (mode === 'monitor') {
      for (const app of filteredApplications) {
        const lat = app.last_known_latitude ?? app.latitude;
        const lng = app.last_known_longitude ?? app.longitude;
        const colorKey = getApplicationMarkerColor(app);
        const deptName = deptNameById.get(app.department_id) ?? 'Department';

        const el = document.createElement('button');
        el.type = 'button';
        el.className =
          'flex items-center gap-1 rounded-md border border-white px-2 py-1 text-[11px] font-bold text-white shadow-md';
        el.style.backgroundColor = MARKER_HEX[colorKey];
        el.textContent = app.application_number;

        const popupHtml = `
          <div style="min-width:210px;font-family:Public Sans,sans-serif;">
            <div style="font-weight:700;font-size:12px;color:#0f172a;">${app.application_number} · ${app.project_title}</div>
            <div style="font-size:11px;color:#475569;margin-top:4px;">${deptName} · ${app.road_name} (Ward ${app.ward_number})</div>
            <div style="font-size:11px;color:#0f172a;margin-top:4px;">Status: <strong>${app.status.replace('_', ' ')}</strong></div>
            <div style="font-size:11px;color:#64748b;margin-top:4px;">Coords: ${lat.toFixed(5)}, ${lng.toFixed(5)}</div>
          </div>
        `;

        const marker = new mapboxgl.Marker({ element: el })
          .setLngLat([lng, lat])
          .setPopup(new mapboxgl.Popup({ offset: 20 }).setHTML(popupHtml))
          .addTo(map);
        markersRef.current.push(marker);
      }
    }
  }, [mapboxReady, mode, selectedLat, selectedLng, filteredApplications, deptNameById]);

  const handleGeocodeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }

    if (mapboxReady) {
      try {
        const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
          `${q}, Ballari, Karnataka, India`,
        )}.json?proximity=${BALLARI_CENTER.longitude},${BALLARI_CENTER.latitude}&limit=5&access_token=${mapboxAccessToken}`;
        const resp = await fetch(url);
        const data = await resp.json();
        const features = (data.features ?? []) as Array<{
          place_name: string;
          center: [number, number];
        }>;
        setSearchResults(
          features.map((f) => ({
            name: f.place_name,
            lng: f.center[0],
            lat: f.center[1],
          })),
        );
        return;
      } catch {
        // Fallback to local Ballari landmarks
      }
    }

    const matches = BALLARI_LANDMARKS.filter(
      (l) =>
        l.name.toLowerCase().includes(q.toLowerCase()) ||
        l.ward.toLowerCase().includes(q.toLowerCase()),
    );
    setSearchResults(matches);
  };

  const handlePickSearchResult = (item: { name: string; lat: number; lng: number }) => {
    setSearchResults([]);
    setSearchQuery(item.name);
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo({ center: [item.lng, item.lat], zoom: 15 });
    }
    if (mode === 'select' && onSelectLocation) {
      onSelectLocation(item.lat, item.lng, item.name);
    }
  };

  const handleCaptureBrowserGps = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Browser Geolocation API is unavailable in this environment.');
      return;
    }
    setGeoMessage('Acquiring device GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setGeoMessage(`Captured GPS: ${lat}, ${lng} (±${Math.round(pos.coords.accuracy)}m)`);
        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo({ center: [lng, lat], zoom: 15.5 });
        }
        if (onSelectLocation) {
          onSelectLocation(lat, lng);
        }
      },
      (err) => {
        setGeoMessage(`Geolocation permission declined or unavailable (${err.message}). Click on the Ballari map instead.`);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Top Map Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <form onSubmit={handleGeocodeSearch} className="relative flex flex-1 min-w-[240px] items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Ballari roads or landmarks (e.g., Station Road, Fort)..."
              aria-label="Search Ballari roads or landmarks"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-800 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Search
          </button>

          {searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-11 z-40 rounded-lg border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
              {searchResults.map((res, idx) => (
                <button
                  key={`${res.name}-${idx}`}
                  type="button"
                  onClick={() => handlePickSearchResult(res)}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50"
                >
                  <span className="font-medium text-slate-900">{res.name}</span>
                  <span className="font-mono-tabular text-[11px] text-slate-500">
                    {res.lat.toFixed(4)}, {res.lng.toFixed(4)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'select' && (
            <button
              type="button"
              onClick={handleCaptureBrowserGps}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-800 bg-white px-3 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50 whitespace-nowrap shrink-0"
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Use Current GPS</span>
            </button>
          )}

          {mode === 'monitor' && (
            <>
              {!hideDeptFilter && (
                <select
                  aria-label="Filter map by department"
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800"
                >
                  <option value="ALL">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Filter map by work status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800"
              >
                <option value="ALL">All Statuses</option>
                <option value="WORK_IN_PROGRESS">Work In Progress</option>
                <option value="APPROVED">Approved (Not Started)</option>
                <option value="PAUSED">Paused</option>
                <option value="RESTORATION_PENDING">Restoration Pending</option>
                <option value="CLOSED">Closed / Completed</option>
              </select>
            </>
          )}
        </div>
      </div>

      {!mapboxReady && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Ballari Coordinate Grid (Demo Map Viewport):</strong> Set{' '}
            <code className="font-mono">VITE_MAPBOX_ACCESS_TOKEN</code> in <code className="font-mono">.env</code> to render live Mapbox GL vector tiles & Mapbox Geocoding.
          </span>
          <span className="font-mono-tabular text-[11px] text-amber-800">
            Center: 15.1394° N, 76.9214° E
          </span>
        </div>
      )}

      {geoMessage && (
        <div className="border-b border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-900">
          {geoMessage}
        </div>
      )}

      {/* Map Viewport */}
      {mapboxReady ? (
        <div ref={mapContainerRef} className={`w-full ${heightClass}`} data-testid="mapbox-canvas" />
      ) : (
        <div
          data-testid="ballari-demo-map"
          onClick={(e) => {
            if (mode !== 'select' || !onSelectLocation) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const xPct = ((e.clientX - rect.left) / rect.width) * 100;
            const yPct = ((e.clientY - rect.top) / rect.height) * 100;
            const { lat, lng } = percentToLatLng(xPct, yPct);
            onSelectLocation(lat, lng);
          }}
          className={`relative w-full ${heightClass} overflow-hidden bg-[#eef3f8] select-none ${
            mode === 'select' ? 'cursor-crosshair' : 'cursor-default'
          }`}
        >
          {/* Ballari Municipal Grid & Arterial Corridors */}
          <svg
            viewBox="0 0 1000 500"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full pointer-events-none"
            aria-hidden="true"
          >
            {/* Subtle ward coordinate grid */}
            <defs>
              <pattern id="wardGrid" width="80" height="80" patternUnits="userSpaceOnUse">
                <path d="M 80 0 L 0 0 0 80" fill="none" stroke="#dbe5f0" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="1000" height="500" fill="url(#wardGrid)" />

            {/* Ballari Fort Granite Hillock Zone */}
            <ellipse cx="365" cy="175" rx="68" ry="42" fill="#dce4dc" stroke="#b9c7b9" strokeWidth="1.5" />
            <text x="365" y="179" textAnchor="middle" fill="#475569" fontSize="11" fontWeight="600">
              Ballari Fort Hill
            </text>

            {/* Arterial Roads */}
            <path d="M 80 230 Q 340 245 585 240 T 920 225" fill="none" stroke="#ffffff" strokeWidth="10" />
            <path d="M 80 230 Q 340 245 585 240 T 920 225" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="6 4" />

            <path d="M 270 430 L 560 245 L 675 110 L 820 75" fill="none" stroke="#ffffff" strokeWidth="9" />
            <path d="M 270 430 L 560 245 L 675 110 L 820 75" fill="none" stroke="#cbd5e1" strokeWidth="1.5" />

            <path d="M 220 320 L 580 315 L 800 375" fill="none" stroke="#ffffff" strokeWidth="8" />
            <path d="M 610 60 L 635 280 L 690 460" fill="none" stroke="#ffffff" strokeWidth="8" />
          </svg>

          {/* Zoom Controls */}
          <div className="absolute right-3 top-3 z-20 flex flex-col gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            <button
              type="button"
              aria-label="Zoom in map"
              onClick={(e) => {
                e.stopPropagation();
                setZoomLevel((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))));
              }}
              className="rounded p-1.5 text-slate-700 hover:bg-slate-100"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Zoom out map"
              onClick={(e) => {
                e.stopPropagation();
                setZoomLevel((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))));
              }}
              className="rounded p-1.5 text-slate-700 hover:bg-slate-100"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
          </div>

          {/* Clickable Ballari Landmarks */}
          <div
            className="absolute inset-0 transition-transform duration-150"
            style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'center center' }}
          >
            {BALLARI_LANDMARKS.map((lm) => {
              const pos = latLngToPercent(lm.lat, lm.lng);
              if (mode === 'monitor') {
                const hasNearbyMarker = filteredApplications.some((app) => {
                  const aLat = app.last_known_latitude ?? app.latitude;
                  const aLng = app.last_known_longitude ?? app.longitude;
                  return Math.abs(aLat - lm.lat) < 0.0035 && Math.abs(aLng - lm.lng) < 0.0035;
                });
                if (hasNearbyMarker) return null;
                return (
                  <span
                    key={lm.name}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[10px] font-medium text-slate-500/90 whitespace-nowrap"
                  >
                    {lm.name.split(' (')[0]}
                  </span>
                );
              }
              return (
                <button
                  key={lm.name}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onSelectLocation) {
                      onSelectLocation(lm.lat, lm.lng, lm.name);
                    }
                  }}
                  style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded bg-white/85 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-300/80 hover:border-blue-700 hover:text-blue-900"
                >
                  {lm.name.split(' (')[0]}
                </button>
              );
            })}

            {/* Location Selection Pin */}
            {mode === 'select' && selectedLat != null && selectedLng != null && (
              <div
                style={{
                  left: `${latLngToPercent(selectedLat, selectedLng).x}%`,
                  top: `${latLngToPercent(selectedLat, selectedLng).y}%`,
                }}
                className="absolute z-30 -translate-x-1/2 -translate-y-full pointer-events-none"
              >
                <div className="flex flex-col items-center">
                  <span className="mb-1 rounded bg-[#0F3A6E] px-2 py-0.5 text-[10px] font-semibold text-white shadow font-mono-tabular whitespace-nowrap">
                    {selectedLat.toFixed(4)}, {selectedLng.toFixed(4)}
                  </span>
                  <MapPin className="h-7 w-7 fill-[#0F3A6E] text-white drop-shadow" />
                </div>
              </div>
            )}

            {/* Work-Site Monitoring Markers */}
            {mode === 'monitor' &&
              filteredApplications.map((app) => {
                const lat = app.last_known_latitude ?? app.latitude;
                const lng = app.last_known_longitude ?? app.longitude;
                const pos = latLngToPercent(lat, lng);
                const colorKey = getApplicationMarkerColor(app);
                const hex = MARKER_HEX[colorKey];

                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePopupApp(app);
                    }}
                    style={{
                      left: `${pos.x}%`,
                      top: `${pos.y}%`,
                      backgroundColor: hex,
                    }}
                    aria-label={`Inspect ${app.application_number} at ${app.road_name}`}
                    className="absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-md border-2 border-white px-2 py-1 text-[11px] font-bold text-white shadow-md hover:scale-105 transition-transform whitespace-nowrap font-mono-tabular"
                  >
                    {app.application_number}
                  </button>
                );
              })}
          </div>

          {/* Popup Card for Selected Site */}
          {mode === 'monitor' && activePopupApp && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-3 z-30 w-80 max-w-[calc(100%-24px)] rounded-xl border border-slate-200 bg-white p-4 shadow-xl"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#0F3A6E] font-mono-tabular">
                    {activePopupApp.application_number}
                  </p>
                  <h4 className="text-sm font-semibold text-slate-900">
                    {activePopupApp.project_title}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePopupApp(null)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  Close
                </button>
              </div>
              <div className="mt-2 space-y-1 text-xs text-slate-600">
                <p>
                  <span className="font-medium text-slate-800">Department:</span>{' '}
                  {deptNameById.get(activePopupApp.department_id) ?? 'Municipal'}
                </p>
                <p>
                  <span className="font-medium text-slate-800">Location:</span>{' '}
                  {activePopupApp.road_name}, Ward {activePopupApp.ward_number}
                </p>
                <p>
                  <span className="font-medium text-slate-800">Agency:</span>{' '}
                  {activePopupApp.organization_name}
                </p>
                <p className="font-mono-tabular">
                  <span className="font-sans font-medium text-slate-800">GPS:</span>{' '}
                  {(activePopupApp.last_known_latitude ?? activePopupApp.latitude).toFixed(5)},{' '}
                  {(activePopupApp.last_known_longitude ?? activePopupApp.longitude).toFixed(5)}
                  {activePopupApp.is_demo ? ' · SIMULATED DEMO GPS' : ''}
                </p>
                {activePopupApp.last_location_at && (
                  <p className="text-[11px] text-slate-500">
                    Last GPS ping: {new Date(activePopupApp.last_location_at).toLocaleString()}
                  </p>
                )}
              </div>
              <div className="mt-3 pt-2 border-t border-slate-100">
                <ApplicationStatusLabel
                  status={activePopupApp.status}
                  overdue={getApplicationMarkerColor(activePopupApp) === 'red'}
                />
              </div>
            </div>
          )}

          {mode === 'select' && (
            <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-white/90 px-3 py-1.5 text-xs text-slate-700 border border-slate-200">
              Click anywhere on the Ballari map or select a landmark to set excavation coordinates.
            </div>
          )}
        </div>
      )}

      {/* Legend Bar */}
      {mode === 'monitor' && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-4">
            {(['green', 'red', 'yellow', 'grey'] as MapMarkerColor[]).map((color) => (
              <span key={color} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-3 w-3 rounded-sm"
                  style={{ backgroundColor: MARKER_HEX[color] }}
                  aria-hidden="true"
                />
                <span>{MARKER_LABELS[color]}</span>
              </span>
            ))}
          </div>
          <span className="font-mono-tabular text-slate-500">
            Showing {filteredApplications.length} excavation site(s)
          </span>
        </div>
      )}
    </div>
  );
}
