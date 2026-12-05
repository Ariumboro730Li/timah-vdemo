import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FilePlus2,
  FileText,
  LogOut,
  Menu,
  PenTool,
  Upload,
  UserCircle2,
  X
} from 'lucide-react';
import { ActiveSession } from '../lib/auth';
import {
  fetchPemohonSnapshot,
  savePemohonSnapshot,
  uploadPemohonDocument
} from '../lib/pemohonApi';
import { fetchPpmFlow, formatTrancheLabel, mutatePpmFlow } from '../lib/ppmApi';
import { evaluatePumkLoanHealth, fetchPumkFlow } from '../lib/pumkApi';
import { getUrlParam, updateUrlParams } from '../lib/urlState';
import { BrandMark } from '../components/BrandMark';
import { formatRupiahCompact, formatRupiahFull, StatStrip, StatusBadge } from '../components/admin/AdminPrimitives';
import { PlanningFormModal } from '../components/admin/AdminPlanningStagesPanel';
import { SubmissionFormSection } from '../components/pemohon/SubmissionFormSection';
import { ProgressAndLpjSection } from '../components/pemohon/ProgressAndLpjSection';
import { ProfileSection } from '../components/pemohon/ProfileSection';
import { PumkCaseDetailModal } from '../components/pemohon/PumkApplicantSection';
import {
  LpjReport,
  PemohonSnapshotData,
  PemohonSubmission,
  ProgressReportItem,
  SubmissionStatus,
  SubmissionType
} from '../types/pemohon';
import { PPM_STAGE_LABELS, PpmCase, PpmFlowSnapshot } from '../types/ppm';
import { PUMK_STAGE_LABELS, PumkCase, PumkFlowSnapshot } from '../types/pumk';

function mapPpmCaseToSubmission(item: PpmCase): PemohonSubmission {
  let mappedStatus: SubmissionStatus = 'Dalam Verifikasi';
  const disbursedTranches = (item.agreement?.tranches || []).filter((t) => t.status === 'Dicairkan');
  const hasDisbursed = disbursedTranches.length > 0;
  const pendingVerifTranche = item.agreement?.tranches.find(
    (t) => t.status === 'Menunggu Verifikasi'
  );
  const hasMonitoringActivity =
    (item.monitoringVisits?.length || 0) > 0 ||
    (item.progressReports?.length || 0) > 0 ||
    Boolean(item.lpj);

  if (item.status === 'Selesai') {
    mappedStatus = 'Selesai';
  } else if (item.status === 'Ditolak') {
    mappedStatus = 'Ditolak';
  } else if (item.status === 'Evaluasi & LPJ' || Boolean(item.evaluation)) {
    mappedStatus = 'Evaluasi & LPJ';
  } else if (item.stage === 5 && item.agreement && !hasDisbursed) {
    if (!item.agreement.direksiSign && !item.agreement.applicantSign) {
      mappedStatus = 'Menunggu E-Sign';
    } else if (!item.agreement.applicantSign) {
      mappedStatus = 'Menunggu E-Sign Pemohon';
    } else if (!item.agreement.direksiSign) {
      mappedStatus = 'Menunggu E-Sign Direksi';
    } else {
      mappedStatus = 'Siap Pencairan Termin 1';
    }
  } else if (pendingVerifTranche) {
    mappedStatus = `Menunggu Verifikasi Termin ${pendingVerifTranche.termNumber}`;
  } else if (hasDisbursed) {
    if (hasMonitoringActivity) {
      mappedStatus = 'Monitoring Pelaksanaan';
    } else {
      const lastLabel = disbursedTranches[disbursedTranches.length - 1]?.label || 'Termin 1';
      const shortTermin = lastLabel.split('(')[0].trim();
      mappedStatus = `Pencairan ${shortTermin}`;
    }
  } else if (item.status === 'Proses Pencairan & SPK') {
    mappedStatus = 'Proses Pencairan & SPK';
  } else if (item.status === 'Perlu Dilengkapi') {
    mappedStatus = 'Perlu Dilengkapi';
  } else if (item.status === 'Disetujui — Pelaksanaan') {
    mappedStatus = hasMonitoringActivity ? 'Monitoring Pelaksanaan' : 'Pencairan Termin 1';
  } else if (item.status === 'Layak Bersyarat') {
    mappedStatus = 'Layak Bersyarat';
  }

  const stageInfo = PPM_STAGE_LABELS[item.stage - 1];
  const timeline = PPM_STAGE_LABELS.map((st) => {
    const stepStatus: 'selesai' | 'aktif' | 'menunggu' =
      item.status === 'Selesai' || st.stage < item.stage
        ? 'selesai'
        : st.stage === item.stage
        ? 'aktif'
        : 'menunggu';

    let note = '';
    if (st.stage === 1) {
      note = `Program direncanakan PT Timah: ${item.programTitle}.`;
    } else if (st.stage === 2) {
      note =
        item.assignmentMode === 'Penetapan Internal'
          ? 'Mitra ditetapkan melalui mekanisme internal PT Timah Tbk.'
          : `Proposal diajukan oleh pemohon (${item.ticketNo}).`;
    } else if (st.stage === 3) {
      note =
        item.status === 'Pemeriksaan Administrasi' ||
        item.status === 'Pemeriksaan Berkas' ||
        item.status === 'Verifikasi & Survei'
          ? 'Bidang Implementasi memeriksa kelengkapan administrasi, identitas, dan duplikasi proposal.'
          : item.status === 'Scoring Proposal'
          ? 'Reviewer BI/BK sedang melakukan penilaian dan scoring proposal.'
          : item.status === 'Review Kepala Divisi'
          ? 'Kabid / Kepala Divisi sedang mereview hasil penilaian dan rekomendasi.'
          : item.status === 'Survei Lapangan'
          ? 'Petugas Lapangan sedang melakukan survei lokasi dan menyusun Berita Acara Survei (BA Survey).'
          : item.fieldVerification
          ? `Survei lapangan & ${item.fieldVerification.baSurveyNo || 'BA Survey'} selesai oleh ${item.fieldVerification.officerName}.`
          : 'Pemeriksaan administrasi, scoring proposal, review Kadiv, dan survei lapangan.';
    } else if (st.stage === 4) {
      note = item.assessment
        ? `Keputusan akhir: ${item.assessment.decision} (Skor ${item.assessment.score}/100).`
        : item.status === 'Keputusan Komite'
        ? 'Komite Seleksi/Pendanaan sedang membahas dan mengambil keputusan seleksi.'
        : item.status === 'Persetujuan Direksi'
        ? 'Menunggu persetujuan akhir Kepala Divisi / Direksi sesuai matriks kewenangan.'
        : 'Pembahasan Komite Seleksi dan persetujuan matriks kewenangan.';
    } else if (st.stage === 5) {
      const hasDisbursed = item.agreement?.tranches.some((t) => t.status === 'Dicairkan');
      note =
        item.agreement && !hasDisbursed
          ? !item.agreement.direksiSign && !item.agreement.applicantSign
            ? 'Dokumen kerja sama terbit — menunggu tanda tangan E-Sign Direksi & Pemohon.'
            : !item.agreement.applicantSign
            ? 'Direksi sudah E-Sign — menunggu tanda tangan E-Sign Anda.'
            : !item.agreement.direksiSign
            ? 'Anda sudah E-Sign — menunggu tanda tangan E-Sign Direksi.'
            : 'E-Sign lengkap — siap pencairan Termin 1 melalui ERP/Bank.'
          : item.status === 'Proses Pencairan & SPK'
          ? 'Bidang Implementasi sedang menyiapkan dokumen kerja sama (SPK/MoU).'
          : pendingVerifTranche
          ? `Pemohon telah melaporkan progres & mengajukan verifikasi Termin ${pendingVerifTranche.termNumber}. Menunggu verifikasi Bidang Implementasi.`
          : item.progressReports.length > 0
          ? `Progres terakhir ${item.progressReports[0].percent}% · ${item.monitoringVisits.length} kunjungan monitoring.`
          : 'Pelaksanaan kegiatan & monitoring berkala oleh PT Timah Tbk.';
    } else {
      note = item.evaluation
        ? `Evaluasi selesai (${item.evaluation.kpiStatus}).`
        : item.lpj
        ? `LPJ terkirim (${item.lpj.submittedAt}), menunggu pemeriksaan & evaluasi KPI.`
        : 'Pengiriman LPJ dan evaluasi capaian terhadap target/KPI.';
    }

    return {
      step: st.label,
      date:
        st.stage === 2
          ? item.submittedAt
          : stepStatus === 'selesai'
          ? 'Selesai'
          : stepStatus === 'aktif'
          ? 'Sedang Berjalan'
          : 'Menunggu',
      status: stepStatus,
      note
    };
  });

  return {
    id: item.id,
    ticketNo: item.ticketNo,
    ownerUsername: item.ownerUsername,
    type: 'Program PPM',
    title: item.title,
    category: item.programTitle,
    region: item.region,
    locationDetail: item.locationDetail,
    requestedAmount: item.requestedAmount,
    approvedAmount: item.assessment?.approvedAmount,
    beneficiaryCount: item.beneficiaryCount,
    summary: item.summary,
    submittedAt: item.submittedAt,
    status: mappedStatus,
    currentStage: stageInfo ? stageInfo.label : item.status,
    reviewerNote: item.reviewerNote,
    timeline,
    documents: item.documents,
    requirements: item.requirements,
    selectionResult: item.assessment
      ? {
          decision: item.assessment.decision,
          score: item.assessment.score,
          decidedAt: item.assessment.decidedAt,
          approvedAmount: item.assessment.approvedAmount,
          criteriaBreakdown: item.assessment.criteriaScores,
          committeeNote: item.assessment.committeeNote
        }
      : undefined,
    tranches: item.agreement?.tranches,
    disbursedAmount: disbursedTranches.reduce((s, t) => s + t.amount, 0),
    progressReports: item.progressReports,
    lpjReport: item.lpj,
    evaluation: item.evaluation || undefined
  };
}

