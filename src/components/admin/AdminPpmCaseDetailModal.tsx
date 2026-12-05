import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileText,
  Lock,
  MapPin,
  Sparkles
} from 'lucide-react';
import {
  PpmCase,
  PpmFlowSnapshot,
  PpmProgramApprovalLog,
  PpmProgramPlan
} from '../../types/ppm';
import { formatRupiahFull, StatusBadge } from './AdminPrimitives';
import { parseRupiahInput, RupiahInput } from '../RupiahInput';
import { formatTrancheLabel } from '../../lib/ppmApi';
import { AdminPpmAgreementPanel } from './AdminPpmAgreementPanel';
import { PlanningFormModal } from './AdminPlanningStagesPanel';

interface AdminPpmCaseDetailModalProps {
  activeProgram: PpmProgramPlan;
  activeCase: PpmCase;
  flow: PpmFlowSnapshot;
  approverName: string;
  userRole: string;
  saving: boolean;
  feedback: { type: 'ok' | 'err'; text: string } | null;
  onClose: () => void;
  onPersistFlow: (
    next: PpmFlowSnapshot | ((latest: PpmFlowSnapshot) => PpmFlowSnapshot),
    okMessage: string
  ) => Promise<void>;
  onError: (message: string) => void;
}

type CaseDetailTab = 'proposal' | 'berkas' | 'penilaian' | 'kontrak' | 'progres_lpj';

function nowDateTime(): { label: string; ms: number } {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const label = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return { label, ms: d.getTime() };
}

