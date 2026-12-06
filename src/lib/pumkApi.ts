import {
  PumkCase,
  PumkCollectibility,
  PumkDocumentItem,
  PumkFlowSnapshot,
  PumkInstallment,
  PumkPartnerTier
} from '../types/pumk';

export async function fetchPumkFlow(): Promise<PumkFlowSnapshot> {
  const res = await fetch('/api/snapshots/pumk_flow', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Gagal memuat data alur Pendanaan PUMK dari server.');
  }
  const data = (await res.json()) as Partial<PumkFlowSnapshot>;
  return {
    version: typeof data.version === 'number' ? data.version : 1,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    cases: Array.isArray(data.cases) ? data.cases : []
  };
}

export async function savePumkFlow(snapshot: PumkFlowSnapshot): Promise<PumkFlowSnapshot> {
  const res = await fetch('/api/snapshots/pumk_flow', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(snapshot)
  });
  if (!res.ok) {
    throw new Error('Gagal menyimpan data alur Pendanaan PUMK ke src/snapshots/pumk_flow.json.');
  }
  return (await res.json()) as PumkFlowSnapshot;
}

export async function mutatePpmOrPumkSafe(
  updater: (latest: PumkFlowSnapshot) => PumkFlowSnapshot
): Promise<PumkFlowSnapshot> {
  const latest = await fetchPumkFlow();
  const next = updater(latest);
  return savePumkFlow(next);
}

export async function mutatePumkFlow(
  updater: (latest: PumkFlowSnapshot) => PumkFlowSnapshot
): Promise<PumkFlowSnapshot> {
  const latest = await fetchPumkFlow();
  const next = updater(latest);
  return savePumkFlow(next);
}

export function createDefaultPumkDocuments(): PumkDocumentItem[] {
  return [
    {
      id: 'doc-ktp',
      label: 'Identitas Pemohon / Wakil & Susunan Pengurus',
      required: true,
      status: 'Belum Diunggah'
    },
    {
      id: 'doc-lembaga',
      label: 'Dokumen Kelompok / Badan Usaha / Surat Keterangan Usaha',
      required: true,
      status: 'Belum Diunggah'
    },
    {
      id: 'doc-nib',
      label: 'NIB atau Bukti Legalitas Usaha Lainnya',
      required: true,
      status: 'Belum Diunggah'
    },
    {
      id: 'doc-rekening',
      label: 'Bukti Kepemilikan Rekening Bank Penerima',
      required: true,
      status: 'Belum Diunggah'
    },
    {
      id: 'doc-keuangan',
      label: 'Catatan Penjualan / Pembukuan Sederhana atau Mutasi Rekening',
      required: true,
      status: 'Belum Diunggah'
    },
    {
      id: 'doc-rab',
      label: 'Rincian & Perkiraan Harga / Penawaran Penggunaan Dana',
      required: true,
      status: 'Belum Diunggah'
    }
  ];
}

export function computeFiveCScore(
  character: number,
  capacity: number,
  capital: number,
  condition: number,
  collateral: number
): number {
  // Bobot analisis 5C: Capacity 30%, Character 25%, Capital 15%, Condition 15%, Collateral 15%
  const raw =
    character * 0.25 +
    capacity * 0.3 +
    capital * 0.15 +
    condition * 0.15 +
    collateral * 0.15;
  return Math.round(raw * 10) / 10;
}

export function calculateMonthlyInstallment(
  principal: number,
  tenorMonths: number,
  adminFeeRatePct: number
): { principalPerMonth: number; adminPerMonth: number; totalPerMonth: number } {
  const safeTenor = Math.max(1, tenorMonths);
  const principalPerMonth = Math.round(principal / safeTenor);
  const totalAdmin = Math.round((principal * (adminFeeRatePct / 100) * safeTenor) / 12);
  const adminPerMonth = Math.round(totalAdmin / safeTenor);
  return {
    principalPerMonth,
    adminPerMonth,
    totalPerMonth: principalPerMonth + adminPerMonth
  };
}