function mapPumkCaseToSubmission(item: PumkCase): PemohonSubmission {
  const stageMeta = PUMK_STAGE_LABELS[item.stage - 1];
  const approvedAmt =
    item.contract?.principalAmount || item.committeeDecision?.approvedPlafon || 0;
  return {
    id: item.id,
    ticketNo: item.regNo,
    ownerUsername: item.applicantUsername,
    type: 'Pendanaan UMKM',
    title: item.businessProfile.businessName,
    category: item.businessProfile.sector || 'Pendanaan PUMK',
    region: item.businessProfile.region,
    locationDetail: item.businessProfile.businessAddress,
    requestedAmount: item.fundingRequest.requestedAmount,
    approvedAmount: approvedAmt > 0 ? approvedAmt : undefined,
    beneficiaryCount: item.businessCondition.workerCount || 1,
    summary: item.fundingRequest.purpose,
    submittedAt: item.createdAt.slice(0, 10),
    status: item.status as SubmissionStatus,
    currentStage: stageMeta ? stageMeta.title : item.status,
    reviewerNote:
      item.committeeDecision?.note ||
      item.pumkRecommendation?.summary ||
      item.adminVerification?.note ||
      item.history[0]?.note ||
      '',
    timeline: PUMK_STAGE_LABELS.map((st) => ({
      step: st.title,
      date: st.stage <= item.stage ? item.updatedAt.slice(0, 10) : 'Menunggu',
      status: st.stage < item.stage ? 'selesai' : st.stage === item.stage ? 'aktif' : 'menunggu',
      note: st.subtitle
    })),
    documents: item.documents.map((d) => ({
      id: d.id,
      label: d.label,
      fileName: d.fileName || '-',
      sizeLabel: d.status,
      uploadedAt: d.uploadedAt || item.createdAt.slice(0, 10),
      url: d.fileUrl
    })),
    requirements: item.documents.map((d) => ({
      id: d.id,
      name: d.label,
      instruction: d.note || 'Dokumen pendukung PUMK',
      status:
        d.status === 'Sesuai'
          ? 'Lengkap'
          : d.status === 'Perlu Perbaikan' || d.status === 'Belum Diunggah'
          ? 'Perlu Diunggah'
          : 'Menunggu Pemeriksaan',
      fileName: d.fileName,
      url: d.fileUrl,
      uploadedAt: d.uploadedAt
    })),
    progressReports: [],
    lpjReport: null
  };
}

type PemohonNavKey =
  | 'status'
  | 'ajukan'
  | 'persyaratan'
  | 'seleksi'
  | 'progres_lpj'
  | 'profil';

interface ApplicantPortalPageProps {
  session: ActiveSession;
  onNavigateHome: () => void;
  onLogout: () => void;
  onSessionUpdated: (nextSession: ActiveSession) => void;
}

