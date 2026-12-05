import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Eye,
  FileText,
  LogOut,
  MapPin,
  RefreshCw,
  SearchCheck,
  Sparkles,
  Upload,
  Wifi,
  WifiOff
} from 'lucide-react';
import { ActiveSession } from '../lib/auth';
import { fetchPpmFlow, mutatePpmFlow } from '../lib/ppmApi';
import { fetchPumkFlow } from '../lib/pumkApi';
import { getUrlParam, updateUrlParams } from '../lib/urlState';
import { uploadPemohonDocument } from '../lib/pemohonApi';
import { BrandMark } from '../components/BrandMark';
import { FieldOfficerDeviceShell, PetugasViewportLayout } from '../components/FieldOfficerDeviceShell';
import { formatRupiahCompact, formatRupiahFull, StatusBadge } from '../components/admin/AdminPrimitives';
import { FieldMonitoringPanel } from '../components/petugas/FieldMonitoringPanel';
import { FieldEvaluationPanel } from '../components/petugas/FieldEvaluationPanel';
import { FieldPumkSurveyPanel } from '../components/petugas/FieldPumkSurveyPanel';
import { PpmApplicantType, PpmCase, PpmFlowSnapshot, PpmMonitoringVisit } from '../types/ppm';
import { PumkFlowSnapshot } from '../types/pumk';

type OfficerTab = 'verifikasi' | 'monitoring' | 'evaluasi' | 'survei-pumk';

const MOBILE_ASSESSMENT_QUESTIONS: Record<
  PpmApplicantType,
  { key: string; label: string; placeholder: string }[]
> = {
  'Kelompok Masyarakat': [
    {
      key: 'activeMembers',
      label: 'Keaktifan Pengurus & Anggota di Lokasi',
      placeholder: 'Contoh: 38 dari 42 anggota hadir & aktif berkegiatan'
    },
    {
      key: 'siteReadiness',
      label: 'Kesiapan Lahan / Tempat Kegiatan',
      placeholder: 'Contoh: Lahan milik bersama desa siap pakai, akses jalan baik'
    }
  ],
  Koperasi: [
    {
      key: 'officeCheck',
      label: 'Keberadaan Kantor / Unit Usaha & Legalitas Fisik',
      placeholder: 'Contoh: Kantor koperasi aktif, papan nama & akta fisik sesuai'
    },
    {
      key: 'bookkeeping',
      label: 'Kondisi Pembukuan & Aktivitas RAT',
      placeholder: 'Contoh: Pembukuan tertib, dokumen RAT terakhir tersedia'
    }
  ],
  UMK: [
    {
      key: 'productionCheck',
      label: 'Aktivitas Produksi & Penjualan Riil di Lokasi',
      placeholder: 'Contoh: Produksi berjalan 5 hari/minggu, omzet riil sesuai catatan'
    },
    {
      key: 'equipmentNeed',
      label: 'Kondisi Peralatan Saat Ini & Kebutuhan Alat',
      placeholder: 'Contoh: Pengolahan masih manual, butuh mesin untuk kapasitas 2x lipat'
    }
  ],
  'Pemerintah Desa': [
    {
      key: 'villageSupport',
      label: 'Dukungan Aparatur Desa & Kesiapan Lokasi',
      placeholder: 'Contoh: Kepala Desa & BPD mendukung penuh, lokasi sudah siap'
    },
    {
      key: 'communityFit',
      label: 'Kesesuaian dengan Kebutuhan Warga Desa',
      placeholder: 'Contoh: Masuk prioritas Musrenbangdes dan dibutuhkan warga'
    }
  ],
  'Sekolah / Lembaga Pendidikan': [
    {
      key: 'facilityCheck',
      label: 'Kondisi Sarana Belajar / Praktik Saat Ini',
      placeholder: 'Contoh: Ruang praktik tersedia namun peralatan terbatas'
    },
    {
      key: 'studentVerify',
      label: 'Verifikasi Jumlah Siswa & Guru Aktif',
      placeholder: 'Contoh: 180 siswa aktif dan 14 guru terverifikasi'
    }
  ],
  'Mitra Pelaksana': [
    {
      key: 'teamReadiness',
      label: 'Kesiapan Tim Fasilitator & Rencana Kerja Lapangan',
      placeholder: 'Contoh: 4 fasilitator lokal siap mendampingi penuh'
    },
    {
      key: 'localAcceptance',
      label: 'Penerimaan & Dukungan Masyarakat Setempat',
      placeholder: 'Contoh: Masyarakat sasaran antusias dan sudah berkoordinasi'
    }
  ]
};

const APPLICANT_TYPE_LIST = Object.keys(MOBILE_ASSESSMENT_QUESTIONS) as PpmApplicantType[];

function nowWibStamp(): string {
  const now = new Date();
  return `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)} WIB`;
}

interface FieldOfficerPortalPageProps {
  session: ActiveSession;
  onNavigateHome: () => void;
  onLogout: () => void;
}

