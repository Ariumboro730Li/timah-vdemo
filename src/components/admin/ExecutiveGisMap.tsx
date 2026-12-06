import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Award, Building2, Compass, Globe, Layers, MapPin, TrendingUp } from 'lucide-react';
import { RegionPortfolioSummary } from '../../lib/dashboardAnalytics';
import { PumkRegionSummary } from '../../lib/pumkApi';
import { PpmCase } from '../../types/ppm';
import { PumkCase } from '../../types/pumk';
import { formatRupiahCompact } from './AdminPrimitives';

// Minimal Leaflet runtime types (loaded via CDN so Docker container needs no node_modules rebuild)
interface LeafletLayer {
  addTo: (target: unknown) => LeafletLayer;
  bindTooltip: (content: string, opts?: Record<string, unknown>) => LeafletLayer;
  on: (event: string, handler: () => void) => LeafletLayer;
}

interface LeafletLayerGroup {
  addTo: (map: LeafletMap) => LeafletLayerGroup;
  clearLayers: () => void;
}

interface LeafletMap {
  flyTo: (latlng: [number, number], zoom: number, opts?: Record<string, unknown>) => void;
  invalidateSize: () => void;
  remove: () => void;
}

interface LeafletStatic {
  map: (el: HTMLElement, opts?: Record<string, unknown>) => LeafletMap;
  tileLayer: (url: string, opts?: Record<string, unknown>) => { addTo: (map: LeafletMap) => void };
  layerGroup: () => LeafletLayerGroup;
  circleMarker: (latlng: [number, number], opts?: Record<string, unknown>) => LeafletLayer;
  divIcon: (opts: Record<string, unknown>) => unknown;
  marker: (latlng: [number, number], opts?: Record<string, unknown>) => LeafletLayer;
}

declare global {
  interface Window {
    L?: LeafletStatic;
  }
}

let leafletLoadPromise: Promise<LeafletStatic> | null = null;

