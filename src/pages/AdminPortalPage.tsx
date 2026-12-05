import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Briefcase,
  Building2,
  CheckSquare,
  Compass,
  Database,
  FileBarChart,
  FolderArchive,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Rocket,
  Settings,
  Users,
  Wallet,
  X
} from 'lucide-react';
import { ActiveSession } from '../lib/auth';
import { fetchPpmFlow } from '../lib/ppmApi';
import { evaluatePumkLoanHealth, fetchPumkFlow } from '../lib/pumkApi';
import { loadAllAdminSnapshots } from '../lib/snapshots';
import { getUrlParam, updateUrlParams } from '../lib/urlState';
import { ADMIN_MENUS, ADMIN_NAV_GROUPS } from '../data/adminNavigation';
import { AdminMenuId, AllAdminSnapshots } from '../types/admin';
import { PpmFlowSnapshot } from '../types/ppm';
import { PumkFlowSnapshot } from '../types/pumk';
import { BrandMark } from '../components/BrandMark';
import { DashboardDrillDownTarget, DashboardPanel } from '../components/admin/DashboardPanel';
import { ModuleWorkspace } from '../components/admin/ModuleWorkspace';
import { AdminPpmWorkspace } from '../components/admin/AdminPpmWorkspace';
import { AdminPumkWorkspace } from '../components/admin/AdminPumkWorkspace';
import { AdminPlanningWorkspace } from '../components/admin/AdminPlanningWorkspace';
import {
  AdminPlanningStagesPanel,
  PlanningSubmoduleId
} from '../components/admin/AdminPlanningStagesPanel';

interface AdminPortalPageProps {
  session: ActiveSession;
  onNavigateHome: () => void;
  onLogout: () => void;
}

const MENU_ICONS: Record<AdminMenuId, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  perencanaan: Compass,
  implementasi: Rocket,
  pumk: Building2,
  monev: BarChart3,
  anggaran: Wallet,
  mitra: Briefcase,
  penerima: Users,
  dokumen: FolderArchive,
  persetujuan: CheckSquare,
  pelaporan: FileBarChart,
  master: Database,
  administrasi: Settings
};

function getAllowedDashboardSubmodules(roleLabel: string): string[] {
  const r = roleLabel.toLowerCase();
  if (r.includes('super admin')) return ['eksekutif', 'manajerial', 'operasional'];
  if (r.includes('direksi')) return ['eksekutif'];
  if (r.includes('kepala divisi') || r.includes('kadiv')) return ['eksekutif', 'manajerial'];
  if (r.includes('komite') || r.includes('kabid')) return ['manajerial'];
  if (r.includes('verifikator pumk') || r.includes('admin / verifikator')) return ['operasional'];
  if (
    r.includes('perencanaan') ||
    r.includes('implementasi') ||
    r.includes('analis') ||
    r.includes('pumk')
  ) {
    return ['manajerial', 'operasional'];
  }
  if (
    r.includes('reviewer') ||
    r.includes('verifikasi') ||
    r.includes('lapangan') ||
    r.includes('monev')
  ) {
    return ['operasional'];
  }
  return ['operasional'];
}

function roleDefaultPumkSub(roleLabel: string): string {
  const r = roleLabel.toLowerCase();
  if (r.includes('analis') || r.includes('komite') || r.includes('kadiv') || r.includes('direksi')) {
    return 'analisis-5c';
  }
  return 'pengajuan';
}

