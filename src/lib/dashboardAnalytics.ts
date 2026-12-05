import { PpmCase, PpmFlowSnapshot, PpmMonitoringVisit, PpmProgramPlan } from '../types/ppm';

export interface DashboardFilters {
  year: string; // 'all' or '2026', etc.
  pilar: string; // 'all' or pilar name
  region: string; // 'all' or region name
  status: string; // 'all' | 'perencanaan' | 'berjalan' | 'evaluasi' | 'selesai' | 'perhatian'
}

export interface ProgramDashboardRow {
  program: PpmProgramPlan;
  cases: PpmCase[];
  paguRkap: number;
  komitmen: number;
  pencairan: number;
  realisasi: number;
  sisaPagu: number;
  pencairanPct: number;
  realisasiPct: number;
  avgPhysicalPct: number;
  deviationPct: number;
  plannedBeneficiaries: number;
  realizedBeneficiaries: number;
  rag: 'Hijau' | 'Kuning' | 'Merah';
  stageBucket: 'Perencanaan' | 'Berjalan' | 'Evaluasi & LPJ' | 'Selesai' | 'Perlu Revisi';
  openFindingsCount: number;
  pendingActionsCount: number;
}

export interface PilarBudgetSummary {
  pilar: string;
  programCount: number;
  pagu: number;
  komitmen: number;
  pencairan: number;
  realisasi: number;
  sisaPagu: number;
  pencairanPct: number;
}

export interface RegionPortfolioSummary {
  region: string;
  programCount: number;
  caseCount: number;
  plannedBeneficiaries: number;
  realizedBeneficiaries: number;
  pagu: number;
  pencairan: number;
  realisasi: number;
  pilars: string[];
}

export interface RoleWorkloadItem {
  role: string;
  loginHint: string;
  pendingPlanning: number;
  pendingCases: number;
  total: number;
  targetMenu: 'perencanaan' | 'implementasi';
  targetSub: string;
}

export interface OperationalQueueItem {
  id: string;
  ticketNo: string;
  programId: string;
  caseId: string;
  title: string;
  partnerName: string;
  region: string;
  category: 'Proposal' | 'Pencairan' | 'Laporan Termin' | 'LPJ & Evaluasi';
  status: string;
  picRole: string;
  amount: number;
  date: string;
  urgent: boolean;
}

export interface FollowUpItem {
  id: string;
  caseId: string;
  programId: string;
  ticketNo: string;
  programTitle: string;
  baNo: string;
  officerName: string;
  visitedAt: string;
  gpsLocation: string;
  physicalPercent: number;
  checklistSummary: string;
  finding: string;
  priority: 'Rendah' | 'Sedang' | 'Tinggi';
  actionRequired: string;
  pic: string;
  deadline: string;
  status: 'Belum Dimulai' | 'Dalam Proses' | 'Selesai';
}

export interface RecentActivityItem {
  id: string;
  ticketNo: string;
  programId: string;
  caseId: string;
  stage: string;
  decision: string;
  actorName: string;
  note: string;
  actedAt: string;
  timestampMs: number;
  tone: 'emerald' | 'rose' | 'amber' | 'slate';
}

export interface DashboardAnalytics {
  availableYears: string[];
  availablePilars: string[];
  availableRegions: string[];

  // Konsistensi definisi angka (Aturan #2 PDF)
  totalPaguRkap: number;
  totalKomitmen: number;
  totalPencairan: number;
  totalRealisasi: number;
  totalSisaPagu: number;
  pencairanPct: number | null;
  realisasiVsPaguPct: number | null;
  realisasiVsPencairanPct: number | null;

  // Portofolio program
  programRows: ProgramDashboardRow[];
  totalPrograms: number;
  programsPlanned: number;
  programsRunning: number;
  programsEvaluation: number;
  programsCompleted: number;
  programsAttention: number;

  // Penerima manfaat (dengan indikator deduplikasi mitra)
  plannedBeneficiaries: number;
  realizedBeneficiaries: number;
  uniquePartnerCount: number;
  totalApprovedCases: number;
  hasPotentialDuplicatePartners: boolean;

  // KPI & Dampak
  evaluatedCount: number;
  kpiTercapai: number;
  kpiSebagian: number;
  kpiBelum: number;
  avgProposalScore: number | null;
  avgPhysicalProgress: number | null;

  // Breakdown
  byPilar: PilarBudgetSummary[];
  byRegion: RegionPortfolioSummary[];
  roleWorkloads: RoleWorkloadItem[];

  // Operasional & Risiko
  proposalQueue: OperationalQueueItem[];
  reportAndLpjQueue: OperationalQueueItem[];
  followUps: FollowUpItem[];
  openFollowUpsCount: number;
  highRiskItems: {
    id: string;
    title: string;
    detail: string;
    severity: 'Tinggi' | 'Sedang';
    programId?: string;
    caseId?: string;
    targetMenu: 'perencanaan' | 'implementasi';
    targetSub: string;
  }[];
  recentActivities: RecentActivityItem[];

