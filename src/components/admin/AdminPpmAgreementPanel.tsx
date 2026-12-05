import React, { useState } from 'react';
import { CheckCircle2, FileText, PenTool, Plus, Trash2, Upload } from 'lucide-react';
import { uploadPemohonDocument } from '../../lib/pemohonApi';
import { formatTrancheLabel } from '../../lib/ppmApi';
import { PpmAgreement, PpmCase, PpmPaymentTranche } from '../../types/ppm';
import { PlanningFormModal } from './AdminPlanningStagesPanel';
import { formatRupiahFull, StatusBadge } from './AdminPrimitives';

interface AdminPpmAgreementPanelProps {
  targetCase: PpmCase;
  actorName: string;
  userRole: string;
  saving: boolean;
  onUpdateCase: (updater: (c: PpmCase) => PpmCase, okMessage: string) => Promise<void>;
}

interface DraftTrancheRow {
  id: string;
  label: string;
  percentage: string;
  milestoneCondition: string;
}

export const AdminPpmAgreementPanel: React.FC<AdminPpmAgreementPanelProps> = ({
  targetCase,
  actorName,
  userRole,
  saving,
  onUpdateCase
}) => {
  const roleLower = userRole.toLowerCase();
  const isSuperAdmin = roleLower.includes('super admin');
  const canImplement = isSuperAdmin || roleLower.includes('implementasi');
  const canDireksiSign = isSuperAdmin || roleLower.includes('direksi');

  const approvedBudget =
    targetCase.assessment?.approvedAmount || targetCase.requestedAmount || 0;
  const agreement = targetCase.agreement || null;

  // Form persiapan SPK / MoU (jika agreement belum diterbitkan)
  const [docType, setDocType] = useState<'SPK / Perjanjian Kerja Sama' | 'MoU / Kesepakatan'>(
    'SPK / Perjanjian Kerja Sama'
  );
  const [agreementNo, setAgreementNo] = useState(`SPK/${targetCase.ticketNo}`);
  const [scopeAndObligations, setScopeAndObligations] = useState(
    `Pelaksanaan kegiatan "${targetCase.title}" di ${targetCase.locationDetail}, ${targetCase.region} untuk ${targetCase.beneficiaryCount.toLocaleString('id-ID')} penerima manfaat sesuai proposal dan RAB yang disetujui.`
  );
  const [reportingTerms, setReportingTerms] = useState(
    'Mitra wajib menyampaikan laporan progres berkala beserta dokumentasi, memfasilitasi kunjungan monitoring PT Timah Tbk, dan mengirim LPJ serta BAST setelah kegiatan selesai.'
  );
  const [draftFile, setDraftFile] = useState<{ fileName: string; url: string } | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [draftTranches, setDraftTranches] = useState<DraftTrancheRow[]>([
    {
      id: 'tr-1',
      label: 'Termin 1 (Uang Muka / Awal)',
      percentage: '50',
      milestoneCondition: 'Perjanjian E-Sign lengkap (Direksi & Pemohon) dan dokumentasi terpenuhi.'
    },
    {
      id: 'tr-2',
      label: 'Termin 2 (Pelunasan / Akhir)',
      percentage: '50',
      milestoneCondition: 'Output/realisasi kegiatan terverifikasi >= 80% sesuai milestone perjanjian.'
    }
  ]);

  // Input pencairan per termin & popup konfirmasi / berhasil
  const [erpRefs, setErpRefs] = useState<Record<string, string>>({});
  const [milestoneNotes, setMilestoneNotes] = useState<Record<string, string>>({});
  const [localError, setLocalError] = useState<string | null>(null);
  const [disburseModalTranche, setDisburseModalTranche] = useState<PpmPaymentTranche | null>(null);
  const [disburseModalStep, setDisburseModalStep] = useState<'confirm' | 'success'>('confirm');
  const [disburseSuccessInfo, setDisburseSuccessInfo] = useState<{
    label: string;
    amount: number;
    refNo: string;
    note: string;
  } | null>(null);

  const totalDraftPct = draftTranches.reduce((sum, t) => sum + (Number(t.percentage) || 0), 0);

  const handleUploadDraft = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingFile(true);
    setLocalError(null);
    try {
      const uploaded = await uploadPemohonDocument(file);
      setDraftFile({ fileName: uploaded.fileName, url: uploaded.url });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal mengunggah berkas SPK/MoU.');
    } finally {
      setUploadingFile(false);
    }
  };

  const relabelRows = (rows: DraftTrancheRow[]): DraftTrancheRow[] =>
    rows.map((row, idx) => ({
      ...row,
      label: formatTrancheLabel(row.label, idx + 1, rows.length)
    }));

  const handleAddTrancheRow = () => {
    setDraftTranches((prev) => {
      const nextNum = prev.length + 1;
      return relabelRows([
        ...prev,
        {
          id: `tr-${Date.now()}`,
          label: `Termin ${nextNum}`,
          percentage: '0',
          milestoneCondition: 'Verifikasi realisasi/output sesuai milestone perjanjian.'
        }
      ]);
    });
  };

  const handleRemoveTrancheRow = (id: string) => {
    if (draftTranches.length <= 1) return;
    setDraftTranches((prev) => relabelRows(prev.filter((t) => t.id !== id)));
  };

  const handlePublishAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!agreementNo.trim() || !scopeAndObligations.trim()) {
      setLocalError('Lengkapi nomor dokumen dan ruang lingkup/hak & kewajiban perjanjian.');
      return;
    }
    if (totalDraftPct !== 100) {
      setLocalError(`Total persentase seluruh termin harus tepat 100% (saat ini ${totalDraftPct}%).`);
      return;
    }

    const builtTranches: PpmPaymentTranche[] = draftTranches.map((row, idx) => {
      const pct = Number(row.percentage) || 0;
      const amount = Math.round((approvedBudget * pct) / 100);
      return {
        id: `tranche-${Date.now()}-${idx + 1}`,
        termNumber: idx + 1,
        label: formatTrancheLabel(row.label, idx + 1, draftTranches.length),
        percentage: pct,
        amount,
        milestoneCondition: row.milestoneCondition.trim() || 'Sesuai ketentuan perjanjian.',
        status: 'Menunggu'
      };
    });

    const newAgreement: PpmAgreement = {
      docType,
      agreementNo: agreementNo.trim(),
      scopeAndObligations: scopeAndObligations.trim(),
      reportingTerms: reportingTerms.trim(),
      fileName: draftFile?.fileName,
      fileUrl: draftFile?.url,
      preparedBy: actorName,
      preparedAt: new Date().toISOString().slice(0, 10),
      direksiSign: null,
      applicantSign: null,
      tranches: builtTranches
    };

    await onUpdateCase(
      (c) => ({
        ...c,
        status: 'Menunggu E-Sign' as const,
        agreement: newAgreement,
        reviewerNote: `Dokumen ${docType} (${newAgreement.agreementNo}) telah disiapkan Bidang Implementasi. Menunggu tanda tangan E-Sign Direksi dan Penanggung Jawab Pemohon.`
      }),
      `Dokumen ${docType} (${newAgreement.agreementNo}) berhasil diterbitkan untuk tanda tangan E-Sign Direksi & Pemohon.`
    );
  };

  const handleDireksiEsign = async () => {
    if (!agreement) return;
    const code = `ESIGN-DIR-${Date.now().toString().slice(-6)}`;
    const signedAt = new Date().toISOString().slice(0, 10);

    await onUpdateCase(
      (c) => {
        if (!c.agreement) return c;
        const bothSigned = Boolean(c.agreement.applicantSign);
        return {
          ...c,
          status: bothSigned
            ? ('Siap Pencairan Termin 1' as const)
            : ('Menunggu E-Sign Pemohon' as const),
          agreement: {
            ...c.agreement,
            direksiSign: {
              signerName: actorName,
              signedAt,
              esignCode: code
            }
          },
          reviewerNote: bothSigned
            ? `E-Sign Direksi & Pemohon lengkap (${c.agreement.agreementNo}). Bidang Implementasi dapat memproses pencairan Termin 1 melalui ERP/Bank.`
            : `Direksi telah menandatangani ${c.agreement.agreementNo} (${code}). Menunggu tanda tangan E-Sign Penanggung Jawab Pemohon di Portal Pemohon.`
        };
      },
      `Dokumen ${agreement.agreementNo} berhasil ditandatangani melalui E-Sign Direksi (${code}).`
    );
  };

  const getResolvedRefNo = (tranche: PpmPaymentTranche) =>
    (erpRefs[tranche.id] || '').trim() || `ERP-TRF-${targetCase.ticketNo}-T${tranche.termNumber}`;

  const getResolvedVerifNote = (tranche: PpmPaymentTranche) =>
    (milestoneNotes[tranche.id] || '').trim() ||
    (tranche.termNumber === 1
      ? 'Dokumen kerja sama E-Sign lengkap & persyaratan administrasi pencairan terpenuhi.'
      : 'Realisasi/output terverifikasi sesuai milestone perjanjian.');

  const openDisburseConfirmModal = (tranche: PpmPaymentTranche) => {
    if (!agreement) return;
    setLocalError(null);
    setDisburseSuccessInfo(null);
    setDisburseModalStep('confirm');
    setDisburseModalTranche(tranche);
  };

  const closeDisburseModal = () => {
    if (saving) return;
    setDisburseModalTranche(null);
    setDisburseSuccessInfo(null);
    setDisburseModalStep('confirm');
  };

  const handleConfirmDisburseTranche = async () => {
    if (!agreement || !disburseModalTranche) return;
    const tranche = disburseModalTranche;
    setLocalError(null);
    const refNo = getResolvedRefNo(tranche);
    const resolvedNote = getResolvedVerifNote(tranche);
    const displayLabel = formatTrancheLabel(
      tranche.label,
      tranche.termNumber,
      agreement.tranches.length
    );

    const today = new Date().toISOString().slice(0, 10);

    await onUpdateCase(
      (c) => {
        if (!c.agreement) return c;
        const totalTranches = c.agreement.tranches.length;
        const nextTranches = c.agreement.tranches.map((t) =>
          t.id === tranche.id
            ? {
                ...t,
                label: formatTrancheLabel(t.label, t.termNumber, totalTranches),
                status: 'Dicairkan' as const,
                disbursedAt: today,
                erpReference: refNo,
                verificationNote: resolvedNote,
                processedBy: actorName
              }
            : t
        );
        const totalDisbursed = nextTranches
          .filter((t) => t.status === 'Dicairkan')
          .reduce((s, t) => s + t.amount, 0);

        return {
          ...c,
          stage: c.stage < 5 ? (5 as const) : c.stage,
          status:
            c.status === 'Proses Pencairan & SPK' ||
            c.status === 'Menunggu E-Sign' ||
            c.status === 'Menunggu E-Sign Direksi' ||
            c.status === 'Menunggu E-Sign Pemohon' ||
            c.status === 'Siap Pencairan Termin 1'
              ? ('Disetujui — Pelaksanaan' as const)
              : c.status,
          agreement: {
            ...c.agreement,
            tranches: nextTranches
          },
          disbursement: {
            processedBy: actorName,
            processedAt: today,
            agreementNo: c.agreement.agreementNo,
            disbursedAmount: totalDisbursed,
            note: `${displayLabel} dicairkan via ERP/Bank (${refNo}). Total dicairkan: ${formatRupiahFull(totalDisbursed)}.`
          },
          reviewerNote:
            tranche.termNumber === 1
              ? `Pencairan ${displayLabel} (${formatRupiahFull(tranche.amount)}) berhasil via ERP/Bank (${refNo}). Program resmi berjalan — Pemohon dapat melapor progres & Petugas Lapangan melakukan monitoring.`
              : `Pencairan ${displayLabel} (${formatRupiahFull(tranche.amount)}) berhasil diverifikasi milestone & dicairkan (${refNo}).`
        };
      },
      `${displayLabel} sebesar ${formatRupiahFull(tranche.amount)} berhasil dicairkan (${refNo}).`
    );

    setDisburseSuccessInfo({
      label: displayLabel,
      amount: tranche.amount,
      refNo,
      note: resolvedNote
    });
    setDisburseModalStep('success');
  };

  // =========================================================================
  // 1. BELUM ADA DOKUMEN PERJANJIAN -> FORM PERSIAPAN SPK/MoU & SKEMA TERMIN
  // =========================================================================
  if (!agreement) {
    return (
      <div className="border border-slate-200 rounded-xl p-5 space-y-4 text-sm">
        <div className="border-b border-slate-200 pb-3">
          <h3 className="text-base font-bold text-slate-950">
            Proses Perjanjian Kerja Sama (SPK / MoU) & Skema Pencairan Termin
          </h3>
          <p className="mt-0.5 text-slate-600">
            Bidang Implementasi menyiapkan dokumen kerja sama, menetapkan hak/kewajiban serta skema
            termin fleksibel, untuk ditandatangani melalui E-Sign oleh Direksi dan Penanggung Jawab
            Pemohon.
          </p>
        </div>

        {localError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-800">
            {localError}
          </div>
        )}

        {!canImplement ? (
          <p className="text-slate-600">
            Menunggu Bidang Implementasi (login: <strong>implementasi</strong>) menyiapkan dokumen
            SPK/MoU dan skema termin pembayaran.
          </p>
        ) : (
          <form onSubmit={handlePublishAgreement} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-800 mb-1">
                  Jenis Dokumen Kerja Sama
                </label>
                <select
                  value={docType}
                  onChange={(e) =>
                    setDocType(
                      e.target.value as 'SPK / Perjanjian Kerja Sama' | 'MoU / Kesepakatan'
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="SPK / Perjanjian Kerja Sama">SPK / Perjanjian Kerja Sama</option>
                  <option value="MoU / Kesepakatan">MoU / Kesepakatan</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-800 mb-1">
                  Nomor Dokumen Kerja Sama *
                </label>
                <input
                  type="text"
                  value={agreementNo}
                  onChange={(e) => setAgreementNo(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-medium text-slate-800 mb-1">
                  Ruang Lingkup, Target/Output & Hak/Kewajiban Mitra *
                </label>
                <textarea
                  rows={2}
                  value={scopeAndObligations}
                  onChange={(e) => setScopeAndObligations(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-medium text-slate-800 mb-1">
                  Ketentuan Pelaporan & Pencairan
                </label>
                <textarea
                  rows={2}
                  value={reportingTerms}
                  onChange={(e) => setReportingTerms(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            {/* Skema Termin Pembayaran Fleksibel */}
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-950">
                    Skema Termin Pembayaran (Total Anggaran: {formatRupiahFull(approvedBudget)})
                  </div>
                  <div className="text-slate-600">
                    Persentase dan syarat milestone dapat disesuaikan kebijakan perjanjian (total
                    harus 100%).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAddTrancheRow}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Termin</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {draftTranches.map((row, idx) => {
                  const pct = Number(row.percentage) || 0;
                  const estAmount = Math.round((approvedBudget * pct) / 100);
                  return (
                    <div
                      key={row.id}
                      className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
                    >
                      <div className="md:col-span-3">
                        <label className="block text-slate-600 mb-1">Nama Termin {idx + 1}</label>
                        <input
                          type="text"
                          value={row.label}
                          onChange={(e) =>
                            setDraftTranches((prev) =>
                              prev.map((r) => (r.id === row.id ? { ...r, label: e.target.value } : r))
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-slate-600 mb-1">Persen (%)</label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={row.percentage}
                          onChange={(e) =>
                            setDraftTranches((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, percentage: e.target.value } : r
                              )
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <span className="block text-slate-600 mb-1">Nominal</span>
                        <span className="block py-1.5 font-semibold text-slate-950 tabular-nums">
                          {formatRupiahFull(estAmount)}
                        </span>
                      </div>
                      <div className="md:col-span-4">
                        <label className="block text-slate-600 mb-1">
                          Syarat / Milestone Pencairan
                        </label>
                        <input
                          type="text"
                          value={row.milestoneCondition}
                          onChange={(e) =>
                            setDraftTranches((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? { ...r, milestoneCondition: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                        />
                      </div>
                      <div className="md:col-span-1 flex justify-end">
                        {draftTranches.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTrancheRow(row.id)}
                            className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                            aria-label="Hapus termin"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div
                className={`text-sm font-semibold ${
                  totalDraftPct === 100 ? 'text-emerald-800' : 'text-rose-700'
                }`}
              >
                Total Persentase Termin: {totalDraftPct}% {totalDraftPct === 100 ? '(Sesuai)' : '(Harus 100%)'}
              </div>
            </div>

            {/* Unggah Draft Berkas SPK/MoU */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 font-semibold text-slate-900 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploadingFile ? 'Mengunggah...' : 'Unggah Draft SPK / MoU (Opsional)'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx"
                    disabled={uploadingFile}
                    onChange={handleUploadDraft}
                    className="hidden"
                  />
                </label>
                {draftFile && (
                  <span className="text-emerald-800 font-medium">{draftFile.fileName}</span>
                )}
              </div>

              <button
                type="submit"
                disabled={saving || uploadingFile}
                className="px-5 py-2.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
              >
                Terbitkan Dokumen Kerja Sama untuk E-Sign
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  // =========================================================================
  // 2. DOKUMEN PERJANJIAN SUDAH TERBIT -> DUAL E-SIGN & PENCAIRAN TERMIN
  // =========================================================================
  const bothSigned = Boolean(agreement.direksiSign && agreement.applicantSign);
  const totalDisbursed = agreement.tranches
    .filter((t) => t.status === 'Dicairkan')
    .reduce((s, t) => s + t.amount, 0);
  const latestApplicantProgress = targetCase.progressReports[0]?.percent ?? 0;
  const latestOfficerProgress = targetCase.monitoringVisits[0]?.physicalPercent ?? 0;

  return (
    <div className="border border-slate-200 rounded-xl p-5 space-y-5 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <div className="text-slate-500 font-medium">
            {agreement.docType} · Disiapkan {agreement.preparedBy} ({agreement.preparedAt})
          </div>
          <h3 className="mt-0.5 text-base font-bold text-slate-950">
            Perjanjian {agreement.agreementNo} & Pencairan Termin
          </h3>
        </div>
        <StatusBadge
          value={bothSigned ? 'Ditandatangani Lengkap (E-Sign)' : 'Menunggu Tanda Tangan E-Sign'}
        />
      </div>

      {localError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-800">
          {localError}
        </div>
      )}

      {/* Ringkasan Hak & Kewajiban */}
      <div className="rounded-lg bg-[#FAFAF8] border border-slate-200 p-4 space-y-2">
        <div>
          <span className="font-semibold text-slate-900">Ruang Lingkup & Hak/Kewajiban:</span>{' '}
          <span className="text-slate-700">{agreement.scopeAndObligations}</span>
        </div>
        <div>
          <span className="font-semibold text-slate-900">Ketentuan Pelaporan:</span>{' '}
          <span className="text-slate-700">{agreement.reportingTerms}</span>
        </div>
        {agreement.fileName && (
          <div className="inline-flex items-center gap-1.5 text-sky-800 font-medium pt-1">
            <FileText className="w-4 h-4" />
            {agreement.fileUrl ? (
              <a href={agreement.fileUrl} target="_blank" rel="noreferrer" className="hover:underline">
                Berkas: {agreement.fileName}
              </a>
            ) : (
              <span>Berkas: {agreement.fileName}</span>
            )}
          </div>
        )}
      </div>

      {/* Status Tanda Tangan E-Sign Ganda (Direksi & Penanggung Jawab Pemohon) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-lg border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-950">E-Sign Direksi PT Timah Tbk</span>
            <StatusBadge value={agreement.direksiSign ? 'Ditandatangani' : 'Menunggu'} />
          </div>
          {agreement.direksiSign ? (
            <div className="text-slate-700 space-y-0.5">
              <div>Penanda tangan: <strong>{agreement.direksiSign.signerName}</strong></div>
              <div>
                Kode E-Sign: <code>{agreement.direksiSign.esignCode}</code> ({agreement.direksiSign.signedAt})
              </div>
            </div>
          ) : canDireksiSign ? (
            <button
              type="button"
              disabled={saving}
              onClick={handleDireksiEsign}
              className="mt-1 px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <PenTool className="w-4 h-4" />
              <span>Tanda Tangani Dokumen (E-Sign Direksi)</span>
            </button>
          ) : (
            <p className="text-slate-600">
              Menunggu tanda tangan E-Sign Direksi (login: <strong>direksi</strong>).
            </p>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-950">E-Sign Penanggung Jawab Pemohon</span>
            <StatusBadge value={agreement.applicantSign ? 'Ditandatangani' : 'Menunggu'} />
          </div>
          {agreement.applicantSign ? (
            <div className="text-slate-700 space-y-0.5">
              <div>Penanda tangan: <strong>{agreement.applicantSign.signerName}</strong></div>
              <div>
                Kode E-Sign: <code>{agreement.applicantSign.esignCode}</code> ({agreement.applicantSign.signedAt})
              </div>
            </div>
          ) : (
            <p className="text-slate-600">
              Menunggu Penanggung Jawab Pemohon menandatangani perjanjian melalui{' '}
              <strong>Portal Pemohon → Status Pengajuan → Detail</strong>.
            </p>
          )}
        </div>
      </div>

      {/* Daftar Termin Pencairan (Termin 1 & Termin Berikutnya Berbasis Milestone) */}
      <div className="space-y-3 pt-2 border-t border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-slate-950">
            Jadwal & Realisasi Pencairan Termin (ERP / Bank)
          </div>
          <div className="text-slate-700">
            Dicairkan: <strong className="text-emerald-800">{formatRupiahFull(totalDisbursed)}</strong>{' '}
            / <strong>{formatRupiahFull(approvedBudget)}</strong>
          </div>
        </div>

        <div className="space-y-3">
          {agreement.tranches.map((tranche, idx) => {
            const prevDisbursed =
              idx === 0 ? true : agreement.tranches[idx - 1].status === 'Dicairkan';
            const canDisburseNow =
              canImplement &&
              bothSigned &&
              prevDisbursed &&
              (tranche.termNumber === 1
                ? tranche.status === 'Menunggu'
                : tranche.status === 'Menunggu Verifikasi');

            return (
              <div
                key={tranche.id}
                className="rounded-lg border border-slate-200 p-4 space-y-3 bg-white"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-950">
                      {formatTrancheLabel(tranche.label, tranche.termNumber, agreement.tranches.length)}{' '}
                      ({tranche.percentage}%) —{' '}
                      <span className="tabular-nums">{formatRupiahFull(tranche.amount)}</span>
                    </div>
                    <div className="text-slate-600">Syarat/Milestone: {tranche.milestoneCondition}</div>
                  </div>
                  <StatusBadge value={tranche.status} />
                </div>

                {tranche.status === 'Dicairkan' ? (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-emerald-900 space-y-0.5">
                    <div className="inline-flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        Dicairkan pada {tranche.disbursedAt} · Ref ERP/Bank:{' '}
                        <code>{tranche.erpReference}</code>
                      </span>
                    </div>
                    {tranche.verificationNote && <div>Catatan: {tranche.verificationNote}</div>}
                  </div>
                ) : !bothSigned ? (
                  <p className="text-slate-500">
                    Pencairan terbuka setelah E-Sign Direksi dan Penanggung Jawab Pemohon lengkap.
                  </p>
                ) : !prevDisbursed ? (
                  <p className="text-slate-500">Menunggu pencairan termin sebelumnya.</p>
                ) : tranche.termNumber > 1 && tranche.status === 'Menunggu' ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-slate-700 space-y-1">
                    <div className="font-medium text-slate-900">
                      Menunggu Pengajuan Verifikasi Termin {tranche.termNumber} dari Pemohon
                    </div>
                    <p className="text-slate-600">
                      Pemohon wajib melaksanakan kegiatan dan melaporkan progres serta bukti
                      pelaksanaan melalui <strong>Portal Pemohon → Progres &amp; LPJ</strong>{' '}
                      sebelum mengajukan verifikasi Termin {tranche.termNumber}.
                    </p>
                  </div>
                ) : canDisburseNow ? (
                  <div className="space-y-2.5 pt-2 border-t border-slate-100">
                    {tranche.termNumber > 1 && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-950 space-y-1">
                        <div className="font-semibold">
                          Pengajuan Verifikasi Termin {tranche.termNumber} Diterima (
                          {tranche.verificationRequestedAt || 'Hari ini'})
                        </div>
                        <div>
                          Progres Pemohon: <strong>{latestApplicantProgress}%</strong> · Monitoring
                          Petugas Lapangan: <strong>{latestOfficerProgress}%</strong> · Laporan
                          Tercatat: <strong>{targetCase.progressReports.length} laporan</strong>.
                        </div>
                        {tranche.verificationRequestNote && (
                          <div className="text-slate-700">
                            Catatan Pemohon: {tranche.verificationRequestNote}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={erpRefs[tranche.id] || ''}
                        onChange={(e) =>
                          setErpRefs((prev) => ({ ...prev, [tranche.id]: e.target.value }))
                        }
                        placeholder={`Ref ERP/Bank (mis. ERP-TRF-${targetCase.ticketNo}-T${tranche.termNumber})`}
                        className="rounded-lg border border-slate-300 px-3 py-2"
                      />
                      <input
                        type="text"
                        value={milestoneNotes[tranche.id] || ''}
                        onChange={(e) =>
                          setMilestoneNotes((prev) => ({ ...prev, [tranche.id]: e.target.value }))
                        }
                        placeholder={
                          tranche.termNumber === 1
                            ? 'Catatan kelengkapan dokumentasi pencairan (opsional)'
                            : 'Catatan verifikasi output/realisasi milestone (opsional)'
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => openDisburseConfirmModal(tranche)}
                        className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                      >
                        {(() => {
                          const btnLabel = formatTrancheLabel(
                            tranche.label,
                            tranche.termNumber,
                            agreement.tranches.length
                          );
                          return tranche.termNumber === 1
                            ? `Cairkan ${btnLabel} (ERP/Bank)`
                            : `Verifikasi Milestone & Cairkan ${btnLabel}`;
                        })()}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-600">
                    Menunggu Bidang Implementasi (login: <strong>implementasi</strong>) memproses
                    pencairan {tranche.label}.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Popup Konfirmasi & Pesan Berhasil Pencairan Termin */}
      <PlanningFormModal
        open={Boolean(disburseModalTranche)}
        maxWidthClass="max-w-lg"
        title={
          disburseModalStep === 'success'
            ? 'Pencairan Termin Berhasil'
            : `Konfirmasi Pencairan ${
                disburseModalTranche
                  ? formatTrancheLabel(
                      disburseModalTranche.label,
                      disburseModalTranche.termNumber,
                      agreement.tranches.length
                    )
                  : ''
              }`
        }
        onClose={closeDisburseModal}
      >
        {disburseModalTranche && disburseModalStep === 'confirm' && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-700 leading-relaxed">
              Pastikan data verifikasi dan referensi transfer sudah sesuai. Apakah Anda yakin ingin
              mencairkan dana termin ini melalui ERP/Bank?
            </p>
            <div className="rounded-xl border border-slate-200 bg-[#FAFAF8] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Termin</span>
                <span className="font-semibold text-slate-950 text-right">
                  {formatTrancheLabel(
                    disburseModalTranche.label,
                    disburseModalTranche.termNumber,
                    agreement.tranches.length
                  )}{' '}
                  ({disburseModalTranche.percentage}%)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Nilai Pencairan</span>
                <span className="font-bold text-emerald-800 text-base tabular-nums">
                  {formatRupiahFull(disburseModalTranche.amount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Mitra / Pemohon</span>
                <span className="font-medium text-slate-900 text-right">
                  {targetCase.partnerName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Ref ERP/Bank</span>
                <code className="font-semibold text-slate-900">
                  {getResolvedRefNo(disburseModalTranche)}
                </code>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <span className="text-xs text-slate-500 block mb-0.5">Catatan Verifikasi</span>
                <span className="text-slate-700">
                  {getResolvedVerifNote(disburseModalTranche)}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={closeDisburseModal}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDisburseTranche}
                className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
              >
                {saving ? 'Memproses Pencairan...' : 'Ya, Cairkan Termin'}
              </button>
            </div>
          </div>
        )}

        {disburseModalStep === 'success' && disburseSuccessInfo && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 flex-shrink-0 mt-0.5" />
              <div className="space-y-1 text-emerald-950">
                <div className="font-bold text-base">Pencairan Dana Berhasil Diproses</div>
                <p className="leading-relaxed">
                  <strong>{disburseSuccessInfo.label}</strong> sebesar{' '}
                  <strong>{formatRupiahFull(disburseSuccessInfo.amount)}</strong> berhasil dicairkan
                  melalui ERP/Bank (<code>{disburseSuccessInfo.refNo}</code>).
                </p>
                <p className="text-xs text-emerald-800 pt-1">
                  Catatan: {disburseSuccessInfo.note}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={closeDisburseModal}
                className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </PlanningFormModal>
    </div>
  );
};
