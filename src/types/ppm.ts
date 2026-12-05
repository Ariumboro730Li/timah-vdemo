export type PpmMechanism = 'Pengajuan Terbuka' | 'Penetapan Langsung';

export type PpmProgramStatus =
  | 'Draft Program'
  | 'Review Substansi'
  | 'Perlu Revisi'
  | 'Review Kepala Divisi'
  | 'Persetujuan Direksi'
  | 'Disetujui Direksi'
  | 'Dipublikasikan'
  | 'Dibuka'
  | 'Berjalan'
  | 'Selesai';

export interface PpmProgramRevisionEntry {
  versionNo: string;
  actorName: string;
  note: string;
  updatedAt: string;
  timestampMs?: number;
}

export interface PpmProgramApprovalLog {
  id: string;
  stage: string;
  decision: string;
  actorName: string;
  note?: string;
  actedAt: string; // YYYY-MM-DD HH:mm:ss
  timestampMs: number;
  tone: 'emerald' | 'rose' | 'amber' | 'slate';
}

export interface PpmProgramReviewLog {
  actorName: string;
  decision: 'Disetujui' | 'Perlu Revisi';
  note: string;
  actedAt: string;
}

export interface PpmRoadmapItem {
  id: string;
  code: string;
  title: string;
  period: string;
  rjppAlignment: string;
  strategicDirection: string;
  priorityPilar: string;
  stakeholderPriorities: string;
  sdgsTags: string[];
  status: 'Draft' | 'Aktif' | 'Review';
  createdAt: string;
  createdBy: string;
}

export interface PpmSocialMappingItem {
  id: string;
  code: string;
  title?: string;
  region: string;
  district: string;
  ringCategory: 'Ring 1' | 'Ring 2' | 'Ring 3';
  dataSource: string;
  socioEcoSummary: string;
  stakeholders: string;
  needsAssessment: string;
  priorityScore: number;
  recommendedPilar: string;
  roadmapId?: string;
  createdAt: string;
  createdBy: string;
}

export interface PpmRkapItem {
  id: string;
  code: string;
  fiscalYear: string;
  versionNo: string;
  programId: string;
  programTitle: string;
  pilar: string;
  region: string;
  unitBidang: string;
  quarterPlan: string;
  allocatedBudget: number;
  activityBreakdown: string;
  revisionNote?: string;
  status: 'Draft' | 'Diajukan Review' | 'Revisi' | 'Disetujui';
  updatedAt: string;
  updatedBy: string;
}

export interface PpmKpiItem {
  id: string;
  code: string;
  programId: string;
  programTitle: string;
  indicatorName: string;
  definition: string;
  unit: string;
  baseline: string;
  target: string;
  period: string;
  dataSource: string;
  createdAt: string;
  createdBy: string;
}

export interface PpmProgramPlan {
  id: string;
  code: string;
  title: string;
  pilar: string;
  activitySummary: string;
  region: string;
  locationDetail: string;
  startDate: string;
  endDate: string;
  budgetRkap: number;
  targetKpi: string;
  targetBeneficiaries: number;
  criteria: string;
  mechanism: PpmMechanism;
  status: PpmProgramStatus;
  createdAt: string;
  createdBy?: string;
  roadmapId?: string;
  socialMappingId?: string;
  socialMappingIds?: string[];
  tocInput?: string;
  tocOutput?: string;
  tocOutcome?: string;
  tocImpact?: string;
  assumptions?: string;
  risks?: string;
  versionNo?: string;
  history?: PpmProgramApprovalLog[];
  substanceReview?: PpmProgramReviewLog | null;
  revisionHistory?: PpmProgramRevisionEntry[];
  kadivReview?: PpmProgramReviewLog | null;
  direksiApproval?: PpmProgramReviewLog | null;
  publishedBy?: string;
  publishedAt?: string;
}

export type PpmStageNumber = 1 | 2 | 3 | 4 | 5 | 6;

export type PpmCaseStatus =
  | 'Pengajuan Masuk'
  | 'Pemeriksaan Administrasi'
  | 'Pemeriksaan Berkas'
  | 'Perlu Dilengkapi'
  | 'Scoring Proposal'
  | 'Review Kepala Divisi'
  | 'Survei Lapangan'
  | 'Verifikasi & Survei'
  | 'Penilaian Implementasi'
  | 'Keputusan Komite'
  | 'Persetujuan Direksi'
  | 'Proses Pencairan & SPK'
  | 'Menunggu E-Sign'
  | 'Menunggu E-Sign Direksi'
  | 'Menunggu E-Sign Pemohon'
  | 'Siap Pencairan Termin 1'
  | 'Menunggu Persetujuan'
  | 'Disetujui — Pelaksanaan'
  | 'Layak Bersyarat'
  | 'Ditolak'
  | 'Evaluasi & LPJ'
  | 'Selesai';

export interface PpmDocument {
  id: string;
  label: string;
  fileName: string;
  sizeLabel: string;
  uploadedAt: string;
  url?: string;
}

