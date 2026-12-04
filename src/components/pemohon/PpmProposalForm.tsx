import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Sparkles, Trash2, Upload } from 'lucide-react';
import { OPERATIONAL_REGIONS } from '../../lib/auth';
import { fetchPemohonProfile, uploadPemohonDocument } from '../../lib/pemohonApi';
import { formatRupiahFull } from '../admin/AdminPrimitives';
import { PlanningFormModal } from '../admin/AdminPlanningStagesPanel';
import {
  formatIntegerInputValue,
  formatRupiahInputValue,
  IntegerInput,
  parseIntegerInput,
  parseRupiahInput,
  RupiahInput
} from '../RupiahInput';
import {
  PpmApplicantType,
  PpmCase,
  PpmDocument,
  PpmProgramPlan
} from '../../types/ppm';

interface PpmProposalFormProps {
  ownerUsername: string;
  partnerName: string;
  defaultRegion: string;
  openPpmPrograms: PpmProgramPlan[];
  onPpmCaseCreated: (ppmCase: PpmCase) => Promise<void>;
  onGoToStatusTable?: () => void;
}

interface DynamicFieldSpec {
  key: string;
  label: string;
  placeholder: string;
}

const APPLICANT_TYPE_CONFIG: Record<
  PpmApplicantType,
  {
    legalityLabel: string;
    dynamicFields: DynamicFieldSpec[];
    recommendedDocs: string[];
  }
> = {
  'Kelompok Masyarakat': {
    legalityLabel: 'NIK Penanggung Jawab / Nomor SK Kelompok',
    dynamicFields: [
      {
        key: 'memberCount',
        label: 'Jumlah Anggota Aktif Kelompok',
        placeholder: 'Contoh: 35 orang anggota aktif'
      },
      {
        key: 'villageRecognition',
        label: 'Keterangan Pengakuan / Domisili Desa',
        placeholder: 'Contoh: Terdaftar di Desa Gunung Muda sejak 2022'
      }
    ],
    recommendedDocs: [
      'Proposal Kegiatan PPM',
      'KTP Penanggung Jawab & Pengurus',
      'Surat Keterangan Domisili / Pengantar Desa',
      'Rincian Anggaran Biaya (RAB) & Foto Lokasi'
    ]
  },
  Koperasi: {
    legalityLabel: 'Nomor Badan Hukum (AHU / NIK Koperasi)',
    dynamicFields: [
      {
        key: 'coopMembers',
        label: 'Jumlah Anggota Koperasi & Status RAT Terakhir',
        placeholder: 'Contoh: 60 anggota, RAT terakhir tahun 2025'
      },
      {
        key: 'coopBusinessUnit',
        label: 'Unit Usaha Utama Koperasi',
        placeholder: 'Contoh: Simpan pinjam dan pengolahan hasil laut'
      }
    ],
    recommendedDocs: [
      'Proposal Program Koperasi',
      'Akta Pendirian / SK AHU Koperasi',
      'Susunan Pengurus & Laporan RAT Terakhir',
      'Rincian Anggaran Biaya (RAB) & Foto Lokasi'
    ]
  },
  UMK: {
    legalityLabel: 'Nomor NIB / Surat Keterangan Usaha (SKU)',
    dynamicFields: [
      {
        key: 'businessSector',
        label: 'Jenis Produk & Kapasitas Produksi Saat Ini',
        placeholder: 'Contoh: Abon ikan, kapasitas 150 bungkus/bulan'
      },
      {
        key: 'monthlyRevenue',
        label: 'Rata-rata Omzet & Jumlah Tenaga Kerja',
        placeholder: 'Contoh: Rp 15 juta/bulan, 6 pekerja lokal'
      }
    ],
    recommendedDocs: [
      'Proposal Pengembangan Usaha UMK',
      'KTP Pemilik & NIB / SKU Aktif',
      'Foto Tempat Usaha & Produk',
      'Rincian Anggaran Biaya (RAB)'
    ]
  },
  'Pemerintah Desa': {
    legalityLabel: 'Kode Desa / Nomor Perdes atau RPJMDes',
    dynamicFields: [
      {
        key: 'rpjmdes',
        label: 'Kesesuaian dengan RPJMDes / Hasil Musrenbangdes',
        placeholder: 'Contoh: Prioritas Musrenbangdes 2026 bidang ekonomi warga'
      },
      {
        key: 'villageSupport',
        label: 'Dukungan Pemerintah Desa (Lahan / Pendampingan / Dana Desa)',
        placeholder: 'Contoh: Penyediaan lahan balai desa dan pendampingan BUMDes'
      }
    ],
    recommendedDocs: [
      'Proposal Resmi Pemerintah Desa',
      'Surat Pengantar Kepala Desa & Berita Acara Musrenbangdes',
      'Rincian Anggaran Biaya (RAB)',
      'Foto Kondisi Lokasi Kegiatan'
    ]
  },
  'Sekolah / Lembaga Pendidikan': {
    legalityLabel: 'NPSN / Izin Operasional Lembaga Pendidikan',
    dynamicFields: [
      {
        key: 'studentCount',
        label: 'Jumlah Siswa / Peserta Didik & Tenaga Pendidik',
        placeholder: 'Contoh: 180 siswa dan 14 guru'
      },
      {
        key: 'educationImpact',
        label: 'Kaitan Kegiatan dengan Kurikulum / Keterampilan Siswa',
        placeholder: 'Contoh: Praktik vokasi dan literasi lingkungan pesisir'
      }
    ],
    recommendedDocs: [
      'Proposal Program Pendidikan',
      'SK Operasional / NPSN Sekolah',
      'Surat Pengantar Kepala Sekolah / Komite',
      'Rincian Anggaran Biaya (RAB) & Foto Sarana'
    ]
  },
  'Mitra Pelaksana': {
    legalityLabel: 'Nomor Akta Yayasan / Badan Hukum Mitra',
    dynamicFields: [
      {
        key: 'expertise',
        label: 'Bidang Keahlian Pendampingan & Tim Pelaksana',
        placeholder: 'Contoh: Pendampingan UMKM & pelatihan pertanian, 5 fasilitator'
      },
      {
        key: 'pastProjects',
        label: 'Pengalaman Program Pemberdayaan Serupa',
        placeholder: 'Contoh: Pendampingan 3 desa binaan di Bangka Belitung (2023–2025)'
      }
    ],
    recommendedDocs: [
      'Proposal Teknis & Metodologi Pendampingan',
      'Akta Pendirian / Legalitas Yayasan atau Lembaga',
      'Portofolio / Rekam Jejak Kegiatan',
      'Rincian Anggaran Biaya (RAB)'
    ]
  }
};

