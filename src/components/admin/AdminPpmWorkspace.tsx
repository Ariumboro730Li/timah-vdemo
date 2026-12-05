import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileText,
  MapPin,
  RefreshCw,
  Search,
  UserPlus
} from 'lucide-react';
import { fetchPpmFlow, getPpmCaseActionHint, mutatePpmFlow, savePpmFlow } from '../../lib/ppmApi';
import { getUrlParam, updateUrlParams } from '../../lib/urlState';
import { PPM_STAGE_LABELS, PpmCase, PpmFlowSnapshot, PpmProgramPlan } from '../../types/ppm';
import { formatRupiahFull, StatStrip, StatusBadge } from './AdminPrimitives';
import { IntegerInput, parseIntegerInput, parseRupiahInput, RupiahInput } from '../RupiahInput';
import { AdminPpmAgreementPanel } from './AdminPpmAgreementPanel';
import { AdminPpmCaseDetailModal } from './AdminPpmCaseDetailModal';

interface AdminPpmWorkspaceProps {
  approverName: string;
  userRole: string;
  onFlowChanged?: (next: PpmFlowSnapshot) => void;
}

type CaseActionTab =
  | 'all'
  | 'admin'
  | 'scoring'
  | 'kadiv'
  | 'survey'
  | 'komite'
  | 'direksi'
  | 'pelaksanaan'
  | 'evaluasi';

const CASE_ACTION_TABS: { id: CaseActionTab; label: string }[] = [
  { id: 'admin', label: 'Cek Administrasi' },
  { id: 'scoring', label: 'Scoring Proposal' },
  { id: 'kadiv', label: 'Review Kadiv' },
  { id: 'survey', label: 'Survei Lapangan' },
  { id: 'komite', label: 'Keputusan Komite' },
  { id: 'direksi', label: 'Persetujuan Akhir' },
  { id: 'pelaksanaan', label: 'SPK & Pelaksanaan' },
  { id: 'evaluasi', label: 'Evaluasi & LPJ' }
];

function matchesCaseActionTab(c: PpmCase, tab: CaseActionTab): boolean {
  if (tab === 'all') return true;
  if (tab === 'admin') {
    return (
      c.status === 'Pengajuan Masuk' ||
      c.status === 'Pemeriksaan Administrasi' ||
      c.status === 'Pemeriksaan Berkas' ||
      c.status === 'Perlu Dilengkapi' ||
      c.status === 'Verifikasi & Survei'
    );
  }
  if (tab === 'scoring') {
    return c.status === 'Scoring Proposal' || c.status === 'Penilaian Implementasi';
  }
  if (tab === 'kadiv') return c.status === 'Review Kepala Divisi';
  if (tab === 'survey') return c.status === 'Survei Lapangan';
  if (tab === 'komite') {
    return c.status === 'Keputusan Komite' || c.status === 'Layak Bersyarat';
  }
  if (tab === 'direksi') {
    return c.status === 'Persetujuan Direksi' || c.status === 'Menunggu Persetujuan';
  }
  if (tab === 'pelaksanaan') return c.stage === 5 && c.status !== 'Ditolak';
  if (tab === 'evaluasi') return c.stage >= 6 && c.status !== 'Ditolak';
  return true;
}

function needsLpjRoleAction(c: PpmCase, roleLower: string): boolean {
  if (c.status !== 'Evaluasi & LPJ' || !c.lpj || c.lpj.verificationStatus === 'Perlu Revisi') {
    return false;
  }
  const step2Done = c.lpj.verificationStatus === 'Terverifikasi';
  const step3Done = Boolean(c.evaluation?.fieldVerifiedBy);
  const step4Done = Boolean(c.lpj.kadivReviewedBy);
  const step5Done = Boolean(c.evaluation?.evaluatedBy);

  if (roleLower.includes('super admin')) {
    return !step2Done || !step3Done || !step4Done || !step5Done;
  }
  if (roleLower.includes('implementasi')) {
    return !step2Done;
  }
  if (roleLower.includes('kepala divisi')) {
    return !step4Done;
  }
  if (roleLower.includes('perencanaan') || roleLower.includes('reviewer')) {
    return step2Done && step3Done && step4Done && !step5Done;
  }
  return false;
}

function pickDefaultCaseTab(cases: PpmCase[], roleLower: string): CaseActionTab {
  if (roleLower.includes('super admin')) return 'all';
  if (roleLower.includes('reviewer')) {
    if (cases.some((c) => matchesCaseActionTab(c, 'scoring'))) return 'scoring';
    if (cases.some((c) => needsLpjRoleAction(c, roleLower))) return 'evaluasi';
    return 'all';
  }
  if (roleLower.includes('perencanaan')) {
    return cases.some((c) => needsLpjRoleAction(c, roleLower)) ? 'evaluasi' : 'all';
  }
  if (roleLower.includes('kepala divisi')) {
    if (cases.some((c) => matchesCaseActionTab(c, 'kadiv'))) return 'kadiv';
    if (cases.some((c) => matchesCaseActionTab(c, 'direksi'))) return 'direksi';
    if (cases.some((c) => needsLpjRoleAction(c, roleLower))) {
      return 'evaluasi';
    }
    return 'all';
  }
  if (roleLower.includes('direksi')) {
    if (cases.some((c) => matchesCaseActionTab(c, 'direksi'))) return 'direksi';
    if (
      cases.some(
        (c) =>
          c.stage === 5 &&
          c.agreement &&
          !c.agreement.direksiSign &&
          !c.agreement.tranches.some((t) => t.status === 'Dicairkan')
      )
    ) {
      return 'pelaksanaan';
    }
    return 'all';
  }
  if (roleLower.includes('komite')) {
    return cases.some((c) => matchesCaseActionTab(c, 'komite')) ? 'komite' : 'all';
  }
  if (roleLower.includes('implementasi')) {
    if (cases.some((c) => matchesCaseActionTab(c, 'admin'))) return 'admin';
    if (
      cases.some(
        (c) =>
          c.status === 'Proses Pencairan & SPK' ||
          (c.stage === 5 &&
            c.agreement &&
            ((c.agreement.direksiSign &&
              c.agreement.applicantSign &&
              !c.agreement.tranches.some((t) => t.status === 'Dicairkan')) ||
              c.agreement.tranches.some((t) => t.status === 'Menunggu Verifikasi') ||
              c.progressReports.some(
                (pr) => !pr.reviewStatus || pr.reviewStatus === 'Menunggu Persetujuan'
              ) ||
              c.monitoringVisits.some(
                (mv) => !mv.reviewStatus || mv.reviewStatus === 'Menunggu Persetujuan'
              )))
      )
    ) {
      return 'pelaksanaan';
    }
    if (cases.some((c) => needsLpjRoleAction(c, roleLower))) return 'evaluasi';
    return 'all';
  }
  return 'all';
}

const SELECTION_STEPS = [
  'Pemohon',
  'Cek Admin (BI/BK)',
  'Scoring (Reviewer)',
  'Review Kadiv',
  'Survei & BA Survey',
  'Komite Seleksi',
  'Persetujuan Kewenangan',
  'SPK & Pencairan (BI)'
] as const;

