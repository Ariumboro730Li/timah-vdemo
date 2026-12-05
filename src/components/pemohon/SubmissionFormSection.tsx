import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Trash2, Upload } from 'lucide-react';
import { ActiveSession, OPERATIONAL_REGIONS } from '../../lib/auth';
import { uploadPemohonDocument } from '../../lib/pemohonApi';
import { formatRupiahFull } from '../admin/AdminPrimitives';
import {
  formatIntegerInputValue,
  formatRupiahInputValue,
  IntegerInput,
  parseIntegerInput,
  parseRupiahInput,
  RupiahInput
} from '../RupiahInput';
import { PemohonSubmission, SubmissionDocument, SubmissionType } from '../../types/pemohon';
import { PpmCase, PpmProgramPlan } from '../../types/ppm';
import { PumkFlowSnapshot } from '../../types/pumk';
import { PlanningFormModal } from '../admin/AdminPlanningStagesPanel';
import { PpmProposalForm } from './PpmProposalForm';
import { PumkSubmissionForm } from './PumkApplicantSection';

interface SubmissionFormSectionProps {
  ownerUsername: string;
  partnerName: string;
  defaultRegion: string;
  openPpmPrograms: PpmProgramPlan[];
  session?: ActiveSession;
  initialType?: SubmissionType;
  onPumkFlowUpdated?: (next: PumkFlowSnapshot) => void;
  onSubmitCreated: (submission: PemohonSubmission) => Promise<void>;
  onPpmCaseCreated: (ppmCase: PpmCase) => Promise<void>;
  onGoToStatusTable?: () => void;
}