function loadLeaflet(): Promise<LeafletStatic> {
  if (typeof window !== 'undefined' && window.L) {
    return Promise.resolve(window.L);
  }
  if (leafletLoadPromise) return leafletLoadPromise;

  leafletLoadPromise = new Promise<LeafletStatic>((resolve, reject) => {
    if (!document.getElementById('leaflet-gis-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-gis-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const existingScript = document.getElementById('leaflet-gis-js') as HTMLScriptElement | null;
    if (existingScript && window.L) {
      resolve(window.L);
      return;
    }

    const script = existingScript || document.createElement('script');
    script.id = 'leaflet-gis-js';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => {
      if (window.L) {
        resolve(window.L);
      } else {
        leafletLoadPromise = null;
        reject(new Error('Leaflet gagal dimuat.'));
      }
    };
    script.onerror = () => {
      // Fallback ke jsDelivr jika unpkg gagal
      const fallback = document.createElement('script');
      fallback.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
      fallback.async = true;
      fallback.onload = () => {
        if (window.L) {
          resolve(window.L);
        } else {
          leafletLoadPromise = null;
          reject(new Error('Leaflet gagal dimuat.'));
        }
      };
      fallback.onerror = () => {
        leafletLoadPromise = null;
        reject(new Error('Gagal memuat library peta GIS Leaflet.'));
      };
      document.head.appendChild(fallback);
    };
    if (!existingScript) {
      document.head.appendChild(script);
    }
  });

  return leafletLoadPromise;
}

interface ExecutiveGisMapProps {
  ppmRegions: RegionPortfolioSummary[];
  pumkRegions: PumkRegionSummary[];
  ppmCases: PpmCase[];
  pumkCases: PumkCase[];
  activeRegionFilter: string;
  onSelectRegionFilter: (region: string) => void;
  onNavigatePpm: () => void;
  onNavigatePumk: () => void;
}

interface RegionGeoPoint {
  region: string;
  shortLabel: string;
  lat: number;
  lng: number;
}

const KNOWN_REGION_COORDS: Record<string, { shortLabel: string; lat: number; lng: number }> = {
  'Kabupaten Karimun (Kepulauan Riau)': { shortLabel: 'Karimun', lat: 0.996, lng: 103.428 },
  'Kabupaten Bangka Barat': { shortLabel: 'Bangka Barat', lat: -1.966, lng: 105.425 },
  'Kabupaten Bangka': { shortLabel: 'Kab. Bangka', lat: -1.862, lng: 106.048 },
  'Kota Pangkalpinang': { shortLabel: 'Pangkalpinang', lat: -2.1316, lng: 106.1169 },
  'Kabupaten Bangka Tengah': { shortLabel: 'Bangka Tengah', lat: -2.478, lng: 106.322 },
  'Kabupaten Bangka Selatan': { shortLabel: 'Bangka Selatan', lat: -2.978, lng: 106.458 },
  'Kabupaten Belitung': { shortLabel: 'Belitung', lat: -2.741, lng: 107.638 },
  'Kabupaten Belitung Timur': { shortLabel: 'Belitung Timur', lat: -2.852, lng: 108.152 },
  'Wilayah Operasi Lainnya': { shortLabel: 'Wilayah Lainnya', lat: -6.2088, lng: 106.8456 }
};

const INDONESIA_CENTER: [number, number] = [-2.2, 117.5];
const INDONESIA_ZOOM = 5;
const OPS_CENTER: [number, number] = [-1.45, 105.85];
const OPS_ZOOM = 7;

function parseGeotagPair(raw?: string): { lat: number; lng: number } | null {
  if (!raw) return null;
  const parts = raw.split(',').map((s) => Number(s.trim()));
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  const [lat, lng] = parts;
  if (lat < -12 || lat > 8 || lng < 94 || lng > 142) return null;
  return { lat, lng };
}

export const ExecutiveGisMap: React.FC<ExecutiveGisMapProps> = ({
  ppmRegions,
  pumkRegions,
  ppmCases,
  pumkCases,
  activeRegionFilter,
  onSelectRegionFilter,
  onNavigatePpm,
  onNavigatePumk
}) => {
  const [layer, setLayer] = useState<'all' | 'ppm' | 'pumk'>('all');
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<LeafletMap | null>(null);
  const markerLayerRef = useRef<LeafletLayerGroup | null>(null);

  const combinedRegions = useMemo(() => {
    const ppmByReg = new Map(ppmRegions.map((r) => [r.region, r]));
    const pumkByReg = new Map(pumkRegions.map((r) => [r.region, r]));

    const allRegionNames = new Set<string>(Object.keys(KNOWN_REGION_COORDS));
    ppmRegions.forEach((r) => allRegionNames.add(r.region));
    pumkRegions.forEach((r) => allRegionNames.add(r.region));

    const list: (RegionGeoPoint & {
      proposalCount: number;
      programCount: number;
      ppmBudget: number;
      pumkCount: number;
      pumkPartners: number;
      pumkPlafon: number;
      pumkBermasalah: number;
      pumkAttention: number;
      totalActivity: number;
    })[] = [];

    allRegionNames.forEach((regionName) => {
      const geo = KNOWN_REGION_COORDS[regionName];
      const ppm = ppmByReg.get(regionName);
      const pumk = pumkByReg.get(regionName);
      const proposalCount = ppm?.caseCount || 0;
      const programCount = ppm?.programCount || 0;
      const ppmBudget = ppm?.pencairan || ppm?.pagu || 0;
      const pumkCount = pumk?.pumkCount || 0;
      const pumkPartners = pumk?.partnerCount || 0;
      const pumkPlafon = pumk?.totalPlafon || 0;
      const pumkBermasalah = pumk?.bermasalahCount || 0;
      const pumkAttention = pumk?.attentionCount || 0;

      if (!geo && proposalCount === 0 && pumkCount === 0) return;
      if (regionName === 'Wilayah Operasi Lainnya' && proposalCount === 0 && pumkCount === 0) return;

      list.push({
        region: regionName,
        shortLabel: geo?.shortLabel || regionName,
        lat: geo?.lat ?? -2.2,
        lng: geo?.lng ?? 117.5,
        proposalCount,
        programCount,
        ppmBudget,
        pumkCount,
        pumkPartners,
        pumkPlafon,
        pumkBermasalah,
        pumkAttention,
        totalActivity: proposalCount + pumkCount
      });
    });

    return list;
  }, [ppmRegions, pumkRegions]);

  // Top Proposal PPM Terbanyak per Wilayah
  const topProposalRegions = useMemo(
    () =>
      [...combinedRegions]
        .filter((r) => r.proposalCount > 0 || r.programCount > 0)
        .sort(
          (a, b) =>
            b.proposalCount - a.proposalCount ||
            b.programCount - a.programCount ||
            b.ppmBudget - a.ppmBudget
        ),
    [combinedRegions]
  );

  // Top PUMK Terbanyak per Wilayah
  const topPumkRegions = useMemo(
    () =>
      [...combinedRegions]
        .filter((r) => r.pumkCount > 0)
        .sort(
          (a, b) =>
            b.pumkCount - a.pumkCount ||
            b.pumkPartners - a.pumkPartners ||
            b.pumkPlafon - a.pumkPlafon
        ),
    [combinedRegions]
  );

  const leaderProposal = topProposalRegions[0] || null;
  const leaderPumk = topPumkRegions[0] || null;
  const maxProposal = Math.max(1, leaderProposal?.proposalCount || 1);
  const maxPumk = Math.max(1, leaderPumk?.pumkCount || 1);

  // Exact geotag pins captured by Petugas Lapangan PWA (PPM & PUMK)
  const geotagPins = useMemo(() => {
    const pins: { id: string; kind: 'ppm' | 'pumk'; lat: number; lng: number; label: string }[] = [];
    ppmCases.forEach((c) => {
      const geo = parseGeotagPair(c.fieldVerification?.surveyGeotag);
      if (geo) {
        pins.push({
          id: `ppm-geo-${c.id}`,
          kind: 'ppm',
          lat: geo.lat,
          lng: geo.lng,
          label: `${c.ticketNo} · ${c.title}`
        });
      }
    });
    pumkCases.forEach((c) => {
      if (c.fieldSurvey?.geotagLat && c.fieldSurvey?.geotagLng) {
        const lat = Number(c.fieldSurvey.geotagLat);
        const lng = Number(c.fieldSurvey.geotagLng);
        if (!Number.isNaN(lat) && !Number.isNaN(lng) && lat >= -12 && lat <= 8 && lng >= 94 && lng <= 142) {
          pins.push({
            id: `pumk-geo-${c.id}`,
            kind: 'pumk',
            lat,
            lng,
            label: `${c.regNo} · ${c.businessProfile.businessName}`
          });
        }
      }
    });
    return pins;
  }, [ppmCases, pumkCases]);

  const activeRegionData =
    combinedRegions.find((r) => r.region === (selectedRegion || activeRegionFilter)) ||
    leaderProposal ||
    leaderPumk ||
    combinedRegions[0];

  const flyToRegion = (regionName: string) => {
    setSelectedRegion(regionName);
    const target = combinedRegions.find((r) => r.region === regionName);
    if (target && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([target.lat, target.lng], 9, { duration: 0.7 });
    }
  };

  const resetViewIndonesia = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo(INDONESIA_CENTER, INDONESIA_ZOOM, { duration: 0.7 });
    }
  };

  const focusOpsRegions = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo(OPS_CENTER, OPS_ZOOM, { duration: 0.7 });
    }
  };

  // Initialize Leaflet Map once (Real Indonesia GIS Basemap via runtime CDN loader)
  useEffect(() => {
    let cancelled = false;
    let resizeTimer: number | null = null;

    loadLeaflet()
      .then((L) => {
        if (cancelled || !mapContainerRef.current || mapInstanceRef.current) return;

        const map = L.map(mapContainerRef.current, {
          center: INDONESIA_CENTER,
          zoom: INDONESIA_ZOOM,
          minZoom: 4,
          maxZoom: 16,
          scrollWheelZoom: true
        });

        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19
        }).addTo(map);

        const group = L.layerGroup().addTo(map);
        mapInstanceRef.current = map;
        markerLayerRef.current = group;
        setMapReady(true);

        resizeTimer = window.setTimeout(() => map.invalidateSize(), 150);
      })
      .catch(() => {
        // ignore if offline
      });

    return () => {
      cancelled = true;
      if (resizeTimer) window.clearTimeout(resizeTimer);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerLayerRef.current = null;
      }
    };
  }, []);

  // Sync markers & geotag pins whenever data, layer, or selection changes
  useEffect(() => {
    const L = window.L;
    const group = markerLayerRef.current;
    if (!L || !group || !mapReady) return;
    group.clearLayers();

    // 1. Exact survey geotag dots
    geotagPins
      .filter((p) => layer === 'all' || layer === p.kind)
      .forEach((pin) => {
        L.circleMarker([pin.lat, pin.lng], {
          radius: 5,
          fillColor: pin.kind === 'ppm' ? '#0284C7' : '#059669',
          color: '#FFFFFF',
          weight: 1.5,
          fillOpacity: 0.9
        })
          .bindTooltip(`Geotag Survei (${pin.kind.toUpperCase()}): ${pin.label}`, {
            direction: 'top',
            offset: [0, -4]
          })
          .addTo(group);
      });

    // 2. Interactive Regional Summary Bubble Markers
    combinedRegions.forEach((reg) => {
      const val =
        layer === 'ppm'
          ? reg.proposalCount
          : layer === 'pumk'
          ? reg.pumkCount
          : reg.totalActivity;

      const size = val === 0 ? 22 : Math.min(44, 26 + val * 4);
      const isSelected = activeRegionData?.region === reg.region;
      const bg =
        val === 0
          ? '#94A3B8'
          : layer === 'ppm'
          ? '#0B1F33'
          : layer === 'pumk'
          ? '#047857'
          : reg.pumkCount > reg.proposalCount
          ? '#047857'
          : '#0B1F33';
      const border =
        reg.pumkBermasalah > 0
          ? '#E11D48'
          : reg.pumkAttention > 0
          ? '#D97706'
          : isSelected
          ? '#0284C7'
          : '#FFFFFF';

      const icon = L.divIcon({
        className: 'timah-gis-marker',
        html: `<div style="
          width:${size}px;
          height:${size}px;
          border-radius:9999px;
          background:${bg};
          border:${isSelected || reg.pumkBermasalah > 0 ? 3 : 2}px solid ${border};
          color:#ffffff;
          font-size:${val > 0 ? 12 : 10}px;
          font-weight:700;
          display:flex;
          align-items:center;
          justify-content:center;
          box-shadow:0 3px 10px rgba(11,31,51,0.28);
          cursor:pointer;
        ">${val}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2]
      });

      const marker = L.marker([reg.lat, reg.lng], { icon })
        .bindTooltip(
          `<div style="font-size:12px;line-height:1.4">
            <strong>${reg.region}</strong><br/>
            Proposal PPM: <strong>${reg.proposalCount}</strong> (${reg.programCount} program)<br/>
            Pendanaan PUMK: <strong>${reg.pumkCount}</strong> (${reg.pumkPartners} mitra)
          </div>`,
          { direction: 'top', offset: [0, -(size / 2)] }
        )
        .on('click', () => {
          setSelectedRegion(reg.region);
        });

      marker.addTo(group);
    });
  }, [combinedRegions, geotagPins, layer, activeRegionData?.region, mapReady]);

  return (
    <div className="space-y-6">
      {/* Peta GIS Indonesia Real (Leaflet) */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Compass className="w-5 h-5 text-[#0B1F33] mt-0.5 flex-shrink-0" />
            <div>
              <h3 className="text-base font-bold text-slate-950">
                Peta GIS Indonesia · Sebaran Proposal PPM &amp; Pendanaan PUMK
              </h3>
              <p className="text-xs text-slate-500">
                Peta GIS interaktif seluruh Indonesia dengan zoom wilayah operasi, sebaran proposal
                PPM, mitra PUMK, serta titik geotag survei lapangan.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={resetViewIndonesia}
              className="px-2.5 py-1 rounded-full font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Seluruh Indonesia</span>
            </button>
            <button
              type="button"
              onClick={focusOpsRegions}
              className="px-2.5 py-1 rounded-full font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              Fokus Wilayah Operasi
            </button>
            <span className="inline-flex items-center gap-1 text-slate-400 mx-1">
              <Layers className="w-3.5 h-3.5" />
            </span>
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'ppm', label: 'Proposal PPM' },
                { id: 'pumk', label: 'PUMK' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLayer(opt.id)}
                className={`px-2.5 py-1 rounded-full font-semibold border cursor-pointer transition-colors ${
                  layer === opt.id
                    ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Highlight Banner: Proposal Terbanyak & PUMK Terbanyak */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-sky-200 bg-sky-50/60 px-4 py-3 flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-900 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Wilayah Proposal PPM Terbanyak</span>
              </div>
              <div className="text-sm font-bold text-slate-950">
                {leaderProposal ? leaderProposal.region : 'Belum ada pengajuan PPM'}
              </div>
              {leaderProposal && (
                <div className="text-xs text-slate-700">
                  <strong>{leaderProposal.proposalCount}</strong> proposal ·{' '}
                  {leaderProposal.programCount} program ·{' '}
                  {formatRupiahCompact(leaderProposal.ppmBudget)}
                </div>
              )}
            </div>
            {leaderProposal && (
              <button
                type="button"
                onClick={() => flyToRegion(leaderProposal.region)}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-sky-200 hover:border-sky-400 text-sky-900 text-xs font-semibold cursor-pointer flex-shrink-0"
              >
                Fokus Peta
              </button>
            )}
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                <span>Wilayah PUMK Terbanyak</span>
              </div>
              <div className="text-sm font-bold text-slate-950">
                {leaderPumk ? leaderPumk.region : 'Belum ada pengajuan PUMK'}
              </div>
              {leaderPumk && (
                <div className="text-xs text-slate-700">
                  <strong>{leaderPumk.pumkCount}</strong> pengajuan ({leaderPumk.pumkPartners}{' '}
                  mitra unik) · Plafon {formatRupiahCompact(leaderPumk.pumkPlafon)}
                </div>
              )}
            </div>
            {leaderPumk && (
              <button
                type="button"
                onClick={() => flyToRegion(leaderPumk.region)}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 hover:border-emerald-400 text-emerald-900 text-xs font-semibold cursor-pointer flex-shrink-0"
              >
                Fokus Peta
              </button>
            )}
          </div>
        </div>

        {/* Interactive Leaflet Map Container + Detail Wilayah Terpilih */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <div className="xl:col-span-8 rounded-xl border border-slate-200 overflow-hidden bg-slate-100 flex flex-col">
            <div
              ref={mapContainerRef}
              className="w-full h-[380px] sm:h-[420px] relative z-0 isolate"
            />
            <div className="px-3.5 py-2 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0B1F33]" />
                  <span>Dominan Proposal PPM</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-700" />
                  <span>Dominan PUMK</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full border-2 border-rose-600 bg-white" />
                  <span>Ada Tunggakan DPD PUMK</span>
                </span>
              </div>
              <span className="font-mono text-slate-500">
                {geotagPins.length} titik geotag survei terpetakan
              </span>
            </div>
          </div>

          {/* Detail Panel Wilayah Terpilih */}
          {activeRegionData && (
            <div className="xl:col-span-4 rounded-xl border border-slate-200 bg-[#FAFAF8] p-4 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Detail Spasial Wilayah
                    </div>
                    <div className="text-base font-bold text-slate-950 mt-0.5">
                      {activeRegionData.region}
                    </div>
                    <div className="text-xs font-mono text-slate-500">
                      Koordinat: {activeRegionData.lat.toFixed(3)}, {activeRegionData.lng.toFixed(3)}
                    </div>
                  </div>
                  <MapPin className="w-4 h-4 text-[#0B1F33] flex-shrink-0 mt-1" />
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="text-slate-500">Proposal PPM</div>
                    <div className="mt-0.5 text-lg font-bold text-[#0B1F33]">
                      {activeRegionData.proposalCount}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {activeRegionData.programCount} program ·{' '}
                      {formatRupiahCompact(activeRegionData.ppmBudget)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="text-slate-500">Pengajuan PUMK</div>
                    <div className="mt-0.5 text-lg font-bold text-emerald-800">
                      {activeRegionData.pumkCount}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {activeRegionData.pumkPartners} mitra ·{' '}
                      {formatRupiahCompact(activeRegionData.pumkPlafon)}
                    </div>
                  </div>
                </div>

                {(activeRegionData.pumkBermasalah > 0 || activeRegionData.pumkAttention > 0) && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                    Perhatian Kolektibilitas PUMK:{' '}
                    <strong>{activeRegionData.pumkBermasalah} Bermasalah</strong> ·{' '}
                    <strong>{activeRegionData.pumkAttention} Perlu Perhatian</strong>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    onSelectRegionFilter(
                      activeRegionFilter === activeRegionData.region
                        ? 'all'
                        : activeRegionData.region
                    )
                  }
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-semibold cursor-pointer"
                >
                  {activeRegionFilter === activeRegionData.region
                    ? 'Reset Filter Wilayah'
                    : 'Filter Wilayah Ini'}
                </button>
                <button
                  type="button"
                  onClick={onNavigatePumk}
                  className="px-3 py-2 rounded-lg bg-[#072924] hover:bg-[#0B3B33] text-white font-semibold cursor-pointer"
                >
                  PUMK
                </button>
                <button
                  type="button"
                  onClick={onNavigatePpm}
                  className="px-3 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                >
                  PPM
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ranking Proposal Terbanyak & PUMK Terbanyak */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#0B1F33]" />
            <div>
              <h3 className="text-base font-bold text-slate-950">
                Peringkat Proposal PPM Terbanyak per Wilayah
              </h3>
              <p className="text-xs text-slate-500">
                Klik wilayah untuk langsung menyorot &amp; zoom pada peta GIS Indonesia
              </p>
            </div>
          </div>

          {topProposalRegions.length === 0 ? (
            <div className="text-xs text-slate-500">Belum ada proposal PPM pada filter aktif.</div>
          ) : (
            <div className="space-y-3">
              {topProposalRegions.slice(0, 5).map((r, idx) => {
                const pct = Math.max(8, Math.round((r.proposalCount / maxProposal) * 100));
                return (
                  <button
                    key={r.region}
                    type="button"
                    onClick={() => flyToRegion(r.region)}
                    className="w-full text-left space-y-1.5 group cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-bold flex-shrink-0 ${
                            idx === 0
                              ? 'bg-[#0B1F33] text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-semibold text-slate-950 group-hover:text-sky-900 truncate">
                          {r.region}
                        </span>
                      </div>
                      <span className="font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {r.proposalCount} Proposal ({r.programCount} Program)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0B1F33]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-800" />
            <div>
              <h3 className="text-base font-bold text-slate-950">
                Peringkat Pendanaan PUMK Terbanyak per Wilayah
              </h3>
              <p className="text-xs text-slate-500">
                Klik wilayah untuk langsung menyorot &amp; zoom pada peta GIS Indonesia
              </p>
            </div>
          </div>

          {topPumkRegions.length === 0 ? (
            <div className="text-xs text-slate-500">Belum ada data PUMK pada filter aktif.</div>
          ) : (
            <div className="space-y-3">
              {topPumkRegions.slice(0, 5).map((r, idx) => {
                const pct = Math.max(8, Math.round((r.pumkCount / maxPumk) * 100));
                return (
                  <button
                    key={r.region}
                    type="button"
                    onClick={() => flyToRegion(r.region)}
                    className="w-full text-left space-y-1.5 group cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-bold flex-shrink-0 ${
                            idx === 0
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-semibold text-slate-950 group-hover:text-emerald-900 truncate">
                          {r.region}
                        </span>
                      </div>
                      <span className="font-bold text-emerald-900 tabular-nums whitespace-nowrap">
                        {r.pumkCount} PUMK ({r.pumkPartners} Mitra ·{' '}
                        {formatRupiahCompact(r.pumkPlafon)})
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
