import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, FileText, MapPin, Plus, Trash2, Upload } from 'lucide-react';
import { formatRupiahFull, StatusBadge } from '../admin/AdminPrimitives';
import { parseRupiahInput, RupiahInput } from '../RupiahInput';
import { uploadPemohonDocument } from '../../lib/pemohonApi';
import {
  LpjExpenseItem,
  LpjReport,
  PemohonSubmission,
  ProgressReportItem
} from '../../types/pemohon';

interface ProgressAndLpjSectionProps {
  submissions: PemohonSubmission[];
  initialSubmissionId?: string | null;
  onAddProgress: (submissionId: string, item: ProgressReportItem) => Promise<void>;
  onSubmitLpj: (submissionId: string, report: LpjReport) => Promise<void>;
}

interface DraftExpenseRow {
  id: string;
  itemName: string;
  amountText: string;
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
  initialSubmissionId,
  onAddProgress,
  onSubmitLpj
}) => {
  const approvedList = submissions.filter(
    (s) => s.status === 'Disetujui' || s.status === 'Layak Bersyarat' || s.status === 'Selesai'
  );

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

  // Form Tab 1: Laporan Progres Bulanan
  const [reportPeriod, setReportPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [percent, setPercent] = useState('50');
  const [spentAmount, setSpentAmount] = useState('');
  const [activitySummary, setActivitySummary] = useState('');
  const [challenges, setChallenges] = useState('');
  const [nextPlan, setNextPlan] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<{ fileName: string; url: string } | null>(null);
  const [photoGeotag, setPhotoGeotag] = useState('');
  const [photoTimestamp, setPhotoTimestamp] = useState('');
  const [supportDocFile, setSupportDocFile] = useState<{ fileName: string; url: string } | null>(
    null
  );
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);

  // Form Tab 2: Laporan Pertanggungjawaban (LPJ)
  const [expenseRows, setExpenseRows] = useState<DraftExpenseRow[]>([
    { id: 'exp-1', itemName: 'Pengadaan peralatan / bahan utama', amountText: '' },
    { id: 'exp-2', itemName: 'Pelaksanaan kegiatan & operasional', amountText: '' }
  ]);
  const [outcomeSummary, setOutcomeSummary] = useState('');
  const [receiptFile, setReceiptFile] = useState<{ fileName: string; url: string } | null>(null);
  const [lpjFile, setLpjFile] = useState<{ fileName: string; url: string } | null>(null);
  const [bastFile, setBastFile] = useState<{ fileName: string; url: string } | null>(null);
  const [finalDocFile, setFinalDocFile] = useState<{ fileName: string; url: string } | null>(null);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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
    key: 'photo' | 'support' | 'receipt' | 'lpj' | 'bast' | 'finalDoc',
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

  const handleSaveProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const pct = Math.min(100, Math.max(0, Number(percent) || 0));
    const spentNum = parseRupiahInput(spentAmount);

    if (!reportPeriod) {
      setFeedback({ type: 'err', text: 'Pilih bulan dan tahun periode laporan.' });
      return;
    }
    if (!activitySummary.trim()) {
      setFeedback({ type: 'err', text: 'Tuliskan uraian kegiatan yang sudah dilaksanakan.' });
      return;
    }
    if (spentNum > approvedBudget) {
      setFeedback({
        type: 'err',
        text: `Realisasi dana tidak boleh melebihi dana disetujui (${formatRupiahFull(approvedBudget)}).`
      });
      return;
    }

    setSaving(true);
    try {
      await onAddProgress(current.id, {
        id: `prg-${Date.now()}`,
        reportedAt: new Date().toISOString().slice(0, 10),
        reportPeriod,
        percent: pct,
        activitySummary: activitySummary.trim(),
        challenges: challenges.trim() || 'Tidak ada kendala berarti.',
        nextPlan: nextPlan.trim() || 'Melanjutkan tahap pelaksanaan sesuai jadwal.',
        spentAmount: spentNum,
        evidenceFileName: evidenceFile?.fileName,
        evidenceUrl: evidenceFile?.url,
        photoGeotag: photoGeotag.trim() || undefined,
        photoTimestamp: photoTimestamp.trim() || undefined,
        supportDocFileName: supportDocFile?.fileName,
        supportDocUrl: supportDocFile?.url
      });
      setActivitySummary('');
      setChallenges('');
      setNextPlan('');
      setSpentAmount('');
      setEvidenceFile(null);
      setSupportDocFile(null);
      setPhotoGeotag('');
      setPhotoTimestamp('');
      setFeedback({
        type: 'ok',
        text: `Laporan progres bulan ${formatMonthPeriod(reportPeriod)} berhasil disimpan.`
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan laporan progres.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddExpenseRow = () => {
    setExpenseRows((prev) => [
      ...prev,
      { id: `exp-${Date.now()}`, itemName: '', amountText: '' }
    ]);
  };

  const handleRemoveExpenseRow = (id: string) => {
    if (expenseRows.length <= 1) return;
    setExpenseRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSaveLpj = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (parsedExpenseItems.length === 0 || totalRealisasiLpj <= 0) {
      setFeedback({
        type: 'err',
        text: 'Isi minimal 1 rincian penggunaan dana beserta nominalnya.'
      });
      return;
    }
    if (totalRealisasiLpj > approvedBudget) {
      setFeedback({
        type: 'err',
        text: `Total realisasi dana (${formatRupiahFull(totalRealisasiLpj)}) melebihi total dana diterima (${formatRupiahFull(approvedBudget)}).`
      });
      return;
    }
    if (!outcomeSummary.trim()) {
      setFeedback({ type: 'err', text: 'Tuliskan ringkasan hasil dan manfaat kegiatan.' });
      return;
    }
    if (!lpjFile) {
      setFeedback({ type: 'err', text: 'Unggah dokumen LPJ terlebih dahulu.' });
      return;
    }

    setSaving(true);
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
      setFeedback({
        type: 'ok',
        text: 'Laporan Pertanggungjawaban (LPJ) berhasil dikirim untuk diperiksa oleh PT Timah Tbk.'
      });
    } catch (err) {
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
            <div className="text-slate-500">Total Dana Diterima / Disetujui</div>
            <div className="font-bold text-slate-950 text-base tabular-nums">
              {formatRupiahFull(approvedBudget)}
            </div>
          </div>
          <StatusBadge value={current.status} />
        </div>
      </div>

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
          Laporan Progres Bulanan ({current.progressReports.length})
        </button>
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
      {/* TAB 1: LAPORAN PROGRES BULANAN                                      */}
      {/* =================================================================== */}
      {activeTab === 'progres' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveProgress}
            className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl p-6 space-y-5"
          >
            <div>
              <h2 className="text-lg font-semibold text-slate-950">Kirim Laporan Progres Bulanan</h2>
              <p className="text-sm text-slate-600">
                Lengkapi progres fisik, realisasi dana, kendala, rencana berikutnya, serta bukti
                foto dan daftar hadir/dokumen kegiatan.
              </p>
            </div>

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
                  Realisasi Dana (Rp)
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

            {/* Dokumen Pendukung (Daftar Hadir Digital/QR & Dokumen Kegiatan) */}
            <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-4 space-y-2 text-sm">
              <div className="font-semibold text-slate-900">
                Dokumen Pendukung (Daftar Hadir Digital/QR & Dokumen Kegiatan)
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 font-semibold text-slate-900 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploadingKey === 'support' ? 'Mengunggah...' : 'Unggah Daftar Hadir / Dokumen'}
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

            <div className="pt-1">
              <button
                type="submit"
                disabled={saving || uploadingKey !== null}
                className="px-6 py-2.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] disabled:opacity-60 text-white text-base font-semibold cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Laporan Progres Bulanan'}
              </button>
            </div>
          </form>

          {/* Riwayat Progres Bulanan */}
          <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-950">Riwayat Laporan Progres</h2>
            {current.progressReports.length === 0 ? (
              <p className="text-sm text-slate-600">Belum ada laporan progres bulanan yang dikirim.</p>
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
                      className="border border-slate-200 rounded-lg p-4 space-y-2 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-950">
                          {item.reportPeriod ? formatMonthPeriod(item.reportPeriod) : item.reportedAt}
                        </span>
                        <span className="text-slate-500">
                          Fisik <strong>{item.percent}%</strong> · Dana <strong>{finPct}%</strong>
                        </span>
                      </div>
                      <p className="text-slate-700 leading-relaxed">{item.activitySummary}</p>
                      <div className="text-slate-600">
                        Realisasi dana:{' '}
                        <strong className="text-slate-900">{formatRupiahFull(item.spentAmount)}</strong>
                      </div>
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
          </div>
        </div>
      ) : (
        /* ================================================================= */
        /* TAB 2: LAPORAN PERTANGGUNGJAWABAN (AKHIR KEGIATAN)                */
        /* ================================================================= */
        <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-6">
          {current.lpjReport ? (
            <div className="space-y-5">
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
                    <span className="inline-flex items-center gap-1.5 text-sky-800 font-medium">
                      <FileText className="w-4 h-4" />
                      <span>Kuitansi/Nota: {current.lpjReport.receiptFileName}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 text-sky-800 font-medium">
                    <FileText className="w-4 h-4" />
                    <span>LPJ: {current.lpjReport.lpjFileName}</span>
                  </span>
                  {current.lpjReport.bastFileName && (
                    <span className="inline-flex items-center gap-1.5 text-sky-800 font-medium">
                      <FileText className="w-4 h-4" />
                      <span>BAST: {current.lpjReport.bastFileName}</span>
                    </span>
                  )}
                  {current.lpjReport.finalDocFileName && (
                    <span className="inline-flex items-center gap-1.5 text-sky-800 font-medium">
                      <FileText className="w-4 h-4" />
                      <span>Dokumentasi Akhir: {current.lpjReport.finalDocFileName}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveLpj} className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-950">
                  Laporan Pertanggungjawaban (Akhir Kegiatan)
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Lengkapi rincian penggunaan dana, ringkasan hasil dan manfaat, serta unggah
                  kuitansi/nota, dokumen LPJ, BAST, dan dokumentasi hasil akhir.
                </p>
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
                  <button
                    type="button"
                    onClick={handleAddExpenseRow}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Baris Rincian</span>
                  </button>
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
                          onChange={(e) =>
                            setExpenseRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, itemName: e.target.value } : r
                              )
                            )
                          }
                          placeholder={`Pos pengeluaran ${idx + 1} (mis. Pembelian alat / bahan)`}
                          className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                      <div className="md:col-span-4">
                        <RupiahInput
                          value={row.amountText}
                          onValueChange={(val) =>
                            setExpenseRows((prev) =>
                              prev.map((r) => (r.id === row.id ? { ...r, amountText: val } : r))
                            )
                          }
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
                    <div className="text-emerald-800 font-medium">{receiptFile.fileName}</div>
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
                  {lpjFile && <div className="text-emerald-800 font-medium">{lpjFile.fileName}</div>}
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
                  {bastFile && <div className="text-emerald-800 font-medium">{bastFile.fileName}</div>}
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
                    <div className="text-emerald-800 font-medium">{finalDocFile.fileName}</div>
                  )}
                </div>
              </div>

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
    </div>
  );
};