function parseTimestampMs(raw?: string, fallbackMs = 0): number {
  if (!raw) return fallbackMs;
  const normalized = raw.includes(' ') ? raw.replace(' ', 'T') : `${raw}T00:00:00`;
  const parsed = Date.parse(normalized);
  return Number.isNaN(parsed) ? fallbackMs : parsed;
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

export const AdminPpmCaseDetailModal: React.FC<AdminPpmCaseDetailModalProps> = ({
  activeProgram,
  activeCase,
  flow,
  approverName,
  userRole,
  saving,
  feedback,
  onClose,
  onPersistFlow,
  onError
}) => {
  const roleLower = userRole.toLowerCase();
  const isSuperAdmin = roleLower.includes('super admin');
  const canManageImplementation = isSuperAdmin || roleLower.includes('implementasi');
  const canScoreReviewer = isSuperAdmin || roleLower.includes('reviewer');
  const canKadivReview = isSuperAdmin || roleLower.includes('kepala divisi');
  const canKomiteDecide = isSuperAdmin || roleLower.includes('komite');
  const canDireksiApprove =
    isSuperAdmin || roleLower.includes('direksi') || roleLower.includes('kepala divisi');
  const canMonevEvaluate =
    isSuperAdmin ||
    roleLower.includes('perencanaan') ||
    roleLower.includes('reviewer') ||
    roleLower.includes('implementasi');

  const [tab, setTab] = useState<CaseDetailTab>(() => {
    if (activeCase.stage < 5) return 'proposal';
    const hasPendingProgress = activeCase.progressReports.some(
      (pr) => !pr.reviewStatus || pr.reviewStatus === 'Menunggu Persetujuan'
    );
    const hasPendingMonitoring = activeCase.monitoringVisits.some(
      (mv) => !mv.reviewStatus || mv.reviewStatus === 'Menunggu Persetujuan'
    );
    if (
      activeCase.status === 'Evaluasi & LPJ' &&
      (canManageImplementation || canKadivReview || canMonevEvaluate)
    ) {
      return 'progres_lpj';
    }
    if ((hasPendingProgress || hasPendingMonitoring) && canManageImplementation) {
      return 'progres_lpj';
    }
    return 'kontrak';
  });

  const [selectedReportTerm, setSelectedReportTerm] = useState<number | 'lpj'>(() => {
    if (activeCase.status === 'Evaluasi & LPJ') return 'lpj';
    const pendingProg = activeCase.progressReports.find(
      (pr) => !pr.reviewStatus || pr.reviewStatus === 'Menunggu Persetujuan'
    );
    if (pendingProg) return pendingProg.termNumber ?? 1;
    const pendingMon = activeCase.monitoringVisits.find(
      (mv) => !mv.reviewStatus || mv.reviewStatus === 'Menunggu Persetujuan'
    );
    if (pendingMon) return pendingMon.termNumber ?? 1;
    const disbursed = (activeCase.agreement?.tranches || []).filter(
      (tr) => tr.status === 'Dicairkan'
    );
    if (disbursed.length > 0) return disbursed[disbursed.length - 1].termNumber;
    return activeCase.agreement?.tranches[0]?.termNumber ?? 1;
  });

  // Admin check states
  const [chkAdminComplete, setChkAdminComplete] = useState(true);
  const [chkIdentityValid, setChkIdentityValid] = useState(true);
  const [chkNoDuplication, setChkNoDuplication] = useState(true);
  const [adminCheckNote, setAdminCheckNote] = useState('');

  // Berkas tambahan
  const [newReqName, setNewReqName] = useState('');
  const [newReqInstruction, setNewReqInstruction] = useState('');

  // Scoring states
  const [scoreNeed, setScoreNeed] = useState('86');
  const [scoreLoc, setScoreLoc] = useState('84');
  const [scoreBenefit, setScoreBenefit] = useState('88');
  const [recommendedAmount, setRecommendedAmount] = useState('');
  const [reviewerNoteInput, setReviewerNoteInput] = useState('');

  // Kadiv, Komite, Direksi states
  const [kadivNote, setKadivNote] = useState('');
  const [decision, setDecision] = useState<'Disetujui' | 'Layak Bersyarat' | 'Ditolak'>('Disetujui');
  const [approvedAmount, setApprovedAmount] = useState('');
  const [committeeNote, setCommitteeNote] = useState('');

  // Evaluation states
  const [evalActual, setEvalActual] = useState('');
  const [evalKpiStatus, setEvalKpiStatus] = useState<
    'Tercapai' | 'Tercapai Sebagian' | 'Belum Tercapai'
  >('Tercapai');
  const [evalBenefits, setEvalBenefits] = useState('');
  const [evalChallenges, setEvalChallenges] = useState('');
  const [evalLessons, setEvalLessons] = useState('');
  const [lpjImplNote, setLpjImplNote] = useState('');
  const [lpjKadivNote, setLpjKadivNote] = useState('');
  const [progressReviewNotes, setProgressReviewNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    setChkAdminComplete(activeCase.adminCheck?.adminComplete ?? true);
    setChkIdentityValid(activeCase.adminCheck?.identityValid ?? true);
    setChkNoDuplication(activeCase.adminCheck?.noDuplication ?? true);
    setAdminCheckNote(activeCase.adminCheck?.note || '');
    setScoreNeed(String(activeCase.implementationReview?.criteriaScores?.[0]?.score ?? 86));
    setScoreLoc(String(activeCase.implementationReview?.criteriaScores?.[1]?.score ?? 84));
    setScoreBenefit(String(activeCase.implementationReview?.criteriaScores?.[2]?.score ?? 88));
    setRecommendedAmount(
      String(activeCase.implementationReview?.recommendedAmount ?? activeCase.requestedAmount ?? '')
    );
    setReviewerNoteInput(activeCase.implementationReview?.note || '');
    setKadivNote(activeCase.kadivCaseReview?.note || '');
    setApprovedAmount(
      String(
        activeCase.assessment?.approvedAmount ??
          activeCase.committeeDecision?.recommendedAmount ??
          activeCase.implementationReview?.recommendedAmount ??
          activeCase.requestedAmount ??
          ''
      )
    );
    setCommitteeNote(
      activeCase.committeeDecision?.note || activeCase.assessment?.committeeNote || ''
    );
    setDecision(
      activeCase.committeeDecision?.decision || activeCase.assessment?.decision || 'Disetujui'
    );
    setEvalActual(activeCase.evaluation?.actualAchievement || '');
    setEvalKpiStatus(activeCase.evaluation?.kpiStatus || 'Tercapai');
    setEvalBenefits(activeCase.evaluation?.benefitsSummary || '');
    setEvalChallenges(activeCase.evaluation?.challengesSummary || '');
    setEvalLessons(activeCase.evaluation?.lessonsLearned || '');
    setLpjImplNote(activeCase.lpj?.implementationNote || '');
    setLpjKadivNote(activeCase.lpj?.kadivReviewNote || '');
  }, [activeCase.id]);

  const updateCaseWithHistory = async (
    patchFn: (c: PpmCase, now: { label: string; ms: number }) => PpmCase,
    logEntry: Omit<PpmProgramApprovalLog, 'id' | 'actedAt' | 'timestampMs'>,
    okMsg: string
  ) => {
    const now = nowDateTime();
    const newLog: PpmProgramApprovalLog = {
      id: `chist-${now.ms}`,
      ...logEntry,
      actedAt: now.label,
      timestampMs: now.ms
    };
    await onPersistFlow(
      (latest) => ({
        ...latest,
        cases: latest.cases.map((c) => {
          if (c.id !== activeCase.id) return c;
          const patched = patchFn(c, now);
          return {
            ...patched,
            history: [...(patched.history || []), newLog]
          };
        })
      }),
      okMsg
    );
  };

  // 1. Cek Administrasi & Screening (BI)
  const handlePassAdminCheck = async () => {
    if (!chkAdminComplete || !chkIdentityValid || !chkNoDuplication) {
      onError('Pastikan kelengkapan berkas, validitas identitas/blacklist, dan bebas duplikasi dicentang.');
      return;
    }
    const note =
      adminCheckNote.trim() ||
      'Administrasi lengkap, identitas & rekam jejak valid, bebas duplikasi.';
    await updateCaseWithHistory(
      (c, now) => ({
        ...c,
        stage: 3,
        status: 'Scoring Proposal',
        adminCheck: {
          checkedBy: approverName,
          checkedAt: now.label,
          adminComplete: chkAdminComplete,
          identityValid: chkIdentityValid,
          noDuplication: chkNoDuplication,
          note
        },
        reviewerNote: `Lolos administrasi (${approverName}). Diteruskan ke Reviewer BI/BK untuk scoring.`
      }),
      {
        stage: 'Verifikasi Administrasi',
        decision: 'Lolos Administrasi',
        actorName: approverName,
        note,
        tone: 'emerald'
      },
      `Administrasi ${activeCase.ticketNo} lolos dan diteruskan ke Reviewer BI/BK.`
    );
    setAdminCheckNote('');
  };

  const handleRejectAtAdmin = async () => {
    if (!adminCheckNote.trim()) {
      onError('Tuliskan alasan penolakan proposal pada catatan screening.');
      return;
    }
    const note = adminCheckNote.trim();
    await updateCaseWithHistory(
      (c, now) => ({
        ...c,
        stage: 3,
        status: 'Ditolak',
        adminCheck: {
          checkedBy: approverName,
          checkedAt: now.label,
          adminComplete: chkAdminComplete,
          identityValid: chkIdentityValid,
          noDuplication: chkNoDuplication,
          note
        },
        reviewerNote: `Ditolak pada verifikasi administrasi: ${note}`
      }),
      {
        stage: 'Verifikasi Administrasi',
        decision: 'Ditolak',
        actorName: approverName,
        note,
        tone: 'rose'
      },
      `Proposal ${activeCase.ticketNo} dinyatakan Ditolak.`
    );
  };

  // Permintaan berkas tambahan
  const handleAddRequirement = async () => {
    if (!newReqName.trim()) {
      onError('Tuliskan nama berkas persyaratan yang diminta.');
      return;
    }
    const reqName = newReqName.trim();
    const reqInst = newReqInstruction.trim();
    await updateCaseWithHistory(
      (c, now) => ({
        ...c,
        status: 'Perlu Dilengkapi',
        reviewerNote: `Mohon lengkapi berkas: ${reqName}. ${reqInst}`.trim(),
        requirements: [
          ...c.requirements,
          {
            id: `req-${now.ms}`,
            name: reqName,
            instruction: reqInst || 'Unggah dokumen dalam format PDF/JPG melalui Portal Pemohon.',
            status: 'Perlu Diunggah'
          }
        ]
      }),
      {
        stage: 'Verifikasi Administrasi',
        decision: 'Perlu Perbaikan',
        actorName: approverName,
        note: `Minta kelengkapan berkas: ${reqName}`,
        tone: 'amber'
      },
      'Permintaan kelengkapan berkas dikirim ke Portal Pemohon.'
    );
    setNewReqName('');
    setNewReqInstruction('');
  };

  const handleMarkReqComplete = async (reqId: string) => {
    await onPersistFlow(
      {
        ...flow,
        cases: flow.cases.map((c) => {
          if (c.id !== activeCase.id) return c;
          const nextReqs = c.requirements.map((r) =>
            r.id === reqId ? { ...r, status: 'Lengkap' as const } : r
          );
          const stillMissing = nextReqs.some((r) => r.status === 'Perlu Diunggah');
          return {
            ...c,
            requirements: nextReqs,
            status:
              !stillMissing && c.status === 'Perlu Dilengkapi'
                ? 'Pemeriksaan Administrasi'
                : c.status
          };
        })
      },
      'Status berkas diperbarui menjadi Lengkap.'
    );
  };

  // 2. Scoring Proposal (Reviewer)
  const handleSubmitScoring = async () => {
    const s1 = Math.min(100, Math.max(0, Number(scoreNeed) || 0));
    const s2 = Math.min(100, Math.max(0, Number(scoreLoc) || 0));
    const s3 = Math.min(100, Math.max(0, Number(scoreBenefit) || 0));
    const avg = Math.round((s1 + s2 + s3) / 3);
    const recAmount = parseRupiahInput(recommendedAmount) || activeCase.requestedAmount;
    const note =
      reviewerNoteInput.trim() ||
      `Skor penilaian ${avg}/100, rekomendasi pagu ${formatRupiahFull(recAmount)}.`;

    await updateCaseWithHistory(
      (c, now) => ({
        ...c,
        stage: 3,
        status: 'Review Kepala Divisi',
        implementationReview: {
          officerName: approverName,
          score: avg,
          criteriaScores: [
            { label: 'Keselarasan Program, Wilayah & Kebutuhan', score: s1 },
            { label: 'Potensi Dampak, Sinergi & Inklusivitas', score: s2 },
            { label: 'Kelayakan Anggaran, Risiko & Kepatuhan', score: s3 }
          ],
          recommendedAmount: recAmount,
          note,
          reviewedAt: now.label
        },
        reviewerNote: `Scoring proposal selesai (${avg}/100) oleh ${approverName}. Menunggu review Kepala Divisi.`
      }),
      {
        stage: 'Penilaian / Scoring',
        decision: `Skor ${avg}/100`,
        actorName: approverName,
        note,
        tone: 'emerald'
      },
      `Scoring ${activeCase.ticketNo} (${avg}/100) tersimpan dan diteruskan ke Kepala Divisi.`
    );
  };

  // 3. Review Kepala Divisi (Tugaskan Survei / Langsung Komite / Kembalikan Reviewer)
  const handleKadivDecision = async (action: 'survey' | 'komite' | 'revise') => {
    if (action === 'revise' && !kadivNote.trim()) {
      onError('Tuliskan catatan revisi untuk Reviewer BI/BK.');
      return;
    }
    const nextStatus =
      action === 'survey'
        ? ('Survei Lapangan' as const)
        : action === 'komite'
        ? ('Keputusan Komite' as const)
        : ('Scoring Proposal' as const);
    const note =
      kadivNote.trim() ||
      (action === 'survey'
        ? 'Skor & rekomendasi sesuai. Ditugaskan ke Petugas Lapangan untuk Survei & BA Survey.'
        : 'Skor & kelengkapan memadai tanpa survei tambahan. Diteruskan langsung ke Rapat Komite.');

    await updateCaseWithHistory(
      (c, now) => ({
        ...c,
        stage: action === 'komite' ? 4 : 3,
        status: nextStatus,
        kadivCaseReview: {
          actorName: approverName,
          decision: action === 'revise' ? 'Perlu Revisi' : 'Disetujui',
          note,
          actedAt: now.label
        },
        reviewerNote: note
      }),
      {
        stage: 'Review Kepala Divisi',
        decision:
          action === 'survey'
            ? 'Tugaskan Survei'
            : action === 'komite'
            ? 'Lanjut ke Komite'
            : 'Kembalikan Revisi',
        actorName: approverName,
        note,
        tone: action === 'revise' ? 'rose' : 'emerald'
      },
      action === 'survey'
        ? `Tugas survei ${activeCase.ticketNo} aktif di PWA Petugas Lapangan (login: petugas).`
        : action === 'komite'
        ? `Proposal ${activeCase.ticketNo} diteruskan ke Rapat Komite Seleksi (login: komite).`
        : `Proposal ${activeCase.ticketNo} dikembalikan ke Reviewer BI/BK.`
    );
    setKadivNote('');
  };

  // 4. Rapat Komite & Keputusan Seleksi
  const handleKomiteDecision = async () => {
    const amountNum = parseRupiahInput(approvedAmount) || activeCase.requestedAmount;
    const note =
      committeeNote.trim() ||
      `Berita Acara Keputusan Komite: ${decision} (${
        decision === 'Ditolak' ? 'Rp 0' : formatRupiahFull(amountNum)
      }).`;
    const nextStatus =
      decision === 'Ditolak'
        ? ('Ditolak' as const)
        : decision === 'Layak Bersyarat'
        ? ('Layak Bersyarat' as const)
        : ('Persetujuan Direksi' as const);

    await updateCaseWithHistory(
      (c, now) => ({
        ...c,
        stage: 4,
        status: nextStatus,
        committeeDecision: {
          decidedBy: approverName,
          decidedAt: now.label,
          decision,
          recommendedAmount: decision === 'Ditolak' ? 0 : amountNum,
          note
        },
        reviewerNote: note
      }),
      {
        stage: 'Keputusan Komite',
        decision,
        actorName: approverName,
        note,
        tone: decision === 'Ditolak' ? 'rose' : decision === 'Layak Bersyarat' ? 'amber' : 'emerald'
      },
      decision === 'Disetujui'
        ? `Keputusan Komite (Disetujui) diteruskan ke Persetujuan Akhir Direksi/Kewenangan.`
        : `Keputusan Komite: ${decision} telah dicatat.`
    );
  };

  // 5. Persetujuan Akhir Kewenangan (Direksi / Kadiv)
  const handleFinalAuthorityApproval = async (approveFinal: boolean) => {
    const finalDecision = approveFinal ? ('Disetujui' as const) : ('Ditolak' as const);
    const finalAmount = approveFinal
      ? parseRupiahInput(approvedAmount) ||
        activeCase.committeeDecision?.recommendedAmount ||
        activeCase.requestedAmount
      : 0;
    const score =
      activeCase.implementationReview?.score ??
      activeCase.fieldVerification?.feasibilityScore ??
      85;
    const criteriaScores = activeCase.implementationReview?.criteriaScores || [
      { label: 'Keselarasan Program, Wilayah & Kebutuhan', score },
      { label: 'Potensi Dampak, Sinergi & Inklusivitas', score },
      { label: 'Kelayakan Anggaran, Risiko & Kepatuhan', score }
    ];
    const note =
      committeeNote.trim() ||
      (approveFinal
        ? `Disetujui sesuai kewenangan sebesar ${formatRupiahFull(finalAmount)}. Lanjut ke SPK & Pencairan.`
        : 'Permohonan ditolak pada tahap persetujuan akhir.');

    await updateCaseWithHistory(
      (c, now) => ({
        ...c,
        stage: approveFinal ? 5 : 4,
        status: approveFinal ? 'Proses Pencairan & SPK' : 'Ditolak',
        assessment: {
          completenessOk: true,
          score,
          criteriaScores,
          decision: finalDecision,
          approvedAmount: finalAmount,
          approverName,
          decidedAt: now.label,
          committeeNote: note
        },
        reviewerNote: note
      }),
      {
        stage: 'Persetujuan Akhir',
        decision: finalDecision,
        actorName: approverName,
        note,
        tone: approveFinal ? 'emerald' : 'rose'
      },
      approveFinal
        ? `Persetujuan akhir disahkan! Bidang Implementasi kini dapat memproses SPK & Pencairan.`
        : `Permohonan ${activeCase.ticketNo} dinyatakan Ditolak.`
    );
    if (approveFinal) setTab('kontrak');
  };

  // 6a. Pemeriksaan Kelengkapan & Realisasi LPJ (Staf Bidang Implementasi)
  const handleImplementasiCheckLpj = async (action: 'verify' | 'revise') => {
    if (!activeCase.lpj) return;
    if (action === 'revise' && !lpjImplNote.trim()) {
      onError('Tuliskan catatan perbaikan yang diperlukan oleh Pemohon/Mitra.');
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const note =
      lpjImplNote.trim() ||
      (action === 'verify'
        ? `Kelengkapan dokumen (Kuitansi, LPJ, BAST, Dokumentasi) dan realisasi ${formatRupiahFull(
            activeCase.lpj.totalSpent
          )} dinyatakan sesuai.`
        : 'Dokumen atau realisasi LPJ perlu dilengkapi.');

    await updateCaseWithHistory(
      (c) =>
        !c.lpj
          ? c
          : {
              ...c,
              reviewerNote:
                action === 'verify'
                  ? `Staf Bidang Implementasi (${approverName}) menyatakan kelengkapan dan realisasi LPJ ${c.ticketNo} sesuai.`
                  : `LPJ ${c.ticketNo} dikembalikan ke Pemohon untuk revisi: ${note}`,
              lpj: {
                ...c.lpj,
                verificationStatus:
                  action === 'revise' ? 'Perlu Revisi' : 'Terkirim — Menunggu Pemeriksaan',
                implementationCheckedBy: action === 'verify' ? approverName : undefined,
                implementationCheckedAt: action === 'verify' ? today : undefined,
                implementationNote: note
              }
            },
      {
        stage: 'Pemeriksaan Kelengkapan LPJ',
        decision: action === 'verify' ? 'Kelengkapan & Realisasi Sesuai' : 'Minta Revisi LPJ',
        actorName: approverName,
        note,
        tone: action === 'verify' ? 'emerald' : 'rose'
      },
      action === 'verify'
        ? `Kelengkapan dan realisasi LPJ ${activeCase.ticketNo} telah diverifikasi.`
        : `Permintaan revisi LPJ ${activeCase.ticketNo} telah dikirim ke Pemohon.`
    );
  };

  // 6b. Review & Persetujuan Kewenangan LPJ (Kepala Bidang / Kepala Divisi)
  const handleKadivApproveLpj = async () => {
    if (!activeCase.lpj) return;
    const today = new Date().toISOString().slice(0, 10);
    const note =
      lpjKadivNote.trim() ||
      `Review dan persetujuan LPJ Akhir ${activeCase.ticketNo} disetujui sesuai kewenangan. Diteruskan ke BP / Tim Monev untuk pengukuran hasil & dampak program.`;

    await updateCaseWithHistory(
      (c) =>
        !c.lpj
          ? c
          : {
              ...c,
              reviewerNote: note,
              lpj: {
                ...c.lpj,
                kadivReviewedBy: approverName,
                kadivReviewedAt: today,
                kadivReviewNote: note
              }
            },
      {
        stage: 'Review & Persetujuan LPJ',
        decision: 'Disetujui Sesuai Kewenangan',
        actorName: approverName,
        note,
        tone: 'emerald'
      },
      `Persetujuan kewenangan LPJ ${activeCase.ticketNo} oleh Kepala Divisi tersimpan.`
    );
  };

  const isEvaluationPrereqsReady =
    Boolean(activeCase.lpj) &&
    activeCase.lpj?.verificationStatus !== 'Perlu Revisi' &&
    Boolean(activeCase.lpj?.implementationCheckedBy) &&
    Boolean(activeCase.evaluation?.fieldVerifiedBy) &&
    Boolean(activeCase.lpj?.kadivReviewedBy);

  // 6c. Dummy & Simpan Evaluasi Hasil & Dampak Program (BP / Tim Monev)
  const handleFillDummyEvaluation = () => {
    if (!isEvaluationPrereqsReady) return;
    setEvalKpiStatus('Tercapai');
    setEvalActual(
      `Target KPI (${activeProgram.targetKpi}) tercapai penuh: ${activeCase.beneficiaryCount.toLocaleString(
        'id-ID'
      )} penerima manfaat berpartisipasi aktif dan sarana program di ${activeCase.locationDetail} beroperasi sesuai tujuan.`
    );
    setEvalBenefits(
      `Meningkatkan kapasitas keterampilan warga sasaran, membuka akses fasilitas pembelajaran/usaha mandiri, serta memberikan dampak sosial-ekonomi berkelanjutan di ${activeCase.region}.`
    );
    setEvalChallenges(
      'Penyesuaian jadwal awal akibat faktor cuaca lapangan namun teratasi baik melalui koordinasi mitra dan tim PT Timah Tbk.'
    );
    setEvalLessons(
      'Skema pencairan berbasis termin disertai monitoring berkala dari petugas lapangan efektif menjaga ketepatan waktu, kualitas output, dan akuntabilitas anggaran.'
    );
  };

  const handleSaveEvaluation = async () => {
    if (!activeCase.lpj || activeCase.lpj.verificationStatus === 'Perlu Revisi') {
      onError('Laporan Akhir & LPJ Pemohon/Mitra harus tersedia sebelum evaluasi akhir.');
      return;
    }
    if (!activeCase.lpj.implementationCheckedBy) {
      onError('Staf Bidang Implementasi harus memverifikasi kelengkapan & realisasi LPJ terlebih dahulu.');
      return;
    }
    if (!activeCase.evaluation?.fieldVerifiedBy) {
      onError('Tim Lapangan harus memverifikasi kondisi dan output aktual terlebih dahulu.');
      return;
    }
    if (!activeCase.lpj.kadivReviewedBy) {
      onError('Kepala Bidang / Kepala Divisi harus menyetujui LPJ sesuai kewenangan terlebih dahulu.');
      return;
    }
    if (!evalActual.trim() || !evalLessons.trim()) {
      onError('Isi capaian aktual terhadap target/KPI dan catatan pembelajaran.');
      return;
    }
    await updateCaseWithHistory(
      (c, now) => ({
        ...c,
        stage: 6,
        status: 'Selesai',
        reviewerNote: `Evaluasi hasil & dampak selesai (${evalKpiStatus}). LPJ disahkan dan program dinyatakan Selesai.`,
        lpj: c.lpj ? { ...c.lpj, verificationStatus: 'Terverifikasi' } : c.lpj,
        evaluation: {
          ...c.evaluation,
          targetKpi:
            activeProgram.targetKpi || c.evaluation?.targetKpi || 'Sesuai target program',
          actualAchievement: evalActual.trim(),
          kpiStatus: evalKpiStatus,
          benefitsSummary:
            evalBenefits.trim() || 'Manfaat program telah dirasakan penerima manfaat.',
          challengesSummary: evalChallenges.trim() || 'Tidak ada kendala besar.',
          lessonsLearned: evalLessons.trim(),
          evaluatedBy: approverName,
          evaluatedAt: now.label
        }
      }),
      {
        stage: 'Evaluasi & Penutupan (BP / Monev)',
        decision: `Selesai (${evalKpiStatus})`,
        actorName: approverName,
        note: evalActual.trim(),
        tone: 'emerald'
      },
      `Evaluasi & LPJ ${activeCase.ticketNo} disahkan. Status program kini Selesai.`
    );
  };

  const effectiveStatus = getEffectiveCaseStatus(activeCase);
  const isAdminStage =
    activeCase.status === 'Pengajuan Masuk' ||
    activeCase.status === 'Pemeriksaan Administrasi' ||
    activeCase.status === 'Pemeriksaan Berkas' ||
    activeCase.status === 'Perlu Dilengkapi' ||
    activeCase.status === 'Verifikasi & Survei';
  const isScoringStage =
    activeCase.status === 'Scoring Proposal' || activeCase.status === 'Penilaian Implementasi';
  const isKadivStage = activeCase.status === 'Review Kepala Divisi';
  const isSurveyStage = activeCase.status === 'Survei Lapangan';
  const isKomiteStage =
    activeCase.status === 'Keputusan Komite' || activeCase.status === 'Layak Bersyarat';
  const isDireksiStage =
    activeCase.status === 'Persetujuan Direksi' || activeCase.status === 'Menunggu Persetujuan';

  const historyItems = [...(activeCase.history || [])].sort(
    (a, b) =>
      (b.timestampMs || parseTimestampMs(b.actedAt)) -
      (a.timestampMs || parseTimestampMs(a.actedAt))
  );

  const toneClass: Record<PpmProgramApprovalLog['tone'], string> = {
    emerald: 'border-emerald-200 bg-emerald-50/80',
    rose: 'border-rose-200 bg-rose-50/80',
    amber: 'border-amber-200 bg-amber-50/80',
    slate: 'border-slate-200 bg-white'
  };

  return (
    <PlanningFormModal
      open={true}
      title={`Detail Proposal · ${activeCase.ticketNo}`}
      maxWidthClass="max-w-[95vw] xl:max-w-[1480px] h-[90vh]"
      bodyClassName="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden text-sm"
      onClose={onClose}
      headerExtra={<StatusBadge value={effectiveStatus} />}
      stickySubheader={
        <>
          {feedback && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-sm ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-slate-500">
                {activeCase.partnerName} · {activeCase.region} · Diajukan{' '}
                <strong>{formatRupiahFull(activeCase.requestedAmount)}</strong> (
                {activeCase.beneficiaryCount.toLocaleString('id-ID')} penerima)
              </div>
              <h2 className="mt-0.5 text-xl font-bold text-slate-950">{activeCase.title}</h2>
            </div>
          </div>

          {/* PANEL AKSI & APPROVAL SESUAI ROLE (FIXED DI ATAS TAB) */}
          {isAdminStage && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="font-semibold text-slate-950">
                Tahap 1 — Verifikasi Administrasi & Screening (Bidang Implementasi)
              </div>
              {canManageImplementation ? (
                <>
                  <div className="flex flex-wrap gap-4 text-slate-800">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={chkAdminComplete}
                        onChange={(e) => setChkAdminComplete(e.target.checked)}
                        className="w-4 h-4"
                      />
                      <span>Kelengkapan berkas</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={chkIdentityValid}
                        onChange={(e) => setChkIdentityValid(e.target.checked)}
                        className="w-4 h-4"
                      />
                      <span>Identitas & rekam jejak/blacklist aman</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={chkNoDuplication}
                        onChange={(e) => setChkNoDuplication(e.target.checked)}
                        className="w-4 h-4"
                      />
                      <span>Lolos cek deduplikasi</span>
                    </label>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={adminCheckNote}
                      onChange={(e) => setAdminCheckNote(e.target.value)}
                      placeholder="Catatan screening administrasi (wajib diisi jika menolak)"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2"
                    />
                    <div className="flex flex-wrap gap-2 flex-shrink-0">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleRejectAtAdmin}
                        className="px-3.5 py-2 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 font-semibold cursor-pointer"
                      >
                        Tolak
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('berkas')}
                        className="px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 font-semibold cursor-pointer"
                      >
                        Minta Perbaikan Berkas
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handlePassAdminCheck}
                        className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer"
                      >
                        Lolos Admin → Scoring
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-slate-600">
                  Menunggu Verifikasi Administrasi oleh Bidang Implementasi (
                  <code>implementasi</code>).
                </p>
              )}
            </div>
          )}

          {isScoringStage && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="font-semibold text-slate-950">
                Tahap 2 — Penilaian Proposal / Scoring Rubrik (Reviewer BI/BK)
              </div>
              {canScoreReviewer ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <div>
                      <span className="block text-slate-600 mb-1">Keselarasan (0–100)</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={scoreNeed}
                        onChange={(e) => setScoreNeed(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                      />
                    </div>
                    <div>
                      <span className="block text-slate-600 mb-1">Dampak & Sinergi (0–100)</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={scoreLoc}
                        onChange={(e) => setScoreLoc(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                      />
                    </div>
                    <div>
                      <span className="block text-slate-600 mb-1">Anggaran & Risiko (0–100)</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={scoreBenefit}
                        onChange={(e) => setScoreBenefit(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                      />
                    </div>
                    <div>
                      <span className="block text-slate-600 mb-1">Rekomendasi Pagu (Rp)</span>
                      <RupiahInput
                        value={recommendedAmount}
                        onValueChange={setRecommendedAmount}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={reviewerNoteInput}
                      onChange={(e) => setReviewerNoteInput(e.target.value)}
                      placeholder="Catatan penilaian reviewer"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2"
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSubmitScoring}
                      className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer flex-shrink-0"
                    >
                      Simpan Skor → Review Kadiv
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-slate-600">
                  Menunggu Penilaian / Scoring oleh Reviewer BI/BK (<code>reviewer</code>).
                </p>
              )}
            </div>
          )}

          {isKadivStage && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="font-semibold text-slate-950">
                Tahap 3 — Review Kepala Divisi & Rekap Skor
              </div>
              {canKadivReview ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={kadivNote}
                    onChange={(e) => setKadivNote(e.target.value)}
                    placeholder="Catatan Kepala Divisi (wajib jika kembalikan ke Reviewer)"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2"
                  />
                  <div className="flex flex-wrap gap-2 flex-shrink-0">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleKadivDecision('revise')}
                      className="px-3.5 py-2 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 font-semibold cursor-pointer"
                    >
                      Kembalikan Reviewer
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleKadivDecision('komite')}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold cursor-pointer"
                    >
                      Langsung → Komite
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleKadivDecision('survey')}
                      className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer"
                    >
                      Tugaskan Survei Lapangan
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-slate-600">
                  Menunggu review Kepala Divisi (<code>kadiv</code>).
                </p>
              )}
            </div>
          )}

          {isSurveyStage && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-950 font-medium">
              Menunggu Survei Lapangan & Berita Acara Survei (BA Survey) dari Petugas Lapangan di
              PWA (<code>petugas</code>). Setelah BA Survey dikirim, proposal otomatis masuk tahap
              Keputusan Komite.
            </div>
          )}

          {isKomiteStage && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="font-semibold text-slate-950">
                Tahap 5 — Rapat Komite & Keputusan Seleksi
              </div>
              {canKomiteDecide ? (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <select
                    value={decision}
                    onChange={(e) =>
                      setDecision(e.target.value as 'Disetujui' | 'Layak Bersyarat' | 'Ditolak')
                    }
                    className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="Disetujui">Disetujui</option>
                    <option value="Layak Bersyarat">Layak Bersyarat</option>
                    <option value="Ditolak">Ditolak</option>
                  </select>
                  <div className="sm:col-span-3">
                    <RupiahInput
                      value={approvedAmount}
                      onValueChange={setApprovedAmount}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <input
                    type="text"
                    value={committeeNote}
                    onChange={(e) => setCommitteeNote(e.target.value)}
                    placeholder="Catatan / Berita Acara Keputusan Komite"
                    className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-3 py-2"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleKomiteDecision}
                    className="sm:col-span-2 px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer"
                  >
                    Putuskan
                  </button>
                </div>
              ) : (
                <p className="text-slate-600">
                  Menunggu Rapat & Keputusan Komite Seleksi (<code>komite</code>).
                </p>
              )}
            </div>
          )}

          {isDireksiStage && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="font-semibold text-slate-950">
                Tahap 6 — Persetujuan Akhir Sesuai Matriks Kewenangan (Direksi / Kadiv)
              </div>
              {canDireksiApprove ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="sm:w-48 flex-shrink-0">
                    <RupiahInput
                      value={approvedAmount}
                      onValueChange={setApprovedAmount}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <input
                    type="text"
                    value={committeeNote}
                    onChange={(e) => setCommitteeNote(e.target.value)}
                    placeholder="Catatan persetujuan akhir Direksi / Kadiv"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2"
                  />
                  <div className="flex flex-wrap gap-2 flex-shrink-0">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleFinalAuthorityApproval(false)}
                      className="px-3.5 py-2 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 font-semibold cursor-pointer"
                    >
                      Tolak
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleFinalAuthorityApproval(true)}
                      className="px-4 py-2 rounded-lg bg-emerald-800 text-white font-semibold cursor-pointer"
                    >
                      Setujui → SPK & Pencairan
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-slate-600">
                  Menunggu Persetujuan Akhir Direksi / Kepala Divisi (<code>direksi</code> /{' '}
                  <code>kadiv</code>).
                </p>
              )}
            </div>
          )}

          {activeCase.stage >= 5 && activeCase.status !== 'Ditolak' && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-emerald-950">
              <span className="font-medium">
                Status Pelaksanaan: <strong>{effectiveStatus}</strong>
                {activeCase.assessment?.approvedAmount
                  ? ` · Pagu Disetujui ${formatRupiahFull(activeCase.assessment.approvedAmount)}`
                  : ''}
              </span>
              {tab !== 'kontrak' && tab !== 'progres_lpj' && (
                <button
                  type="button"
                  onClick={() => setTab('kontrak')}
                  className="px-3 py-1 rounded-lg bg-emerald-900 text-white font-semibold cursor-pointer"
                >
                  Buka Tab Kontrak &amp; Pencairan
                </button>
              )}
            </div>
          )}

          {/* 5 TAB BERSIH */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(
              [
                { id: 'proposal', label: 'Proposal' },
                {
                  id: 'berkas',
                  label: `Berkas & Syarat (${activeCase.documents.length + activeCase.requirements.length})`
                },
                { id: 'penilaian', label: 'Penilaian & Survei' },
                { id: 'kontrak', label: 'Kontrak' },
                { id: 'progres_lpj', label: 'Progres & LPJ' }
              ] as const
            ).map((t) => {
              const active = tab === t.id;
              const hasDisbursed = Boolean(
                activeCase.agreement?.tranches.some((tr) => tr.status === 'Dicairkan')
              );
              const waitingDireksiSign =
                activeCase.stage === 5 &&
                activeCase.agreement &&
                !hasDisbursed &&
                !activeCase.agreement.direksiSign
                  ? 1
                  : 0;
              const waitingTrancheVerif =
                activeCase.agreement?.tranches.filter((tr) => tr.status === 'Menunggu Verifikasi')
                  .length || 0;
              const pendingProgressCount = activeCase.progressReports.filter(
                (pr) => !pr.reviewStatus || pr.reviewStatus === 'Menunggu Persetujuan'
              ).length;
              const pendingMonitoringCount = activeCase.monitoringVisits.filter(
                (mv) => !mv.reviewStatus || mv.reviewStatus === 'Menunggu Persetujuan'
              ).length;
              const pendingLpjCount = activeCase.status === 'Evaluasi & LPJ' ? 1 : 0;

              const tabNotifCount =
                t.id === 'kontrak'
                  ? waitingDireksiSign + waitingTrancheVerif
                  : t.id === 'progres_lpj'
                  ? pendingProgressCount + pendingMonitoringCount + pendingLpjCount
                  : 0;

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0B1F33] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <span>{t.label}</span>
                  {tabNotifCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-xs font-bold leading-none ${
                        active ? 'bg-amber-400 text-slate-950' : 'bg-amber-500 text-slate-950'
                      }`}
                    >
                      {tabNotifCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      }
    >
      {/* SISI KIRI (80%): KONTEN TAB — SCROLL TERPISAH */}
      <div className="lg:w-4/5 flex-1 min-h-0 overflow-y-auto p-6 space-y-5 min-w-0">
        {tab === 'proposal' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-4">
              <div>
                <span className="text-slate-500 block">Mitra / Pemohon</span>
                <span className="font-semibold text-slate-950">{activeCase.partnerName}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Lokasi Kegiatan</span>
                <span className="font-medium text-slate-900">
                  {activeCase.locationDetail}, {activeCase.region}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Dana Diajukan</span>
                <span className="font-bold text-slate-950">
                  {formatRupiahFull(activeCase.requestedAmount)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Target Penerima</span>
                <span className="font-semibold text-slate-950">
                  {activeCase.beneficiaryCount.toLocaleString('id-ID')} orang
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="font-semibold text-slate-950">Ringkasan Rencana Kegiatan</div>
              <p className="text-slate-700 leading-relaxed">{activeCase.summary}</p>
            </div>

            {activeCase.proposalDetail && (
              <div className="rounded-xl border border-slate-200 bg-[#FAFAF8] p-4 space-y-3">
                <div className="font-semibold text-slate-950">
                  Profil & Detail Proposal ({activeCase.proposalDetail.applicantType})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-slate-700">
                  <div>
                    <strong className="text-slate-900">Penanggung Jawab:</strong>{' '}
                    {activeCase.proposalDetail.identity.picName} (
                    {activeCase.proposalDetail.identity.contact})
                  </div>
                  <div>
                    <strong className="text-slate-900">Legalitas:</strong>{' '}
                    {activeCase.proposalDetail.identity.legalityNumber || '-'}
                  </div>
                  <div>
                    <strong className="text-slate-900">Pengalaman:</strong>{' '}
                    {activeCase.proposalDetail.organizationProfile.experienceYears || '-'}
                  </div>
                  <div>
                    <strong className="text-slate-900">Kontribusi Mandiri:</strong>{' '}
                    {activeCase.proposalDetail.budgetPlan.selfContribution
                      ? formatRupiahFull(activeCase.proposalDetail.budgetPlan.selfContribution)
                      : 'Rp 0'}
                  </div>
                  <div className="md:col-span-2">
                    <strong className="text-slate-900">Latar Belakang Masalah:</strong>{' '}
                    {activeCase.proposalDetail.activityPlan.problemStatement}
                  </div>
                  <div className="md:col-span-2">
                    <strong className="text-slate-900">Tujuan & Output:</strong>{' '}
                    {activeCase.proposalDetail.activityPlan.objective} ·{' '}
                    {activeCase.proposalDetail.targetAndBenefit.outputOutcome}
                  </div>
                  <div className="md:col-span-2">
                    <strong className="text-slate-900">Rincian Penggunaan Dana:</strong>{' '}
                    {activeCase.proposalDetail.budgetPlan.costBreakdown}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'berkas' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="font-semibold text-slate-950">
                Dokumen Proposal Pemohon ({activeCase.documents.length})
              </div>
              {activeCase.documents.length === 0 ? (
                <p className="text-slate-500">Belum ada dokumen terunggah.</p>
              ) : (
                <div className="space-y-2">
                  {activeCase.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5"
                    >
                      <div className="inline-flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-slate-600 flex-shrink-0" />
                        <span className="font-medium text-slate-900 truncate">{doc.fileName}</span>
                        <span className="text-slate-500 flex-shrink-0">({doc.sizeLabel})</span>
                      </div>
                      {doc.url && (
                        <a
                          href={doc.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sky-700 hover:underline font-semibold flex-shrink-0"
                        >
                          Buka
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="font-semibold text-slate-950">
                Permintaan Kelengkapan Berkas ({activeCase.requirements.length})
              </div>
              {activeCase.requirements.length === 0 ? (
                <p className="text-slate-500">Tidak ada permintaan berkas tambahan.</p>
              ) : (
                <div className="space-y-2">
                  {activeCase.requirements.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">{req.name}</div>
                        <div className="text-slate-600">{req.instruction}</div>
                        {req.fileName && (
                          <div className="text-emerald-800 font-medium mt-0.5">
                            Terunggah: {req.fileName}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge value={req.status} />
                        {canManageImplementation && req.status !== 'Lengkap' && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleMarkReqComplete(req.id)}
                            className="px-3 py-1 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer"
                          >
                            Tandai Lengkap
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {canManageImplementation && isAdminStage && (
                <div className="border-t border-slate-200 pt-3 space-y-2">
                  <div className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <FilePlus2 className="w-4 h-4" />
                    <span>Minta Kelengkapan Berkas ke Pemohon</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newReqName}
                      onChange={(e) => setNewReqName(e.target.value)}
                      placeholder="Nama dokumen yang diminta *"
                      className="rounded-lg border border-slate-300 px-3 py-2"
                    />
                    <input
                      type="text"
                      value={newReqInstruction}
                      onChange={(e) => setNewReqInstruction(e.target.value)}
                      placeholder="Instruksi singkat untuk pemohon"
                      className="rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleAddRequirement}
                      className="px-4 py-2 rounded-lg bg-amber-900 text-white font-semibold cursor-pointer"
                    >
                      Kirim Permintaan Berkas
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'penilaian' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="font-semibold text-slate-950">Hasil Screening Administrasi</div>
                {activeCase.adminCheck ? (
                  <div className="space-y-1 text-slate-700">
                    <div>
                      Pemeriksa: <strong>{activeCase.adminCheck.checkedBy}</strong> (
                      {activeCase.adminCheck.checkedAt})
                    </div>
                    <p>{activeCase.adminCheck.note}</p>
                  </div>
                ) : (
                  <p className="text-slate-500">Belum diperiksa.</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="font-semibold text-slate-950">Hasil Scoring Reviewer BI/BK</div>
                {activeCase.implementationReview ? (
                  <div className="space-y-1.5 text-slate-700">
                    <div className="font-bold text-slate-950">
                      Skor Akhir: {activeCase.implementationReview.score} / 100 · Rekomendasi{' '}
                      {formatRupiahFull(activeCase.implementationReview.recommendedAmount)}
                    </div>
                    {activeCase.implementationReview.criteriaScores.map((cs) => (
                      <div key={cs.label} className="flex justify-between">
                        <span>{cs.label}</span>
                        <strong>{cs.score}</strong>
                      </div>
                    ))}
                    <p className="pt-1 border-t border-slate-200">
                      {activeCase.implementationReview.note}
                    </p>
                  </div>
                ) : (
                  <p className="text-slate-500">Belum dinilai oleh Reviewer.</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="font-semibold text-slate-950 inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4" />
                <span>Hasil Survei Lapangan & BA Survey</span>
              </div>
              {activeCase.fieldVerification ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-slate-700">
                  <div>
                    <strong>Petugas:</strong> {activeCase.fieldVerification.officerName} (
                    {activeCase.fieldVerification.verifiedAt})
                  </div>
                  <div>
                    <strong>No. BA Survey:</strong>{' '}
                    {activeCase.fieldVerification.baSurveyNo || '-'}
                  </div>
                  <div>
                    <strong>Rekomendasi:</strong>{' '}
                    <strong>{activeCase.fieldVerification.recommendation}</strong> (Skor{' '}
                    {activeCase.fieldVerification.feasibilityScore}/100)
                  </div>
                  <div>
                    <strong>Geotag:</strong> {activeCase.fieldVerification.surveyGeotag || '-'}
                  </div>
                  {activeCase.fieldVerification.intervieweeName && (
                    <div className="md:col-span-2">
                      <strong>Wawancara:</strong> {activeCase.fieldVerification.intervieweeName} (
                      {activeCase.fieldVerification.intervieweeRole}) —{' '}
                      {activeCase.fieldVerification.interviewSummary}
                    </div>
                  )}
                  <div className="md:col-span-2">
                    <strong>Temuan Lapangan:</strong> {activeCase.fieldVerification.findings}
                  </div>
                </div>
              ) : (
                <p className="text-slate-500">Belum ada hasil survei lapangan.</p>
              )}
            </div>
          </div>
        )}

        {tab === 'kontrak' && (
          <div className="space-y-5">
            {activeCase.stage < 5 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-slate-600">
                Tahap Perjanjian SPK/MoU dan Pencairan Termin aktif setelah proposal mendapatkan{' '}
                <strong>Persetujuan Akhir</strong>.
              </div>
            ) : (
              <AdminPpmAgreementPanel
                targetCase={activeCase}
                actorName={approverName}
                userRole={userRole}
                saving={saving}
                onUpdateCase={async (updater, okMessage) => {
                  const now = nowDateTime();
                  await onPersistFlow(
                    (latest) => ({
                      ...latest,
                      cases: latest.cases.map((c) => {
                        if (c.id !== activeCase.id) return c;
                        const nextCase = updater(c);
                        return {
                          ...nextCase,
                          history: [
                            ...(nextCase.history || []),
                            {
                              id: `chist-${now.ms}`,
                              stage: 'Perjanjian & Pencairan',
                              decision: getEffectiveCaseStatus(nextCase),
                              actorName: approverName,
                              note: okMessage,
                              actedAt: now.label,
                              timestampMs: now.ms,
                              tone: 'emerald' as const
                            }
                          ]
                        };
                      })
                    }),
                    okMessage
                  );
                }}
              />
            )}
          </div>
        )}

        {tab === 'progres_lpj' && (
          <div className="space-y-5">
            {activeCase.stage < 5 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-slate-600">
                Laporan Progres dan LPJ aktif setelah proposal mendapatkan{' '}
                <strong>Persetujuan Akhir</strong> dan perjanjian kerja sama berjalan.
              </div>
            ) : (
              (() => {
                const tranchesList =
                  activeCase.agreement?.tranches && activeCase.agreement.tranches.length > 0
                    ? activeCase.agreement.tranches
                    : [
                        {
                          id: 'default-term-1',
                          termNumber: 1,
                          label: 'Termin 1',
                          percentage: 100,
                          amount:
                            activeCase.assessment?.approvedAmount || activeCase.requestedAmount,
                          milestoneCondition: 'Pelaksanaan kegiatan sesuai perjanjian.',
                          status: 'Dicairkan' as const
                        }
                      ];
                const hasLpjTab = activeCase.stage >= 6 || Boolean(activeCase.lpj);
                const resolvedTerm: number | 'lpj' =
                  selectedReportTerm === 'lpj' && hasLpjTab
                    ? 'lpj'
                    : tranchesList.some((tr) => tr.termNumber === selectedReportTerm)
                    ? selectedReportTerm
                    : tranchesList[0].termNumber;

                const activeTranche =
                  resolvedTerm === 'lpj'
                    ? null
                    : tranchesList.find((tr) => tr.termNumber === resolvedTerm) || tranchesList[0];

                const termProgressReports =
                  resolvedTerm === 'lpj'
                    ? []
                    : activeCase.progressReports.filter(
                        (pr) => (pr.termNumber ?? 1) === resolvedTerm
                      );
                const termMonitoringVisits =
                  resolvedTerm === 'lpj'
                    ? []
                    : activeCase.monitoringVisits.filter(
                        (mv) => (mv.termNumber ?? 1) === resolvedTerm
                      );

                return (
                  <div className="space-y-4">
                    {/* Tab per Termin (+ LPJ Akhir jika sudah tahap 6) */}
                    <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                      {tranchesList.map((tr) => {
                        const isActiveTerm = resolvedTerm === tr.termNumber;
                        const progForTerm = activeCase.progressReports.filter(
                          (pr) => (pr.termNumber ?? 1) === tr.termNumber
                        );
                        const monForTerm = activeCase.monitoringVisits.filter(
                          (mv) => (mv.termNumber ?? 1) === tr.termNumber
                        );
                        const totalCount = progForTerm.length + monForTerm.length;
                        const pendingCount =
                          progForTerm.filter(
                            (pr) => !pr.reviewStatus || pr.reviewStatus === 'Menunggu Persetujuan'
                          ).length +
                          monForTerm.filter(
                            (mv) => !mv.reviewStatus || mv.reviewStatus === 'Menunggu Persetujuan'
                          ).length;

                        return (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={() => setSelectedReportTerm(tr.termNumber)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-semibold border transition-colors cursor-pointer ${
                              isActiveTerm
                                ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <span>Termin {tr.termNumber}</span>
                            {pendingCount > 0 ? (
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-xs font-bold leading-none ${
                                  isActiveTerm
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'bg-amber-500 text-slate-950'
                                }`}
                              >
                                {pendingCount}
                              </span>
                            ) : (
                              <span
                                className={`text-xs ${
                                  isActiveTerm ? 'text-slate-300' : 'text-slate-500'
                                }`}
                              >
                                ({totalCount})
                              </span>
                            )}
                          </button>
                        );
                      })}

                      {hasLpjTab && (
                        <button
                          type="button"
                          onClick={() => setSelectedReportTerm('lpj')}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-semibold border transition-colors cursor-pointer ${
                            resolvedTerm === 'lpj'
                              ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span>LPJ Akhir &amp; Evaluasi</span>
                          {activeCase.status === 'Evaluasi & LPJ' && (
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-xs font-bold leading-none ${
                                resolvedTerm === 'lpj'
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-amber-500 text-slate-950'
                              }`}
                            >
                              1
                            </span>
                          )}
                        </button>
                      )}
                    </div>

                    {resolvedTerm !== 'lpj' && activeTranche ? (
                      <>
                        {/* Info Termin Dipilih */}
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                          <div>
                            <span className="font-semibold text-slate-950">
                              {formatTrancheLabel(
                                activeTranche.label,
                                activeTranche.termNumber,
                                tranchesList.length
                              )}
                            </span>{' '}
                            <span className="text-slate-600">
                              · {formatRupiahFull(activeTranche.amount)} ({activeTranche.percentage}
                              %)
                            </span>
                          </div>
                          <StatusBadge value={activeTranche.status} />
                        </div>

                        {/* 1. Laporan Pemohon untuk Termin Ini */}
                        {termProgressReports.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-slate-600">
                            Pemohon belum mengirimkan laporan progres untuk{' '}
                            <strong>Termin {activeTranche.termNumber}</strong>.
                          </div>
                        ) : (
                          <div className="border border-slate-200 rounded-xl p-5 space-y-3 text-sm">
                            <div className="font-bold text-slate-950">
                              Laporan Progres Pemohon — Termin {activeTranche.termNumber} (
                              {termProgressReports.length})
                            </div>
                            <div className="space-y-3">
                              {termProgressReports.map((pr) => {
                        const reviewStatus = pr.reviewStatus || 'Menunggu Persetujuan';
                        return (
                          <div
                            key={pr.id}
                            className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-slate-950">
                                  {pr.termLabel || pr.reportPeriod || pr.reportedAt} ({pr.reportedAt})
                                </span>
                                <StatusBadge value={reviewStatus} />
                              </div>
                              <span className="text-slate-700 font-medium">
                                Progres <strong>{pr.percent}%</strong> · Realisasi{' '}
                                <strong>{formatRupiahFull(pr.spentAmount)}</strong>
                              </span>
                            </div>
                            <p className="text-slate-700">{pr.activitySummary}</p>
                            {pr.beneficiaryAttended && (
                              <div className="text-slate-600">
                                <strong>Penerima hadir:</strong> {pr.beneficiaryAttended}
                              </div>
                            )}
                            <div className="flex flex-wrap gap-3 pt-1">
                              {pr.evidenceFileName && (
                                <a
                                  href={pr.evidenceUrl || '#'}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-sky-800 font-medium hover:underline"
                                >
                                  Foto: {pr.evidenceFileName}
                                </a>
                              )}
                              {pr.attendanceFileName && (
                                <a
                                  href={pr.attendanceUrl || '#'}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-sky-800 font-medium hover:underline"
                                >
                                  Daftar Hadir: {pr.attendanceFileName}
                                </a>
                              )}
                              {pr.transactionProofFileName && (
                                <a
                                  href={pr.transactionProofUrl || '#'}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-sky-800 font-medium hover:underline"
                                >
                                  Bukti Transaksi: {pr.transactionProofFileName}
                                </a>
                              )}
                              {pr.supportDocFileName && (
                                <a
                                  href={pr.supportDocUrl || '#'}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-sky-800 font-medium hover:underline"
                                >
                                  Dokumen Pendukung: {pr.supportDocFileName}
                                </a>
                              )}
                            </div>

                            {pr.reviewedAt && (
                              <div className="text-xs text-slate-600 pt-1">
                                Diperiksa oleh <strong>{pr.reviewedBy}</strong> ({pr.reviewedAt})
                                {pr.reviewNote ? ` · ${pr.reviewNote}` : ''}
                              </div>
                            )}

                            {canManageImplementation && reviewStatus !== 'Disetujui' && (
                              <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  value={progressReviewNotes[pr.id] || ''}
                                  onChange={(e) =>
                                    setProgressReviewNotes((prev) => ({
                                      ...prev,
                                      [pr.id]: e.target.value
                                    }))
                                  }
                                  placeholder="Catatan persetujuan / revisi laporan (opsional)"
                                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                                />
                                <div className="flex items-center gap-2 flex-shrink-0">
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => {
                                      const note = (progressReviewNotes[pr.id] || '').trim();
                                      if (!note) {
                                        onError(
                                          'Isi catatan revisi untuk pemohon terlebih dahulu.'
                                        );
                                        return;
                                      }
                                      const today = new Date().toISOString().slice(0, 10);
                                      void updateCaseWithHistory(
                                        (c) => ({
                                          ...c,
                                          progressReports: c.progressReports.map((item) =>
                                            item.id === pr.id
                                              ? {
                                                  ...item,
                                                  reviewStatus: 'Perlu Revisi' as const,
                                                  reviewedBy: approverName,
                                                  reviewedAt: today,
                                                  reviewNote: note
                                                }
                                              : item
                                          ),
                                          reviewerNote: `Laporan ${pr.termLabel || 'progres'} perlu revisi dari Pemohon: ${note}`
                                        }),
                                        {
                                          stage: 'Verifikasi Laporan Progres',
                                          decision: 'Perlu Revisi',
                                          actorName: approverName,
                                          note,
                                          tone: 'amber'
                                        },
                                        `Permintaan revisi laporan ${pr.termLabel || 'progres'} dikirim ke Pemohon.`
                                      );
                                    }}
                                    className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold cursor-pointer"
                                  >
                                    Minta Revisi
                                  </button>
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => {
                                      const note =
                                        (progressReviewNotes[pr.id] || '').trim() ||
                                        `Laporan pertanggungjawaban ${pr.termLabel || 'progres'} disetujui. Pemohon dapat mengajukan verifikasi termin berikutnya atau laporan akhir.`;
                                      const today = new Date().toISOString().slice(0, 10);
                                      void updateCaseWithHistory(
                                        (c) => ({
                                          ...c,
                                          progressReports: c.progressReports.map((item) =>
                                            item.id === pr.id
                                              ? {
                                                  ...item,
                                                  reviewStatus: 'Disetujui' as const,
                                                  reviewedBy: approverName,
                                                  reviewedAt: today,
                                                  reviewNote: note
                                                }
                                              : item
                                          ),
                                          reviewerNote: note
                                        }),
                                        {
                                          stage: 'Verifikasi Laporan Progres',
                                          decision: 'Laporan Disetujui',
                                          actorName: approverName,
                                          note,
                                          tone: 'emerald'
                                        },
                                        `Laporan ${pr.termLabel || 'progres'} berhasil disetujui.`
                                      );
                                    }}
                                    className="px-3.5 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white font-semibold cursor-pointer"
                                  >
                                    Setujui Laporan
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                        {/* 2. Laporan Monitoring Petugas Lapangan untuk Termin Ini */}
                        {termMonitoringVisits.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-slate-600">
                            Petugas Lapangan belum mengirimkan laporan monitoring untuk{' '}
                            <strong>Termin {activeTranche.termNumber}</strong>.
                          </div>
                        ) : (
                          <div className="border border-slate-200 rounded-xl p-5 space-y-3 text-sm">
                            <div className="font-bold text-slate-950">
                              Laporan Monitoring Petugas Lapangan — Termin {activeTranche.termNumber}{' '}
                              ({termMonitoringVisits.length})
                            </div>
                            <div className="space-y-3">
                              {termMonitoringVisits.map((mv) => {
                        const reviewStatus = mv.reviewStatus || 'Menunggu Persetujuan';
                        return (
                          <div
                            key={mv.id}
                            className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-slate-950">
                                  {mv.baMonitoringNo || mv.visitedAt} · {mv.officerName}
                                </span>
                                {mv.termLabel && (
                                  <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-900 text-xs font-semibold">
                                    {mv.termLabel}
                                  </span>
                                )}
                                <StatusBadge value={reviewStatus} />
                              </div>
                              <span className="text-slate-700 font-medium">
                                Fisik <strong>{mv.physicalPercent}%</strong> (
                                {mv.reportAlignment || 'Sesuai'}) · Serapan{' '}
                                <strong>{formatRupiahFull(mv.budgetUsedEstimate)}</strong>
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs text-slate-600">
                              <div>
                                <strong>Jenis &amp; Waktu:</strong>{' '}
                                {mv.visitType || 'Monitoring Rutin'} ({mv.visitTimestamp || mv.visitedAt})
                              </div>
                              <div>
                                <strong>Checklist Lapangan:</strong>{' '}
                                {mv.checklistPassed?.length ?? 0} / {mv.checklistTotal ?? 8} sesuai
                              </div>
                              <div>
                                <strong>Penerima Ditemui:</strong>{' '}
                                {(mv.beneficiariesMet ?? 0).toLocaleString('id-ID')} orang · GPS:{' '}
                                {mv.gpsLocation || '-'}
                              </div>
                            </div>

                            <p className="text-slate-700">{mv.fieldCondition}</p>
                            {mv.interviewNote && (
                              <div className="text-slate-600">
                                <strong>Wawancara:</strong> {mv.interviewNote}
                              </div>
                            )}
                            {mv.findings && (
                              <div className="text-slate-600">
                                <strong>Temuan ({mv.findingPriority || 'Rendah'}):</strong>{' '}
                                {mv.findings}
                              </div>
                            )}
                            {mv.recommendation && (
                              <div className="text-slate-600">
                                <strong>Rekomendasi:</strong> {mv.recommendation}
                                {mv.actionRequired ? ` — ${mv.actionRequired}` : ''}
                              </div>
                            )}

                            <div className="flex flex-wrap gap-3 pt-1 text-xs">
                              {mv.photoFileName && (
                                <a
                                  href={mv.photoUrl || '#'}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-sky-800 font-medium hover:underline"
                                >
                                  Foto Lokasi: {mv.photoFileName}
                                </a>
                              )}
                              {mv.activityPhotoFileName && (
                                <a
                                  href={mv.activityPhotoUrl || '#'}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-sky-800 font-medium hover:underline"
                                >
                                  Foto Kegiatan: {mv.activityPhotoFileName}
                                </a>
                              )}
                              {mv.beneficiaryPhotoFileName && (
                                <a
                                  href={mv.beneficiaryPhotoUrl || '#'}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-sky-800 font-medium hover:underline"
                                >
                                  Foto Penerima: {mv.beneficiaryPhotoFileName}
                                </a>
                              )}
                              {mv.officerDigitalSign && (
                                <span className="text-emerald-800 font-medium">
                                  Tanda Tangan: <code>{mv.officerDigitalSign}</code>
                                  {mv.counterpartDigitalSign ? ` / ${mv.counterpartDigitalSign}` : ''}
                                </span>
                              )}
                            </div>

                            {mv.reviewedAt && (
                              <div className="text-xs text-slate-600 pt-1">
                                Diperiksa oleh <strong>{mv.reviewedBy}</strong> ({mv.reviewedAt})
                                {mv.reviewNote ? ` · ${mv.reviewNote}` : ''}
                              </div>
                            )}

                            {canManageImplementation && reviewStatus !== 'Disetujui' && (
                              <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  value={progressReviewNotes[mv.id] || ''}
                                  onChange={(e) =>
                                    setProgressReviewNotes((prev) => ({
                                      ...prev,
                                      [mv.id]: e.target.value
                                    }))
                                  }
                                  placeholder="Catatan persetujuan / tindak lanjut monitoring (opsional)"
                                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                                />
                                <div className="flex items-center gap-2 flex-shrink-0">
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => {
                                      const note = (progressReviewNotes[mv.id] || '').trim();
                                      if (!note) {
                                        onError(
                                          'Isi catatan revisi/klarifikasi untuk petugas lapangan.'
                                        );
                                        return;
                                      }
                                      const today = new Date().toISOString().slice(0, 10);
                                      void updateCaseWithHistory(
                                        (c) => ({
                                          ...c,
                                          monitoringVisits: c.monitoringVisits.map((item) =>
                                            item.id === mv.id
                                              ? {
                                                  ...item,
                                                  reviewStatus: 'Perlu Revisi' as const,
                                                  reviewedBy: approverName,
                                                  reviewedAt: today,
                                                  reviewNote: note
                                                }
                                              : item
                                          ),
                                          reviewerNote: `Laporan monitoring ${mv.baMonitoringNo || ''} perlu klarifikasi: ${note}`
                                        }),
                                        {
                                          stage: 'Verifikasi Laporan Monitoring',
                                          decision: 'Perlu Revisi',
                                          actorName: approverName,
                                          note,
                                          tone: 'amber'
                                        },
                                        `Catatan revisi monitoring ${mv.baMonitoringNo || ''} disimpan.`
                                      );
                                    }}
                                    className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold cursor-pointer"
                                  >
                                    Minta Revisi
                                  </button>
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => {
                                      const note =
                                        (progressReviewNotes[mv.id] || '').trim() ||
                                        `Laporan monitoring ${mv.baMonitoringNo || ''} (${mv.termLabel || 'Pelaksanaan'}) disetujui oleh Bidang Implementasi.`;
                                      const today = new Date().toISOString().slice(0, 10);
                                      void updateCaseWithHistory(
                                        (c) => ({
                                          ...c,
                                          monitoringVisits: c.monitoringVisits.map((item) =>
                                            item.id === mv.id
                                              ? {
                                                  ...item,
                                                  reviewStatus: 'Disetujui' as const,
                                                  reviewedBy: approverName,
                                                  reviewedAt: today,
                                                  reviewNote: note
                                                }
                                              : item
                                          ),
                                          reviewerNote: note
                                        }),
                                        {
                                          stage: 'Verifikasi Laporan Monitoring',
                                          decision: 'Laporan Monitoring Disetujui',
                                          actorName: approverName,
                                          note,
                                          tone: 'emerald'
                                        },
                                        `Laporan monitoring ${mv.baMonitoringNo || ''} berhasil disetujui.`
                                      );
                                    }}
                                    className="px-3.5 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white font-semibold cursor-pointer"
                                  >
                                    Setujui Laporan
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      hasLpjTab && (
                        <div className="space-y-4">
                          {/* PANEL 1: DOKUMEN & REALISASI LPJ DARI PEMOHON */}
                          <div className="border border-slate-200 rounded-xl p-5 space-y-4 bg-white">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                              <div className="flex items-center gap-2">
                                <FileText className="w-5 h-5 text-slate-900" />
                                <h3 className="text-base font-bold text-slate-950">
                                  1. Laporan Akhir &amp; LPJ Pemohon / Mitra
                                </h3>
                              </div>
                              {activeCase.lpj && (
                                <StatusBadge value={activeCase.lpj.verificationStatus} />
                              )}
                            </div>

                            {!activeCase.lpj ? (
                              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-slate-600">
                                Pemohon/Mitra belum mengirimkan Laporan Pertanggungjawaban (LPJ) Akhir.
                              </div>
                            ) : (
                              <div className="space-y-3 text-sm">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                                    <div className="text-xs text-slate-500">Total Dana Diterima</div>
                                    <div className="font-bold text-slate-950 tabular-nums">
                                      {formatRupiahFull(
                                        activeCase.lpj.totalReceived ??
                                          activeCase.assessment?.approvedAmount ??
                                          activeCase.requestedAmount
                                      )}
                                    </div>
                                  </div>
                                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                                    <div className="text-xs text-slate-500">Total Realisasi</div>
                                    <div className="font-bold text-emerald-800 tabular-nums">
                                      {formatRupiahFull(activeCase.lpj.totalSpent)}
                                    </div>
                                  </div>
                                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                                    <div className="text-xs text-slate-500">Sisa Dana</div>
                                    <div className="font-bold text-slate-950 tabular-nums">
                                      {formatRupiahFull(activeCase.lpj.remainingBalance)}
                                    </div>
                                  </div>
                                </div>

                                {activeCase.lpj.expenseItems &&
                                  activeCase.lpj.expenseItems.length > 0 && (
                                    <div className="rounded-lg border border-slate-200 divide-y divide-slate-200">
                                      {activeCase.lpj.expenseItems.map((exp) => (
                                        <div
                                          key={exp.id}
                                          className="px-3.5 py-2 flex justify-between gap-3 text-xs"
                                        >
                                          <span className="text-slate-700">{exp.itemName}</span>
                                          <span className="font-semibold text-slate-950 tabular-nums">
                                            {formatRupiahFull(exp.amount)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                <div className="text-slate-700 leading-relaxed">
                                  <strong className="text-slate-900">Ringkasan Hasil &amp; Manfaat:</strong>{' '}
                                  {activeCase.lpj.outcomeSummary}
                                </div>

                                <div className="flex flex-wrap gap-4 pt-1 text-xs">
                                  {activeCase.lpj.receiptFileName && (
                                    <a
                                      href={
                                        activeCase.lpj.receiptUrl || '/dummy-kuitansi-nota-lpj.pdf'
                                      }
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 text-sky-700 hover:underline font-medium"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      <span>Kuitansi/Nota: {activeCase.lpj.receiptFileName}</span>
                                    </a>
                                  )}
                                  <a
                                    href={activeCase.lpj.lpjUrl || '/dummy-dokumen-lpj-akhir.pdf'}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-sky-700 hover:underline font-medium"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>Dokumen LPJ: {activeCase.lpj.lpjFileName}</span>
                                  </a>
                                  {activeCase.lpj.bastFileName && (
                                    <a
                                      href={activeCase.lpj.bastUrl || '/dummy-bast-kegiatan.pdf'}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 text-sky-700 hover:underline font-medium"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      <span>BAST: {activeCase.lpj.bastFileName}</span>
                                    </a>
                                  )}
                                  {activeCase.lpj.finalDocFileName && (
                                    <a
                                      href={
                                        activeCase.lpj.finalDocUrl ||
                                        '/dummy-dokumentasi-hasil-akhir.pdf'
                                      }
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 text-sky-700 hover:underline font-medium"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      <span>
                                        Dokumentasi Akhir: {activeCase.lpj.finalDocFileName}
                                      </span>
                                    </a>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* PANEL 2: VERIFIKASI KELENGKAPAN, LAPANGAN & PERSETUJUAN KEWENANGAN */}
                          {activeCase.lpj && (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                              {/* Staf Bidang Implementasi */}
                              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5 bg-white">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="font-bold text-slate-950">
                                    2. Staf Bidang Implementasi
                                  </div>
                                  <StatusBadge
                                    value={
                                      activeCase.lpj.implementationCheckedBy
                                        ? 'Sesuai'
                                        : activeCase.lpj.verificationStatus === 'Perlu Revisi'
                                        ? 'Perlu Revisi'
                                        : 'Menunggu'
                                    }
                                  />
                                </div>
                                <div className="text-xs text-slate-500">
                                  Memeriksa kelengkapan berkas dan realisasi dana.
                                </div>
                                {activeCase.lpj.implementationCheckedBy ? (
                                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900 space-y-0.5">
                                    <div className="font-semibold">
                                      {activeCase.lpj.implementationCheckedBy} (
                                      {activeCase.lpj.implementationCheckedAt})
                                    </div>
                                    {activeCase.lpj.implementationNote && (
                                      <div>{activeCase.lpj.implementationNote}</div>
                                    )}
                                  </div>
                                ) : activeCase.status !== 'Selesai' && canManageImplementation ? (
                                  <div className="space-y-2 pt-1">
                                    <input
                                      type="text"
                                      value={lpjImplNote}
                                      onChange={(e) => setLpjImplNote(e.target.value)}
                                      placeholder="Catatan kelengkapan & realisasi (opsional)"
                                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                    />
                                    <div className="flex flex-wrap gap-1.5">
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => handleImplementasiCheckLpj('revise')}
                                        className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-semibold cursor-pointer"
                                      >
                                        Minta Revisi
                                      </button>
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => handleImplementasiCheckLpj('verify')}
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold cursor-pointer"
                                      >
                                        Verifikasi Sesuai
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="text-xs text-slate-500">
                                    Diproses oleh Staf Bidang Implementasi (login:{' '}
                                    <strong>implementasi</strong>).
                                  </div>
                                )}
                              </div>

                              {/* Tim Lapangan */}
                              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5 bg-white">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="font-bold text-slate-950">3. Tim Lapangan</div>
                                  <StatusBadge
                                    value={
                                      activeCase.evaluation?.fieldVerifiedBy
                                        ? 'Terverifikasi'
                                        : 'Menunggu'
                                    }
                                  />
                                </div>
                                <div className="text-xs text-slate-500">
                                  Memverifikasi kondisi dan output aktual di lokasi.
                                </div>
                                {activeCase.evaluation?.fieldVerifiedBy ? (
                                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900 space-y-0.5">
                                    <div className="font-semibold">
                                      {activeCase.evaluation.fieldVerifiedBy} (
                                      {activeCase.evaluation.fieldVerifiedAt})
                                    </div>
                                    {activeCase.evaluation.fieldFinalNote && (
                                      <div>{activeCase.evaluation.fieldFinalNote}</div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-xs text-slate-500">
                                    Menunggu verifikasi output aktual di PWA Petugas Lapangan (login:{' '}
                                    <strong>petugas</strong> → tab Evaluasi Akhir).
                                  </div>
                                )}
                              </div>

                              {/* Kepala Bidang / Kepala Divisi */}
                              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5 bg-white">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="font-bold text-slate-950">
                                    4. Kepala Bidang / Divisi
                                  </div>
                                  <StatusBadge
                                    value={
                                      activeCase.lpj.kadivReviewedBy ? 'Disetujui' : 'Menunggu'
                                    }
                                  />
                                </div>
                                <div className="text-xs text-slate-500">
                                  Review atau persetujuan LPJ sesuai kewenangan.
                                </div>
                                {activeCase.lpj.kadivReviewedBy ? (
                                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900 space-y-0.5">
                                    <div className="font-semibold">
                                      {activeCase.lpj.kadivReviewedBy} (
                                      {activeCase.lpj.kadivReviewedAt})
                                    </div>
                                    {activeCase.lpj.kadivReviewNote && (
                                      <div>{activeCase.lpj.kadivReviewNote}</div>
                                    )}
                                  </div>
                                ) : activeCase.status !== 'Selesai' && canKadivReview ? (
                                  <div className="space-y-2 pt-1">
                                    <input
                                      type="text"
                                      value={lpjKadivNote}
                                      onChange={(e) => setLpjKadivNote(e.target.value)}
                                      placeholder="Catatan persetujuan kewenangan (opsional)"
                                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                    />
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={handleKadivApproveLpj}
                                      className="w-full px-3 py-1.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-xs font-semibold cursor-pointer"
                                    >
                                      Setujui LPJ (Kewenangan)
                                    </button>
                                  </div>
                                ) : (
                                  <div className="text-xs text-slate-500">
                                    Menunggu review/persetujuan Kepala Divisi (login:{' '}
                                    <strong>kadiv</strong>).
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          {/* PANEL 3: BP / TIM MONEV — PENGUKURAN HASIL & DAMPAK PROGRAM */}
                          <div className="border border-slate-200 rounded-xl p-5 space-y-4 bg-white">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <ClipboardCheck className="w-5 h-5 text-slate-900" />
                                <h3 className="text-base font-bold text-slate-950">
                                  5. BP / Tim Monev — Pengukuran Hasil &amp; Dampak Program
                                </h3>
                              </div>
                              {activeCase.status !== 'Selesai' &&
                                canMonevEvaluate &&
                                isEvaluationPrereqsReady && (
                                <button
                                  type="button"
                                  onClick={handleFillDummyEvaluation}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Sparkles className="w-3.5 h-3.5 text-[#0B1F33]" />
                                  <span>Dummy Evaluasi</span>
                                </button>
                              )}
                            </div>

                            {activeCase.status === 'Selesai' && activeCase.evaluation ? (
                              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 space-y-1.5">
                                <div className="flex items-center gap-2 font-semibold text-emerald-900">
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>
                                    Evaluasi Selesai · KPI: {activeCase.evaluation.kpiStatus} (
                                    {activeCase.evaluation.evaluatedBy} ·{' '}
                                    {activeCase.evaluation.evaluatedAt})
                                  </span>
                                </div>
                                <div>
                                  <strong>Capaian:</strong>{' '}
                                  {activeCase.evaluation.actualAchievement}
                                </div>
                                <div>
                                  <strong>Manfaat:</strong> {activeCase.evaluation.benefitsSummary}
                                </div>
                                <div>
                                  <strong>Pembelajaran:</strong>{' '}
                                  {activeCase.evaluation.lessonsLearned}
                                </div>
                              </div>
                            ) : !isEvaluationPrereqsReady ? (
                              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5 text-sm text-amber-950">
                                <div className="flex items-start gap-2 font-semibold">
                                  <Lock className="w-4 h-4 mt-0.5 flex-shrink-0 text-amber-700" />
                                  <span>
                                    Evaluasi BP / Tim Monev belum dapat diisi sebelum seluruh proses
                                    verifikasi sebelumnya (Langkah 1 s.d. 4) selesai.
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-2 text-xs pl-6">
                                  {[
                                    {
                                      label: '1. LPJ Pemohon',
                                      ok:
                                        Boolean(activeCase.lpj) &&
                                        activeCase.lpj?.verificationStatus !== 'Perlu Revisi'
                                    },
                                    {
                                      label: '2. Staf Bidang Implementasi',
                                      ok: Boolean(activeCase.lpj?.implementationCheckedBy)
                                    },
                                    {
                                      label: '3. Tim Lapangan',
                                      ok: Boolean(activeCase.evaluation?.fieldVerifiedBy)
                                    },
                                    {
                                      label: '4. Kepala Bidang / Divisi',
                                      ok: Boolean(activeCase.lpj?.kadivReviewedBy)
                                    }
                                  ].map((step) => (
                                    <span
                                      key={step.label}
                                      className={`px-2.5 py-1 rounded-full border font-semibold ${
                                        step.ok
                                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                          : 'border-amber-300 bg-white text-amber-900'
                                      }`}
                                    >
                                      {step.ok ? '✓ ' : '• '}
                                      {step.label}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            ) : canMonevEvaluate ? (
                              <div className="space-y-3">
                                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs text-slate-700">
                                  <strong>Target / KPI Program:</strong> {activeProgram.targetKpi}
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  <textarea
                                    rows={2}
                                    value={evalActual}
                                    onChange={(e) => setEvalActual(e.target.value)}
                                    placeholder="Capaian aktual dibanding target/KPI *"
                                    className="rounded-lg border border-slate-300 px-3 py-2"
                                  />
                                  <select
                                    value={evalKpiStatus}
                                    onChange={(e) =>
                                      setEvalKpiStatus(
                                        e.target.value as
                                          | 'Tercapai'
                                          | 'Tercapai Sebagian'
                                          | 'Belum Tercapai'
                                      )
                                    }
                                    className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
                                  >
                                    <option value="Tercapai">Tercapai</option>
                                    <option value="Tercapai Sebagian">Tercapai Sebagian</option>
                                    <option value="Belum Tercapai">Belum Tercapai</option>
                                  </select>
                                  <textarea
                                    rows={2}
                                    value={evalBenefits}
                                    onChange={(e) => setEvalBenefits(e.target.value)}
                                    placeholder="Ringkasan manfaat & dampak bagi masyarakat"
                                    className="rounded-lg border border-slate-300 px-3 py-2"
                                  />
                                  <textarea
                                    rows={2}
                                    value={evalChallenges}
                                    onChange={(e) => setEvalChallenges(e.target.value)}
                                    placeholder="Kendala utama selama pelaksanaan"
                                    className="rounded-lg border border-slate-300 px-3 py-2"
                                  />
                                  <textarea
                                    rows={2}
                                    value={evalLessons}
                                    onChange={(e) => setEvalLessons(e.target.value)}
                                    placeholder="Pembelajaran & rekomendasi untuk siklus berikutnya *"
                                    className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2"
                                  />
                                </div>
                                <div className="flex justify-end">
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={handleSaveEvaluation}
                                    className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                                  >
                                    Sahkan Evaluasi &amp; Tutup Program (Selesai)
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="text-sm text-slate-600">
                                Evaluasi hasil &amp; dampak program diisi oleh{' '}
                                <strong>BP / Tim Monev</strong> (login:{' '}
                                <strong>perencanaan</strong>, <strong>reviewer</strong>, atau{' '}
                                <strong>implementasi</strong>).
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                );
              })()
            )}
          </div>
        )}
      </div>

      {/* SISI KANAN (20%): RIWAYAT APPROVAL LANGSUNG DARI activeCase.history[] — SCROLL TERPISAH */}
      <aside className="lg:w-1/5 flex-shrink-0 min-h-0 overflow-y-auto p-5 lg:border-l lg:border-slate-200 bg-[#FAFAF8]/60 space-y-3 text-sm">
        <div className="font-bold text-slate-950">Riwayat Approval</div>
        {historyItems.length === 0 ? (
          <div className="text-slate-500">Belum ada riwayat approval.</div>
        ) : (
          <div className="space-y-2.5">
            {historyItems.map((item) => (
              <div
                key={item.id}
                className={`rounded-lg border p-3 space-y-1 ${toneClass[item.tone]}`}
              >
                <div className="font-semibold text-slate-900">{item.stage}</div>
                <div className="font-medium text-slate-800">
                  {item.decision} · {item.actorName}
                </div>
                <div className="text-slate-500 font-mono">{item.actedAt}</div>
                {item.note && (
                  <p className="text-slate-700 pt-1 border-t border-slate-200/70">{item.note}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </aside>
    </PlanningFormModal>
  );
};
