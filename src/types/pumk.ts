export type PumkStage = 1 | 2 | 3 | 4 | 5 | 6;

export const PUMK_STAGE_LABELS: { stage: PumkStage; title: string; subtitle: string }[] = [
  {
    stage: 1,
    title: 'Pengajuan & Pemeriksaan Awal',
    subtitle: 'Data pemohon, profil usaha, berkas & cek administrasi'
  },
  {
    stage: 2,
    title: 'Analisis 5C & Survei Lapangan',
    subtitle: 'Credit scoring 5C oleh Analis PUMK & survei geotag lapangan'
  },
  {
    stage: 3,
    title: 'Rekomendasi & Keputusan Komite',
    subtitle: 'Rekomendasi Bidang PUMK & keputusan Komite Pendanaan'
  },
  {
    stage: 4,
    title: 'Akad, E-Sign & Pencairan',
    subtitle: 'Penerbitan akad VA, tanda tangan elektronik & pencairan dana'
  },
  {
    stage: 5,
    title: 'Angsuran VA & Pemantauan',
    subtitle: 'Penagihan VA, kolektibilitas, pembinaan & restrukturisasi'
  },
  {
    stage: 6,
    title: 'Pelunasan & Kelanjutan',
    subtitle: 'Evaluasi pelunasan, graduation (naik kelas) atau repeat financing'
  }
];

export type PumkStatus =
  | 'Pengajuan Masuk'
  | 'Perlu Dilengkapi'
  | 'Analisis 5C'
  | 'Survei Lapangan'
  | 'Rekomendasi PUMK'
  | 'Komite Pendanaan'
  | 'Ditolak — Pembinaan'
  | 'Akad & Pencairan'
  | 'Aktif — Pembayaran Angsuran'
  | 'Dalam Penanganan / Restrukturisasi'
  | 'Lunas — Evaluasi Kelanjutan'
  | 'Graduation (Naik Kelas)'
  | 'Repeat Financing';

export type PumkCollectibility =
  | 'Lancar'
  | 'Terlambat'
  | 'Dalam Perhatian Khusus'
  | 'Kurang Lancar'
  | 'Diragukan'
  | 'Macet';

export type PumkPartnerTier = 'Rintisan' | 'Berkembang' | 'Mandiri' | 'Siap Bank (KUR)';

export type PumkDocumentStatus =
  | 'Belum Diunggah'
  | 'Menunggu Pemeriksaan'
  | 'Sesuai'
  | 'Perlu Perbaikan';

export interface PumkDocumentItem {
  id: string;
  label: string;
  required: boolean;
  status: PumkDocumentStatus;
  fileName?: string;
  fileUrl?: string;
  uploadedAt?: string;
  note?: string;
}

export interface PumkAdminVerification {
  verifiedBy: string;
  verifiedAt: string;
  decision: 'Lolos Administrasi' | 'Perlu Dilengkapi';
  missingItems: string[];
  note: string;
}

export interface PumkFiveCAnalysis {
  analystName: string;
  analyzedAt: string;
  character: number;
  capacity: number;
  capital: number;
  condition: number;
  collateral: number;
  creditScore: number;
  estimatedMonthlyNetIncome: number;
  estimatedMonthlyInstallment: number;
  dsrPct: number;
  preliminaryPlafon: number;
  note: string;
}

export interface PumkFieldSurvey {
  officerName: string;
  surveyedAt: string;
  baSurveyNo: string;
  geotagLat: string;
  geotagLng: string;
  geotagAddress: string;
  businessExistsMatch: boolean;
  observedMonthlyRevenue: number;
  conditionSummary: string;
  recommendation: 'Layak' | 'Layak dengan Catatan' | 'Tidak Layak';
  photoName?: string;
  photoUrl?: string;
  note: string;
}

export interface PumkRecommendation {
  preparedBy: string;
  preparedAt: string;
  recommendedPlafon: number;
  recommendedTenorMonths: number;
  adminFeeRatePct: number;
  recommendation:
    | 'Direkomendasikan'
    | 'Direkomendasikan dengan Penyesuaian'
    | 'Tidak Direkomendasikan';
  summary: string;
}

export interface PumkCommitteeDecision {
  decidedBy: string;
  decidedRole: string;
  decidedAt: string;
  decision: 'Setuju' | 'Tolak';
  approvedPlafon: number;
  approvedTenorMonths: number;
  adminFeeRatePct: number;
  note: string;
  coachingPlan?: string;
}