export const AdminPortalPage: React.FC<AdminPortalPageProps> = ({
  session,
  onNavigateHome,
  onLogout
}) => {
  const allowedDashboardSubs = useMemo(
    () => getAllowedDashboardSubmodules(session.roleLabel),
    [session.roleLabel]
  );

  const getMenuSubmodules = (menu: (typeof ADMIN_MENUS)[number]) =>
    menu.id === 'dashboard'
      ? menu.submodules.filter((s) => allowedDashboardSubs.includes(s.id))
      : menu.submodules;

  const [activeMenuId, setActiveMenuId] = useState<AdminMenuId>(() => {
    const fromUrl = getUrlParam('menu');
    const matched = ADMIN_MENUS.find((m) => m.id === fromUrl);
    return matched ? matched.id : 'dashboard';
  });
  const [activeSubmoduleId, setActiveSubmoduleId] = useState<string>(() => {
    const menuFromUrl = getUrlParam('menu');
    const matchedMenu = ADMIN_MENUS.find((m) => m.id === menuFromUrl) || ADMIN_MENUS[0];
    const allowedSubs = getMenuSubmodules(matchedMenu);
    const subFromUrl = getUrlParam('sub');
    if (subFromUrl && allowedSubs.some((s) => s.id === subFromUrl)) {
      return subFromUrl;
    }
    return allowedSubs[0]?.id || matchedMenu.submodules[0].id;
  });

  useEffect(() => {
    const onPopState = () => {
      const menuFromUrl = getUrlParam('menu');
      const matchedMenu = ADMIN_MENUS.find((m) => m.id === menuFromUrl) || ADMIN_MENUS[0];
      const allowedSubs = getMenuSubmodules(matchedMenu);
      const subFromUrl = getUrlParam('sub');
      const nextSub =
        subFromUrl && allowedSubs.some((s) => s.id === subFromUrl)
          ? subFromUrl
          : allowedSubs[0]?.id || matchedMenu.submodules[0].id;
      setActiveMenuId(matchedMenu.id);
      setActiveSubmoduleId(nextSub);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [allowedDashboardSubs]);

  useEffect(() => {
    if (activeMenuId === 'dashboard' && !allowedDashboardSubs.includes(activeSubmoduleId)) {
      const fallback = allowedDashboardSubs[0] || 'operasional';
      setActiveSubmoduleId(fallback);
      updateUrlParams({ menu: 'dashboard', sub: fallback });
    }
  }, [activeMenuId, activeSubmoduleId, allowedDashboardSubs]);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [snapshots, setSnapshots] = useState<AllAdminSnapshots | null>(null);
  const [ppmFlow, setPpmFlow] = useState<PpmFlowSnapshot | null>(null);
  const [pumkFlow, setPumkFlow] = useState<PumkFlowSnapshot | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [openNewProgramSignal, setOpenNewProgramSignal] = useState(0);

  const fetchSnapshots = async () => {
    setIsRefreshing(true);
    try {
      const [data, flowData, pumkData] = await Promise.all([
        loadAllAdminSnapshots(),
        fetchPpmFlow().catch(() => null),
        fetchPumkFlow().catch(() => null)
      ]);
      setSnapshots(data);
      if (flowData) setPpmFlow(flowData);
      if (pumkData) setPumkFlow(pumkData);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchSnapshots();
  }, []);

  const pendingPlanningCount = useMemo(() => {
    const programs = ppmFlow?.programs || [];
    const roleLower = session.roleLabel.toLowerCase();
    const isSuperAdmin = roleLower.includes('super admin');
    const isPerencanaan = roleLower.includes('perencanaan');
    const isReviewer = roleLower.includes('reviewer');
    const isImplementasi = roleLower.includes('implementasi');
    const isKadiv = roleLower.includes('kepala divisi');
    const isDireksi = roleLower.includes('direksi');

    return programs.filter((p) => {
      if (isSuperAdmin) {
        return (
          p.status === 'Perlu Revisi' ||
          p.status === 'Review Substansi' ||
          p.status === 'Review Kepala Divisi' ||
          p.status === 'Persetujuan Direksi' ||
          p.status === 'Disetujui Direksi'
        );
      }
      if (isPerencanaan) return p.status === 'Perlu Revisi';
      if (isReviewer) return p.status === 'Review Substansi';
      if (isImplementasi) {
        return p.status === 'Review Substansi' || p.status === 'Disetujui Direksi';
      }
      if (isKadiv) return p.status === 'Review Kepala Divisi';
      if (isDireksi) return p.status === 'Persetujuan Direksi';
      return false;
    }).length;
  }, [ppmFlow, session.roleLabel]);

  const pendingImplementationCount = useMemo(() => {
    const cases = ppmFlow?.cases || [];
    const roleLower = session.roleLabel.toLowerCase();
    const isSuperAdmin = roleLower.includes('super admin');
    const isImplementasi = roleLower.includes('implementasi');
    const isReviewer = roleLower.includes('reviewer');
    const isKadiv = roleLower.includes('kepala divisi');
    const isKomite = roleLower.includes('komite');
    const isDireksi = roleLower.includes('direksi');
    const isPerencanaan = roleLower.includes('perencanaan');

    return cases.filter((c) => {
      const hasDisbursed = c.agreement?.tranches?.some((t) => t.status === 'Dicairkan');
      const waitingDireksiSign =
        c.stage === 5 && c.agreement && !hasDisbursed && !c.agreement.direksiSign;
      const readyTermin1 =
        c.stage === 5 &&
        c.agreement &&
        !hasDisbursed &&
        Boolean(c.agreement.direksiSign && c.agreement.applicantSign);
      const waitingNextTrancheVerification =
        c.stage === 5 &&
        Boolean(c.agreement?.tranches?.some((t) => t.status === 'Menunggu Verifikasi'));
      const hasPendingProgressReview =
        c.stage === 5 &&
        Boolean(
          c.progressReports?.some(
            (pr) => !pr.reviewStatus || pr.reviewStatus === 'Menunggu Persetujuan'
          )
        );
      const hasPendingMonitoringReview =
        c.stage === 5 &&
        Boolean(
          c.monitoringVisits?.some(
            (mv) => !mv.reviewStatus || mv.reviewStatus === 'Menunggu Persetujuan'
          )
        );

      const isLpjInProcess =
        c.status === 'Evaluasi & LPJ' &&
        Boolean(c.lpj) &&
        c.lpj?.verificationStatus !== 'Perlu Revisi';
      const lpjStep2Done = c.lpj?.verificationStatus === 'Terverifikasi';
      const lpjStep3Done = Boolean(c.evaluation?.fieldVerifiedBy);
      const lpjStep4Done = Boolean(c.lpj?.kadivReviewedBy);
      const lpjStep5Done = Boolean(c.evaluation?.evaluatedBy);

      if (isSuperAdmin) {
        return (
          c.status === 'Pengajuan Masuk' ||
          c.status === 'Pemeriksaan Administrasi' ||
          c.status === 'Pemeriksaan Berkas' ||
          c.status === 'Scoring Proposal' ||
          c.status === 'Penilaian Implementasi' ||
          c.status === 'Review Kepala Divisi' ||
          c.status === 'Keputusan Komite' ||
          c.status === 'Persetujuan Direksi' ||
          c.status === 'Menunggu Persetujuan' ||
          c.status === 'Proses Pencairan & SPK' ||
          (isLpjInProcess && (!lpjStep2Done || !lpjStep3Done || !lpjStep4Done || !lpjStep5Done)) ||
          waitingDireksiSign ||
          readyTermin1 ||
          waitingNextTrancheVerification ||
          hasPendingProgressReview ||
          hasPendingMonitoringReview
        );
      }
      if (isImplementasi) {
        return (
          c.status === 'Pengajuan Masuk' ||
          c.status === 'Pemeriksaan Administrasi' ||
          c.status === 'Pemeriksaan Berkas' ||
          c.status === 'Proses Pencairan & SPK' ||
          (isLpjInProcess && !lpjStep2Done) ||
          readyTermin1 ||
          waitingNextTrancheVerification ||
          hasPendingProgressReview ||
          hasPendingMonitoringReview
        );
      }
      if (isReviewer) {
        return (
          c.status === 'Scoring Proposal' ||
          c.status === 'Penilaian Implementasi' ||
          (isLpjInProcess && lpjStep2Done && lpjStep3Done && lpjStep4Done && !lpjStep5Done)
        );
      }
      if (isKadiv) {
        return (
          c.status === 'Review Kepala Divisi' ||
          c.status === 'Persetujuan Direksi' ||
          c.status === 'Menunggu Persetujuan' ||
          (isLpjInProcess && !lpjStep4Done)
        );
      }
      if (isDireksi) {
        return (
          c.status === 'Persetujuan Direksi' ||
          c.status === 'Menunggu Persetujuan' ||
          waitingDireksiSign
        );
      }
      if (isKomite) {
        return c.status === 'Keputusan Komite' || c.status === 'Layak Bersyarat';
      }
      if (isPerencanaan) {
        return isLpjInProcess && lpjStep2Done && lpjStep3Done && lpjStep4Done && !lpjStep5Done;
      }
      return false;
    }).length;
  }, [ppmFlow, session.roleLabel]);

  const pendingPumkBySub = useMemo(() => {
    const cases = pumkFlow?.cases || [];
    const r = session.roleLabel.toLowerCase();
    const isSuperAdmin = r.includes('super admin');
    const isVerifikator = r.includes('verifikator pumk') || r.includes('admin / verifikator');
    const isAnalis = r.includes('analis pembiayaan pumk') || r.includes('analis');
    const isKomite = r.includes('komite');
    const isKadivOrDireksi = r.includes('kepala divisi') || r.includes('direksi');

    let pengajuan = 0;
    let analisis = 0;
    let pinjaman = 0;

    cases.forEach((c) => {
      const waitingCompanySign =
        c.status === 'Akad & Pencairan' && Boolean(c.contract) && !c.contract?.companySign;
      const readyDisburse =
        c.status === 'Akad & Pencairan' &&
        Boolean(c.contract?.applicantSign && c.contract?.companySign);
      const loanHealth = evaluatePumkLoanHealth(c);

      const needPengajuan = (isSuperAdmin || isVerifikator) && c.status === 'Pengajuan Masuk';
      const needAnalisis =
        (isSuperAdmin &&
          (c.status === 'Analisis 5C' ||
            c.status === 'Rekomendasi PUMK' ||
            c.status === 'Komite Pendanaan')) ||
        (isAnalis && (c.status === 'Analisis 5C' || c.status === 'Rekomendasi PUMK')) ||
        ((isKomite || isKadivOrDireksi) && c.status === 'Komite Pendanaan');
      const needPinjaman =
        (isSuperAdmin &&
          (c.status === 'Akad & Pencairan' ||
            c.status === 'Dalam Penanganan / Restrukturisasi' ||
            c.status === 'Lunas — Evaluasi Kelanjutan' ||
            Boolean(c.pendingRestructure) ||
            loanHealth.isBermasalah)) ||
        (isVerifikator &&
          ((c.status === 'Akad & Pencairan' && !c.contract) || readyDisburse)) ||
        (isAnalis &&
          (c.status === 'Dalam Penanganan / Restrukturisasi' ||
            c.status === 'Lunas — Evaluasi Kelanjutan' ||
            loanHealth.isBermasalah)) ||
        (isKomite && Boolean(c.pendingRestructure)) ||
        (isKadivOrDireksi && (waitingCompanySign || Boolean(c.pendingRestructure)));

      if (needPengajuan) pengajuan += 1;
      if (needAnalisis) analisis += 1;
      if (needPinjaman) pinjaman += 1;
    });

    return {
      total: pengajuan + analisis + pinjaman,
      pengajuan,
      'analisis-5c': analisis,
      pinjaman
    };
  }, [pumkFlow, session.roleLabel]);

  const pendingPumkCount = pendingPumkBySub.total;

  useEffect(() => {
    if (
      activeMenuId === 'pumk' &&
      pendingPumkCount > 0 &&
      activeSubmoduleId !== 'pengajuan' &&
      !getUrlParam('sub')
    ) {
      setActiveSubmoduleId('pengajuan');
    }
  }, [activeMenuId, pendingPumkCount, activeSubmoduleId]);

  const currentMenu = ADMIN_MENUS.find((m) => m.id === activeMenuId) || ADMIN_MENUS[0];
  const currentMenuSubmodules = getMenuSubmodules(currentMenu);
  const currentSubmodule =
    currentMenuSubmodules.find((s) => s.id === activeSubmoduleId) ||
    currentMenuSubmodules[0] ||
    currentMenu.submodules[0];

  const handleSelectMenu = (
    menuId: AdminMenuId,
    submoduleId?: string,
    drillTarget?: DashboardDrillDownTarget
  ) => {
    const target = ADMIN_MENUS.find((m) => m.id === menuId) || ADMIN_MENUS[0];
    const targetSubmodules = getMenuSubmodules(target);
    setActiveMenuId(target.id);
    const nextSub =
      submoduleId && targetSubmodules.some((s) => s.id === submoduleId)
        ? submoduleId
        : target.id === 'perencanaan' && pendingPlanningCount > 0
        ? 'program'
        : target.id === 'implementasi' && pendingImplementationCount > 0
        ? 'ppm'
        : target.id === 'pumk' && pendingPumkCount > 0
        ? 'pengajuan'
        : target.id === 'pumk' && targetSubmodules.some((s) => s.id === roleDefaultPumkSub(session.roleLabel))
        ? roleDefaultPumkSub(session.roleLabel)
        : targetSubmodules[0]?.id || target.submodules[0].id;
    setActiveSubmoduleId(nextSub);
    updateUrlParams({
      menu: target.id,
      sub: nextSub,
      program: drillTarget?.programId ?? null,
      case: drillTarget?.caseId ?? null
    });
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderSidebarNav = () => (
    <nav aria-label="Menu Utama Web Admin" className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
      {ADMIN_NAV_GROUPS.filter((grp) => grp.id === 'utama' || grp.id === 'siklus').map((grp) => {
        const items = ADMIN_MENUS.filter((m) => m.group === grp.id);
        return (
          <div key={grp.id} className="space-y-1">
            <div className="px-3 pb-1 text-sm font-semibold uppercase tracking-wider text-slate-400">
              {grp.label}
            </div>
            {items.map((item) => {
              const Icon = MENU_ICONS[item.id];
              const isActive = item.id === currentMenu.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectMenu(item.id)}
                  className={`w-full px-3 py-2.5 rounded-lg flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-sky-600/20 text-white border border-sky-400/30 font-semibold'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06] border border-transparent font-medium'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 flex-shrink-0 ${
                      isActive ? 'text-sky-300' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate flex-1">{item.label}</span>
                  {item.id === 'perencanaan' && pendingPlanningCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-sm font-bold leading-none flex-shrink-0">
                      {pendingPlanningCount}
                    </span>
                  )}
                  {item.id === 'implementasi' && pendingImplementationCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-sm font-bold leading-none flex-shrink-0">
                      {pendingImplementationCount}
                    </span>
                  )}
                  {item.id === 'pumk' && pendingPumkCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-sm font-bold leading-none flex-shrink-0">
                      {pendingPumkCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[#FAFAF8] text-slate-900">
      {/* Desktop Institutional Sidebar — All 13 Menus Grouped Clearly */}
      <aside className="hidden lg:flex lg:w-72 flex-shrink-0 flex-col bg-[#0B1521] text-white border-r border-slate-800 sticky top-0 h-screen">
        <div className="h-18 px-5 border-b border-white/10 flex items-center justify-between gap-2 flex-shrink-0">
          <button type="button" onClick={onNavigateHome} className="cursor-pointer">
            <BrandMark variant="dark" compact />
          </button>
        </div>

        {renderSidebarNav()}

        <div className="px-5 py-3.5 border-t border-white/10 text-sm text-slate-400 flex items-center gap-2 flex-shrink-0">
          <Award className="w-4 h-4 text-sky-400 flex-shrink-0" />
          <span className="truncate">13 Modul KAK · Akses Penuh</span>
        </div>
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-950/50 backdrop-blur-[1px] flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] h-full bg-[#0B1521] text-white flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-18 px-5 border-b border-white/10 flex items-center justify-between">
              <BrandMark variant="dark" compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarNav()}
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Minimal Top Bar */}
        <header className="sticky top-0 z-30 h-18 px-5 sm:px-8 lg:px-10 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka daftar menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <span>Web Admin Internal</span>
                <span aria-hidden="true">/</span>
                <span className="text-sky-800 font-semibold">{currentMenu.kakRef}</span>
              </div>
              <div className="font-bold text-slate-950 truncate">{currentMenu.label}</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 flex-shrink-0">
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-sm">
              <span className="font-semibold text-slate-900">{session.name}</span>
              <span className="text-slate-400">·</span>
              <span className="text-sky-800 font-medium">{session.roleLabel}</span>
            </div>

            <button
              type="button"
              onClick={fetchSnapshots}
              disabled={isRefreshing}
              title="Muat ulang data snapshot JSON"
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-950 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onNavigateHome}
              className="hidden sm:inline-flex px-3.5 py-2 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 font-medium transition-colors cursor-pointer"
            >
              Beranda
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        {/* Submodule Horizontal Tab Strip + Workspace */}
        <main className="flex-1 px-5 sm:px-8 lg:px-10 py-7 space-y-6 max-w-[1680px] w-full mx-auto">
          {/* Page Intro & Summary */}
          <div className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
                  {currentMenu.label}
                </h1>
                <p className="mt-1 text-slate-600 max-w-3xl">{currentSubmodule.description}</p>
              </div>
             
            </div>

            {/* Horizontal Submodule Tabs (shown whenever menu has >1 visible submodule) */}
            {currentMenuSubmodules.length > 1 && (
              <div
                role="tablist"
                aria-label={`Submodul ${currentMenu.label}`}
                className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3"
              >
                {currentMenuSubmodules.map((sub) => {
                  const active = sub.id === currentSubmodule.id;
                  return (
                    <button
                      key={sub.id}
                      role="tab"
                      aria-selected={active}
                      type="button"
                      onClick={() => {
                        setActiveSubmoduleId(sub.id);
                        updateUrlParams({ menu: currentMenu.id, sub: sub.id, program: null, case: null });
                      }}
                      className={`px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0B1F33] text-white'
                          : 'bg-white text-slate-700 border border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span>{sub.label}</span>
                      {currentMenu.id === 'perencanaan' &&
                        sub.id === 'program' &&
                        pendingPlanningCount > 0 && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-sm font-bold leading-none ${
                              active ? 'bg-amber-400 text-slate-950' : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            {pendingPlanningCount}
                          </span>
                        )}
                      {currentMenu.id === 'implementasi' &&
                        sub.id === 'ppm' &&
                        pendingImplementationCount > 0 && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-sm font-bold leading-none ${
                              active ? 'bg-amber-400 text-slate-950' : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            {pendingImplementationCount}
                          </span>
                        )}
                      {currentMenu.id === 'pumk' &&
                        sub.id === 'pengajuan' &&
                        pendingPumkCount > 0 && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-sm font-bold leading-none ${
                              active ? 'bg-amber-400 text-slate-950' : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            {pendingPumkCount}
                          </span>
                        )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Workspace Content */}
          {!snapshots ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">
              Memuat data snapshot modul dari src/snapshots/...
            </div>
          ) : currentMenu.id === 'dashboard' ? (
            <DashboardPanel
              submoduleId={currentSubmodule.id}
              snapshots={snapshots}
              ppmFlow={ppmFlow}
              userRole={session.roleLabel}
              userName={session.name}
              onFlowSynced={setPpmFlow}
              onNavigateMenu={handleSelectMenu}
            />
          ) : currentMenu.id === 'perencanaan' && currentSubmodule.id === 'program' ? (
            <AdminPlanningWorkspace
              approverName={session.name}
              userRole={session.roleLabel}
              openNewProgramSignal={openNewProgramSignal}
              onFlowChanged={setPpmFlow}
              onNavigateSubmodule={(sub: PlanningSubmoduleId) => {
                setActiveSubmoduleId(sub);
                updateUrlParams({ menu: 'perencanaan', sub, program: null, case: null });
              }}
            />
          ) : currentMenu.id === 'perencanaan' &&
            (currentSubmodule.id === 'roadmap' || currentSubmodule.id === 'social-mapping') ? (
            <AdminPlanningStagesPanel
              submoduleId={currentSubmodule.id}
              approverName={session.name}
              userRole={session.roleLabel}
              onNavigateSubmodule={(sub: PlanningSubmoduleId) => {
                setActiveSubmoduleId(sub);
                updateUrlParams({ menu: 'perencanaan', sub, program: null, case: null });
              }}
            />
          ) : currentMenu.id === 'implementasi' && currentSubmodule.id === 'ppm' ? (
            <AdminPpmWorkspace
              approverName={session.name}
              userRole={session.roleLabel}
              onFlowChanged={setPpmFlow}
            />
          ) : currentMenu.id === 'pumk' ? (
            <AdminPumkWorkspace
              submoduleId={currentSubmodule.id}
              userRole={session.roleLabel}
              userName={session.name}
              onFlowChanged={setPumkFlow}
            />
          ) : (
            <ModuleWorkspace
              menuId={currentMenu.id}
              submoduleId={currentSubmodule.id}
              snapshots={snapshots}
            />
          )}
        </main>
      </div>
    </div>
  );
};
