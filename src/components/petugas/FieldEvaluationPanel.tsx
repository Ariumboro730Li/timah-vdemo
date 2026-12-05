import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Lock,
  Pencil,
  Sparkles
} from 'lucide-react';
import { PpmCase } from '../../types/ppm';
import { formatRupiahFull, StatusBadge } from '../admin/AdminPrimitives';

interface FieldEvaluationPanelProps {
  activeCase: PpmCase;
  saving: boolean;
  onSubmitFinalCheck: (noteText: string) => Promise<void>;
}

type EvalLayerMenu = 'lpj' | 'verifikasi' | 'hasil_evaluasi';

export const FieldEvaluationPanel: React.FC<FieldEvaluationPanelProps> = ({
  activeCase,
  saving,
  onSubmitFinalCheck
}) => {
  const [selectedMenu, setSelectedMenu] = useState<EvalLayerMenu | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [noteInput, setNoteInput] = useState(activeCase.evaluation?.fieldFinalNote || '');
  const [localError, setLocalError] = useState<string | null>(null);

  const lpj = activeCase.lpj;
  const evaluation = activeCase.evaluation;
  const hasFieldVerification = Boolean(evaluation?.fieldVerifiedBy);
  const isLocked = activeCase.status === 'Selesai' || Boolean(lpj?.kadivReviewedBy);
  const hasMonevResult = activeCase.status === 'Selesai' && Boolean(evaluation?.actualAchievement);

  const docCount = lpj
    ? [lpj.receiptFileName, lpj.lpjFileName, lpj.bastFileName, lpj.finalDocFileName].filter(Boolean)
        .length
    : 0;

  const handleFillDummyVerification = () => {
    setLocalError(null);
    setNoteInput(
      `Hasil verifikasi akhir lapangan untuk "${activeCase.title}" di ${activeCase.locationDetail}, ${activeCase.region}: seluruh output kegiatan terpasang/terlaksana 100% dalam kondisi baik, dimanfaatkan aktif oleh ${activeCase.beneficiaryCount.toLocaleString('id-ID')} penerima manfaat, serta selaras dengan LPJ dan BAST mitra.`
    );
  };

  const handleOpenVerificationLayer = () => {
    setLocalError(null);
    setNoteInput(evaluation?.fieldFinalNote || '');
    setIsEditing(!hasFieldVerification);
    setSelectedMenu('verifikasi');
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (isLocked) {
      setLocalError('Verifikasi akhir yang sudah disetujui/selesai tidak dapat diedit kembali.');
      return;
    }
    if (!noteInput.trim()) {
      setLocalError('Tuliskan catatan verifikasi akhir & kesesuaian output aktual.');
      return;
    }
    await onSubmitFinalCheck(noteInput.trim());
    setIsEditing(false);
  };

  // =========================================================================
  // LAPIS 2: MENU LAPISAN EVALUASI AKHIR PER PROGRAM
  // =========================================================================
  if (selectedMenu === null) {
    return (
      <div className="space-y-3 text-sm">
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-base font-bold text-slate-950">
              Menu Evaluasi Akhir &amp; LPJ
            </div>
            <StatusBadge value={activeCase.status} />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Pilih item di bawah untuk memeriksa berkas LPJ mitra, mengirim atau mengedit verifikasi
            kondisi &amp; output aktual lapangan, serta melihat hasil evaluasi akhir program.
          </p>
        </div>

        {/* Kartu Lapis 2 - 1: LPJ & Dokumen Akhir Mitra */}
        <button
          type="button"
          onClick={() => {
            setLocalError(null);
            setSelectedMenu('lpj');
          }}
          className="w-full text-left rounded-xl border border-slate-200 bg-white hover:border-[#072924] p-4 transition-colors cursor-pointer space-y-2.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="font-bold text-slate-950 text-sm">
                1. Ringkasan LPJ &amp; Dokumen Mitra
              </div>
              <div className="text-xs text-slate-600">
                {lpj
                  ? `Realisasi ${formatRupiahFull(lpj.totalSpent)} · ${docCount} berkas terlampir`
                  : 'Pemohon/Mitra belum mengirimkan LPJ Akhir'}
              </div>
            </div>
            <StatusBadge value={lpj ? lpj.verificationStatus : 'Menunggu'} />
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              {lpj ? `Dikirim ${lpj.submittedAt}` : 'Menunggu pengiriman LPJ dari Pemohon'}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#072924]">
              <span>Lihat LPJ &amp; Berkas</span>
              <ChevronRight className="w-4 h-4" />
            </span>
          </div>
        </button>

        {/* Kartu Lapis 2 - 2: Verifikasi Kondisi & Output Aktual (Tim Lapangan) */}
        <button
          type="button"
          onClick={handleOpenVerificationLayer}
          className="w-full text-left rounded-xl border border-slate-200 bg-white hover:border-[#072924] p-4 transition-colors cursor-pointer space-y-2.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="font-bold text-slate-950 text-sm">
                2. Verifikasi Kondisi &amp; Output Aktual Lapangan
              </div>
              <div className="text-xs text-slate-600">
                {hasFieldVerification
                  ? `Diverifikasi ${evaluation?.fieldVerifiedBy} (${evaluation?.fieldVerifiedAt})`
                  : 'Belum ada verifikasi akhir lapangan untuk program ini'}
              </div>
            </div>
            <StatusBadge
              value={
                isLocked
                  ? 'Disetujui / Selesai'
                  : hasFieldVerification
                    ? 'Terverifikasi'
                    : 'Menunggu Verifikasi'
              }
            />
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              {isLocked
                ? 'Terkunci setelah persetujuan akhir'
                : hasFieldVerification
                  ? 'Dapat dilihat atau diperbarui sebelum disetujui'
                  : 'Isi verifikasi output aktual lapangan'}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#072924]">
              <span>
                {!hasFieldVerification
                  ? 'Buat Verifikasi'
                  : isLocked
                    ? 'Lihat Verifikasi'
                    : 'Lihat / Edit Verifikasi'}
              </span>
              <ChevronRight className="w-4 h-4" />
            </span>
          </div>
        </button>

        {/* Kartu Lapis 2 - 3: Hasil Evaluasi BP / Tim Monev (jika sudah Selesai) */}
        {hasMonevResult && evaluation && (
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              setSelectedMenu('hasil_evaluasi');
            }}
            className="w-full text-left rounded-xl border border-emerald-200 bg-emerald-50/50 hover:border-emerald-500 p-4 transition-colors cursor-pointer space-y-2.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-bold text-slate-950 text-sm">
                  3. Hasil Evaluasi Akhir (BP / Tim Monev)
                </div>
                <div className="text-xs text-slate-600">
                  Disahkan {evaluation.evaluatedBy} ({evaluation.evaluatedAt})
                </div>
              </div>
              <StatusBadge value={evaluation.kpiStatus} />
            </div>
            <div className="pt-2 border-t border-emerald-100 flex items-center justify-between text-xs">
              <span className="text-emerald-900 font-medium truncate">
                {evaluation.actualAchievement}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-900 flex-shrink-0">
                <span>Lihat Hasil</span>
                <ChevronRight className="w-4 h-4" />
              </span>
            </div>
          </button>
        )}
      </div>
    );
  }

  // =========================================================================
  // LAPIS 3: DETAIL / FORM SUB-MENU EVALUASI TERPILIH
  // =========================================================================
  return (
    <div className="space-y-3.5 text-sm">
      <button
        type="button"
        onClick={() => {
          setSelectedMenu(null);
          setIsEditing(false);
          setLocalError(null);
        }}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-950 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Kembali ke Menu Evaluasi</span>
      </button>

      {localError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-800">
          {localError}
        </div>
      )}

      {/* LAPIS 3A: RINGKASAN LPJ & DOKUMEN MITRA */}
      {selectedMenu === 'lpj' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="font-bold text-slate-950">Ringkasan LPJ &amp; Dokumen Mitra</div>
            <StatusBadge value={lpj ? lpj.verificationStatus : 'Menunggu'} />
          </div>

          {!lpj ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-slate-600 text-xs">
              Pemohon/Mitra belum mengirimkan Laporan Pertanggungjawaban (LPJ) Akhir.
            </div>
          ) : (
            <div className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Total Dana Diterima</div>
                  <div className="font-bold text-slate-950 text-sm mt-0.5 tabular-nums">
                    {formatRupiahFull(
                      lpj.totalReceived ?? activeCase.assessment?.approvedAmount ?? activeCase.requestedAmount
                    )}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Total Realisasi</div>
                  <div className="font-bold text-emerald-800 text-sm mt-0.5 tabular-nums">
                    {formatRupiahFull(lpj.totalSpent)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Sisa Dana</div>
                  <div className="font-bold text-slate-950 text-sm mt-0.5 tabular-nums">
                    {formatRupiahFull(lpj.remainingBalance)}
                  </div>
                </div>
              </div>

              {lpj.expenseItems && lpj.expenseItems.length > 0 && (
                <div className="rounded-lg border border-slate-200 divide-y divide-slate-200">
                  {lpj.expenseItems.map((exp) => (
                    <div key={exp.id} className="px-3 py-2 flex justify-between gap-2">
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
                {lpj.outcomeSummary}
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <div className="font-semibold text-slate-900">Dokumen LPJ Terlampir:</div>
                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
                  {lpj.receiptFileName && (
                    <a
                      href={lpj.receiptUrl || '/dummy-kuitansi-nota-lpj.pdf'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sky-700 hover:underline font-medium"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Kuitansi: {lpj.receiptFileName}</span>
                    </a>
                  )}
                  <a
                    href={lpj.lpjUrl || '/dummy-dokumen-lpj-akhir.pdf'}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sky-700 hover:underline font-medium"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>LPJ: {lpj.lpjFileName}</span>
                  </a>
                  {lpj.bastFileName && (
                    <a
                      href={lpj.bastUrl || '/dummy-bast-kegiatan.pdf'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sky-700 hover:underline font-medium"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>BAST: {lpj.bastFileName}</span>
                    </a>
                  )}
                  {lpj.finalDocFileName && (
                    <a
                      href={lpj.finalDocUrl || '/dummy-dokumentasi-hasil-akhir.pdf'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sky-700 hover:underline font-medium"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Dokumentasi: {lpj.finalDocFileName}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* LAPIS 3B: FORM / DETAIL VERIFIKASI KONDISI & OUTPUT AKTUAL LAPANGAN */}
      {selectedMenu === 'verifikasi' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="font-bold text-slate-950">
              Verifikasi Kondisi &amp; Output Aktual Lapangan
            </div>
            <StatusBadge
              value={
                isLocked
                  ? 'Disetujui / Selesai'
                  : hasFieldVerification
                    ? 'Terverifikasi'
                    : 'Menunggu'
              }
            />
          </div>

          {!hasFieldVerification || isEditing ? (
            <form onSubmit={handleSubmitForm} className="space-y-3.5">
              {isEditing && hasFieldVerification && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-950">
                  <span className="font-semibold">Mengedit Catatan Verifikasi Akhir</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(false);
                      setNoteInput(evaluation?.fieldFinalNote || '');
                      setLocalError(null);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 font-semibold cursor-pointer"
                  >
                    Batal Edit
                  </button>
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="font-medium text-slate-800">
                    Catatan Verifikasi Akhir &amp; Kesesuaian Output Aktual *
                  </label>
                  <button
                    type="button"
                    onClick={handleFillDummyVerification}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#072924]" />
                    <span>Dummy Verifikasi</span>
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Pastikan hasil kegiatan benar-benar selesai, dimanfaatkan penerima manfaat, dan catat masukan untuk evaluasi PT Timah."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-lg bg-[#072924] hover:bg-[#0B3B34] disabled:opacity-60 text-white text-base font-semibold cursor-pointer"
              >
                {saving
                  ? 'Mengirim...'
                  : hasFieldVerification
                    ? 'Simpan Perubahan Verifikasi Akhir'
                    : 'Kirim Verifikasi Output Aktual ke Tim Evaluasi'}
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              {isLocked && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 flex items-start gap-2">
                  <Lock className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                  <span>
                    Verifikasi akhir sudah dikunci karena LPJ telah disetujui Kepala Divisi /
                    program berstatus Selesai dan tidak dapat diedit kembali.
                  </span>
                </div>
              )}

              <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>
                    Diverifikasi oleh {evaluation?.fieldVerifiedBy} ({evaluation?.fieldVerifiedAt})
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed pt-1">
                  {evaluation?.fieldFinalNote}
                </p>
              </div>

              {!isLocked && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setNoteInput(evaluation?.fieldFinalNote || '');
                      setIsEditing(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#072924] hover:bg-[#0B3B34] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Verifikasi</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* LAPIS 3C: HASIL EVALUASI AKHIR (BP / TIM MONEV) */}
      {selectedMenu === 'hasil_evaluasi' && evaluation && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-1.5 font-bold text-slate-950 text-sm">
              <ClipboardCheck className="w-4 h-4 text-emerald-700" />
              <span>Hasil Evaluasi Akhir (BP / Tim Monev)</span>
            </div>
            <StatusBadge value={evaluation.kpiStatus} />
          </div>

          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 space-y-1 text-emerald-950">
            <div className="font-semibold">
              Disahkan oleh {evaluation.evaluatedBy} · {evaluation.evaluatedAt}
            </div>
            <div>
              <strong>Target KPI:</strong> {evaluation.targetKpi}
            </div>
          </div>

          <div className="space-y-2 text-slate-700">
            <div>
              <strong className="text-slate-900 block">Capaian Aktual:</strong>
              <span>{evaluation.actualAchievement}</span>
            </div>
            {evaluation.benefitsSummary && (
              <div>
                <strong className="text-slate-900 block">Manfaat &amp; Dampak Program:</strong>
                <span>{evaluation.benefitsSummary}</span>
              </div>
            )}
            {evaluation.challengesSummary && (
              <div>
                <strong className="text-slate-900 block">Kendala Pelaksanaan:</strong>
                <span>{evaluation.challengesSummary}</span>
              </div>
            )}
            {evaluation.lessonsLearned && (
              <div>
                <strong className="text-slate-900 block">Pembelajaran &amp; Rekomendasi:</strong>
                <span>{evaluation.lessonsLearned}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
