import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, FileText, MapPin, Pencil, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import { formatRupiahFull, StatusBadge } from '../admin/AdminPrimitives';
import { PlanningFormModal } from '../admin/AdminPlanningStagesPanel';
import { formatRupiahInputValue, parseRupiahInput, RupiahInput } from '../RupiahInput';
import { uploadPemohonDocument } from '../../lib/pemohonApi';
import { generateDynamicLpjDummyFiles } from '../../lib/dummyPdfGenerator';
import { formatTrancheLabel } from '../../lib/ppmApi';
import {
  LpjExpenseItem,
  LpjReport,
  PemohonSubmission,
  ProgressReportItem
} from '../../types/pemohon';

interface ProgressAndLpjSectionProps {
  submissions: PemohonSubmission[];
  applicantName?: string;
  initialSubmissionId?: string | null;
  onAddProgress: (submissionId: string, item: ProgressReportItem) => Promise<void>;
  onUpdateProgress?: (submissionId: string, item: ProgressReportItem) => Promise<void>;
  onRequestNextTranche?: (
    submissionId: string,
    trancheId: string,
    requestNote: string
  ) => Promise<void>;
  onSubmitLpj: (submissionId: string, report: LpjReport) => Promise<void>;
}

interface DraftExpenseRow {
  id: string;
  itemName: string;
  amountText: string;
}

function buildTerminExpenseRows(submission: PemohonSubmission | null): DraftExpenseRow[] {
  if (!submission) return [];
  const approvedBudget = submission.approvedAmount ?? submission.requestedAmount ?? 0;
  const reports = [...submission.progressReports]
    .filter((r) => (r.spentAmount || 0) > 0)
    .sort((a, b) => (a.termNumber ?? 1) - (b.termNumber ?? 1));
  if (reports.length === 0) return [];

  const rawSum = reports.reduce((s, r) => s + r.spentAmount, 0);
  const isNonDecreasing = reports.every(
    (r, idx) => idx === 0 || r.spentAmount >= reports[idx - 1].spentAmount
  );
  // Laporan progres mencatat realisasi dana secara kumulatif s.d. termin berjalan (mis. 29,44jt -> 50,17jt -> 62,72jt).
  // Hitung selisih penambahan per termin agar total di LPJ tidak terhitung ganda dan sesuai akumulasi akhir.
  const treatAsCumulative =
    reports.length > 1 &&
    isNonDecreasing &&
    (rawSum > approvedBudget || reports[reports.length - 1].spentAmount > reports[0].spentAmount);

  return reports.map((r, idx) => {
    const prevSpent = idx > 0 ? reports[idx - 1].spentAmount : 0;
    const periodSpent = treatAsCumulative ? Math.max(0, r.spentAmount - prevSpent) : r.spentAmount;
    const baseLabel = r.termLabel
      ? `Realisasi ${r.termLabel}${r.reportPeriod ? ` (${formatMonthPeriod(r.reportPeriod)})` : ''}`
      : `Realisasi Progres (${r.reportPeriod ? formatMonthPeriod(r.reportPeriod) : r.reportedAt})`;
    const itemName =
      treatAsCumulative && idx > 0
        ? `${baseLabel} · kumulatif ${formatRupiahFull(r.spentAmount)}`
        : baseLabel;
    return {
      id: `exp-term-${r.id}`,
      itemName,
      amountText: formatRupiahInputValue(String(Math.round(periodSpent)))
    };
  });
}

function formatMonthPeriod(ym?: string): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '-';
  const [year, month] = ym.split('-');
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember'
  ];
  const idx = Number(month) - 1;
  return `${months[idx] || month} ${year}`;
}

function nowTimestampText(): string {
  const now = new Date();
  return `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)} WIB`;
}