export interface PpmRequirement {
  id: string;
  name: string;
  instruction: string;
  status: 'Perlu Diunggah' | 'Menunggu Pemeriksaan' | 'Lengkap';
  fileName?: string;
  url?: string;
  uploadedAt?: string;
  applicantNote?: string;
}

export interface PpmFieldVerification {
  officerName: string;
  verifiedAt: string;
  baSurveyNo?: string;
  applicantType?: PpmApplicantType;
  surveyGeotag?: string;
  surveyTimestamp?: string;
  needMatch: boolean;
  locationMatch: boolean;
  beneficiaryMatch: boolean;
  dynamicAssessment?: { label: string; value: string }[];
  intervieweeName?: string;
  intervieweeRole?: string;
  interviewSummary?: string;
  baselineInitial?: string;
  feasibilityScore: number;
  recommendation: 'Layak' | 'Layak Bersyarat' | 'Tidak Layak';
  findings: string;
  photoFileName?: string;
  photoUrl?: string;
  supportDocFileName?: string;
  supportDocUrl?: string;
}

export interface PpmInternalAssessment {
  completenessOk: boolean;
  score: number;
  criteriaScores: { label: string; score: number }[];
  decision: 'Disetujui' | 'Layak Bersyarat' | 'Ditolak';
  approvedAmount: number;
  approverName: string;
  decidedAt: string;
  committeeNote: string;
}