  // Indikator kualitas data (Aturan #5 PDF)
  dataQuality: {
    programsWithBudgetAndTarget: number;
    totalProgramsRaw: number;
    casesWithDocuments: number;
    totalCasesFiltered: number;
    pendingRequirementsCount: number;
    completenessPct: number | null;
  };

  pendingExecutiveApprovals: number;
}

function getCaseDisbursed(c: PpmCase): number {
  if (c.status === 'Ditolak') return 0;
  const trancheDisbursed = (c.agreement?.tranches || [])
    .filter((t) => t.status === 'Dicairkan')
    .reduce((sum, t) => sum + t.amount, 0);
  if (trancheDisbursed > 0) return trancheDisbursed;
  return c.disbursement?.disbursedAmount || 0;
}

function getCaseRealisasi(c: PpmCase): number {
  if (c.status === 'Ditolak') return 0;
  if (c.lpj && c.lpj.totalSpent > 0) return c.lpj.totalSpent;
  if (c.progressReports.length > 0) {
    // Laporan progres mencatat realisasi secara kumulatif s.d. termin berjalan
    const sorted = [...c.progressReports].sort(
      (a, b) => (b.termNumber ?? 1) - (a.termNumber ?? 1)
    );
    return sorted[0]?.spentAmount || 0;
  }
  return 0;
}

function getCasePhysicalPct(c: PpmCase): number | null {
  if (c.status === 'Selesai') return 100;
  if (c.progressReports.length > 0) {
    const sorted = [...c.progressReports].sort(
      (a, b) => (b.termNumber ?? 1) - (a.termNumber ?? 1)
    );
    return sorted[0]?.percent ?? 0;
  }
  if (c.monitoringVisits.length > 0) {
    return c.monitoringVisits[0]?.physicalPercent ?? 0;
  }
  return null;
}

function getProgramStageBucket(
  program: PpmProgramPlan,
  cases: PpmCase[]
): ProgramDashboardRow['stageBucket'] {
  if (program.status === 'Perlu Revisi') return 'Perlu Revisi';
  if (program.status !== 'Dipublikasikan') return 'Perencanaan';
  const activeCases = cases.filter((c) => c.status !== 'Ditolak');
  if (activeCases.length === 0) return 'Perencanaan';
  if (activeCases.every((c) => c.status === 'Selesai')) return 'Selesai';
  if (activeCases.some((c) => c.status === 'Evaluasi & LPJ')) return 'Evaluasi & LPJ';
  return 'Berjalan';
}

function matchesStatusFilter(row: ProgramDashboardRow, filter: string): boolean {
  if (filter === 'all') return true;
  if (filter === 'perencanaan') return row.stageBucket === 'Perencanaan';
  if (filter === 'berjalan') return row.stageBucket === 'Berjalan';
  if (filter === 'evaluasi') return row.stageBucket === 'Evaluasi & LPJ';
  if (filter === 'selesai') return row.stageBucket === 'Selesai';
  if (filter === 'perhatian') return row.rag !== 'Hijau' || row.stageBucket === 'Perlu Revisi';
  return true;
}