export function generatePumkInstallments(
  principal: number,
  tenorMonths: number,
  adminFeeRatePct: number,
  startDateIso: string
): PumkInstallment[] {
  const safeTenor = Math.max(1, tenorMonths);
  const { principalPerMonth, adminPerMonth } = calculateMonthlyInstallment(
    principal,
    safeTenor,
    adminFeeRatePct
  );
  const baseDate = new Date(`${startDateIso.slice(0, 10)}T00:00:00`);
  const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;

  const list: PumkInstallment[] = [];
  let accumulatedPrincipal = 0;

  for (let i = 1; i <= safeTenor; i++) {
    const due = new Date(safeBase);
    due.setMonth(due.getMonth() + i);
    const dueIso = due.toISOString().slice(0, 10);

    const isLast = i === safeTenor;
    const principalDue = isLast ? Math.max(0, principal - accumulatedPrincipal) : principalPerMonth;
    accumulatedPrincipal += principalDue;

    list.push({
      id: `inst-${i}-${Date.now()}`,
      termNumber: i,
      dueDate: dueIso,
      principalDue,
      adminFeeDue: adminPerMonth,
      totalDue: principalDue + adminPerMonth,
      status: 'Belum Jatuh Tempo'
    });
  }

  return list;
}

export function calculateRemainingBalance(c: PumkCase): number {
  if (!c.contract) return 0;
  const paidPrincipal = c.installments
    .filter((i) => i.status === 'Lunas')
    .reduce((sum, i) => sum + i.principalDue, 0);
  return Math.max(0, c.contract.principalAmount - paidPrincipal);
}