export interface PpmProgressReport {
  id: string;
  reportedAt: string;
  reportPeriod?: string;
  termNumber?: number;
  termLabel?: string;
  percent: number;
  spentAmount: number;
  activitySummary: string;
  beneficiaryAttended?: string;
  challenges?: string;
  nextPlan?: string;
  evidenceFileName?: string;
  evidenceUrl?: string;
  photoGeotag?: string;
  photoTimestamp?: string;
  attendanceFileName?: string;
  attendanceUrl?: string;
  transactionProofFileName?: string;
  transactionProofUrl?: string;
  supportDocFileName?: string;
  supportDocUrl?: string;
  reviewStatus?: 'Menunggu Persetujuan' | 'Disetujui' | 'Perlu Revisi';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface PpmMonitoringVisit {
  id: string;
  baMonitoringNo?: string;
  visitedAt: string;
  visitTimestamp?: string;
  termNumber?: number;
  termLabel?: string;
  officerName: string;
  visitType?: 'Monitoring Rutin' | 'Monitoring Khusus' | 'Tindak Lanjut Temuan';
  gpsLocation?: string;
  checklistPassed?: string[];
  checklistTotal?: number;
  physicalPercent: number;
  budgetUsedEstimate: number;
  beneficiariesMet?: number;
  fieldCondition: string;
  reportAlignment?: 'Sesuai' | 'Sebagian Sesuai' | 'Tidak Sesuai';
  interviewNote?: string;
  findings?: string;
  planDeviation?: string;
  issues: string;
  risksFound?: string;
  findingPriority?: 'Rendah' | 'Sedang' | 'Tinggi';
  photoFileName?: string;
  photoUrl?: string;
  activityPhotoFileName?: string;
  activityPhotoUrl?: string;
  beneficiaryPhotoFileName?: string;
  beneficiaryPhotoUrl?: string;
  officerDigitalSign?: string;
  counterpartName?: string;
  counterpartDigitalSign?: string;
  recommendation?: string;
  actionRequired?: string;
  followUpPic?: 'Mitra' | 'PT Timah' | 'Bersama (Mitra & PT Timah)';
  followUpDeadline?: string;
  followUpStatus?: 'Belum Dimulai' | 'Dalam Proses' | 'Selesai';
  reviewStatus?: 'Menunggu Persetujuan' | 'Disetujui' | 'Perlu Revisi';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface PpmLpjReport {
  submittedAt: string;
  totalReceived?: number;
  expenseItems?: { id: string; itemName: string; amount: number }[];
  expenseBreakdownNote?: string;
  totalSpent: number;
  remainingBalance: number;
  outcomeSummary: string;
  receiptFileName?: string;
  receiptUrl?: string;
  lpjFileName: string;
  lpjUrl?: string;
  bastFileName?: string;
  bastUrl?: string;
  finalDocFileName?: string;
  finalDocUrl?: string;
  verificationStatus: 'Terkirim — Menunggu Pemeriksaan' | 'Perlu Revisi' | 'Terverifikasi';
  implementationCheckedBy?: string;
  implementationCheckedAt?: string;
  implementationNote?: string;
  kadivReviewedBy?: string;
  kadivReviewedAt?: string;
  kadivReviewNote?: string;
}

export interface PpmEvaluation {
  targetKpi: string;
  actualAchievement: string;
  kpiStatus: 'Tercapai' | 'Tercapai Sebagian' | 'Belum Tercapai';
  benefitsSummary: string;
  challengesSummary: string;
  lessonsLearned: string;
  fieldFinalNote?: string;
  fieldVerifiedBy?: string;
  fieldVerifiedAt?: string;
  evaluatedBy?: string;
  evaluatedAt?: string;
}

export type PpmApplicantType =
  | 'Kelompok Masyarakat'
  | 'Koperasi'
  | 'UMK'
  | 'Pemerintah Desa'
  | 'Sekolah / Lembaga Pendidikan'
  | 'Mitra Pelaksana';

export interface PpmProposalDetail {
  applicantType: PpmApplicantType;
  identity: {
    organizationName: string;
    picName: string;
    address: string;
    contact: string;
    legalityNumber: string;
  };
  organizationProfile: {
    experienceYears: string;
    structureSummary: string;
    trackRecord: string;
    dynamicAnswers: { label: string; value: string }[];
  };
  activityPlan: {
    problemStatement: string;
    objective: string;
    activityForm: string;
    scheduleStart: string;
    scheduleEnd: string;
  };
  budgetPlan: {
    requestedAmount: number;
    selfContribution: number;
    costBreakdown: string;
  };
  targetAndBenefit: {
    targetGroup: string;
    expectedChange: string;
    outputOutcome: string;
    verifiableIndicators: string;
  };
}

export interface PpmEsignRecord {
  signerName: string;
  signedAt: string;
  esignCode: string;
}

export interface PpmPaymentTranche {
  id: string;
  termNumber: number;
  label: string;
  percentage: number;
  amount: number;
  milestoneCondition: string;
  status: 'Menunggu' | 'Menunggu Verifikasi' | 'Dicairkan';
  disbursedAt?: string;
  erpReference?: string;
  verificationNote?: string;
  processedBy?: string;
  verificationRequestedAt?: string;
  verificationRequestedBy?: string;
  verificationRequestNote?: string;
}

export interface PpmAgreement {
  docType: 'SPK / Perjanjian Kerja Sama' | 'MoU / Kesepakatan';
  agreementNo: string;
  scopeAndObligations: string;
  reportingTerms: string;
  fileName?: string;
  fileUrl?: string;
  preparedBy: string;
  preparedAt: string;
  direksiSign: PpmEsignRecord | null;
  applicantSign: PpmEsignRecord | null;
  tranches: PpmPaymentTranche[];
}

export interface PpmCase {
  id: string;
  ticketNo: string;
  programId: string;
  programTitle: string;
  ownerUsername: string;
  partnerName: string;
  assignmentMode: 'Pengajuan Pemohon' | 'Penetapan Internal';
  title: string;
  region: string;
  locationDetail: string;
  requestedAmount: number;
  beneficiaryCount: number;
  summary: string;
  submittedAt: string;
  stage: PpmStageNumber;
  status: PpmCaseStatus;
  reviewerNote: string;
  proposalDetail?: PpmProposalDetail;
  documents: PpmDocument[];
  requirements: PpmRequirement[];
  adminCheck?: {
    checkedBy: string;
    checkedAt: string;
    adminComplete: boolean;
    identityValid: boolean;
    noDuplication: boolean;
    note: string;
  } | null;
  fieldVerification: PpmFieldVerification | null;
  implementationReview?: {
    officerName: string;
    score: number;
    criteriaScores: { label: string; score: number }[];
    recommendedAmount: number;
    note: string;
    reviewedAt: string;
  } | null;
  kadivCaseReview?: PpmProgramReviewLog | null;
  committeeDecision?: {
    decidedBy: string;
    decidedAt: string;
    decision: 'Disetujui' | 'Layak Bersyarat' | 'Ditolak';
    recommendedAmount: number;
    note: string;
  } | null;
  disbursement?: {
    processedBy: string;
    processedAt: string;
    agreementNo: string;
    disbursedAmount: number;
    note: string;
  } | null;
  agreement?: PpmAgreement | null;
  history?: PpmProgramApprovalLog[];
  assessment: PpmInternalAssessment | null;
  progressReports: PpmProgressReport[];
  monitoringVisits: PpmMonitoringVisit[];
  lpj: PpmLpjReport | null;
  evaluation: PpmEvaluation | null;
}

export interface PpmFlowSnapshot {
  version: number;
  updatedAt: string;
  roadmaps?: PpmRoadmapItem[];
  socialMappings?: PpmSocialMappingItem[];
  programs: PpmProgramPlan[];
  rkapItems?: PpmRkapItem[];
  kpiItems?: PpmKpiItem[];
  cases: PpmCase[];
}

export const PPM_STAGE_LABELS: { stage: PpmStageNumber; label: string; short: string }[] = [
  { stage: 1, label: 'Perencanaan oleh PT Timah', short: 'Perencanaan' },
  { stage: 2, label: 'Pengajuan / Penetapan Mitra', short: 'Pengajuan / Penetapan' },
  { stage: 3, label: 'Verifikasi & Penilaian', short: 'Verifikasi & Penilaian' },
  { stage: 4, label: 'Review & Persetujuan', short: 'Persetujuan' },
  { stage: 5, label: 'Pelaksanaan & Monitoring', short: 'Pelaksanaan & Monitoring' },
  { stage: 6, label: 'Evaluasi & Pelaporan', short: 'Evaluasi & Pelaporan' }
];
