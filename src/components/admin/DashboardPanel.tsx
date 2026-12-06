import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Filter,
  MapPin,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users
} from 'lucide-react';
import { AdminMenuId, AllAdminSnapshots } from '../../types/admin';
import { PpmFlowSnapshot } from '../../types/ppm';
import { PumkFlowSnapshot } from '../../types/pumk';
import { fetchPpmFlow } from '../../lib/ppmApi';
import { buildPumkDashboardSummary, fetchPumkFlow } from '../../lib/pumkApi';
import { buildDashboardAnalytics, DashboardFilters } from '../../lib/dashboardAnalytics';
import { formatRupiahCompact, formatRupiahFull, StatusBadge } from './AdminPrimitives';
import { ExecutiveGisMap } from './ExecutiveGisMap';

export interface DashboardDrillDownTarget {
  programId?: string;
  caseId?: string;
}

interface DashboardPanelProps {
  submoduleId: string;
  snapshots: AllAdminSnapshots;
  ppmFlow: PpmFlowSnapshot | null;
  pumkFlow?: PumkFlowSnapshot | null;
  userRole: string;
  userName: string;
  onFlowSynced?: (flow: PpmFlowSnapshot) => void;
  onPumkFlowSynced?: (flow: PumkFlowSnapshot) => void;
  onNavigateMenu: (
    menuId: AdminMenuId,
    submoduleId?: string,
    target?: DashboardDrillDownTarget
  ) => void;
}

const DEFAULT_FILTERS: DashboardFilters = {
  year: 'all',
  pilar: 'all',
  region: 'all',
  status: 'all'
};

