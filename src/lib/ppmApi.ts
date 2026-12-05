import { PpmCase, PpmFlowSnapshot } from '../types/ppm';

export async function fetchPpmFlow(): Promise<PpmFlowSnapshot> {
  const res = await fetch('/api/snapshots/ppm_flow', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Gagal memuat data alur Program PPM dari server.');
  }
  const data = (await res.json()) as Partial<PpmFlowSnapshot>;
  return {
    version: typeof data.version === 'number' ? data.version : 1,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    roadmaps: Array.isArray(data.roadmaps) ? data.roadmaps : [],
    socialMappings: Array.isArray(data.socialMappings) ? data.socialMappings : [],
    programs: Array.isArray(data.programs) ? data.programs : [],
    rkapItems: Array.isArray(data.rkapItems) ? data.rkapItems : [],
    kpiItems: Array.isArray(data.kpiItems) ? data.kpiItems : [],
    cases: Array.isArray(data.cases) ? data.cases : []
  };
}

export async function savePpmFlow(snapshot: PpmFlowSnapshot): Promise<PpmFlowSnapshot> {
  const res = await fetch('/api/snapshots/ppm_flow', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(snapshot)
  });
  if (!res.ok) {
    throw new Error('Gagal menyimpan data alur Program PPM ke src/snapshots/ppm_flow.json.');
  }
  return (await res.json()) as PpmFlowSnapshot;
}

/** Read-modify-write against the latest server snapshot so concurrent portal actions do not overwrite each other. */
export async function mutatePpmFlow(
  updater: (latest: PpmFlowSnapshot) => PpmFlowSnapshot
): Promise<PpmFlowSnapshot> {
  const latest = await fetchPpmFlow();
  const next = updater(latest);
  return savePpmFlow(next);
}

const AUTO_TRANCHE_LABEL_RE =
  /^Termin \d+( \((Uang Muka \/ Awal|Pelunasan \/ Akhir|Tahap Lanjutan|Pembayaran Penuh)\))?$/;

/** Formats default termin labels dynamically based on total number of termins. */
export function formatTrancheLabel(
  rawLabel: string | undefined,
  termNumber: number,
  totalTerms: number
): string {
  const trimmed = (rawLabel || '').trim();
  if (trimmed && !AUTO_TRANCHE_LABEL_RE.test(trimmed)) {
    return trimmed;
  }
  if (totalTerms <= 1) return `Termin ${termNumber} (Pembayaran Penuh)`;
  if (termNumber === 1) return 'Termin 1 (Uang Muka / Awal)';
  if (termNumber === totalTerms) return `Termin ${termNumber} (Pelunasan / Akhir)`;
  return `Termin ${termNumber} (Tahap Lanjutan)`;
}

export function getPpmCaseActionHint(c: PpmCase, roleLabel: string): string | null {
  const roleLower = roleLabel.toLowerCase();
  const isSuperAdmin = roleLower.includes('super admin');
  const isImplementasi = roleLower.includes('implementasi');
  const isReviewer = roleLower.includes('reviewer');
  const isKadiv = roleLower.includes('kepala divisi');
  const isKomite = roleLower.includes('komite');
  const isDireksi = roleLower.includes('direksi');
  const isPerencanaan = roleLower.includes('perencanaan');

  const hasDisbursed = c.agreement?.tranches?.some((t) => t.status === 'Dicairkan');
  const waitingDireksiSign =
    c.stage === 5 && Boolean(c.agreement) && !hasDisbursed && !c.agreement?.direksiSign;
  const readyTermin1 =
    c.stage === 5 &&
    Boolean(c.agreement) &&
    !hasDisbursed &&
    Boolean(c.agreement?.direksiSign && c.agreement?.applicantSign);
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

  if (
    (isSuperAdmin || isImplementasi) &&
    (c.status === 'Pengajuan Masuk' ||
      c.status === 'Pemeriksaan Administrasi' ||
      c.status === 'Pemeriksaan Berkas')
  ) {
    return 'Perlu Cek Administrasi';
  }
  if (
    (isSuperAdmin || isReviewer) &&
    (c.status === 'Scoring Proposal' || c.status === 'Penilaian Implementasi')
  ) {
    return 'Perlu Scoring Proposal';
  }
  if ((isSuperAdmin || isKadiv) && c.status === 'Review Kepala Divisi') {
    return 'Perlu Review Kadiv';
  }
  if (
    (isSuperAdmin || isKomite) &&
    (c.status === 'Keputusan Komite' || (isKomite && c.status === 'Layak Bersyarat'))
  ) {
    return 'Perlu Keputusan Komite';
  }
  if (
    (isSuperAdmin || isKadiv || isDireksi) &&
    (c.status === 'Persetujuan Direksi' || c.status === 'Menunggu Persetujuan')
  ) {
    return 'Perlu Persetujuan Akhir';
  }
  if ((isSuperAdmin || isImplementasi) && c.status === 'Proses Pencairan & SPK') {
    return 'Perlu Terbitkan SPK';
  }
  if ((isSuperAdmin || isDireksi) && waitingDireksiSign) {
    return 'Perlu E-Sign SPK Direksi';
  }
  if ((isSuperAdmin || isImplementasi) && readyTermin1) {
    return 'Siap Pencairan Termin 1';
  }
  if ((isSuperAdmin || isImplementasi) && waitingNextTrancheVerification) {
    return 'Perlu Verifikasi Termin';
  }
  if ((isSuperAdmin || isImplementasi) && (hasPendingProgressReview || hasPendingMonitoringReview)) {
    return 'Perlu Review Laporan';
  }
  if (isLpjInProcess) {
    if ((isSuperAdmin || isImplementasi) && !lpjStep2Done) {
      return 'Perlu Verifikasi LPJ';
    }
    if (isSuperAdmin && lpjStep2Done && !lpjStep3Done) {
      return 'Menunggu Verifikasi Lapangan LPJ';
    }
    if ((isSuperAdmin || isKadiv) && !lpjStep4Done) {
      return 'Perlu Persetujuan LPJ Kadiv';
    }
    if (
      (isSuperAdmin || isReviewer || isPerencanaan) &&
      lpjStep2Done &&
      lpjStep3Done &&
      lpjStep4Done &&
      !lpjStep5Done
    ) {
      return 'Perlu Evaluasi Akhir & SROI';
    }
  }

  return null;
}