export function nowStampWib(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())} WIB`;
}

export type PumkPartnerGroup = 'Lancar' | 'Perlu Perhatian' | 'Bermasalah';

export function getCollectibilityGroup(collectibility: PumkCollectibility): PumkPartnerGroup {
  if (collectibility === 'Lancar') return 'Lancar';
  if (collectibility === 'Terlambat' || collectibility === 'Dalam Perhatian Khusus') {
    return 'Perlu Perhatian';
  }
  return 'Bermasalah';
}

export interface EvaluatedPumkInstallment extends PumkInstallment {
  dpd: number;
  daysUntilDue: number;
  effectiveStatus: PumkInstallment['status'];
}

export interface PumkLoanHealth {
  installments: EvaluatedPumkInstallment[];
  maxDpd: number;
  overdueCount: number;
  upcomingDueCount: number;
  collectibility: PumkCollectibility;
  group: PumkPartnerGroup;
  effectiveRefDate: string;
  systemAction: string;
  isBermasalah: boolean;
  earlyWarningActive: boolean;
  earlyWarningMessage: string;
}

function parseIsoDayUtcMs(isoDate: string): number {
  const [yStr, mStr, dStr] = isoDate.slice(0, 10).split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!y || !m || !d) return NaN;
  return Date.UTC(y, m - 1, d);
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const baseMs = parseIsoDayUtcMs(isoDate);
  const targetMs = Number.isNaN(baseMs)
    ? Date.now() + deltaDays * 86_400_000
    : baseMs + deltaDays * 86_400_000;
  return new Date(targetMs).toISOString().slice(0, 10);
}

export function evaluatePumkLoanHealth(c: PumkCase, refDateIso?: string): PumkLoanHealth {
  const todayIso = refDateIso || c.simulationRefDate || new Date().toISOString().slice(0, 10);
  const refMs = parseIsoDayUtcMs(todayIso);

  let maxDpd = 0;
  let overdueCount = 0;
  let upcomingDueCount = 0;

  const installments: EvaluatedPumkInstallment[] = c.installments.map((inst) => {
    if (inst.status === 'Lunas') {
      return {
        ...inst,
        dpd: 0,
        daysUntilDue: 0,
        effectiveStatus: 'Lunas',
      };
    }

    const dueMs = parseIsoDayUtcMs(inst.dueDate);
    const diffDays = Number.isNaN(refMs) || Number.isNaN(dueMs)
      ? 0
      : Math.floor((refMs - dueMs) / 86_400_000);

    const dpd = Math.max(0, diffDays);
    const daysUntilDue = Math.max(0, -diffDays);

    if (inst.status === 'Menunggu Verifikasi') {
      if (dpd > maxDpd) maxDpd = dpd;
      if (dpd > 0) overdueCount += 1;
      return {
        ...inst,
        dpd,
        daysUntilDue,
        effectiveStatus: 'Menunggu Verifikasi',
      };
    }

    let effectiveStatus: PumkInstallment['status'] = 'Belum Jatuh Tempo';
    if (dpd > 0) {
      effectiveStatus = 'Menunggak';
      overdueCount += 1;
      if (dpd > maxDpd) maxDpd = dpd;
    } else if (daysUntilDue <= 7) {
      effectiveStatus = 'Jatuh Tempo';
      upcomingDueCount += 1;
    }

    return {
      ...inst,
      dpd,
      daysUntilDue,
      effectiveStatus,
    };
  });

  let collectibility: PumkCollectibility = 'Lancar';
  let systemAction = 'Pembinaan, akses pasar, dan tiering';
  if (maxDpd >= 1 && maxDpd <= 29) {
    collectibility = 'Terlambat';
    systemAction = 'Pengingat, konfirmasi, dan monitoring';
  } else if (maxDpd >= 30 && maxDpd <= 89) {
    collectibility = 'Dalam Perhatian Khusus';
    systemAction = 'Early warning, pengingat, dan monitoring';
  } else if (maxDpd >= 90 && maxDpd <= 119) {
    collectibility = 'Kurang Lancar';
    systemAction = 'Penagihan dan kunjungan lapangan';
  } else if (maxDpd >= 120 && maxDpd <= 179) {
    collectibility = 'Diragukan';
    systemAction = 'Evaluasi dan rencana penyelesaian';
  } else if (maxDpd >= 180) {
    collectibility = 'Macet';
    systemAction = 'Penanganan khusus / usulan restrukturisasi';
  }

  const group = getCollectibilityGroup(collectibility);
  const isBermasalah = maxDpd > 0;
  const earlyWarningActive = maxDpd > 0 || upcomingDueCount > 0;

  let earlyWarningMessage = 'Pembayaran lancar, belum ada kewajiban menunggak atau mendekati jatuh tempo.';
  if (maxDpd > 0) {
    earlyWarningMessage = `Peringatan otomatis: ${overdueCount} angsuran melewati jatuh tempo (maks. DPD ${maxDpd} hari) — Kolektibilitas ${collectibility}.`;
  } else if (upcomingDueCount > 0) {
    const nextDue = installments.find((i) => i.effectiveStatus === 'Jatuh Tempo');
    earlyWarningMessage = `Early Warning otomatis: ${upcomingDueCount} angsuran mendekati jatuh tempo${
      nextDue ? ` (${nextDue.daysUntilDue === 0 ? 'hari ini' : `H-${nextDue.daysUntilDue}`})` : ''
    }.`;
  }

  return {
    installments,
    maxDpd,
    overdueCount,
    upcomingDueCount,
    collectibility,
    group,
    effectiveRefDate: todayIso,
    systemAction,
    isBermasalah,
    earlyWarningActive,
    earlyWarningMessage,
  };
}

export function getPumkCaseActionHint(c: PumkCase, roleLabel: string): string | null {
  const roleLower = roleLabel.toLowerCase();
  const isSuperAdmin = roleLower.includes('super admin');
  const roleVerifikator =
    roleLower.includes('verifikator pumk') || roleLower.includes('admin / verifikator');
  const roleAnalis = roleLower.includes('analis pembiayaan pumk') || roleLower.includes('analis');
  const roleKomite = roleLower.includes('komite');
  const rolePimpinan = roleLower.includes('kepala divisi') || roleLower.includes('direksi');

  const waitingCompanySign =
    c.status === 'Akad & Pencairan' && Boolean(c.contract) && !c.contract?.companySign;
  const readyDisburse =
    c.status === 'Akad & Pencairan' &&
    Boolean(c.contract?.applicantSign && c.contract?.companySign);
  const loanHealth = evaluatePumkLoanHealth(c);

  if ((isSuperAdmin || roleVerifikator) && c.status === 'Pengajuan Masuk') {
    return 'Perlu Cek Administrasi & Berkas';
  }
  if ((isSuperAdmin || roleAnalis) && c.status === 'Analisis 5C') {
    return 'Perlu Analisis 5C & Credit Scoring';
  }
  if ((isSuperAdmin || roleAnalis) && c.status === 'Rekomendasi PUMK') {
    return 'Perlu Rekomendasi Bidang PUMK';
  }
  if ((isSuperAdmin || roleKomite || rolePimpinan) && c.status === 'Komite Pendanaan') {
    return 'Perlu Keputusan Komite Pendanaan';
  }
  if ((isSuperAdmin || roleVerifikator) && c.status === 'Akad & Pencairan' && !c.contract) {
    return 'Perlu Terbitkan Akad & VA';
  }
  if ((isSuperAdmin || rolePimpinan) && waitingCompanySign) {
    return 'Perlu E-Sign PT Timah Tbk';
  }
  if ((isSuperAdmin || roleVerifikator) && readyDisburse) {
    return 'Siap Pencairan Dana';
  }
  if ((isSuperAdmin || roleKomite || rolePimpinan) && Boolean(c.pendingRestructure)) {
    return 'Perlu Persetujuan Restrukturisasi';
  }
  if ((isSuperAdmin || roleAnalis) && c.status === 'Lunas — Evaluasi Kelanjutan') {
    return 'Perlu Penilaian Final Kelanjutan';
  }
  if (
    (isSuperAdmin || roleAnalis) &&
    (c.status === 'Dalam Penanganan / Restrukturisasi' || loanHealth.isBermasalah)
  ) {
    return `Perlu Monitoring / Collection (${loanHealth.collectibility})`;
  }
  return null;
}

export interface PumkRegionSummary {
  region: string;
  pumkCount: number;
  partnerCount: number;
  activeLoansCount: number;
  totalPlafon: number;
  remainingBalance: number;
  bermasalahCount: number;
  attentionCount: number;
}

export interface PumkDashboardSummary {
  cases: PumkCase[];
  totalCases: number;
  uniquePartnersCount: number;
  activeLoansCount: number;
  totalDisbursedPlafon: number;
  totalRemainingBalance: number;
  totalInstallments: number;
  paidInstallments: number;
  repaymentPct: number | null;
  nplBalance: number;
  nplRatio: number | null;
  groupCounts: Record<PumkPartnerGroup, number>;
  categoryCounts: Record<PumkCollectibility, number>;
  tierCounts: Record<PumkPartnerTier, number>;
  graduationCount: number;
  repeatCount: number;
  pendingRestructureCount: number;
  pendingExecutiveCount: number;
  byRegion: PumkRegionSummary[];
  roleWorkloads: { role: string; loginHint: string; count: number }[];
  actionableQueue: {
    id: string;
    regNo: string;
    businessName: string;
    applicantName: string;
    region: string;
    status: string;
    actionHint: string;
    collectibility: PumkCollectibility;
    maxDpd: number;
  }[];
  earlyWarningLoans: {
    id: string;
    regNo: string;
    businessName: string;
    region: string;
    collectibility: PumkCollectibility;
    maxDpd: number;
    upcomingDueCount: number;
    message: string;
    isBermasalah: boolean;
  }[];
  executiveRisks: {
    id: string;
    caseId: string;
    title: string;
    detail: string;
    severity: 'Tinggi' | 'Sedang';
  }[];
}

export function buildPumkDashboardSummary(
  pumkFlow: PumkFlowSnapshot | null,
  regionFilter: string,
  roleLabel: string
): PumkDashboardSummary {
  const allCases = pumkFlow?.cases || [];
  const cases =
    regionFilter === 'all'
      ? allCases
      : allCases.filter((c) => c.businessProfile.region === regionFilter);

  const COLL_RANK: Record<PumkCollectibility, number> = {
    Lancar: 1,
    Terlambat: 2,
    'Dalam Perhatian Khusus': 3,
    'Kurang Lancar': 4,
    Diragukan: 5,
    Macet: 6
  };
  const TIER_RANK: Record<PumkPartnerTier, number> = {
    Rintisan: 1,
    Berkembang: 2,
    Mandiri: 3,
    'Siap Bank (KUR)': 4
  };

  const partnerMap = new Map<
    string,
    {
      region: string;
      worstCollectibility: PumkCollectibility;
      highestTier: PumkPartnerTier;
    }
  >();

  let activeLoansCount = 0;
  let totalDisbursedPlafon = 0;
  let totalRemainingBalance = 0;
  let nplBalance = 0;
  let totalInstallments = 0;
  let paidInstallments = 0;
  let graduationCount = 0;
  let repeatCount = 0;
  let pendingRestructureCount = 0;
  let pendingExecutiveCount = 0;

  const regionMap = new Map<
    string,
    {
      pumkCount: number;
      partnerKeys: Set<string>;
      activeLoansCount: number;
      totalPlafon: number;
      remainingBalance: number;
      bermasalahCount: number;
      attentionCount: number;
    }
  >();

  const actionableQueue: PumkDashboardSummary['actionableQueue'] = [];
  const earlyWarningLoans: PumkDashboardSummary['earlyWarningLoans'] = [];
  const executiveRisks: PumkDashboardSummary['executiveRisks'] = [];

  cases.forEach((c) => {
    const leg = (c.businessProfile.legalityNo || '').trim().toLowerCase();
    const pKey =
      leg && leg !== '-' && leg !== 'dalam pembaruan'
        ? `leg:${leg}`
        : `name:${c.businessProfile.businessName.trim().toLowerCase()}|${c.applicantName
            .trim()
            .toLowerCase()}`;

    const health = evaluatePumkLoanHealth(c);
    const rem = calculateRemainingBalance(c);
    const isActiveLoan =
      c.status === 'Aktif — Pembayaran Angsuran' ||
      c.status === 'Dalam Penanganan / Restrukturisasi';

    if (isActiveLoan) activeLoansCount += 1;
    if (c.contract?.disbursedAt) {
      totalDisbursedPlafon += c.contract.disbursedAmount || c.contract.principalAmount || 0;
    }
    totalRemainingBalance += rem;
    if (health.group === 'Bermasalah') {
      nplBalance += rem;
    }

    totalInstallments += health.installments.length;
    paidInstallments += health.installments.filter((i) => i.effectiveStatus === 'Lunas').length;

    if (c.status === 'Graduation (Naik Kelas)') graduationCount += 1;
    if (c.status === 'Repeat Financing') repeatCount += 1;
    if (c.pendingRestructure) pendingRestructureCount += 1;

    const waitingCompanySign =
      c.status === 'Akad & Pencairan' && Boolean(c.contract) && !c.contract?.companySign;
    if (c.status === 'Komite Pendanaan' || waitingCompanySign || Boolean(c.pendingRestructure)) {
      pendingExecutiveCount += 1;
    }

    const existingP = partnerMap.get(pKey);
    if (!existingP) {
      partnerMap.set(pKey, {
        region: c.businessProfile.region,
        worstCollectibility: health.collectibility,
        highestTier: c.partnerTier
      });
    } else {
      if (COLL_RANK[health.collectibility] > COLL_RANK[existingP.worstCollectibility]) {
        existingP.worstCollectibility = health.collectibility;
      }
      if (TIER_RANK[c.partnerTier] > TIER_RANK[existingP.highestTier]) {
        existingP.highestTier = c.partnerTier;
      }
    }

    const reg = c.businessProfile.region || 'Wilayah Operasi Lainnya';
    const regEntry = regionMap.get(reg) || {
      pumkCount: 0,
      partnerKeys: new Set<string>(),
      activeLoansCount: 0,
      totalPlafon: 0,
      remainingBalance: 0,
      bermasalahCount: 0,
      attentionCount: 0
    };
    regEntry.pumkCount += 1;
    regEntry.partnerKeys.add(pKey);
    if (isActiveLoan) regEntry.activeLoansCount += 1;
    regEntry.totalPlafon +=
      c.contract?.principalAmount ||
      c.committeeDecision?.approvedPlafon ||
      c.fundingRequest.requestedAmount ||
      0;
    regEntry.remainingBalance += rem;
    if (health.group === 'Bermasalah') regEntry.bermasalahCount += 1;
    if (health.group === 'Perlu Perhatian') regEntry.attentionCount += 1;
    regionMap.set(reg, regEntry);

    const hint = getPumkCaseActionHint(c, roleLabel);
    if (hint) {
      actionableQueue.push({
        id: c.id,
        regNo: c.regNo,
        businessName: c.businessProfile.businessName,
        applicantName: c.applicantName,
        region: reg,
        status: c.status,
        actionHint: hint,
        collectibility: health.collectibility,
        maxDpd: health.maxDpd
      });
    }

    if (c.stage >= 5 && health.earlyWarningActive) {
      earlyWarningLoans.push({
        id: c.id,
        regNo: c.regNo,
        businessName: c.businessProfile.businessName,
        region: reg,
        collectibility: health.collectibility,
        maxDpd: health.maxDpd,
        upcomingDueCount: health.upcomingDueCount,
        message: health.earlyWarningMessage,
        isBermasalah: health.isBermasalah
      });
    }

    if (health.group === 'Bermasalah') {
      executiveRisks.push({
        id: `pumk-risk-dpd-${c.id}`,
        caseId: c.id,
        title: `PUMK ${health.collectibility} · ${c.businessProfile.businessName}`,
        detail: `${c.regNo} (${reg}) memiliki tunggakan maks. DPD ${health.maxDpd} hari — ${health.systemAction}.`,
        severity: 'Tinggi'
      });
    } else if (c.pendingRestructure) {
      executiveRisks.push({
        id: `pumk-risk-rest-${c.id}`,
        caseId: c.id,
        title: `Usulan Restrukturisasi PUMK · ${c.businessProfile.businessName}`,
        detail: `${c.regNo} menunggu persetujuan internal untuk tenor baru ${c.pendingRestructure.proposedTenorMonths} bulan.`,
        severity: 'Tinggi'
      });
    } else if (c.status === 'Komite Pendanaan' || waitingCompanySign) {
      executiveRisks.push({
        id: `pumk-risk-exec-${c.id}`,
        caseId: c.id,
        title:
          c.status === 'Komite Pendanaan'
            ? `Menunggu Komite Pendanaan PUMK · ${c.businessProfile.businessName}`
            : `Menunggu E-Sign Akad PT Timah · ${c.businessProfile.businessName}`,
        detail: `${c.regNo} (${reg}) menunggu keputusan/tanda tangan pimpinan.`,
        severity: 'Sedang'
      });
    }
  });

  const groupCounts: Record<PumkPartnerGroup, number> = {
    Lancar: 0,
    'Perlu Perhatian': 0,
    Bermasalah: 0
  };
  const categoryCounts: Record<PumkCollectibility, number> = {
    Lancar: 0,
    Terlambat: 0,
    'Dalam Perhatian Khusus': 0,
    'Kurang Lancar': 0,
    Diragukan: 0,
    Macet: 0
  };
  const tierCounts: Record<PumkPartnerTier, number> = {
    Rintisan: 0,
    Berkembang: 0,
    Mandiri: 0,
    'Siap Bank (KUR)': 0
  };

  partnerMap.forEach((p) => {
    groupCounts[getCollectibilityGroup(p.worstCollectibility)] += 1;
    categoryCounts[p.worstCollectibility] += 1;
    tierCounts[p.highestTier] += 1;
  });

  const byRegion: PumkRegionSummary[] = Array.from(regionMap.entries())
    .map(([region, v]) => ({
      region,
      pumkCount: v.pumkCount,
      partnerCount: v.partnerKeys.size,
      activeLoansCount: v.activeLoansCount,
      totalPlafon: v.totalPlafon,
      remainingBalance: v.remainingBalance,
      bermasalahCount: v.bermasalahCount,
      attentionCount: v.attentionCount
    }))
    .sort((a, b) => b.pumkCount - a.pumkCount || b.totalPlafon - a.totalPlafon);

  const countForRole = (r: string) =>
    cases.filter((c) => Boolean(getPumkCaseActionHint(c, r))).length;
  const surveyPendingCount = cases.filter((c) => c.status === 'Survei Lapangan').length;

  const roleWorkloads = [
    {
      role: 'Verifikator PUMK',
      loginHint: 'pumk_verifikator',
      count: countForRole('Admin / Verifikator PUMK')
    },
    {
      role: 'Analis Pembiayaan PUMK',
      loginHint: 'pumk_analis',
      count: countForRole('Analis Pembiayaan PUMK')
    },
    {
      role: 'Petugas Lapangan (Survei PUMK)',
      loginHint: 'petugas',
      count: surveyPendingCount
    },
    {
      role: 'Komite & Pimpinan PUMK',
      loginHint: 'komite / kadiv / direksi',
      count: pendingExecutiveCount
    }
  ];

  const repaymentPct =
    totalInstallments > 0 ? Math.round((paidInstallments / totalInstallments) * 100) : null;
  const nplRatio =
    totalRemainingBalance > 0
      ? Number(((nplBalance / totalRemainingBalance) * 100).toFixed(1))
      : null;

  return {
    cases,
    totalCases: cases.length,
    uniquePartnersCount: partnerMap.size,
    activeLoansCount,
    totalDisbursedPlafon,
    totalRemainingBalance,
    totalInstallments,
    paidInstallments,
    repaymentPct,
    nplBalance,
    nplRatio,
    groupCounts,
    categoryCounts,
    tierCounts,
    graduationCount,
    repeatCount,
    pendingRestructureCount,
    pendingExecutiveCount,
    byRegion,
    roleWorkloads,
    actionableQueue,
    earlyWarningLoans,
    executiveRisks
  };
}
