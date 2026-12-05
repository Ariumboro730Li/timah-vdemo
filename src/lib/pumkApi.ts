import { PumkCase, PumkCollectibility, PumkDocumentItem, PumkFlowSnapshot, PumkInstallment } from '../types/pumk';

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