export const FieldOfficerPortalPage: React.FC<FieldOfficerPortalPageProps> = ({
  session,
  onNavigateHome,
  onLogout
}) => {
  const [flow, setFlow] = useState<PpmFlowSnapshot | null>(null);
  const [pumkFlow, setPumkFlow] = useState<PumkFlowSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [activeTab, setActiveTab] = useState<OfficerTab>(() => {
    const fromUrl = getUrlParam('tab');
    return fromUrl === 'monitoring' || fromUrl === 'evaluasi' || fromUrl === 'survei-pumk'
      ? fromUrl
      : 'verifikasi';
  });
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(() => getUrlParam('case'));

  useEffect(() => {
    const onPopState = () => {
      const fromUrl = getUrlParam('tab');
      setActiveTab(
        fromUrl === 'monitoring' || fromUrl === 'evaluasi' || fromUrl === 'survei-pumk'
          ? fromUrl
          : 'verifikasi'
      );
      setSelectedCaseId(getUrlParam('case'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Form Verifikasi Lapangan (Langkah 5 — Assessment Dinamis, Survei Mobile, Wawancara & Baseline Awal)
  const [baSurveyNo, setBaSurveyNo] = useState('');
  const [applicantType, setApplicantType] = useState<PpmApplicantType>('Kelompok Masyarakat');
  const [surveyGeotag, setSurveyGeotag] = useState('');
  const [surveyTimestamp, setSurveyTimestamp] = useState('');
  const [locatingGps, setLocatingGps] = useState(false);
  const [needMatch, setNeedMatch] = useState(true);
  const [locationMatch, setLocationMatch] = useState(true);
  const [beneficiaryMatch, setBeneficiaryMatch] = useState(true);
  const [dynamicAnswers, setDynamicAnswers] = useState<Record<string, string>>({});
  const [intervieweeName, setIntervieweeName] = useState('');
  const [intervieweeRole, setIntervieweeRole] = useState('');
  const [interviewSummary, setInterviewSummary] = useState('');
  const [baselineInitial, setBaselineInitial] = useState('');
  const [feasibilityScore, setFeasibilityScore] = useState('85');
  const [recommendation, setRecommendation] = useState<'Layak' | 'Layak Bersyarat' | 'Tidak Layak'>(
    'Layak'
  );
  const [findings, setFindings] = useState('');
  const [verifPhoto, setVerifPhoto] = useState<{ fileName: string; url: string } | null>(null);
  const [supportDoc, setSupportDoc] = useState<{ fileName: string; url: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [data, pumkData] = await Promise.all([
        fetchPpmFlow(),
        fetchPumkFlow().catch(() => null)
      ]);
      setFlow(data);
      if (pumkData) setPumkFlow(pumkData);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat daftar tugas lapangan.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const verificationTasks = useMemo(
    () => (flow?.cases || []).filter((c) => c.status === 'Survei Lapangan'),
    [flow]
  );
  const verifiedHistoryTasks = useMemo(
    () =>
      (flow?.cases || []).filter(
        (c) => c.status !== 'Survei Lapangan' && Boolean(c.fieldVerification)
      ),
    [flow]
  );
  const monitoringTasks = useMemo(
    () => (flow?.cases || []).filter((c) => c.stage === 5 && c.status !== 'Ditolak'),
    [flow]
  );
  const monitoringHistoryTasks = useMemo(
    () =>
      (flow?.cases || []).filter(
        (c) =>
          c.stage >= 6 &&
          c.status !== 'Ditolak' &&
          (c.monitoringVisits.length > 0 ||
            Boolean(c.agreement?.tranches?.some((t) => t.status === 'Dicairkan')))
      ),
    [flow]
  );
  const evaluationTasks = useMemo(
    () =>
      (flow?.cases || []).filter(
        (c) => c.stage >= 6 && c.status !== 'Selesai' && !c.evaluation?.fieldVerifiedBy
      ),
    [flow]
  );
  const evaluatedHistoryTasks = useMemo(
    () =>
      (flow?.cases || []).filter(
        (c) =>
          (c.stage >= 6 || Boolean(c.evaluation)) &&
          (c.status === 'Selesai' || Boolean(c.evaluation?.fieldVerifiedBy))
      ),
    [flow]
  );

  const currentList =
    activeTab === 'verifikasi'
      ? verificationTasks
      : activeTab === 'monitoring'
      ? monitoringTasks
      : evaluationTasks;

  const activeCase: PpmCase | null = useMemo(() => {
    if (!selectedCaseId) return null;
    return (flow?.cases || []).find((c) => c.id === selectedCaseId) || null;
  }, [selectedCaseId, flow]);

  useEffect(() => {
    if (!activeCase) return;
    const detectedType: PpmApplicantType =
      activeCase.fieldVerification?.applicantType ||
      activeCase.proposalDetail?.applicantType ||
      'Kelompok Masyarakat';
    setApplicantType(detectedType);

    if (activeCase.fieldVerification) {
      setBaSurveyNo(activeCase.fieldVerification.baSurveyNo || '');
      setSurveyGeotag(activeCase.fieldVerification.surveyGeotag || '');
      setSurveyTimestamp(activeCase.fieldVerification.surveyTimestamp || '');
      setNeedMatch(activeCase.fieldVerification.needMatch);
      setLocationMatch(activeCase.fieldVerification.locationMatch);
      setBeneficiaryMatch(activeCase.fieldVerification.beneficiaryMatch);
      setIntervieweeName(activeCase.fieldVerification.intervieweeName || '');
      setIntervieweeRole(activeCase.fieldVerification.intervieweeRole || '');
      setInterviewSummary(activeCase.fieldVerification.interviewSummary || '');
      setBaselineInitial(activeCase.fieldVerification.baselineInitial || '');
      setFeasibilityScore(String(activeCase.fieldVerification.feasibilityScore));
      setRecommendation(activeCase.fieldVerification.recommendation);
      setFindings(activeCase.fieldVerification.findings);
    } else {
      setBaSurveyNo(`BA-SURVEY/${activeCase.ticketNo}`);
      setSurveyGeotag('');
      setSurveyTimestamp(nowWibStamp());
      setNeedMatch(true);
      setLocationMatch(true);
      setBeneficiaryMatch(true);
      setDynamicAnswers({});
      setIntervieweeName(activeCase.proposalDetail?.identity.picName || '');
      setIntervieweeRole('Penanggung Jawab / Ketua');
      setInterviewSummary('');
      setBaselineInitial('');
      setFeasibilityScore('85');
      setRecommendation('Layak');
      setFindings('');
    }
  }, [activeCase?.id]);

  const handleCaptureSurveyGps = () => {
    setSurveyTimestamp(nowWibStamp());
    if (!navigator.geolocation) {
      setSurveyGeotag('-1.85420, 106.10890');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSurveyGeotag(`${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
        setLocatingGps(false);
      },
      () => {
        setSurveyGeotag('-1.85420, 106.10890 (Estimasi Lokasi)');
        setLocatingGps(false);
      },
      { timeout: 5000 }
    );
  };

  const handlePhotoUpload = async (
    target: 'verif' | 'support',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setFeedback(null);
    try {
      const uploaded = await uploadPemohonDocument(file);
      if (target === 'verif') {
        setVerifPhoto({ fileName: uploaded.fileName, url: uploaded.url });
        if (!surveyTimestamp) setSurveyTimestamp(nowWibStamp());
        if (!surveyGeotag) handleCaptureSurveyGps();
      } else {
        setSupportDoc({ fileName: uploaded.fileName, url: uploaded.url });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengunggah berkas dokumentasi.'
      });
    } finally {
      setUploading(false);
    }
  };

  const handleFillDummyAssessment = () => {
    if (!activeCase) return;
    const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const typeToUse = activeCase.proposalDetail?.applicantType || applicantType;
    setApplicantType(typeToUse);

    const nextDyn: Record<string, string> = {};
    (MOBILE_ASSESSMENT_QUESTIONS[typeToUse] || []).forEach((q) => {
      nextDyn[q.key] = q.placeholder.replace(/^Contoh:\s*/i, '');
    });
    setDynamicAnswers(nextDyn);

    setBaSurveyNo(`BA-SURVEY/${activeCase.ticketNo}`);
    setSurveyTimestamp(nowWibStamp());
    setNeedMatch(true);
    setLocationMatch(true);
    setBeneficiaryMatch(true);
    setIntervieweeName(
      activeCase.proposalDetail?.identity.picName ||
        pick(['Hendra Saputra', 'Suryadi', 'Rina Marlina', 'Dedi Kurniawan'])
    );
    setIntervieweeRole(pick(['Ketua Kelompok', 'Penanggung Jawab Lapangan', 'Sekretaris Desa']));
    setInterviewSummary(
      `Berdasarkan wawancara di ${activeCase.locationDetail}, calon penerima manfaat siap melaksanakan kegiatan, memiliki komitmen swadaya, serta lokasi sesuai rencana usulan.`
    );
    setBaselineInitial(
      `Kondisi awal di ${activeCase.locationDetail}: ${activeCase.beneficiaryCount} warga sasaran belum memiliki sarana pendukung memadai dan membutuhkan pendampingan teknis.`
    );
    const score = Math.floor(Math.random() * 12) + 82; // 82..93
    setFeasibilityScore(String(score));
    setRecommendation('Layak');
    setFindings(
      `Hasil verifikasi lapangan di ${activeCase.locationDetail}, ${activeCase.region}: kebutuhan riil tervalidasi, jumlah penerima manfaat sesuai (${activeCase.beneficiaryCount} orang), dan layak direkomendasikan.`
    );
    setSupportDoc({ fileName: 'dummy.pdf', url: '/dummy.pdf' });
    setFeedback(null);
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flow || !activeCase) return;
    if (!interviewSummary.trim()) {
      setFeedback({ type: 'err', text: 'Isi ringkasan hasil wawancara calon penerima manfaat.' });
      return;
    }
    if (!baselineInitial.trim()) {
      setFeedback({
        type: 'err',
        text: 'Isi data baseline awal kondisi sebelum program sebagai pembanding evaluasi.'
      });
      return;
    }
    if (!findings.trim()) {
      setFeedback({ type: 'err', text: 'Isi ringkasan hasil temuan survei lapangan.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const scoreNum = Math.min(100, Math.max(0, Number(feasibilityScore) || 0));
      const today = new Date().toISOString().slice(0, 10);
      const questions = MOBILE_ASSESSMENT_QUESTIONS[applicantType];
      const builtDynamic = questions.map((q) => ({
        label: q.label,
        value: (dynamicAnswers[q.key] || '').trim()
      }));

      const updated = await mutatePpmFlow((latest) => ({
        ...latest,
        cases: latest.cases.map((c) => {
          if (c.id !== activeCase.id) return c;
          const nowDate = new Date();
          const pad = (n: number) => String(n).padStart(2, '0');
          const nowLabel = `${nowDate.getFullYear()}-${pad(nowDate.getMonth() + 1)}-${pad(
            nowDate.getDate()
          )} ${pad(nowDate.getHours())}:${pad(nowDate.getMinutes())}:${pad(nowDate.getSeconds())}`;
          const nowMs = nowDate.getTime();
          const finalBa = baSurveyNo.trim() || `BA-SURVEY/${c.ticketNo}`;
          return {
            ...c,
            stage: 4 as const,
            status: 'Keputusan Komite' as const,
            history: [
              ...(c.history || []),
              {
                id: `chist-${nowMs}`,
                stage: 'Survei Lapangan & BA Survey',
                decision: `${recommendation} (${scoreNum}/100)`,
                actorName: session.name,
                note: `${finalBa} — ${findings.trim()}`,
                actedAt: nowLabel,
                timestampMs: nowMs,
                tone: recommendation === 'Tidak Layak' ? ('rose' as const) : ('emerald' as const)
              }
            ],
            fieldVerification: {
              officerName: session.name,
              verifiedAt: today,
              baSurveyNo: baSurveyNo.trim() || `BA-SURVEY/${c.ticketNo}`,
              applicantType,
              surveyGeotag: surveyGeotag.trim() || undefined,
              surveyTimestamp: surveyTimestamp.trim() || nowWibStamp(),
              needMatch,
              locationMatch,
              beneficiaryMatch,
              dynamicAssessment: builtDynamic,
              intervieweeName: intervieweeName.trim() || undefined,
              intervieweeRole: intervieweeRole.trim() || undefined,
              interviewSummary: interviewSummary.trim(),
              baselineInitial: baselineInitial.trim(),
              feasibilityScore: scoreNum,
              recommendation,
              findings: findings.trim(),
              photoFileName: verifPhoto?.fileName || c.fieldVerification?.photoFileName,
              photoUrl: verifPhoto?.url || c.fieldVerification?.photoUrl,
              supportDocFileName: supportDoc?.fileName || c.fieldVerification?.supportDocFileName,
              supportDocUrl: supportDoc?.url || c.fieldVerification?.supportDocUrl
            },
            reviewerNote: `Survei lapangan & BA Survey (${baSurveyNo.trim() || `BA-SURVEY/${c.ticketNo}`}) selesai oleh ${session.name} (${recommendation}, skor ${scoreNum}/100). Masuk pembahasan Komite Seleksi/Pendanaan.`
          };
        })
      }));
      setFlow(updated);
      setVerifPhoto(null);
      setSupportDoc(null);
      setFeedback({
        type: 'ok',
        text: `Hasil assessment & BA Survey lapangan untuk ${activeCase.ticketNo} berhasil dikirim ke Komite Seleksi.`
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan hasil verifikasi.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMonitoringVisit = async (visit: PpmMonitoringVisit) => {
    if (!flow || !activeCase) return;
    setSaving(true);
    setFeedback(null);
    try {
      const disbursedTranches = (activeCase.agreement?.tranches || []).filter(
        (t) => t.status === 'Dicairkan'
      );
      const activeTermin = disbursedTranches[disbursedTranches.length - 1] || null;
      const isEdit = activeCase.monitoringVisits.some((mv) => mv.id === visit.id);
      const enrichedVisit: PpmMonitoringVisit = {
        ...visit,
        termNumber: visit.termNumber ?? activeTermin?.termNumber ?? 1,
        termLabel: visit.termLabel ?? activeTermin?.label,
        reviewStatus: 'Menunggu Persetujuan',
        reviewedBy: undefined,
        reviewedAt: undefined,
        reviewNote: undefined
      };
      const updated = await mutatePpmFlow((latest) => ({
        ...latest,
        cases: latest.cases.map((c) => {
          if (c.id !== activeCase.id) return c;
          const existsInLatest = c.monitoringVisits.some((mv) => mv.id === enrichedVisit.id);
          const nextVisits = existsInLatest
            ? c.monitoringVisits.map((mv) => (mv.id === enrichedVisit.id ? enrichedVisit : mv))
            : [enrichedVisit, ...c.monitoringVisits];
          return {
            ...c,
            monitoringVisits: nextVisits,
            reviewerNote: `Petugas Lapangan (${session.name}) ${
              existsInLatest ? 'memperbarui' : 'mengirim'
            } laporan monitoring ${enrichedVisit.baMonitoringNo || ''} (${
              enrichedVisit.termLabel || 'Pelaksanaan'
            }, progres ${enrichedVisit.physicalPercent}%). Menunggu pemeriksaan Bidang Implementasi.`,
            history: [
              ...(c.history || []),
              {
                id: `chist-${Date.now()}`,
                stage: 'Monitoring Petugas Lapangan',
                decision: existsInLatest
                  ? 'Perubahan Laporan Monitoring'
                  : 'Laporan Monitoring Masuk',
                actorName: session.name,
                note: `${enrichedVisit.baMonitoringNo || 'Monitoring'} (${
                  enrichedVisit.termLabel || 'Pelaksanaan'
                }) · Progres ${enrichedVisit.physicalPercent}% (${
                  enrichedVisit.reportAlignment || 'Sesuai'
                }).`,
                actedAt: enrichedVisit.visitTimestamp || nowWibStamp(),
                timestampMs: Date.now(),
                tone: 'amber' as const
              }
            ]
          };
        })
      }));
      setFlow(updated);
      setFeedback({
        type: 'ok',
        text: `Laporan monitoring & ${enrichedVisit.baMonitoringNo || 'Berita Acara Monitoring'} (${enrichedVisit.physicalPercent}%) berhasil ${
          isEdit ? 'diperbarui' : 'disimpan'
        } dan terkirim ke Bidang Implementasi.`
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan kunjungan monitoring.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitFinalFieldCheck = async (noteText: string) => {
    if (!flow || !activeCase) return;
    if (!noteText.trim()) {
      setFeedback({ type: 'err', text: 'Tuliskan catatan verifikasi akhir lapangan.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const linkedProgram = flow.programs.find((p) => p.id === activeCase.programId);
      const stamp = nowWibStamp();
      const updated = await mutatePpmFlow((latest) => ({
        ...latest,
        cases: latest.cases.map((c) => {
          if (c.id !== activeCase.id) return c;
          return {
            ...c,
            reviewerNote: `Tim Lapangan (${session.name}) memverifikasi kondisi dan output aktual kegiatan untuk ${c.ticketNo}.`,
            evaluation: {
              targetKpi: linkedProgram?.targetKpi || c.evaluation?.targetKpi || 'Sesuai target program',
              actualAchievement: c.evaluation?.actualAchievement || '',
              kpiStatus: c.evaluation?.kpiStatus || 'Tercapai',
              benefitsSummary: c.evaluation?.benefitsSummary || '',
              challengesSummary: c.evaluation?.challengesSummary || '',
              lessonsLearned: c.evaluation?.lessonsLearned || '',
              ...c.evaluation,
              fieldFinalNote: noteText.trim(),
              fieldVerifiedBy: session.name,
              fieldVerifiedAt: new Date().toISOString().slice(0, 10)
            },
            history: [
              ...(c.history || []),
              {
                id: `chist-${Date.now()}`,
                stage: 'Verifikasi Akhir Lapangan',
                decision: 'Output Aktual Terverifikasi',
                actorName: session.name,
                note: noteText.trim(),
                actedAt: stamp,
                timestampMs: Date.now(),
                tone: 'emerald' as const
              }
            ]
          };
        })
      }));
      setFlow(updated);
      setFeedback({
        type: 'ok',
        text: `Catatan verifikasi kondisi & output aktual untuk ${activeCase.ticketNo} berhasil dikirim ke tim evaluasi PT Timah Tbk.`
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim verifikasi akhir.'
      });
    } finally {
      setSaving(false);
    }
  };

  const pumkSurveyCount = useMemo(
    () => (pumkFlow?.cases || []).filter((c) => c.status === 'Survei Lapangan').length,
    [pumkFlow]
  );

  const renderWorkspace = (layout: PetugasViewportLayout, isOnline: boolean) => {
    const isPhone = layout === 'phone';

    const tabs: {
      key: OfficerTab;
      label: string;
      count: number;
      icon: React.FC<{ className?: string }>;
    }[] = [
      { key: 'verifikasi', label: 'Verifikasi', count: verificationTasks.length, icon: SearchCheck },
      { key: 'monitoring', label: 'Monitoring', count: monitoringTasks.length, icon: Eye },
      { key: 'evaluasi', label: 'Evaluasi Akhir', count: evaluationTasks.length, icon: ClipboardCheck },
      { key: 'survei-pumk', label: 'Survei PUMK', count: pumkSurveyCount, icon: MapPin }
    ];

    return (
      <div className="flex-1 flex flex-col min-h-full bg-[#F4F6F8] text-slate-900">
        {/* Header Petugas Lapangan */}
        <header
          className={`${
            isPhone ? 'px-3.5 h-14' : 'px-4 sm:px-6 h-16'
          } bg-[#071618] text-white border-b border-white/10 flex items-center justify-between gap-2 flex-shrink-0`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {isPhone ? (
              <button
                type="button"
                onClick={onNavigateHome}
                className="flex items-center gap-2 min-w-0 cursor-pointer text-left"
              >
                <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center flex-shrink-0 text-sm font-bold text-emerald-300">
                  PT
                </div>
                <div className="min-w-0 leading-tight">
                  <div className="text-sm font-bold text-white truncate">Petugas Lapangan</div>
                  <div className="text-sm text-slate-300 truncate">{session.name}</div>
                </div>
              </button>
            ) : (
              <>
                <button type="button" onClick={onNavigateHome} className="cursor-pointer">
                  <BrandMark variant="dark" compact />
                </button>
                <div className="hidden sm:block text-sm text-slate-300 truncate border-l border-white/15 pl-3">
                  {session.name} · {session.regionOrUnit}
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={loadData}
              aria-label="Muat ulang tugas"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/15 text-white cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            {!isPhone && (
              <span
                aria-label={isOnline ? 'Terhubung' : 'Offline'}
                className={isOnline ? 'text-emerald-300' : 'text-amber-300'}
              >
                {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
              </span>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-semibold text-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        {/* Tab Bar Navigasi Lapangan */}
        <div
          className={`bg-white border-b border-slate-200 flex-shrink-0 ${
            isPhone ? 'px-2.5 py-2 grid grid-cols-4 gap-1' : 'px-4 sm:px-6 py-2.5 flex items-center gap-2 overflow-x-auto'
          }`}
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            const shortLabel =
              tab.key === 'evaluasi' && isPhone
                ? 'Evaluasi'
                : tab.key === 'survei-pumk' && isPhone
                ? 'PUMK'
                : tab.label;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  setSelectedCaseId(null);
                  updateUrlParams({ tab: tab.key, case: null });
                  setFeedback(null);
                }}
                className={`${
                  isPhone
                    ? 'px-2 py-2 flex-col justify-center text-center gap-0.5'
                    : 'px-3.5 py-2 flex-row gap-2 whitespace-nowrap'
                } rounded-lg text-sm font-semibold inline-flex items-center transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#072924] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span
                    className={`px-1.5 py-0 rounded text-sm font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-slate-800'
                    }`}
                  >
                    {tab.count}
                  </span>
                </span>
                <span className="truncate max-w-full">{shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Main Content */}
        <main
          className={`flex-1 overflow-y-auto ${
            isPhone ? 'px-3.5 py-4 space-y-3.5' : 'p-5 sm:p-8 max-w-5xl w-full mx-auto space-y-5'
          }`}
        >
          {!activeCase && activeTab !== 'survei-pumk' && (
            <div>
              <h1 className={`${isPhone ? 'text-lg' : 'text-2xl'} font-bold text-slate-950`}>
                {activeTab === 'verifikasi'
                  ? 'Tugas Verifikasi Lapangan'
                  : activeTab === 'monitoring'
                  ? 'Monitoring Pelaksanaan'
                  : 'Verifikasi Akhir & Evaluasi'}
              </h1>
              <p className="mt-0.5 text-sm text-slate-600">
                {activeTab === 'verifikasi'
                  ? 'Pilih program untuk mengisi assessment, wawancara, baseline awal, dan BA Survey.'
                  : activeTab === 'monitoring'
                  ? 'Pilih program untuk mencatat kunjungan monitoring & menerbitkan Berita Acara.'
                  : 'Pilih program untuk mengirim catatan verifikasi akhir lapangan.'}
              </p>
            </div>
          )}

          {activeTab === 'survei-pumk' ? (
            <div className="space-y-4">
              <div>
                <h1 className={`${isPhone ? 'text-lg' : 'text-2xl'} font-bold text-slate-950`}>
                  Survei Lapangan Pendanaan PUMK
                </h1>
                <p className="mt-0.5 text-sm text-slate-600">
                  Mencocokkan lokasi, kegiatan usaha, geotag, dan kondisi nyata calon mitra PUMK.
                </p>
              </div>
              <FieldPumkSurveyPanel
                pumkFlow={pumkFlow}
                officerName={session.name}
                isPhone={isPhone}
                onFlowUpdated={setPumkFlow}
              />
            </div>
          ) : (
            <>

          {feedback && (
            <div
              className={`rounded-xl border px-3.5 py-3 text-sm ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5 text-sm text-slate-600">
              Memuat tugas lapangan Program PPM...
            </div>
          ) : !activeCase ? (
            /* HALAMAN AWAL: DAFTAR PROGRAM / TUGAS LAPANGAN + RIWAYAT SUDAH DIKERJAKAN */
            <div className="space-y-4">
              {currentList.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-5 text-sm text-slate-600">
                  Tidak ada tugas Program PPM yang perlu dikerjakan pada tahap ini saat ini.
                </div>
              ) : (
                <div className="space-y-3">
                  {currentList.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedCaseId(item.id);
                        updateUrlParams({ tab: activeTab, case: item.id });
                        setFeedback(null);
                      }}
                      className="w-full text-left rounded-xl border border-slate-200 bg-white hover:border-[#072924] p-4 transition-colors cursor-pointer space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-mono font-semibold text-slate-500">
                          {item.ticketNo}
                        </span>
                        <StatusBadge value={item.status} />
                      </div>
                      <div className="text-base font-bold text-slate-950 leading-snug">
                        {item.title}
                      </div>
                      <div className="text-sm text-slate-600 flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 flex-shrink-0 text-slate-400" />
                        <span className="truncate">
                          {item.locationDetail}, {item.region}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-sm">
                        <span className="text-slate-700 font-medium truncate">
                          {item.partnerName}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#072924] flex-shrink-0">
                          <span>
                            {formatRupiahCompact(
                              item.assessment?.approvedAmount || item.requestedAmount
                            )}
                          </span>
                          <ChevronRight className="w-4 h-4" />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* Riwayat Tugas yang Sudah Dikerjakan (Verifikasi / Monitoring / Evaluasi) */}
              {(() => {
                const historyConfig =
                  activeTab === 'verifikasi'
                    ? {
                        title: 'Riwayat Sudah Diverifikasi',
                        items: verifiedHistoryTasks,
                        getBadge: (item: PpmCase) =>
                          `Sudah Diverifikasi · ${item.fieldVerification?.recommendation || 'Selesai'}`,
                        getLeftMeta: (item: PpmCase) =>
                          `${item.fieldVerification?.baSurveyNo || 'BA Survey'} · Skor ${item.fieldVerification?.feasibilityScore ?? '-'}/100`,
                        getRightDate: (item: PpmCase) =>
                          item.fieldVerification?.verifiedAt || item.submittedAt
                      }
                    : activeTab === 'monitoring'
                    ? {
                        title: 'Riwayat Sudah Dimonitoring',
                        items: monitoringHistoryTasks,
                        getBadge: (item: PpmCase) =>
                          `Sudah Dimonitoring · ${item.monitoringVisits.length} Laporan`,
                        getLeftMeta: (item: PpmCase) => {
                          const v = item.monitoringVisits[0];
                          return `${v?.baMonitoringNo || 'Monitoring Pelaksanaan'} · Fisik ${v?.physicalPercent ?? 100}%`;
                        },
                        getRightDate: (item: PpmCase) =>
                          item.monitoringVisits[0]?.visitedAt || item.submittedAt
                      }
                    : {
                        title: 'Riwayat Sudah Dievaluasi',
                        items: evaluatedHistoryTasks,
                        getBadge: (item: PpmCase) =>
                          item.status === 'Selesai'
                            ? `Sudah Dievaluasi · KPI ${item.evaluation?.kpiStatus || 'Tercapai'}`
                            : 'Sudah Diverifikasi Akhir',
                        getLeftMeta: (item: PpmCase) =>
                          `${
                            item.evaluation?.fieldVerifiedBy
                              ? `Verifikasi ${item.evaluation.fieldVerifiedBy}`
                              : 'Evaluasi Akhir'
                          }${item.lpj ? ` · ${formatRupiahCompact(item.lpj.totalSpent)}` : ''}`,
                        getRightDate: (item: PpmCase) =>
                          item.evaluation?.fieldVerifiedAt ||
                          item.evaluation?.evaluatedAt ||
                          item.submittedAt
                      };

                if (historyConfig.items.length === 0) return null;
                return (
                  <div className="space-y-2.5 pt-2">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                        {historyConfig.title} ({historyConfig.items.length})
                      </h2>
                    </div>
                    <div className="space-y-2.5">
                      {historyConfig.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSelectedCaseId(item.id);
                            updateUrlParams({ tab: activeTab, case: item.id });
                            setFeedback(null);
                          }}
                          className="w-full text-left rounded-xl border border-emerald-200 bg-emerald-50/50 hover:border-emerald-400 p-4 transition-colors cursor-pointer space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-mono font-semibold text-slate-600">
                              {item.ticketNo}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-sm font-semibold">
                              {historyConfig.getBadge(item)}
                            </span>
                          </div>
                          <div className="text-base font-bold text-slate-950 leading-snug">
                            {item.title}
                          </div>
                          <div className="text-sm text-slate-600 flex flex-wrap items-center justify-between gap-2">
                            <span>{historyConfig.getLeftMeta(item)}</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-900">
                              <span>{historyConfig.getRightDate(item)}</span>
                              <ChevronRight className="w-4 h-4" />
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : (
            /* HALAMAN DETAIL & FORM TUGAS TERPILIH */
            <div className="space-y-3.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedCaseId(null);
                  updateUrlParams({ tab: activeTab, case: null });
                  setFeedback(null);
                }}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-950 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Kembali ke Daftar Tugas</span>
              </button>

              <div
                className={
                  isPhone
                    ? 'space-y-3.5'
                    : 'bg-white border border-slate-200 rounded-xl p-6 space-y-5'
                }
              >
                <div
                  className={
                    isPhone
                      ? 'bg-white border border-slate-200 rounded-xl p-4 space-y-1.5'
                      : 'border-b border-slate-200 pb-3.5'
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-mono font-medium text-slate-500">
                      {activeCase.ticketNo}
                    </span>
                    <StatusBadge value={activeCase.status} />
                  </div>
                  <h2 className="text-lg font-bold text-slate-950 leading-snug">
                    {activeCase.title}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {activeCase.partnerName} · {activeCase.locationDetail}, {activeCase.region} (
                    {activeCase.beneficiaryCount.toLocaleString('id-ID')} penerima)
                  </p>
                </div>

                  {/* FORM TAB 1: ASSESSMENT & SURVEI LAPANGAN MOBILE (ATAU RINGKASAN JIKA SUDAH SELESAI) */}
                  {activeTab === 'verifikasi' && activeCase.status !== 'Survei Lapangan' && activeCase.fieldVerification ? (
                    <div className="space-y-3.5 text-sm">
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2 text-emerald-950">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-base">Survei &amp; Verifikasi Selesai</span>
                          <span className="font-semibold">
                            {activeCase.fieldVerification.recommendation} (Skor{' '}
                            {activeCase.fieldVerification.feasibilityScore}/100)
                          </span>
                        </div>
                        <div>
                          <strong>No. BA Survey:</strong>{' '}
                          {activeCase.fieldVerification.baSurveyNo || '-'} ·{' '}
                          {activeCase.fieldVerification.verifiedAt}
                        </div>
                        <div>
                          <strong>Petugas:</strong> {activeCase.fieldVerification.officerName}
                        </div>
                      </div>

                      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 text-slate-700">
                        <div className="font-bold text-slate-950">Hasil Wawancara &amp; Baseline</div>
                        {activeCase.fieldVerification.intervieweeName && (
                          <div>
                            <strong>Narasumber:</strong>{' '}
                            {activeCase.fieldVerification.intervieweeName} (
                            {activeCase.fieldVerification.intervieweeRole || '-'})
                          </div>
                        )}
                        <div>
                          <strong>Wawancara:</strong>{' '}
                          {activeCase.fieldVerification.interviewSummary || '-'}
                        </div>
                        <div>
                          <strong>Baseline Awal:</strong>{' '}
                          {activeCase.fieldVerification.baselineInitial || '-'}
                        </div>
                        <div>
                          <strong>Temuan Lapangan:</strong>{' '}
                          {activeCase.fieldVerification.findings}
                        </div>
                        {activeCase.fieldVerification.supportDocUrl && (
                          <div className="pt-1">
                            <a
                              href={activeCase.fieldVerification.supportDocUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sky-700 hover:underline font-semibold"
                            >
                              Buka Dokumen: {activeCase.fieldVerification.supportDocFileName}
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : activeTab === 'verifikasi' && (
                    <form onSubmit={handleSubmitVerification} className="space-y-3.5 text-sm">
                      <div className="bg-white rounded-xl border border-slate-200 p-4 text-slate-700 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-base font-bold text-slate-950">Ringkasan Usulan</div>
                          <button
                            type="button"
                            onClick={handleFillDummyAssessment}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Sparkles className="w-4 h-4 text-[#072924]" />
                            <span>Dummy Assessment</span>
                          </button>
                        </div>
                        <div>{activeCase.summary}</div>
                      </div>

                      {/* 1. Formulir Dinamis per Jenis Penerima */}
                      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                        <div className="text-base font-bold text-slate-950">
                          Assessment Dinamis per Jenis Penerima
                        </div>
                        <div>
                          <label className="block font-medium text-slate-800 mb-1">
                            Jenis Penerima Manfaat
                          </label>
                          <select
                            value={applicantType}
                            onChange={(e) => {
                              setApplicantType(e.target.value as PpmApplicantType);
                              setDynamicAnswers({});
                            }}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                          >
                            {APPLICANT_TYPE_LIST.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </div>

                        {MOBILE_ASSESSMENT_QUESTIONS[applicantType].map((q) => (
                          <div key={q.key}>
                            <label className="block font-medium text-slate-800 mb-1">
                              {q.label}
                            </label>
                            <input
                              type="text"
                              value={dynamicAnswers[q.key] || ''}
                              onChange={(e) =>
                                setDynamicAnswers((prev) => ({
                                  ...prev,
                                  [q.key]: e.target.value
                                }))
                              }
                              placeholder={q.placeholder}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2"
                            />
                          </div>
                        ))}
                      </div>

                      {/* 2. Survei Lapangan Mobile (BA Survey, GPS & Checklist) */}
                      <div className="rounded-lg border border-slate-200 p-3.5 space-y-3">
                        <div className="font-semibold text-slate-950">
                          Survei Lapangan (BA Survey & Geotag GPS)
                        </div>
                        <div>
                          <label className="block font-medium text-slate-800 mb-1">
                            Nomor Berita Acara Survei (BA Survey) *
                          </label>
                          <input
                            type="text"
                            value={baSurveyNo}
                            onChange={(e) => setBaSurveyNo(e.target.value)}
                            placeholder="Contoh: BA-SURVEY/PPM-2026-001"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2"
                          />
                        </div>

                        <div className="space-y-2 pt-1">
                          <label className="flex items-center gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={needMatch}
                              onChange={(e) => setNeedMatch(e.target.checked)}
                              className="w-4 h-4"
                            />
                            <span>Sesuai kebutuhan riil masyarakat di lokasi</span>
                          </label>
                          <label className="flex items-center gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={locationMatch}
                              onChange={(e) => setLocationMatch(e.target.checked)}
                              className="w-4 h-4"
                            />
                            <span>Lokasi kegiatan jelas, aman, dan siap dilaksanakan</span>
                          </label>
                          <label className="flex items-center gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={beneficiaryMatch}
                              onChange={(e) => setBeneficiaryMatch(e.target.checked)}
                              className="w-4 h-4"
                            />
                            <span>Calon mitra & penerima manfaat sesuai kriteria</span>
                          </label>
                        </div>
                      </div>

                      {/* 3. Wawancara Calon Penerima / Tokoh Setempat */}
                      <div className="rounded-lg border border-slate-200 p-3.5 space-y-3">
                        <div className="font-semibold text-slate-950">
                          Wawancara Calon Penerima Manfaat
                        </div>
                        <div className={`grid grid-cols-1 ${isPhone ? '' : 'sm:grid-cols-2'} gap-2.5`}>
                          <input
                            type="text"
                            value={intervieweeName}
                            onChange={(e) => setIntervieweeName(e.target.value)}
                            placeholder="Nama narasumber yang diwawancarai"
                            className="rounded-lg border border-slate-300 px-3 py-2"
                          />
                          <input
                            type="text"
                            value={intervieweeRole}
                            onChange={(e) => setIntervieweeRole(e.target.value)}
                            placeholder="Peran (mis. Ketua Kelompok / Kepala Desa)"
                            className="rounded-lg border border-slate-300 px-3 py-2"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={interviewSummary}
                          onChange={(e) => setInterviewSummary(e.target.value)}
                          placeholder="Ringkasan hasil wawancara (kesiapan pelaksana, kebutuhan utama, komitmen perawatan) *"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2"
                        />
                      </div>

                      {/* 4. Baseline Awal */}
                      <div className="rounded-lg border border-slate-200 p-3.5 space-y-2">
                        <label className="block font-semibold text-slate-950">
                          Baseline Awal (Kondisi Sebelum Program) *
                        </label>
                        <textarea
                          rows={2}
                          value={baselineInitial}
                          onChange={(e) => setBaselineInitial(e.target.value)}
                          placeholder="Catat data kondisi awal terukur sebelum bantuan (mis. kapasitas produksi awal, jumlah peserta belum terlatih, kondisi sarana saat ini)."
                          className="w-full rounded-lg border border-slate-300 px-3 py-2"
                        />
                      </div>

                      {/* 5. Dokumen Pendukung (Cek Dokumen Pemohon & Unggah Bukti Lapangan) */}
                      <div className="rounded-lg border border-slate-200 p-3.5 space-y-3">
                        <div className="font-semibold text-slate-950">
                          Dokumen Pendukung & Foto Survei
                        </div>
                        {activeCase.documents.length > 0 && (
                          <div className="space-y-1">
                            <div className="text-slate-600">Dokumen yang diunggah pemohon:</div>
                            {activeCase.documents.map((doc) => (
                              <div
                                key={doc.id}
                                className="inline-flex items-center gap-1.5 mr-3 text-sky-800 font-medium"
                              >
                                <FileText className="w-4 h-4" />
                                {doc.url ? (
                                  <a
                                    href={doc.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="hover:underline"
                                  >
                                    {doc.label}
                                  </a>
                                ) : (
                                  <span>{doc.label}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2.5">
                          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 font-semibold text-slate-900 cursor-pointer">
                            <Camera className="w-4 h-4" />
                            <span>{uploading ? 'Mengunggah...' : 'Foto Survei (Kamera)'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              disabled={uploading}
                              onChange={(e) => handlePhotoUpload('verif', e)}
                              className="hidden"
                            />
                          </label>
                          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 font-semibold text-slate-900 cursor-pointer">
                            <Upload className="w-4 h-4" />
                            <span>{uploading ? 'Mengunggah...' : 'Dokumen Pendukung / BA'}</span>
                            <input
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                              disabled={uploading}
                              onChange={(e) => handlePhotoUpload('support', e)}
                              className="hidden"
                            />
                          </label>
                        </div>
                        {verifPhoto && (
                          <div className="text-emerald-800 font-medium">
                            Foto terunggah: {verifPhoto.fileName}
                          </div>
                        )}
                        {supportDoc && (
                          <div className="text-emerald-800 font-medium">
                            Dokumen pendukung: {supportDoc.fileName}
                          </div>
                        )}
                      </div>

                      {/* Skor, Rekomendasi & Temuan Akhir */}
                      <div className={`grid grid-cols-1 ${isPhone ? '' : 'sm:grid-cols-2'} gap-3`}>
                        <div>
                          <label className="block font-medium text-slate-800 mb-1">
                            Skor Kelayakan Lapangan (0–100)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={feasibilityScore}
                            onChange={(e) => setFeasibilityScore(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-800 mb-1">
                            Rekomendasi Lapangan
                          </label>
                          <select
                            value={recommendation}
                            onChange={(e) =>
                              setRecommendation(
                                e.target.value as 'Layak' | 'Layak Bersyarat' | 'Tidak Layak'
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                          >
                            <option value="Layak">Layak</option>
                            <option value="Layak Bersyarat">Layak Bersyarat</option>
                            <option value="Tidak Layak">Tidak Layak</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block font-medium text-slate-800 mb-1">
                          Kesimpulan & Catatan Temuan Survei *
                        </label>
                        <textarea
                          rows={2}
                          value={findings}
                          onChange={(e) => setFindings(e.target.value)}
                          placeholder="Tuliskan kesimpulan hasil verifikasi lapangan."
                          className="w-full rounded-lg border border-slate-300 px-3 py-2"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={saving || uploading}
                        className="w-full py-2.5 rounded-lg bg-[#072924] hover:bg-[#0B3B34] disabled:opacity-60 text-white text-base font-semibold cursor-pointer"
                      >
                        {saving ? 'Mengirim...' : 'Kirim Hasil Assessment & BA Survey'}
                      </button>
                    </form>
                  )}

                  {/* FORM TAB 2: MONITORING LAPANGAN (LAPIS 2 TERMIN + LAPIS 3 LAPORAN) */}
                  {activeTab === 'monitoring' && (
                    <FieldMonitoringPanel
                      key={activeCase.id}
                      activeCase={activeCase}
                      officerName={session.name}
                      isPhone={isPhone}
                      saving={saving}
                      onSaveVisit={handleSaveMonitoringVisit}
                    />
                  )}

                  {/* FORM TAB 3: EVALUASI AKHIR LAPANGAN (LAPIS 2 MENU + LAPIS 3 DETAIL/FORM) */}
                  {activeTab === 'evaluasi' && (
                    <FieldEvaluationPanel
                      key={activeCase.id}
                      activeCase={activeCase}
                      saving={saving}
                      onSubmitFinalCheck={handleSubmitFinalFieldCheck}
                    />
                  )}
              </div>
            </div>
          )}
            </>
          )}
        </main>
      </div>
    );
  };

  return (
    <FieldOfficerDeviceShell onNavigateHome={onNavigateHome}>
      {(layout, isOnline) => renderWorkspace(layout, isOnline)}
    </FieldOfficerDeviceShell>
  );
};
