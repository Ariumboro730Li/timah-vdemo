import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  FileText,
  PenTool,
  Sparkles
} from 'lucide-react';
import { ActiveSession, OPERATIONAL_REGIONS } from '../../lib/auth';
import { uploadPemohonDocument } from '../../lib/pemohonApi';
import {
  calculateRemainingBalance,
  createDefaultPumkDocuments,
  evaluatePumkLoanHealth,
  mutatePumkFlow,
  nowStampWib
} from '../../lib/pumkApi';
import {
  PUMK_STAGE_LABELS,
  PumkCase,
  PumkDocumentItem,
  PumkFlowSnapshot
} from '../../types/pumk';
import { PlanningFormModal } from '../admin/AdminPlanningStagesPanel';
import { formatRupiahFull, StatusBadge } from '../admin/AdminPrimitives';
import { formatRupiahInputValue, parseRupiahInput, RupiahInput } from '../RupiahInput';

interface PumkSubmissionFormProps {
  session: ActiveSession;
  onFlowUpdated: (next: PumkFlowSnapshot) => void;
  onSubmittedSuccess?: (createdRegNo: string) => void;
}

export const PumkSubmissionForm: React.FC<PumkSubmissionFormProps> = ({
  session,
  onFlowUpdated,
  onSubmittedSuccess
}) => {
  const [saving, setSaving] = useState(false);
  const [uploadingDocId, setUploadingDocId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState(false);
  const [submittedSuccessCase, setSubmittedSuccessCase] = useState<{
    regNo: string;
    businessName: string;
    requestedAmount: number;
    status: string;
  } | null>(null);

  const [applicantForm, setApplicantForm] = useState('Kelompok Masyarakat');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [repName, setRepName] = useState(session.name);
  const [repIdNo, setRepIdNo] = useState('');
  const [authorityBasis, setAuthorityBasis] = useState('');

  const [businessName, setBusinessName] = useState('');
  const [sector, setSector] = useState('');
  const [region, setRegion] = useState<string>(
    OPERATIONAL_REGIONS.includes(session.regionOrUnit as (typeof OPERATIONAL_REGIONS)[number])
      ? session.regionOrUnit
      : OPERATIONAL_REGIONS[1]
  );
  const [businessAddress, setBusinessAddress] = useState('');
  const [operatingDuration, setOperatingDuration] = useState('');
  const [legalForm, setLegalForm] = useState('NIB Usaha Mikro & Kecil');
  const [legalityNo, setLegalityNo] = useState('');
  const [legalityExpiry, setLegalityExpiry] = useState('2029-12-31');

  const [productsServices, setProductsServices] = useState('');
  const [capacityVolume, setCapacityVolume] = useState('');
  const [salesChannelCustomers, setSalesChannelCustomers] = useState('');
  const [workerCount, setWorkerCount] = useState('6');
  const [monthlyRevenue, setMonthlyRevenue] = useState('');
  const [monthlyCost, setMonthlyCost] = useState('');
  const [otherFinancing, setOtherFinancing] = useState('Tidak ada');

  const [requestedAmount, setRequestedAmount] = useState('');
  const [tenorMonths, setTenorMonths] = useState('18');
  const [purpose, setPurpose] = useState('');
  const [budgetBreakdown, setBudgetBreakdown] = useState('');
  const [scheduleNeed, setScheduleNeed] = useState('Januari 2027');
  const [repaymentSource, setRepaymentSource] = useState('Arus kas hasil penjualan usaha bulanan');
  const [bankName, setBankName] = useState('Bank Sumsel Babel');
  const [bankAccount, setBankAccount] = useState('');
  const [bankAccountHolder, setBankAccountHolder] = useState(session.name);

  const [declTruth, setDeclTruth] = useState(true);
  const [declSurvey, setDeclSurvey] = useState(true);
  const [declData, setDeclData] = useState(true);
  const [newDocs, setNewDocs] = useState<PumkDocumentItem[]>(() => createDefaultPumkDocuments());

  const handleFillDummyForm = () => {
    const today = new Date().toISOString().slice(0, 10);
    setApplicantForm('Pelaku UMKM');
    setAddress('Desa Gunung Muda, Kec. Belinyu, Kab. Bangka');
    setPhone('081234567890');
    setEmail('pemohon@contoh.id');
    setRepName(session.name);
    setRepIdNo('1901051408860099');
    setAuthorityBasis('Pemilik & Pengelola Usaha Aktif');

    setBusinessName('Sentra Amplang & Terasi Khas Bangka Belinyu');
    setSector('Kuliner Olahan Laut');
    setRegion('Kabupaten Bangka');
    setBusinessAddress('Jl. Raya Belinyu No. 27, Kab. Bangka');
    setOperatingDuration('3 tahun');
    setLegalForm('NIB Usaha Mikro & P-IRT');
    setLegalityNo('NIB-1901059982311');
    setLegalityExpiry('2030-06-30');

    setProductsServices('Amplang tenggiri, kerupuk kemplang panggang & terasi kemasan');
    setCapacityVolume('500 kg olahan / bulan');
    setSalesChannelCustomers('Toko oleh-oleh Pangkalpinang, Belinyu & marketplace');
    setWorkerCount('8');
    setMonthlyRevenue(formatRupiahInputValue('32000000'));
    setMonthlyCost(formatRupiahInputValue('20500000'));
    setOtherFinancing('Tidak ada pinjaman berjalan');

    setRequestedAmount(formatRupiahInputValue('40000000'));
    setTenorMonths('18');
    setPurpose('Pengadaan mesin pengaduk adonan, oven pengering & stok ikan tenggiri');
    setBudgetBreakdown(
      'Mixer adonan stainless Rp 12 Jt; Oven pengering Rp 14 Jt; Stok bahan baku & kemasan Rp 14 Jt.'
    );
    setScheduleNeed('Januari 2027');
    setRepaymentSource('Margin penjualan bulanan (±Rp 11,5 Jt/bln)');
    setBankName('Bank Sumsel Babel');
    setBankAccount('14109988712');
    setBankAccountHolder(session.name);

    setDeclTruth(true);
    setDeclSurvey(true);
    setDeclData(true);
    setNewDocs((prev) =>
      prev.map((d) => ({
        ...d,
        status: 'Menunggu Pemeriksaan',
        fileName: `${d.id}-lampiran.pdf`,
        uploadedAt: today
      }))
    );
  };

  const handleUploadNewDoc = async (docId: string, file: File | undefined) => {
    if (!file) return;
    setUploadingDocId(docId);
    try {
      const uploaded = await uploadPemohonDocument(file);
      const today = new Date().toISOString().slice(0, 10);
      setNewDocs((prev) =>
        prev.map((d) =>
          d.id === docId
            ? {
                ...d,
                status: 'Menunggu Pemeriksaan',
                fileName: uploaded.fileName,
                fileUrl: uploaded.url,
                uploadedAt: today
              }
            : d
        )
      );
    } catch {
      setFeedback({ type: 'err', text: 'Gagal mengunggah dokumen pendukung.' });
    } finally {
      setUploadingDocId(null);
    }
  };

  const handleSubmitNewPumk = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseRupiahInput(requestedAmount);
    if (!businessName.trim() || amt <= 0) {
      setFeedback({ type: 'err', text: 'Nama usaha dan jumlah dana yang diminta wajib diisi.' });
      return;
    }
    if (!declTruth || !declSurvey || !declData) {
      setFeedback({ type: 'err', text: 'Seluruh pernyataan pemohon wajib disetujui.' });
      return;
    }
    setFeedback(null);
    setPendingConfirm(true);
  };

  const handleConfirmSubmitNewPumk = async () => {
    const amt = parseRupiahInput(requestedAmount);
    const submittedBusiness = businessName.trim();
    setSaving(true);
    setFeedback(null);
    const stamp = nowStampWib();
    const tenor = Math.max(3, Number(tenorMonths) || 12);

    try {
      let generatedRegNo = '';
      const next = await mutatePumkFlow((latest) => {
        const regNo = `PUMK-2026-${String(latest.cases.length + 1).padStart(3, '0')}`;
        generatedRegNo = regNo;
        const created: PumkCase = {
          id: `pumk-case-${Date.now()}`,
          regNo,
          applicantUsername: session.identifier,
          applicantName: session.name,
          stage: 1,
          status: 'Pengajuan Masuk',
          createdAt: stamp,
          updatedAt: stamp,
          identity: {
            applicantName: session.name,
            applicantForm,
            address: address.trim() || region,
            phone: phone.trim() || '-',
            email: email.trim() || '-',
            representativeName: repName.trim() || session.name,
            representativeIdNo: repIdNo.trim() || '-',
            authorityBasis: authorityBasis.trim() || 'Pemilik Usaha'
          },
          businessProfile: {
            businessName: submittedBusiness,
            sector: sector.trim() || 'UMKM',
            region,
            businessAddress: businessAddress.trim() || address.trim() || region,
            operatingDuration: operatingDuration.trim() || '2 tahun',
            legalForm,
            legalityNo: legalityNo.trim() || '-',
            legalityExpiry
          },
          businessCondition: {
            productsServices: productsServices.trim() || submittedBusiness,
            capacityVolume: capacityVolume.trim() || '-',
            salesChannelCustomers: salesChannelCustomers.trim() || '-',
            workerCount: Math.max(1, Number(workerCount) || 1),
            monthlyRevenue: parseRupiahInput(monthlyRevenue),
            monthlyCost: parseRupiahInput(monthlyCost),
            otherFinancing: otherFinancing.trim() || 'Tidak ada'
          },
          fundingRequest: {
            requestedAmount: amt,
            tenorMonths: tenor,
            purpose: purpose.trim() || 'Modal kerja & pengadaan sarana usaha',
            budgetBreakdown: budgetBreakdown.trim() || purpose.trim(),
            scheduleNeed,
            repaymentSource,
            bankName,
            bankAccount: bankAccount.trim() || '-',
            bankAccountHolder: bankAccountHolder.trim() || session.name
          },
          declarations: {
            dataTruth: declTruth,
            surveyConsent: declSurvey,
            dataProcessingConsent: declData,
            signedAt: stamp
          },
          documents: newDocs,
          installments: [],
          collectibility: 'Lancar',
          partnerTier: 'Rintisan',
          coachingLogs: [],
          collectionLogs: [],
          history: [
            {
              id: `h-pmh-${Date.now()}`,
              stage: 1,
              action: 'Pengajuan Pendanaan PUMK Dikirim',
              actorName: session.name,
              actorRole: 'Pemohon',
              timestamp: stamp,
              tone: 'slate',
              note: `Pengajuan ${regNo} sebesar ${formatRupiahFull(amt)} (${tenor} bulan).`
            }
          ]
        };

        return {
          ...latest,
          updatedAt: new Date().toISOString(),
          cases: [created, ...latest.cases]
        };
      });
      onFlowUpdated(next);
      setPendingConfirm(false);
      setSubmittedSuccessCase({
        regNo: generatedRegNo,
        businessName: submittedBusiness,
        requestedAmount: amt,
        status: 'Pengajuan Masuk'
      });
      setBusinessName('');
      setRequestedAmount('');
      setMonthlyRevenue('');
      setMonthlyCost('');
      setPurpose('');
      setNewDocs(createDefaultPumkDocuments());
    } catch (err) {
      setPendingConfirm(false);
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim pengajuan PUMK.'
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmitNewPumk}
      className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-5 text-sm"
    >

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

      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-bold text-slate-950">Formulir Pengajuan Pendanaan UMKM (PUMK)</h2>
          <p className="text-slate-600">
            Meliputi Identitas, Profil &amp; Legalitas Usaha, Kondisi Usaha, Permohonan Dana, Pernyataan, dan Dokumen Pendukung.
          </p>
        </div>
        <button
          type="button"
          onClick={handleFillDummyForm}
          className="px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-[#072924]" />
          <span>Dummy PUMK</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2 font-bold text-slate-900">1. Identitas Pemohon</div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Bentuk Pemohon</label>
          <select
            value={applicantForm}
            onChange={(e) => setApplicantForm(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
          >
            <option value="Perorangan">Perorangan</option>
            <option value="Pelaku UMKM">Pelaku UMKM</option>
            <option value="Kelompok Masyarakat">Kelompok Masyarakat</option>
            <option value="Lembaga / Koperasi">Lembaga / Koperasi</option>
          </select>
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Nama Wakil &amp; Dasar Kewenangan</label>
          <input
            type="text"
            value={repName}
            onChange={(e) => setRepName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">NIK Wakil</label>
          <input
            type="text"
            value={repIdNo}
            onChange={(e) => setRepIdNo(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">No Telepon &amp; Email</label>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0812..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>

        <div className="md:col-span-2 font-bold text-slate-900 pt-2">2. Profil &amp; Legalitas Usaha</div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Nama Usaha *</label>
          <input
            type="text"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Bidang / Sektor Usaha</label>
          <input
            type="text"
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Wilayah Lokasi Usaha</label>
          <select
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
          >
            {OPERATIONAL_REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Nomor NIB / Legalitas Usaha</label>
          <input
            type="text"
            value={legalityNo}
            onChange={(e) => setLegalityNo(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>

        <div className="md:col-span-2 font-bold text-slate-900 pt-2">3. Kondisi Usaha &amp; 4. Permohonan Dana</div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Produk / Jasa &amp; Omzet Bulanan</label>
          <RupiahInput
            value={monthlyRevenue}
            onValueChange={setMonthlyRevenue}
            placeholder="30.000.000"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Biaya Operasional Bulanan</label>
          <RupiahInput
            value={monthlyCost}
            onValueChange={setMonthlyCost}
            placeholder="19.000.000"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Jumlah Dana Diminta *</label>
          <RupiahInput
            value={requestedAmount}
            onValueChange={setRequestedAmount}
            placeholder="40.000.000"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Tenor Rencana Pengembalian (Bulan)</label>
          <input
            type="number"
            value={tenorMonths}
            onChange={(e) => setTenorMonths(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block font-medium text-slate-700 mb-1">Tujuan Penggunaan &amp; Rincian Kebutuhan</label>
          <textarea
            rows={2}
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Bank &amp; No Rekening Penerima</label>
          <input
            type="text"
            value={bankAccount}
            onChange={(e) => setBankAccount(e.target.value)}
            placeholder="Nomor Rekening"
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Atas Nama Rekening</label>
          <input
            type="text"
            value={bankAccountHolder}
            onChange={(e) => setBankAccountHolder(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
      </div>

      <div className="space-y-2 pt-2 border-t border-slate-200">
        <div className="font-bold text-slate-900">Pernyataan &amp; Dokumen Pendukung</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {newDocs.map((doc) => (
            <div
              key={doc.id}
              className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-medium text-slate-900">{doc.label}</div>
                <div className="text-slate-500 truncate">{doc.fileName || 'Belum diunggah'}</div>
              </div>
              <label className="px-2.5 py-1.5 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 font-semibold cursor-pointer flex-shrink-0">
                {uploadingDocId === doc.id ? 'Unggah...' : 'Pilih File'}
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => handleUploadNewDoc(doc.id, e.target.files?.[0])}
                />
              </label>
            </div>
          ))}
        </div>
        <label className="flex items-start gap-2 pt-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={declTruth && declSurvey && declData}
            onChange={(e) => {
              setDeclTruth(e.target.checked);
              setDeclSurvey(e.target.checked);
              setDeclData(e.target.checked);
            }}
            className="mt-0.5 accent-[#072924]"
          />
          <span>
            Saya menyatakan seluruh data &amp; dokumen benar, bersedia dilakukan verifikasi &amp; survei
            lapangan geotag, serta menyetujui pemrosesan data sesuai ketentuan PT Timah Tbk.
          </span>
        </label>
      </div>

      <div className="flex justify-end pt-3 border-t border-slate-200">
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Mengirim...' : 'Kirim Pengajuan Pendanaan PUMK'}
        </button>
      </div>

      {/* Popup Konfirmasi Sebelum Kirim */}
      <PlanningFormModal
        open={pendingConfirm}
        title="Konfirmasi Pengajuan Pendanaan PUMK"
        maxWidthClass="max-w-lg"
        onClose={() => {
          if (!saving) setPendingConfirm(false);
        }}
      >
        <div className="space-y-4 text-sm">
          <p className="text-slate-700">
            Pastikan data pengajuan pendanaan usaha berikut sudah benar sebelum dikirim ke PT Timah Tbk:
          </p>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
            <div>
              <span className="text-slate-500">Nama Usaha:</span>{' '}
              <strong className="text-slate-950">{businessName.trim()}</strong>
            </div>
            <div>
              <span className="text-slate-500">Pemohon / Bentuk:</span>{' '}
              <strong className="text-slate-950">
                {session.name} ({applicantForm})
              </strong>
            </div>
            <div>
              <span className="text-slate-500">Wilayah Lokasi:</span>{' '}
              <strong className="text-slate-950">{region}</strong>
            </div>
            <div>
              <span className="text-slate-500">Dana Diminta:</span>{' '}
              <strong className="text-slate-950">
                {formatRupiahFull(parseRupiahInput(requestedAmount))}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">Tenor Pengembalian:</span>{' '}
              <strong className="text-slate-950">{tenorMonths} bulan</strong>
            </div>
            <div>
              <span className="text-slate-500">Dokumen Terlampir:</span>{' '}
              <strong className="text-slate-950">
                {newDocs.filter((d) => Boolean(d.fileName)).length}/{newDocs.length} berkas
              </strong>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={saving}
              onClick={() => setPendingConfirm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
            >
              Periksa Ulang
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirmSubmitNewPumk}
              className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
            >
              {saving ? 'Mengirim...' : 'Ya, Kirim Pengajuan'}
            </button>
          </div>
        </div>
      </PlanningFormModal>

      {/* Popup Sukses Setelah Submit */}
      <PlanningFormModal
        open={submittedSuccessCase !== null}
        title="Pengajuan PUMK Berhasil Dikirim"
        maxWidthClass="max-w-md"
        onClose={() => {
          const reg = submittedSuccessCase?.regNo || '';
          setSubmittedSuccessCase(null);
          if (reg) onSubmittedSuccess?.(reg);
        }}
      >
        {submittedSuccessCase && (
          <div className="space-y-4 text-sm">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
              <CheckCircle2 className="w-6 h-6 text-emerald-700 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-base">Pengajuan Anda telah teregistrasi!</div>
                <p>
                  Nomor Registrasi:{' '}
                  <strong className="font-mono">{submittedSuccessCase.regNo}</strong>
                </p>
                <p className="text-emerald-900">
                  {submittedSuccessCase.businessName} ({formatRupiahFull(submittedSuccessCase.requestedAmount)}) —
                  status saat ini <strong>{submittedSuccessCase.status}</strong>.
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  const reg = submittedSuccessCase.regNo;
                  setSubmittedSuccessCase(null);
                  onSubmittedSuccess?.(reg);
                }}
                className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
              >
                Lihat Daftar Pengajuan
              </button>
            </div>
          </div>
        )}
      </PlanningFormModal>
    </form>
  );
};

interface PumkCaseDetailModalProps {
  pumkCase: PumkCase | null;
  session: ActiveSession;
  onClose: () => void;
  onFlowUpdated: (next: PumkFlowSnapshot) => void;
}

export const PumkCaseDetailModal: React.FC<PumkCaseDetailModalProps> = ({
  pumkCase,
  session,
  onClose,
  onFlowUpdated
}) => {
  const [saving, setSaving] = useState(false);
  const [uploadingDocId, setUploadingDocId] = useState<string | null>(null);
  const [payRefMap, setPayRefMap] = useState<Record<string, string>>({});
  const [esignAgreed, setEsignAgreed] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'data' | 'dokumen' | 'tahapan'>('data');

  useEffect(() => {
    if (!pumkCase) return;
    setFeedback(null);
    setEsignAgreed(false);
    const needsAction =
      pumkCase.status === 'Perlu Dilengkapi' ||
      pumkCase.status === 'Ditolak — Pembinaan' ||
      pumkCase.status === 'Akad & Pencairan' ||
      pumkCase.stage >= 5;
    setActiveTab(needsAction ? 'tahapan' : 'data');
  }, [pumkCase?.id]);

  if (!pumkCase) return null;

  const handleUploadCaseDocument = async (caseId: string, docId: string, file: File | undefined) => {
    if (!file) return;
    setUploadingDocId(docId);
    try {
      const uploaded = await uploadPemohonDocument(file);
      const today = new Date().toISOString().slice(0, 10);
      const next = await mutatePumkFlow((latest) => ({
        ...latest,
        updatedAt: new Date().toISOString(),
        cases: latest.cases.map((c) =>
          c.id !== caseId
            ? c
            : {
                ...c,
                documents: c.documents.map((d) =>
                  d.id === docId
                    ? {
                        ...d,
                        status: 'Menunggu Pemeriksaan',
                        fileName: uploaded.fileName,
                        fileUrl: uploaded.url,
                        uploadedAt: today
                      }
                    : d
                )
              }
        )
      }));
      onFlowUpdated(next);
      setFeedback({ type: 'ok', text: `Dokumen ${uploaded.fileName} berhasil diperbarui.` });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal mengunggah ulang dokumen.' });
    } finally {
      setUploadingDocId(null);
    }
  };

  const handleResubmitRevisedCase = async (target: PumkCase, actionLabel: string) => {
    setSaving(true);
    setFeedback(null);
    const stamp = nowStampWib();
    try {
      const next = await mutatePumkFlow((latest) => ({
        ...latest,
        updatedAt: new Date().toISOString(),
        cases: latest.cases.map((c) =>
          c.id !== target.id
            ? c
            : {
                ...c,
                stage: 1,
                status: 'Pengajuan Masuk',
                updatedAt: stamp,
                documents: c.documents.map((d) =>
                  d.status === 'Perlu Perbaikan' || d.status === 'Belum Diunggah'
                    ? { ...d, status: 'Menunggu Pemeriksaan' }
                    : d
                ),
                history: [
                  {
                    id: `h-resub-${Date.now()}`,
                    stage: 1,
                    action: actionLabel,
                    actorName: session.name,
                    actorRole: 'Pemohon',
                    timestamp: stamp,
                    tone: 'sky'
                  },
                  ...c.history
                ]
              }
        )
      }));
      onFlowUpdated(next);
      setFeedback({ type: 'ok', text: `${target.regNo} berhasil dikirim ulang ke Verifikator PUMK.` });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal mengirim ulang pengajuan.' });
    } finally {
      setSaving(false);
    }
  };

  const handleApplicantESign = async (target: PumkCase) => {
    if (!esignAgreed) {
      setFeedback({ type: 'err', text: 'Centang persetujuan akad sebelum melakukan E-Sign.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    const stamp = nowStampWib();
    try {
      const next = await mutatePumkFlow((latest) => ({
        ...latest,
        updatedAt: new Date().toISOString(),
        cases: latest.cases.map((c) =>
          c.id !== target.id || !c.contract
            ? c
            : {
                ...c,
                updatedAt: stamp,
                contract: {
                  ...c.contract,
                  applicantSign: { name: session.name, signedAt: stamp }
                },
                history: [
                  {
                    id: `h-esgn-pmh-${Date.now()}`,
                    stage: 4,
                    action: 'E-Sign Akad oleh Pemohon Selesai',
                    actorName: session.name,
                    actorRole: 'Pemohon',
                    timestamp: stamp,
                    tone: 'emerald'
                  },
                  ...c.history
                ]
              }
        )
      }));
      onFlowUpdated(next);
      setEsignAgreed(false);
      setFeedback({ type: 'ok', text: 'E-Sign Akad Pemohon berhasil direkam.' });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal menyimpan E-Sign Akad.' });
    } finally {
      setSaving(false);
    }
  };

  const handlePayInstallmentVa = async (target: PumkCase, instId: string, termNumber: number) => {
    setSaving(true);
    setFeedback(null);
    const stamp = nowStampWib();
    const today = new Date().toISOString().slice(0, 10);
    const refInput =
      (payRefMap[instId] || '').trim() || `TRF-VA-${target.regNo.slice(-3)}-T${termNumber}`;

    try {
      const next = await mutatePumkFlow((latest) => ({
        ...latest,
        updatedAt: new Date().toISOString(),
        cases: latest.cases.map((c) => {
          if (c.id !== target.id) return c;
          const nextInstallments = c.installments.map((inst) =>
            inst.id !== instId
              ? inst
              : {
                  ...inst,
                  status: 'Lunas' as const,
                  paidAt: today,
                  paidAmount: inst.totalDue,
                  paymentRef: refInput,
                  verifiedBy: 'Otomatis Sistem VA'
                }
          );
          const allPaid =
            nextInstallments.length > 0 && nextInstallments.every((i) => i.status === 'Lunas');
          const nextHealth = evaluatePumkLoanHealth({ ...c, installments: nextInstallments });

          return {
            ...c,
            stage: allPaid ? 6 : 5,
            status: allPaid
              ? 'Lunas — Evaluasi Kelanjutan'
              : nextHealth.isBermasalah
              ? 'Dalam Penanganan / Restrukturisasi'
              : 'Aktif — Pembayaran Angsuran',
            collectibility: nextHealth.collectibility,
            updatedAt: stamp,
            installments: nextInstallments,
            history: [
              {
                id: `h-pay-${Date.now()}`,
                stage: allPaid ? 6 : 5,
                action: allPaid
                  ? `Pembayaran VA Angsuran ke-${termNumber} Lunas (Pinjaman Lunas Penuh)`
                  : `Pembayaran VA Angsuran ke-${termNumber} Lunas Otomatis`,
                actorName: session.name,
                actorRole: 'Pemohon · Sistem VA',
                timestamp: stamp,
                tone: 'emerald',
                note: allPaid
                  ? `Ref VA: ${refInput}. Seluruh angsuran telah lunas dan masuk tahap Evaluasi Kelanjutan (Graduation / Repeat Financing).`
                  : `Ref VA: ${refInput}. Pembayaran terkonfirmasi otomatis melalui Virtual Account.`
              },
              ...c.history
            ]
          };
        })
      }));
      onFlowUpdated(next);
      setFeedback({
        type: 'ok',
        text: `Pembayaran VA angsuran ke-${termNumber} (${refInput}) berhasil dan langsung tercatat Lunas.`
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal memproses pembayaran Virtual Account.' });
    } finally {
      setSaving(false);
    }
  };

  const loanHealth = evaluatePumkLoanHealth(pumkCase);

  return (
    <PlanningFormModal
      open={true}
      title={`Detail Pendanaan PUMK · ${pumkCase.regNo}`}
      maxWidthClass="max-w-[95vw] xl:max-w-[1440px] h-[90vh]"
      bodyClassName="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden text-sm"
      onClose={onClose}
      headerExtra={<StatusBadge value={pumkCase.status} />}
      stickySubheader={
        <div className="space-y-3">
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

          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs font-mono text-slate-500">
                {pumkCase.regNo} · Pendanaan UMKM · {pumkCase.businessProfile.region}
              </div>
              <h2 className="mt-0.5 text-xl font-bold text-slate-950">
                {pumkCase.businessProfile.businessName}
              </h2>
              <div className="mt-1.5 flex flex-wrap gap-1.5 items-center">
                <StatusBadge value={`Tier ${pumkCase.partnerTier}`} />
                {pumkCase.stage >= 5 && (
                  <StatusBadge value={`Kolektibilitas ${loanHealth.collectibility}`} />
                )}
                {pumkCase.stage >= 5 && loanHealth.maxDpd > 0 && (
                  <span className="text-xs font-mono font-semibold text-rose-700">
                    Maks. DPD {loanHealth.maxDpd} hari
                  </span>
                )}
              </div>
            </div>
            {pumkCase.contract && (
              <div className="text-right text-xs sm:text-sm">
                <div className="text-slate-500">Nomor Virtual Account (VA)</div>
                <div className="font-mono text-base font-bold text-sky-900">
                  {pumkCase.contract.vaNumber}
                </div>
                <div className="text-slate-600">Akad: {pumkCase.contract.contractNo}</div>
              </div>
            )}
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-4 py-3 grid grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-slate-500">Plafon Diminta</div>
              <div className="mt-0.5 font-bold text-slate-950 tabular-nums">
                {formatRupiahFull(pumkCase.fundingRequest.requestedAmount)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Plafon Disetujui</div>
              <div className="mt-0.5 font-bold text-emerald-700 tabular-nums">
                {pumkCase.contract?.principalAmount || pumkCase.committeeDecision?.approvedPlafon
                  ? formatRupiahFull(
                      pumkCase.contract?.principalAmount ||
                        pumkCase.committeeDecision?.approvedPlafon ||
                        0
                    )
                  : 'Menunggu persetujuan'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Tenor</div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {pumkCase.contract?.tenorMonths || pumkCase.fundingRequest.tenorMonths} bulan
              </div>
            </div>
            <div>
              <div className="text-slate-500">Sisa Baki Debet</div>
              <div className="mt-0.5 font-bold text-slate-950 tabular-nums">
                {pumkCase.stage >= 5
                  ? formatRupiahFull(calculateRemainingBalance(pumkCase))
                  : '-'}
              </div>
            </div>
          </div>

          {/* 3 Tab Navigasi Detail */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'data', label: 'Data Pengajuan' },
                {
                  id: 'dokumen',
                  label: `Dokumen Pendukung (${pumkCase.documents.length})`
                },
                { id: 'tahapan', label: 'Tahapan & Aksi' }
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold border cursor-pointer transition-colors ${
                  activeTab === t.id
                    ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      }
    >
      {/* Sisi Kiri: Detail Pengajuan / Dokumen / Tahapan & Aksi (scroll terpisah) */}
      <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-6 space-y-5">

        {/* TAB 1: DATA PENGAJUAN LENGKAP (5 BAGIAN BAB 1.A) */}
        {activeTab === 'data' && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1. Identitas Pemohon */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                  1. Identitas Pemohon
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Nama Pemohon</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-950">{pumkCase.identity.applicantName}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Bentuk Pemohon</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900">{pumkCase.identity.applicantForm}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Nama Wakil / Pengurus</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900">{pumkCase.identity.representativeName}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">NIK Wakil</div>
                    <div className="mt-0.5 text-sm font-mono font-medium text-slate-900">{pumkCase.identity.representativeIdNo}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Telepon</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900">{pumkCase.identity.phone}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Email</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900 break-all">{pumkCase.identity.email}</div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-xs font-medium text-slate-500">Dasar Kewenangan</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900 leading-relaxed">{pumkCase.identity.authorityBasis}</div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-xs font-medium text-slate-500">Alamat Pemohon</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900 leading-relaxed">{pumkCase.identity.address}</div>
                  </div>
                </div>
              </div>

              {/* 2. Profil & Legalitas Usaha */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                  2. Profil &amp; Legalitas Usaha
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
                  <div className="sm:col-span-2">
                    <div className="text-xs font-medium text-slate-500">Nama Usaha</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-950">{pumkCase.businessProfile.businessName}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Bidang / Sektor</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900">{pumkCase.businessProfile.sector}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Lama Beroperasi</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900">{pumkCase.businessProfile.operatingDuration}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Wilayah Operasi</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900">{pumkCase.businessProfile.region}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Bentuk Legalitas</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900">{pumkCase.businessProfile.legalForm}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">No. NIB / Legalitas</div>
                    <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900">{pumkCase.businessProfile.legalityNo}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Masa Berlaku</div>
                    <div className="mt-0.5 text-sm font-mono text-slate-900">{pumkCase.businessProfile.legalityExpiry || '-'}</div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-xs font-medium text-slate-500">Alamat Lokasi Usaha</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900 leading-relaxed">{pumkCase.businessProfile.businessAddress}</div>
                  </div>
                </div>
              </div>

              {/* 3. Kondisi Usaha */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                  3. Kondisi Usaha
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
                  <div className="sm:col-span-2">
                    <div className="text-xs font-medium text-slate-500">Produk / Jasa Utama</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-950 leading-relaxed">{pumkCase.businessCondition.productsServices}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Kapasitas / Volume</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900">{pumkCase.businessCondition.capacityVolume}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Jumlah Anggota / Pekerja</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-900">{pumkCase.businessCondition.workerCount} orang</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Omzet Bulanan</div>
                    <div className="mt-0.5 text-sm font-bold text-slate-950 tabular-nums">
                      {formatRupiahFull(pumkCase.businessCondition.monthlyRevenue)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Biaya Operasional Bulanan</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                      {formatRupiahFull(pumkCase.businessCondition.monthlyCost)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Estimasi Laba Bersih / Bln</div>
                    <div className="mt-0.5 text-sm font-bold text-emerald-700 tabular-nums">
                      {formatRupiahFull(
                        Math.max(
                          0,
                          pumkCase.businessCondition.monthlyRevenue -
                            pumkCase.businessCondition.monthlyCost
                        )
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Pembiayaan Lain Berjalan</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900">{pumkCase.businessCondition.otherFinancing}</div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-xs font-medium text-slate-500">Cara Penjualan &amp; Pelanggan</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900 leading-relaxed">{pumkCase.businessCondition.salesChannelCustomers}</div>
                  </div>
                </div>
              </div>

              {/* 4. Permohonan Pendanaan & Rekening */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                  4. Permohonan Pendanaan &amp; Rekening
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Jumlah Dana Diminta</div>
                    <div className="mt-0.5 text-sm font-bold text-slate-950 tabular-nums">
                      {formatRupiahFull(pumkCase.fundingRequest.requestedAmount)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Tenor Rencana</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-900">{pumkCase.fundingRequest.tenorMonths} bulan</div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-xs font-medium text-slate-500">Tujuan Penggunaan Dana</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-950 leading-relaxed">{pumkCase.fundingRequest.purpose}</div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-xs font-medium text-slate-500">Rincian Kebutuhan</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900 leading-relaxed">{pumkCase.fundingRequest.budgetBreakdown}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Jadwal Kebutuhan</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900">{pumkCase.fundingRequest.scheduleNeed}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Sumber Pengembalian</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900 leading-relaxed">{pumkCase.fundingRequest.repaymentSource}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Bank &amp; No. Rekening</div>
                    <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900">
                      {pumkCase.fundingRequest.bankName} · {pumkCase.fundingRequest.bankAccount}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Atas Nama Rekening</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-900">{pumkCase.fundingRequest.bankAccountHolder}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* 5. Pernyataan Pemohon */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 text-sm flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1.5">
                <div className="text-base font-bold text-slate-950">5. Pernyataan Pemohon</div>
                <div className="text-sm text-slate-700 flex flex-wrap gap-x-5 gap-y-1">
                  <span>{pumkCase.declarations.dataTruth ? '✓ Kebenaran data' : '✗ Kebenaran data'}</span>
                  <span>
                    {pumkCase.declarations.surveyConsent
                      ? '✓ Kesediaan verifikasi & survei geotag'
                      : '✗ Survei geotag'}
                  </span>
                  <span>
                    {pumkCase.declarations.dataProcessingConsent
                      ? '✓ Persetujuan pemrosesan data'
                      : '✗ Pemrosesan data'}
                  </span>
                </div>
              </div>
              <div className="text-xs font-mono text-slate-500">
                Disetujui: {pumkCase.declarations.signedAt}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: DOKUMEN PENDUKUNG (BAB 1.B) */}
        {activeTab === 'dokumen' && (
          <div className="space-y-3">
            <div className="text-sm text-slate-600">
              Daftar dokumen pendukung pengajuan Pendanaan PUMK beserta status pemeriksaan administrasi.
            </div>
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 bg-white">
              {pumkCase.documents.map((doc) => {
                const canUpload =
                  pumkCase.status === 'Pengajuan Masuk' || pumkCase.status === 'Perlu Dilengkapi';
                return (
                  <div
                    key={doc.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-slate-500 flex-shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900">{doc.label}</div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {doc.fileUrl ? (
                            <a
                              href={doc.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sky-800 hover:underline font-medium"
                            >
                              {doc.fileName || 'Lihat Berkas'}
                            </a>
                          ) : (
                            <span>{doc.fileName || 'Belum diunggah'}</span>
                          )}
                          {doc.uploadedAt ? ` · Diunggah ${doc.uploadedAt}` : ''}
                        </div>
                        {doc.note && <div className="text-xs text-amber-800 mt-0.5">{doc.note}</div>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <StatusBadge value={doc.status} />
                      {canUpload && (
                        <label className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer">
                          {uploadingDocId === doc.id ? 'Mengunggah...' : 'Unggah / Ganti'}
                          <input
                            type="file"
                            className="hidden"
                            onChange={(e) =>
                              handleUploadCaseDocument(pumkCase.id, doc.id, e.target.files?.[0])
                            }
                          />
                        </label>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: TAHAPAN, AKSI, HASIL PENILAIAN & RIWAYAT */}
        {activeTab === 'tahapan' && (
          <div className="space-y-5">
            {/* Progress 6 Tahap */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {PUMK_STAGE_LABELS.map((st) => {
                const done =
                  st.stage < pumkCase.stage ||
                  pumkCase.status === 'Graduation (Naik Kelas)' ||
                  pumkCase.status === 'Repeat Financing';
                const current =
                  st.stage === pumkCase.stage &&
                  pumkCase.status !== 'Graduation (Naik Kelas)' &&
                  pumkCase.status !== 'Repeat Financing';
                return (
                  <div
                    key={st.stage}
                    className={`rounded-lg border px-2.5 py-2 ${
                      done
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : current
                        ? 'border-[#0B1F33] bg-[#0B1F33] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-500'
                    }`}
                  >
                    <div className="font-bold">
                      {st.title}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Ringkasan Hasil Pemeriksaan, 5C, Survei Geotag, Komite bila tersedia */}
            {(pumkCase.adminVerification ||
              pumkCase.fiveC ||
              pumkCase.fieldSurvey ||
              pumkCase.committeeDecision) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {pumkCase.adminVerification && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
                    <div className="font-bold text-slate-900">
                      Pemeriksaan Awal ({pumkCase.adminVerification.decision})
                    </div>
                    <div className="text-slate-700">{pumkCase.adminVerification.note}</div>
                    <div className="text-slate-500">
                      Oleh {pumkCase.adminVerification.verifiedBy} · {pumkCase.adminVerification.verifiedAt}
                    </div>
                  </div>
                )}
                {pumkCase.fiveC && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
                    <div className="font-bold text-slate-900">
                      Analisis 5C (Skor {pumkCase.fiveC.creditScore}/100 · DSR {pumkCase.fiveC.dsrPct}%)
                    </div>
                    <div className="text-slate-700">{pumkCase.fiveC.note}</div>
                    <div className="text-slate-500">
                      Analis: {pumkCase.fiveC.analystName} · {pumkCase.fiveC.analyzedAt}
                    </div>
                  </div>
                )}
                {pumkCase.fieldSurvey && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
                    <div className="font-bold text-slate-900">
                      Survei Lapangan ({pumkCase.fieldSurvey.baSurveyNo} ·{' '}
                      {pumkCase.fieldSurvey.recommendation})
                    </div>
                    <div className="text-slate-700">{pumkCase.fieldSurvey.conditionSummary}</div>
                    <div className="text-slate-500">
                      Geotag {pumkCase.fieldSurvey.geotagLat}, {pumkCase.fieldSurvey.geotagLng} ·{' '}
                      {pumkCase.fieldSurvey.officerName}
                    </div>
                  </div>
                )}
                {pumkCase.committeeDecision && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
                    <div className="font-bold text-slate-900">
                      Keputusan Komite ({pumkCase.committeeDecision.decision})
                    </div>
                    <div className="text-slate-700">{pumkCase.committeeDecision.note}</div>
                    <div className="text-slate-500">
                      Oleh {pumkCase.committeeDecision.decidedBy} · {pumkCase.committeeDecision.decidedAt}
                    </div>
                  </div>
                )}
              </div>
            )}

        {/* Aksi 1: Perlu Dilengkapi */}
        {pumkCase.status === 'Perlu Dilengkapi' && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3 text-sm">
            <div className="font-bold text-amber-950 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              <span>Pengajuan Perlu Dilengkapi</span>
            </div>
            <div className="text-amber-900">{pumkCase.adminVerification?.note}</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {pumkCase.documents.map((d) => (
                <div
                  key={d.id}
                  className="rounded-lg bg-white border border-amber-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{d.label}</div>
                    <div className="text-slate-500">
                      {d.status} · {d.fileName || '-'}
                    </div>
                  </div>
                  <label className="px-2.5 py-1 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 font-semibold cursor-pointer flex-shrink-0">
                    {uploadingDocId === d.id ? '...' : 'Unggah'}
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) =>
                        handleUploadCaseDocument(pumkCase.id, d.id, e.target.files?.[0])
                      }
                    />
                  </label>
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                handleResubmitRevisedCase(pumkCase, 'Kelengkapan Berkas Dikirim Ulang Pemohon')
              }
              className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white text-xs font-semibold cursor-pointer"
            >
              Lengkapi &amp; Kirim Ulang ke Verifikator PUMK
            </button>
          </div>
        )}

        {/* Aksi 2: Ditolak — Pembinaan */}
        {pumkCase.status === 'Ditolak — Pembinaan' && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 space-y-2.5 text-sm">
            <div className="font-bold text-rose-950">
              Keputusan Komite: Ditolak &amp; Diarahkan Pembinaan
            </div>
            <div className="text-rose-900">{pumkCase.committeeDecision?.note}</div>
            {pumkCase.committeeDecision?.coachingPlan && (
              <div className="rounded-lg bg-white border border-rose-200 p-3 text-xs text-slate-800">
                <strong>Program Pembinaan:</strong> {pumkCase.committeeDecision.coachingPlan}
              </div>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                handleResubmitRevisedCase(pumkCase, 'Pengajuan Ulang Setelah Pembinaan')
              }
              className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white text-xs font-semibold cursor-pointer"
            >
              Ajukan Ulang Setelah Mengikuti Pembinaan
            </button>
          </div>
        )}

        {/* Aksi 3: Akad & E-Sign Pemohon */}
        {pumkCase.status === 'Akad & Pencairan' && pumkCase.contract && (
          <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-3 text-sm">
            <div className="font-bold text-slate-950 flex items-center gap-2">
              <PenTool className="w-4 h-4 text-[#0B1F33]" />
              <span>Akad Pendanaan PUMK ({pumkCase.contract.contractNo})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-white rounded-lg border border-sky-200 p-3">
              <div>
                Plafon Disetujui: <strong>{formatRupiahFull(pumkCase.contract.principalAmount)}</strong>
              </div>
              <div>
                Angsuran/Bln: <strong>{formatRupiahFull(pumkCase.contract.monthlyInstallment)}</strong>
              </div>
              <div>
                Virtual Account: <strong className="font-mono">{pumkCase.contract.vaNumber}</strong>
              </div>
            </div>
            {pumkCase.contract.applicantSign ? (
              <div className="text-xs text-emerald-800 font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Anda sudah menandatangani akad pada {pumkCase.contract.applicantSign.signedAt}.
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="flex items-start gap-2 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={esignAgreed}
                    onChange={(e) => setEsignAgreed(e.target.checked)}
                    className="mt-0.5 accent-[#072924]"
                  />
                  <span>
                    Saya menyetujui seluruh ketentuan Akad Pendanaan PUMK, jadwal angsuran melalui Virtual
                    Account {pumkCase.contract.vaNumber}, dan melakukan tanda tangan elektronik secara sah.
                  </span>
                </label>
                <button
                  type="button"
                  disabled={saving || !esignAgreed}
                  onClick={() => handleApplicantESign(pumkCase)}
                  className="px-4 py-2 rounded-lg bg-[#072924] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Tanda Tangani Akad (E-Sign Pemohon)
                </button>
              </div>
            )}
          </div>
        )}

        {/* Aksi 4: Jadwal & Konfirmasi Pembayaran Angsuran VA */}
        {pumkCase.stage >= 5 && pumkCase.installments.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-slate-950 flex items-center gap-2 text-sm">
                <CreditCard className="w-4 h-4 text-[#0B1F33]" />
                <span>Jadwal &amp; Pembayaran Angsuran VA ({pumkCase.contract?.vaNumber})</span>
              </div>
              <div className="text-xs text-slate-600">
                Sisa Pokok: <strong>{formatRupiahFull(calculateRemainingBalance(pumkCase))}</strong>
              </div>
            </div>
            {loanHealth.earlyWarningActive && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs ${
                  loanHealth.isBermasalah
                    ? 'border-rose-200 bg-rose-50 text-rose-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {loanHealth.earlyWarningMessage}
              </div>
            )}
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3">Angsuran</th>
                    <th className="py-2.5 px-3">Jatuh Tempo</th>
                    <th className="py-2.5 px-3 text-right">Tagihan VA</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Pembayaran VA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loanHealth.installments.map((inst) => (
                    <tr key={inst.id}>
                      <td className="py-2.5 px-3 font-semibold">Ke-{inst.termNumber}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{inst.dueDate}</td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                        {formatRupiahFull(inst.totalDue)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge value={inst.effectiveStatus} />
                          {inst.dpd > 0 && (
                            <span className="font-mono font-semibold text-rose-700">
                              DPD {inst.dpd} hari
                            </span>
                          )}
                          {inst.effectiveStatus === 'Jatuh Tempo' && inst.dpd === 0 && (
                            <span className="font-mono text-amber-800">
                              {inst.daysUntilDue === 0 ? 'Hari ini' : `H-${inst.daysUntilDue}`}
                            </span>
                          )}
                        </div>
                        {inst.paymentRef && (
                          <div className="font-mono text-slate-500 mt-0.5">{inst.paymentRef}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {inst.effectiveStatus === 'Lunas' ? (
                          <span className="text-emerald-700 font-semibold">Lunas ({inst.paidAt})</span>
                        ) : inst.effectiveStatus === 'Menunggu Verifikasi' ? (
                          <span className="text-amber-700 font-medium">Menunggu Cek Admin PUMK</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="text"
                              value={payRefMap[inst.id] || ''}
                              onChange={(e) =>
                                setPayRefMap((prev) => ({ ...prev, [inst.id]: e.target.value }))
                              }
                              placeholder="No Ref Transfer VA"
                              className="w-32 rounded border border-slate-300 px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() =>
                                handlePayInstallmentVa(pumkCase, inst.id, inst.termNumber)
                              }
                              className="px-2.5 py-1 rounded bg-[#0B1F33] text-white font-semibold cursor-pointer"
                            >
                              Bayar VA
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {pumkCase.graduation && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2 text-xs text-emerald-950">
            <div className="font-bold text-sm">
              Hasil Penilaian Final &amp; Kelanjutan Usaha: {pumkCase.graduation.outcome} (Tier:{' '}
              {pumkCase.graduation.newTier})
            </div>
            <div>{pumkCase.graduation.note}</div>
            {pumkCase.graduation.finalAssessment && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                {[
                  {
                    label: 'Usaha sudah mandiri',
                    ok: pumkCase.graduation.finalAssessment.businessIndependent
                  },
                  {
                    label: 'Omzet dan kapasitas usaha meningkat',
                    ok: pumkCase.graduation.finalAssessment.revenueCapacityGrew
                  },
                  {
                    label: 'Riwayat pembayaran baik',
                    ok: pumkCase.graduation.finalAssessment.goodPaymentHistory
                  },
                  {
                    label: 'Siap diarahkan ke pembiayaan perbankan',
                    ok: pumkCase.graduation.finalAssessment.readyForBankFinancing
                  }
                ].map((ind) => (
                  <div
                    key={ind.label}
                    className="rounded-lg bg-white border border-emerald-200 px-2.5 py-1.5 flex items-center justify-between gap-2"
                  >
                    <span>{ind.label}</span>
                    <span className="font-bold">{ind.ok ? 'Ya' : 'Belum'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

          </div>
        )}
      </div>

      {/* Sisi Kanan: Riwayat Proses PUMK — scroll terpisah */}
      <aside className="lg:w-[320px] xl:w-[340px] flex-shrink-0 min-h-0 overflow-y-auto p-5 lg:border-l lg:border-slate-200 bg-[#FAFAF8]/60 space-y-3 text-sm">
        <div className="text-base font-bold text-slate-950">Riwayat Proses PUMK</div>
        {pumkCase.history.length === 0 ? (
          <div className="text-slate-500">Belum ada catatan aktivitas.</div>
        ) : (
          <div className="space-y-2.5">
            {pumkCase.history.map((h) => {
              const toneMap = {
                emerald: 'border-emerald-200 bg-emerald-50/80',
                amber: 'border-amber-200 bg-amber-50/80',
                rose: 'border-rose-200 bg-rose-50/80',
                sky: 'border-sky-200 bg-sky-50/80',
                slate: 'border-slate-200 bg-white'
              };
              return (
                <div key={h.id} className={`rounded-lg border p-3.5 space-y-1 ${toneMap[h.tone]}`}>
                  <div className="font-semibold text-slate-900">
                    {h.action}
                  </div>
                  <div className="text-slate-700 font-medium">
                    {h.actorName} ({h.actorRole})
                  </div>
                  <div className="text-xs text-slate-500 font-mono">{h.timestamp}</div>
                  {h.note && (
                    <p className="text-sm text-slate-700 pt-1.5 border-t border-slate-200/70 leading-relaxed">
                      {h.note}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </aside>
    </PlanningFormModal>
  );
};