function getSelectionStepIndex(status: PpmCase['status']): number {
  switch (status) {
    case 'Pengajuan Masuk':
    case 'Pemeriksaan Administrasi':
    case 'Pemeriksaan Berkas':
    case 'Perlu Dilengkapi':
    case 'Verifikasi & Survei':
      return 2;
    case 'Scoring Proposal':
    case 'Penilaian Implementasi':
      return 3;
    case 'Review Kepala Divisi':
      return 4;
    case 'Survei Lapangan':
      return 5;
    case 'Keputusan Komite':
      return 6;
    case 'Persetujuan Direksi':
    case 'Menunggu Persetujuan':
      return 7;
    case 'Proses Pencairan & SPK':
    case 'Menunggu E-Sign':
    case 'Menunggu E-Sign Direksi':
    case 'Menunggu E-Sign Pemohon':
    case 'Siap Pencairan Termin 1':
      return 8;
    case 'Disetujui — Pelaksanaan':
    case 'Layak Bersyarat':
    case 'Evaluasi & LPJ':
    case 'Selesai':
      return 9;
    default:
      return 2;
  }
}

function getProgramCaseMetrics(cases: PpmCase[], programId: string) {
  const list = cases.filter((c) => c.programId === programId);
  const totalSubmitted = list.length;
  const inVerification = list.filter(
    (c) =>
      c.status === 'Pengajuan Masuk' ||
      c.status === 'Pemeriksaan Administrasi' ||
      c.status === 'Pemeriksaan Berkas' ||
      c.status === 'Perlu Dilengkapi' ||
      c.status === 'Scoring Proposal' ||
      c.status === 'Review Kepala Divisi' ||
      c.status === 'Survei Lapangan' ||
      c.status === 'Verifikasi & Survei' ||
      c.status === 'Penilaian Implementasi' ||
      c.status === 'Keputusan Komite' ||
      c.status === 'Persetujuan Direksi' ||
      c.status === 'Menunggu Persetujuan'
  ).length;
  const accepted = list.filter(
    (c) =>
      c.status === 'Proses Pencairan & SPK' ||
      c.status === 'Menunggu E-Sign' ||
      c.status === 'Menunggu E-Sign Direksi' ||
      c.status === 'Menunggu E-Sign Pemohon' ||
      c.status === 'Siap Pencairan Termin 1' ||
      c.status === 'Disetujui — Pelaksanaan' ||
      c.status === 'Layak Bersyarat' ||
      c.status === 'Evaluasi & LPJ' ||
      c.status === 'Selesai'
  ).length;
  const inExecution = list.filter(
    (c) => c.stage >= 5 && c.status !== 'Selesai' && c.status !== 'Ditolak'
  ).length;
  const completed = list.filter((c) => c.status === 'Selesai').length;
  const totalProgressReports = list.reduce((sum, c) => sum + c.progressReports.length, 0);
  const totalMonitoringReports = list.reduce((sum, c) => sum + c.monitoringVisits.length, 0);
  const totalLpjReports = list.filter((c) => Boolean(c.lpj)).length;
  const pendingProgressReports = list.reduce(
    (sum, c) =>
      sum +
      c.progressReports.filter(
        (pr) => !pr.reviewStatus || pr.reviewStatus === 'Menunggu Persetujuan'
      ).length,
    0
  );
  const pendingMonitoringReports = list.reduce(
    (sum, c) =>
      sum +
      c.monitoringVisits.filter(
        (mv) => !mv.reviewStatus || mv.reviewStatus === 'Menunggu Persetujuan'
      ).length,
    0
  );
  const pendingTrancheVerifications = list.reduce(
    (sum, c) =>
      sum +
      (c.agreement?.tranches.filter((t) => t.status === 'Menunggu Verifikasi').length || 0),
    0
  );
  const pendingLpjVerifications = list.filter((c) => c.status === 'Evaluasi & LPJ').length;
  const approvedProgressReports = list.reduce(
    (sum, c) =>
      sum + c.progressReports.filter((pr) => pr.reviewStatus === 'Disetujui').length,
    0
  );
  const approvedMonitoringReports = list.reduce(
    (sum, c) =>
      sum + c.monitoringVisits.filter((mv) => mv.reviewStatus === 'Disetujui').length,
    0
  );
  const approvedLpjReports = list.filter(
    (c) => c.lpj?.verificationStatus === 'Terverifikasi' || c.status === 'Selesai'
  ).length;
  const approvedTerminReports = approvedProgressReports + approvedMonitoringReports;
  const realizedBudget = list
    .filter((c) => c.status !== 'Ditolak')
    .reduce((sum, c) => {
      const trancheDisbursed = (c.agreement?.tranches || [])
        .filter((t) => t.status === 'Dicairkan')
        .reduce((s, t) => s + t.amount, 0);
      if (trancheDisbursed > 0) return sum + trancheDisbursed;
      return sum + (c.disbursement?.disbursedAmount || 0);
    }, 0);
  return {
    list,
    totalSubmitted,
    inVerification,
    accepted,
    inExecution,
    completed,
    realizedBudget,
    totalProgressReports: totalProgressReports + totalMonitoringReports + totalLpjReports,
    pendingProgressReports,
    pendingMonitoringReports,
    pendingTrancheVerifications,
    pendingLpjVerifications,
    approvedTerminReports,
    approvedLpjReports
  };
}

function countRolePendingVerification(cases: PpmCase[], roleLower: string): number {
  const isSuperAdmin = roleLower.includes('super admin');
  const isImplementasi = roleLower.includes('implementasi');
  const isReviewer = roleLower.includes('reviewer');
  const isKadiv = roleLower.includes('kepala divisi');
  const isKomite = roleLower.includes('komite');
  const isDireksi = roleLower.includes('direksi');

  return cases.filter((c) => {
    if (isSuperAdmin) {
      return (
        c.status === 'Pengajuan Masuk' ||
        c.status === 'Pemeriksaan Administrasi' ||
        c.status === 'Pemeriksaan Berkas' ||
        c.status === 'Perlu Dilengkapi' ||
        c.status === 'Scoring Proposal' ||
        c.status === 'Penilaian Implementasi' ||
        c.status === 'Review Kepala Divisi' ||
        c.status === 'Survei Lapangan' ||
        c.status === 'Verifikasi & Survei' ||
        c.status === 'Keputusan Komite' ||
        c.status === 'Layak Bersyarat' ||
        c.status === 'Persetujuan Direksi' ||
        c.status === 'Menunggu Persetujuan'
      );
    }
    if (isImplementasi) {
      return (
        c.status === 'Pengajuan Masuk' ||
        c.status === 'Pemeriksaan Administrasi' ||
        c.status === 'Pemeriksaan Berkas'
      );
    }
    if (isReviewer) {
      return c.status === 'Scoring Proposal' || c.status === 'Penilaian Implementasi';
    }
    if (isKadiv) {
      return (
        c.status === 'Review Kepala Divisi' ||
        c.status === 'Persetujuan Direksi' ||
        c.status === 'Menunggu Persetujuan'
      );
    }
    if (isKomite) {
      return c.status === 'Keputusan Komite' || c.status === 'Layak Bersyarat';
    }
    if (isDireksi) {
      return c.status === 'Persetujuan Direksi' || c.status === 'Menunggu Persetujuan';
    }
    return false;
  }).length;
}

/**
 * Renders the 3-bucket Status Permohonan strip (Verifikasi, Pelaksanaan, Selesai)
 * shared between the program table and the program detail sidebar.
 */