const TYPE_OPTIONS: {
  type: SubmissionType;
  title: string;
  description: string;
  categories: string[];
}[] = [
  {
    type: 'Bantuan Sosial',
    title: 'Pengajuan Bantuan',
    description:
      'Untuk bantuan sosial, tanggap darurat bencana, pendidikan, kesehatan, keagamaan, atau perbaikan sarana umum.',
    categories: [
      'Sarana Umum',
      'Bencana & Tanggap Darurat',
      'Pendidikan',
      'Kesehatan',
      'Keagamaan',
      'Sosial Kemasyarakatan'
    ]
  },
  {
    type: 'Program PPM',
    title: 'Pengajuan Program PPM',
    description:
      'Untuk program pemberdayaan masyarakat jangka menengah seperti pelatihan, peralatan usaha bersama, atau lingkungan.',
    categories: [
      'Kemandirian Ekonomi',
      'Pendidikan & Pelatihan',
      'Kesehatan Masyarakat',
      'Lingkungan & Pesisir',
      'Infrastruktur Desa'
    ]
  },
  {
    type: 'Pendanaan UMKM',
    title: 'Pengajuan Pendanaan UMKM',
    description:
      'Untuk pinjaman modal kerja atau pengadaan alat usaha mikro, kecil, dan koperasi (Program PUMK).',
    categories: [
      'Pengolahan Perikanan',
      'Kuliner & Makanan Ringan',
      'Pertanian & Perkebunan',
      'Kerajinan & Konveksi',
      'Perdagangan & Jasa'
    ]
  }
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function todayShortId(): string {
  return new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export const SubmissionFormSection: React.FC<SubmissionFormSectionProps> = ({
  ownerUsername,
  partnerName,
  defaultRegion,
  openPpmPrograms,
  session,
  initialType,
  onPumkFlowUpdated,
  onSubmitCreated,
  onPpmCaseCreated,
  onGoToStatusTable
}) => {
  const [selectedType, setSelectedType] = useState<SubmissionType>(initialType || 'Program PPM');
  useEffect(() => {
    if (initialType) setSelectedType(initialType);
  }, [initialType]);
  const activeMeta = TYPE_OPTIONS.find((item) => item.type === selectedType) || TYPE_OPTIONS[0];
  const [selectedProgramId, setSelectedProgramId] = useState<string>(openPpmPrograms[0]?.id || '');
  const activeProgram =
    openPpmPrograms.find((p) => p.id === selectedProgramId) || openPpmPrograms[0] || null;

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(activeMeta.categories[0]);
  const [isEmergency, setIsEmergency] = useState(false);
  const [region, setRegion] = useState(defaultRegion || OPERATIONAL_REGIONS[0]);
  const [locationDetail, setLocationDetail] = useState('');
  const [requestedAmount, setRequestedAmount] = useState('');
  const [beneficiaryCount, setBeneficiaryCount] = useState('');
  const [summary, setSummary] = useState('');

  // Khusus Pendanaan UMKM
  const [businessName, setBusinessName] = useState('');
  const [nibNumber, setNibNumber] = useState('');
  const [monthlyRevenue, setMonthlyRevenue] = useState('');
  const [tenorMonths, setTenorMonths] = useState('24');

  // Upload Proposal & Dokumen
  const [documents, setDocuments] = useState<SubmissionDocument[]>([]);
  const [docLabel, setDocLabel] = useState('Proposal Pengajuan');
  const [uploading, setUploading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingSubmission, setPendingSubmission] = useState<PemohonSubmission | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState<{
    ticketNo: string;
    title: string;
    status: string;
  } | null>(null);

  const handleSelectType = (nextType: SubmissionType) => {
    setSelectedType(nextType);
    const nextMeta = TYPE_OPTIONS.find((item) => item.type === nextType) || TYPE_OPTIONS[0];
    setCategory(nextMeta.categories[0]);
    setIsEmergency(false);
    setErrorMessage(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setErrorMessage(null);
    try {
      const uploaded = await uploadPemohonDocument(file);
      const nextDoc: SubmissionDocument = {
        id: `doc-${Date.now()}`,
        label: docLabel.trim() || 'Dokumen Pendukung',
        fileName: uploaded.fileName,
        sizeLabel: uploaded.sizeLabel,
        uploadedAt: todayIso(),
        url: uploaded.url
      };
      setDocuments((prev) => [...prev, nextDoc]);
      setDocLabel('Dokumen Pendukung');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengunggah dokumen.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveDoc = (id: string) => {
    setDocuments((prev) => prev.filter((doc) => doc.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const amountNum = parseRupiahInput(requestedAmount);
    const beneficiaryNum = parseIntegerInput(beneficiaryCount) || 1;

    if (!title.trim()) {
      setErrorMessage('Tuliskan judul pengajuan dengan jelas.');
      return;
    }
    if (!locationDetail.trim()) {
      setErrorMessage('Lengkapi alamat atau desa/kelurahan lokasi kegiatan.');
      return;
    }
    if (!amountNum || amountNum <= 0) {
      setErrorMessage('Masukkan perkiraan nominal dana yang diajukan.');
      return;
    }
    if (selectedType === 'Program PPM' && activeProgram) {
      if (amountNum > activeProgram.budgetRkap) {
        setErrorMessage(
          `Dana yang diajukan tidak boleh melebihi pagu program yang dipilih (${formatRupiahFull(
            activeProgram.budgetRkap
          )}).`
        );
        return;
      }
      if (!beneficiaryCount.trim() || beneficiaryNum <= 0) {
        setErrorMessage('Masukkan perkiraan jumlah penerima manfaat.');
        return;
      }
      if (beneficiaryNum > activeProgram.targetBeneficiaries) {
        setErrorMessage(
          `Jumlah penerima manfaat tidak boleh melebihi batas perencanaan program (maksimal ${activeProgram.targetBeneficiaries.toLocaleString('id-ID')} orang).`
        );
        return;
      }
    }
    if (selectedType === 'Pendanaan UMKM' && !businessName.trim()) {
      setErrorMessage('Tuliskan nama usaha UMKM atau koperasi Anda.');
      return;
    }
    if (!summary.trim()) {
      setErrorMessage('Jelaskan secara singkat tujuan dan manfaat pengajuan Anda.');
      return;
    }
    if (documents.length === 0) {
      setErrorMessage('Unggah minimal 1 berkas proposal atau surat permohonan terlebih dahulu.');
      return;
    }

    const prefix =
      selectedType === 'Bantuan Sosial'
        ? 'BANT'
        : selectedType === 'Program PPM'
        ? 'PPM'
        : 'UMKM';
    const ticketNo = `${prefix}-2026-${String(Math.floor(100 + Math.random() * 899))}`;
    const todayDate = todayIso();
    const todayDisplay = todayShortId();

    const newSubmission: PemohonSubmission = {
      id: `sub-${Date.now()}`,
      ticketNo,
      ownerUsername,
      type: selectedType,
      title: title.trim(),
      category,
      isEmergency: selectedType === 'Bantuan Sosial' ? isEmergency : undefined,
      region,
      locationDetail: locationDetail.trim(),
      requestedAmount: amountNum,
      beneficiaryCount: beneficiaryNum,
      tenorMonths: selectedType === 'Pendanaan UMKM' ? Number(tenorMonths) || 24 : undefined,
      businessName: selectedType === 'Pendanaan UMKM' ? businessName.trim() : undefined,
      nibNumber: selectedType === 'Pendanaan UMKM' ? nibNumber.trim() : undefined,
      monthlyRevenue:
        selectedType === 'Pendanaan UMKM' ? parseRupiahInput(monthlyRevenue) : undefined,
      summary: summary.trim(),
      submittedAt: todayDate,
      status: 'Menunggu Verifikasi',
      currentStage: 'Pemeriksaan Berkas Awal',
      reviewerNote:
        'Pengajuan Anda sudah kami terima dan masuk antrean pemeriksaan berkas oleh tim CSR & TJSL PT Timah Tbk.',
      timeline: [
        {
          step: 'Pengajuan Diterima',
          date: todayDisplay,
          status: 'selesai',
          note: `Nomor tiket ${ticketNo} diterbitkan.`
        },
        {
          step: 'Pemeriksaan Berkas',
          date: 'Sedang Antre',
          status: 'aktif',
          note: 'Tim akan memeriksa kelengkapan proposal dan dokumen pendukung.'
        },
        {
          step: 'Survei Lapangan',
          date: 'Menunggu',
          status: 'menunggu',
          note: 'Kunjungan lokasi oleh petugas lapangan jika berkas lengkap.'
        },
        {
          step: 'Penilaian & Hasil Seleksi',
          date: 'Menunggu',
          status: 'menunggu',
          note: 'Keputusan persetujuan akan tampil pada menu Hasil Seleksi.'
        },
        {
          step: selectedType === 'Pendanaan UMKM' ? 'Pencairan & Pendampingan' : 'Pelaksanaan & LPJ',
          date: 'Menunggu',
          status: 'menunggu',
          note: 'Penyaluran dana dan pelaporan kegiatan.'
        }
      ],
      documents,
      requirements: documents.map((doc, idx) => ({
        id: `req-${Date.now()}-${idx}`,
        name: doc.label,
        instruction: 'Berkas yang diunggah saat pengajuan.',
        status: 'Menunggu Pemeriksaan',
        fileName: doc.fileName,
        url: doc.url,
        uploadedAt: doc.uploadedAt
      })),
      progressReports: [],
      lpjReport: null
    };

    setPendingSubmission(newSubmission);
  };

  const handleConfirmSubmit = async () => {
    if (!pendingSubmission) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await onSubmitCreated(pendingSubmission);
      const doneTicket = pendingSubmission.ticketNo;
      const doneTitle = pendingSubmission.title;
      const doneStatus = pendingSubmission.status;
      setPendingSubmission(null);
      setSubmittedSuccess({ ticketNo: doneTicket, title: doneTitle, status: doneStatus });
      setTitle('');
      setLocationDetail('');
      setRequestedAmount('');
      setBeneficiaryCount('');
      setSummary('');
      setBusinessName('');
      setNibNumber('');
      setMonthlyRevenue('');
      setDocuments([]);
      setDocLabel('Proposal Pengajuan');
    } catch (err) {
      setPendingSubmission(null);
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengirim pengajuan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-950">Buat Pengajuan</h1>
        <p className="mt-1 text-base text-slate-600">
          Pilih jenis pengajuan yang sesuai dengan kebutuhan Anda, lengkapi data, lalu unggah
          proposal atau surat permohonan.
        </p>
      </div>

      {/* Pilihan 3 Jenis Pengajuan */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {TYPE_OPTIONS.map((item) => {
          const active = item.type === selectedType;
          return (
            <button
              key={item.type}
              type="button"
              onClick={() => handleSelectType(item.type)}
              className={`text-left rounded-xl border p-5 transition-colors cursor-pointer ${
                active
                  ? 'border-[#0B1F33] bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300'
              }`}
            >
              <div className="text-base font-semibold">{item.title}</div>
              <p
                className={`mt-1.5 text-sm leading-relaxed ${
                  active ? 'text-slate-200' : 'text-slate-600'
                }`}
              >
                {item.description}
              </p>
            </button>
          );
        })}
      </div>

      {selectedType === 'Program PPM' ? (
        <PpmProposalForm
          ownerUsername={ownerUsername}
          partnerName={partnerName}
          defaultRegion={defaultRegion}
          openPpmPrograms={openPpmPrograms}
          onPpmCaseCreated={onPpmCaseCreated}
          onGoToStatusTable={onGoToStatusTable}
        />
      ) : selectedType === 'Pendanaan UMKM' && session ? (
        <PumkSubmissionForm
          session={session}
          onFlowUpdated={(next) => onPumkFlowUpdated?.(next)}
          onSubmittedSuccess={() => onGoToStatusTable?.()}
        />
      ) : (
        <>
          {errorMessage && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {errorMessage}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-6"
          >
        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-lg font-semibold text-slate-950">{activeMeta.title}</h2>
          <p className="mt-1 text-sm text-slate-600">
            Isi informasi utama di bawah ini menggunakan bahasa yang sederhana dan mudah dipahami.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Judul Pengajuan <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                selectedType === 'Bantuan Sosial'
                  ? 'Contoh: Bantuan Perbaikan Atap Masjid Al-Hidayah Desa Air Ruai'
                  : 'Contoh: Modal Kerja Pengolahan Kerupuk Ikan UMKM Maju Bersama'
              }
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Kategori / Bidang
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 bg-white focus:border-slate-900 focus:outline-none"
            >
              {activeMeta.categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Wilayah Kabupaten / Kota
            </label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 bg-white focus:border-slate-900 focus:outline-none"
            >
              {OPERATIONAL_REGIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Alamat Lengkap Lokasi Kegiatan / Usaha <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={locationDetail}
              onChange={(e) => setLocationDetail(e.target.value)}
              placeholder="Contoh: Dusun II RT 04, Desa Gunung Muda, Kecamatan Belinyu"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              {selectedType === 'Pendanaan UMKM'
                ? 'Plafon Dana yang Diajukan (Rp)'
                : 'Perkiraan Dana yang Diajukan (Rp)'}{' '}
              <span className="text-rose-600">*</span>
            </label>
            <RupiahInput
              value={requestedAmount}
              onValueChange={setRequestedAmount}
              placeholder="50.000.000"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              {selectedType === 'Pendanaan UMKM'
                ? 'Jumlah Tenaga Kerja / Anggota'
                : 'Perkiraan Jumlah Penerima Manfaat (Orang)'}
            </label>
            <IntegerInput
              value={beneficiaryCount}
              onValueChange={setBeneficiaryCount}
              placeholder="100"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          {selectedType === 'Bantuan Sosial' && (
            <div className="md:col-span-2">
              <label className="inline-flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isEmergency}
                  onChange={(e) => setIsEmergency(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-slate-900"
                />
                <span>
                  Tandai sebagai <strong>kebutuhan darurat / mendesak</strong> (misalnya bencana
                  alam, kebakaran, atau bantuan medis darurat)
                </span>
              </label>
            </div>
          )}

          {selectedType === 'Pendanaan UMKM' && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  Nama Usaha / Koperasi <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Contoh: Usaha Olahan Ikan Pesisir"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  Nomor NIB / Surat Keterangan Usaha (SKU)
                </label>
                <input
                  type="text"
                  value={nibNumber}
                  onChange={(e) => setNibNumber(e.target.value)}
                  placeholder="Opsional jika sedang diurus"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  Rata-rata Omzet per Bulan (Rp)
                </label>
                <RupiahInput
                  value={monthlyRevenue}
                  onValueChange={setMonthlyRevenue}
                  placeholder="15.000.000"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  Pilihan Jangka Waktu (Tenor)
                </label>
                <select
                  value={tenorMonths}
                  onChange={(e) => setTenorMonths(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 bg-white focus:border-slate-900 focus:outline-none"
                >
                  <option value="12">12 Bulan</option>
                  <option value="24">24 Bulan</option>
                  <option value="36">36 Bulan</option>
                </select>
              </div>
            </>
          )}

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Ringkasan Tujuan & Rencana Penggunaan Dana <span className="text-rose-600">*</span>
            </label>
            <textarea
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Jelaskan kondisi saat ini, rencana kegiatan, dan manfaatnya bagi masyarakat atau usaha Anda."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>

        {/* Upload Proposal & Dokumen Pendukung */}
        <div className="border-t border-slate-200 pt-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-950">
              Unggah Proposal & Dokumen Pendukung <span className="text-rose-600">*</span>
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Format yang didukung: PDF, JPG, PNG, Word, atau Excel (maksimal 15 MB per berkas).
              Anda dapat mengunggah lebih dari satu berkas (Proposal, RAB, KTP, NIB/Domisili).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Jenis Dokumen yang Akan Diunggah
              </label>
              <input
                type="text"
                value={docLabel}
                onChange={(e) => setDocLabel(e.target.value)}
                placeholder="Contoh: Proposal Pengajuan, RAB, KTP Pengurus, NIB"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-900 cursor-pointer transition-colors">
                <Upload className="w-4 h-4" />
                <span>{uploading ? 'Mengunggah...' : 'Pilih & Unggah Berkas'}</span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
                  disabled={uploading}
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {documents.length > 0 && (
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-4 h-4 text-slate-500 flex-shrink-0" />
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{doc.label}</div>
                      <div className="text-slate-600 truncate">
                        {doc.fileName} · {doc.sizeLabel}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveDoc(doc.id)}
                    className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                    aria-label="Hapus berkas"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 pt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Setelah dikirim, nomor tiket akan langsung muncul di menu Status Pengajuan.
          </p>
          <button
            type="submit"
            disabled={submitting || uploading}
            className="px-6 py-2.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] disabled:opacity-60 text-white text-base font-semibold transition-colors cursor-pointer"
          >
            {submitting ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan'}
          </button>
        </div>

        {/* Popup Konfirmasi Sebelum Kirim */}
        <PlanningFormModal
          open={pendingSubmission !== null}
          title="Konfirmasi Kirim Pengajuan Bantuan"
          maxWidthClass="max-w-lg"
          onClose={() => {
            if (!submitting) setPendingSubmission(null);
          }}
        >
          {pendingSubmission && (
            <div className="space-y-4 text-sm">
              <p className="text-slate-700">
                Pastikan data pengajuan berikut sudah benar sebelum dikirim ke PT Timah Tbk:
              </p>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <div>
                  <span className="text-slate-500">Jenis &amp; Kategori:</span>{' '}
                  <strong className="text-slate-950">
                    {pendingSubmission.type} · {pendingSubmission.category}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Judul Pengajuan:</span>{' '}
                  <strong className="text-slate-950">{pendingSubmission.title}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Wilayah Lokasi:</span>{' '}
                  <strong className="text-slate-950">
                    {pendingSubmission.locationDetail}, {pendingSubmission.region}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Dana Diajukan:</span>{' '}
                  <strong className="text-slate-950">
                    {formatRupiahFull(pendingSubmission.requestedAmount)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Dokumen Terlampir:</span>{' '}
                  <strong className="text-slate-950">
                    {pendingSubmission.documents.length} berkas
                  </strong>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingSubmission(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
                >
                  Periksa Ulang
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmSubmit}
                  className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                >
                  {submitting ? 'Mengirim...' : 'Ya, Kirim Pengajuan'}
                </button>
              </div>
            </div>
          )}
        </PlanningFormModal>

        {/* Popup Sukses Setelah Submit */}
        <PlanningFormModal
          open={submittedSuccess !== null}
          title="Pengajuan Bantuan Berhasil Dikirim"
          maxWidthClass="max-w-md"
          onClose={() => {
            setSubmittedSuccess(null);
            onGoToStatusTable?.();
          }}
        >
          {submittedSuccess && (
            <div className="space-y-4 text-sm">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
                <CheckCircle2 className="w-6 h-6 text-emerald-700 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold text-base">Pengajuan Anda telah teregistrasi!</div>
                  <p>
                    Nomor Tiket:{' '}
                    <strong className="font-mono">{submittedSuccess.ticketNo}</strong>
                  </p>
                  <p className="text-emerald-900">
                    {submittedSuccess.title} — status saat ini{' '}
                    <strong>{submittedSuccess.status}</strong>.
                  </p>
                </div>
              </div>
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedSuccess(null);
                    onGoToStatusTable?.();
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
        </>
      )}
    </div>
  );
};