const APPLICANT_TYPES = Object.keys(APPLICANT_TYPE_CONFIG) as PpmApplicantType[];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const PpmProposalForm: React.FC<PpmProposalFormProps> = ({
  ownerUsername,
  partnerName,
  defaultRegion,
  openPpmPrograms,
  onPpmCaseCreated,
  onGoToStatusTable
}) => {
  const [selectedProgramId, setSelectedProgramId] = useState<string>(openPpmPrograms[0]?.id || '');
  const activeProgram =
    openPpmPrograms.find((p) => p.id === selectedProgramId) || openPpmPrograms[0] || null;

  // 1. Identitas Pemohon
  const [applicantType, setApplicantType] = useState<PpmApplicantType>('Kelompok Masyarakat');
  const [orgName, setOrgName] = useState(partnerName);
  const [picName, setPicName] = useState('');
  const [address, setAddress] = useState('');
  const [contact, setContact] = useState('');
  const [legalityNumber, setLegalityNumber] = useState('');

  // 2. Profil Organisasi / Kelompok + Assessment Dinamis
  const [experienceYears, setExperienceYears] = useState('');
  const [structureSummary, setStructureSummary] = useState('');
  const [trackRecord, setTrackRecord] = useState('');
  const [dynamicValues, setDynamicValues] = useState<Record<string, string>>({});

  // 3. Rencana Kegiatan
  const [title, setTitle] = useState('');
  const [problemStatement, setProblemStatement] = useState('');
  const [objective, setObjective] = useState('');
  const [activityForm, setActivityForm] = useState('');
  const [region, setRegion] = useState(activeProgram?.region || defaultRegion || OPERATIONAL_REGIONS[0]);
  const [locationDetail, setLocationDetail] = useState(activeProgram?.locationDetail || '');
  const [scheduleStart, setScheduleStart] = useState(activeProgram?.startDate || '2026-12-15');
  const [scheduleEnd, setScheduleEnd] = useState(activeProgram?.endDate || '2027-06-30');
  const [beneficiaryCount, setBeneficiaryCount] = useState('');

  // 4. Rencana Anggaran
  const [requestedAmount, setRequestedAmount] = useState('');
  const [selfContribution, setSelfContribution] = useState('');
  const [costBreakdown, setCostBreakdown] = useState('');

  // 5. Target dan Manfaat
  const [targetGroup, setTargetGroup] = useState('');
  const [expectedChange, setExpectedChange] = useState('');
  const [outputOutcome, setOutputOutcome] = useState('');
  const [verifiableIndicators, setVerifiableIndicators] = useState('');

  // 6. Dokumen Pendukung
  const [documents, setDocuments] = useState<PpmDocument[]>([]);
  const [extraDocLabel, setExtraDocLabel] = useState('Dokumen Tambahan');
  const [uploadingLabel, setUploadingLabel] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingCase, setPendingCase] = useState<PpmCase | null>(null);
  const [submittedSuccessCase, setSubmittedSuccessCase] = useState<PpmCase | null>(null);

  // Prefill Identitas Pemohon dari profil akun
  useEffect(() => {
    let active = true;
    fetchPemohonProfile(ownerUsername)
      .then((prof) => {
        if (!active) return;
        setOrgName((prev) => prev || prof.fullName || partnerName);
        setPicName((prev) => prev || prof.leaderName || prof.fullName || '');
        setAddress((prev) => prev || prof.address || '');
        setContact((prev) => prev || prof.phone || '');
        setLegalityNumber((prev) => prev || prof.legalityNo || prof.nik || '');
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ownerUsername, partnerName]);

  const typeConfig = APPLICANT_TYPE_CONFIG[applicantType];
  const requestedNum = parseRupiahInput(requestedAmount);
  const contributionNum = parseRupiahInput(selfContribution);
  const totalBudget = requestedNum + contributionNum;
  const beneficiaryNum = parseIntegerInput(beneficiaryCount);

  const handleUploadDoc = async (label: string, file: File) => {
    setUploadingLabel(label);
    setErrorMessage(null);
    try {
      const uploaded = await uploadPemohonDocument(file);
      const nextDoc: PpmDocument = {
        id: `pdoc-${Date.now()}`,
        label: label.trim() || 'Dokumen Pendukung',
        fileName: uploaded.fileName,
        sizeLabel: uploaded.sizeLabel,
        uploadedAt: todayIso(),
        url: uploaded.url
      };
      setDocuments((prev) => [...prev, nextDoc]);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengunggah dokumen.');
    } finally {
      setUploadingLabel(null);
    }
  };

  const handleRemoveDoc = (id: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== id));
  };

  const handleFillDummyProposal = () => {
    if (!activeProgram) return;
    const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const prefixes = [
      'Usulan Pelaksanaan',
      'Pengembangan Kegiatan',
      'Program Penguatan',
      'Implementasi Lapangan'
    ];
    const maxBudget = Math.max(10_000_000, activeProgram.budgetRkap || 50_000_000);
    const ratio = pick([0.5, 0.65, 0.75, 0.85, 0.9]);
    const reqBudget = Math.max(5_000_000, Math.round((maxBudget * ratio) / 1_000_000) * 1_000_000);
    const selfContrib = Math.round((reqBudget * 0.1) / 1_000_000) * 1_000_000;
    const maxBen = Math.max(10, activeProgram.targetBeneficiaries || 50);
    const estBen = Math.max(10, Math.min(maxBen, Math.round(maxBen * pick([0.5, 0.7, 0.85, 1]))));

    setOrgName(partnerName || 'Kelompok Masyarakat Mitra PT Timah');
    setPicName((prev) => prev || pick(['Hendra Saputra', 'Suryadi', 'Rina Marlina', 'Dedi Kurniawan']));
    setAddress((prev) => prev || `${activeProgram.locationDetail}, ${activeProgram.region}`);
    setContact((prev) => prev || '0812-7100-4455');
    setLegalityNumber((prev) => prev || `SK-DESA/2026/${Math.floor(100 + Math.random() * 899)}`);
    setExperienceYears(`${Math.floor(Math.random() * 5) + 2} tahun aktif di masyarakat`);
    setStructureSummary('Ketua, Sekretaris, Bendahara, serta 3 Koordinator Bidang Lapangan.');
    setTrackRecord(
      `Berpengalaman mengelola kegiatan swadaya masyarakat dan kemitraan desa di ${activeProgram.region}.`
    );

    const nextDyn: Record<string, string> = {};
    typeConfig.dynamicFields.forEach((f) => {
      nextDyn[f.key] = f.placeholder.replace(/^Contoh:\s*/i, '');
    });
    setDynamicValues(nextDyn);

    setTitle(`${pick(prefixes)} ${activeProgram.title}`);
    setRegion(activeProgram.region);
    setLocationDetail(activeProgram.locationDetail);
    setScheduleStart(activeProgram.startDate || '2026-12-15');
    setScheduleEnd(activeProgram.endDate || '2027-06-30');
    setProblemStatement(
      `Warga di ${activeProgram.locationDetail} membutuhkan dukungan sarana, pendampingan teknis, dan penguatan kelembagaan agar potensi lokal pada pilar ${activeProgram.pilar} dapat berkembang optimal.`
    );
    setObjective(
      `Meningkatkan kapasitas dan kemandirian ${estBen} penerima manfaat melalui pelaksanaan ${activeProgram.title.toLowerCase()}.`
    );
    setActivityForm(
      'Pelatihan teknis terapan, pengadaan sarana pendukung kegiatan, pendampingan berkala, dan pelaporan capaian bulanan.'
    );
    setBeneficiaryCount(String(estBen));
    setRequestedAmount(String(reqBudget));
    setSelfContribution(String(selfContrib));
    setCostBreakdown(
      `45% pengadaan sarana/prasarana utama, 30% pelatihan & pendampingan teknis, 15% operasional kegiatan & bahan praktik, 10% dokumentasi & pelaporan LPJ.`
    );
    setTargetGroup(`Masyarakat dan anggota kelompok binaan di ${activeProgram.locationDetail}`);
    setExpectedChange(
      'Meningkatnya keterampilan, produktivitas, dan keberlanjutan aktivitas warga secara mandiri.'
    );
    setOutputOutcome(
      `Terlaksana seluruh tahapan kegiatan bagi ${estBen} penerima manfaat dengan dokumentasi dan capaian terukur.`
    );
    setVerifiableIndicators(
      activeProgram.targetKpi || `Minimal ${estBen} penerima manfaat aktif dan daftar hadir terverifikasi.`
    );

    const nowTs = Date.now();
    const today = todayIso();
    setDocuments([
      {
        id: `pdoc-dummy-${nowTs}-1`,
        label: typeConfig.recommendedDocs[0] || 'Proposal Kegiatan PPM',
        fileName: 'dummy.pdf',
        sizeLabel: '1 KB',
        uploadedAt: today,
        url: '/dummy.pdf'
      },
      {
        id: `pdoc-dummy-${nowTs}-2`,
        label: typeConfig.recommendedDocs[1] || 'Identitas & Legalitas Pemohon',
        fileName: 'dummy.pdf',
        sizeLabel: '1 KB',
        uploadedAt: today,
        url: '/dummy.pdf'
      }
    ]);
    setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!activeProgram) {
      setErrorMessage('Belum ada Program PPM yang dibuka oleh PT Timah Tbk saat ini.');
      return;
    }
    if (!orgName.trim() || !picName.trim() || !contact.trim()) {
      setErrorMessage('Lengkapi nama lembaga/kelompok, penanggung jawab, dan kontak pemohon.');
      return;
    }
    if (!title.trim() || !problemStatement.trim() || !objective.trim() || !locationDetail.trim()) {
      setErrorMessage('Lengkapi judul proposal, masalah, tujuan, dan lokasi pada Rencana Kegiatan.');
      return;
    }
    if (!beneficiaryNum || beneficiaryNum <= 0) {
      setErrorMessage('Masukkan perkiraan jumlah penerima manfaat.');
      return;
    }
    if (beneficiaryNum > activeProgram.targetBeneficiaries) {
      setErrorMessage(
        `Jumlah penerima manfaat tidak boleh melebihi batas perencanaan program (maksimal ${activeProgram.targetBeneficiaries.toLocaleString('id-ID')} orang).`
      );
      return;
    }
    if (!requestedNum || requestedNum <= 0) {
      setErrorMessage('Masukkan dana yang diajukan ke PT Timah Tbk.');
      return;
    }
    if (requestedNum > activeProgram.budgetRkap) {
      setErrorMessage(
        `Dana yang diajukan tidak boleh melebihi pagu program (${formatRupiahFull(
          activeProgram.budgetRkap
        )}).`
      );
      return;
    }
    if (!costBreakdown.trim()) {
      setErrorMessage('Tuliskan rincian kebutuhan biaya dan rencana penggunaan dana.');
      return;
    }
    if (!expectedChange.trim() || !outputOutcome.trim()) {
      setErrorMessage('Lengkapi perubahan yang diharapkan dan output/outcome pada Target & Manfaat.');
      return;
    }
    if (documents.length === 0) {
      setErrorMessage('Unggah minimal 1 dokumen proposal atau dokumen pendukung terlebih dahulu.');
      return;
    }

    const ticketNo = `PPM-2026-${String(Math.floor(100 + Math.random() * 899))}`;
    const today = todayIso();

    const newPpmCase: PpmCase = {
      id: `ppm-case-${Date.now()}`,
      ticketNo,
      programId: activeProgram.id,
      programTitle: activeProgram.title,
      ownerUsername,
      partnerName: orgName.trim(),
      assignmentMode: 'Pengajuan Pemohon',
      title: title.trim(),
      region,
      locationDetail: locationDetail.trim(),
      requestedAmount: requestedNum,
      beneficiaryCount: beneficiaryNum,
      summary: `${problemStatement.trim()} — Tujuan: ${objective.trim()}`,
      submittedAt: today,
      stage: 3,
      status: 'Pemeriksaan Administrasi',
      reviewerNote: `Proposal teregistrasi (${ticketNo}) sebagai ${applicantType}. Masuk tahap Pemeriksaan Administrasi, Identitas, dan Duplikasi oleh Bidang Implementasi.`,
      proposalDetail: {
        applicantType,
        identity: {
          organizationName: orgName.trim(),
          picName: picName.trim(),
          address: address.trim(),
          contact: contact.trim(),
          legalityNumber: legalityNumber.trim()
        },
        organizationProfile: {
          experienceYears: experienceYears.trim(),
          structureSummary: structureSummary.trim(),
          trackRecord: trackRecord.trim(),
          dynamicAnswers: typeConfig.dynamicFields.map((f) => ({
            label: f.label,
            value: (dynamicValues[f.key] || '').trim()
          }))
        },
        activityPlan: {
          problemStatement: problemStatement.trim(),
          objective: objective.trim(),
          activityForm: activityForm.trim(),
          scheduleStart,
          scheduleEnd
        },
        budgetPlan: {
          requestedAmount: requestedNum,
          selfContribution: contributionNum,
          costBreakdown: costBreakdown.trim()
        },
        targetAndBenefit: {
          targetGroup: targetGroup.trim(),
          expectedChange: expectedChange.trim(),
          outputOutcome: outputOutcome.trim(),
          verifiableIndicators: verifiableIndicators.trim()
        }
      },
      documents,
      history: (() => {
        const d = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const label = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
          d.getHours()
        )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        const ms = d.getTime();
        return [
          {
            id: `chist-${ms}`,
            stage: 'Pengajuan Proposal',
            decision: 'Terregistrasi',
            actorName: orgName.trim(),
            note: `Proposal ${ticketNo} diajukan sebesar ${formatRupiahFull(requestedNum)} untuk ${beneficiaryNum} penerima manfaat.`,
            actedAt: label,
            timestampMs: ms,
            tone: 'slate' as const
          }
        ];
      })(),
      requirements: documents.map((doc, idx) => ({
        id: `preq-${Date.now()}-${idx}`,
        name: doc.label,
        instruction: `Dokumen pendukung (${applicantType}).`,
        status: 'Menunggu Pemeriksaan',
        fileName: doc.fileName,
        url: doc.url,
        uploadedAt: doc.uploadedAt
      })),
      fieldVerification: null,
      assessment: null,
      progressReports: [],
      monitoringVisits: [],
      lpj: null,
      evaluation: null
    };

    setPendingCase(newPpmCase);
  };

  const handleConfirmSubmit = async () => {
    if (!pendingCase) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await onPpmCaseCreated(pendingCase);
      const saved = pendingCase;
      setPendingCase(null);
      setSubmittedSuccessCase(saved);
      setTitle('');
      setProblemStatement('');
      setObjective('');
      setActivityForm('');
      setBeneficiaryCount('');
      setRequestedAmount('');
      setSelfContribution('');
      setCostBreakdown('');
      setTargetGroup('');
      setExpectedChange('');
      setOutputOutcome('');
      setVerifiableIndicators('');
      setDocuments([]);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengirim proposal PPM.');
      setPendingCase(null);
    } finally {
      setSubmitting(false);
    }
  };

  if (openPpmPrograms.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-base text-slate-600">
        Saat ini belum ada Program PPM yang dibuka untuk pengajuan. Silakan cek kembali setelah PT
        Timah Tbk memublikasikan program PPM baru.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
        <span className="text-slate-700 font-medium">
          Ingin cepat uji alur pengajuan? Isi seluruh form &amp; lampirkan <code>dummy.pdf</code>{' '}
          otomatis.
        </span>
        <button
          type="button"
          onClick={handleFillDummyProposal}
          className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-[#072924]" />
          <span>Dummy Proposal PPM</span>
        </button>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMessage}
        </div>
      )}

      {/* Program PPM yang Dibuka */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
        <div>
          <label className="block text-base font-semibold text-slate-950 mb-1.5">
            Pilih Program PPM yang Sedang Dibuka PT Timah Tbk
          </label>
          <select
            value={activeProgram?.id || ''}
            onChange={(e) => {
              const nextId = e.target.value;
              setSelectedProgramId(nextId);
              const found = openPpmPrograms.find((p) => p.id === nextId);
              if (found) {
                setRegion(found.region);
                setLocationDetail(found.locationDetail);
                setScheduleStart(found.startDate);
                setScheduleEnd(found.endDate);
              }
            }}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 bg-white focus:border-slate-900 focus:outline-none"
          >
            {openPpmPrograms.map((prg) => (
              <option key={prg.id} value={prg.id}>
                {prg.code} — {prg.title} ({prg.region})
              </option>
            ))}
          </select>
        </div>

        {activeProgram && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm bg-[#FAFAF8] border border-slate-200 rounded-lg p-4">
            <div>
              <span className="text-slate-500 block">Lokasi & Jadwal</span>
              <span className="font-medium text-slate-900">
                {activeProgram.locationDetail} ({activeProgram.startDate} s.d.{' '}
                {activeProgram.endDate})
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Pagu Anggaran (Maksimal)</span>
              <span className="font-semibold text-slate-950">
                {formatRupiahFull(activeProgram.budgetRkap)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Target Penerima (Maksimal)</span>
              <span className="font-semibold text-slate-950">
                {activeProgram.targetBeneficiaries.toLocaleString('id-ID')} orang
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Target / KPI Program</span>
              <span className="font-medium text-slate-900">{activeProgram.targetKpi}</span>
            </div>
            <div className="sm:col-span-2 lg:col-span-4 pt-2 border-t border-slate-200 text-slate-700">
              <span className="font-semibold text-slate-900">Kriteria Mitra:</span>{' '}
              {activeProgram.criteria}
            </div>
          </div>
        )}
      </div>

      {/* Kelompok 1: Identitas Pemohon */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-lg font-semibold text-slate-950">Identitas Pemohon</h2>
          <p className="text-sm text-slate-600">
            Pilih jenis pemohon untuk menyesuaikan pertanyaan dan daftar dokumen pendukung secara
            otomatis.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Jenis Pemohon / Penerima Manfaat <span className="text-rose-600">*</span>
            </label>
            <select
              value={applicantType}
              onChange={(e) => {
                setApplicantType(e.target.value as PpmApplicantType);
                setDynamicValues({});
              }}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 bg-white focus:border-slate-900 focus:outline-none"
            >
              {APPLICANT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Nama Lembaga / Kelompok / Usaha <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Nama Penanggung Jawab <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={picName}
              onChange={(e) => setPicName(e.target.value)}
              placeholder="Nama ketua / kepala / penanggung jawab"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Kontak Aktif (HP / WhatsApp) <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Contoh: 081234567890"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              {typeConfig.legalityLabel}
            </label>
            <input
              type="text"
              value={legalityNumber}
              onChange={(e) => setLegalityNumber(e.target.value)}
              placeholder="Masukkan nomor identitas/legalitas terkait"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Alamat Sekretariat / Domisili Pemohon
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Jalan, RT/RW, Desa/Kelurahan, Kecamatan"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Kelompok 2: Profil Organisasi / Kelompok + Assessment Dinamis */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-lg font-semibold text-slate-950">
            Profil Organisasi / Kelompok ({applicantType})
          </h2>
          <p className="text-sm text-slate-600">
            Informasi pengalaman, pengurus, rekam jejak, serta pertanyaan khusus untuk{' '}
            <strong>{applicantType}</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Lama Pengalaman / Tahun Berdiri
            </label>
            <input
              type="text"
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
              placeholder="Contoh: Berdiri sejak 2021 (5 tahun)"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Struktur / Pengurus Utama
            </label>
            <input
              type="text"
              value={structureSummary}
              onChange={(e) => setStructureSummary(e.target.value)}
              placeholder="Contoh: Ketua, Sekretaris, Bendahara, dan 3 Koordinator"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Rekam Jejak Kegiatan Sebelumnya
            </label>
            <textarea
              rows={2}
              value={trackRecord}
              onChange={(e) => setTrackRecord(e.target.value)}
              placeholder="Ceritakan secara singkat kegiatan atau program yang pernah dijalankan."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          {/* Pertanyaan Dinamis sesuai Jenis Pemohon */}
          {typeConfig.dynamicFields.map((field) => (
            <div key={field.key}>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                {field.label}
              </label>
              <input
                type="text"
                value={dynamicValues[field.key] || ''}
                onChange={(e) =>
                  setDynamicValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                }
                placeholder={field.placeholder}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Kelompok 3: Rencana Kegiatan */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-lg font-semibold text-slate-950">Rencana Kegiatan</h2>
          <p className="text-sm text-slate-600">
            Uraikan masalah, tujuan, bentuk kegiatan, lokasi, jadwal, dan jumlah penerima manfaat.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Judul Proposal Kegiatan <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Pengadaan Alat Pengolahan & Pelatihan Kelompok Tani Belinyu"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Masalah yang Dihadapi <span className="text-rose-600">*</span>
            </label>
            <textarea
              rows={3}
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              placeholder="Jelaskan kondisi atau kendala utama di lapangan saat ini."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Tujuan Kegiatan <span className="text-rose-600">*</span>
            </label>
            <textarea
              rows={3}
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="Apa tujuan utama yang ingin dicapai dari kegiatan ini?"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Bentuk Kegiatan
            </label>
            <input
              type="text"
              value={activityForm}
              onChange={(e) => setActivityForm(e.target.value)}
              placeholder="Contoh: Pelatihan praktik 3 hari, pengadaan 2 unit mesin, dan pendampingan pemasaran"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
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

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Detail Lokasi Pelaksanaan <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={locationDetail}
              onChange={(e) => setLocationDetail(e.target.value)}
              placeholder="Dusun, Desa/Kelurahan, Kecamatan"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Jadwal Mulai
            </label>
            <input
              type="date"
              value={scheduleStart}
              onChange={(e) => setScheduleStart(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Jadwal Selesai
            </label>
            <input
              type="date"
              value={scheduleEnd}
              onChange={(e) => setScheduleEnd(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Jumlah Penerima Manfaat (Orang) <span className="text-rose-600">*</span>
            </label>
            <IntegerInput
              value={beneficiaryCount}
              onValueChange={setBeneficiaryCount}
              placeholder={
                activeProgram
                  ? `Maksimal ${formatIntegerInputValue(String(activeProgram.targetBeneficiaries))}`
                  : '50'
              }
              className={`w-full rounded-lg border px-3.5 py-2.5 text-base text-slate-900 focus:outline-none ${
                activeProgram && beneficiaryNum > activeProgram.targetBeneficiaries
                  ? 'border-rose-500 focus:border-rose-600'
                  : 'border-slate-300 focus:border-slate-900'
              }`}
            />
            {activeProgram && (
              <p
                className={`mt-1 text-sm ${
                  beneficiaryNum > activeProgram.targetBeneficiaries
                    ? 'text-rose-700 font-medium'
                    : 'text-slate-600'
                }`}
              >
                {beneficiaryNum > activeProgram.targetBeneficiaries
                  ? `Melebihi batas perencanaan (maksimal ${activeProgram.targetBeneficiaries.toLocaleString('id-ID')} orang).`
                  : `Batas maksimal sesuai perencanaan: ${activeProgram.targetBeneficiaries.toLocaleString('id-ID')} orang.`}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Kelompok 4: Rencana Anggaran */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-lg font-semibold text-slate-950">Rencana Anggaran</h2>
          <p className="text-sm text-slate-600">
            Cantumkan kebutuhan biaya yang diajukan ke PT Timah Tbk, kontribusi sendiri/mitra (jika
            ada), serta rincian penggunaan dana.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Dana Diajukan ke PT Timah (Rp) <span className="text-rose-600">*</span>
            </label>
            <RupiahInput
              value={requestedAmount}
              onValueChange={setRequestedAmount}
              placeholder={
                activeProgram
                  ? `Maksimal ${formatRupiahInputValue(String(activeProgram.budgetRkap))}`
                  : '20.000.000'
              }
              className={`w-full rounded-lg border px-3.5 py-2.5 text-base text-slate-900 focus:outline-none ${
                activeProgram && requestedNum > activeProgram.budgetRkap
                  ? 'border-rose-500 focus:border-rose-600'
                  : 'border-slate-300 focus:border-slate-900'
              }`}
            />
            {activeProgram && (
              <p
                className={`mt-1 text-sm ${
                  requestedNum > activeProgram.budgetRkap
                    ? 'text-rose-700 font-medium'
                    : 'text-slate-600'
                }`}
              >
                {requestedNum > activeProgram.budgetRkap
                  ? `Melebihi pagu (${formatRupiahFull(activeProgram.budgetRkap)}).`
                  : `Maksimal ${formatRupiahFull(activeProgram.budgetRkap)}.`}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Kontribusi Sendiri / Mitra (Opsional)
            </label>
            <RupiahInput
              value={selfContribution}
              onValueChange={setSelfContribution}
              placeholder="0"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex flex-col justify-center">
            <div className="text-sm text-slate-600">Total Biaya Kegiatan</div>
            <div className="text-lg font-bold text-slate-950 tabular-nums">
              {formatRupiahFull(totalBudget)}
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Rincian Kebutuhan Biaya & Rencana Penggunaan Dana{' '}
              <span className="text-rose-600">*</span>
            </label>
            <textarea
              rows={3}
              value={costBreakdown}
              onChange={(e) => setCostBreakdown(e.target.value)}
              placeholder="Contoh: 1) Mesin pengolahan Rp 12.000.000, 2) Bahan praktik pelatihan Rp 5.000.000, 3) Kemasan & pendampingan Rp 3.000.000."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Kelompok 5: Target dan Manfaat */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-lg font-semibold text-slate-950">Target dan Manfaat</h2>
          <p className="text-sm text-slate-600">
            Jelaskan kelompok sasaran, perubahan yang diharapkan, output/outcome, serta indikator
            yang dapat dibuktikan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Kelompok Sasaran
            </label>
            <input
              type="text"
              value={targetGroup}
              onChange={(e) => setTargetGroup(e.target.value)}
              placeholder="Contoh: 40 keluarga petani & ibu rumah tangga Desa Gunung Muda"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Perubahan yang Diharapkan <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={expectedChange}
              onChange={(e) => setExpectedChange(e.target.value)}
              placeholder="Contoh: Hasil panen dapat diolah langsung sehingga pendapatan meningkat"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Output / Outcome Kegiatan <span className="text-rose-600">*</span>
            </label>
            <textarea
              rows={2}
              value={outputOutcome}
              onChange={(e) => setOutputOutcome(e.target.value)}
              placeholder="Contoh: 40 peserta terlatih, 2 unit alat aktif beroperasi, 1 produk olahan siap jual"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Indikator yang Dapat Dibuktikan
            </label>
            <textarea
              rows={2}
              value={verifiableIndicators}
              onChange={(e) => setVerifiableIndicators(e.target.value)}
              placeholder="Contoh: Daftar hadir pelatihan, foto alat terpasang, catatan penjualan bulanan"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Kelompok 6: Dokumen Pendukung Dinamis */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-lg font-semibold text-slate-950">
            Dokumen Pendukung ({applicantType}) <span className="text-rose-600">*</span>
          </h2>
          <p className="text-sm text-slate-600">
            Unggah proposal, identitas/legalitas, foto/data pendukung sesuai jenis pemohon (PDF,
            JPG, PNG, Word, atau Excel maks. 15 MB).
          </p>
        </div>

        {/* Checklist Dokumen Sesuai Jenis Pemohon */}
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
          {typeConfig.recommendedDocs.map((docLabel) => {
            const uploadedMatch = documents.find((d) => d.label === docLabel);
            return (
              <div
                key={docLabel}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-900">{docLabel}</div>
                  {uploadedMatch ? (
                    <div className="text-emerald-800 font-medium truncate">
                      Terunggah: {uploadedMatch.fileName} ({uploadedMatch.sizeLabel})
                    </div>
                  ) : (
                    <div className="text-slate-500">Belum diunggah</div>
                  )}
                </div>
                <label className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 font-semibold text-slate-900 cursor-pointer whitespace-nowrap">
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploadingLabel === docLabel
                      ? 'Mengunggah...'
                      : uploadedMatch
                      ? 'Ganti / Tambah'
                      : 'Unggah Berkas'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
                    disabled={uploadingLabel !== null}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) handleUploadDoc(docLabel, file);
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            );
          })}
        </div>

        {/* Tambah Dokumen Lainnya */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end pt-1">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-800 mb-1">
              Dokumen Tambahan Lainnya (Opsional)
            </label>
            <input
              type="text"
              value={extraDocLabel}
              onChange={(e) => setExtraDocLabel(e.target.value)}
              placeholder="Contoh: Surat Dukungan Mitra / Foto Tambahan"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base text-slate-900"
            />
          </div>
          <label className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-900 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{uploadingLabel === extraDocLabel ? 'Mengunggah...' : 'Unggah Dokumen Lain'}</span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
              disabled={uploadingLabel !== null}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) handleUploadDoc(extraDocLabel, file);
              }}
              className="hidden"
            />
          </label>
        </div>

        {documents.length > 0 && (
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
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
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                  aria-label="Hapus berkas"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tombol Kirim Proposal */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Setelah dikirim, proposal langsung teregistrasi dengan nomor tiket resmi dan masuk tahap
          Verifikasi PT Timah Tbk.
        </p>
        <button
          type="submit"
          disabled={submitting || uploadingLabel !== null}
          className="px-6 py-2.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] disabled:opacity-60 text-white text-base font-semibold cursor-pointer"
        >
          {submitting ? 'Mengirim Proposal...' : 'Kirim Proposal PPM'}
        </button>
      </div>

      {/* Modal Konfirmasi Sebelum Submit */}
      <PlanningFormModal
        open={pendingCase !== null}
        title="Konfirmasi Pengajuan Proposal PPM"
        maxWidthClass="max-w-lg"
        onClose={() => {
          if (!submitting) setPendingCase(null);
        }}
      >
        {pendingCase && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-700">
              Pastikan data proposal berikut sudah benar sebelum dikirim ke PT Timah Tbk:
            </p>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div>
                <span className="text-slate-500">Program PPM:</span>{' '}
                <strong className="text-slate-950">{pendingCase.programTitle}</strong>
              </div>
              <div>
                <span className="text-slate-500">Judul Proposal:</span>{' '}
                <strong className="text-slate-950">{pendingCase.title}</strong>
              </div>
              <div>
                <span className="text-slate-500">Pemohon:</span>{' '}
                <strong className="text-slate-950">{pendingCase.partnerName}</strong>
              </div>
              <div>
                <span className="text-slate-500">Dana Diajukan:</span>{' '}
                <strong className="text-slate-950">
                  {formatRupiahFull(pendingCase.requestedAmount)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Target Penerima:</span>{' '}
                <strong className="text-slate-950">
                  {pendingCase.beneficiaryCount.toLocaleString('id-ID')} orang
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Dokumen Terlampir:</span>{' '}
                <strong className="text-slate-950">{pendingCase.documents.length} berkas</strong>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setPendingCase(null)}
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
                {submitting ? 'Mengirim...' : 'Ya, Kirim Proposal'}
              </button>
            </div>
          </div>
        )}
      </PlanningFormModal>

      {/* Popup Sukses Setelah Submit */}
      <PlanningFormModal
        open={submittedSuccessCase !== null}
        title="Proposal PPM Berhasil Dikirim"
        maxWidthClass="max-w-md"
        onClose={() => {
          setSubmittedSuccessCase(null);
          onGoToStatusTable?.();
        }}
      >
        {submittedSuccessCase && (
          <div className="space-y-4 text-sm">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
              <CheckCircle2 className="w-6 h-6 text-emerald-700 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-base">Pengajuan Anda telah teregistrasi!</div>
                <p>
                  Nomor Tiket:{' '}
                  <strong className="font-mono">{submittedSuccessCase.ticketNo}</strong>
                </p>
                <p className="text-emerald-900">
                  {submittedSuccessCase.title} — status saat ini{' '}
                  <strong>{submittedSuccessCase.status}</strong>.
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setSubmittedSuccessCase(null);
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
  );
};