function renderProgramStatusStrip(
  m: ReturnType<typeof getProgramCaseMetrics>,
  roleLower: string,
  fullWidth = false
) {
  const verifNotifCount = countRolePendingVerification(m.list, roleLower);

  return (
    <div
      className={`${
        fullWidth ? 'grid grid-cols-3 w-full' : 'inline-flex items-center'
      } divide-x divide-slate-200 rounded-lg border border-slate-200 bg-[#FAFAF8] text-xs tabular-nums overflow-hidden`}
    >
      <div
        className={`${fullWidth ? 'px-1.5 py-2' : 'px-2.5 py-1'} text-center ${
          verifNotifCount > 0 ? 'bg-amber-50/80' : ''
        }`}
      >
        <div className="text-[11px] text-slate-500 truncate">Verifikasi</div>
        <div className="mt-0.5 flex items-center justify-center font-bold">
          {verifNotifCount > 0 ? (
            <span
              title={`${m.inVerification} dalam tahap verifikasi (${verifNotifCount} menunggu peran Anda)`}
              className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold leading-none"
            >
              {verifNotifCount}
            </span>
          ) : (
            <span className="text-slate-600">{m.inVerification}</span>
          )}
        </div>
      </div>
      <div
        className={`${fullWidth ? 'px-1.5 py-2' : 'px-2.5 py-1'} text-center ${
          m.inExecution > 0 ? 'bg-sky-50/80' : ''
        }`}
      >
        <div className="text-[11px] text-slate-500 truncate">Pelaksanaan</div>
        <div className={`mt-0.5 font-bold ${m.inExecution > 0 ? 'text-sky-800' : 'text-slate-600'}`}>
          {m.inExecution}
        </div>
      </div>
      <div
        className={`${fullWidth ? 'px-1.5 py-2' : 'px-2.5 py-1'} text-center ${
          m.completed > 0 ? 'bg-emerald-50/80' : ''
        }`}
      >
        <div className="text-[11px] text-slate-500 truncate">Selesai</div>
        <div className={`mt-0.5 font-bold ${m.completed > 0 ? 'text-emerald-800' : 'text-slate-600'}`}>
          {m.completed}
        </div>
      </div>
    </div>
  );
}

/**
 * Renders the 2-bucket Laporan strip (Termin, Akhir) with "pending / approved"
 * counts shared between the program table's Laporan column and detail sidebar.
 */
function renderProgramReportBox(
  m: ReturnType<typeof getProgramCaseMetrics>,
  canManageImplementation: boolean,
  roleLower = '',
  fullWidth = false
) {
  const pendingTerminTotal =
    m.pendingProgressReports + m.pendingMonitoringReports + m.pendingTrancheVerifications;
  const pendingAkhirTotal = m.pendingLpjVerifications;

  const terminNotifCount = canManageImplementation ? pendingTerminTotal : 0;
  const canActOnAkhir =
    canManageImplementation ||
    roleLower.includes('super admin') ||
    roleLower.includes('kepala divisi') ||
    roleLower.includes('perencanaan') ||
    roleLower.includes('reviewer');
  const akhirNotifCount = canActOnAkhir ? pendingAkhirTotal : 0;

  return (
    <div
      className={`${
        fullWidth ? 'grid grid-cols-2 w-full' : 'inline-flex items-center'
      } divide-x divide-slate-200 rounded-lg border border-slate-200 bg-[#FAFAF8] text-xs tabular-nums overflow-hidden`}
    >
      <div
        title={`${pendingTerminTotal} belum disetujui / ${m.approvedTerminReports} disetujui`}
        className={`${fullWidth ? 'px-1.5 py-2' : 'px-2.5 py-1'} text-center ${
          terminNotifCount > 0 ? 'bg-amber-50/80' : ''
        }`}
      >
        <div className="text-[11px] text-slate-500 truncate">Termin</div>
        <div className="mt-0.5 flex items-center justify-center gap-1 font-bold">
          {terminNotifCount > 0 ? (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold leading-none">
              {terminNotifCount}
            </span>
          ) : (
            <span className="text-slate-600">{pendingTerminTotal}</span>
          )}
          <span className="text-slate-300 font-normal">/</span>
          <span
            className={m.approvedTerminReports > 0 ? 'text-emerald-700' : 'text-slate-400'}
          >
            {m.approvedTerminReports}
          </span>
        </div>
      </div>

      <div
        title={`${pendingAkhirTotal} menunggu proses / ${m.approvedLpjReports} disetujui`}
        className={`${fullWidth ? 'px-1.5 py-2' : 'px-2.5 py-1'} text-center ${
          akhirNotifCount > 0 ? 'bg-amber-50/80' : ''
        }`}
      >
        <div className="text-[11px] text-slate-500 truncate">Akhir</div>
        <div className="mt-0.5 flex items-center justify-center gap-1 font-bold">
          {akhirNotifCount > 0 ? (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold leading-none">
              {akhirNotifCount}
            </span>
          ) : (
            <span className="text-slate-600">{pendingAkhirTotal}</span>
          )}
          <span className="text-slate-300 font-normal">/</span>
          <span className={m.approvedLpjReports > 0 ? 'text-emerald-700' : 'text-slate-400'}>
            {m.approvedLpjReports}
          </span>
        </div>
      </div>
    </div>
  );
}

function getEffectiveCaseStatus(c: PpmCase): string {
  if (c.status === 'Selesai' || c.status === 'Ditolak') return c.status;
  if (c.status === 'Evaluasi & LPJ' || Boolean(c.evaluation)) return 'Evaluasi & LPJ';
  if (c.stage === 5 && c.agreement) {
    const disbursedTranches = c.agreement.tranches.filter((t) => t.status === 'Dicairkan');
    if (disbursedTranches.length === 0) {
      if (!c.agreement.direksiSign && !c.agreement.applicantSign) return 'Menunggu E-Sign';
      if (!c.agreement.direksiSign) return 'Menunggu E-Sign Direksi';
      if (!c.agreement.applicantSign) return 'Menunggu E-Sign Pemohon';
      return 'Siap Pencairan Termin 1';
    }
    const pendingVerifTranche = c.agreement.tranches.find(
      (t) => t.status === 'Menunggu Verifikasi'
    );
    if (pendingVerifTranche) {
      return `Menunggu Verifikasi Termin ${pendingVerifTranche.termNumber}`;
    }
    const hasMonitoring =
      (c.monitoringVisits?.length || 0) > 0 ||
      (c.progressReports?.length || 0) > 0 ||
      Boolean(c.lpj);
    if (hasMonitoring) return 'Monitoring Pelaksanaan';
    const lastLabel = disbursedTranches[disbursedTranches.length - 1]?.label || 'Termin 1';
    return `Pencairan ${lastLabel.split('(')[0].trim()}`;
  }
  return c.status;
}

