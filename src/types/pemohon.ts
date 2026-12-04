export type SubmissionType = 'Bantuan Sosial' | 'Program PPM' | 'Pendanaan UMKM';

export type SubmissionStatus =
  | 'Menunggu Verifikasi'
  | 'Dalam Verifikasi'
  | 'Perlu Dilengkapi'
  | 'Proses Pencairan & SPK'
  | 'Menunggu E-Sign'
  | 'Menunggu E-Sign Direksi'
  | 'Menunggu E-Sign Pemohon'
  | 'Siap Pencairan Termin 1'
  | 'Disetujui'
  | 'Layak Bersyarat'
  | 'Ditolak'
  | 'Selesai';

export interface SubmissionTimelineItem {
  step: string;
  date: string;
  status: 'selesai' | 'aktif' | 'menunggu';
  note: string;
}

export interface SubmissionDocument {
  id: string;
  label: string;
  fileName: string;
  sizeLabel: string;
  uploadedAt: string;
  url?: string;
}

export interface SubmissionRequirement {
  id: string;
  name: string;
  instruction: string;
  status: 'Perlu Diunggah' | 'Menunggu Pemeriksaan' | 'Lengkap';
  fileName?: string;
  url?: string;
  uploadedAt?: string;
  applicantNote?: string;
}

export interface SelectionResult {
  decision: string;
  score: number;
  decidedAt: string;
  approvedAmount: number;
  criteriaBreakdown: { label: string; score: number }[];
  committeeNote: string;
}

export interface ProgressReportItem {
  id: string;
  reportedAt: string;
  reportPeriod?: string;
  percent: number;
  activitySummary: string;
  challenges?: string;
  nextPlan?: string;
  spentAmount: number;
  evidenceFileName?: string;
  evidenceUrl?: string;
  photoGeotag?: string;
  photoTimestamp?: string;
  supportDocFileName?: string;
  supportDocUrl?: string;
}

export interface LpjExpenseItem {
  id: string;
  itemName: string;
  amount: number;
}

export interface LpjReport {
  submittedAt: string;
  totalReceived?: number;
  expenseItems?: LpjExpenseItem[];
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
  verificationStatus: 'Terkirim — Menunggu Pemeriksaan' | 'Terverifikasi';
}

export interface PemohonSubmission {
  id: string;
  ticketNo: string;
  ownerUsername: string;
  type: SubmissionType;
  title: string;
  category: string;
  isEmergency?: boolean;
  region: string;
  locationDetail: string;
  requestedAmount: number;
  approvedAmount?: number;
  beneficiaryCount: number;
  tenorMonths?: number;
  businessName?: string;
  nibNumber?: string;
  monthlyRevenue?: number;
  summary: string;
  submittedAt: string;
  status: SubmissionStatus;
  currentStage: string;
  reviewerNote: string;
  timeline: SubmissionTimelineItem[];
  documents: SubmissionDocument[];
  requirements: SubmissionRequirement[];
  selectionResult?: SelectionResult;
  progressReports: ProgressReportItem[];
  lpjReport: LpjReport | null;
}

export interface PemohonSnapshotData {
  version: number;
  updatedAt: string;
  submissions: PemohonSubmission[];
}

export interface PemohonProfile {
  id: string;
  username: string;
  category: string;
  fullName: string;
  nik: string;
  email: string;
  phone: string;
  region: string;
  address?: string;
  legalityNo?: string;
  leaderName?: string;
  businessField?: string;
  bankName?: string;
  bankAccount?: string;
  bankAccountHolder?: string;
  createdAt: string;
}