export const ProgressAndLpjSection: React.FC<ProgressAndLpjSectionProps> = ({
  submissions,
  applicantName,
  initialSubmissionId,
  onAddProgress,
  onUpdateProgress,
  onRequestNextTranche,
  onSubmitLpj
}) => {
  const isEligibleForProgress = (status: string) =>
    status === 'Disetujui' ||
    status === 'Layak Bersyarat' ||
    status === 'Selesai' ||
    status === 'Monitoring Pelaksanaan' ||
    status === 'Evaluasi & LPJ' ||
    status.startsWith('Pencairan Termin') ||
    status.startsWith('Menunggu Verifikasi Termin');

  const approvedList = submissions.filter((s) => isEligibleForProgress(s.status));

  const [selectedId, setSelectedId] = useState<string>(
    initialSubmissionId && approvedList.some((s) => s.id === initialSubmissionId)
      ? initialSubmissionId
      : approvedList[0]?.id || ''
  );
  const [activeTab, setActiveTab] = useState<'progres' | 'lpj'>('progres');

  useEffect(() => {
    if (initialSubmissionId && approvedList.some((s) => s.id === initialSubmissionId)) {
      setSelectedId(initialSubmissionId);
    } else if (!approvedList.some((s) => s.id === selectedId) && approvedList[0]) {
      setSelectedId(approvedList[0].id);
    }
  }, [initialSubmissionId, approvedList, selectedId]);

  const current = approvedList.find((s) => s.id === selectedId) || approvedList[0] || null;

  useEffect(() => {
    if (!current) return;
    const trs = current.tranches || [];
    const disbursed = trs.filter((t) => t.status === 'Dicairkan');
    const hasScheme = trs.length > 0 && disbursed.length > 0;
    const allDisbursed = trs.length > 0 && trs.every((t) => t.status === 'Dicairkan');
    if (activeTab === 'lpj' && hasScheme && !allDisbursed && !current.lpjReport) {
      setActiveTab('progres');
    }
  }, [activeTab, current]);

  // Form Tab 1: Laporan Progres Bulanan
  const [reportPeriod, setReportPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [percent, setPercent] = useState('50');
  const [spentAmount, setSpentAmount] = useState('');
  const [activitySummary, setActivitySummary] = useState('');
  const [beneficiaryAttended, setBeneficiaryAttended] = useState('');
  const [challenges, setChallenges] = useState('');
  const [nextPlan, setNextPlan] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<{ fileName: string; url: string } | null>(null);
  const [photoGeotag, setPhotoGeotag] = useState('');
  const [photoTimestamp, setPhotoTimestamp] = useState('');
  const [attendanceFile, setAttendanceFile] = useState<{ fileName: string; url: string } | null>(
    null
  );
  const [transactionProofFile, setTransactionProofFile] = useState<{
    fileName: string;
    url: string;
  } | null>(null);
  const [supportDocFile, setSupportDocFile] = useState<{ fileName: string; url: string } | null>(
    null
  );
  const [requestingTranche, setRequestingTranche] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);

  // Form Tab 2: Laporan Pertanggungjawaban (LPJ)
  const [expenseRows, setExpenseRows] = useState<DraftExpenseRow[]>([
    { id: 'exp-1', itemName: 'Pengadaan peralatan / bahan utama', amountText: '' },
    { id: 'exp-2', itemName: 'Pelaksanaan kegiatan & operasional', amountText: '' }
  ]);
  const [expenseRowsDirty, setExpenseRowsDirty] = useState(false);
  const [outcomeSummary, setOutcomeSummary] = useState('');
  const [receiptFile, setReceiptFile] = useState<{ fileName: string; url: string } | null>(null);
  const [lpjFile, setLpjFile] = useState<{ fileName: string; url: string } | null>(null);
  const [bastFile, setBastFile] = useState<{ fileName: string; url: string } | null>(null);
  const [finalDocFile, setFinalDocFile] = useState<{ fileName: string; url: string } | null>(null);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [progressModalOpen, setProgressModalOpen] = useState(false);
  const [editingReport, setEditingReport] = useState<ProgressReportItem | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [trancheConfirmTarget, setTrancheConfirmTarget] = useState<NonNullable<
    NonNullable<PemohonSubmission['tranches']>[number]
  > | null>(null);
  const [trancheRequestNote, setTrancheRequestNote] = useState('');
  const [trancheSuccessInfo, setTrancheSuccessInfo] = useState<{
    label: string;
    termNumber: number;
    amount: number;
  } | null>(null);
  const [lpjConfirmOpen, setLpjConfirmOpen] = useState(false);
  const [lpjSuccessOpen, setLpjSuccessOpen] = useState(false);
  const [lpjFormError, setLpjFormError] = useState<string | null>(null);
  const [isEditingLpj, setIsEditingLpj] = useState(false);
  const [progressConfirmStep, setProgressConfirmStep] = useState(false);
  const [progressSuccessInfo, setProgressSuccessInfo] = useState<{
    termLabel: string;
    periodLabel: string;
    percent: number;
    spentAmount: number;
    isEdit: boolean;
  } | null>(null);

  const currentId = current?.id || null;
  const hasSubmittedLpj = Boolean(current?.lpjReport);
  const terminReportsKey = (current?.progressReports || [])
    .map((r) => `${r.id}:${r.termNumber ?? 1}:${r.termLabel || ''}:${r.spentAmount || 0}`)
    .join('|');

  useEffect(() => {
    setExpenseRowsDirty(false);
    setIsEditingLpj(false);
  }, [currentId]);

  useEffect(() => {
    if (!current || hasSubmittedLpj || expenseRowsDirty) return;
    const seeded = buildTerminExpenseRows(current);
    if (seeded.length > 0) {
      setExpenseRows(seeded);
    } else {
      setExpenseRows([
        { id: 'exp-1', itemName: 'Pengadaan peralatan / bahan utama', amountText: '' },
        { id: 'exp-2', itemName: 'Pelaksanaan kegiatan & operasional', amountText: '' }
      ]);
    }
  }, [currentId, terminReportsKey, expenseRowsDirty, hasSubmittedLpj]);

  if (approvedList.length === 0 || !current) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950">Progres & Laporan Pertanggungjawaban</h1>
          <p className="mt-1 text-base text-slate-600">
            Menu ini digunakan setelah pengajuan Anda disetujui dan pencairan diproses untuk
            melaporkan progres bulanan serta mengirim LPJ akhir kegiatan.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-base text-slate-600">
          Belum ada pengajuan yang berstatus Disetujui. Anda dapat memantau proses seleksi di menu{' '}
          <span className="font-semibold text-slate-900">Status Pengajuan</span> atau{' '}
          <span className="font-semibold text-slate-900">Hasil Seleksi</span>.
        </div>
      </div>
    );
  }

  const approvedBudget = current.approvedAmount ?? current.requestedAmount;
  const tranches = current.tranches || [];
  const disbursedTranches = tranches.filter((t) => t.status === 'Dicairkan');
  const currentTermin = disbursedTranches[disbursedTranches.length - 1] || null;
  const nextTranche = tranches.find((t) => t.status !== 'Dicairkan') || null;
  const receivedBudget =
    disbursedTranches.length > 0
      ? disbursedTranches.reduce((sum, t) => sum + t.amount, 0)
      : approvedBudget;
  const currentTerminReports = currentTermin
    ? current.progressReports.filter(
        (r) =>
          r.termNumber === currentTermin.termNumber ||
          (!r.termNumber && currentTermin.termNumber === 1)
      )
    : current.progressReports;
  const hasTerminScheme = tranches.length > 0 && currentTermin !== null;
  const hasCurrentTerminReport = hasTerminScheme ? currentTerminReports.length > 0 : false;
  const allTranchesDisbursed = tranches.length > 0 && !nextTranche;
  const canCreateReportForCurrentTermin = !hasTerminScheme || !hasCurrentTerminReport;

  // Perhitungan perbandingan Progres Fisik vs Realisasi Keuangan
  const latestReport = current.progressReports[0] || null;
  const latestPhysicalPct = latestReport ? latestReport.percent : 0;
  const latestSpent = latestReport ? latestReport.spentAmount : 0;
  const latestFinancialPct =
    approvedBudget > 0 ? Math.min(100, Math.round((latestSpent / approvedBudget) * 100)) : 0;
  const gapPct = Math.abs(latestPhysicalPct - latestFinancialPct);
  const alignmentLabel =
    !latestReport
      ? 'Belum ada laporan progres'
      : gapPct <= 15
      ? 'Sejalan (Fisik & Keuangan selaras)'
      : latestFinancialPct > latestPhysicalPct
      ? 'Perhatian: Serapan dana lebih cepat dari kemajuan fisik'
      : 'Baik: Kemajuan fisik lebih cepat dari serapan dana';

  // Perhitungan Tab 2 LPJ (otomatis dari rincian penggunaan dana)
  const parsedExpenseItems: LpjExpenseItem[] = expenseRows
    .map((row) => ({
      id: row.id,
      itemName: row.itemName.trim(),
      amount: parseRupiahInput(row.amountText)
    }))
    .filter((item) => item.itemName && item.amount > 0);
  const totalRealisasiLpj = parsedExpenseItems.reduce((sum, item) => sum + item.amount, 0);
  const remainingBalance = Math.max(0, approvedBudget - totalRealisasiLpj);

  const handleCaptureGpsAndTime = () => {
    setPhotoTimestamp(nowTimestampText());
    if (!navigator.geolocation) {
      setPhotoGeotag('-1.8542, 106.1089 (Estimasi Wilayah Operasi)');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPhotoGeotag(`${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
        setLocatingGps(false);
      },
      () => {
        setPhotoGeotag('-1.8542, 106.1089 (Manual / Lokasi Perangkat)');
        setLocatingGps(false);
      },
      { timeout: 5000 }
    );
  };

  const handleUploadFile = async (
    key: 'photo' | 'attendance' | 'transaction' | 'support' | 'receipt' | 'lpj' | 'bast' | 'finalDoc',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingKey(key);
    setFeedback(null);
    try {
      const uploaded = await uploadPemohonDocument(file);
      const fileObj = { fileName: uploaded.fileName, url: uploaded.url };
      if (key === 'photo') {
        setEvidenceFile(fileObj);
        if (!photoTimestamp) setPhotoTimestamp(nowTimestampText());
        if (!photoGeotag) handleCaptureGpsAndTime();
      } else if (key === 'attendance') {
        setAttendanceFile(fileObj);
      } else if (key === 'transaction') {
        setTransactionProofFile(fileObj);
      } else if (key === 'support') {
        setSupportDocFile(fileObj);
      } else if (key === 'receipt') {
        setReceiptFile(fileObj);
      } else if (key === 'lpj') {
        setLpjFile(fileObj);
      } else if (key === 'bast') {
        setBastFile(fileObj);
      } else {
        setFinalDocFile(fileObj);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengunggah berkas.'
      });
    } finally {
      setUploadingKey(null);
    }
  };

  const handleFillDummyProgressReport = () => {
    const termNum = editingReport?.termNumber || currentTermin?.termNumber || 1;
    const termLabel = editingReport?.termLabel || currentTermin?.label || `Termin ${termNum}`;
    const cumulativeDisbursedPct =
      disbursedTranches.length > 0
        ? Math.min(
            100,
            disbursedTranches.reduce((sum, t) => sum + (Number(t.percentage) || 0), 0)
          )
        : 50;
    const cumulativeReceivedUpToTerm =
      disbursedTranches.length > 0
        ? disbursedTranches
            .filter((t) => t.termNumber <= termNum)
            .reduce((sum, t) => sum + t.amount, 0) || receivedBudget
        : receivedBudget;
    const targetPct = !nextTranche
      ? 100
      : Math.max(cumulativeDisbursedPct, termNum === 1 ? 50 : Math.min(95, termNum * 45));
    const targetSpent = Math.min(
      approvedBudget,
      Math.max(1_000_000, Math.round(cumulativeReceivedUpToTerm * (termNum === 1 ? 0.92 : 0.98)))
    );

    setReportPeriod(new Date().toISOString().slice(0, 7));
    setPercent(String(targetPct));
    setSpentAmount(formatRupiahInputValue(String(targetSpent)));

    if (termNum === 1) {
      setActivitySummary(
        `Pelaksanaan tahap awal ${termLabel} untuk "${current.title}" di ${current.locationDetail}, ${current.region}: mobilisasi tim pelaksana, pengadaan sarana/bahan utama, koordinasi pemerintah desa, serta kick-off kegiatan bersama calon penerima manfaat.`
      );
      setChallenges(
        'Pengiriman sebagian material pendukung sempat menyesuaikan jadwal cuaca hujan selama 2 hari, namun progres utama tetap on-schedule.'
      );
    } else if (nextTranche) {
      setActivitySummary(
        `Pelaksanaan lanjutan ${termLabel} untuk "${current.title}" di ${current.locationDetail}, ${current.region}: pendampingan teknis rutin, pemanfaatan sarana utama oleh kelompok sasaran, serta evaluasi capaian output lapangan.`
      );
      setChallenges(
        'Penyesuaian jadwal pendampingan agar seluruh kelompok penerima manfaat dapat hadir secara merata.'
      );
    } else {
      setActivitySummary(
        `Penyelesaian penuh seluruh rangkaian ${termLabel} pada "${current.title}" di ${current.locationDetail}, ${current.region}: seluruh target output bagi ${current.beneficiaryCount.toLocaleString('id-ID')} penerima manfaat telah terealisasi dan siap diserahterimakan.`
      );
      setChallenges(
        'Tidak ada kendala berarti; seluruh aktivitas dan dokumentasi bukti pengeluaran telah dirapikan.'
      );
    }

    setNextPlan(
      nextTranche
        ? `Mengajukan verifikasi ${nextTranche.label} berdasarkan laporan pertanggungjawaban ${termLabel} dan melanjutkan pelaksanaan fase berikutnya.`
        : 'Menyampaikan Laporan Pertanggungjawaban (LPJ) Akhir Kegiatan, BAST, dan dokumentasi final untuk evaluasi PT Timah Tbk.'
    );

    setEvidenceFile({ fileName: `foto-kegiatan-termin-${termNum}.pdf`, url: '/dummy.pdf' });
    setPhotoGeotag('-2.13160, 106.11690');
    setPhotoTimestamp(nowTimestampText());
    setBeneficiaryAttended(
      `${current.beneficiaryCount.toLocaleString('id-ID')} penerima manfaat hadir & berpartisipasi aktif pada ${termLabel}`
    );
    setAttendanceFile({ fileName: `daftar-hadir-termin-${termNum}.pdf`, url: '/dummy.pdf' });
    setTransactionProofFile({ fileName: `bukti-transaksi-termin-${termNum}.pdf`, url: '/dummy.pdf' });
    setSupportDocFile({ fileName: `dokumen-pendukung-termin-${termNum}.pdf`, url: '/dummy.pdf' });
    setFeedback({
      type: 'ok',
      text: `Form Laporan Progres & Pertanggungjawaban diisi otomatis sesuai ${termLabel}. Silakan periksa lalu klik Simpan Laporan Progres Bulanan.`
    });
  };

  const resetProgressForm = () => {
    setReportPeriod(new Date().toISOString().slice(0, 7));
    setPercent('50');
    setSpentAmount('');
    setActivitySummary('');
    setBeneficiaryAttended('');
    setChallenges('');
    setNextPlan('');
    setEvidenceFile(null);
    setPhotoGeotag('');
    setPhotoTimestamp('');
    setAttendanceFile(null);
    setTransactionProofFile(null);
    setSupportDocFile(null);
    setModalError(null);
  };

  const openCreateProgressModal = () => {
    setEditingReport(null);
    resetProgressForm();
    setProgressConfirmStep(false);
    setProgressModalOpen(true);
  };

  const openEditProgressModal = (item: ProgressReportItem) => {
    if (item.reviewStatus === 'Disetujui') return;
    setEditingReport(item);
    setProgressConfirmStep(false);
    setReportPeriod(item.reportPeriod || new Date().toISOString().slice(0, 7));
    setPercent(String(item.percent));
    setSpentAmount(item.spentAmount ? formatRupiahInputValue(String(item.spentAmount)) : '');
    setActivitySummary(item.activitySummary || '');
    setBeneficiaryAttended(item.beneficiaryAttended || '');
    setChallenges(item.challenges || '');
    setNextPlan(item.nextPlan || '');
    setEvidenceFile(
      item.evidenceFileName
        ? { fileName: item.evidenceFileName, url: item.evidenceUrl || '/dummy.pdf' }
        : null
    );
    setPhotoGeotag(item.photoGeotag || '');
    setPhotoTimestamp(item.photoTimestamp || '');
    setAttendanceFile(
      item.attendanceFileName
        ? { fileName: item.attendanceFileName, url: item.attendanceUrl || '/dummy.pdf' }
        : null
    );
    setTransactionProofFile(
      item.transactionProofFileName
        ? { fileName: item.transactionProofFileName, url: item.transactionProofUrl || '/dummy.pdf' }
        : null
    );
    setSupportDocFile(
      item.supportDocFileName
        ? { fileName: item.supportDocFileName, url: item.supportDocUrl || '/dummy.pdf' }
        : null
    );
    setModalError(null);
    setProgressModalOpen(true);
  };

  const handleSaveProgress = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingReport?.reviewStatus === 'Disetujui') {
      setModalError('Laporan yang sudah disetujui tidak dapat diedit kembali.');
      return;
    }
    setFeedback(null);
    setModalError(null);
    const spentNum = parseRupiahInput(spentAmount);

    if (!reportPeriod) {
      setModalError('Pilih bulan dan tahun periode laporan.');
      return;
    }
    if (!activitySummary.trim()) {
      setModalError('Tuliskan uraian kegiatan yang sudah dilaksanakan.');
      return;
    }
    if (spentNum > approvedBudget) {
      setModalError(
        `Realisasi dana tidak boleh melebihi dana disetujui (${formatRupiahFull(approvedBudget)}).`
      );
      return;
    }

    setProgressConfirmStep(true);
  };

  const handleConfirmSaveProgress = async () => {
    const pct = Math.min(100, Math.max(0, Number(percent) || 0));
    const spentNum = parseRupiahInput(spentAmount);
    const isEdit = Boolean(editingReport);

    setSaving(true);
    setModalError(null);
    try {
      const payload: ProgressReportItem = {
        id: editingReport ? editingReport.id : `prg-${Date.now()}`,
        reportedAt: editingReport ? editingReport.reportedAt : new Date().toISOString().slice(0, 10),
        reportPeriod,
        termNumber: editingReport ? editingReport.termNumber : currentTermin?.termNumber,
        termLabel: editingReport ? editingReport.termLabel : currentTermin?.label,
        percent: pct,
        activitySummary: activitySummary.trim(),
        beneficiaryAttended: beneficiaryAttended.trim() || undefined,
        challenges: challenges.trim() || 'Tidak ada kendala berarti.',
        nextPlan: nextPlan.trim() || 'Melanjutkan tahap pelaksanaan sesuai jadwal.',
        spentAmount: spentNum,
        evidenceFileName: evidenceFile?.fileName,
        evidenceUrl: evidenceFile?.url,
        photoGeotag: photoGeotag.trim() || undefined,
        photoTimestamp: photoTimestamp.trim() || undefined,
        attendanceFileName: attendanceFile?.fileName,
        attendanceUrl: attendanceFile?.url,
        transactionProofFileName: transactionProofFile?.fileName,
        transactionProofUrl: transactionProofFile?.url,
        supportDocFileName: supportDocFile?.fileName,
        supportDocUrl: supportDocFile?.url,
        reviewStatus: 'Menunggu Persetujuan'
      };

      if (editingReport && onUpdateProgress) {
        await onUpdateProgress(current.id, payload);
      } else {
        await onAddProgress(current.id, payload);
      }

      const resolvedTermLabel =
        payload.termLabel || currentTermin?.label || 'Pelaksanaan Program';
      const resolvedPeriodLabel = formatMonthPeriod(reportPeriod);

      setProgressConfirmStep(false);
      setProgressModalOpen(false);
      setEditingReport(null);
      resetProgressForm();
      setProgressSuccessInfo({
        termLabel: resolvedTermLabel,
        periodLabel: resolvedPeriodLabel,
        percent: pct,
        spentAmount: spentNum,
        isEdit
      });
      setFeedback({
        type: 'ok',
        text: isEdit
          ? `Laporan progres ${resolvedTermLabel} (${resolvedPeriodLabel}) berhasil diperbarui.`
          : `Laporan progres ${resolvedTermLabel} (${resolvedPeriodLabel}) berhasil disimpan.`
      });
    } catch (err) {
      setProgressConfirmStep(false);
      setModalError(err instanceof Error ? err.message : 'Gagal menyimpan laporan progres.');
    } finally {
      setSaving(false);
    }
  };

  const openTrancheConfirmModal = (
    tranche: NonNullable<PemohonSubmission['tranches']>[number]
  ) => {
    setFeedback(null);
    const prevTermNum = tranche.termNumber - 1;
    const prevReports = current.progressReports.filter(
      (r) => r.termNumber === prevTermNum || (!r.termNumber && prevTermNum === 1)
    );
    const displayLabel = formatTrancheLabel(tranche.label, tranche.termNumber, tranches.length);
    if (prevReports.length === 0) {
      setFeedback({
        type: 'err',
        text: `Laporkan progres dan bukti pelaksanaan pada Termin ${prevTermNum} terlebih dahulu sebelum mengajukan verifikasi ${displayLabel}.`
      });
      return;
    }
    if (!prevReports.some((r) => r.reviewStatus === 'Disetujui')) {
      setFeedback({
        type: 'err',
        text: `Laporan Termin ${prevTermNum} masih menunggu persetujuan PT Timah Tbk sebelum Anda dapat mengajukan ${displayLabel}.`
      });
      return;
    }
    setTrancheRequestNote('');
    setTrancheSuccessInfo(null);
    setTrancheConfirmTarget(tranche);
  };

  const handleConfirmTrancheRequest = async () => {
    if (!trancheConfirmTarget || !onRequestNextTranche) return;
    const tranche = trancheConfirmTarget;
    const prevTermNum = tranche.termNumber - 1;
    const displayLabel = formatTrancheLabel(tranche.label, tranche.termNumber, tranches.length);

    setRequestingTranche(true);
    setFeedback(null);
    try {
      await onRequestNextTranche(
        current.id,
        tranche.id,
        trancheRequestNote.trim() ||
          `Laporan Termin ${prevTermNum} telah disetujui dan pemohon mengajukan verifikasi ${displayLabel}.`
      );
      setTrancheConfirmTarget(null);
      setTrancheRequestNote('');
      setTrancheSuccessInfo({
        label: displayLabel,
        termNumber: tranche.termNumber,
        amount: tranche.amount
      });
      setFeedback({
        type: 'ok',
        text: `Pengajuan berhasil dikirim dan akan diproses oleh tim PT Timah Tbk.`
      });
    } catch (err) {
      setTrancheConfirmTarget(null);
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengajukan verifikasi termin berikutnya.'
      });
    } finally {
      setRequestingTranche(false);
    }
  };

  const terminReportsWithSpend = current.progressReports.filter((r) => (r.spentAmount || 0) > 0);

  const handleSyncExpensesFromTermin = () => {
    const seeded = buildTerminExpenseRows(current);
    if (seeded.length === 0) return;
    setExpenseRows(seeded);
    setExpenseRowsDirty(false);
  };

  const handleAddExpenseRow = () => {
    setExpenseRowsDirty(true);
    setExpenseRows((prev) => [
      ...prev,
      { id: `exp-${Date.now()}`, itemName: '', amountText: '' }
    ]);
  };

  const handleRemoveExpenseRow = (id: string) => {
    if (expenseRows.length <= 1) return;
    setExpenseRowsDirty(true);
    setExpenseRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleFillDummyLpjReport = async () => {
    setFeedback(null);
    setLpjFormError(null);
    const seeded = buildTerminExpenseRows(current);
    const hasExistingPositiveRows =
      expenseRows.some((r) => r.itemName.trim() && parseRupiahInput(r.amountText) > 0);
    let nextExpenseItems = parsedExpenseItems;

    if (!hasExistingPositiveRows) {
      if (seeded.length > 0) {
        setExpenseRows(seeded);
        setExpenseRowsDirty(false);
        nextExpenseItems = seeded
          .map((row) => ({
            id: row.id,
            itemName: row.itemName.trim(),
            amount: parseRupiahInput(row.amountText)
          }))
          .filter((item) => item.itemName && item.amount > 0);
      } else {
        const part1 = Math.round(approvedBudget * 0.52);
        const part2 = Math.max(0, Math.round(approvedBudget * 0.96) - part1);
        const fallbackRows: DraftExpenseRow[] = [
          {
            id: 'exp-dummy-1',
            itemName: 'Pengadaan sarana utama, perangkat & bahan pendukung kegiatan',
            amountText: formatRupiahInputValue(String(part1))
          },
          {
            id: 'exp-dummy-2',
            itemName: 'Pelaksanaan pelatihan/pendampingan penerima manfaat & pelaporan',
            amountText: formatRupiahInputValue(String(part2))
          }
        ];
        setExpenseRows(fallbackRows);
        setExpenseRowsDirty(true);
        nextExpenseItems = fallbackRows.map((row) => ({
          id: row.id,
          itemName: row.itemName,
          amount: parseRupiahInput(row.amountText)
        }));
      }
    }

    const expectedRealisasi =
      nextExpenseItems.reduce((s, x) => s + x.amount, 0) || Math.round(approvedBudget * 0.96);
    const expectedRemaining = Math.max(0, approvedBudget - expectedRealisasi);
    const summaryText = `Seluruh rangkaian kegiatan "${current.title}" di ${current.locationDetail}, ${current.region} telah selesai 100% sesuai perjanjian kerja sama. Sebanyak ${current.beneficiaryCount.toLocaleString('id-ID')} penerima manfaat terlibat aktif dan memperoleh manfaat langsung serta sarana siap operasional. Total realisasi dana tercatat sebesar ${formatRupiahFull(expectedRealisasi)} dari total dana diterima ${formatRupiahFull(approvedBudget)}.`;

    setOutcomeSummary(summaryText);
    setUploadingKey('dummy-lpj');

    try {
      const files = generateDynamicLpjDummyFiles({
        ticketNo: current.ticketNo,
        title: current.title,
        partnerName: applicantName || current.businessName || 'Mitra Pelaksana PPM',
        locationDetail: current.locationDetail,
        region: current.region,
        beneficiaryCount: current.beneficiaryCount,
        approvedBudget,
        totalReceived: approvedBudget,
        totalSpent: expectedRealisasi,
        remainingBalance: expectedRemaining,
        outcomeSummary: summaryText,
        submittedDate: new Date().toISOString().slice(0, 10),
        expenseItems: nextExpenseItems,
        tranches: tranches.map((t) => ({
          termNumber: t.termNumber,
          label: formatTrancheLabel(t.label, t.termNumber, tranches.length),
          amount: t.amount,
          percentage: t.percentage,
          status: t.status
        })),
        progressReports: current.progressReports
      });

      const [upReceipt, upLpj, upBast, upFinalDoc] = await Promise.all([
        uploadPemohonDocument(files.receiptFile),
        uploadPemohonDocument(files.lpjFile),
        uploadPemohonDocument(files.bastFile),
        uploadPemohonDocument(files.finalDocFile)
      ]);

      setReceiptFile({ fileName: upReceipt.fileName, url: upReceipt.url });
      setLpjFile({ fileName: upLpj.fileName, url: upLpj.url });
      setBastFile({ fileName: upBast.fileName, url: upBast.url });
      setFinalDocFile({ fileName: upFinalDoc.fileName, url: upFinalDoc.url });
    } catch {
      setReceiptFile({
        fileName: `Kuitansi-Nota-Invoice-${current.ticketNo}.pdf`,
        url: '/dummy-kuitansi-nota-lpj.pdf'
      });
      setLpjFile({
        fileName: `Dokumen-LPJ-Akhir-${current.ticketNo}.pdf`,
        url: '/dummy-dokumen-lpj-akhir.pdf'
      });
      setBastFile({
        fileName: `BAST-Serah-Terima-${current.ticketNo}.pdf`,
        url: '/dummy-bast-kegiatan.pdf'
      });
      setFinalDocFile({
        fileName: `Dokumentasi-Hasil-Akhir-${current.ticketNo}.pdf`,
        url: '/dummy-dokumentasi-hasil-akhir.pdf'
      });
    } finally {
      setUploadingKey(null);
    }
  };

  const handleOpenEditSubmittedLpj = () => {
    if (!current.lpjReport) return;
    const lpj = current.lpjReport;
    if (lpj.expenseItems && lpj.expenseItems.length > 0) {
      setExpenseRows(
        lpj.expenseItems.map((it) => ({
          id: it.id,
          itemName: it.itemName,
          amountText: formatRupiahInputValue(String(Math.round(it.amount)))
        }))
      );
      setExpenseRowsDirty(true);
    }
    setOutcomeSummary(lpj.outcomeSummary || '');
    setReceiptFile(
      lpj.receiptFileName
        ? { fileName: lpj.receiptFileName, url: lpj.receiptUrl || '/dummy-kuitansi-nota-lpj.pdf' }
        : null
    );
    setLpjFile(
      lpj.lpjFileName
        ? { fileName: lpj.lpjFileName, url: lpj.lpjUrl || '/dummy-dokumen-lpj-akhir.pdf' }
        : null
    );
    setBastFile(
      lpj.bastFileName
        ? { fileName: lpj.bastFileName, url: lpj.bastUrl || '/dummy-bast-kegiatan.pdf' }
        : null
    );
    setFinalDocFile(
      lpj.finalDocFileName
        ? { fileName: lpj.finalDocFileName, url: lpj.finalDocUrl || '/dummy-dokumentasi-hasil-akhir.pdf' }
        : null
    );
    setFeedback(null);
    setIsEditingLpj(true);
  };

  const handleSaveLpj = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setLpjFormError(null);
    if (parsedExpenseItems.length === 0 || totalRealisasiLpj <= 0) {
      const msg = 'Isi minimal 1 rincian penggunaan dana beserta nominalnya.';
      setLpjFormError(msg);
      setFeedback({ type: 'err', text: msg });
      return;
    }
    if (totalRealisasiLpj > approvedBudget) {
      const msg = `Total realisasi dana (${formatRupiahFull(totalRealisasiLpj)}) melebihi total dana diterima (${formatRupiahFull(approvedBudget)}).`;
      setLpjFormError(msg);
      setFeedback({ type: 'err', text: msg });
      return;
    }
    if (!outcomeSummary.trim()) {
      const msg = 'Tuliskan ringkasan hasil dan manfaat kegiatan terlebih dahulu.';
      setLpjFormError(msg);
      setFeedback({ type: 'err', text: msg });
      return;
    }
    if (!lpjFile) {
      const msg = 'Unggah dokumen LPJ (atau gunakan tombol Dummy Report) terlebih dahulu.';
      setLpjFormError(msg);
      setFeedback({ type: 'err', text: msg });
      return;
    }
    setLpjConfirmOpen(true);
  };

  const handleConfirmSubmitLpj = async () => {
    if (!lpjFile) return;
    setSaving(true);
    setFeedback(null);
    try {
      await onSubmitLpj(current.id, {
        submittedAt: new Date().toISOString().slice(0, 10),
        totalReceived: approvedBudget,
        expenseItems: parsedExpenseItems,
        totalSpent: totalRealisasiLpj,
        remainingBalance,
        outcomeSummary: outcomeSummary.trim(),
        receiptFileName: receiptFile?.fileName,
        receiptUrl: receiptFile?.url,
        lpjFileName: lpjFile.fileName,
        lpjUrl: lpjFile.url,
        bastFileName: bastFile?.fileName,
        bastUrl: bastFile?.url,
        finalDocFileName: finalDocFile?.fileName,
        finalDocUrl: finalDocFile?.url,
        verificationStatus: 'Terkirim — Menunggu Pemeriksaan'
      });
      setLpjConfirmOpen(false);
      setLpjSuccessOpen(true);
      setIsEditingLpj(false);
      setFeedback({
        type: 'ok',
        text: 'Laporan Pertanggungjawaban (LPJ) berhasil dikirim dan akan diproses oleh tim PT Timah Tbk.'
      });
    } catch (err) {
      setLpjConfirmOpen(false);
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim LPJ.'
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-950">Progres & Laporan Pertanggungjawaban</h1>
        <p className="mt-1 text-base text-slate-600">
          Pengisian progres fisik, realisasi dana, dan bukti kegiatan dilakukan setiap bulan,
          dilanjutkan pengiriman LPJ pada akhir kegiatan.
        </p>
      </div>

      {/* Pilih Program */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <label className="block text-sm font-medium text-slate-600 mb-1.5">
            Pilih Program yang Sedang Berjalan
          </label>
          <select
            value={current.id}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setFeedback(null);
            }}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base font-medium text-slate-900 bg-white focus:border-slate-900 focus:outline-none"
          >
            {approvedList.map((item) => (
              <option key={item.id} value={item.id}>
                {item.ticketNo} — {item.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm">
          <div>
            <div className="text-slate-500">Dana Diterima / Pagu Disetujui</div>
            <div className="font-bold text-slate-950 text-base tabular-nums">
              {formatRupiahFull(receivedBudget)}{' '}
              {receivedBudget !== approvedBudget && (
                <span className="text-sm font-medium text-slate-500">
                  / {formatRupiahFull(approvedBudget)}
                </span>
              )}
            </div>
          </div>
          <StatusBadge value={current.status} />
        </div>
      </div>

      {/* Tahap Termin & Pertanggungjawaban Sebelum Lanjut ke Termin Berikutnya / Mengakhiri Kerja Sama */}
      {(tranches.length > 0 || current.lpjReport) && (
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-950">
                Siklus Pencairan Termin &amp; Pertanggungjawaban
              </h2>
              <p className="text-slate-600">
                {nextTranche
                  ? `Laporkan pelaksanaan ${
                      currentTermin
                        ? formatTrancheLabel(
                            currentTermin.label,
                            currentTermin.termNumber,
                            tranches.length
                          )
                        : 'Termin berjalan'
                    } dan tunggu persetujuan laporan sebelum mengajukan ${formatTrancheLabel(
                      nextTranche.label,
                      nextTranche.termNumber,
                      tranches.length
                    )}.`
                  : 'Seluruh termin telah dicairkan. Lanjutkan pengiriman LPJ Akhir Kegiatan untuk mengakhiri kerja sama.'}
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
              {disbursedTranches.length} dari {tranches.length} termin dicairkan
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {tranches.map((t, idx) => {
              const prevTranche = idx > 0 ? tranches[idx - 1] : null;
              const prevDisbursed = prevTranche ? prevTranche.status === 'Dicairkan' : true;
              const prevReports = prevTranche
                ? current.progressReports.filter(
                    (r) =>
                      r.termNumber === prevTranche.termNumber ||
                      (!r.termNumber && prevTranche.termNumber === 1)
                  )
                : [];
              const prevHasReport = prevReports.length > 0;
              const prevReportApproved = prevReports.some((r) => r.reviewStatus === 'Disetujui');

              const cardBadgeStatus =
                t.status === 'Dicairkan'
                  ? 'Dicairkan'
                  : t.status === 'Menunggu Verifikasi'
                  ? 'Menunggu Verifikasi'
                  : t.termNumber === 1
                  ? 'Belum Dicairkan'
                  : prevDisbursed && prevReportApproved
                  ? 'Siap Diajukan'
                  : prevDisbursed
                  ? 'Belum Diajukan'
                  : 'Terjadwal';

              const showAjukanButton =
                t.termNumber > 1 &&
                t.status === 'Menunggu' &&
                prevDisbursed &&
                prevReportApproved &&
                Boolean(onRequestNextTranche);

              return (
                <div
                  key={t.id}
                  className={`rounded-lg border p-3.5 flex flex-col justify-between gap-2.5 ${
                    t.status === 'Dicairkan'
                      ? 'border-emerald-200 bg-emerald-50/70'
                      : t.status === 'Menunggu Verifikasi'
                      ? 'border-amber-300 bg-amber-50'
                      : showAjukanButton
                      ? 'border-sky-300 bg-sky-50/50'
                      : 'border-slate-200 bg-[#FAFAF8]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-950">
                        {formatTrancheLabel(t.label, t.termNumber, tranches.length)}
                      </span>
                      <StatusBadge value={cardBadgeStatus} />
                    </div>
                    <div className="font-bold text-slate-950 tabular-nums">
                      {formatRupiahFull(t.amount)} ({t.percentage}%)
                    </div>
                    <div className="text-xs text-slate-600">{t.milestoneCondition}</div>
                  </div>

                  {t.disbursedAt ? (
                    <div className="text-xs text-emerald-800 font-medium">
                      Dicairkan {t.disbursedAt} · {t.erpReference}
                    </div>
                  ) : t.status === 'Menunggu Verifikasi' ? (
                    <div className="text-xs text-amber-900 font-medium">
                      Verifikasi diajukan pada {t.verificationRequestedAt}
                    </div>
                  ) : showAjukanButton ? (
                    <div className="pt-2 border-t border-sky-200/80 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-sky-900">
                        Laporan Termin {prevTranche?.termNumber} disetujui
                      </span>
                      <button
                        type="button"
                        disabled={requestingTranche || saving}
                        onClick={() => openTrancheConfirmModal(t)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer flex-shrink-0"
                      >
                        Ajukan
                      </button>
                    </div>
                  ) : t.termNumber > 1 && prevDisbursed ? (
                    <div className="text-xs text-slate-500">
                      {!prevHasReport
                        ? `Buat laporan Termin ${prevTranche?.termNumber} terlebih dahulu`
                        : `Menunggu persetujuan laporan Termin ${prevTranche?.termNumber}`}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400">
                      Aktif setelah Termin {t.termNumber - 1} selesai
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!nextTranche && !hasCurrentTerminReport && currentTermin && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-amber-950">
                <div className="font-semibold">
                  {currentTermin.label} Telah Dicairkan — Buat Laporan Termin {currentTermin.termNumber}
                </div>
                <p className="mt-0.5 text-slate-700">
                  Seluruh termin sudah dicairkan. Laporkan terlebih dahulu pelaksanaan{' '}
                  <strong>{currentTermin.label}</strong> di bawah, lalu lanjutkan membuat{' '}
                  <strong>Laporan Akhir (LPJ)</strong> untuk mengakhiri kerja sama.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateProgressModal}
                className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer flex-shrink-0"
              >
                Buat Laporan Termin {currentTermin.termNumber}
              </button>
            </div>
          )}

          {!nextTranche && hasCurrentTerminReport && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-emerald-950">
                <div className="font-semibold">
                  {current.lpjReport
                    ? 'Seluruh Termin & Laporan Akhir (LPJ) Telah Dikirim'
                    : 'Seluruh Termin & Laporan Selesai — Siap Buat Laporan Akhir'}
                </div>
                <p className="mt-0.5 text-emerald-900">
                  {current.lpjReport
                    ? `LPJ Akhir telah dikirim (${current.lpjReport.submittedAt}) · Status: ${current.lpjReport.verificationStatus}.`
                    : 'Anda dapat melanjutkan pengisian Laporan Pertanggungjawaban (Akhir Kegiatan) untuk mengakhiri kerja sama.'}
                </p>
              </div>
              {activeTab !== 'lpj' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('lpj')}
                  className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white font-semibold cursor-pointer flex-shrink-0"
                >
                  {current.lpjReport ? 'Lihat Laporan Akhir (LPJ)' : 'Buat Laporan Akhir (LPJ)'}
                </button>
              )}
            </div>
          )}

          {/* Status Proses Pelaporan Akhir (dipindahkan ke Siklus Pencairan Termin & Pertanggungjawaban) */}
          {current.lpjReport && (
            <div className="rounded-xl border border-slate-200 bg-[#FAFAF8] p-4 space-y-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-slate-950">Status Proses Pelaporan Akhir</div>
                <StatusBadge value={current.lpjReport.verificationStatus} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
                {[
                  {
                    role: '1. Pemohon/Mitra',
                    task: 'Mengirim laporan akhir & LPJ',
                    done: current.lpjReport.verificationStatus !== 'Perlu Revisi',
                    detail: `Terkirim ${current.lpjReport.submittedAt}`
                  },
                  {
                    role: '2. Staf Bidang Implementasi',
                    task: 'Kelengkapan & realisasi',
                    done: Boolean(current.lpjReport.implementationCheckedBy),
                    detail: current.lpjReport.implementationCheckedBy
                      ? `Diperiksa ${current.lpjReport.implementationCheckedBy}`
                      : 'Menunggu pemeriksaan'
                  },
                  {
                    role: '3. Tim Lapangan',
                    task: 'Kondisi & output aktual',
                    done: Boolean(current.evaluation?.fieldVerifiedBy),
                    detail: current.evaluation?.fieldVerifiedBy
                      ? `Diverifikasi ${current.evaluation.fieldVerifiedBy}`
                      : 'Menunggu verifikasi'
                  },
                  {
                    role: '4. Kepala Bidang / Divisi',
                    task: 'Review & persetujuan',
                    done: Boolean(current.lpjReport.kadivReviewedBy),
                    detail: current.lpjReport.kadivReviewedBy
                      ? `Disetujui ${current.lpjReport.kadivReviewedBy}`
                      : 'Menunggu persetujuan'
                  },
                  {
                    role: '5. BP / Tim Monev',
                    task: 'Hasil & dampak program',
                    done: current.status === 'Selesai',
                    detail:
                      current.status === 'Selesai' && current.evaluation
                        ? `KPI: ${current.evaluation.kpiStatus}`
                        : 'Menunggu evaluasi akhir'
                  }
                ].map((st) => (
                  <div
                    key={st.role}
                    className={`rounded-lg border p-2.5 space-y-0.5 ${
                      st.done
                        ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <div className="font-bold">{st.role}</div>
                    <div className="text-slate-500">{st.task}</div>
                    <div className={`pt-0.5 font-semibold ${st.done ? 'text-emerald-800' : 'text-amber-700'}`}>
                      {st.detail}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Perbandingan Progres Fisik vs Realisasi Keuangan */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-slate-950">
            Perbandingan Progres Fisik & Realisasi Keuangan
          </div>
          <StatusBadge value={alignmentLabel} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-600">Progres Fisik Kegiatan</span>
              <span className="font-bold text-slate-950 tabular-nums">{latestPhysicalPct}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0B1F33]"
                style={{ width: `${Math.min(100, latestPhysicalPct)}%` }}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-600">
                Realisasi Keuangan ({formatRupiahFull(latestSpent)})
              </span>
              <span className="font-bold text-emerald-800 tabular-nums">{latestFinancialPct}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-700"
                style={{ width: `${Math.min(100, latestFinancialPct)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Tab Progres vs LPJ */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => {
            setActiveTab('progres');
            setFeedback(null);
          }}
          className={`px-4 py-2.5 text-base font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'progres'
              ? 'border-[#0B1F33] text-slate-950'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          Progres &amp; Pertanggungjawaban {currentTermin ? `Termin ${currentTermin.termNumber}` : 'Bulanan'} ({current.progressReports.length})
        </button>
        {(!hasTerminScheme || allTranchesDisbursed || Boolean(current.lpjReport)) && (
          <button
            type="button"
            onClick={() => {
              setActiveTab('lpj');
              setFeedback(null);
            }}
            className={`px-4 py-2.5 text-base font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'lpj'
                ? 'border-[#0B1F33] text-slate-950'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Laporan Pertanggungjawaban (Akhir Kegiatan)
          </button>
        )}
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

      {/* =================================================================== */}
      {/* TAB 1: CARD LAPORAN PROGRES & PERTANGGUNGJAWABAN                    */}
      {/* =================================================================== */}
      {activeTab === 'progres' ? (
        <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-950">Laporan Progres</h2>
              <p className="text-sm text-slate-600">
                Daftar laporan progres dan pertanggungjawaban pelaksanaan{' '}
                {currentTermin ? currentTermin.label : 'kegiatan'}.
              </p>
            </div>
            {canCreateReportForCurrentTermin ? (
              <button
                type="button"
                onClick={openCreateProgressModal}
                className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>
                  Buat Laporan {currentTermin ? `Termin ${currentTermin.termNumber}` : 'Progres'}
                </span>
              </button>
            ) : allTranchesDisbursed && !current.lpjReport ? (
              <button
                type="button"
                onClick={() => setActiveTab('lpj')}
                className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Buat Laporan Akhir (LPJ)</span>
              </button>
            ) : null}
          </div>

          {current.progressReports.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">
                Belum ada laporan progres untuk{' '}
                <strong>{currentTermin ? currentTermin.label : 'program ini'}</strong>.
              </p>
              {canCreateReportForCurrentTermin && (
                <button
                  type="button"
                  onClick={openCreateProgressModal}
                  className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    Buat Laporan {currentTermin ? `Termin ${currentTermin.termNumber}` : 'Progres'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {current.progressReports.map((item) => {
                const finPct =
                  approvedBudget > 0
                    ? Math.min(100, Math.round((item.spentAmount / approvedBudget) * 100))
                    : 0;
                return (
                  <div
                    key={item.id}
                    className="border border-slate-200 rounded-xl p-4 space-y-2.5 text-sm bg-[#FAFAF8]/60"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-950 text-base">
                          {item.reportPeriod ? formatMonthPeriod(item.reportPeriod) : item.reportedAt}
                        </span>
                        {item.termLabel && (
                          <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-900 text-xs font-semibold">
                            {item.termLabel}
                          </span>
                        )}
                        <StatusBadge value={item.reviewStatus || 'Menunggu Persetujuan'} />
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-600">
                          Fisik <strong className="text-slate-950">{item.percent}%</strong> · Dana{' '}
                          <strong className="text-emerald-800">{finPct}%</strong>
                        </span>
                        {item.reviewStatus !== 'Disetujui' && (
                          <button
                            type="button"
                            onClick={() => openEditProgressModal(item)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-slate-700 leading-relaxed">{item.activitySummary}</p>
                    <div className="text-slate-600">
                      Realisasi dana kumulatif:{' '}
                      <strong className="text-slate-900">{formatRupiahFull(item.spentAmount)}</strong>
                    </div>
                    {item.beneficiaryAttended && (
                      <div className="text-slate-600">
                        <span className="font-medium text-slate-800">Penerima hadir:</span>{' '}
                        {item.beneficiaryAttended}
                      </div>
                    )}
                    {item.challenges && (
                      <div className="text-slate-600">
                        <span className="font-medium text-slate-800">Kendala:</span>{' '}
                        {item.challenges}
                      </div>
                    )}
                    {item.nextPlan && (
                      <div className="text-slate-600">
                        <span className="font-medium text-slate-800">Rencana berikutnya:</span>{' '}
                        {item.nextPlan}
                      </div>
                    )}
                    {(item.photoGeotag || item.photoTimestamp) && (
                      <div className="text-slate-500">
                        Geotag: {item.photoGeotag || '-'} · {item.photoTimestamp || '-'}
                      </div>
                    )}
                    {item.reviewNote && (
                      <div
                        className={`rounded-lg border px-3 py-2 text-xs ${
                          item.reviewStatus === 'Perlu Revisi'
                            ? 'border-amber-200 bg-amber-50 text-amber-900'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        }`}
                      >
                        <strong>Catatan Pemeriksaan ({item.reviewedBy || 'PT Timah Tbk'}):</strong>{' '}
                        {item.reviewNote}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-3 pt-1">
                      {item.evidenceFileName && (
                        <span className="inline-flex items-center gap-1 text-sky-800 font-medium">
                          <FileText className="w-4 h-4" />
                          {item.evidenceUrl ? (
                            <a
                              href={item.evidenceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:underline"
                            >
                              Foto: {item.evidenceFileName}
                            </a>
                          ) : (
                            <span>Foto: {item.evidenceFileName}</span>
                          )}
                        </span>
                      )}
                      {item.attendanceFileName && (
                        <span className="inline-flex items-center gap-1 text-sky-800 font-medium">
                          <FileText className="w-4 h-4" />
                          {item.attendanceUrl ? (
                            <a
                              href={item.attendanceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:underline"
                            >
                              Daftar Hadir: {item.attendanceFileName}
                            </a>
                          ) : (
                            <span>Daftar Hadir: {item.attendanceFileName}</span>
                          )}
                        </span>
                      )}
                      {item.transactionProofFileName && (
                        <span className="inline-flex items-center gap-1 text-sky-800 font-medium">
                          <FileText className="w-4 h-4" />
                          {item.transactionProofUrl ? (
                            <a
                              href={item.transactionProofUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:underline"
                            >
                              Bukti Transaksi: {item.transactionProofFileName}
                            </a>
                          ) : (
                            <span>Bukti Transaksi: {item.transactionProofFileName}</span>
                          )}
                        </span>
                      )}
                      {item.supportDocFileName && (
                        <span className="inline-flex items-center gap-1 text-sky-800 font-medium">
                          <FileText className="w-4 h-4" />
                          {item.supportDocUrl ? (
                            <a
                              href={item.supportDocUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:underline"
                            >
                              Dokumen: {item.supportDocFileName}
                            </a>
                          ) : (
                            <span>Dokumen: {item.supportDocFileName}</span>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Modal Buat / Edit Laporan Progres */}
          <PlanningFormModal
            open={progressModalOpen}
            title={
              editingReport
                ? `Edit Laporan ${editingReport.termLabel || 'Progres'}`
                : `Buat Laporan ${currentTermin ? currentTermin.label : 'Progres'}`
            }
            maxWidthClass="max-w-3xl max-h-[88vh]"
            onClose={() => {
              setProgressModalOpen(false);
              setEditingReport(null);
              setModalError(null);
            }}
            headerExtra={
              <button
                type="button"
                onClick={handleFillDummyProgressReport}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-sky-700" />
                <span>Dummy Report</span>
              </button>
            }
          >
            <form onSubmit={handleSaveProgress} className="space-y-5">
              {modalError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {modalError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Periode Laporan <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="month"
                    value={reportPeriod}
                    onChange={(e) => setReportPeriod(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Progres Fisik (0–100%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={percent}
                    onChange={(e) => setPercent(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Realisasi Dana Kumulatif s.d. Termin Ini (Rp)
                  </label>
                  <RupiahInput
                    value={spentAmount}
                    onValueChange={setSpentAmount}
                    placeholder="5.000.000"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  Uraian Kegiatan yang Sudah Dilaksanakan <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={3}
                  value={activitySummary}
                  onChange={(e) => setActivitySummary(e.target.value)}
                  placeholder="Jelaskan kegiatan yang sudah berjalan pada bulan pelaporan ini."
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Kendala / Hambatan Pelaksanaan
                  </label>
                  <textarea
                    rows={2}
                    value={challenges}
                    onChange={(e) => setChallenges(e.target.value)}
                    placeholder="Contoh: Cuaca hujan menunda pengiriman material selama 2 hari."
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Rencana Kegiatan Berikutnya
                  </label>
                  <textarea
                    rows={2}
                    value={nextPlan}
                    onChange={(e) => setNextPlan(e.target.value)}
                    placeholder="Target kegiatan untuk bulan berikutnya."
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              {/* Foto Kegiatan (Geotag & Timestamp) */}
              <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-4 space-y-3 text-sm">
                <div className="font-semibold text-slate-900">
                  Foto Kegiatan (dengan Geotag & Timestamp)
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 font-semibold text-slate-900 cursor-pointer">
                    <Camera className="w-4 h-4" />
                    <span>{uploadingKey === 'photo' ? 'Mengunggah...' : 'Unggah Foto Kegiatan'}</span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      disabled={uploadingKey !== null}
                      onChange={(e) => handleUploadFile('photo', e)}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleCaptureGpsAndTime}
                    disabled={locatingGps}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 font-medium text-slate-800 cursor-pointer"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>{locatingGps ? 'Mengambil GPS...' : 'Ambil Geotag & Waktu'}</span>
                  </button>
                  {evidenceFile && (
                    <span className="text-emerald-800 font-medium">{evidenceFile.fileName}</span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={photoGeotag}
                    onChange={(e) => setPhotoGeotag(e.target.value)}
                    placeholder="Koordinat Geotag (mis. -1.8542, 106.1089)"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                  />
                  <input
                    type="text"
                    value={photoTimestamp}
                    onChange={(e) => setPhotoTimestamp(e.target.value)}
                    placeholder="Timestamp foto (otomatis terisi saat unggah)"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                  />
                </div>
              </div>

              {/* Daftar Hadir / Penerima Manfaat */}
              <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-4 space-y-3 text-sm">
                <div className="font-semibold text-slate-900">
                  Daftar Hadir / Penerima Manfaat Kegiatan
                </div>
                <input
                  type="text"
                  value={beneficiaryAttended}
                  onChange={(e) => setBeneficiaryAttended(e.target.value)}
                  placeholder="Ringkasan penerima manfaat yang terlibat (mis. 64 peserta hadir pada sesi pelatihan)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 font-semibold text-slate-900 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>
                      {uploadingKey === 'attendance'
                        ? 'Mengunggah...'
                        : 'Unggah Daftar Hadir / Penerima Manfaat'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx"
                      disabled={uploadingKey !== null}
                      onChange={(e) => handleUploadFile('attendance', e)}
                      className="hidden"
                    />
                  </label>
                  {attendanceFile && (
                    <span className="text-emerald-800 font-medium">{attendanceFile.fileName}</span>
                  )}
                </div>
              </div>

              {/* Bukti Transaksi / Pengeluaran */}
              <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-4 space-y-2 text-sm">
                <div className="font-semibold text-slate-900">
                  Bukti Transaksi atau Pengeluaran (Kuitansi / Nota / Transfer)
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 font-semibold text-slate-900 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>
                      {uploadingKey === 'transaction'
                        ? 'Mengunggah...'
                        : 'Unggah Bukti Transaksi / Pengeluaran'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.zip,.doc,.docx,.xls,.xlsx"
                      disabled={uploadingKey !== null}
                      onChange={(e) => handleUploadFile('transaction', e)}
                      className="hidden"
                    />
                  </label>
                  {transactionProofFile && (
                    <span className="text-emerald-800 font-medium">
                      {transactionProofFile.fileName}
                    </span>
                  )}
                </div>
              </div>

              {/* Dokumen Pendukung Lainnya */}
              <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-4 space-y-2 text-sm">
                <div className="font-semibold text-slate-900">Dokumen Pendukung Lainnya</div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 font-semibold text-slate-900 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>
                      {uploadingKey === 'support'
                        ? 'Mengunggah...'
                        : 'Unggah Dokumen Pendukung Lainnya'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx"
                      disabled={uploadingKey !== null}
                      onChange={(e) => handleUploadFile('support', e)}
                      className="hidden"
                    />
                  </label>
                  {supportDocFile && (
                    <span className="text-emerald-800 font-medium">{supportDocFile.fileName}</span>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    if (progressConfirmStep) {
                      setProgressConfirmStep(false);
                      return;
                    }
                    setProgressModalOpen(false);
                    setEditingReport(null);
                    setModalError(null);
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                >
                  {progressConfirmStep ? 'Kembali Edit' : 'Batal'}
                </button>
                {progressConfirmStep ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleConfirmSaveProgress}
                    className="px-6 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] disabled:opacity-60 text-white font-semibold cursor-pointer"
                  >
                    {saving ? 'Mengirim Laporan...' : 'Ya, Kirim Laporan'}
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={saving || uploadingKey !== null}
                    className="px-6 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] disabled:opacity-60 text-white font-semibold cursor-pointer"
                  >
                    {editingReport ? 'Simpan Perubahan Laporan' : 'Simpan Laporan Progres'}
                  </button>
                )}
              </div>
              {progressConfirmStep && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950 space-y-1">
                  <div className="font-semibold">Konfirmasi Pengiriman Laporan Progres</div>
                  <p>
                    Apakah Anda yakin ingin mengirim laporan progres{' '}
                    <strong>{formatMonthPeriod(reportPeriod)}</strong> (Fisik{' '}
                    <strong>{Math.min(100, Math.max(0, Number(percent) || 0))}%</strong>, Realisasi{' '}
                    <strong>{formatRupiahFull(parseRupiahInput(spentAmount))}</strong>) ke tim PT Timah
                    Tbk?
                  </p>
                </div>
              )}
            </form>
          </PlanningFormModal>

          {/* Popup Notifikasi Sukses Pengiriman Laporan Progres */}
          <PlanningFormModal
            open={Boolean(progressSuccessInfo)}
            title="Pelaporan Progres Berhasil Dikirim"
            maxWidthClass="max-w-lg"
            onClose={() => setProgressSuccessInfo(null)}
          >
            {progressSuccessInfo && (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-700 flex-shrink-0 mt-0.5" />
                  <div className="space-y-1 text-emerald-950">
                    <div className="text-base font-bold">
                      {progressSuccessInfo.isEdit
                        ? 'Perubahan Laporan Progres Berhasil Dikirim'
                        : 'Laporan Progres Berhasil Dikirim'}
                    </div>
                    <p className="text-sm text-emerald-900 leading-relaxed">
                      Laporan progres <strong>{progressSuccessInfo.termLabel}</strong> (
                      {progressSuccessInfo.periodLabel}) berhasil dikirim dengan progres fisik{' '}
                      <strong>{progressSuccessInfo.percent}%</strong> dan realisasi{' '}
                      <strong>{formatRupiahFull(progressSuccessInfo.spentAmount)}</strong>, dan akan
                      diperiksa oleh tim PT Timah Tbk.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setProgressSuccessInfo(null)}
                    className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            )}
          </PlanningFormModal>
        </div>
      ) : (
        /* ================================================================= */
        /* TAB 2: LAPORAN PERTANGGUNGJAWABAN (AKHIR KEGIATAN)                */
        /* ================================================================= */
        <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-6">
          {current.lpjReport && !isEditingLpj ? (
            <div className="space-y-5">
              {current.lpjReport.verificationStatus === 'Perlu Revisi' ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-start justify-between gap-3">
                  <div className="text-sm text-amber-950 space-y-1">
                    <div className="font-bold">
                      LPJ Akhir Perlu Revisi ({current.lpjReport.implementationCheckedBy || 'Bidang Implementasi'})
                    </div>
                    <p>
                      {current.lpjReport.implementationNote ||
                        'Kelengkapan berkas atau realisasi LPJ perlu diperbarui. Silakan perbaiki dan kirim ulang.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenEditSubmittedLpj}
                    className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                    <span>Perbaiki &amp; Kirim Ulang LPJ</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 mt-0.5 flex-shrink-0" />
                  <div className="text-sm text-emerald-900">
                    <div className="font-semibold">
                      LPJ sudah dikirim ({current.lpjReport.submittedAt})
                    </div>
                    <p className="mt-0.5">
                      Status saat ini: <strong>{current.lpjReport.verificationStatus}</strong>
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="border border-slate-200 rounded-lg p-4">
                  <div className="text-sm text-slate-500">Total Dana Diterima</div>
                  <div className="mt-1 text-lg font-bold text-slate-950 tabular-nums">
                    {formatRupiahFull(current.lpjReport.totalReceived ?? approvedBudget)}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg p-4">
                  <div className="text-sm text-slate-500">Total Realisasi</div>
                  <div className="mt-1 text-lg font-bold text-slate-950 tabular-nums">
                    {formatRupiahFull(current.lpjReport.totalSpent)}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg p-4">
                  <div className="text-sm text-slate-500">Sisa Dana (Otomatis)</div>
                  <div className="mt-1 text-lg font-bold text-slate-950 tabular-nums">
                    {formatRupiahFull(current.lpjReport.remainingBalance)}
                  </div>
                </div>
              </div>

              {current.lpjReport.expenseItems && current.lpjReport.expenseItems.length > 0 && (
                <div className="space-y-2 text-sm">
                  <div className="font-semibold text-slate-900">Rincian Penggunaan Dana</div>
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                    {current.lpjReport.expenseItems.map((exp) => (
                      <div key={exp.id} className="px-4 py-2.5 flex justify-between gap-3">
                        <span className="text-slate-700">{exp.itemName}</span>
                        <span className="font-semibold text-slate-950 tabular-nums">
                          {formatRupiahFull(exp.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="text-sm font-semibold text-slate-900">Ringkasan Hasil & Manfaat</div>
                <p className="mt-1 text-base text-slate-800 leading-relaxed">
                  {current.lpjReport.outcomeSummary}
                </p>
              </div>

              <div className="border-t border-slate-200 pt-4 space-y-2 text-sm">
                <div className="font-semibold text-slate-900">Berkas Terlampir:</div>
                <div className="flex flex-wrap gap-4">
                  {current.lpjReport.receiptFileName && (
                    <a
                      href={current.lpjReport.receiptUrl || '/dummy-kuitansi-nota-lpj.pdf'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sky-800 hover:underline font-medium"
                    >
                      <FileText className="w-4 h-4" />
                      <span>Kuitansi/Nota: {current.lpjReport.receiptFileName}</span>
                    </a>
                  )}
                  <a
                    href={current.lpjReport.lpjUrl || '/dummy-dokumen-lpj-akhir.pdf'}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sky-800 hover:underline font-medium"
                  >
                    <FileText className="w-4 h-4" />
                    <span>LPJ: {current.lpjReport.lpjFileName}</span>
                  </a>
                  {current.lpjReport.bastFileName && (
                    <a
                      href={current.lpjReport.bastUrl || '/dummy-bast-kegiatan.pdf'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sky-800 hover:underline font-medium"
                    >
                      <FileText className="w-4 h-4" />
                      <span>BAST: {current.lpjReport.bastFileName}</span>
                    </a>
                  )}
                  {current.lpjReport.finalDocFileName && (
                    <a
                      href={current.lpjReport.finalDocUrl || '/dummy-dokumentasi-hasil-akhir.pdf'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sky-800 hover:underline font-medium"
                    >
                      <FileText className="w-4 h-4" />
                      <span>Dokumentasi Akhir: {current.lpjReport.finalDocFileName}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveLpj} className="space-y-6">
              {isEditingLpj && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex flex-wrap items-center justify-between gap-2 text-sm text-amber-950">
                  <span>Mengedit LPJ Akhir untuk dikirim ulang ke PT Timah Tbk.</span>
                  <button
                    type="button"
                    onClick={() => setIsEditingLpj(false)}
                    className="px-3 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-xs font-semibold cursor-pointer"
                  >
                    Batal Edit
                  </button>
                </div>
              )}
              {nextTranche && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                  <div className="font-semibold">
                    Masih ada {nextTranche.label} ({formatRupiahFull(nextTranche.amount)}) yang belum
                    dicairkan
                  </div>
                  <p className="mt-0.5 text-slate-700">
                    Jika kegiatan masih berlanjut ke termin berikutnya, laporkan progres di tab{' '}
                    <strong>Progres &amp; Pertanggungjawaban</strong> lalu klik{' '}
                    <strong>Ajukan Verifikasi Termin {nextTranche.termNumber}</strong>. Gunakan form
                    LPJ Akhir di bawah ini apabila seluruh kegiatan selesai dan ingin mengakhiri
                    kerja sama.
                  </p>
                </div>
              )}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-950">
                    Laporan Pertanggungjawaban (Akhir Kegiatan)
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Lengkapi rincian penggunaan dana, ringkasan hasil dan manfaat, serta unggah
                    kuitansi/nota, dokumen LPJ, BAST, dan dokumentasi hasil akhir.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={uploadingKey !== null}
                  onClick={handleFillDummyLpjReport}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-60 text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#0B1F33]" />
                  <span>{uploadingKey === 'dummy-lpj' ? 'Menyiapkan Dokumen...' : 'Dummy Report'}</span>
                </button>
              </div>

              {/* 3 Ringkasan Otomatis: Total Dana Diterima, Total Realisasi, Sisa Dana */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="text-sm text-slate-600">Total Dana Diterima</div>
                  <div className="mt-0.5 text-lg font-bold text-slate-950 tabular-nums">
                    {formatRupiahFull(approvedBudget)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="text-sm text-slate-600">Total Realisasi (Otomatis)</div>
                  <div
                    className={`mt-0.5 text-lg font-bold tabular-nums ${
                      totalRealisasiLpj > approvedBudget ? 'text-rose-700' : 'text-slate-950'
                    }`}
                  >
                    {formatRupiahFull(totalRealisasiLpj)}
                  </div>
                  {terminReportsWithSpend.length > 0 && !expenseRowsDirty && (
                    <div className="mt-0.5 text-xs text-slate-500">
                      Dari {terminReportsWithSpend.length} laporan termin
                    </div>
                  )}
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="text-sm text-slate-600">Sisa Dana (Otomatis)</div>
                  <div className="mt-0.5 text-lg font-bold text-emerald-800 tabular-nums">
                    {formatRupiahFull(remainingBalance)}
                  </div>
                </div>
              </div>

              {/* Rincian Penggunaan Dana */}
              <div className="space-y-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-semibold text-slate-900">
                    Rincian Penggunaan Dana <span className="text-rose-600">*</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {expenseRowsDirty && terminReportsWithSpend.length > 0 && (
                      <button
                        type="button"
                        onClick={handleSyncExpensesFromTermin}
                        className="px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 font-semibold text-sky-900 cursor-pointer"
                      >
                        Ambil dari Laporan Termin
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleAddExpenseRow}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tambah Baris Rincian</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {expenseRows.map((row, idx) => (
                    <div
                      key={row.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
                    >
                      <div className="md:col-span-7">
                        <input
                          type="text"
                          value={row.itemName}
                          onChange={(e) => {
                            setExpenseRowsDirty(true);
                            setExpenseRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, itemName: e.target.value } : r
                              )
                            );
                          }}
                          placeholder={`Pos pengeluaran ${idx + 1} (mis. Pembelian alat / bahan)`}
                          className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                      <div className="md:col-span-4">
                        <RupiahInput
                          value={row.amountText}
                          onValueChange={(val) => {
                            setExpenseRowsDirty(true);
                            setExpenseRows((prev) =>
                              prev.map((r) => (r.id === row.id ? { ...r, amountText: val } : r))
                            );
                          }}
                          placeholder="0"
                          className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                      <div className="md:col-span-1 flex justify-end">
                        {expenseRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveExpenseRow(row.id)}
                            className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                            aria-label="Hapus baris"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Ringkasan Hasil dan Manfaat */}
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  Ringkasan Hasil dan Manfaat <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={4}
                  value={outcomeSummary}
                  onChange={(e) => setOutcomeSummary(e.target.value)}
                  placeholder="Jelaskan hasil akhir kegiatan, jumlah penerima manfaat yang tercapai, dan dampak nyatanya."
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              {/* 4 Upload Berkas LPJ */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="font-semibold text-slate-900">
                    Upload Kuitansi / Nota / Invoice
                  </div>
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-4 py-2 font-semibold text-slate-900 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>
                      {uploadingKey === 'receipt' ? 'Mengunggah...' : 'Pilih Berkas Kuitansi/Nota'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.zip"
                      disabled={uploadingKey !== null}
                      onChange={(e) => handleUploadFile('receipt', e)}
                      className="hidden"
                    />
                  </label>
                  {receiptFile && (
                    <a
                      href={receiptFile.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block text-emerald-800 hover:underline font-medium"
                    >
                      {receiptFile.fileName}
                    </a>
                  )}
                </div>

                <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="font-semibold text-slate-900">
                    Upload Dokumen LPJ <span className="text-rose-600">*</span>
                  </div>
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-4 py-2 font-semibold text-slate-900 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{uploadingKey === 'lpj' ? 'Mengunggah...' : 'Pilih Dokumen LPJ'}</span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx"
                      disabled={uploadingKey !== null}
                      onChange={(e) => handleUploadFile('lpj', e)}
                      className="hidden"
                    />
                  </label>
                  {lpjFile && (
                    <a
                      href={lpjFile.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block text-emerald-800 hover:underline font-medium"
                    >
                      {lpjFile.fileName}
                    </a>
                  )}
                </div>

                <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="font-semibold text-slate-900">Upload BAST</div>
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-4 py-2 font-semibold text-slate-900 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{uploadingKey === 'bast' ? 'Mengunggah...' : 'Pilih Berkas BAST'}</span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      disabled={uploadingKey !== null}
                      onChange={(e) => handleUploadFile('bast', e)}
                      className="hidden"
                    />
                  </label>
                  {bastFile && (
                    <a
                      href={bastFile.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block text-emerald-800 hover:underline font-medium"
                    >
                      {bastFile.fileName}
                    </a>
                  )}
                </div>

                <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="font-semibold text-slate-900">Dokumentasi Hasil Akhir</div>
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-4 py-2 font-semibold text-slate-900 cursor-pointer">
                    <Camera className="w-4 h-4" />
                    <span>
                      {uploadingKey === 'finalDoc'
                        ? 'Mengunggah...'
                        : 'Pilih Foto / Dokumentasi Akhir'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      disabled={uploadingKey !== null}
                      onChange={(e) => handleUploadFile('finalDoc', e)}
                      className="hidden"
                    />
                  </label>
                  {finalDocFile && (
                    <a
                      href={finalDocFile.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block text-emerald-800 hover:underline font-medium"
                    >
                      {finalDocFile.fileName}
                    </a>
                  )}
                </div>
              </div>

              {lpjFormError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {lpjFormError}
                </div>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={saving || uploadingKey !== null}
                  className="px-6 py-2.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] disabled:opacity-60 text-white text-base font-semibold cursor-pointer"
                >
                  {saving ? 'Mengirim LPJ...' : 'Kirim Laporan Pertanggungjawaban'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Popup Konfirmasi & Notifikasi Sukses Pengajuan Verifikasi Termin */}
      <PlanningFormModal
        open={Boolean(trancheConfirmTarget || trancheSuccessInfo)}
        title={
          trancheSuccessInfo
            ? `Pengajuan Terkirim · Termin ${trancheSuccessInfo.termNumber}`
            : trancheConfirmTarget
            ? `Konfirmasi Pengajuan ${formatTrancheLabel(
                trancheConfirmTarget.label,
                trancheConfirmTarget.termNumber,
                tranches.length
              )}`
            : 'Konfirmasi Pengajuan'
        }
        maxWidthClass="max-w-lg"
        onClose={() => {
          if (requestingTranche) return;
          setTrancheConfirmTarget(null);
          setTrancheSuccessInfo(null);
        }}
      >
        {trancheSuccessInfo ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-700 flex-shrink-0 mt-0.5" />
              <div className="space-y-1.5 text-emerald-950">
                <div className="text-base font-bold">
                  Pengajuan Verifikasi {trancheSuccessInfo.label} Berhasil Dikirim
                </div>
                <p className="text-sm text-emerald-900 leading-relaxed">
                  Pengajuan berhasil dikirim dan akan diproses oleh tim PT Timah Tbk.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm space-y-1">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Termin Diajukan</span>
                <span className="font-semibold text-slate-950">{trancheSuccessInfo.label}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Nominal Termin</span>
                <span className="font-bold text-slate-950 tabular-nums">
                  {formatRupiahFull(trancheSuccessInfo.amount)}
                </span>
              </div>
              <div className="flex justify-between items-center gap-2 pt-1">
                <span className="text-slate-500">Status Proposal</span>
                <StatusBadge value={`Menunggu Verifikasi Termin ${trancheSuccessInfo.termNumber}`} />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setTrancheSuccessInfo(null)}
                className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        ) : trancheConfirmTarget ? (
          <div className="space-y-4">
            <p className="text-slate-700 leading-relaxed">
              Apakah Anda yakin ingin mengajukan verifikasi pencairan{' '}
              <strong>
                {formatTrancheLabel(
                  trancheConfirmTarget.label,
                  trancheConfirmTarget.termNumber,
                  tranches.length
                )}
              </strong>{' '}
              sebesar{' '}
              <strong className="tabular-nums">
                {formatRupiahFull(trancheConfirmTarget.amount)}
              </strong>{' '}
              kepada tim PT Timah Tbk?
            </p>

            <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3.5 text-sm space-y-1">
              <div className="text-slate-500 text-xs">Syarat / Milestone Termin</div>
              <div className="text-slate-800">{trancheConfirmTarget.milestoneCondition}</div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Catatan Pengajuan (Opsional)
              </label>
              <textarea
                rows={2}
                value={trancheRequestNote}
                onChange={(e) => setTrancheRequestNote(e.target.value)}
                placeholder={`Tambahkan catatan pengajuan untuk Termin ${trancheConfirmTarget.termNumber} jika diperlukan.`}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={requestingTranche}
                onClick={() => setTrancheConfirmTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={requestingTranche || saving}
                onClick={handleConfirmTrancheRequest}
                className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {requestingTranche ? 'Mengirim...' : 'Ya, Ajukan Verifikasi'}
              </button>
            </div>
          </div>
        ) : null}
      </PlanningFormModal>

      {/* Popup Konfirmasi & Notifikasi Sukses Pengiriman LPJ Akhir */}
      <PlanningFormModal
        open={lpjConfirmOpen || lpjSuccessOpen}
        title={lpjSuccessOpen ? 'LPJ Akhir Berhasil Dikirim' : 'Konfirmasi Pengiriman LPJ Akhir'}
        maxWidthClass="max-w-lg"
        onClose={() => {
          if (saving) return;
          setLpjConfirmOpen(false);
          setLpjSuccessOpen(false);
        }}
      >
        {lpjSuccessOpen ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-700 flex-shrink-0 mt-0.5" />
              <div className="space-y-1 text-emerald-950">
                <div className="text-base font-bold">Laporan Pertanggungjawaban Terkirim</div>
                <p className="text-sm text-emerald-900 leading-relaxed">
                  Laporan akhir dan LPJ berhasil dikirim dan akan diproses oleh Staf Bidang
                  Implementasi, Tim Lapangan, Kepala Divisi, dan BP / Tim Monev PT Timah Tbk.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setLpjSuccessOpen(false)}
                className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-slate-700 leading-relaxed">
              Pastikan rincian realisasi dana, ringkasan hasil, dan berkas LPJ sudah sesuai. Kirim
              Laporan Pertanggungjawaban (Akhir Kegiatan) ke PT Timah Tbk?
            </p>
            <div className="rounded-xl border border-slate-200 bg-[#FAFAF8] p-4 space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Total Dana Diterima</span>
                <span className="font-semibold text-slate-950 tabular-nums">
                  {formatRupiahFull(approvedBudget)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Total Realisasi</span>
                <span className="font-bold text-slate-950 tabular-nums">
                  {formatRupiahFull(totalRealisasiLpj)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Sisa Dana</span>
                <span className="font-semibold text-emerald-800 tabular-nums">
                  {formatRupiahFull(remainingBalance)}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 text-xs text-slate-600 space-y-0.5">
                <div className="font-semibold text-slate-800">Berkas Terlampir:</div>
                {receiptFile && <div>• Kuitansi/Nota: {receiptFile.fileName}</div>}
                {lpjFile && <div>• Dokumen LPJ: {lpjFile.fileName}</div>}
                {bastFile && <div>• BAST: {bastFile.fileName}</div>}
                {finalDocFile && <div>• Dokumentasi Akhir: {finalDocFile.fileName}</div>}
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={saving}
                onClick={() => setLpjConfirmOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmSubmitLpj}
                className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {saving ? 'Mengirim LPJ...' : 'Ya, Kirim LPJ Akhir'}
              </button>
            </div>
          </div>
        )}
      </PlanningFormModal>
    </div>
  );
};