export function buildDashboardAnalytics(
  flow: PpmFlowSnapshot | null,
  filters: DashboardFilters
): DashboardAnalytics {
  const allPrograms = flow?.programs || [];
  const allCases = flow?.cases || [];

  const availableYears = Array.from(
    new Set(
      allPrograms.map(
        (p) => String(p.startDate?.slice(0, 4) || p.code?.match(/20\d{2}/)?.[0] || '2026')
      )
    )
  ).sort();
  const availablePilars = Array.from(new Set(allPrograms.map((p) => p.pilar))).sort();
  const availableRegions = Array.from(
    new Set([...allPrograms.map((p) => p.region), ...allCases.map((c) => c.region)])
  )
    .filter(Boolean)
    .sort();

  const preFilteredPrograms = allPrograms.filter((p) => {
    const yr = String(p.startDate?.slice(0, 4) || p.code?.match(/20\d{2}/)?.[0] || '2026');
    if (filters.year !== 'all' && yr !== filters.year) return false;
    if (filters.pilar !== 'all' && p.pilar !== filters.pilar) return false;
    if (filters.region !== 'all' && p.region !== filters.region) return false;
    return true;
  });

  const rawRows: ProgramDashboardRow[] = preFilteredPrograms.map((program) => {
    const cases = allCases.filter((c) => c.programId === program.id);
    const nonRejected = cases.filter((c) => c.status !== 'Ditolak');
    const paguRkap = program.budgetRkap || 0;
    const komitmen = nonRejected.reduce(
      (sum, c) => sum + (c.assessment?.approvedAmount || 0),
      0
    );
    const pencairan = nonRejected.reduce((sum, c) => sum + getCaseDisbursed(c), 0);
    const realisasi = nonRejected.reduce((sum, c) => sum + getCaseRealisasi(c), 0);
    const sisaPagu = Math.max(0, paguRkap - pencairan);
    const pencairanPct = paguRkap > 0 ? Math.min(100, Math.round((pencairan / paguRkap) * 100)) : 0;
    const realisasiPct = paguRkap > 0 ? Math.min(100, Math.round((realisasi / paguRkap) * 100)) : 0;

    const physicalVals = nonRejected
      .map((c) => getCasePhysicalPct(c))
      .filter((v): v is number => v !== null);
    const avgPhysicalPct =
      physicalVals.length > 0
        ? Math.round(physicalVals.reduce((s, v) => s + v, 0) / physicalVals.length)
        : 0;

    const financialPctOfCommitted =
      komitmen > 0 ? Math.min(100, Math.round((realisasi / komitmen) * 100)) : pencairanPct;
    const deviationPct = avgPhysicalPct - financialPctOfCommitted;

    const openFindingsCount = nonRejected.reduce(
      (sum, c) =>
        sum +
        c.monitoringVisits.filter(
          (mv) =>
            mv.findingPriority === 'Tinggi' ||
            mv.findingPriority === 'Sedang' ||
            (mv.followUpStatus && mv.followUpStatus !== 'Selesai')
        ).length,
      0
    );

    const hasHighRisk = nonRejected.some((c) =>
      c.monitoringVisits.some((mv) => mv.findingPriority === 'Tinggi')
    );
    const stageBucket = getProgramStageBucket(program, cases);

    let rag: 'Hijau' | 'Kuning' | 'Merah' = 'Hijau';
    if (
      program.status === 'Perlu Revisi' ||
      hasHighRisk ||
      (komitmen > 0 && realisasi > komitmen) ||
      deviationPct < -20
    ) {
      rag = 'Merah';
    } else if (openFindingsCount > 0 || deviationPct < -10) {
      rag = 'Kuning';
    }

    const pendingActionsCount = nonRejected.reduce((sum, c) => {
      const pProg = c.progressReports.filter(
        (pr) => !pr.reviewStatus || pr.reviewStatus === 'Menunggu Persetujuan'
      ).length;
      const pMon = c.monitoringVisits.filter(
        (mv) => !mv.reviewStatus || mv.reviewStatus === 'Menunggu Persetujuan'
      ).length;
      const pTranche =
        c.agreement?.tranches.filter((t) => t.status === 'Menunggu Verifikasi').length || 0;
      const pLpj = c.status === 'Evaluasi & LPJ' ? 1 : 0;
      return sum + pProg + pMon + pTranche + pLpj;
    }, 0);

    const realizedBeneficiaries = nonRejected
      .filter((c) => c.stage >= 5 || c.status === 'Selesai')
      .reduce((sum, c) => sum + (c.beneficiaryCount || 0), 0);

    return {
      program,
      cases,
      paguRkap,
      komitmen,
      pencairan,
      realisasi,
      sisaPagu,
      pencairanPct,
      realisasiPct,
      avgPhysicalPct,
      deviationPct,
      plannedBeneficiaries: program.targetBeneficiaries || 0,
      realizedBeneficiaries,
      rag,
      stageBucket,
      openFindingsCount,
      pendingActionsCount
    };
  });

  const programRows = rawRows.filter((row) => matchesStatusFilter(row, filters.status));
  const filteredProgramIds = new Set(programRows.map((r) => r.program.id));
  const filteredCases = allCases.filter((c) => filteredProgramIds.has(c.programId));
  const nonRejectedCases = filteredCases.filter((c) => c.status !== 'Ditolak');

  const totalPaguRkap = programRows.reduce((s, r) => s + r.paguRkap, 0);
  const totalKomitmen = programRows.reduce((s, r) => s + r.komitmen, 0);
  const totalPencairan = programRows.reduce((s, r) => s + r.pencairan, 0);
  const totalRealisasi = programRows.reduce((s, r) => s + r.realisasi, 0);
  const totalSisaPagu = Math.max(0, totalPaguRkap - totalPencairan);

  const pencairanPct =
    totalPaguRkap > 0 ? Number(((totalPencairan / totalPaguRkap) * 100).toFixed(1)) : null;
  const realisasiVsPaguPct =
    totalPaguRkap > 0 ? Number(((totalRealisasi / totalPaguRkap) * 100).toFixed(1)) : null;
  const realisasiVsPencairanPct =
    totalPencairan > 0 ? Number(((totalRealisasi / totalPencairan) * 100).toFixed(1)) : null;

  const programsPlanned = programRows.filter((r) => r.stageBucket === 'Perencanaan').length;
  const programsRunning = programRows.filter((r) => r.stageBucket === 'Berjalan').length;
  const programsEvaluation = programRows.filter((r) => r.stageBucket === 'Evaluasi & LPJ').length;
  const programsCompleted = programRows.filter((r) => r.stageBucket === 'Selesai').length;
  const programsAttention = programRows.filter(
    (r) => r.rag !== 'Hijau' || r.stageBucket === 'Perlu Revisi'
  ).length;

  const plannedBeneficiaries = programRows.reduce((s, r) => s + r.plannedBeneficiaries, 0);
  const approvedCases = nonRejectedCases.filter((c) => c.stage >= 5 || c.status === 'Selesai');
  const realizedBeneficiaries = approvedCases.reduce((s, c) => s + (c.beneficiaryCount || 0), 0);
  const uniquePartners = new Set(approvedCases.map((c) => c.partnerName.trim().toLowerCase()));
  const hasPotentialDuplicatePartners =
    approvedCases.length > 1 && uniquePartners.size < approvedCases.length;

  const evaluatedCases = nonRejectedCases.filter(
    (c) => Boolean(c.evaluation?.actualAchievement) || c.status === 'Selesai'
  );
  const kpiTercapai = evaluatedCases.filter((c) => c.evaluation?.kpiStatus === 'Tercapai').length;
  const kpiSebagian = evaluatedCases.filter(
    (c) => c.evaluation?.kpiStatus === 'Tercapai Sebagian'
  ).length;
  const kpiBelum = evaluatedCases.filter(
    (c) => c.evaluation?.kpiStatus === 'Belum Tercapai'
  ).length;

  const scoredVals = nonRejectedCases
    .map((c) => c.assessment?.score ?? c.implementationReview?.score ?? null)
    .filter((s): s is number => typeof s === 'number' && s > 0);
  const avgProposalScore =
    scoredVals.length > 0
      ? Math.round(scoredVals.reduce((a, b) => a + b, 0) / scoredVals.length)
      : null;

  const allPhysicalVals = nonRejectedCases
    .map((c) => getCasePhysicalPct(c))
    .filter((v): v is number => v !== null);
  const avgPhysicalProgress =
    allPhysicalVals.length > 0
      ? Math.round(allPhysicalVals.reduce((a, b) => a + b, 0) / allPhysicalVals.length)
      : null;

  // Agregasi per Pilar
  const pilarMap = new Map<string, PilarBudgetSummary>();
  programRows.forEach((r) => {
    const existing = pilarMap.get(r.program.pilar) || {
      pilar: r.program.pilar,
      programCount: 0,
      pagu: 0,
      komitmen: 0,
      pencairan: 0,
      realisasi: 0,
      sisaPagu: 0,
      pencairanPct: 0
    };
    existing.programCount += 1;
    existing.pagu += r.paguRkap;
    existing.komitmen += r.komitmen;
    existing.pencairan += r.pencairan;
    existing.realisasi += r.realisasi;
    existing.sisaPagu = Math.max(0, existing.pagu - existing.pencairan);
    existing.pencairanPct =
      existing.pagu > 0 ? Math.min(100, Math.round((existing.pencairan / existing.pagu) * 100)) : 0;
    pilarMap.set(r.program.pilar, existing);
  });
  const byPilar = Array.from(pilarMap.values()).sort((a, b) => b.pagu - a.pagu);

  // Agregasi per Wilayah Operasi
  const regionMap = new Map<string, RegionPortfolioSummary>();
  programRows.forEach((r) => {
    const reg = r.program.region || 'Lainnya';
    const existing = regionMap.get(reg) || {
      region: reg,
      programCount: 0,
      caseCount: 0,
      plannedBeneficiaries: 0,
      realizedBeneficiaries: 0,
      pagu: 0,
      pencairan: 0,
      realisasi: 0,
      pilars: []
    };
    existing.programCount += 1;
    existing.caseCount += r.cases.length;
    existing.plannedBeneficiaries += r.plannedBeneficiaries;
    existing.realizedBeneficiaries += r.realizedBeneficiaries;
    existing.pagu += r.paguRkap;
    existing.pencairan += r.pencairan;
    existing.realisasi += r.realisasi;
    if (!existing.pilars.includes(r.program.pilar)) {
      existing.pilars.push(r.program.pilar);
    }
    regionMap.set(reg, existing);
  });
  const byRegion = Array.from(regionMap.values()).sort((a, b) => b.pagu - a.pagu);

  // Beban kerja & antrean keputusan per peran
  const filteredProgramsList = programRows.map((r) => r.program);
  const pendingPlanPerencanaan = filteredProgramsList.filter(
    (p) => p.status === 'Perlu Revisi' || p.status === 'Draft Program'
  ).length;
  const pendingPlanReviewer = filteredProgramsList.filter(
    (p) => p.status === 'Review Substansi'
  ).length;
  const pendingPlanKadiv = filteredProgramsList.filter(
    (p) => p.status === 'Review Kepala Divisi'
  ).length;
  const pendingPlanDireksi = filteredProgramsList.filter(
    (p) => p.status === 'Persetujuan Direksi'
  ).length;
  const pendingPlanPublish = filteredProgramsList.filter(
    (p) => p.status === 'Disetujui Direksi'
  ).length;

  const pendingCaseImpl = nonRejectedCases.filter((c) => {
    const hasDisbursed = c.agreement?.tranches?.some((t) => t.status === 'Dicairkan');
    const readyT1 =
      c.stage === 5 &&
      c.agreement &&
      !hasDisbursed &&
      Boolean(c.agreement.direksiSign && c.agreement.applicantSign);
    const nextTranche = c.agreement?.tranches?.some((t) => t.status === 'Menunggu Verifikasi');
    const pProg = c.progressReports.some(
      (pr) => !pr.reviewStatus || pr.reviewStatus === 'Menunggu Persetujuan'
    );
    const pMon = c.monitoringVisits.some(
      (mv) => !mv.reviewStatus || mv.reviewStatus === 'Menunggu Persetujuan'
    );
    const pLpj = c.status === 'Evaluasi & LPJ' && Boolean(c.lpj) && !c.lpj?.implementationCheckedBy;
    return (
      c.status === 'Pengajuan Masuk' ||
      c.status === 'Pemeriksaan Administrasi' ||
      c.status === 'Pemeriksaan Berkas' ||
      c.status === 'Proses Pencairan & SPK' ||
      readyT1 ||
      Boolean(nextTranche) ||
      pProg ||
      pMon ||
      pLpj
    );
  }).length;

  const pendingCaseReviewer = nonRejectedCases.filter(
    (c) => c.status === 'Scoring Proposal' || c.status === 'Penilaian Implementasi'
  ).length;

  const pendingCaseKadiv = nonRejectedCases.filter(
    (c) =>
      c.status === 'Review Kepala Divisi' ||
      c.status === 'Persetujuan Direksi' ||
      c.status === 'Menunggu Persetujuan' ||
      (c.status === 'Evaluasi & LPJ' && Boolean(c.lpj) && !c.lpj?.kadivReviewedBy)
  ).length;

  const pendingCasePetugas = nonRejectedCases.filter(
    (c) =>
      c.status === 'Survei Lapangan' ||
      (c.stage >= 6 && c.status !== 'Selesai' && !c.evaluation?.fieldVerifiedBy)
  ).length;

  const pendingCaseKomite = nonRejectedCases.filter(
    (c) => c.status === 'Keputusan Komite' || c.status === 'Layak Bersyarat'
  ).length;

  const pendingCaseDireksi = nonRejectedCases.filter((c) => {
    const hasDisbursed = c.agreement?.tranches?.some((t) => t.status === 'Dicairkan');
    const waitingSign = c.stage === 5 && c.agreement && !hasDisbursed && !c.agreement.direksiSign;
    return (
      c.status === 'Persetujuan Direksi' ||
      c.status === 'Menunggu Persetujuan' ||
      Boolean(waitingSign)
    );
  }).length;

  const pendingCaseMonev = nonRejectedCases.filter((c) => c.status === 'Evaluasi & LPJ').length;

  const roleWorkloads: RoleWorkloadItem[] = [
    {
      role: 'Staf Bidang Implementasi',
      loginHint: 'implementasi',
      pendingPlanning: pendingPlanPublish,
      pendingCases: pendingCaseImpl,
      total: pendingPlanPublish + pendingCaseImpl,
      targetMenu: 'implementasi',
      targetSub: 'ppm'
    },
    {
      role: 'BP / Tim Monev & Perencanaan',
      loginHint: 'perencanaan',
      pendingPlanning: pendingPlanPerencanaan,
      pendingCases: pendingCaseMonev,
      total: pendingPlanPerencanaan + pendingCaseMonev,
      targetMenu: pendingPlanPerencanaan > 0 ? 'perencanaan' : 'implementasi',
      targetSub: pendingPlanPerencanaan > 0 ? 'program' : 'ppm'
    },
    {
      role: 'Reviewer BI/BK',
      loginHint: 'reviewer',
      pendingPlanning: pendingPlanReviewer,
      pendingCases: pendingCaseReviewer,
      total: pendingPlanReviewer + pendingCaseReviewer,
      targetMenu: pendingPlanReviewer > 0 ? 'perencanaan' : 'implementasi',
      targetSub: pendingPlanReviewer > 0 ? 'program' : 'ppm'
    },
    {
      role: 'Kepala Divisi',
      loginHint: 'kadiv',
      pendingPlanning: pendingPlanKadiv,
      pendingCases: pendingCaseKadiv,
      total: pendingPlanKadiv + pendingCaseKadiv,
      targetMenu: pendingPlanKadiv > 0 ? 'perencanaan' : 'implementasi',
      targetSub: pendingPlanKadiv > 0 ? 'program' : 'ppm'
    },
    {
      role: 'Komite Seleksi',
      loginHint: 'komite',
      pendingPlanning: 0,
      pendingCases: pendingCaseKomite,
      total: pendingCaseKomite,
      targetMenu: 'implementasi',
      targetSub: 'ppm'
    },
    {
      role: 'Direksi',
      loginHint: 'direksi',
      pendingPlanning: pendingPlanDireksi,
      pendingCases: pendingCaseDireksi,
      total: pendingPlanDireksi + pendingCaseDireksi,
      targetMenu: pendingPlanDireksi > 0 ? 'perencanaan' : 'implementasi',
      targetSub: pendingPlanDireksi > 0 ? 'program' : 'ppm'
    },
    {
      role: 'Petugas Lapangan (PWA)',
      loginHint: 'petugas',
      pendingPlanning: 0,
      pendingCases: pendingCasePetugas,
      total: pendingCasePetugas,
      targetMenu: 'implementasi',
      targetSub: 'ppm'
    }
  ];

  const pendingExecutiveApprovals =
    pendingPlanKadiv + pendingPlanDireksi + pendingCaseKadiv + pendingCaseDireksi;

  // Antrean Proposal & Verifikasi Operasional
  const proposalQueue: OperationalQueueItem[] = [];
  const reportAndLpjQueue: OperationalQueueItem[] = [];

  nonRejectedCases.forEach((c) => {
    const amount = c.assessment?.approvedAmount || c.requestedAmount;
    if (c.stage < 5) {
      const picMap: Record<string, string> = {
        'Pengajuan Masuk': 'Staf Bidang Implementasi',
        'Pemeriksaan Administrasi': 'Staf Bidang Implementasi',
        'Pemeriksaan Berkas': 'Staf Bidang Implementasi',
        'Perlu Dilengkapi': 'Pemohon / Mitra',
        'Scoring Proposal': 'Reviewer BI/BK',
        'Penilaian Implementasi': 'Reviewer BI/BK',
        'Review Kepala Divisi': 'Kepala Divisi',
        'Survei Lapangan': 'Petugas Lapangan',
        'Keputusan Komite': 'Komite Seleksi',
        'Layak Bersyarat': 'Komite Seleksi',
        'Persetujuan Direksi': 'Direksi / Kadiv',
        'Menunggu Persetujuan': 'Direksi / Kadiv'
      };
      proposalQueue.push({
        id: `q-prop-${c.id}`,
        ticketNo: c.ticketNo,
        programId: c.programId,
        caseId: c.id,
        title: c.title,
        partnerName: c.partnerName,
        region: c.region,
        category: 'Proposal',
        status: c.status,
        picRole: picMap[c.status] || 'Bidang Implementasi',
        amount,
        date: c.submittedAt,
        urgent: c.status === 'Pengajuan Masuk' || c.status === 'Survei Lapangan'
      });
    }

    if (c.stage === 5) {
      const hasDisbursed = c.agreement?.tranches.some((t) => t.status === 'Dicairkan');
      if (!c.agreement) {
        reportAndLpjQueue.push({
          id: `q-spk-${c.id}`,
          ticketNo: c.ticketNo,
          programId: c.programId,
          caseId: c.id,
          title: c.title,
          partnerName: c.partnerName,
          region: c.region,
          category: 'Pencairan',
          status: 'Menunggu Penerbitan SPK / MoU',
          picRole: 'Staf Bidang Implementasi',
          amount,
          date: c.submittedAt,
          urgent: true
        });
      } else if (!hasDisbursed && (!c.agreement.direksiSign || !c.agreement.applicantSign)) {
        reportAndLpjQueue.push({
          id: `q-esign-${c.id}`,
          ticketNo: c.ticketNo,
          programId: c.programId,
          caseId: c.id,
          title: c.title,
          partnerName: c.partnerName,
          region: c.region,
          category: 'Pencairan',
          status: !c.agreement.direksiSign ? 'Menunggu E-Sign Direksi' : 'Menunggu E-Sign Pemohon',
          picRole: !c.agreement.direksiSign ? 'Direksi' : 'Pemohon / Mitra',
          amount,
          date: c.agreement.preparedAt,
          urgent: true
        });
      } else if (!hasDisbursed) {
        reportAndLpjQueue.push({
          id: `q-t1-${c.id}`,
          ticketNo: c.ticketNo,
          programId: c.programId,
          caseId: c.id,
          title: c.title,
          partnerName: c.partnerName,
          region: c.region,
          category: 'Pencairan',
          status: 'Siap Pencairan Termin 1',
          picRole: 'Staf Bidang Implementasi',
          amount: c.agreement.tranches[0]?.amount || amount,
          date: c.agreement.preparedAt,
          urgent: true
        });
      }

      const pendingVerifTranche = c.agreement?.tranches.find(
        (t) => t.status === 'Menunggu Verifikasi'
      );
      if (pendingVerifTranche) {
        reportAndLpjQueue.push({
          id: `q-tr-${pendingVerifTranche.id}`,
          ticketNo: c.ticketNo,
          programId: c.programId,
          caseId: c.id,
          title: `${c.title} — ${pendingVerifTranche.label}`,
          partnerName: c.partnerName,
          region: c.region,
          category: 'Pencairan',
          status: `Menunggu Verifikasi Termin ${pendingVerifTranche.termNumber}`,
          picRole: 'Staf Bidang Implementasi',
          amount: pendingVerifTranche.amount,
          date: pendingVerifTranche.verificationRequestedAt || c.submittedAt,
          urgent: true
        });
      }

      const pendingProg = c.progressReports.filter(
        (pr) => !pr.reviewStatus || pr.reviewStatus === 'Menunggu Persetujuan'
      );
      const pendingMon = c.monitoringVisits.filter(
        (mv) => !mv.reviewStatus || mv.reviewStatus === 'Menunggu Persetujuan'
      );
      if (pendingProg.length + pendingMon.length > 0) {
        reportAndLpjQueue.push({
          id: `q-rep-${c.id}`,
          ticketNo: c.ticketNo,
          programId: c.programId,
          caseId: c.id,
          title: c.title,
          partnerName: c.partnerName,
          region: c.region,
          category: 'Laporan Termin',
          status: `${pendingProg.length + pendingMon.length} Laporan Menunggu Persetujuan`,
          picRole: 'Staf Bidang Implementasi',
          amount,
          date: pendingProg[0]?.reportedAt || pendingMon[0]?.visitedAt || c.submittedAt,
          urgent: true
        });
      }
    }

    if (c.status === 'Evaluasi & LPJ') {
      const nextRole = !c.lpj
        ? 'Pemohon / Mitra'
        : !c.lpj.implementationCheckedBy
          ? 'Staf Bidang Implementasi'
          : !c.evaluation?.fieldVerifiedBy
            ? 'Petugas Lapangan'
            : !c.lpj.kadivReviewedBy
              ? 'Kepala Divisi'
              : 'BP / Tim Monev';
      reportAndLpjQueue.push({
        id: `q-lpj-${c.id}`,
        ticketNo: c.ticketNo,
        programId: c.programId,
        caseId: c.id,
        title: c.title,
        partnerName: c.partnerName,
        region: c.region,
        category: 'LPJ & Evaluasi',
        status: c.lpj?.verificationStatus || 'Evaluasi & LPJ',
        picRole: nextRole,
        amount: c.lpj?.totalSpent || amount,
        date: c.lpj?.submittedAt || c.submittedAt,
        urgent: true
      });
    }
  });

  // Monitoring & Tindak Lanjut Temuan
  const followUps: FollowUpItem[] = [];
  nonRejectedCases.forEach((c) => {
    c.monitoringVisits.forEach((mv: PpmMonitoringVisit) => {
      followUps.push({
        id: mv.id,
        caseId: c.id,
        programId: c.programId,
        ticketNo: c.ticketNo,
        programTitle: c.title,
        baNo: mv.baMonitoringNo || mv.visitedAt,
        officerName: mv.officerName,
        visitedAt: mv.visitTimestamp || mv.visitedAt,
        gpsLocation: mv.gpsLocation || '-',
        physicalPercent: mv.physicalPercent,
        checklistSummary: `${mv.checklistPassed?.length ?? 0}/${mv.checklistTotal ?? 8} sesuai`,
        finding: mv.findings || mv.issues || 'Pelaksanaan sesuai rencana.',
        priority: mv.findingPriority || 'Rendah',
        actionRequired: mv.actionRequired || mv.recommendation || 'Lanjutkan monitoring berkala.',
        pic: mv.followUpPic || 'Mitra',
        deadline: mv.followUpDeadline || '-',
        status: mv.followUpStatus || 'Selesai'
      });
    });
  });
  followUps.sort((a, b) => (b.visitedAt || '').localeCompare(a.visitedAt || ''));
  const openFollowUpsCount = followUps.filter((f) => f.status !== 'Selesai').length;

  // Risiko & Perhatian Eksekutif
  const highRiskItems: DashboardAnalytics['highRiskItems'] = [];
  programRows.forEach((r) => {
    if (r.program.status === 'Perlu Revisi') {
      highRiskItems.push({
        id: `risk-prg-${r.program.id}`,
        title: `Program Perlu Revisi: ${r.program.code}`,
        detail: `${r.program.title} (${r.program.region}) memerlukan perbaikan perencanaan sebelum disetujui.`,
        severity: 'Tinggi',
        programId: r.program.id,
        targetMenu: 'perencanaan',
        targetSub: 'program'
      });
    }
    if (r.komitmen > 0 && r.realisasi > r.komitmen) {
      highRiskItems.push({
        id: `risk-over-${r.program.id}`,
        title: `Deviasi Realisasi Melebihi Komitmen: ${r.program.code}`,
        detail: `Realisasi melebihi komitmen disetujui pada program ${r.program.title}.`,
        severity: 'Tinggi',
        programId: r.program.id,
        targetMenu: 'implementasi',
        targetSub: 'ppm'
      });
    }
  });
  followUps
    .filter((f) => f.priority === 'Tinggi' || (f.priority === 'Sedang' && f.status !== 'Selesai'))
    .slice(0, 5)
    .forEach((f) => {
      highRiskItems.push({
        id: `risk-fu-${f.id}`,
        title: `Temuan Lapangan (${f.priority}): ${f.ticketNo}`,
        detail: `${f.finding} · PIC: ${f.pic} (Tenggat: ${f.deadline})`,
        severity: f.priority === 'Tinggi' ? 'Tinggi' : 'Sedang',
        programId: f.programId,
        caseId: f.caseId,
        targetMenu: 'implementasi',
        targetSub: 'ppm'
      });
    });
  if (pendingExecutiveApprovals > 0) {
    highRiskItems.push({
      id: 'risk-exec-approvals',
      title: `${pendingExecutiveApprovals} Persetujuan Menunggu Direksi / Kepala Divisi`,
      detail: 'Terdapat berkas perencanaan, proposal, E-Sign, atau pengesahan LPJ yang menunggu keputusan pimpinan.',
      severity: 'Sedang',
      targetMenu: pendingPlanDireksi + pendingPlanKadiv > 0 ? 'perencanaan' : 'implementasi',
      targetSub: pendingPlanDireksi + pendingPlanKadiv > 0 ? 'program' : 'ppm'
    });
  }

  // Riwayat aktivitas lintas proposal
  const recentActivities: RecentActivityItem[] = [];
  filteredCases.forEach((c) => {
    (c.history || []).forEach((h) => {
      recentActivities.push({
        id: `${c.id}-${h.id}`,
        ticketNo: c.ticketNo,
        programId: c.programId,
        caseId: c.id,
        stage: h.stage,
        decision: h.decision,
        actorName: h.actorName,
        note: h.note || '',
        actedAt: h.actedAt,
        timestampMs: h.timestampMs || 0,
        tone: h.tone
      });
    });
  });
  recentActivities.sort((a, b) => b.timestampMs - a.timestampMs);

  // Indikator kualitas data (Aturan #5 PDF)
  const programsWithBudgetAndTarget = programRows.filter(
    (r) => r.paguRkap > 0 && r.plannedBeneficiaries > 0 && Boolean(r.program.targetKpi)
  ).length;
  const casesWithDocuments = filteredCases.filter((c) => c.documents.length > 0).length;
  const pendingRequirementsCount = filteredCases.reduce(
    (sum, c) =>
      sum +
      c.requirements.filter(
        (req) => req.status === 'Menunggu Pemeriksaan' || req.status === 'Perlu Diunggah'
      ).length,
    0
  );
  const totalCheckItems = programRows.length + filteredCases.length;
  const completenessPct =
    totalCheckItems > 0
      ? Math.round(((programsWithBudgetAndTarget + casesWithDocuments) / totalCheckItems) * 100)
      : null;

  return {
    availableYears,
    availablePilars,
    availableRegions,
    totalPaguRkap,
    totalKomitmen,
    totalPencairan,
    totalRealisasi,
    totalSisaPagu,
    pencairanPct,
    realisasiVsPaguPct,
    realisasiVsPencairanPct,
    programRows,
    totalPrograms: programRows.length,
    programsPlanned,
    programsRunning,
    programsEvaluation,
    programsCompleted,
    programsAttention,
    plannedBeneficiaries,
    realizedBeneficiaries,
    uniquePartnerCount: uniquePartners.size,
    totalApprovedCases: approvedCases.length,
    hasPotentialDuplicatePartners,
    evaluatedCount: evaluatedCases.length,
    kpiTercapai,
    kpiSebagian,
    kpiBelum,
    avgProposalScore,
    avgPhysicalProgress,
    byPilar,
    byRegion,
    roleWorkloads,
    proposalQueue,
    reportAndLpjQueue,
    followUps,
    openFollowUpsCount,
    highRiskItems,
    recentActivities: recentActivities.slice(0, 12),
    dataQuality: {
      programsWithBudgetAndTarget,
      totalProgramsRaw: programRows.length,
      casesWithDocuments,
      totalCasesFiltered: filteredCases.length,
      pendingRequirementsCount,
      completenessPct
    },
    pendingExecutiveApprovals
  };
}
