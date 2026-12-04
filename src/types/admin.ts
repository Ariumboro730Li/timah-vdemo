export type AdminMenuId =
  | 'dashboard'
  | 'perencanaan'
  | 'implementasi'
  | 'pumk'
  | 'monev'
  | 'anggaran'
  | 'mitra'
  | 'penerima'
  | 'dokumen'
  | 'persetujuan'
  | 'pelaporan'
  | 'master'
  | 'administrasi';

export type NavGroupId = 'utama' | 'siklus' | 'sumberdaya' | 'tatakelola';

export interface AdminSubmodule {
  id: string;
  label: string;
  description: string;
}

export interface AdminMenuDef {
  no: number;
  id: AdminMenuId;
  label: string;
  group: NavGroupId;
  summary: string;
  kakRef: string;
  submodules: AdminSubmodule[];
}

export interface SafePemohonUser {
  id: string;
  username: string;
  category: string;
  fullName: string;
  nik: string;
  email: string;
  phone: string;
  region: string;
  createdAt: string;
}

export interface SafeInternalUser {
  id: string;
  username: string;
  nip: string;
  email: string;
  fullName: string;
  role: string;
  unit: string;
  createdAt: string;
}

export interface SafeFieldOfficerUser {
  id: string;
  username: string;
  employeeCode: string;
  fullName: string;
  role: string;
  area: string;
  createdAt: string;
}

export interface UserSnapshotPublic {
  version: number;
  updatedAt: string;
  pemohon: SafePemohonUser[];
  internalUsers: SafeInternalUser[];
  petugasLapangan: SafeFieldOfficerUser[];
}

export type JsonRecord = Record<string, string | number | boolean | undefined>;

export interface PlanningSnapshot {
  version: number;
  updatedAt: string;
  roadmap: JsonRecord[];
  socialMapping: JsonRecord[];
  programs: JsonRecord[];
  rkap: JsonRecord[];
  kpi: JsonRecord[];
  budgetPlans: JsonRecord[];
  budgetRealizations: JsonRecord[];
  disbursements: JsonRecord[];
}

export interface ImplementationSnapshot {
  version: number;
  updatedAt: string;
  ppm: JsonRecord[];
  charity: JsonRecord[];
  flagship: JsonRecord[];
  scoringProposals: JsonRecord[];
  documents: JsonRecord[];
}

export interface PumkSnapshot {
  version: number;
  updatedAt: string;
  partners: JsonRecord[];
  applications: JsonRecord[];
  fiveCAnalysis: JsonRecord[];
  loans: JsonRecord[];
}

export interface MonevSnapshot {
  version: number;
  updatedAt: string;
  monitoringPrograms: JsonRecord[];
  visits: JsonRecord[];
  impactEvaluations: JsonRecord[];
  reports: JsonRecord[];
}

export interface GovernanceSnapshot {
  version: number;
  updatedAt: string;
  vendors: JsonRecord[];
  beneficiaries: JsonRecord[];
  approvals: JsonRecord[];
  approvalHistory: JsonRecord[];
  masterRegions: JsonRecord[];
  masterCategories: JsonRecord[];
  masterPrograms: JsonRecord[];
  masterKpis: JsonRecord[];
  roles: JsonRecord[];
  permissions: JsonRecord[];
  configs: JsonRecord[];
}

export interface AllAdminSnapshots {
  user: UserSnapshotPublic;
  planning: PlanningSnapshot;
  implementation: ImplementationSnapshot;
  pumk: PumkSnapshot;
  monev: MonevSnapshot;
  governance: GovernanceSnapshot;
}