export interface PumkInstallment {
  id: string;
  termNumber: number;
  dueDate: string;
  principalDue: number;
  adminFeeDue: number;
  totalDue: number;
  status: 'Belum Jatuh Tempo' | 'Jatuh Tempo' | 'Menunggu Verifikasi' | 'Lunas' | 'Menunggak';
  paidAt?: string;
  paidAmount?: number;
  paymentRef?: string;
  verifiedBy?: string;
  reminderSentAt?: string;
}

export interface PumkContract {
  contractNo: string;
  vaNumber: string;
  createdAt: string;
  principalAmount: number;
  tenorMonths: number;
  adminFeeRatePct: number;
  monthlyInstallment: number;
  applicantSign?: { name: string; signedAt: string };
  companySign?: { name: string; role: string; signedAt: string };
  disbursedAt?: string;
  disbursedBy?: string;
  disbursementRef?: string;
  disbursedAmount?: number;
}

export interface PumkCoachingLog {
  id: string;
  date: string;
  actorName: string;
  category: 'Pembinaan' | 'Akses Pasar' | 'Tiering';
  note: string;
  newTier?: PumkPartnerTier;
}

export interface PumkCollectionLog {
  id: string;
  date: string;
  actorName: string;
  actionType: 'Early Warning' | 'Collection / Penagihan' | 'Restrukturisasi';
  note: string;
  restructuredTenorMonths?: number;
}

export interface PumkFinalAssessment {
  businessIndependent: boolean;
  revenueCapacityGrew: boolean;
  goodPaymentHistory: boolean;
  readyForBankFinancing: boolean;
  currentMonthlyRevenue?: number;
  capacityGrowthNote?: string;
}

export interface PumkGraduationInfo {
  decidedBy: string;
  decidedAt: string;
  outcome: 'Graduation (Naik Kelas)' | 'Repeat Financing';
  newTier: PumkPartnerTier;
  note: string;
  nextRegNo?: string;
  finalAssessment?: PumkFinalAssessment;
}

export interface PumkHistoryLog {
  id: string;
  stage: PumkStage;
  action: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  tone: 'emerald' | 'amber' | 'rose' | 'sky' | 'slate';
  note?: string;
}

export interface PumkCase {
  id: string;
  regNo: string;
  applicantUsername: string;
  applicantName: string;
  stage: PumkStage;
  status: PumkStatus;
  createdAt: string;
  updatedAt: string;
  identity: {
    applicantName: string;
    applicantForm: string;
    address: string;
    phone: string;
    email: string;
    representativeName: string;
    representativeIdNo: string;
    authorityBasis: string;
  };
  businessProfile: {
    businessName: string;
    sector: string;
    region: string;
    businessAddress: string;
    operatingDuration: string;
    legalForm: string;
    legalityNo: string;
    legalityExpiry: string;
  };
  businessCondition: {
    productsServices: string;
    capacityVolume: string;
    salesChannelCustomers: string;
    workerCount: number;
    monthlyRevenue: number;
    monthlyCost: number;
    otherFinancing: string;
  };
  fundingRequest: {
    requestedAmount: number;
    tenorMonths: number;
    purpose: string;
    budgetBreakdown: string;
    scheduleNeed: string;
    repaymentSource: string;
    bankName: string;
    bankAccount: string;
    bankAccountHolder: string;
  };
  declarations: {
    dataTruth: boolean;
    surveyConsent: boolean;
    dataProcessingConsent: boolean;
    signedAt: string;
  };
  documents: PumkDocumentItem[];
  adminVerification?: PumkAdminVerification;
  fiveC?: PumkFiveCAnalysis;
  fieldSurvey?: PumkFieldSurvey;
  pumkRecommendation?: PumkRecommendation;
  committeeDecision?: PumkCommitteeDecision;
  contract?: PumkContract;
  installments: PumkInstallment[];
  collectibility: PumkCollectibility;
  partnerTier: PumkPartnerTier;
  coachingLogs: PumkCoachingLog[];
  collectionLogs: PumkCollectionLog[];
  simulationRefDate?: string;
  pendingRestructure?: {
    proposedTenorMonths: number;
    note: string;
    proposedBy: string;
    proposedAt: string;
    status: 'Menunggu Persetujuan';
  };
  graduation?: PumkGraduationInfo;
  history: PumkHistoryLog[];
}

export interface PumkFlowSnapshot {
  version: number;
  updatedAt: string;
  cases: PumkCase[];
}