export const ApplicantPortalPage: React.FC<ApplicantPortalPageProps> = ({
  session,
  onNavigateHome,
  onLogout,
  onSessionUpdated
}) => {
  const validNavKeys: PemohonNavKey[] = [
    'status',
    'ajukan',
    'persyaratan',
    'seleksi',
    'progres_lpj',
    'profil'
  ];
  const [activeNav, setActiveNav] = useState<PemohonNavKey>(() => {
    const fromUrl = getUrlParam('tab') as PemohonNavKey | null;
    return fromUrl && validNavKeys.includes(fromUrl) ? fromUrl : 'status';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [snapshot, setSnapshot] = useState<PemohonSnapshotData | null>(null);
  const [ppmFlow, setPpmFlow] = useState<PpmFlowSnapshot | null>(null);
  const [pumkFlow, setPumkFlow] = useState<PumkFlowSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<'Semua' | SubmissionType>('Semua');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(() =>
    getUrlParam('id')
  );
  const [detailModalTab, setDetailModalTab] = useState<
    'data' | 'perjanjian' | 'tahapan' | 'dokumen'
  >('data');

  useEffect(() => {
    const onPopState = () => {
      const fromUrl = getUrlParam('tab') as PemohonNavKey | null;
      setActiveNav(fromUrl && validNavKeys.includes(fromUrl) ? fromUrl : 'status');
      setSelectedSubmissionId(getUrlParam('id'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [progressTargetId, setProgressTargetId] = useState<string | null>(null);

  // State unggah persyaratan / dokumen tambahan
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [reqNotes, setReqNotes] = useState<Record<string, string>>({});
  const [actionBanner, setActionBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [esignAgreed, setEsignAgreed] = useState(false);
  const [signingEsign, setSigningEsign] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([fetchPemohonSnapshot(), fetchPpmFlow(), fetchPumkFlow().catch(() => null)])
      .then(([pemohonData, ppmData, pumkData]) => {
        if (active) {
          setSnapshot(pemohonData);
          setPpmFlow(ppmData);
          if (pumkData) setPumkFlow(pumkData);
          setLoadError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Gagal memuat data portal pemohon.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const mySubmissions = useMemo(() => {
    const username = session.identifier.toLowerCase();
    const nameLower = session.name.toLowerCase();
    const ppmItems = (ppmFlow?.cases || [])
      .filter((item) => (item.ownerUsername || '').toLowerCase() === username)
      .map(mapPpmCaseToSubmission);
    const pumkItems = (pumkFlow?.cases || [])
      .filter(
        (item) =>
          item.applicantUsername.toLowerCase() === username ||
          item.applicantName.toLowerCase() === nameLower
      )
      .map(mapPumkCaseToSubmission);
    const otherItems = (snapshot?.submissions || []).filter(
      (item) => (item.ownerUsername || '').toLowerCase() === username
    );
    return [...pumkItems, ...ppmItems, ...otherItems];
  }, [snapshot, ppmFlow, pumkFlow, session.identifier, session.name]);

  const openPpmPrograms = useMemo(() => {
    return (ppmFlow?.programs || []).filter(
      (p) =>
        (p.status === 'Dipublikasikan' || p.status === 'Dibuka') &&
        p.mechanism === 'Pengajuan Terbuka'
    );
  }, [ppmFlow]);

  const isPpmSubmission = (submissionId: string) =>
    Boolean(ppmFlow?.cases.some((c) => c.id === submissionId));

  const persistPpmCases = async (updater: (all: PpmCase[]) => PpmCase[]) => {
    const saved = await mutatePpmFlow((latest) => ({
      ...latest,
      cases: updater(latest.cases)
    }));
    setPpmFlow(saved);
  };

  const pendingRequirementsCount = useMemo(() => {
    return mySubmissions.reduce((total, sub) => {
      const pending = sub.requirements.filter((r) => r.status === 'Perlu Diunggah').length;
      return total + pending;
    }, 0);
  }, [mySubmissions]);

  const filteredSubmissions = useMemo(() => {
    if (typeFilter === 'Semua') return mySubmissions;
    return mySubmissions.filter((item) => item.type === typeFilter);
  }, [mySubmissions, typeFilter]);

  const activeSubmission = useMemo(() => {
    if (!selectedSubmissionId) return null;
    return mySubmissions.find((item) => item.id === selectedSubmissionId) || null;
  }, [selectedSubmissionId, mySubmissions]);

  const persistSubmissions = async (
    updater: (all: PemohonSubmission[]) => PemohonSubmission[]
  ) => {
    if (!snapshot) return;
    const nextSnapshot: PemohonSnapshotData = {
      ...snapshot,
      submissions: updater(snapshot.submissions)
    };
    const saved = await savePemohonSnapshot(nextSnapshot);
    setSnapshot(saved);
  };

  const handleSubmissionCreated = async (newSubmission: PemohonSubmission) => {
    await persistSubmissions((all) => [newSubmission, ...all]);
    setSelectedSubmissionId(newSubmission.id);
  };

  const handlePpmCaseCreated = async (newPpmCase: PpmCase) => {
    await persistPpmCases((all) => [newPpmCase, ...all]);
  };

  const handleUploadExtraDoc = async (submissionId: string, file: File) => {
    setUploadingKey(`extra-${submissionId}`);
    setActionBanner(null);
    try {
      const uploaded = await uploadPemohonDocument(file);
      const docObj = {
        id: `doc-${Date.now()}`,
        label: 'Dokumen Tambahan',
        fileName: uploaded.fileName,
        sizeLabel: uploaded.sizeLabel,
        uploadedAt: new Date().toISOString().slice(0, 10),
        url: uploaded.url
      };
      if (isPpmSubmission(submissionId)) {
        await persistPpmCases((all) =>
          all.map((sub) =>
            sub.id !== submissionId ? sub : { ...sub, documents: [...sub.documents, docObj] }
          )
        );
      } else {
        await persistSubmissions((all) =>
          all.map((sub) =>
            sub.id !== submissionId ? sub : { ...sub, documents: [...sub.documents, docObj] }
          )
        );
      }
      setActionBanner({
        type: 'ok',
        text: `Berkas "${uploaded.fileName}" berhasil ditambahkan ke pengajuan.`
      });
    } catch (err) {
      setActionBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengunggah berkas tambahan.'
      });
    } finally {
      setUploadingKey(null);
    }
  };

  const handleUploadRequirement = async (
    submissionId: string,
    requirementId: string,
    file: File
  ) => {
    setUploadingKey(requirementId);
    setActionBanner(null);
    try {
      const uploaded = await uploadPemohonDocument(file);
      const today = new Date().toISOString().slice(0, 10);
      const applicantNote = (reqNotes[requirementId] || '').trim();

      if (isPpmSubmission(submissionId)) {
        await persistPpmCases((all) =>
          all.map((sub) => {
            if (sub.id !== submissionId) return sub;
            const nextRequirements = sub.requirements.map((req) =>
              req.id === requirementId
                ? {
                    ...req,
                    status: 'Menunggu Pemeriksaan' as const,
                    fileName: uploaded.fileName,
                    url: uploaded.url,
                    uploadedAt: today,
                    applicantNote: applicantNote || req.applicantNote
                  }
                : req
            );
            const remainingMissing = nextRequirements.filter(
              (r) => r.status === 'Perlu Diunggah'
            ).length;
            const matchedReq = sub.requirements.find((r) => r.id === requirementId);
            return {
              ...sub,
              requirements: nextRequirements,
              documents: [
                ...sub.documents,
                {
                  id: `pdoc-${Date.now()}`,
                  label: matchedReq ? matchedReq.name : 'Berkas Persyaratan',
                  fileName: uploaded.fileName,
                  sizeLabel: uploaded.sizeLabel,
                  uploadedAt: today,
                  url: uploaded.url
                }
              ],
              status:
                remainingMissing === 0 && sub.status === 'Perlu Dilengkapi'
                  ? 'Pemeriksaan Administrasi'
                  : sub.status,
              reviewerNote:
                remainingMissing === 0
                  ? 'Seluruh berkas persyaratan Program PPM sudah dilengkapi oleh pemohon dan menunggu pemeriksaan ulang PT Timah Tbk.'
                  : sub.reviewerNote
            };
          })
        );
      } else {
        await persistSubmissions((all) =>
          all.map((sub) => {
            if (sub.id !== submissionId) return sub;
            const nextRequirements = sub.requirements.map((req) =>
              req.id === requirementId
                ? {
                    ...req,
                    status: 'Menunggu Pemeriksaan' as const,
                    fileName: uploaded.fileName,
                    url: uploaded.url,
                    uploadedAt: today,
                    applicantNote: applicantNote || req.applicantNote
                  }
                : req
            );

            const remainingMissing = nextRequirements.filter(
              (r) => r.status === 'Perlu Diunggah'
            ).length;

            const matchedReq = sub.requirements.find((r) => r.id === requirementId);
            const nextDocs = [
              ...sub.documents,
              {
                id: `doc-${Date.now()}`,
                label: matchedReq ? matchedReq.name : 'Berkas Persyaratan',
                fileName: uploaded.fileName,
                sizeLabel: uploaded.sizeLabel,
                uploadedAt: today,
                url: uploaded.url
              }
            ];

            return {
              ...sub,
              requirements: nextRequirements,
              documents: nextDocs,
              status:
                remainingMissing === 0 && sub.status === 'Perlu Dilengkapi'
                  ? 'Dalam Verifikasi'
                  : sub.status,
              currentStage:
                remainingMissing === 0 && sub.status === 'Perlu Dilengkapi'
                  ? 'Pemeriksaan Ulang Berkas'
                  : sub.currentStage,
              reviewerNote:
                remainingMissing === 0 && sub.status === 'Perlu Dilengkapi'
                  ? 'Seluruh berkas persyaratan tambahan telah Anda unggah dan sedang diperiksa kembali oleh tim verifikasi.'
                  : sub.reviewerNote,
              timeline: sub.timeline.map((step) =>
                remainingMissing === 0 && step.step === 'Pemeriksaan Berkas'
                  ? {
                      ...step,
                      note: 'Seluruh berkas tambahan sudah diunggah, menunggu verifikasi ulang.'
                    }
                  : step
              )
            };
          })
        );
      }

      setActionBanner({
        type: 'ok',
        text: `Berkas "${uploaded.fileName}" berhasil diunggah untuk melengkapi persyaratan.`
      });
    } catch (err) {
      setActionBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengunggah berkas persyaratan.'
      });
    } finally {
      setUploadingKey(null);
    }
  };

  const handleAddProgress = async (submissionId: string, item: ProgressReportItem) => {
    if (isPpmSubmission(submissionId)) {
      await persistPpmCases((all) =>
        all.map((sub) =>
          sub.id !== submissionId
            ? sub
            : {
                ...sub,
                progressReports: [item, ...sub.progressReports]
              }
        )
      );
      return;
    }

    await persistSubmissions((all) =>
      all.map((sub) => {
        if (sub.id !== submissionId) return sub;
        return {
          ...sub,
          progressReports: [item, ...sub.progressReports],
          timeline: sub.timeline.map((step) =>
            step.step.includes('Pelaksanaan')
              ? {
                  ...step,
                  note: `Progres kegiatan terakhir ${item.percent}% (${item.reportedAt}).`
                }
              : step
          )
        };
      })
    );
  };

  const handleUpdateProgress = async (submissionId: string, updatedItem: ProgressReportItem) => {
    if (isPpmSubmission(submissionId)) {
      await persistPpmCases((all) =>
        all.map((sub) =>
          sub.id !== submissionId
            ? sub
            : {
                ...sub,
                progressReports: sub.progressReports.map((pr) =>
                  pr.id === updatedItem.id ? updatedItem : pr
                )
              }
        )
      );
      return;
    }

    await persistSubmissions((all) =>
      all.map((sub) => {
        if (sub.id !== submissionId) return sub;
        return {
          ...sub,
          progressReports: sub.progressReports.map((pr) =>
            pr.id === updatedItem.id ? updatedItem : pr
          )
        };
      })
    );
  };

  const handleRequestNextTranche = async (
    submissionId: string,
    trancheId: string,
    requestNote: string
  ) => {
    if (!isPpmSubmission(submissionId)) return;
    const today = new Date().toISOString().slice(0, 10);
    await persistPpmCases((all) =>
      all.map((sub) => {
        if (sub.id !== submissionId || !sub.agreement) return sub;
        const targetTranche = sub.agreement.tranches.find((t) => t.id === trancheId);
        if (!targetTranche) return sub;
        const nextTranches = sub.agreement.tranches.map((t) =>
          t.id === trancheId
            ? {
                ...t,
                status: 'Menunggu Verifikasi' as const,
                verificationRequestedAt: today,
                verificationRequestedBy: session.name,
                verificationRequestNote:
                  requestNote.trim() ||
                  `Pemohon telah melaksanakan kegiatan & melaporkan progres sebelum verifikasi ${targetTranche.label}.`
              }
            : t
        );
        return {
          ...sub,
          agreement: {
            ...sub.agreement,
            tranches: nextTranches
          },
          reviewerNote: `Pemohon (${session.name}) mengajukan Verifikasi ${targetTranche.label} beserta laporan progres & bukti pelaksanaan pada ${today}. Status: Menunggu Verifikasi Termin ${targetTranche.termNumber}.`,
          history: [
            ...(sub.history || []),
            {
              id: `chist-${Date.now()}`,
              stage: 'Pelaksanaan & Pencairan Termin',
              decision: `Menunggu Verifikasi Termin ${targetTranche.termNumber}`,
              actorName: session.name,
              note:
                requestNote.trim() ||
                `Laporan progres & bukti pelaksanaan dikirim untuk pengajuan verifikasi ${targetTranche.label}.`,
              actedAt: `${today} ${new Date().toTimeString().slice(0, 5)} WIB`,
              timestampMs: Date.now(),
              tone: 'amber' as const
            }
          ]
        };
      })
    );
  };

  const handleApplicantEsign = async (caseId: string) => {
    if (!esignAgreed) {
      setActionBanner({
        type: 'err',
        text: 'Centang pernyataan persetujuan hak & kewajiban terlebih dahulu sebelum E-Sign.'
      });
      return;
    }
    setSigningEsign(true);
    setActionBanner(null);
    try {
      const code = `ESIGN-PMH-${Date.now().toString().slice(-6)}`;
      const signedAt = new Date().toISOString().slice(0, 10);
      await persistPpmCases((all) =>
        all.map((sub) => {
          if (sub.id !== caseId || !sub.agreement) return sub;
          const signerName = sub.proposalDetail?.identity.picName || session.name;
          const bothSigned = Boolean(sub.agreement.direksiSign);
          return {
            ...sub,
            status: bothSigned
              ? ('Siap Pencairan Termin 1' as const)
              : ('Menunggu E-Sign Direksi' as const),
            agreement: {
              ...sub.agreement,
              applicantSign: {
                signerName,
                signedAt,
                esignCode: code
              }
            },
            reviewerNote: bothSigned
              ? `E-Sign Direksi & Penanggung Jawab Pemohon lengkap (${sub.agreement.agreementNo}). Bidang Implementasi siap memproses pencairan Termin 1.`
              : `Penanggung Jawab Pemohon telah menandatangani ${sub.agreement.agreementNo} (${code}). Menunggu E-Sign Direksi PT Timah Tbk.`
          };
        })
      );
      setEsignAgreed(false);
      setActionBanner({
        type: 'ok',
        text: `Perjanjian kerja sama berhasil Anda tanda tangani melalui E-Sign (${code}).`
      });
    } catch (err) {
      setActionBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses E-Sign pemohon.'
      });
    } finally {
      setSigningEsign(false);
    }
  };

  const handleSubmitLpj = async (submissionId: string, report: LpjReport) => {
    if (isPpmSubmission(submissionId)) {
      const stamp = `${new Date().toISOString().slice(0, 10)} ${new Date().toTimeString().slice(0, 5)} WIB`;
      await persistPpmCases((all) =>
        all.map((sub) =>
          sub.id !== submissionId
            ? sub
            : {
                ...sub,
                stage: 6,
                status: 'Evaluasi & LPJ',
                lpj: report,
                reviewerNote:
                  'LPJ Akhir telah dikirim oleh Pemohon/Mitra. Menunggu pemeriksaan kelengkapan Bidang Implementasi, verifikasi output Tim Lapangan, persetujuan Kepala Divisi, dan evaluasi BP / Tim Monev.',
                history: [
                  ...(sub.history || []),
                  {
                    id: `chist-${Date.now()}`,
                    stage: 'Pelaporan Akhir & LPJ',
                    decision: 'LPJ Akhir Dikirim',
                    actorName: session.name,
                    note: `Pemohon mengirim LPJ Akhir (Total realisasi Rp ${report.totalSpent.toLocaleString('id-ID')}) beserta lampiran dokumen pertanggungjawaban.`,
                    actedAt: stamp,
                    timestampMs: Date.now(),
                    tone: 'amber' as const
                  }
                ]
              }
        )
      );
      return;
    }

    await persistSubmissions((all) =>
      all.map((sub) => {
        if (sub.id !== submissionId) return sub;
        return {
          ...sub,
          lpjReport: report,
          currentStage: 'Pemeriksaan LPJ',
          timeline: sub.timeline.map((step) =>
            step.step.includes('LPJ')
              ? {
                  ...step,
                  date: report.submittedAt,
                  note: 'LPJ telah dikirim oleh pemohon dan menunggu pemeriksaan tim.'
                }
              : step
          )
        };
      })
    );
  };

  const pumkActionBadge = useMemo(() => {
    const uname = session.identifier.toLowerCase();
    const nameLower = session.name.toLowerCase();
    const mine = (pumkFlow?.cases || []).filter(
      (c) =>
        c.applicantUsername.toLowerCase() === uname ||
        c.applicantName.toLowerCase() === nameLower
    );
    return mine.filter(
      (c) =>
        c.status === 'Perlu Dilengkapi' ||
        c.status === 'Ditolak — Pembinaan' ||
        (c.status === 'Akad & Pencairan' && Boolean(c.contract) && !c.contract?.applicantSign) ||
        evaluatePumkLoanHealth(c).earlyWarningActive
    ).length;
  }, [pumkFlow, session.identifier, session.name]);

  const navItems: {
    key: PemohonNavKey;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      key: 'status',
      label: 'Status Pengajuan',
      icon: ClipboardList,
      badge: pumkActionBadge > 0 ? pumkActionBadge : undefined
    },
    { key: 'ajukan', label: 'Buat Pengajuan', icon: FilePlus2 },
    { key: 'progres_lpj', label: 'Progres & LPJ', icon: ClipboardCheck },
    { key: 'profil', label: 'Profil Saya', icon: UserCircle2 }
  ];

  const handleNavClick = (key: PemohonNavKey) => {
    setActiveNav(key);
    if (key === 'status') {
      setSelectedSubmissionId(null);
    }
    updateUrlParams({ tab: key, id: null });
    setMobileMenuOpen(false);
    setActionBanner(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-20 px-6 border-b border-white/10 flex items-center justify-between">
        <button type="button" onClick={onNavigateHome} className="cursor-pointer">
          <BrandMark variant="dark" />
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 py-5 flex-1 overflow-y-auto space-y-1.5">
        <div className="px-3 pb-2 text-sm font-medium text-slate-400">Menu Portal Pemohon</div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleNavClick(item.key)}
              className={`w-full px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-2 text-left text-base font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-white text-slate-950 font-semibold'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`px-2 py-0.5 rounded-md text-sm font-semibold ${
                    active ? 'bg-amber-100 text-amber-900' : 'bg-amber-500 text-slate-950'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="p-4 border-t border-white/10 text-sm text-slate-300 space-y-1">
        <div className="font-semibold text-white truncate">{session.name}</div>
        <div className="text-slate-400 truncate">
          @{session.identifier} · {session.roleLabel}
        </div>
      </div>
    </div>
  );

  const renderStatusSection = () => {
    const isApprovedOrRunningStatus = (st: string) =>
      st === 'Disetujui' ||
      st === 'Layak Bersyarat' ||
      st === 'Selesai' ||
      st === 'Monitoring Pelaksanaan' ||
      st === 'Evaluasi & LPJ' ||
      st === 'Aktif — Pembayaran Angsuran' ||
      st === 'Dalam Penanganan / Restrukturisasi' ||
      st === 'Lunas — Evaluasi Kelanjutan' ||
      st === 'Graduation (Naik Kelas)' ||
      st === 'Repeat Financing' ||
      st.startsWith('Pencairan Termin') ||
      st.startsWith('Menunggu Verifikasi Termin');

    const approvedCount = mySubmissions.filter((s) => isApprovedOrRunningStatus(s.status)).length;
    const inProcessCount = mySubmissions.filter(
      (s) =>
        s.status === 'Menunggu Verifikasi' ||
        s.status === 'Dalam Verifikasi' ||
        s.status === 'Pengajuan Masuk' ||
        s.status === 'Analisis 5C' ||
        s.status === 'Survei Lapangan' ||
        s.status === 'Rekomendasi PUMK' ||
        s.status === 'Komite Pendanaan' ||
        s.status === 'Akad & Pencairan'
    ).length;

    const activePumkCase = selectedSubmissionId
      ? pumkFlow?.cases.find((c) => c.id === selectedSubmissionId) || null
      : null;

    const activeLinkedPpm = activeSubmission
      ? ppmFlow?.cases.find((c) => c.id === activeSubmission.id)
      : undefined;
    const hasActiveAgreement = Boolean(activeLinkedPpm?.agreement);
    const resolvedDetailTab =
      detailModalTab === 'perjanjian' && !hasActiveAgreement ? 'tahapan' : detailModalTab;

    // Modal Detail Pengajuan PPM / Bantuan Sosial (untuk PUMK menggunakan PumkCaseDetailModal)
    const activeSubmissionModal =
      activeSubmission && !activePumkCase ? (
      <PlanningFormModal
        open={true}
        title={`Detail Pengajuan · ${activeSubmission.ticketNo}`}
        maxWidthClass="max-w-[95vw] xl:max-w-[1440px] h-[90vh]"
        bodyClassName="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden text-sm"
        onClose={() => {
          setSelectedSubmissionId(null);
          updateUrlParams({ tab: 'status', id: null });
          setActionBanner(null);
        }}
        headerExtra={<StatusBadge value={activeSubmission.status} />}
        stickySubheader={
          <div className="space-y-3">
            {actionBanner && (
              <div
                className={`rounded-xl border px-4 py-2.5 text-sm ${
                  actionBanner.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {actionBanner.text}
              </div>
            )}

            <div>
              <div className="text-xs font-mono text-slate-500">
                {activeSubmission.ticketNo} · {activeSubmission.type} · {activeSubmission.category}
              </div>
              <h2 className="mt-0.5 text-xl font-bold text-slate-950">{activeSubmission.title}</h2>
            </div>

            <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-4 py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
              <div>
                <div className="text-slate-500">Dana Diajukan</div>
                <div className="mt-0.5 font-bold text-slate-950 tabular-nums">
                  {formatRupiahFull(activeSubmission.requestedAmount)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Dana Disetujui</div>
                {(() => {
                  const approvedAmt =
                    activeSubmission.selectionResult?.approvedAmount ||
                    ppmFlow?.cases.find((c) => c.id === activeSubmission.id)?.assessment
                      ?.approvedAmount ||
                    0;
                  if (activeSubmission.status === 'Ditolak') {
                    return <div className="mt-0.5 font-semibold text-rose-700">Ditolak</div>;
                  }
                  if (approvedAmt > 0) {
                    return (
                      <div className="mt-0.5 font-bold text-emerald-700 tabular-nums">
                        {formatRupiahFull(approvedAmt)}
                      </div>
                    );
                  }
                  return (
                    <div className="mt-0.5 font-medium text-slate-500">Menunggu persetujuan</div>
                  );
                })()}
              </div>
              <div>
                <div className="text-slate-500">Tanggal Pengajuan</div>
                <div className="mt-0.5 font-semibold text-slate-950">
                  {activeSubmission.submittedAt}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Lokasi</div>
                <div className="mt-0.5 font-semibold text-slate-950">
                  {activeSubmission.locationDetail}, {activeSubmission.region}
                </div>
              </div>
            </div>

            {/* Tabs: Data Pengajuan | Perjanjian & Termin | Tahapan Proses | Dokumen */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDetailModalTab('data')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-colors cursor-pointer ${
                  resolvedDetailTab === 'data'
                    ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Data Pengajuan
              </button>
              {hasActiveAgreement && (
                <button
                  type="button"
                  onClick={() => setDetailModalTab('perjanjian')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-colors cursor-pointer ${
                    resolvedDetailTab === 'perjanjian'
                      ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Perjanjian &amp; Termin
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailModalTab('tahapan')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-colors cursor-pointer ${
                  resolvedDetailTab === 'tahapan'
                    ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Tahapan Proses
              </button>
              <button
                type="button"
                onClick={() => setDetailModalTab('dokumen')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-colors cursor-pointer ${
                  resolvedDetailTab === 'dokumen'
                    ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Dokumen ({activeSubmission.documents.length})
              </button>
            </div>
          </div>
        }
      >
        {/* Sisi Kiri: Data / Perjanjian / Tahapan / Dokumen (scroll terpisah) */}
        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-6 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-[#FAFAF8] p-4 space-y-1.5">
            <div className="text-sm font-semibold text-slate-900">
              Catatan Terbaru dari Tim Verifikasi
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              {activeSubmission.reviewerNote}
            </p>
            <div className="pt-2 flex flex-wrap gap-2">
              {activeSubmission.requirements.some((r) => r.status === 'Perlu Diunggah') && (
                <button
                  type="button"
                  onClick={() => handleNavClick('persyaratan')}
                  className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white text-sm font-semibold cursor-pointer"
                >
                  Lengkapi Persyaratan Sekarang
                </button>
              )}
              {isApprovedOrRunningStatus(activeSubmission.status) && (
                <button
                  type="button"
                  onClick={() => {
                    setProgressTargetId(activeSubmission.id);
                    handleNavClick('progres_lpj');
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold cursor-pointer"
                >
                  Laporkan Progres / Kirim LPJ
                </button>
              )}
            </div>
          </div>

          {resolvedDetailTab === 'data' && (
            activeLinkedPpm?.proposalDetail ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Identitas & Profil Organisasi */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                    1. Identitas &amp; Profil Organisasi
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
                    <div>
                      <div className="text-xs font-medium text-slate-500">Jenis Pemohon</div>
                      <div className="mt-0.5 text-sm font-semibold text-slate-950">
                        {activeLinkedPpm.proposalDetail.applicantType}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Lama Berdiri / Aktif</div>
                      <div className="mt-0.5 text-sm font-medium text-slate-900">
                        {activeLinkedPpm.proposalDetail.organizationProfile.experienceYears}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">Nama Lembaga / Kelompok</div>
                      <div className="mt-0.5 text-sm font-semibold text-slate-950">
                        {activeLinkedPpm.proposalDetail.identity.organizationName}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Penanggung Jawab</div>
                      <div className="mt-0.5 text-sm font-medium text-slate-900">
                        {activeLinkedPpm.proposalDetail.identity.picName}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Kontak</div>
                      <div className="mt-0.5 text-sm font-medium text-slate-900">
                        {activeLinkedPpm.proposalDetail.identity.contact}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">No. Legalitas / Surat Pengantar</div>
                      <div className="mt-0.5 text-sm font-mono font-medium text-slate-900">
                        {activeLinkedPpm.proposalDetail.identity.legalityNumber}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">Alamat Sekretariat / Lokasi</div>
                      <div className="mt-0.5 text-sm font-medium text-slate-900 leading-relaxed">
                        {activeLinkedPpm.proposalDetail.identity.address}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">Struktur Pengurus</div>
                      <div className="mt-0.5 text-sm text-slate-800 leading-relaxed">
                        {activeLinkedPpm.proposalDetail.organizationProfile.structureSummary}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">Rekam Jejak &amp; Pengalaman</div>
                      <div className="mt-0.5 text-sm text-slate-800 leading-relaxed">
                        {activeLinkedPpm.proposalDetail.organizationProfile.trackRecord}
                      </div>
                    </div>
                    {activeLinkedPpm.proposalDetail.organizationProfile.dynamicAnswers.map(
                      (ans, i) => (
                        <div key={i} className="sm:col-span-2">
                          <div className="text-xs font-medium text-slate-500">{ans.label}</div>
                          <div className="mt-0.5 text-sm text-slate-900 leading-relaxed">
                            {ans.value}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </div>

                {/* 2. Rencana Kegiatan & Jadwal */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                    2. Rencana Kegiatan &amp; Jadwal
                  </div>
                  <div className="space-y-3.5">
                    <div>
                      <div className="text-xs font-medium text-slate-500">Program Acuan PT Timah</div>
                      <div className="mt-0.5 text-sm font-semibold text-slate-950">
                        {activeLinkedPpm.programTitle}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Latar Belakang Masalah</div>
                      <div className="mt-0.5 text-sm text-slate-900 leading-relaxed">
                        {activeLinkedPpm.proposalDetail.activityPlan.problemStatement}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Tujuan Pelaksanaan</div>
                      <div className="mt-0.5 text-sm text-slate-900 leading-relaxed">
                        {activeLinkedPpm.proposalDetail.activityPlan.objective}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Bentuk &amp; Metode Kegiatan</div>
                      <div className="mt-0.5 text-sm text-slate-900 leading-relaxed">
                        {activeLinkedPpm.proposalDetail.activityPlan.activityForm}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Periode Pelaksanaan</div>
                      <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900">
                        {activeLinkedPpm.proposalDetail.activityPlan.scheduleStart} s.d.{' '}
                        {activeLinkedPpm.proposalDetail.activityPlan.scheduleEnd}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Rencana Anggaran & Swadaya */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                    3. Rencana Anggaran &amp; Swadaya
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
                    <div>
                      <div className="text-xs font-medium text-slate-500">Dana Diajukan ke PT Timah</div>
                      <div className="mt-0.5 text-sm font-bold text-slate-950 tabular-nums">
                        {formatRupiahFull(activeLinkedPpm.proposalDetail.budgetPlan.requestedAmount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Kontribusi / Swadaya Mitra</div>
                      <div className="mt-0.5 text-sm font-semibold text-emerald-700 tabular-nums">
                        {formatRupiahFull(activeLinkedPpm.proposalDetail.budgetPlan.selfContribution)}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">Rincian Alokasi Anggaran</div>
                      <div className="mt-0.5 text-sm text-slate-900 leading-relaxed whitespace-pre-line">
                        {activeLinkedPpm.proposalDetail.budgetPlan.costBreakdown}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Sasaran, Dampak & Indikator */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                    4. Sasaran, Dampak &amp; Indikator
                  </div>
                  <div className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <div className="text-xs font-medium text-slate-500">Kelompok Sasaran</div>
                        <div className="mt-0.5 text-sm font-semibold text-slate-950">
                          {activeLinkedPpm.proposalDetail.targetAndBenefit.targetGroup}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-medium text-slate-500">Jumlah Penerima Manfaat</div>
                        <div className="mt-0.5 text-sm font-semibold text-slate-950">
                          {activeSubmission.beneficiaryCount.toLocaleString('id-ID')} orang
                        </div>
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Perubahan yang Diharapkan</div>
                      <div className="mt-0.5 text-sm text-slate-900 leading-relaxed">
                        {activeLinkedPpm.proposalDetail.targetAndBenefit.expectedChange}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Output &amp; Outcome</div>
                      <div className="mt-0.5 text-sm text-slate-900 leading-relaxed">
                        {activeLinkedPpm.proposalDetail.targetAndBenefit.outputOutcome}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Indikator Terukur</div>
                      <div className="mt-0.5 text-sm text-slate-900 leading-relaxed">
                        {activeLinkedPpm.proposalDetail.targetAndBenefit.verifiableIndicators}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3.5">
                <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                  Ringkasan Data Pengajuan
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Jenis &amp; Kategori</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-950">
                      {activeSubmission.type} · {activeSubmission.category}
                      {activeSubmission.isEmergency ? ' (Tanggap Darurat)' : ''}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Perkiraan Penerima Manfaat</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-950">
                      {activeSubmission.beneficiaryCount.toLocaleString('id-ID')} orang
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-xs font-medium text-slate-500">Lokasi Kegiatan</div>
                    <div className="mt-0.5 text-sm font-medium text-slate-900">
                      {activeSubmission.locationDetail}, {activeSubmission.region}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-xs font-medium text-slate-500">Uraian &amp; Tujuan Pengajuan</div>
                    <div className="mt-0.5 text-sm text-slate-900 leading-relaxed">
                      {activeSubmission.summary}
                    </div>
                  </div>
                </div>
              </div>
            )
          )}

          {/* Tab: Perjanjian Kerja Sama (SPK/MoU), E-Sign Pemohon & Status Pencairan Termin */}
          {resolvedDetailTab === 'perjanjian' &&
              (() => {
                const linkedPpm = activeLinkedPpm;
                const agreement = linkedPpm?.agreement;
                if (!linkedPpm || !agreement) return null;

              const totalDisbursed = agreement.tranches
                .filter((t) => t.status === 'Dicairkan')
                .reduce((s, t) => s + t.amount, 0);

              return (
                <div className="border border-slate-200 rounded-xl p-5 space-y-4 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <div className="text-slate-500 font-medium">{agreement.docType}</div>
                      <h2 className="mt-0.5 text-base font-bold text-slate-950">
                        Perjanjian {agreement.agreementNo} & Pencairan Termin
                      </h2>
                    </div>
                    <StatusBadge
                      value={
                        agreement.direksiSign && agreement.applicantSign
                          ? 'Ditandatangani Lengkap (E-Sign)'
                          : 'Menunggu Tanda Tangan E-Sign'
                      }
                    />
                  </div>

                  <div className="rounded-lg bg-[#FAFAF8] border border-slate-200 p-4 space-y-2">
                    <div>
                      <span className="font-semibold text-slate-900">
                        Ruang Lingkup & Hak/Kewajiban:
                      </span>{' '}
                      <span className="text-slate-700">{agreement.scopeAndObligations}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">Ketentuan Pelaporan:</span>{' '}
                      <span className="text-slate-700">{agreement.reportingTerms}</span>
                    </div>
                    {agreement.fileName && (
                      <div className="inline-flex items-center gap-1.5 text-sky-800 font-medium">
                        <FileText className="w-4 h-4" />
                        {agreement.fileUrl ? (
                          <a
                            href={agreement.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:underline"
                          >
                            Unduh Dokumen: {agreement.fileName}
                          </a>
                        ) : (
                          <span>{agreement.fileName}</span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Status E-Sign Direksi & Aksi E-Sign Pemohon */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-slate-200 p-3.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">E-Sign Direksi PT Timah</span>
                        <StatusBadge
                          value={agreement.direksiSign ? 'Ditandatangani' : 'Menunggu'}
                        />
                      </div>
                      {agreement.direksiSign ? (
                        <div className="text-slate-600">
                          {agreement.direksiSign.signerName} ·{' '}
                          <code>{agreement.direksiSign.esignCode}</code>
                        </div>
                      ) : (
                        <div className="text-slate-500">Menunggu tanda tangan Direksi.</div>
                      )}
                    </div>

                    <div className="rounded-lg border border-slate-200 p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          E-Sign Penanggung Jawab Pemohon
                        </span>
                        <StatusBadge
                          value={agreement.applicantSign ? 'Ditandatangani' : 'Perlu Tanda Tangan'}
                        />
                      </div>
                      {agreement.applicantSign ? (
                        <div className="text-slate-600">
                          {agreement.applicantSign.signerName} ·{' '}
                          <code>{agreement.applicantSign.esignCode}</code> (
                          {agreement.applicantSign.signedAt})
                        </div>
                      ) : (
                        <div className="space-y-2.5 pt-1">
                          <label className="flex items-start gap-2 cursor-pointer text-slate-700">
                            <input
                              type="checkbox"
                              checked={esignAgreed}
                              onChange={(e) => setEsignAgreed(e.target.checked)}
                              className="w-4 h-4 mt-0.5"
                            />
                            <span>
                              Saya menyetujui hak, kewajiban, serta ketentuan pelaporan dan
                              pencairan termin pada perjanjian ini.
                            </span>
                          </label>
                          <button
                            type="button"
                            disabled={signingEsign}
                            onClick={() => handleApplicantEsign(linkedPpm.id)}
                            className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
                          >
                            <PenTool className="w-4 h-4" />
                            <span>
                              {signingEsign
                                ? 'Memproses E-Sign...'
                                : 'Tanda Tangani Perjanjian (E-Sign)'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Daftar Termin Pencairan */}
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-950">Status Pencairan Termin</span>
                      <span className="text-slate-700">
                        Total Dicairkan:{' '}
                        <strong className="text-emerald-800">
                          {formatRupiahFull(totalDisbursed)}
                        </strong>
                      </span>
                    </div>
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                      {agreement.tranches.map((tr, idx) => {
                        const prevDisbursed =
                          idx === 0 ? true : agreement.tranches[idx - 1].status === 'Dicairkan';
                        const displayStatus =
                          tr.status === 'Dicairkan'
                            ? 'Dicairkan'
                            : tr.status === 'Menunggu Verifikasi'
                            ? 'Menunggu Verifikasi'
                            : tr.termNumber === 1
                            ? 'Belum Dicairkan'
                            : prevDisbursed
                            ? 'Belum Diajukan'
                            : 'Terjadwal';
                        return (
                          <div
                            key={tr.id}
                            className="px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-medium text-slate-950">
                                {formatTrancheLabel(
                                  tr.label,
                                  tr.termNumber,
                                  agreement.tranches.length
                                )}{' '}
                                ({tr.percentage}%) — {formatRupiahFull(tr.amount)}
                              </div>
                              <div className="text-slate-600">{tr.milestoneCondition}</div>
                              {tr.erpReference && (
                                <div className="text-emerald-800 font-medium">
                                  Dicairkan {tr.disbursedAt} · Ref: <code>{tr.erpReference}</code>
                                </div>
                              )}
                            </div>
                            <StatusBadge value={displayStatus} />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}

            {resolvedDetailTab === 'tahapan' && (
              <div>
                <h2 className="text-base font-semibold text-slate-950 mb-3">
                  Tahapan Proses Pengajuan
                </h2>
                <div className="space-y-3">
                  {activeSubmission.timeline.map((step, idx) => (
                    <div key={idx} className="flex items-start gap-3">
                      <div className="mt-0.5 flex-shrink-0">
                        {step.status === 'selesai' ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                        ) : step.status === 'aktif' ? (
                          <Clock className="w-5 h-5 text-amber-700" />
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 border-b border-slate-100 pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              step.status === 'menunggu' ? 'text-slate-500' : 'text-slate-950'
                            }`}
                          >
                            {step.step}
                          </span>
                          <span className="text-sm text-slate-500">{step.date}</span>
                        </div>
                        <p className="mt-0.5 text-sm text-slate-600">{step.note}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {resolvedDetailTab === 'dokumen' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-slate-950">
                    Proposal &amp; Dokumen Terunggah ({activeSubmission.documents.length})
                  </h2>
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 text-sm font-semibold text-slate-900 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>
                      {uploadingKey === `extra-${activeSubmission.id}`
                        ? 'Mengunggah...'
                        : 'Tambah Dokumen'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
                      disabled={uploadingKey === `extra-${activeSubmission.id}`}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) handleUploadExtraDoc(activeSubmission.id, file);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                  {activeSubmission.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-slate-500 flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{doc.label}</div>
                          <div className="text-slate-600 truncate">
                            {doc.url ? (
                              <a
                                href={doc.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sky-800 hover:underline"
                              >
                                {doc.fileName}
                              </a>
                            ) : (
                              doc.fileName
                            )}{' '}
                            · {doc.sizeLabel}
                          </div>
                        </div>
                      </div>
                      <span className="text-slate-500 flex-shrink-0">{doc.uploadedAt}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
        </div>

        {/* Sisi Kanan: Riwayat Proses — scroll terpisah */}
        <aside className="lg:w-[320px] xl:w-[340px] flex-shrink-0 min-h-0 overflow-y-auto p-5 lg:border-l lg:border-slate-200 bg-[#FAFAF8]/60 space-y-3 text-sm">
          <div className="text-base font-bold text-slate-950">Riwayat Proses</div>
          {(() => {
            const items = [...(activeLinkedPpm?.history || [])].sort(
              (a, b) => (b.timestampMs || 0) - (a.timestampMs || 0)
            );
            const toneMap = {
              emerald: 'border-emerald-200 bg-emerald-50/80',
              amber: 'border-amber-200 bg-amber-50/80',
              rose: 'border-rose-200 bg-rose-50/80',
              sky: 'border-sky-200 bg-sky-50/80',
              slate: 'border-slate-200 bg-white'
            };
            if (items.length > 0) {
              return (
                <div className="space-y-2.5">
                  {items.map((h) => (
                    <div
                      key={h.id}
                      className={`rounded-lg border p-3.5 space-y-1 ${toneMap[h.tone]}`}
                    >
                      <div className="font-semibold text-slate-900">
                        {h.stage} · {h.decision}
                      </div>
                      <div className="text-slate-700 font-medium">{h.actorName}</div>
                      <div className="text-xs text-slate-500 font-mono">{h.actedAt}</div>
                      {h.note && (
                        <p className="text-sm text-slate-700 pt-1.5 border-t border-slate-200/70 leading-relaxed">
                          {h.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              );
            }
            const activeHistoryFallback = activeSubmission.timeline.filter(
              (s) => s.status !== 'menunggu'
            );
            if (activeHistoryFallback.length === 0) {
              return <div className="text-slate-500">Belum ada riwayat proses.</div>;
            }
            return (
              <div className="space-y-2.5">
                {activeHistoryFallback.map((st, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg border p-3.5 space-y-1 ${
                      st.status === 'selesai'
                        ? 'border-emerald-200 bg-emerald-50/70'
                        : 'border-amber-200 bg-amber-50/70'
                    }`}
                  >
                    <div className="font-semibold text-slate-900">{st.step}</div>
                    <div className="text-xs font-mono text-slate-500">{st.date}</div>
                    <p className="text-sm text-slate-700 leading-relaxed">{st.note}</p>
                  </div>
                ))}
              </div>
            );
          })()}
        </aside>
      </PlanningFormModal>
    ) : null;

    // Tampilan Awal: Tabel Daftar Pengajuan Saya
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-950">Status Pengajuan</h1>
            <p className="mt-1 text-base text-slate-600">
              Pantau seluruh pengajuan bantuan, program PPM, dan pendanaan UMKM Anda beserta tahap
              prosesnya.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleNavClick('ajukan')}
            className="px-4 py-2.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-sm font-semibold inline-flex items-center gap-2 self-start sm:self-auto cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Buat Pengajuan Baru</span>
          </button>
        </div>

        <StatStrip
          stats={[
            {
              label: 'Total Pengajuan',
              value: String(mySubmissions.length),
              note: 'Semua jenis pengajuan Anda'
            },
            {
              label: 'Perlu Dilengkapi',
              value: String(pendingRequirementsCount),
              note:
                pendingRequirementsCount > 0 ? 'Segera unggah berkas kurang' : 'Semua berkas lengkap'
            },
            {
              label: 'Sedang Diproses',
              value: String(inProcessCount),
              note: 'Verifikasi atau survei lapangan'
            },
            {
              label: 'Disetujui',
              value: String(approvedCount),
              note: 'Siap pelaporan progres & LPJ'
            }
          ]}
        />

        {actionBanner && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              actionBanner.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {actionBanner.text}
          </div>
        )}

        {/* Filter jenis */}
        <div className="flex flex-wrap gap-2">
          {(['Semua', 'Bantuan Sosial', 'Program PPM', 'Pendanaan UMKM'] as const).map((tab) => {
            const active = typeFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setTypeFilter(tab)}
                className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {filteredSubmissions.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
            <p className="text-base text-slate-600">Belum ada pengajuan pada kategori ini.</p>
            <button
              type="button"
              onClick={() => handleNavClick('ajukan')}
              className="px-5 py-2.5 rounded-lg bg-[#0B1F33] text-white text-sm font-semibold cursor-pointer"
            >
              Buat Pengajuan Sekarang
            </button>
          </div>
        ) : (
          <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-4 font-semibold">No. Tiket</th>
                    <th className="py-3 px-4 font-semibold">Judul & Jenis Pengajuan</th>
                    <th className="py-3 px-4 font-semibold">Tanggal</th>
                    <th className="py-3 px-4 font-semibold text-right">Dana</th>
                    <th className="py-3 px-4 font-semibold">Tahap Saat Ini</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredSubmissions.map((sub) => {
                    const missingCount = sub.requirements.filter(
                      (r) => r.status === 'Perlu Diunggah'
                    ).length;
                    const linkedPpm = ppmFlow?.cases.find((c) => c.id === sub.id);
                    const linkedPumk = pumkFlow?.cases.find((c) => c.id === sub.id);
                    const needsApplicantEsign = Boolean(
                      linkedPpm?.agreement && !linkedPpm.agreement.applicantSign
                    );
                    const needsPumkEsign = Boolean(
                      linkedPumk?.status === 'Akad & Pencairan' &&
                        linkedPumk.contract &&
                        !linkedPumk.contract.applicantSign
                    );
                    const linkedPumkHealth = linkedPumk ? evaluatePumkLoanHealth(linkedPumk) : null;
                    const pumkDueInstallments = linkedPumkHealth
                      ? linkedPumkHealth.installments.filter(
                          (i) => i.effectiveStatus === 'Jatuh Tempo' || i.effectiveStatus === 'Menunggak'
                        ).length
                      : 0;

                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                          {sub.ticketNo}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-950">{sub.title}</div>
                          <div className="text-slate-500">
                            {sub.type} · {sub.category}
                            {linkedPumk?.contract?.vaNumber
                              ? ` · VA ${linkedPumk.contract.vaNumber}`
                              : ''}
                          </div>
                          {missingCount > 0 && (
                            <div className="mt-0.5 text-amber-800 font-medium">
                              {missingCount} berkas perlu dilengkapi
                            </div>
                          )}
                          {(needsApplicantEsign || needsPumkEsign) && (
                            <div className="mt-0.5 text-sky-800 font-medium">
                              {needsPumkEsign
                                ? `Akad PUMK (${linkedPumk?.contract?.contractNo}) menunggu E-Sign Anda`
                                : 'Perjanjian kerja sama menunggu E-Sign Anda'}
                            </div>
                          )}
                          {pumkDueInstallments > 0 && (
                            <div
                              className={`mt-0.5 font-medium ${
                                linkedPumkHealth?.isBermasalah ? 'text-rose-700' : 'text-amber-800'
                              }`}
                            >
                              {linkedPumkHealth?.isBermasalah
                                ? `${pumkDueInstallments} angsuran VA menunggak (maks. DPD ${linkedPumkHealth.maxDpd} hari)`
                                : `${pumkDueInstallments} angsuran VA mendekati jatuh tempo`}
                            </div>
                          )}
                          {linkedPumk?.status === 'Ditolak — Pembinaan' && (
                            <div className="mt-0.5 text-rose-700 font-medium">
                              Diarahkan pembinaan — tersedia pengajuan ulang di Detail
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                          {sub.submittedAt}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-slate-950">
                            {formatRupiahFull(sub.requestedAmount)}
                          </div>
                          {(() => {
                            const approvedAmt =
                              sub.selectionResult?.approvedAmount ||
                              linkedPpm?.assessment?.approvedAmount ||
                              linkedPumk?.contract?.principalAmount ||
                              linkedPumk?.committeeDecision?.approvedPlafon ||
                              0;
                            if (sub.status === 'Ditolak' || sub.status === 'Ditolak — Pembinaan') {
                              return (
                                <div className="text-xs font-medium text-rose-600 mt-0.5">
                                  Ditolak
                                </div>
                              );
                            }
                            if (approvedAmt > 0) {
                              return (
                                <div className="text-xs font-medium text-emerald-700 mt-0.5">
                                  Disetujui: {formatRupiahFull(approvedAmt)}
                                </div>
                              );
                            }
                            return (
                              <div className="text-xs text-slate-400 mt-0.5">
                                Menunggu persetujuan
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">{sub.currentStage}</td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusBadge value={sub.status} />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSubmissionId(sub.id);
                              setDetailModalTab(linkedPpm?.agreement ? 'perjanjian' : 'data');
                              updateUrlParams({ tab: 'status', id: sub.id });
                              setActionBanner(null);
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                          >
                            Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeSubmissionModal}
        <PumkCaseDetailModal
          pumkCase={activePumkCase}
          session={session}
          onClose={() => {
            setSelectedSubmissionId(null);
            updateUrlParams({ tab: 'status', id: null });
          }}
          onFlowUpdated={setPumkFlow}
        />
      </div>
    );
  };

  const renderRequirementsSection = () => {
    const subsWithRequirements = mySubmissions.filter((sub) => sub.requirements.length > 0);

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-950">Lengkapi Persyaratan</h1>
          <p className="mt-1 text-base text-slate-600">
            Unggah berkas yang masih kurang sesuai catatan tim verifikasi agar pengajuan Anda dapat
            lanjut ke tahap berikutnya.
          </p>
        </div>

        {actionBanner && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              actionBanner.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {actionBanner.text}
          </div>
        )}

        {subsWithRequirements.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-base text-slate-600">
            Belum ada daftar persyaratan pada pengajuan Anda.
          </div>
        ) : (
          <div className="space-y-5">
            {subsWithRequirements.map((sub) => {
              const missing = sub.requirements.filter((r) => r.status === 'Perlu Diunggah').length;
              return (
                <div
                  key={sub.id}
                  className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <div className="text-sm font-medium text-slate-500">
                        {sub.ticketNo} · {sub.type}
                      </div>
                      <h2 className="mt-0.5 text-lg font-semibold text-slate-950">{sub.title}</h2>
                      <p className="mt-1 text-sm text-slate-600">{sub.reviewerNote}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {missing > 0 ? (
                        <StatusBadge value={`${missing} Berkas Perlu Diunggah`} />
                      ) : (
                        <StatusBadge value="Berkas Lengkap" />
                      )}
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200">
                    {sub.requirements.map((req) => (
                      <div
                        key={req.id}
                        className="py-4 first:pt-1 last:pb-1 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-semibold text-slate-950">
                              {req.name}
                            </span>
                            <StatusBadge
                              value={
                                req.status === 'Perlu Diunggah'
                                  ? 'Perlu Diunggah'
                                  : req.status === 'Menunggu Pemeriksaan'
                                  ? 'Menunggu Pemeriksaan'
                                  : 'Lengkap'
                              }
                            />
                          </div>
                          <p className="text-sm text-slate-600">{req.instruction}</p>
                          {req.fileName && (
                            <div className="text-sm text-sky-800 font-medium inline-flex items-center gap-1.5">
                              <FileText className="w-4 h-4" />
                              {req.url ? (
                                <a
                                  href={req.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="hover:underline"
                                >
                                  {req.fileName}
                                </a>
                              ) : (
                                <span>{req.fileName}</span>
                              )}
                              {req.uploadedAt && (
                                <span className="text-slate-500 font-normal">
                                  ({req.uploadedAt})
                                </span>
                              )}
                            </div>
                          )}
                          {req.applicantNote && (
                            <div className="text-sm text-slate-600">
                              Catatan Anda: {req.applicantNote}
                            </div>
                          )}
                        </div>

                        {req.status !== 'Lengkap' && (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 lg:w-[420px]">
                            <input
                              type="text"
                              value={reqNotes[req.id] || ''}
                              onChange={(e) =>
                                setReqNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                              }
                              placeholder="Catatan singkat (opsional)"
                              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                            />
                            <label className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] px-4 py-2 text-sm font-semibold text-white cursor-pointer whitespace-nowrap">
                              <Upload className="w-4 h-4" />
                              <span>
                                {uploadingKey === req.id ? 'Mengunggah...' : 'Unggah Berkas'}
                              </span>
                              <input
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
                                disabled={uploadingKey === req.id}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (file) handleUploadRequirement(sub.id, req.id, file);
                                }}
                                className="hidden"
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderSelectionSection = () => (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-950">Hasil Seleksi</h1>
        <p className="mt-1 text-base text-slate-600">
          Lihat keputusan penilaian komite, skor kelayakan, nominal yang disetujui, serta catatan
          resmi untuk setiap pengajuan Anda.
        </p>
      </div>

      {mySubmissions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-base text-slate-600">
          Anda belum memiliki pengajuan yang sedang atau telah diseleksi.
        </div>
      ) : (
        <div className="space-y-5">
          {mySubmissions.map((sub) => {
            const result = sub.selectionResult;
            return (
              <div
                key={sub.id}
                className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <div className="text-sm font-medium text-slate-500">
                      {sub.ticketNo} · {sub.type} · Diajukan {sub.submittedAt}
                    </div>
                    <h2 className="mt-1 text-lg font-bold text-slate-950">{sub.title}</h2>
                  </div>
                  <StatusBadge value={result ? result.decision : sub.status} />
                </div>

                {result ? (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="rounded-lg border border-slate-200 p-4">
                        <div className="text-sm text-slate-500">Skor Penilaian</div>
                        <div className="mt-1 text-2xl font-bold text-slate-950 tabular-nums">
                          {result.score} / 100
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 p-4">
                        <div className="text-sm text-slate-500">Nominal Disetujui</div>
                        <div className="mt-1 text-2xl font-bold text-emerald-800 tabular-nums">
                          {formatRupiahFull(result.approvedAmount)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 p-4">
                        <div className="text-sm text-slate-500">Tanggal Keputusan</div>
                        <div className="mt-1 text-lg font-semibold text-slate-950">
                          {result.decidedAt}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="text-sm font-semibold text-slate-900">
                        Rincian Aspek Penilaian
                      </div>
                      {result.criteriaBreakdown.map((item) => (
                        <div key={item.label} className="space-y-1">
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-700">{item.label}</span>
                            <span className="font-semibold text-slate-950 tabular-nums">
                              {item.score} / 100
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#0B1F33]"
                              style={{ width: `${Math.min(100, item.score)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-lg bg-[#FAFAF8] border border-slate-200 p-4">
                      <div className="text-sm font-semibold text-slate-900">
                        Catatan Komite Penilai
                      </div>
                      <p className="mt-1 text-sm text-slate-700 leading-relaxed">
                        {result.committeeNote}
                      </p>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setProgressTargetId(sub.id);
                          handleNavClick('progres_lpj');
                        }}
                        className="px-5 py-2.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-sm font-semibold cursor-pointer"
                      >
                        Lanjut ke Laporan Progres & LPJ
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-sm text-slate-600 space-y-2">
                    <p>
                      Pengajuan ini masih berada pada tahap{' '}
                      <strong className="text-slate-900">{sub.currentStage}</strong>. Hasil seleksi
                      akan ditampilkan di sini setelah proses verifikasi dan penilaian selesai.
                    </p>
                    {sub.status === 'Perlu Dilengkapi' && (
                      <button
                        type="button"
                        onClick={() => handleNavClick('persyaratan')}
                        className="mt-1 px-4 py-2 rounded-lg bg-[#0B1F33] text-white text-sm font-semibold cursor-pointer"
                      >
                        Lengkapi Persyaratan Terlebih Dahulu
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAFAF8] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 flex-shrink-0 flex-col bg-[#0B1521] text-white border-r border-slate-800 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] bg-[#0B1521] text-white h-full shadow-xl">
            {renderSidebarContent()}
          </div>
          <button
            type="button"
            aria-label="Tutup menu samping"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-slate-950/40"
          />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-20 px-4 sm:px-8 lg:px-10 border-b border-slate-200/90 bg-white flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-base font-semibold text-slate-950 truncate">{session.name}</div>
              <div className="text-sm text-slate-500 truncate">
                Portal Pemohon · {session.regionOrUnit}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-shrink-0">
            <button
              type="button"
              onClick={onNavigateHome}
              className="hidden sm:inline-flex px-3.5 py-2 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 text-sm font-medium cursor-pointer"
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 lg:px-10 py-8 max-w-[1440px] w-full mx-auto">
          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-base text-slate-600">
              Memuat data Portal Pemohon...
            </div>
          ) : loadError ? (
            <div className="bg-white border border-rose-200 rounded-xl p-6 text-base text-rose-800">
              {loadError}
            </div>
          ) : activeNav === 'status' ? (
            renderStatusSection()
          ) : activeNav === 'ajukan' ? (
            <SubmissionFormSection
              ownerUsername={session.identifier}
              partnerName={session.name}
              defaultRegion={session.regionOrUnit}
              openPpmPrograms={openPpmPrograms}
              session={session}
              initialType={typeFilter === 'Pendanaan UMKM' ? 'Pendanaan UMKM' : undefined}
              onPumkFlowUpdated={setPumkFlow}
              onSubmitCreated={handleSubmissionCreated}
              onPpmCaseCreated={handlePpmCaseCreated}
              onGoToStatusTable={() => {
                setSelectedSubmissionId(null);
                handleNavClick('status');
              }}
            />
          ) : activeNav === 'persyaratan' ? (
            renderRequirementsSection()
          ) : activeNav === 'seleksi' ? (
            renderSelectionSection()
          ) : activeNav === 'progres_lpj' ? (
            <ProgressAndLpjSection
              submissions={mySubmissions}
              applicantName={session.name}
              initialSubmissionId={progressTargetId}
              onAddProgress={handleAddProgress}
              onUpdateProgress={handleUpdateProgress}
              onRequestNextTranche={handleRequestNextTranche}
              onSubmitLpj={handleSubmitLpj}
            />
          ) : (
            <ProfileSection
              username={session.identifier}
              onSessionUpdated={onSessionUpdated}
            />
          )}
        </main>
      </div>
    </div>
  );
};