function formatTimeWib(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())} WIB`;
}

export const DashboardPanel: React.FC<DashboardPanelProps> = ({
  submoduleId,
  snapshots,
  ppmFlow,
  pumkFlow = null,
  userRole,
  userName,
  onFlowSynced,
  onPumkFlowSynced,
  onNavigateMenu
}) => {
  const [liveFlow, setLiveFlow] = useState<PpmFlowSnapshot | null>(ppmFlow);
  const [livePumkFlow, setLivePumkFlow] = useState<PumkFlowSnapshot | null>(pumkFlow);
  const [lastUpdated, setLastUpdated] = useState<Date>(() => new Date());
  const [refreshing, setRefreshing] = useState(false);
  const [filters, setFilters] = useState<DashboardFilters>(DEFAULT_FILTERS);

  useEffect(() => {
    if (ppmFlow) {
      setLiveFlow(ppmFlow);
      setLastUpdated(new Date());
    }
  }, [ppmFlow]);

  useEffect(() => {
    if (pumkFlow) {
      setLivePumkFlow(pumkFlow);
      setLastUpdated(new Date());
    }
  }, [pumkFlow]);

  const syncLiveFlow = async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const [latestPpm, latestPumk] = await Promise.all([
        fetchPpmFlow().catch(() => null),
        fetchPumkFlow().catch(() => null)
      ]);
      if (latestPpm) {
        setLiveFlow(latestPpm);
        onFlowSynced?.(latestPpm);
      }
      if (latestPumk) {
        setLivePumkFlow(latestPumk);
        onPumkFlowSynced?.(latestPumk);
      }
      setLastUpdated(new Date());
    } finally {
      if (!silent) setRefreshing(false);
    }
  };

  // Realtime auto-sync setiap 15 detik agar data Pemohon & Petugas Lapangan langsung terbaca
  useEffect(() => {
    syncLiveFlow(true);
    const timer = window.setInterval(() => {
      syncLiveFlow(true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const analytics = useMemo(
    () => buildDashboardAnalytics(liveFlow, filters),
    [liveFlow, filters]
  );

  const pumkSummary = useMemo(
    () => buildPumkDashboardSummary(livePumkFlow, filters.region, userRole),
    [livePumkFlow, filters.region, userRole]
  );

  const combinedRegionsFilterOptions = useMemo(() => {
    const set = new Set<string>(analytics.availableRegions);
    (livePumkFlow?.cases || []).forEach((c) => {
      if (c.businessProfile.region) set.add(c.businessProfile.region);
    });
    return Array.from(set).sort();
  }, [analytics.availableRegions, livePumkFlow]);

  const hasActiveFilters =
    filters.year !== 'all' ||
    filters.pilar !== 'all' ||
    filters.region !== 'all' ||
    filters.status !== 'all';

  const { user } = snapshots;

  const roleLower = userRole.toLowerCase();
  const isDireksiView = roleLower.includes('direksi');

  // Bar atas: Status Realtime, Kualitas Data & Filter Global (Aturan #3 & #5 PDF)
  const renderControlHeader = (levelTitle: string, levelSubtitle: string) => (
    <div className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
              <span>Realtime · {formatTimeWib(lastUpdated)}</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">
              Akses: {userRole} ({userName})
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-900 text-xs font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                Kualitas Data:{' '}
                {analytics.dataQuality.completenessPct !== null
                  ? `${analytics.dataQuality.completenessPct}% lengkap`
                  : 'Belum ada data'}
              </span>
            </span>
          </div>
          <div className="text-sm text-slate-600 pt-0.5">
            <strong className="text-slate-900">{levelTitle}:</strong> {levelSubtitle}
          </div>
        </div>

        <button
          type="button"
          onClick={() => syncLiveFlow(false)}
          disabled={refreshing}
          className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Menyinkronkan...' : 'Perbarui Data'}</span>
        </button>
      </div>

      {/* Filter Periode, Pilar, Wilayah & Status (Aturan #3 PDF) */}
      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5 text-xs">
        <span className="inline-flex items-center gap-1 font-semibold text-slate-600 mr-1">
          <Filter className="w-3.5 h-3.5" />
          <span>Filter:</span>
        </span>
        <select
          value={filters.year}
          onChange={(e) => setFilters((f) => ({ ...f, year: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 font-medium"
        >
          <option value="all">Semua Tahun</option>
          {analytics.availableYears.map((yr) => (
            <option key={yr} value={yr}>
              Tahun {yr}
            </option>
          ))}
        </select>

        <select
          value={filters.pilar}
          onChange={(e) => setFilters((f) => ({ ...f, pilar: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 font-medium"
        >
          <option value="all">Semua Pilar</option>
          {analytics.availablePilars.map((pilar) => (
            <option key={pilar} value={pilar}>
              {pilar}
            </option>
          ))}
        </select>

        <select
          value={filters.region}
          onChange={(e) => setFilters((f) => ({ ...f, region: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 font-medium"
        >
          <option value="all">Semua Wilayah Operasi</option>
          {combinedRegionsFilterOptions.map((reg) => (
            <option key={reg} value={reg}>
              {reg}
            </option>
          ))}
        </select>

        <select
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 font-medium"
        >
          <option value="all">Semua Status Program</option>
          <option value="perencanaan">Direncanakan</option>
          <option value="berjalan">Berjalan</option>
          <option value="evaluasi">Evaluasi &amp; LPJ</option>
          <option value="selesai">Selesai</option>
          <option value="perhatian">Perlu Perhatian / Risiko</option>
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => setFilters(DEFAULT_FILTERS)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
          >
            Reset Filter
          </button>
        )}
      </div>
    </div>
  );

  // =========================================================================
  // 1. DASHBOARD EKSEKUTIF (Direksi & Kepala Divisi — Gambaran Strategis)
  // =========================================================================
  if (submoduleId === 'eksekutif') {
    return (
      <div className="space-y-6">
        {renderControlHeader(
          'Dashboard Eksekutif',
          'Gambaran strategis portofolio CSR/TJSL: pagu vs pencairan vs realisasi, dampak KPI, sebaran wilayah, dan risiko.'
        )}

        {/* 4 Kartu Strategis (Drill-down ke modul sumber — Aturan #4) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigateMenu('implementasi', 'ppm')}
            className="text-left bg-white border border-slate-200/90 hover:border-[#0B1F33] rounded-xl p-4 space-y-1.5 transition-colors cursor-pointer"
          >
            <div className="text-xs font-medium text-slate-500">
              Pencairan &amp; Realisasi Anggaran
            </div>
            <div className="text-2xl font-bold text-slate-950 tabular-nums">
              {analytics.pencairanPct !== null ? `${analytics.pencairanPct}%` : 'Belum tersedia'}
            </div>
            <div className="text-xs text-slate-600 space-y-0.5 tabular-nums">
              <div>
                Pagu RKAP: <strong className="text-slate-900">{formatRupiahCompact(analytics.totalPaguRkap)}</strong>
              </div>
              <div>
                Dicairkan: <strong className="text-emerald-800">{formatRupiahCompact(analytics.totalPencairan)}</strong> · Sisa{' '}
                <strong>{formatRupiahCompact(analytics.totalSisaPagu)}</strong>
              </div>
              <div>
                Realisasi LPJ/Progres:{' '}
                <strong className="text-sky-800">{formatRupiahCompact(analytics.totalRealisasi)}</strong>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateMenu('perencanaan', 'program')}
            className="text-left bg-white border border-slate-200/90 hover:border-[#0B1F33] rounded-xl p-4 space-y-1.5 transition-colors cursor-pointer"
          >
            <div className="text-xs font-medium text-slate-500">Portofolio Program PPM</div>
            <div className="text-2xl font-bold text-slate-950 tabular-nums">
              {analytics.totalPrograms} Program
            </div>
            <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px] font-semibold">
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                Rencana: {analytics.programsPlanned}
              </span>
              <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800">
                Berjalan: {analytics.programsRunning + analytics.programsEvaluation}
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">
                Selesai: {analytics.programsCompleted}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateMenu('implementasi', 'ppm')}
            className="text-left bg-white border border-slate-200/90 hover:border-[#0B1F33] rounded-xl p-4 space-y-1.5 transition-colors cursor-pointer"
          >
            <div className="text-xs font-medium text-slate-500">Penerima Manfaat</div>
            <div className="text-2xl font-bold text-slate-950 tabular-nums">
              {analytics.realizedBeneficiaries.toLocaleString('id-ID')} Orang
            </div>
            <div className="text-xs text-slate-600 space-y-0.5">
              <div>
                Direncanakan:{' '}
                <strong>{analytics.plannedBeneficiaries.toLocaleString('id-ID')} orang</strong>
              </div>
              <div>
                {analytics.uniquePartnerCount} mitra unik ({analytics.totalApprovedCases} kontrak)
                {analytics.hasPotentialDuplicatePartners ? ' · perlu cek deduplikasi' : ''}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onNavigateMenu(
                analytics.pendingExecutiveApprovals > 0 ? 'implementasi' : 'perencanaan',
                analytics.pendingExecutiveApprovals > 0 ? 'ppm' : 'program'
              )
            }
            className="text-left bg-white border border-slate-200/90 hover:border-[#0B1F33] rounded-xl p-4 space-y-1.5 transition-colors cursor-pointer"
          >
            <div className="text-xs font-medium text-slate-500">
              Risiko &amp; Keputusan Tertunda
            </div>
            <div className="text-2xl font-bold text-slate-950 tabular-nums">
              {analytics.pendingExecutiveApprovals +
                analytics.highRiskItems.length +
                pumkSummary.executiveRisks.length}{' '}
              Isu
            </div>
            <div className="text-xs text-slate-600 space-y-0.5">
              <div>
                Approval Direksi/Kadiv:{' '}
                <strong
                  className={
                    analytics.pendingExecutiveApprovals + pumkSummary.pendingExecutiveCount > 0
                      ? 'text-amber-800'
                      : 'text-emerald-800'
                  }
                >
                  {analytics.pendingExecutiveApprovals + pumkSummary.pendingExecutiveCount} berkas
                </strong>
              </div>
              <div>
                Program/PUMK perhatian:{' '}
                <strong>
                  {analytics.programsAttention} PPM · {pumkSummary.groupCounts.Bermasalah + pumkSummary.groupCounts['Perlu Perhatian']} PUMK
                </strong>
              </div>
            </div>
          </button>
        </div>

        {/* Definisi Konsisten Anggaran (Aturan #2 PDF) */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-950">
                Ringkasan Anggaran Terpisah (Pagu · Komitmen · Pencairan · Realisasi · Sisa)
              </h3>
              <p className="text-xs text-slate-500">
                Setiap tahapan anggaran dipisahkan secara konsisten dan ditelusuri langsung dari data
                program dan LPJ aktif.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateMenu('implementasi', 'ppm')}
              className="text-xs font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Telusuri Program</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-sm tabular-nums">
            <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3">
              <div className="text-xs text-slate-500">1. Pagu RKAP</div>
              <div className="mt-1 font-bold text-slate-950">
                {formatRupiahFull(analytics.totalPaguRkap)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3">
              <div className="text-xs text-slate-500">2. Komitmen (Disetujui)</div>
              <div className="mt-1 font-bold text-slate-900">
                {formatRupiahFull(analytics.totalKomitmen)}
              </div>
            </div>
            <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-3">
              <div className="text-xs text-sky-900">3. Pencairan (Termin)</div>
              <div className="mt-1 font-bold text-sky-950">
                {formatRupiahFull(analytics.totalPencairan)}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
              <div className="text-xs text-emerald-900">4. Realisasi / Serapan</div>
              <div className="mt-1 font-bold text-emerald-950">
                {formatRupiahFull(analytics.totalRealisasi)}
              </div>
              <div className="text-[11px] text-emerald-800">
                {analytics.realisasiVsPencairanPct !== null
                  ? `${analytics.realisasiVsPencairanPct}% dari dana cair`
                  : 'Belum ada realisasi'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="text-xs text-slate-500">5. Sisa Pagu RKAP</div>
              <div className="mt-1 font-bold text-slate-950">
                {formatRupiahFull(analytics.totalSisaPagu)}
              </div>
            </div>
          </div>
        </div>

        {/* Portofolio Koperasi & PUMK Live (Kolektibilitas Otomatis DPD & Kemandirian Mitra) */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-950">
                Portofolio Pendanaan PUMK &amp; Kolektibilitas Mitra (Live)
              </h3>
              <p className="text-xs text-slate-500">
                Real-time dari transaksi VA, perhitungan DPD otomatis 6 kategori, dan hasil Penilaian Final Graduation.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigateMenu('pumk', 'data-mitra')}
                className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Data Mitra</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateMenu('pumk', 'pengajuan')}
                className="text-xs font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Kelola PUMK</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-sm tabular-nums">
            <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3">
              <div className="text-xs text-slate-500">Plafon PUMK Tersalur</div>
              <div className="mt-1 font-bold text-slate-950">
                {formatRupiahCompact(pumkSummary.totalDisbursedPlafon)}
              </div>
              <div className="text-[11px] text-slate-500">
                {pumkSummary.uniquePartnersCount} mitra unik · {pumkSummary.totalCases} pengajuan
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3">
              <div className="text-xs text-slate-500">Sisa Baki Debet Aktif</div>
              <div className="mt-1 font-bold text-slate-950">
                {formatRupiahCompact(pumkSummary.totalRemainingBalance)}
              </div>
              <div className="text-[11px] text-slate-500">
                {pumkSummary.activeLoansCount} pinjaman VA aktif
                {pumkSummary.repaymentPct !== null ? ` · ${pumkSummary.repaymentPct}% termin lunas` : ''}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3">
              <div className="text-xs text-slate-500">Rasio Bermasalah (DPD ≥90 hr)</div>
              <div
                className={`mt-1 font-bold ${
                  pumkSummary.nplRatio && pumkSummary.nplRatio > 5
                    ? 'text-rose-700'
                    : 'text-emerald-800'
                }`}
              >
                {pumkSummary.nplRatio !== null ? `${pumkSummary.nplRatio}%` : '0%'}
              </div>
              <div className="text-[11px] text-slate-500">
                Baki bermasalah: {formatRupiahCompact(pumkSummary.nplBalance)}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
              <div className="text-xs text-emerald-900">Lulus Graduation (Siap Bank)</div>
              <div className="mt-1 font-bold text-emerald-950">
                {pumkSummary.graduationCount} Mitra
              </div>
              <div className="text-[11px] text-emerald-800">
                Repeat Financing: {pumkSummary.repeatCount} · Restrukturisasi pending:{' '}
                {pumkSummary.pendingRestructureCount}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 px-3 py-2 flex items-center justify-between">
              <div>
                <div className="font-bold text-emerald-950">Kelompok Lancar</div>
                <div className="text-slate-600">DPD 0 hari · Pembinaan &amp; tiering</div>
              </div>
              <span className="font-bold text-emerald-900 tabular-nums">
                {pumkSummary.groupCounts.Lancar} mitra
              </span>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/40 px-3 py-2 flex items-center justify-between">
              <div>
                <div className="font-bold text-amber-950">Kelompok Perhatian</div>
                <div className="text-slate-600">Terlambat &amp; DPK (1–89 hr)</div>
              </div>
              <span className="font-bold text-amber-900 tabular-nums">
                {pumkSummary.groupCounts['Perlu Perhatian']} mitra
              </span>
            </div>
            <div className="rounded-lg border border-rose-200 bg-rose-50/40 px-3 py-2 flex items-center justify-between">
              <div>
                <div className="font-bold text-rose-950">Kelompok Bermasalah</div>
                <div className="text-slate-600">Kurang Lancar, Diragukan, Macet (≥90 hr)</div>
              </div>
              <span className="font-bold text-rose-900 tabular-nums">
                {pumkSummary.groupCounts.Bermasalah} mitra
              </span>
            </div>
          </div>
        </div>

        {/* Peta GIS Sebaran Wilayah Operasi + Peringkat Proposal Terbanyak & PUMK Terbanyak */}
        <ExecutiveGisMap
          ppmRegions={analytics.byRegion}
          pumkRegions={pumkSummary.byRegion}
          ppmCases={liveFlow?.cases || []}
          pumkCases={pumkSummary.cases}
          activeRegionFilter={filters.region}
          onSelectRegionFilter={(reg) => setFilters((f) => ({ ...f, region: reg }))}
          onNavigatePpm={() => onNavigateMenu('implementasi', 'ppm')}
          onNavigatePumk={() => onNavigateMenu('pumk', 'data-mitra')}
        />

        {/* Baris 2: Realisasi per Pilar & KPI / Dampak / SROI */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Realisasi Anggaran per Pilar */}
          <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-950">
                  Perbandingan Anggaran per Pilar CSR
                </h3>
                <p className="text-xs text-slate-500">
                  Pagu RKAP dibandingkan dengan dana dicairkan dan realisasi lapangan
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateMenu('perencanaan', 'program')}
                className="text-xs font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Buka Perencanaan</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {analytics.byPilar.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                Belum ada program pada kombinasi filter saat ini.
              </div>
            ) : (
              <div className="space-y-4">
                {analytics.byPilar.map((item) => {
                  const realPct =
                    item.pagu > 0 ? Math.min(100, Math.round((item.realisasi / item.pagu) * 100)) : 0;
                  return (
                    <div key={item.pilar} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-semibold text-slate-900">
                          {item.pilar}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            ({item.programCount} program)
                          </span>
                        </span>
                        <span className="text-xs tabular-nums text-slate-700">
                          Cair <strong>{formatRupiahCompact(item.pencairan)}</strong> ({item.pencairanPct}%) ·
                          Realisasi <strong className="text-emerald-800">{formatRupiahCompact(item.realisasi)}</strong> / Pagu{' '}
                          <strong>{formatRupiahCompact(item.pagu)}</strong>
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden relative">
                        <div
                          className="h-full rounded-full bg-sky-300 absolute left-0 top-0"
                          style={{ width: `${Math.min(100, item.pencairanPct)}%` }}
                        />
                        <div
                          className="h-full rounded-full bg-[#0B1F33] absolute left-0 top-0"
                          style={{ width: `${realPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#0B1F33]" />
                    <span>Realisasi (LPJ/Progres)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-300" />
                    <span>Pencairan Termin</span>
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* KPI, Dampak & SROI (Aturan #6 PDF) */}
          <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#0B1F33]" />
                <h3 className="text-base font-bold text-slate-950">KPI, Dampak &amp; SROI</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateMenu('implementasi', 'ppm')}
                className="text-xs font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Detail Evaluasi</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {analytics.evaluatedCount === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600">
                Belum ada program yang menyelesaikan evaluasi KPI akhir. Capaian dampak akan terisi
                otomatis setelah BP / Tim Monev mengesahkan evaluasi LPJ.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                  <div className="text-emerald-800 font-medium">KPI Tercapai</div>
                  <div className="mt-1 text-xl font-bold text-emerald-950 tabular-nums">
                    {analytics.kpiTercapai}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <div className="text-amber-800 font-medium">Sebagian</div>
                  <div className="mt-1 text-xl font-bold text-amber-950 tabular-nums">
                    {analytics.kpiSebagian}
                  </div>
                </div>
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
                  <div className="text-rose-800 font-medium">Belum</div>
                  <div className="mt-1 text-xl font-bold text-rose-950 tabular-nums">
                    {analytics.kpiBelum}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3">
                <div className="text-slate-500">Rata-rata Skor Kelayakan</div>
                <div className="mt-0.5 text-base font-bold text-slate-950 tabular-nums">
                  {analytics.avgProposalScore !== null ? `${analytics.avgProposalScore} / 100` : 'Belum diinput'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3">
                <div className="text-slate-500">Progres Fisik Rata-rata</div>
                <div className="mt-0.5 text-base font-bold text-slate-950 tabular-nums">
                  {analytics.avgPhysicalProgress !== null ? `${analytics.avgPhysicalProgress}%` : 'Belum diinput'}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
              <div className="font-semibold text-slate-900">Status Indikator SROI</div>
              <p>
                <strong>Belum tersedia</strong> — sesuai ketentuan tata kelola, rasio SROI hanya
                ditampilkan apabila baseline, outcome terukur, dan metodologi perhitungan telah
                diverifikasi &amp; disetujui perusahaan.
              </p>
            </div>
          </div>
        </div>

        {/* Baris 3: Sebaran Portofolio Wilayah Operasi & Risiko / Perhatian */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Peta / Sebaran Portofolio per Wilayah Operasi */}
          <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#0B1F33]" />
                <div>
                  <h3 className="text-base font-bold text-slate-950">
                    Sebaran Portofolio per Wilayah Operasi
                  </h3>
                  <p className="text-xs text-slate-500">
                    Jumlah program, penerima manfaat, dan pencairan per kabupaten/kota
                  </p>
                </div>
              </div>
            </div>

            {analytics.byRegion.length === 0 ? (
              <div className="text-sm text-slate-500">Belum ada data wilayah.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {analytics.byRegion.map((reg) => (
                  <div
                    key={reg.region}
                    className="rounded-xl border border-slate-200 bg-[#FAFAF8] p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-slate-950 text-sm">{reg.region}</div>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 font-semibold">
                        {reg.programCount} Program
                      </span>
                    </div>
                    <div className="text-slate-600">Pilar: {reg.pilars.join(', ')}</div>
                    <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-200 tabular-nums">
                      <div>
                        <span className="text-slate-500 block">Pencairan / Pagu</span>
                        <strong className="text-slate-900">
                          {formatRupiahCompact(reg.pencairan)}
                        </strong>{' '}
                        <span className="text-slate-500">/ {formatRupiahCompact(reg.pagu)}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Penerima Terealisasi</span>
                        <strong className="text-emerald-800">
                          {reg.realizedBeneficiaries.toLocaleString('id-ID')}
                        </strong>{' '}
                        <span className="text-slate-500">
                          / {reg.plannedBeneficiaries.toLocaleString('id-ID')}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Risiko & Perhatian Eksekutif */}
          <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h3 className="text-base font-bold text-slate-950">Risiko &amp; Perhatian Eksekutif</h3>
            </div>

            {analytics.highRiskItems.length === 0 && pumkSummary.executiveRisks.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-2.5 text-sm text-emerald-900">
                <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-700 mt-0.5" />
                <div>
                  <div className="font-semibold">Portofolio Dalam Kondisi Terkendali</div>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    Tidak ada risiko tinggi, penyimpangan anggaran, tunggakan PUMK bermasalah, atau
                    persetujuan tertunda pada filter saat ini.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {pumkSummary.executiveRisks.map((risk) => (
                  <button
                    key={risk.id}
                    type="button"
                    onClick={() =>
                      onNavigateMenu('pumk', 'pengajuan', { caseId: risk.caseId })
                    }
                    className={`w-full text-left rounded-xl border p-3.5 space-y-1 transition-colors cursor-pointer ${
                      risk.severity === 'Tinggi'
                        ? 'border-rose-200 bg-rose-50/60 hover:border-rose-400'
                        : 'border-amber-200 bg-amber-50/60 hover:border-amber-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-950 text-xs">{risk.title}</span>
                      <StatusBadge value={risk.severity} />
                    </div>
                    <p className="text-xs text-slate-700">{risk.detail}</p>
                  </button>
                ))}
                {analytics.highRiskItems.map((risk) => (
                  <button
                    key={risk.id}
                    type="button"
                    onClick={() =>
                      onNavigateMenu(risk.targetMenu, risk.targetSub, {
                        programId: risk.programId,
                        caseId: risk.caseId
                      })
                    }
                    className={`w-full text-left rounded-xl border p-3.5 space-y-1 transition-colors cursor-pointer ${
                      risk.severity === 'Tinggi'
                        ? 'border-rose-200 bg-rose-50/60 hover:border-rose-400'
                        : 'border-amber-200 bg-amber-50/60 hover:border-amber-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-950 text-xs">{risk.title}</span>
                      <StatusBadge value={risk.severity} />
                    </div>
                    <p className="text-xs text-slate-700">{risk.detail}</p>
                  </button>
                ))}
              </div>
            )}

            {isDireksiView && (
              <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                Mode Direksi: menampilkan ringkasan agregat strategis tanpa data identitas rinci
                perorangan.
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. DASHBOARD MANAJERIAL (Kepala Divisi, Kabid & Pimpinan Unit — Pengendalian)
  // =========================================================================
  if (submoduleId === 'manajerial') {
    const pumkPendingWorkload = pumkSummary.roleWorkloads.reduce((s, w) => s + w.count, 0);
    const totalPendingWorkload =
      analytics.roleWorkloads.reduce((s, w) => s + w.total, 0) + pumkPendingWorkload;
    return (
      <div className="space-y-6">
        {renderControlHeader(
          'Dashboard Manajerial',
          'Pengendalian kinerja bidang & program: status tiap tahap, deviasi fisik vs keuangan, beban antrean unit, serta Monev & PUMK.'
        )}

        {/* 4 Kartu Ringkasan Manajerial */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-1">
            <div className="text-xs font-medium text-slate-500">Status Program per Tahap</div>
            <div className="text-2xl font-bold text-slate-950 tabular-nums">
              {analytics.totalPrograms} Program
            </div>
            <div className="text-xs text-slate-600">
              Rencana {analytics.programsPlanned} · Berjalan {analytics.programsRunning} · LPJ{' '}
              {analytics.programsEvaluation} · Selesai {analytics.programsCompleted}
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-1">
            <div className="text-xs font-medium text-slate-500">Pencairan vs Realisasi</div>
            <div className="text-2xl font-bold text-emerald-800 tabular-nums">
              {formatRupiahCompact(analytics.totalRealisasi)}
            </div>
            <div className="text-xs text-slate-600 tabular-nums">
              Dicairkan {formatRupiahCompact(analytics.totalPencairan)} · Sisa Pagu{' '}
              {formatRupiahCompact(analytics.totalSisaPagu)}
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-1">
            <div className="text-xs font-medium text-slate-500">Kinerja Fisik &amp; KPI</div>
            <div className="text-2xl font-bold text-slate-950 tabular-nums">
              {analytics.avgPhysicalProgress !== null ? `${analytics.avgPhysicalProgress}%` : 'Belum diinput'}
            </div>
            <div className="text-xs text-slate-600">
              Evaluasi selesai: {analytics.evaluatedCount} ({analytics.kpiTercapai} KPI tercapai)
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-1">
            <div className="text-xs font-medium text-slate-500">Monev, Risiko &amp; Beban Unit</div>
            <div className="text-2xl font-bold text-slate-950 tabular-nums">
              {totalPendingWorkload} Antrean
            </div>
            <div className="text-xs text-slate-600">
              {analytics.followUps.length} kunjungan · {analytics.openFollowUpsCount} tindak lanjut
              terbuka
            </div>
          </div>
        </div>

        {/* Tabel Status Program, Anggaran & Deviasi per Program (Drill-down) */}
        <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-950">
                Pengendalian Program, Anggaran &amp; Deviasi ({analytics.programRows.length})
              </h3>
              <p className="text-xs text-slate-500">
                Klik Detail untuk menelusuri pengajuan, pencairan termin, monitoring, dan LPJ
                program terkait.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateMenu('implementasi', 'ppm')}
              className="text-xs font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Buka Modul Implementasi</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 text-xs font-semibold">
                  <th className="py-3 px-4">Program &amp; Wilayah</th>
                  <th className="py-3 px-4 text-right">Pagu / Cair / Realisasi / Sisa</th>
                  <th className="py-3 px-4 text-center">Fisik / Deviasi</th>
                  <th className="py-3 px-4 text-center">Tahap</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.programRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Tidak ada program yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  analytics.programRows.map((row) => (
                    <tr key={row.program.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <div className="text-xs font-mono text-slate-500">
                          {row.program.code} · {row.program.pilar}
                        </div>
                        <div className="font-semibold text-slate-950">{row.program.title}</div>
                        <div className="text-xs text-slate-500">
                          {row.program.region} · {row.cases.length} pengajuan
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums text-xs space-y-0.5 whitespace-nowrap">
                        <div>
                          Pagu: <strong className="text-slate-950">{formatRupiahFull(row.paguRkap)}</strong>
                        </div>
                        <div>
                          Cair: <strong className="text-sky-800">{formatRupiahFull(row.pencairan)}</strong> ·
                          Realisasi:{' '}
                          <strong className="text-emerald-700">{formatRupiahFull(row.realisasi)}</strong>
                        </div>
                        <div className="text-slate-500">
                          Sisa Pagu: <strong className="text-slate-800">{formatRupiahFull(row.sisaPagu)}</strong>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center tabular-nums text-xs whitespace-nowrap">
                        <div className="font-bold text-slate-950">Fisik {row.avgPhysicalPct}%</div>
                        <div
                          className={
                            row.deviationPct < -10
                              ? 'text-rose-700 font-semibold'
                              : 'text-emerald-700'
                          }
                        >
                          Deviasi {row.deviationPct > 0 ? `+${row.deviationPct}%` : `${row.deviationPct}%`}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center gap-1">
                          <StatusBadge value={row.stageBucket} />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateMenu(
                              row.program.status === 'Dipublikasikan'
                                ? 'implementasi'
                                : 'perencanaan',
                              row.program.status === 'Dipublikasikan' ? 'ppm' : 'program',
                              { programId: row.program.id }
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-xs font-semibold cursor-pointer"
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Baris 3: Beban Kerja per Unit & Monev / Ringkasan PUMK */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Beban Kerja & Antrean Keputusan per Unit */}
          <div className="lg:col-span-6 bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0B1F33]" />
              <div>
                <h3 className="text-base font-bold text-slate-950">
                  Beban Kerja &amp; Antrean Keputusan per Unit
                </h3>
                <p className="text-xs text-slate-500">
                  Distribusi berkas perencanaan dan proposal yang sedang menunggu tiap peran
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 text-sm">
              {analytics.roleWorkloads.map((w) => (
                <div key={w.role} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">{w.role}</div>
                    <div className="text-xs text-slate-500">
                      Perencanaan: {w.pendingPlanning} · Implementasi/LPJ: {w.pendingCases} (login:{' '}
                      <code>{w.loginHint}</code>)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateMenu(w.targetMenu, w.targetSub)}
                    className={`px-2.5 py-1 rounded-full text-xs font-bold tabular-nums cursor-pointer ${
                      w.total > 0
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {w.total} Antrean
                  </button>
                </div>
              ))}
              {pumkSummary.roleWorkloads.map((w) => (
                <div key={w.role} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">{w.role}</div>
                    <div className="text-xs text-slate-500">
                      Modul Koperasi &amp; PUMK (login: <code>{w.loginHint}</code>)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateMenu('pumk', 'pengajuan')}
                    className={`px-2.5 py-1 rounded-full text-xs font-bold tabular-nums cursor-pointer ${
                      w.count > 0
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {w.count} Antrean
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Monev Tindak Lanjut & Ringkasan PUMK */}
          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-950">
                  Temuan Monev &amp; Status Tindak Lanjut ({analytics.followUps.length})
                </h3>
              </div>
              {analytics.followUps.length === 0 ? (
                <div className="text-xs text-slate-500">
                  Belum ada catatan kunjungan monitoring lapangan.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {analytics.followUps.slice(0, 6).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() =>
                        onNavigateMenu('implementasi', 'ppm', {
                          programId: f.programId,
                          caseId: f.caseId
                        })
                      }
                      className="w-full text-left rounded-lg border border-slate-200 hover:border-slate-400 p-3 space-y-1 text-xs cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-950">
                          {f.baNo} · {f.ticketNo}
                        </span>
                        <StatusBadge value={f.status} />
                      </div>
                      <div className="text-slate-700">{f.finding}</div>
                      <div className="text-slate-500">
                        PIC: <strong>{f.pic}</strong> · Prioritas: <strong>{f.priority}</strong> ·
                        Tenggat: {f.deadline}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Ringkasan Portofolio PUMK (Live dari pumk_flow.json) */}
            <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-950">
                  Ringkasan Portofolio PUMK (Live)
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateMenu('pumk', 'data-mitra')}
                  className="text-xs font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Buka Data Mitra</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5 text-xs tabular-nums">
                <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3">
                  <div className="text-slate-500">Sisa Baki Aktif</div>
                  <div className="mt-1 font-bold text-slate-950">
                    {formatRupiahCompact(pumkSummary.totalRemainingBalance)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {pumkSummary.repaymentPct !== null ? `${pumkSummary.repaymentPct}% VA lunas` : 'Belum cair'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3">
                  <div className="text-slate-500">Mitra &amp; Graduation</div>
                  <div className="mt-1 font-bold text-slate-950">
                    {pumkSummary.uniquePartnersCount} Mitra
                  </div>
                  <div className="text-[11px] text-emerald-800 font-medium">
                    Lulus: {pumkSummary.graduationCount} · Repeat: {pumkSummary.repeatCount}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3">
                  <div className="text-slate-500">Rasio Bermasalah</div>
                  <div
                    className={`mt-1 font-bold ${
                      pumkSummary.nplRatio && pumkSummary.nplRatio > 5
                        ? 'text-rose-700'
                        : 'text-emerald-800'
                    }`}
                  >
                    {pumkSummary.nplRatio !== null ? `${pumkSummary.nplRatio}%` : '0%'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Bermasalah: {pumkSummary.groupCounts.Bermasalah} · Perhatian:{' '}
                    {pumkSummary.groupCounts['Perlu Perhatian']}
                  </div>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                  Rintisan: {pumkSummary.tierCounts.Rintisan}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-medium">
                  Berkembang: {pumkSummary.tierCounts.Berkembang}
                </span>
                <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 font-medium">
                  Mandiri: {pumkSummary.tierCounts.Mandiri}
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold">
                  Siap Bank (KUR): {pumkSummary.tierCounts['Siap Bank (KUR)']}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. DASHBOARD OPERASIONAL (Staf BP/BI/BK, Verifikator & Petugas — Harian)
  // =========================================================================
  return (
    <div className="space-y-6">
      {renderControlHeader(
        'Dashboard Operasional',
        'Halaman kerja harian staf & verifikator: antrean proposal, pelaporan termin/LPJ, monitoring lapangan, tindak lanjut, dan kualitas data.'
      )}

      {/* 4 Kartu Operasional Harian */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateMenu('implementasi', 'ppm')}
          className="text-left bg-white border border-slate-200/90 hover:border-[#0B1F33] rounded-xl p-4 space-y-1 cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500">Antrean Proposal &amp; Seleksi</div>
          <div className="text-2xl font-bold text-slate-950 tabular-nums">
            {analytics.proposalQueue.length} Proposal
          </div>
          <div className="text-xs text-slate-600">
            Menunggu cek administrasi, scoring, survei, atau keputusan
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateMenu('implementasi', 'ppm')}
          className="text-left bg-white border border-slate-200/90 hover:border-[#0B1F33] rounded-xl p-4 space-y-1 cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500">Pelaporan Mitra &amp; Pencairan</div>
          <div className="text-2xl font-bold text-amber-700 tabular-nums">
            {analytics.reportAndLpjQueue.length} Tugas
          </div>
          <div className="text-xs text-slate-600">
            SPK/E-Sign, laporan progres termin, pencairan, dan LPJ akhir
          </div>
        </button>

        <div className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Monitoring &amp; Tindak Lanjut</div>
          <div className="text-2xl font-bold text-slate-950 tabular-nums">
            {analytics.followUps.length} Kunjungan
          </div>
          <div className="text-xs text-slate-600">
            {analytics.openFollowUpsCount} tindak lanjut temuan belum selesai
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-1">
          <div className="text-xs font-medium text-slate-500">Administrasi &amp; Akun Sistem</div>
          <div className="text-2xl font-bold text-slate-950 tabular-nums">
            {user.internalUsers.length + user.pemohon.length + user.petugasLapangan.length} Akun
          </div>
          <div className="text-xs text-slate-600">
            {analytics.dataQuality.pendingRequirementsCount} syarat dokumen menunggu ·{' '}
            {user.pemohon.length} pemohon · {user.petugasLapangan.length} petugas
          </div>
        </div>
      </div>

      {/* Area Kerja 1 & 2: Antrian Proposal + Pelaporan Mitra (Termin & LPJ) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#0B1F33]" />
              <h3 className="text-base font-bold text-slate-950">
                Antrean Proposal &amp; Verifikasi ({analytics.proposalQueue.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateMenu('implementasi', 'ppm')}
              className="text-xs font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Buka Daftar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {analytics.proposalQueue.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
              Tidak ada proposal baru yang menunggu verifikasi / seleksi saat ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {analytics.proposalQueue.map((item) => (
                <div key={item.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-mono font-semibold text-sky-900">
                      {item.ticketNo} · {item.date}
                    </div>
                    <div className="font-semibold text-slate-950 text-sm truncate">{item.title}</div>
                    <div className="text-slate-600">
                      {item.partnerName} · PIC: <strong>{item.picRole}</strong>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                    <StatusBadge value={item.status} />
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateMenu('implementasi', 'ppm', {
                          programId: item.programId,
                          caseId: item.caseId
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                    >
                      Proses
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              <h3 className="text-base font-bold text-slate-950">
                Pelaporan Mitra, Pencairan &amp; LPJ ({analytics.reportAndLpjQueue.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateMenu('implementasi', 'ppm')}
              className="text-xs font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Kelola</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {analytics.reportAndLpjQueue.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
              Seluruh laporan progres termin, pencairan, dan LPJ sudah selesai diproses.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {analytics.reportAndLpjQueue.map((item) => (
                <div key={item.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-semibold text-sky-900">{item.ticketNo}</span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                        {item.category}
                      </span>
                    </div>
                    <div className="font-semibold text-slate-950 text-sm truncate">{item.title}</div>
                    <div className="text-slate-600">
                      {item.partnerName} · Menunggu: <strong>{item.picRole}</strong>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                    <StatusBadge value={item.status} />
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateMenu('implementasi', 'ppm', {
                          programId: item.programId,
                          caseId: item.caseId
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                    >
                      Periksa
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Area Kerja PUMK: Antrean Tindak Lanjut & Early Warning DPD */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-amber-600" />
              <h3 className="text-base font-bold text-slate-950">
                Antrean Tindak Lanjut PUMK ({pumkSummary.actionableQueue.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateMenu('pumk', 'pengajuan')}
              className="text-xs font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Buka PUMK</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {pumkSummary.actionableQueue.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
              Tidak ada pengajuan atau pinjaman PUMK yang menunggu tindakan peran Anda saat ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pumkSummary.actionableQueue.map((item) => (
                <div key={item.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-semibold text-sky-900">{item.regNo}</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold">
                        {item.actionHint}
                      </span>
                    </div>
                    <div className="font-semibold text-slate-950 text-sm truncate">
                      {item.businessName}
                    </div>
                    <div className="text-slate-600">
                      {item.applicantName} · {item.region}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                    <StatusBadge value={item.status} />
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateMenu('pumk', 'pengajuan', { caseId: item.id })
                      }
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold cursor-pointer"
                    >
                      Tindak Lanjut
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <h3 className="text-base font-bold text-slate-950">
                Early Warning &amp; Tunggakan VA PUMK ({pumkSummary.earlyWarningLoans.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateMenu('pumk', 'data-mitra')}
              className="text-xs font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Data Mitra</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {pumkSummary.earlyWarningLoans.length === 0 ? (
            <div className="rounded-lg border border-dashed border-emerald-200 bg-emerald-50/40 p-5 text-center text-xs text-emerald-900">
              Seluruh angsuran VA PUMK aktif dalam kondisi lancar (belum ada jatuh tempo H-7 maupun tunggakan DPD).
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pumkSummary.earlyWarningLoans.map((item) => (
                <div key={item.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-semibold text-slate-900">{item.regNo}</span>
                      <StatusBadge value={item.collectibility} />
                      {item.maxDpd > 0 && (
                        <span className="font-mono font-bold text-rose-700">
                          DPD {item.maxDpd} hari
                        </span>
                      )}
                    </div>
                    <div className="font-semibold text-slate-950 text-sm truncate">
                      {item.businessName}
                    </div>
                    <div className="text-slate-600">{item.message}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigateMenu('pumk', 'pengajuan', { caseId: item.id })
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer flex-shrink-0"
                  >
                    Buka
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Area Kerja 3 & 4: Monitoring Lapangan / Tindak Lanjut + Riwayat Aktivitas Realtime */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3.5">
          <h3 className="text-base font-bold text-slate-950">
            Monitoring Lapangan &amp; Tindak Lanjut ({analytics.followUps.length})
          </h3>
          {analytics.followUps.length === 0 ? (
            <div className="text-xs text-slate-500">
              Belum ada laporan kunjungan monitoring dari Petugas Lapangan PWA.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto pr-1">
              {analytics.followUps.slice(0, 8).map((f) => (
                <div key={f.id} className="py-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-emerald-900">
                      {f.baNo} · {f.ticketNo}
                    </span>
                    <StatusBadge value={f.status} />
                  </div>
                  <div className="text-slate-700">
                    Petugas <strong>{f.officerName}</strong> · Fisik{' '}
                    <strong>{f.physicalPercent}%</strong> · Checklist {f.checklistSummary}
                  </div>
                  <div className="text-slate-600">
                    Tindak Lanjut ({f.pic}, tenggat {f.deadline}): {f.actionRequired}
                  </div>
                  <div className="text-slate-400">
                    {f.visitedAt} · GPS {f.gpsLocation}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0B1F33]" />
            <h3 className="text-base font-bold text-slate-950">
              Riwayat Aktivitas Proses Terbaru (Sistem)
            </h3>
          </div>
          {analytics.recentActivities.length === 0 ? (
            <div className="text-xs text-slate-500">Belum ada riwayat aktivitas tercatat.</div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto pr-1">
              {analytics.recentActivities.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() =>
                    onNavigateMenu('implementasi', 'ppm', {
                      programId: act.programId,
                      caseId: act.caseId
                    })
                  }
                  className="w-full text-left py-2.5 hover:bg-slate-50 rounded-lg px-1.5 transition-colors space-y-0.5 text-xs cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-950">
                      {act.ticketNo} · {act.stage}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">{act.actedAt}</span>
                  </div>
                  <div className="text-slate-800 font-medium">
                    {act.decision} · {act.actorName}
                  </div>
                  {act.note && <div className="text-slate-500 line-clamp-2">{act.note}</div>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