export const AdminPpmWorkspace: React.FC<AdminPpmWorkspaceProps> = ({
  approverName,
  userRole,
  onFlowChanged
}) => {
  const roleLower = userRole.toLowerCase();
  const isSuperAdmin = roleLower.includes('super admin');
  const canManageImplementation = isSuperAdmin || roleLower.includes('implementasi');
  const canScoreReviewer = isSuperAdmin || roleLower.includes('reviewer');
  const canKadivReview = isSuperAdmin || roleLower.includes('kepala divisi');
  const canKomiteDecide = isSuperAdmin || roleLower.includes('komite');
  const canDireksiApprove =
    isSuperAdmin || roleLower.includes('direksi') || roleLower.includes('kepala divisi');

  const [flow, setFlow] = useState<PpmFlowSnapshot>({
    version: 1,
    updatedAt: '',
    programs: [],
    cases: []
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Navigasi 3 level:
  // Level 1: selectedProgramId === null -> Tabel Daftar Program PPM
  // Level 2: selectedProgramId !== null && selectedCaseId === null -> Detail Perencanaan + Tabel Pengajuan
  // Level 3: selectedProgramId !== null && selectedCaseId !== null -> Halaman Detail Pengajuan
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(() =>
    getUrlParam('program')
  );
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(() => getUrlParam('case'));
  const [stageFilter, setStageFilter] = useState<CaseActionTab>('all');
  const initializedTabForPrgRef = useRef<string | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setSelectedProgramId(getUrlParam('program'));
      setSelectedCaseId(getUrlParam('case'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Form Penetapan Mitra Langsung (Level 2)
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [assignUsername, setAssignUsername] = useState('pemohon');
  const [assignPartnerName, setAssignPartnerName] = useState('Kelompok Nelayan Pesisir Belinyu');
  const [assignTitle, setAssignTitle] = useState('');
  const [assignAmount, setAssignAmount] = useState('');
  const [assignBeneficiaries, setAssignBeneficiaries] = useState('');

  // Form Langkah 2: Cek Administrasi, Identitas, Duplikasi (BI/BK)
  const [chkAdminComplete, setChkAdminComplete] = useState(true);
  const [chkIdentityValid, setChkIdentityValid] = useState(true);
  const [chkNoDuplication, setChkNoDuplication] = useState(true);
  const [adminCheckNote, setAdminCheckNote] = useState('');
  const [newReqName, setNewReqName] = useState('');
  const [newReqInstruction, setNewReqInstruction] = useState('');

  // Form Langkah 3: Scoring Proposal (Reviewer BI/BK)
  const [scoreNeed, setScoreNeed] = useState('85');
  const [scoreLoc, setScoreLoc] = useState('84');
  const [scoreBenefit, setScoreBenefit] = useState('82');
  const [recommendedAmount, setRecommendedAmount] = useState('');
  const [reviewerNoteInput, setReviewerNoteInput] = useState('');

  // Form Langkah 4: Review Kabid / Kepala Divisi
  const [kadivNote, setKadivNote] = useState('');

  // Form Langkah 6 & 7: Keputusan Komite & Persetujuan Kewenangan
  const [decision, setDecision] = useState<'Disetujui' | 'Layak Bersyarat' | 'Ditolak'>(
    'Disetujui'
  );
  const [approvedAmount, setApprovedAmount] = useState('');
  const [committeeNote, setCommitteeNote] = useState('');

  // Form Langkah 8: Perjanjian (SPK), Dokumentasi & Pencairan (BI)
  const [agreementNo, setAgreementNo] = useState('');
  const [disbursementNote, setDisbursementNote] = useState('');

  // Form Evaluasi & Pelaporan (Level 3 - Tahap 6)
  const [evalActual, setEvalActual] = useState('');
  const [evalKpiStatus, setEvalKpiStatus] = useState<
    'Tercapai' | 'Tercapai Sebagian' | 'Belum Tercapai'
  >('Tercapai');
  const [evalBenefits, setEvalBenefits] = useState('');
  const [evalChallenges, setEvalChallenges] = useState('');
  const [evalLessons, setEvalLessons] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchPpmFlow();
      setFlow(data);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat data implementasi PPM.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const readyPrograms = useMemo(
    () =>
      flow.programs.filter(
        (p) =>
          p.status === 'Dipublikasikan' ||
          p.status === 'Dibuka' ||
          p.status === 'Berjalan' ||
          p.status === 'Selesai'
      ),
    [flow.programs]
  );

  const filteredPrograms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return readyPrograms;
    return readyPrograms.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q) ||
        p.pilar.toLowerCase().includes(q)
    );
  }, [readyPrograms, searchQuery]);

  const activeProgram: PpmProgramPlan | null = useMemo(
    () => readyPrograms.find((p) => p.id === selectedProgramId) || null,
    [readyPrograms, selectedProgramId]
  );

  useEffect(() => {
    if (loading || !activeProgram) return;
    if (initializedTabForPrgRef.current === activeProgram.id) return;
    initializedTabForPrgRef.current = activeProgram.id;
    const prgCases = flow.cases.filter((c) => c.programId === activeProgram.id);
    setStageFilter(pickDefaultCaseTab(prgCases, roleLower));
  }, [loading, activeProgram, flow.cases, roleLower]);

  const programCases = useMemo(() => {
    if (!activeProgram) return [];
    const list = flow.cases.filter((c) => c.programId === activeProgram.id);
    return list
      .filter((c) => matchesCaseActionTab(c, stageFilter))
      .sort(
        (a, b) =>
          Number(Boolean(getPpmCaseActionHint(b, userRole))) -
          Number(Boolean(getPpmCaseActionHint(a, userRole)))
      );
  }, [flow.cases, activeProgram, stageFilter, userRole]);

  const activeCase: PpmCase | null = useMemo(
    () => flow.cases.find((c) => c.id === selectedCaseId) || null,
    [flow.cases, selectedCaseId]
  );

  useEffect(() => {
    if (!activeCase) return;
    setRecommendedAmount(
      String(activeCase.implementationReview?.recommendedAmount ?? activeCase.requestedAmount ?? '')
    );
    setReviewerNoteInput(activeCase.implementationReview?.note || '');
    setApprovedAmount(
      String(
        activeCase.committeeDecision?.recommendedAmount ??
          activeCase.assessment?.approvedAmount ??
          activeCase.implementationReview?.recommendedAmount ??
          activeCase.requestedAmount ??
          ''
      )
    );
    setCommitteeNote(activeCase.committeeDecision?.note || activeCase.assessment?.committeeNote || '');
    setDecision(activeCase.committeeDecision?.decision || activeCase.assessment?.decision || 'Disetujui');
    setAgreementNo(activeCase.disbursement?.agreementNo || `SPK/${activeCase.ticketNo}`);
    setDisbursementNote(activeCase.disbursement?.note || '');
    setEvalActual(activeCase.evaluation?.actualAchievement || '');
    setEvalKpiStatus(activeCase.evaluation?.kpiStatus || 'Tercapai');
    setEvalBenefits(activeCase.evaluation?.benefitsSummary || '');
    setEvalChallenges(activeCase.evaluation?.challengesSummary || '');
    setEvalLessons(activeCase.evaluation?.lessonsLearned || '');
  }, [activeCase?.id]);

  const persistFlow = async (
    next: PpmFlowSnapshot | ((latest: PpmFlowSnapshot) => PpmFlowSnapshot),
    okMessage: string
  ) => {
    setSaving(true);
    setFeedback(null);
    try {
      const saved =
        typeof next === 'function' ? await mutatePpmFlow(next) : await savePpmFlow(next);
      setFlow(saved);
      onFlowChanged?.(saved);
      setFeedback({ type: 'ok', text: okMessage });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan perubahan.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenProgramDetail = (prg: PpmProgramPlan) => {
    setSelectedProgramId(prg.id);
    setSelectedCaseId(null);
    updateUrlParams({ program: prg.id, case: null });
    initializedTabForPrgRef.current = prg.id;
    const prgCases = flow.cases.filter((c) => c.programId === prg.id);
    setStageFilter(pickDefaultCaseTab(prgCases, roleLower));
    setShowAssignForm(false);
    setFeedback(null);
    setAssignTitle(prg.title);
    setAssignAmount(String(prg.budgetRkap));
    setAssignBeneficiaries(String(prg.targetBeneficiaries));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCaseDetail = (item: PpmCase) => {
    setSelectedCaseId(item.id);
    updateUrlParams({ program: item.programId, case: item.id });
    setFeedback(null);
    fetchPpmFlow()
      .then((latest) => {
        setFlow(latest);
        onFlowChanged?.(latest);
      })
      .catch(() => {});
  };

  const handleDirectAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProgram) return;

    const amountNum = parseRupiahInput(assignAmount) || activeProgram.budgetRkap;
    const beneficiaryNum =
      parseIntegerInput(assignBeneficiaries) || activeProgram.targetBeneficiaries;
    if (!assignPartnerName.trim() || !assignTitle.trim()) {
      setFeedback({ type: 'err', text: 'Isi nama mitra/penerima manfaat dan judul kegiatan.' });
      return;
    }
    if (amountNum > activeProgram.budgetRkap) {
      setFeedback({
        type: 'err',
        text: `Alokasi anggaran tidak boleh melebihi pagu RKAP program (${formatRupiahFull(
          activeProgram.budgetRkap
        )}).`
      });
      return;
    }
    if (beneficiaryNum > activeProgram.targetBeneficiaries) {
      setFeedback({
        type: 'err',
        text: `Jumlah penerima manfaat tidak boleh melebihi batas perencanaan (${activeProgram.targetBeneficiaries.toLocaleString('id-ID')} orang).`
      });
      return;
    }

    const nowDate = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const nowLabel = `${nowDate.getFullYear()}-${pad(nowDate.getMonth() + 1)}-${pad(
      nowDate.getDate()
    )} ${pad(nowDate.getHours())}:${pad(nowDate.getMinutes())}:${pad(nowDate.getSeconds())}`;
    const nowMs = nowDate.getTime();
    const ticketNo = `PPM-2026-${String(Math.floor(100 + Math.random() * 899))}`;
    const newCase: PpmCase = {
      id: `ppm-case-${nowMs}`,
      ticketNo,
      programId: activeProgram.id,
      programTitle: activeProgram.title,
      ownerUsername: assignUsername.trim().toLowerCase() || 'pemohon',
      partnerName: assignPartnerName.trim(),
      assignmentMode: 'Penetapan Internal',
      title: assignTitle.trim(),
      region: activeProgram.region,
      locationDetail: activeProgram.locationDetail,
      requestedAmount: amountNum,
      beneficiaryCount: beneficiaryNum,
      summary: activeProgram.activitySummary,
      submittedAt: nowLabel,
      stage: 3,
      status: 'Pemeriksaan Administrasi',
      reviewerNote:
        'Mitra ditetapkan melalui mekanisme internal PT Timah Tbk. Masuk tahap Pemeriksaan Administrasi oleh Bidang Implementasi.',
      documents: [],
      requirements: [
        {
          id: `preq-${nowMs}`,
          name: 'Konfirmasi Kesiapan & RAB Pelaksanaan',
          instruction: 'Unggah rincian rencana kerja dan rekening kelompok penerima manfaat.',
          status: 'Perlu Diunggah'
        }
      ],
      history: [
        {
          id: `chist-${nowMs}`,
          stage: 'Penetapan Mitra',
          decision: 'Terdaftar',
          actorName: approverName,
          note: `Mitra "${assignPartnerName.trim()}" ditetapkan langsung pada program ${activeProgram.code}.`,
          actedAt: nowLabel,
          timestampMs: nowMs,
          tone: 'slate'
        }
      ],
      fieldVerification: null,
      assessment: null,
      progressReports: [],
      monitoringVisits: [],
      lpj: null,
      evaluation: null
    };

    await persistFlow(
      { ...flow, cases: [newCase, ...flow.cases] },
      `Mitra "${newCase.partnerName}" berhasil ditetapkan (${ticketNo}).`
    );
    setShowAssignForm(false);
  };

  const handleAddRequirement = async (targetCase: PpmCase) => {
    if (!newReqName.trim()) {
      setFeedback({ type: 'err', text: 'Tuliskan nama berkas persyaratan yang diminta.' });
      return;
    }

    await persistFlow(
      {
        ...flow,
        cases: flow.cases.map((c) => {
          if (c.id !== targetCase.id) return c;
          return {
            ...c,
            status: 'Perlu Dilengkapi' as const,
            reviewerNote: `Mohon lengkapi berkas: ${newReqName.trim()}. ${newReqInstruction.trim()}`.trim(),
            requirements: [
              ...c.requirements,
              {
                id: `preq-${Date.now()}`,
                name: newReqName.trim(),
                instruction:
                  newReqInstruction.trim() ||
                  'Unggah berkas pendukung sesuai ketentuan verifikasi.',
                status: 'Perlu Diunggah' as const
              }
            ]
          };
        })
      },
      'Permintaan kelengkapan berkas dikirim ke Portal Pemohon.'
    );
    setNewReqName('');
    setNewReqInstruction('');
  };

  const handleMarkReqComplete = async (targetCase: PpmCase, reqId: string) => {
    await persistFlow(
      {
        ...flow,
        cases: flow.cases.map((c) => {
          if (c.id !== targetCase.id) return c;
          const nextReqs = c.requirements.map((r) =>
            r.id === reqId ? { ...r, status: 'Lengkap' as const } : r
          );
          const stillMissing = nextReqs.some((r) => r.status === 'Perlu Diunggah');
          return {
            ...c,
            requirements: nextReqs,
            status:
              !stillMissing && c.status === 'Perlu Dilengkapi' ? 'Verifikasi & Survei' : c.status
          };
        })
      },
      'Status berkas diperbarui menjadi Lengkap.'
    );
  };

  // Langkah 2: Bidang Implementasi luluskan cek administrasi -> kirim ke Reviewer BI/BK
  const handlePassAdminCheck = async (targetCase: PpmCase) => {
    if (!chkAdminComplete || !chkIdentityValid || !chkNoDuplication) {
      setFeedback({
        type: 'err',
        text: 'Pastikan kelengkapan administrasi, validitas identitas, dan cek duplikasi sudah terpenuhi.'
      });
      return;
    }
    await persistFlow(
      {
        ...flow,
        cases: flow.cases.map((c) =>
          c.id === targetCase.id
            ? {
                ...c,
                stage: 3 as const,
                status: 'Scoring Proposal' as const,
                adminCheck: {
                  checkedBy: approverName,
                  checkedAt: new Date().toISOString().slice(0, 10),
                  adminComplete: chkAdminComplete,
                  identityValid: chkIdentityValid,
                  noDuplication: chkNoDuplication,
                  note: adminCheckNote.trim() || 'Administrasi lengkap, identitas valid, tidak duplikat.'
                },
                reviewerNote:
                  'Pemeriksaan administrasi, identitas, dan duplikasi lulus. Diteruskan ke Reviewer BI/BK untuk scoring proposal.'
              }
            : c
        )
      },
      `Cek administrasi ${targetCase.ticketNo} lulus dan diteruskan ke Reviewer BI/BK (login: reviewer).`
    );
    setAdminCheckNote('');
  };

  // Langkah 3: Reviewer BI/BK input penilaian & scoring -> kirim ke Kabid / Kepala Divisi
  const handleSubmitScoring = async (targetCase: PpmCase) => {
    const s1 = Math.min(100, Math.max(0, Number(scoreNeed) || 0));
    const s2 = Math.min(100, Math.max(0, Number(scoreLoc) || 0));
    const s3 = Math.min(100, Math.max(0, Number(scoreBenefit) || 0));
    const avg = Math.round((s1 + s2 + s3) / 3);
    const recAmount = parseRupiahInput(recommendedAmount) || targetCase.requestedAmount;

    await persistFlow(
      {
        ...flow,
        cases: flow.cases.map((c) =>
          c.id === targetCase.id
            ? {
                ...c,
                stage: 3 as const,
                status: 'Review Kepala Divisi' as const,
                implementationReview: {
                  officerName: approverName,
                  score: avg,
                  criteriaScores: [
                    { label: 'Kesesuaian Kebutuhan & Target Program', score: s1 },
                    { label: 'Kesesuaian Lokasi & Penerima Manfaat', score: s2 },
                    { label: 'Kelayakan Anggaran & Manfaat Program', score: s3 }
                  ],
                  recommendedAmount: recAmount,
                  note:
                    reviewerNoteInput.trim() ||
                    `Skor penilaian ${avg}/100. Direkomendasikan untuk review Kabid/Kepala Divisi.`,
                  reviewedAt: new Date().toISOString().slice(0, 10)
                },
                reviewerNote: `Scoring proposal selesai (${avg}/100) oleh ${approverName}. Menunggu review Kabid / Kepala Divisi.`
              }
            : c
        )
      },
      `Scoring ${targetCase.ticketNo} (${avg}/100) tersimpan dan diteruskan ke Kepala Divisi (login: kadiv).`
    );
  };

  // Langkah 4: Kabid / Kepala Divisi review hasil penilaian -> tugaskan Survei Lapangan
  const handleKadivCaseDecision = async (targetCase: PpmCase, approved: boolean) => {
    if (!approved && !kadivNote.trim()) {
      setFeedback({ type: 'err', text: 'Tuliskan catatan revisi untuk Reviewer BI/BK.' });
      return;
    }

    await persistFlow(
      {
        ...flow,
        cases: flow.cases.map((c) =>
          c.id === targetCase.id
            ? {
                ...c,
                stage: 3 as const,
                status: approved ? ('Survei Lapangan' as const) : ('Scoring Proposal' as const),
                kadivCaseReview: {
                  actorName: approverName,
                  decision: approved ? ('Disetujui' as const) : ('Perlu Revisi' as const),
                  note:
                    kadivNote.trim() ||
                    'Hasil scoring dan rekomendasi sesuai. Ditugaskan ke Petugas Lapangan untuk survei dan BA Survey.',
                  actedAt: new Date().toISOString().slice(0, 10)
                },
                reviewerNote: approved
                  ? 'Review Kepala Divisi selesai. Ditugaskan ke Petugas Lapangan untuk survei lokasi & BA Survey.'
                  : `Dikembalikan oleh Kepala Divisi ke Reviewer BI/BK: ${kadivNote.trim()}`
              }
            : c
        )
      },
      approved
        ? `Review Kepala Divisi disetujui. Tugas survei ${targetCase.ticketNo} kini aktif di PWA Petugas Lapangan (login: petugas).`
        : `Usulan ${targetCase.ticketNo} dikembalikan ke Reviewer BI/BK.`
    );
    setKadivNote('');
  };

  // Langkah 6: Komite Seleksi/Pendanaan mengambil keputusan seleksi -> Persetujuan Kewenangan
  const handleKomiteDecision = async (targetCase: PpmCase) => {
    const amountNum = parseRupiahInput(approvedAmount) || targetCase.requestedAmount;
    await persistFlow(
      {
        ...flow,
        cases: flow.cases.map((c) =>
          c.id === targetCase.id
            ? {
                ...c,
                stage: 4 as const,
                status: 'Persetujuan Direksi' as const,
                committeeDecision: {
                  decidedBy: approverName,
                  decidedAt: new Date().toISOString().slice(0, 10),
                  decision,
                  recommendedAmount: decision === 'Ditolak' ? 0 : amountNum,
                  note:
                    committeeNote.trim() ||
                    `Komite Seleksi memutuskan ${decision} dengan rekomendasi ${formatRupiahFull(
                      decision === 'Ditolak' ? 0 : amountNum
                    )}.`
                },
                reviewerNote: `Keputusan Komite Seleksi: ${decision}. Menunggu persetujuan akhir Kepala Divisi / Direksi sesuai matriks kewenangan.`
              }
            : c
        )
      },
      `Keputusan Komite Seleksi (${decision}) tersimpan dan diteruskan ke Persetujuan Kewenangan (login: direksi / kadiv).`
    );
  };

  // Langkah 7: Kepala Divisi / Direksi memberikan persetujuan sesuai matriks kewenangan
  const handleFinalAuthorityApproval = async (targetCase: PpmCase, approveFinal: boolean) => {
    const finalDecision = approveFinal
      ? targetCase.committeeDecision?.decision === 'Layak Bersyarat'
        ? ('Layak Bersyarat' as const)
        : ('Disetujui' as const)
      : ('Ditolak' as const);
    const finalAmount = approveFinal
      ? parseRupiahInput(approvedAmount) ||
        targetCase.committeeDecision?.recommendedAmount ||
        targetCase.requestedAmount
      : 0;
    const score =
      targetCase.implementationReview?.score ?? targetCase.fieldVerification?.feasibilityScore ?? 85;
    const criteriaScores = targetCase.implementationReview?.criteriaScores || [
      { label: 'Kesesuaian Kebutuhan & Target Program', score },
      { label: 'Kesesuaian Lokasi & Penerima Manfaat', score },
      { label: 'Kelayakan Anggaran & Manfaat Program', score }
    ];

    await persistFlow(
      {
        ...flow,
        cases: flow.cases.map((c) =>
          c.id === targetCase.id
            ? {
                ...c,
                stage: approveFinal ? (5 as const) : (4 as const),
                status: approveFinal ? ('Proses Pencairan & SPK' as const) : ('Ditolak' as const),
                assessment: {
                  completenessOk: true,
                  score,
                  criteriaScores,
                  decision: finalDecision,
                  approvedAmount: finalAmount,
                  approverName,
                  decidedAt: new Date().toISOString().slice(0, 10),
                  committeeNote:
                    committeeNote.trim() ||
                    targetCase.committeeDecision?.note ||
                    `Persetujuan akhir (${finalDecision}) oleh ${approverName}.`
                },
                reviewerNote: approveFinal
                  ? `Disetujui sesuai matriks kewenangan sebesar ${formatRupiahFull(finalAmount)}. Bidang Implementasi memproses perjanjian (SPK), dokumentasi, dan pencairan.`
                  : 'Permohonan ditolak pada tahap persetujuan akhir.'
              }
            : c
        )
      },
      approveFinal
        ? `Persetujuan akhir disahkan! Bidang Implementasi (login: implementasi) kini dapat memproses SPK & Pencairan.`
        : `Permohonan ${targetCase.ticketNo} dinyatakan Ditolak.`
    );
  };

  // Langkah 8: Bidang Implementasi memproses perjanjian (SPK), dokumentasi, dan pencairan
  const handleProcessDisbursement = async (targetCase: PpmCase) => {
    if (!agreementNo.trim()) {
      setFeedback({ type: 'err', text: 'Masukkan nomor perjanjian / SPK terlebih dahulu.' });
      return;
    }
    const amountNum =
      targetCase.assessment?.approvedAmount ||
      parseRupiahInput(approvedAmount) ||
      targetCase.requestedAmount;

    await persistFlow(
      {
        ...flow,
        cases: flow.cases.map((c) =>
          c.id === targetCase.id
            ? {
                ...c,
                stage: 5 as const,
                status: 'Disetujui — Pelaksanaan' as const,
                disbursement: {
                  processedBy: approverName,
                  processedAt: new Date().toISOString().slice(0, 10),
                  agreementNo: agreementNo.trim(),
                  disbursedAmount: amountNum,
                  note:
                    disbursementNote.trim() ||
                    'Perjanjian SPK ditandatangani, dokumentasi lengkap, dan pencairan diproses.'
                },
                reviewerNote: `SPK (${agreementNo.trim()}) dan pencairan sebesar ${formatRupiahFull(amountNum)} telah diproses oleh Bidang Implementasi. Program masuk tahap pelaksanaan & monitoring.`
              }
            : c
        )
      },
      `SPK & Pencairan ${targetCase.ticketNo} selesai diproses. Program kini aktif di tahap Pelaksanaan & Monitoring.`
    );
  };

  const handleSaveEvaluation = async (targetCase: PpmCase) => {
    if (!evalActual.trim() || !evalLessons.trim()) {
      setFeedback({
        type: 'err',
        text: 'Isi capaian aktual terhadap target/KPI dan catatan pembelajaran.'
      });
      return;
    }

    const linkedProgram = flow.programs.find((p) => p.id === targetCase.programId);
    await persistFlow(
      {
        ...flow,
        cases: flow.cases.map((c) => {
          if (c.id !== targetCase.id) return c;
          return {
            ...c,
            stage: 6 as const,
            status: 'Selesai' as const,
            reviewerNote: `Evaluasi selesai (${evalKpiStatus}). Capaian, manfaat, kendala, dan pembelajaran telah dicatat.`,
            lpj: c.lpj ? { ...c.lpj, verificationStatus: 'Terverifikasi' as const } : c.lpj,
            evaluation: {
              ...c.evaluation,
              targetKpi:
                linkedProgram?.targetKpi || c.evaluation?.targetKpi || 'Sesuai target program',
              actualAchievement: evalActual.trim(),
              kpiStatus: evalKpiStatus,
              benefitsSummary:
                evalBenefits.trim() || 'Manfaat program telah dirasakan penerima manfaat.',
              challengesSummary: evalChallenges.trim() || 'Tidak ada kendala besar.',
              lessonsLearned: evalLessons.trim(),
              evaluatedBy: approverName,
              evaluatedAt: new Date().toISOString().slice(0, 10)
            }
          };
        })
      },
      `Evaluasi & pelaporan untuk ${targetCase.ticketNo} selesai disimpan dan LPJ disahkan.`
    );
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-base text-slate-600">
        Memuat data implementasi Program PPM...
      </div>
    );
  }

  // =========================================================================
  // LEVEL 2: DETAIL PERENCANAAN PROGRAM + TABEL PENGAJUAN
  // =========================================================================
  if (activeProgram) {
    const metrics = getProgramCaseMetrics(flow.cases, activeProgram.id);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedProgramId(null);
              setSelectedCaseId(null);
              updateUrlParams({ program: null, case: null });
              setFeedback(null);
            }}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-950 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Program PPM</span>
          </button>

          <button
            type="button"
            onClick={loadData}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Muat Ulang</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Kiri: Detail Perencanaan Program */}
          <div className="lg:col-span-4 lg:sticky lg:top-5 bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
            <div className="space-y-2.5 border-b border-slate-200 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-medium text-slate-500">
                  {activeProgram.code} · {activeProgram.pilar} · {activeProgram.mechanism}
                </div>
                <StatusBadge value={activeProgram.status} />
              </div>
              <h2 className="text-lg font-bold text-slate-950 leading-snug">
                {activeProgram.title}
              </h2>
              {canManageImplementation && (
                <button
                  type="button"
                  onClick={() => setShowAssignForm((v) => !v)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{showAssignForm ? 'Tutup Form' : 'Tetapkan Mitra Langsung'}</span>
                </button>
              )}
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">{activeProgram.activitySummary}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-3 text-sm bg-[#FAFAF8] border border-slate-200 rounded-lg p-3.5">
              <div>
                <span className="text-xs text-slate-500 block">Anggaran RKAP</span>
                <span className="font-bold text-slate-950">
                  {formatRupiahFull(activeProgram.budgetRkap)}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Anggaran Terealisasi</span>
                <span className="font-bold text-emerald-800">
                  {formatRupiahFull(metrics.realizedBudget)}
                </span>
                {activeProgram.budgetRkap > 0 && (
                  <span className="block text-xs text-slate-500">
                    {Math.min(
                      100,
                      Math.round((metrics.realizedBudget / activeProgram.budgetRkap) * 100)
                    )}
                    % dari RKAP · Sisa{' '}
                    {formatRupiahFull(
                      Math.max(0, activeProgram.budgetRkap - metrics.realizedBudget)
                    )}
                  </span>
                )}
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-slate-200">
                <span className="text-xs text-slate-500 block">Target Penerima</span>
                <span className="font-semibold text-slate-950">
                  {activeProgram.targetBeneficiaries.toLocaleString('id-ID')} orang
                </span>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-slate-200">
                <span className="text-xs text-slate-500 block">Lokasi &amp; Jadwal</span>
                <span className="font-medium text-slate-900">
                  {activeProgram.locationDetail}, {activeProgram.region} ({activeProgram.startDate}{' '}
                  s.d. {activeProgram.endDate})
                </span>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-slate-200">
                <span className="text-xs text-slate-500 block">Target / KPI</span>
                <span className="font-medium text-slate-900">{activeProgram.targetKpi}</span>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-slate-200 text-slate-700">
                <span className="font-semibold text-slate-900">Kriteria Mitra:</span>{' '}
                {activeProgram.criteria}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-stretch">
              <div className="sm:col-span-3 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">Status Permohonan</div>
                {renderProgramStatusStrip(metrics, roleLower, true)}
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">Laporan</div>
                {renderProgramReportBox(metrics, canManageImplementation, roleLower, true)}
              </div>
            </div>

            {showAssignForm && canManageImplementation && (
              <form
                onSubmit={handleDirectAssign}
                className="border-t border-slate-200 pt-4 space-y-3 text-sm"
              >
                <div className="text-base font-semibold text-slate-950">
                  Penetapan Mitra Langsung
                </div>
                <div className="grid grid-cols-1 gap-2.5">
                  <input
                    type="text"
                    value={assignPartnerName}
                    onChange={(e) => setAssignPartnerName(e.target.value)}
                    placeholder="Nama Mitra / Kelompok"
                    className="rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <input
                    type="text"
                    value={assignUsername}
                    onChange={(e) => setAssignUsername(e.target.value)}
                    placeholder="Username Portal Pemohon (mis. pemohon)"
                    className="rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <input
                    type="text"
                    value={assignTitle}
                    onChange={(e) => setAssignTitle(e.target.value)}
                    placeholder="Judul Kegiatan Pelaksanaan"
                    className="rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <RupiahInput
                    value={assignAmount}
                    onValueChange={setAssignAmount}
                    placeholder="Alokasi Anggaran"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                  <IntegerInput
                    value={assignBeneficiaries}
                    onValueChange={setAssignBeneficiaries}
                    placeholder="Jumlah Penerima Manfaat"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAssignForm(false)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer"
                  >
                    Simpan Penetapan
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Kanan: Tabel Pengajuan untuk Program Ini */}
          <div className="lg:col-span-8 min-w-0 bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-950">
                Daftar Pengajuan ({metrics.totalSubmitted})
              </h3>
              <p className="text-sm text-slate-600">
                Klik tombol Detail pada baris pengajuan untuk membuka halaman verifikasi,
                persetujuan, monitoring, dan evaluasi.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setStageFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium border cursor-pointer ${
                  stageFilter === 'all'
                    ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Semua ({metrics.totalSubmitted})
              </button>
              {(() => {
                const tabCounts = CASE_ACTION_TABS.map((tab) => {
                  const matched = metrics.list.filter((c) => matchesCaseActionTab(c, tab.id));
                  const pendingCount =
                    tab.id === 'evaluasi'
                      ? metrics.list.filter((c) => needsLpjRoleAction(c, roleLower)).length
                      : matched.length;
                  return {
                    ...tab,
                    totalCount: matched.length,
                    pendingCount
                  };
                });

                return tabCounts.map((tab) => {
                  const isActive = stageFilter === tab.id;
                  const showOrangeBadge = tab.pendingCount > 0;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStageFilter(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border cursor-pointer ${
                        isActive
                          ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                          : showOrangeBadge
                            ? 'bg-amber-50/70 text-slate-900 border-amber-300 hover:bg-amber-50'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {showOrangeBadge ? (
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-bold leading-none ${
                            isActive ? 'bg-amber-400 text-slate-950' : 'bg-amber-500 text-slate-950'
                          }`}
                        >
                          {tab.pendingCount}
                        </span>
                      ) : (
                        <span>({tab.totalCount})</span>
                      )}
                    </button>
                  );
                });
              })()}
            </div>
          </div>

          {programCases.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              Belum ada pengajuan pada program ini. Pemohon dapat mengajukan proposal melalui Portal
              Pemohon, atau Anda dapat klik <strong>Tetapkan Mitra Langsung</strong> di atas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-4 font-semibold">No. Tiket</th>
                    <th className="py-3 px-4 font-semibold">Judul Pengajuan</th>
                    <th className="py-3 px-4 font-semibold">Pemohon / Mitra</th>
                    <th className="py-3 px-4 font-semibold">Dana, Penerima &amp; Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {programCases.map((item) => {
                    const actionHint = getPpmCaseActionHint(item, userRole);
                    const actionable = Boolean(actionHint);
                    return (
                    <tr
                      key={item.id}
                      className={actionable ? 'bg-amber-50/50 hover:bg-amber-50/80' : 'hover:bg-slate-50/70'}
                    >
                      <td className="py-3.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {item.ticketNo}
                      </td>
                      <td className="py-3.5 px-4 min-w-[220px]">
                        <div className="font-semibold text-slate-950">{item.title}</div>
                        <div className="text-slate-500">{item.submittedAt}</div>
                      </td>
                      <td className="py-3.5 px-4 min-w-[150px]">
                        <div className="font-medium text-slate-900">{item.partnerName}</div>
                        <div className="text-slate-500">
                          {item.proposalDetail?.applicantType || item.assignmentMode}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 space-y-1.5">
                        <div className="flex flex-col items-start gap-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge value={getEffectiveCaseStatus(item)} />
                            {actionHint && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold">
                                {actionHint}
                              </span>
                            )}
                          </div>
                          {(() => {
                            const newProgCount = item.progressReports.filter(
                              (pr) => !pr.reviewStatus || pr.reviewStatus === 'Menunggu Persetujuan'
                            ).length;
                            const newMonCount = item.monitoringVisits.filter(
                              (mv) => !mv.reviewStatus || mv.reviewStatus === 'Menunggu Persetujuan'
                            ).length;
                            const totalNew = newProgCount + newMonCount;
                            if (totalNew === 0) return null;
                            return (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold">
                                {totalNew} Laporan Baru (
                                {[
                                  newProgCount > 0 ? `${newProgCount} Pemohon` : '',
                                  newMonCount > 0 ? `${newMonCount} Lapangan` : ''
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                                )
                              </span>
                            );
                          })()}
                        </div>
                        <div className="tabular-nums text-xs space-y-0.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-950">
                            Diajukan: {formatRupiahFull(item.requestedAmount)}
                          </div>
                          {item.status === 'Ditolak' ? (
                            <div className="font-medium text-rose-600">Ditolak</div>
                          ) : (item.assessment?.approvedAmount || 0) > 0 ? (
                            <div className="font-medium text-emerald-700">
                              Disetujui: {formatRupiahFull(item.assessment?.approvedAmount || 0)}
                            </div>
                          ) : (
                            <div className="text-slate-400">Menunggu persetujuan</div>
                          )}
                          <div className="text-slate-600">
                            {item.beneficiaryCount.toLocaleString('id-ID')} penerima
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenCaseDetail(item)}
                          className={`px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                            actionable
                              ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                              : 'bg-[#0B1F33] hover:bg-[#132F4C] text-white'
                          }`}
                        >
                          {actionable ? 'Tindak Lanjut' : 'Detail'}
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          </div>
        </div>

        {activeCase && (
          <AdminPpmCaseDetailModal
            activeProgram={activeProgram}
            activeCase={activeCase}
            flow={flow}
            approverName={approverName}
            userRole={userRole}
            saving={saving}
            feedback={feedback}
            onClose={() => {
              setSelectedCaseId(null);
              updateUrlParams({ program: activeProgram.id, case: null });
              setFeedback(null);
            }}
            onPersistFlow={persistFlow}
            onError={(text) => setFeedback({ type: 'err', text })}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // LEVEL 1: TABEL AWALAN PROGRAM PPM SIAP IMPLEMENTASI
  // =========================================================================
  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-950">
              Daftar Program PPM Siap Implementasi
            </h2>
            <p className="text-sm text-slate-600">
              Pilih tombol Detail pada program untuk melihat detail perencanaan dan daftar
              pengajuan masuk.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari program atau wilayah..."
                className="pl-9 pr-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={loadData}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>

        {filteredPrograms.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            Belum ada Program PPM yang dipublikasikan. Publikasikan program dari menu{' '}
            <strong>Perencanaan</strong> agar tampil di sini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Kode</th>
                  <th className="py-3 px-4 font-semibold">Program PPM</th>
                  <th className="py-3 px-4 font-semibold">Lokasi</th>
                  <th className="py-3 px-4 font-semibold text-right">Pagu, Realisasi &amp; Sisa</th>
                  <th className="py-3 px-4 font-semibold">Status Permohonan</th>
                  <th className="py-3 px-4 font-semibold">Laporan</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPrograms.map((prg) => {
                  const m = getProgramCaseMetrics(flow.cases, prg.id);
                  const actionableCount = m.list.filter((c) =>
                    Boolean(getPpmCaseActionHint(c, userRole))
                  ).length;
                  const actionable = actionableCount > 0;
                  return (
                    <tr
                      key={prg.id}
                      className={actionable ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50/70'}
                    >
                      <td className="py-3.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {prg.code}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-950">{prg.title}</div>
                        <div className="text-slate-500">
                          {prg.pilar} · {prg.mechanism}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        <div>{prg.region}</div>
                        <div className="text-slate-500">{prg.locationDetail}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap">
                        {(() => {
                          const remaining = Math.max(0, prg.budgetRkap - m.realizedBudget);
                          const pct =
                            prg.budgetRkap > 0
                              ? Math.min(100, Math.round((m.realizedBudget / prg.budgetRkap) * 100))
                              : 0;
                          return (
                            <div className="space-y-0.5 text-xs">
                              <div className="text-slate-600">
                                Pagu:{' '}
                                <strong className="text-sm text-slate-950">
                                  {formatRupiahFull(prg.budgetRkap)}
                                </strong>
                              </div>
                              <div className="text-slate-600">
                                Realisasi:{' '}
                                <strong className="text-emerald-700">
                                  {formatRupiahFull(m.realizedBudget)}
                                </strong>{' '}
                                <span className="text-slate-400">({pct}%)</span>
                              </div>
                              <div className="text-slate-600">
                                Sisa:{' '}
                                <strong className="text-slate-800">
                                  {formatRupiahFull(remaining)}
                                </strong>
                              </div>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {renderProgramStatusStrip(m, roleLower)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {renderProgramReportBox(m, canManageImplementation, roleLower)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenProgramDetail(prg)}
                          className={`px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                            actionable
                              ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                              : 'bg-[#0B1F33] hover:bg-[#132F4C] text-white'
                          }`}
                        >
                          {actionable ? 'Tindak Lanjut' : 'Detail'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
