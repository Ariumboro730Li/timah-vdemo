import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  FileText,
  MapPin,
  PenTool,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  UserCheck,
  XCircle
} from 'lucide-react';
import { OPERATIONAL_REGIONS } from '../../lib/auth';
import {
  calculateMonthlyInstallment,
  calculateRemainingBalance,
  computeFiveCScore,
  createDefaultPumkDocuments,
  evaluatePumkLoanHealth,
  fetchPumkFlow,
  generatePumkInstallments,
  getCollectibilityGroup,
  mutatePumkFlow,
  nowStampWib,
  PumkPartnerGroup,
  shiftIsoDate
} from '../../lib/pumkApi';
import { getUrlParam, updateUrlParams } from '../../lib/urlState';
import {
  PUMK_STAGE_LABELS,
  PumkCase,
  PumkCollectibility,
  PumkDocumentStatus,
  PumkFlowSnapshot,
  PumkPartnerTier,
  PumkStatus
} from '../../types/pumk';
import { PlanningFormModal } from './AdminPlanningStagesPanel';
import { formatRupiahCompact, formatRupiahFull, StatStrip, StatusBadge } from './AdminPrimitives';
import { formatRupiahInputValue, parseRupiahInput, RupiahInput } from '../RupiahInput';

interface AdminPumkWorkspaceProps {
  submoduleId: string;
  userRole: string;
  userName: string;
  onFlowChanged?: (flow: PumkFlowSnapshot) => void;
}

const COLLECTIBILITY_OPTIONS: PumkCollectibility[] = [
  'Lancar',
  'Terlambat',
  'Dalam Perhatian Khusus',
  'Kurang Lancar',
  'Diragukan',
  'Macet'
];

const TIER_OPTIONS: PumkPartnerTier[] = [
  'Rintisan',
  'Berkembang',
  'Mandiri',
  'Siap Bank (KUR)'
];

export const AdminPumkWorkspace: React.FC<AdminPumkWorkspaceProps> = ({
  submoduleId,
  userRole,
  userName,
  onFlowChanged
}) => {
  const roleLower = userRole.toLowerCase();
  const isSuperAdmin = roleLower.includes('super admin');
  const isVerifikatorPumk =
    isSuperAdmin || roleLower.includes('verifikator pumk') || roleLower.includes('admin / verifikator');
  const isAnalisPumk =
    isSuperAdmin || roleLower.includes('analis pembiayaan pumk') || roleLower.includes('analis');
  const isKomitePumk =
    isSuperAdmin ||
    roleLower.includes('komite') ||
    roleLower.includes('kepala divisi') ||
    roleLower.includes('direksi');
  const isPimpinanSign =
    isSuperAdmin || roleLower.includes('kepala divisi') || roleLower.includes('direksi');

  const getCaseActionHint = (c: PumkCase): string | null => {
    const waitingCompanySign =
      c.status === 'Akad & Pencairan' && Boolean(c.contract) && !c.contract?.companySign;
    const readyDisburse =
      c.status === 'Akad & Pencairan' &&
      Boolean(c.contract?.applicantSign && c.contract?.companySign);
    const loanHealth = evaluatePumkLoanHealth(c);

    const roleVerifikator =
      roleLower.includes('verifikator pumk') || roleLower.includes('admin / verifikator');
    const roleAnalis = roleLower.includes('analis pembiayaan pumk') || roleLower.includes('analis');
    const roleKomite = roleLower.includes('komite');
    const rolePimpinan = roleLower.includes('kepala divisi') || roleLower.includes('direksi');

    if ((isSuperAdmin || roleVerifikator) && c.status === 'Pengajuan Masuk') {
      return 'Perlu Cek Administrasi & Berkas';
    }
    if ((isSuperAdmin || roleAnalis) && c.status === 'Analisis 5C') {
      return 'Perlu Analisis 5C & Credit Scoring';
    }
    if ((isSuperAdmin || roleAnalis) && c.status === 'Rekomendasi PUMK') {
      return 'Perlu Rekomendasi Bidang PUMK';
    }
    if ((isSuperAdmin || roleKomite || rolePimpinan) && c.status === 'Komite Pendanaan') {
      return 'Perlu Keputusan Komite Pendanaan';
    }
    if ((isSuperAdmin || roleVerifikator) && c.status === 'Akad & Pencairan' && !c.contract) {
      return 'Perlu Terbitkan Akad & VA';
    }
    if ((isSuperAdmin || rolePimpinan) && waitingCompanySign) {
      return 'Perlu E-Sign PT Timah Tbk';
    }
    if ((isSuperAdmin || roleVerifikator) && readyDisburse) {
      return 'Siap Pencairan Dana';
    }
    if ((isSuperAdmin || roleKomite || rolePimpinan) && Boolean(c.pendingRestructure)) {
      return 'Perlu Persetujuan Restrukturisasi';
    }
    if ((isSuperAdmin || roleAnalis) && c.status === 'Lunas — Evaluasi Kelanjutan') {
      return 'Perlu Evaluasi Graduation / Repeat';
    }
    if (
      (isSuperAdmin || roleAnalis) &&
      (c.status === 'Dalam Penanganan / Restrukturisasi' || loanHealth.isBermasalah)
    ) {
      return `Perlu Monitoring / Collection (${loanHealth.collectibility})`;
    }
    return null;
  };

  const isCaseActionable = (
    c: PumkCase,
    scope?: 'pengajuan' | 'analisis' | 'pinjaman'
  ): boolean => {
    const waitingCompanySign =
      c.status === 'Akad & Pencairan' && Boolean(c.contract) && !c.contract?.companySign;
    const readyDisburse =
      c.status === 'Akad & Pencairan' &&
      Boolean(c.contract?.applicantSign && c.contract?.companySign);
    const loanHealth = evaluatePumkLoanHealth(c);

    const roleVerifikator =
      roleLower.includes('verifikator pumk') || roleLower.includes('admin / verifikator');
    const roleAnalis = roleLower.includes('analis pembiayaan pumk') || roleLower.includes('analis');
    const roleKomite = roleLower.includes('komite');
    const rolePimpinan = roleLower.includes('kepala divisi') || roleLower.includes('direksi');

    const needPengajuan = (isSuperAdmin || roleVerifikator) && c.status === 'Pengajuan Masuk';
    const needAnalisis =
      (isSuperAdmin &&
        (c.status === 'Analisis 5C' ||
          c.status === 'Rekomendasi PUMK' ||
          c.status === 'Komite Pendanaan')) ||
      (roleAnalis && (c.status === 'Analisis 5C' || c.status === 'Rekomendasi PUMK')) ||
      ((roleKomite || rolePimpinan) && c.status === 'Komite Pendanaan');
    const needPinjaman =
      (isSuperAdmin &&
        (c.status === 'Akad & Pencairan' ||
          c.status === 'Dalam Penanganan / Restrukturisasi' ||
          c.status === 'Lunas — Evaluasi Kelanjutan' ||
          Boolean(c.pendingRestructure) ||
          loanHealth.isBermasalah)) ||
      (roleVerifikator &&
        ((c.status === 'Akad & Pencairan' && !c.contract) || readyDisburse)) ||
      (roleAnalis &&
        (c.status === 'Dalam Penanganan / Restrukturisasi' ||
          c.status === 'Lunas — Evaluasi Kelanjutan' ||
          loanHealth.isBermasalah)) ||
      (roleKomite && Boolean(c.pendingRestructure)) ||
      (rolePimpinan && (waitingCompanySign || Boolean(c.pendingRestructure)));

    if (scope === 'pengajuan') return needPengajuan;
    if (scope === 'analisis') return needAnalisis;
    if (scope === 'pinjaman') return needPinjaman;
    return Boolean(getCaseActionHint(c));
  };

  const [flow, setFlow] = useState<PumkFlowSnapshot>({ version: 1, updatedAt: '', cases: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [partnerCollectibilityFilter, setPartnerCollectibilityFilter] = useState<'Semua' | PumkCollectibility>('Semua');
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(() => getUrlParam('case'));
  const [selectedPartnerKey, setSelectedPartnerKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Form Modal Buat Pengajuan Internal/Testing
  const [showNewModal, setShowNewModal] = useState(false);
  const [newApplicantName, setNewApplicantName] = useState('');
  const [newApplicantForm, setNewApplicantForm] = useState('Pelaku UMKM');
  const [newRepName, setNewRepName] = useState('');
  const [newRepIdNo, setNewRepIdNo] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newBusinessName, setNewBusinessName] = useState('');
  const [newSector, setNewSector] = useState('Kuliner Olahan Laut');
  const [newRegion, setNewRegion] = useState<string>(OPERATIONAL_REGIONS[1]);
  const [newLegalNo, setNewLegalNo] = useState('');
  const [newProducts, setNewProducts] = useState('');
  const [newMonthlyRevenue, setNewMonthlyRevenue] = useState(() =>
    formatRupiahInputValue('25000000')
  );
  const [newMonthlyCost, setNewMonthlyCost] = useState(() =>
    formatRupiahInputValue('16000000')
  );
  const [newRequestedAmount, setNewRequestedAmount] = useState(() =>
    formatRupiahInputValue('40000000')
  );
  const [newTenorMonths, setNewTenorMonths] = useState('18');
  const [newPurpose, setNewPurpose] = useState('');
  const [newBankName, setNewBankName] = useState('Bank Sumsel Babel');
  const [newBankAccount, setNewBankAccount] = useState('');

  // Form State per tahap di Detail Modal
  const [docStatuses, setDocStatuses] = useState<Record<string, PumkDocumentStatus>>({});
  const [adminNote, setAdminNote] = useState('');

  const [fiveCChar, setFiveCChar] = useState('82');
  const [fiveCCap, setFiveCCap] = useState('84');
  const [fiveCCapit, setFiveCCapit] = useState('78');
  const [fiveCCond, setFiveCCond] = useState('80');
  const [fiveCColl, setFiveCColl] = useState('75');
  const [fiveCNetIncome, setFiveCNetIncome] = useState(() => formatRupiahInputValue('8500000'));
  const [fiveCPlafon, setFiveCPlafon] = useState(() => formatRupiahInputValue('45000000'));
  const [fiveCNote, setFiveCNote] = useState('');

  const [recPlafon, setRecPlafon] = useState(() => formatRupiahInputValue('45000000'));
  const [recTenor, setRecTenor] = useState('18');
  const [recAdminPct, setRecAdminPct] = useState('3');
  const [recStatus, setRecStatus] = useState<
    'Direkomendasikan' | 'Direkomendasikan dengan Penyesuaian' | 'Tidak Direkomendasikan'
  >('Direkomendasikan');
  const [recSummary, setRecSummary] = useState('');

  const [comPlafon, setComPlafon] = useState(() => formatRupiahInputValue('45000000'));
  const [comTenor, setComTenor] = useState('18');
  const [comAdminPct, setComAdminPct] = useState('3');
  const [comNote, setComNote] = useState('');
  const [comCoachingPlan, setComCoachingPlan] = useState('');

  const [disburseDate, setDisburseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [disburseRef, setDisburseRef] = useState('');

  const [coachCategory, setCoachCategory] = useState<'Pembinaan' | 'Akses Pasar' | 'Tiering'>('Pembinaan');
  const [coachNote, setCoachNote] = useState('');
  const [coachNewTier, setCoachNewTier] = useState<PumkPartnerTier>('Mandiri');

  const [collActionType, setCollActionType] = useState<
    'Collection / Penagihan' | 'Restrukturisasi'
  >('Collection / Penagihan');
  const [collNote, setCollNote] = useState('');
  const [restructureTenor, setRestructureTenor] = useState('12');

  const [gradNote, setGradNote] = useState('');
  const [assessIndependent, setAssessIndependent] = useState(false);
  const [assessRevenueGrew, setAssessRevenueGrew] = useState(false);
  const [assessGoodPayment, setAssessGoodPayment] = useState(true);
  const [assessReadyBank, setAssessReadyBank] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchPumkFlow();
      setFlow(data);
      onFlowChanged?.(data);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat data PUMK.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const timer = window.setInterval(() => {
      fetchPumkFlow()
        .then((latest) => {
          setFlow(latest);
          onFlowChanged?.(latest);
        })
        .catch(() => {});
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const activeCase = useMemo(
    () => flow.cases.find((c) => c.id === selectedCaseId) || null,
    [flow.cases, selectedCaseId]
  );

  // Sinkronkan default input saat kasus dipilih
  useEffect(() => {
    if (!activeCase) return;
    const map: Record<string, PumkDocumentStatus> = {};
    activeCase.documents.forEach((d) => {
      map[d.id] = d.status;
    });
    setDocStatuses(map);
    setAdminNote(activeCase.adminVerification?.note || '');

    const net = Math.max(
      1_000_000,
      activeCase.businessCondition.monthlyRevenue - activeCase.businessCondition.monthlyCost
    );
    setFiveCChar(String(activeCase.fiveC?.character ?? 84));
    setFiveCCap(String(activeCase.fiveC?.capacity ?? 85));
    setFiveCCapit(String(activeCase.fiveC?.capital ?? 78));
    setFiveCCond(String(activeCase.fiveC?.condition ?? 82));
    setFiveCColl(String(activeCase.fiveC?.collateral ?? 76));
    setFiveCNetIncome(formatRupiahInputValue(String(activeCase.fiveC?.estimatedMonthlyNetIncome ?? net)));
    setFiveCPlafon(
      formatRupiahInputValue(
        String(activeCase.fiveC?.preliminaryPlafon ?? activeCase.fundingRequest.requestedAmount)
      )
    );
    setFiveCNote(activeCase.fiveC?.note || '');

    const basePlafon =
      activeCase.pumkRecommendation?.recommendedPlafon ??
      activeCase.fiveC?.preliminaryPlafon ??
      activeCase.fundingRequest.requestedAmount;
    setRecPlafon(formatRupiahInputValue(String(basePlafon)));
    setRecTenor(
      String(activeCase.pumkRecommendation?.recommendedTenorMonths ?? activeCase.fundingRequest.tenorMonths)
    );
    setRecAdminPct(String(activeCase.pumkRecommendation?.adminFeeRatePct ?? 3));
    setRecStatus(activeCase.pumkRecommendation?.recommendation ?? 'Direkomendasikan');
    setRecSummary(activeCase.pumkRecommendation?.summary || '');

    setComPlafon(
      formatRupiahInputValue(String(activeCase.committeeDecision?.approvedPlafon ?? basePlafon))
    );
    setComTenor(
      String(
        activeCase.committeeDecision?.approvedTenorMonths ??
          activeCase.pumkRecommendation?.recommendedTenorMonths ??
          activeCase.fundingRequest.tenorMonths
      )
    );
    setComAdminPct(
      String(activeCase.committeeDecision?.adminFeeRatePct ?? activeCase.pumkRecommendation?.adminFeeRatePct ?? 3)
    );
    setComNote(activeCase.committeeDecision?.note || '');
    setComCoachingPlan(activeCase.committeeDecision?.coachingPlan || '');
    setDisburseRef(`TRF-VA-PUMK-${activeCase.regNo.replace(/[^0-9]/g, '')}`);
    setCoachNewTier(activeCase.partnerTier);
    setGradNote('');
    const syncHealth = evaluatePumkLoanHealth(activeCase);
    const allInstallmentsPaid =
      activeCase.installments.length > 0 &&
      syncHealth.installments.every((i) => i.effectiveStatus === 'Lunas');
    setAssessIndependent(false);
    setAssessRevenueGrew(false);
    setAssessGoodPayment(allInstallmentsPaid && syncHealth.maxDpd === 0);
    setAssessReadyBank(false);
  }, [activeCase?.id, activeCase?.status, activeCase?.updatedAt]);

  const applyCaseMutation = async (
    caseId: string,
    updater: (target: PumkCase) => PumkCase,
    okMessage: string
  ) => {
    setSaving(true);
    setFeedback(null);
    try {
      const next = await mutatePumkFlow((latest) => ({
        ...latest,
        updatedAt: new Date().toISOString(),
        cases: latest.cases.map((c) => (c.id === caseId ? updater(c) : c))
      }));
      setFlow(next);
      onFlowChanged?.(next);
      setFeedback({ type: 'ok', text: okMessage });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pembaruan PUMK.'
      });
    } finally {
      setSaving(false);
    }
  };

  const openDetail = (c: PumkCase) => {
    setSelectedCaseId(c.id);
    updateUrlParams({ case: c.id });
    setFeedback(null);
  };

  const closeDetail = () => {
    setSelectedCaseId(null);
    updateUrlParams({ case: null });
  };

  // ==================== HANDLERS PER TAHAP WORKFLOW ====================

  const handleFillDummyNewCase = () => {
    setNewApplicantName('Koperasi Nelayan Maju Bersama');
    setNewApplicantForm('Lembaga / Koperasi');
    setNewRepName('Bambang Hermawan');
    setNewRepIdNo('1903021208850004');
    setNewPhone('081278889012');
    setNewEmail('kop.nelayanmaju@mail.id');
    setNewAddress('Jl. Pelabuhan Kurau No. 9, Bangka Tengah');
    setNewBusinessName('Unit Cold Storage & Pemasaran Ikan Segar Kurau');
    setNewSector('Koperasi Perikanan & Kelautan');
    setNewRegion('Kabupaten Bangka Tengah');
    setNewLegalNo('AHU-0024511.AH.01.29');
    setNewProducts('Es balok nelayan, ikan tenggiri & kakap segar cold-chain');
    setNewMonthlyRevenue(formatRupiahInputValue('48000000'));
    setNewMonthlyCost(formatRupiahInputValue('31500000'));
    setNewRequestedAmount(formatRupiahInputValue('50000000'));
    setNewTenorMonths('18');
    setNewPurpose('Penambahan freezer box industri & modal pengadaan es balok harian');
    setNewBankName('Bank Sumsel Babel');
    setNewBankAccount('14409281722');
  };

  const handleCreateNewCase = async () => {
    if (!newApplicantName.trim() || !newBusinessName.trim()) {
      setFeedback({ type: 'err', text: 'Nama pemohon dan nama usaha wajib diisi.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    const stamp = nowStampWib();
    const today = new Date().toISOString().slice(0, 10);
    const rev = parseRupiahInput(newMonthlyRevenue);
    const cost = parseRupiahInput(newMonthlyCost);
    const amt = parseRupiahInput(newRequestedAmount);
    const tenor = Math.max(1, Number(newTenorMonths) || 12);

    try {
      const next = await mutatePumkFlow((latest) => {
        const nextNum = latest.cases.length + 1;
        const regNo = `PUMK-2026-${String(nextNum).padStart(3, '0')}`;
        const created: PumkCase = {
          id: `pumk-case-${Date.now()}`,
          regNo,
          applicantUsername: 'pemohon',
          applicantName: newApplicantName.trim(),
          stage: 1,
          status: 'Pengajuan Masuk',
          createdAt: stamp,
          updatedAt: stamp,
          identity: {
            applicantName: newApplicantName.trim(),
            applicantForm: newApplicantForm,
            address: newAddress.trim() || newRegion,
            phone: newPhone.trim() || '-',
            email: newEmail.trim() || '-',
            representativeName: newRepName.trim() || newApplicantName.trim(),
            representativeIdNo: newRepIdNo.trim() || '-',
            authorityBasis: 'Pemilik / Pengurus Sah Usaha'
          },
          businessProfile: {
            businessName: newBusinessName.trim(),
            sector: newSector.trim() || 'UMKM',
            region: newRegion,
            businessAddress: newAddress.trim() || newRegion,
            operatingDuration: '2 tahun',
            legalForm: newLegalNo ? 'NIB / Badan Usaha Terdaftar' : 'SKU Desa',
            legalityNo: newLegalNo.trim() || 'Dalam Pembaruan',
            legalityExpiry: '2029-12-31'
          },
          businessCondition: {
            productsServices: newProducts.trim() || newBusinessName.trim(),
            capacityVolume: 'Kapasitas reguler bulanan',
            salesChannelCustomers: 'Pasar lokal & mitra reseller regional',
            workerCount: 6,
            monthlyRevenue: rev,
            monthlyCost: cost,
            otherFinancing: 'Tidak ada'
          },
          fundingRequest: {
            requestedAmount: amt,
            tenorMonths: tenor,
            purpose: newPurpose.trim() || 'Modal kerja & pengadaan alat usaha',
            budgetBreakdown: newPurpose.trim() || 'Pengadaan alat & bahan baku produksi',
            scheduleNeed: today,
            repaymentSource: 'Arus kas pendapatan usaha bulanan',
            bankName: newBankName.trim() || 'Bank Sumsel Babel',
            bankAccount: newBankAccount.trim() || '-',
            bankAccountHolder: newRepName.trim() || newApplicantName.trim()
          },
          declarations: {
            dataTruth: true,
            surveyConsent: true,
            dataProcessingConsent: true,
            signedAt: stamp
          },
          documents: createDefaultPumkDocuments().map((d) => ({
            ...d,
            status: 'Menunggu Pemeriksaan',
            fileName: `${d.id}-${regNo.toLowerCase()}.pdf`,
            uploadedAt: today
          })),
          installments: [],
          collectibility: 'Lancar',
          partnerTier: 'Rintisan',
          coachingLogs: [],
          collectionLogs: [],
          history: [
            {
              id: `h-new-${Date.now()}`,
              stage: 1,
              action: 'Pengajuan Pendanaan PUMK Didaftarkan',
              actorName: userName,
              actorRole: userRole,
              timestamp: stamp,
              tone: 'slate',
              note: `Pengajuan ${regNo} plafon ${formatRupiahFull(amt)} (${tenor} bulan).`
            }
          ]
        };
        return {
          ...latest,
          updatedAt: new Date().toISOString(),
          cases: [created, ...latest.cases]
        };
      });
      setFlow(next);
      onFlowChanged?.(next);
      setShowNewModal(false);
      setFeedback({ type: 'ok', text: 'Pengajuan PUMK baru berhasil dicatat.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat pengajuan PUMK.'
      });
    } finally {
      setSaving(false);
    }
  };

  // Tahap 1: Admin / Verifikator PUMK
  const handleAdminVerification = async (decision: 'Lolos Administrasi' | 'Perlu Dilengkapi') => {
    if (!activeCase || !isVerifikatorPumk) return;
    const missing = activeCase.documents
      .filter((d) => {
        const st = docStatuses[d.id] || d.status;
        return st === 'Belum Diunggah' || st === 'Perlu Perbaikan';
      })
      .map((d) => d.label);

    if (decision === 'Perlu Dilengkapi' && !adminNote.trim() && missing.length === 0) {
      setFeedback({
        type: 'err',
        text: 'Tandai minimal 1 dokumen Perlu Perbaikan atau isi catatan kekurangan.'
      });
      return;
    }

    const stamp = nowStampWib();
    await applyCaseMutation(
      activeCase.id,
      (c) => {
        const nextDocs = c.documents.map((d) => ({
          ...d,
          status:
            decision === 'Lolos Administrasi'
              ? ('Sesuai' as const)
              : docStatuses[d.id] || d.status
        }));
        return {
          ...c,
          stage: decision === 'Lolos Administrasi' ? 2 : 1,
          status: decision === 'Lolos Administrasi' ? 'Analisis 5C' : 'Perlu Dilengkapi',
          updatedAt: stamp,
          documents: nextDocs,
          adminVerification: {
            verifiedBy: userName,
            verifiedAt: stamp,
            decision,
            missingItems: decision === 'Perlu Dilengkapi' ? missing : [],
            note:
              adminNote.trim() ||
              (decision === 'Lolos Administrasi'
                ? 'Seluruh data & dokumen awal lengkap dan sesuai.'
                : 'Mohon melengkapi berkas yang ditandai kurang.')
          },
          history: [
            {
              id: `h-adm-${Date.now()}`,
              stage: 1,
              action:
                decision === 'Lolos Administrasi'
                  ? 'Pemeriksaan Awal — Lolos Administrasi'
                  : 'Dikembalikan ke Pemohon (Perlu Dilengkapi)',
              actorName: userName,
              actorRole: userRole,
              timestamp: stamp,
              tone: decision === 'Lolos Administrasi' ? 'emerald' : 'amber',
              note: adminNote.trim() || (missing.length > 0 ? `Kekurangan: ${missing.join('; ')}` : undefined)
            },
            ...c.history
          ]
        };
      },
      decision === 'Lolos Administrasi'
        ? `${activeCase.regNo} lolos administrasi dan diteruskan ke Analis Pembiayaan PUMK (Analisis 5C).`
        : `${activeCase.regNo} dikembalikan kepada pemohon untuk dilengkapi.`
    );
  };

  // Tahap 2: Analis Pembiayaan PUMK (5C & Credit Scoring) -> Survei Lapangan
  const handleFillDummyFiveC = () => {
    if (!activeCase) return;
    setFiveCChar('85');
    setFiveCCap('83');
    setFiveCCapit('79');
    setFiveCCond('84');
    setFiveCColl('78');
    const net = Math.max(
      2_000_000,
      activeCase.businessCondition.monthlyRevenue - activeCase.businessCondition.monthlyCost
    );
    setFiveCNetIncome(formatRupiahInputValue(String(net)));
    setFiveCPlafon(formatRupiahInputValue(String(activeCase.fundingRequest.requestedAmount)));
    setFiveCNote(
      'Karakter pemohon kooperatif, arus kas bulanan stabil dan mampu menutup angsuran (DSR sehat). Siap ditindaklanjuti dengan survei lapangan geotag.'
    );
  };

  const handleSaveFiveCAndAssignSurvey = async () => {
    if (!activeCase || !isAnalisPumk) return;
    const c1 = Math.min(100, Math.max(0, Number(fiveCChar) || 0));
    const c2 = Math.min(100, Math.max(0, Number(fiveCCap) || 0));
    const c3 = Math.min(100, Math.max(0, Number(fiveCCapit) || 0));
    const c4 = Math.min(100, Math.max(0, Number(fiveCCond) || 0));
    const c5 = Math.min(100, Math.max(0, Number(fiveCColl) || 0));
    const creditScore = computeFiveCScore(c1, c2, c3, c4, c5);
    const netIncome = Math.max(1, parseRupiahInput(fiveCNetIncome) || 1);
    const plafon = Math.max(
      0,
      parseRupiahInput(fiveCPlafon) || activeCase.fundingRequest.requestedAmount
    );
    const { totalPerMonth } = calculateMonthlyInstallment(
      plafon,
      activeCase.fundingRequest.tenorMonths,
      3
    );
    const dsrPct = Math.round((totalPerMonth / netIncome) * 1000) / 10;
    const stamp = nowStampWib();

    await applyCaseMutation(
      activeCase.id,
      (c) => ({
        ...c,
        stage: 2,
        status: 'Survei Lapangan',
        updatedAt: stamp,
        fiveC: {
          analystName: userName,
          analyzedAt: stamp,
          character: c1,
          capacity: c2,
          capital: c3,
          condition: c4,
          collateral: c5,
          creditScore,
          estimatedMonthlyNetIncome: netIncome,
          estimatedMonthlyInstallment: totalPerMonth,
          dsrPct,
          preliminaryPlafon: plafon,
          note:
            fiveCNote.trim() ||
            `Skor 5C ${creditScore}/100 dengan DSR ${dsrPct}%. Dilanjutkan survei lapangan.`
        },
        history: [
          {
            id: `h-5c-${Date.now()}`,
            stage: 2,
            action: 'Analisis 5C Selesai & Penugasan Survei Lapangan',
            actorName: userName,
            actorRole: userRole,
            timestamp: stamp,
            tone: 'sky',
            note: `Credit score ${creditScore}/100 · Estimasi plafon ${formatRupiahFull(plafon)} · Menunggu survei geotag Petugas Lapangan.`
          },
          ...c.history
        ]
      }),
      `Analisis 5C disimpan (Skor ${creditScore}). ${activeCase.regNo} kini masuk antrean Survei Lapangan di PWA Petugas Lapangan.`
    );
  };

  // Tahap 3a: Analis / Bidang PUMK menyusun rekomendasi untuk Komite
  const handleSaveRecommendation = async () => {
    if (!activeCase || !isAnalisPumk) return;
    const plafon = Math.max(0, parseRupiahInput(recPlafon));
    const tenor = Math.max(1, Number(recTenor) || 12);
    const adminPct = Math.max(0, Number(recAdminPct) || 3);
    const stamp = nowStampWib();

    await applyCaseMutation(
      activeCase.id,
      (c) => ({
        ...c,
        stage: 3,
        status: 'Komite Pendanaan',
        updatedAt: stamp,
        pumkRecommendation: {
          preparedBy: userName,
          preparedAt: stamp,
          recommendedPlafon: plafon,
          recommendedTenorMonths: tenor,
          adminFeeRatePct: adminPct,
          recommendation: recStatus,
          summary:
            recSummary.trim() ||
            `${recStatus}: Plafon ${formatRupiahFull(plafon)} · Tenor ${tenor} bulan · Jasa admin ${adminPct}%/tahun.`
        },
        history: [
          {
            id: `h-rec-${Date.now()}`,
            stage: 3,
            action: 'Rekomendasi Bidang PUMK Diajukan ke Komite Pendanaan',
            actorName: userName,
            actorRole: userRole,
            timestamp: stamp,
            tone: 'sky',
            note: `${recStatus} · Plafon ${formatRupiahFull(plafon)} (${tenor} bln).`
          },
          ...c.history
        ]
      }),
      `Rekomendasi Bidang PUMK berhasil dikirim ke Komite Pendanaan.`
    );
  };

  // Tahap 3b: Keputusan Komite Pendanaan
  const handleCommitteeDecision = async (decision: 'Setuju' | 'Tolak') => {
    if (!activeCase || !isKomitePumk) return;
    const plafon = Math.max(0, parseRupiahInput(comPlafon));
    const tenor = Math.max(1, Number(comTenor) || 12);
    const adminPct = Math.max(0, Number(comAdminPct) || 3);
    const stamp = nowStampWib();

    await applyCaseMutation(
      activeCase.id,
      (c) => ({
        ...c,
        stage: decision === 'Setuju' ? 4 : 3,
        status: decision === 'Setuju' ? 'Akad & Pencairan' : 'Ditolak — Pembinaan',
        updatedAt: stamp,
        committeeDecision: {
          decidedBy: userName,
          decidedRole: userRole,
          decidedAt: stamp,
          decision,
          approvedPlafon: decision === 'Setuju' ? plafon : 0,
          approvedTenorMonths: tenor,
          adminFeeRatePct: adminPct,
          note:
            comNote.trim() ||
            (decision === 'Setuju'
              ? `Pendanaan disetujui sebesar ${formatRupiahFull(plafon)} untuk ${tenor} bulan.`
              : 'Belum memenuhi kriteria kelayakan saat ini; diarahkan mengikuti pembinaan usaha.'),
          coachingPlan:
            decision === 'Tolak'
              ? comCoachingPlan.trim() || 'Pendampingan pembukuan kas, perizinan NIB & peningkatan omzet 3 bulan sebelum pengajuan ulang.'
              : undefined
        },
        history: [
          {
            id: `h-com-${Date.now()}`,
            stage: decision === 'Setuju' ? 4 : 3,
            action:
              decision === 'Setuju'
                ? 'Keputusan Komite Pendanaan — Setuju'
                : 'Keputusan Komite Pendanaan — Tolak & Pembinaan',
            actorName: userName,
            actorRole: userRole,
            timestamp: stamp,
            tone: decision === 'Setuju' ? 'emerald' : 'rose',
            note:
              comNote.trim() ||
              (decision === 'Setuju'
                ? `Plafon disetujui ${formatRupiahFull(plafon)} (${tenor} bulan).`
                : comCoachingPlan.trim() || 'Diarahkan ke pembinaan usaha sebelum pengajuan ulang.')
          },
          ...c.history
        ]
      }),
      decision === 'Setuju'
        ? `${activeCase.regNo} DISETUJUI Komite Pendanaan dan masuk tahap Akad & Pencairan.`
        : `${activeCase.regNo} ditolak Komite dengan notifikasi dan program pembinaan.`
    );
  };

  // Tahap 4a: Terbitkan Draft Akad & Virtual Account
  const handleIssueContract = async () => {
    if (!activeCase || !isVerifikatorPumk || !activeCase.committeeDecision) return;
    const dec = activeCase.committeeDecision;
    const { totalPerMonth } = calculateMonthlyInstallment(
      dec.approvedPlafon,
      dec.approvedTenorMonths,
      dec.adminFeeRatePct
    );
    const stamp = nowStampWib();
    const numericSuffix = activeCase.regNo.replace(/[^0-9]/g, '').slice(-3).padStart(3, '0');
    const contractNo = `AKD-PUMK-2026-${numericSuffix}`;
    const vaNumber = `880190021145${numericSuffix}`;

    await applyCaseMutation(
      activeCase.id,
      (c) => ({
        ...c,
        updatedAt: stamp,
        contract: {
          contractNo,
          vaNumber,
          createdAt: stamp,
          principalAmount: dec.approvedPlafon,
          tenorMonths: dec.approvedTenorMonths,
          adminFeeRatePct: dec.adminFeeRatePct,
          monthlyInstallment: totalPerMonth
        },
        history: [
          {
            id: `h-akd-${Date.now()}`,
            stage: 4,
            action: 'Akad & Virtual Account Diterbitkan',
            actorName: userName,
            actorRole: userRole,
            timestamp: stamp,
            tone: 'sky',
            note: `No Akad ${contractNo} · VA ${vaNumber} · Menunggu E-Sign Pemohon & Pimpinan PT Timah Tbk.`
          },
          ...c.history
        ]
      }),
      `Akad ${contractNo} & VA ${vaNumber} berhasil diterbitkan.`
    );
  };

  // Tahap 4b: E-Sign Pimpinan PT Timah Tbk
  const handleCompanyESign = async () => {
    if (!activeCase || !isPimpinanSign || !activeCase.contract) return;
    const stamp = nowStampWib();
    await applyCaseMutation(
      activeCase.id,
      (c) => ({
        ...c,
        updatedAt: stamp,
        contract: c.contract
          ? {
              ...c.contract,
              companySign: { name: userName, role: userRole, signedAt: stamp }
            }
          : undefined,
        history: [
          {
            id: `h-esgn-${Date.now()}`,
            stage: 4,
            action: 'E-Sign Akad PT Timah Tbk Selesai',
            actorName: userName,
            actorRole: userRole,
            timestamp: stamp,
            tone: 'emerald'
          },
          ...c.history
        ]
      }),
      'Tanda tangan elektronik pihak PT Timah Tbk berhasil direkam.'
    );
  };

  // Tahap 4c: Pencairan Dana -> Aktif Pembayaran Angsuran VA
  const handleDisburseLoan = async () => {
    if (!activeCase || !isVerifikatorPumk || !activeCase.contract) return;
    const ct = activeCase.contract;
    if (!ct.applicantSign || !ct.companySign) {
      setFeedback({
        type: 'err',
        text: 'Kedua E-Sign (Pemohon & PT Timah Tbk) harus lengkap sebelum pencairan.'
      });
      return;
    }
    const stamp = nowStampWib();
    const dateIso = disburseDate || new Date().toISOString().slice(0, 10);
    const refNo = disburseRef.trim() || `TRF-VA-${activeCase.regNo}`;
    const generatedInstallments = generatePumkInstallments(
      ct.principalAmount,
      ct.tenorMonths,
      ct.adminFeeRatePct,
      dateIso
    );

    await applyCaseMutation(
      activeCase.id,
      (c) => ({
        ...c,
        stage: 5,
        status: 'Aktif — Pembayaran Angsuran',
        updatedAt: stamp,
        contract: c.contract
          ? {
              ...c.contract,
              disbursedAt: dateIso,
              disbursedBy: userName,
              disbursementRef: refNo,
              disbursedAmount: ct.principalAmount
            }
          : undefined,
        installments: generatedInstallments,
        history: [
          {
            id: `h-disb-${Date.now()}`,
            stage: 5,
            action: 'Pencairan Dana Akad & Aktivasi Jadwal Angsuran VA',
            actorName: userName,
            actorRole: userRole,
            timestamp: stamp,
            tone: 'emerald',
            note: `Dicairkan ${formatRupiahFull(ct.principalAmount)} (Ref: ${refNo}). ${generatedInstallments.length} termin angsuran VA aktif.`
          },
          ...c.history
        ]
      }),
      `Dana ${formatRupiahFull(ct.principalAmount)} dicairkan. Siklus Angsuran & Pemantauan VA aktif.`
    );
  };

  // Tahap 5: Aksi Angsuran VA (Pengingat VA; pelunasan tercatat otomatis via sistem VA)
  const handleSendReminder = async (instId: string, termNumber: number) => {
    if (!activeCase || !isVerifikatorPumk) return;
    const stamp = nowStampWib();
    await applyCaseMutation(
      activeCase.id,
      (c) => ({
        ...c,
        updatedAt: stamp,
        installments: c.installments.map((i) =>
          i.id === instId ? { ...i, reminderSentAt: stamp } : i
        ),
        history: [
          {
            id: `h-rem-${Date.now()}`,
            stage: 5,
            action: `Pengingat Otomatis VA Angsuran ke-${termNumber} Dikirim`,
            actorName: userName,
            actorRole: userRole,
            timestamp: stamp,
            tone: 'sky',
            note: `Notifikasi tagihan VA ${c.contract?.vaNumber || '-'} dikirim ke pemohon.`
          },
          ...c.history
        ]
      }),
      `Pengingat tagihan VA angsuran ke-${termNumber} berhasil dikirim.`
    );
  };

  // Tahap 5: Pembinaan & Akses Pasar / Tiering (Lancar)
  const handleAddCoaching = async () => {
    if (!activeCase || (!isAnalisPumk && !isVerifikatorPumk)) return;
    if (!coachNote.trim()) {
      setFeedback({ type: 'err', text: 'Isi catatan pembinaan / akses pasar terlebih dahulu.' });
      return;
    }
    const stamp = nowStampWib();
    const today = new Date().toISOString().slice(0, 10);
    await applyCaseMutation(
      activeCase.id,
      (c) => ({
        ...c,
        partnerTier: coachCategory === 'Tiering' ? coachNewTier : c.partnerTier,
        updatedAt: stamp,
        coachingLogs: [
          {
            id: `coach-${Date.now()}`,
            date: today,
            actorName: userName,
            category: coachCategory,
            note: coachNote.trim(),
            newTier: coachCategory === 'Tiering' ? coachNewTier : undefined
          },
          ...c.coachingLogs
        ],
        history: [
          {
            id: `h-coach-${Date.now()}`,
            stage: 5,
            action: `${coachCategory} Mitra Dicatat`,
            actorName: userName,
            actorRole: userRole,
            timestamp: stamp,
            tone: 'emerald',
            note:
              coachCategory === 'Tiering'
                ? `Tier mitra diperbarui ke ${coachNewTier}. ${coachNote.trim()}`
                : coachNote.trim()
          },
          ...c.history
        ]
      }),
      `Catatan ${coachCategory} berhasil disimpan.`
    );
    setCoachNote('');
  };

  const handleApplyDpdSimulation = async (targetDays: number | null) => {
    if (!activeCase) return;
    const firstUnpaid = activeCase.installments.find((i) => i.status !== 'Lunas');
    if (targetDays !== null && !firstUnpaid) {
      setFeedback({ type: 'err', text: 'Seluruh angsuran pada pinjaman ini sudah Lunas.' });
      return;
    }
    const nextRefDate =
      targetDays === null || !firstUnpaid ? undefined : shiftIsoDate(firstUnpaid.dueDate, targetDays);
    const previewHealth = evaluatePumkLoanHealth({
      ...activeCase,
      simulationRefDate: nextRefDate
    });
    const stamp = nowStampWib();

    await applyCaseMutation(
      activeCase.id,
      (c) => {
        const allPaid = c.installments.length > 0 && c.installments.every((i) => i.status === 'Lunas');
        const nextHealth = evaluatePumkLoanHealth({ ...c, simulationRefDate: nextRefDate });
        return {
          ...c,
          simulationRefDate: nextRefDate,
          collectibility: nextHealth.collectibility,
          status: allPaid
            ? 'Lunas — Evaluasi Kelanjutan'
            : nextHealth.group === 'Bermasalah'
            ? 'Dalam Penanganan / Restrukturisasi'
            : 'Aktif — Pembayaran Angsuran',
          updatedAt: stamp
        };
      },
      targetDays === null
        ? `Simulasi direset ke tanggal hari ini (${previewHealth.collectibility}) dan tersimpan.`
        : `Simulasi ${previewHealth.collectibility} (DPD ${previewHealth.maxDpd} hari) tersimpan dan otomatis memperbarui halaman Data Mitra.`
    );
  };

  // Tahap 5: Collection, Monitoring & Usulan Restrukturisasi
  const handleCollectionOrRestructure = async () => {
    if (!activeCase || (!isAnalisPumk && !isVerifikatorPumk && !isKomitePumk)) return;
    const currentHealth = evaluatePumkLoanHealth(activeCase);
    if (!currentHealth.isBermasalah) {
      setFeedback({
        type: 'err',
        text: 'Tindak lanjut monitoring, collection, atau restrukturisasi hanya berlaku untuk pinjaman dengan DPD > 0 hari.'
      });
      return;
    }
    if (!collNote.trim()) {
      setFeedback({ type: 'err', text: 'Isi catatan penanganan / alasan usulan restrukturisasi.' });
      return;
    }
    const stamp = nowStampWib();
    const today = new Date().toISOString().slice(0, 10);
    const newTenor = Math.max(3, Number(restructureTenor) || 12);
    const isRestructureProposal =
      currentHealth.group === 'Bermasalah' && collActionType === 'Restrukturisasi';

    await applyCaseMutation(
      activeCase.id,
      (c) => {
        const health = evaluatePumkLoanHealth(c);
        if (isRestructureProposal) {
          return {
            ...c,
            collectibility: health.collectibility,
            updatedAt: stamp,
            pendingRestructure: {
              proposedTenorMonths: newTenor,
              note: collNote.trim(),
              proposedBy: `${userName} (${userRole})`,
              proposedAt: stamp,
              status: 'Menunggu Persetujuan'
            },
            history: [
              {
                id: `h-coll-${Date.now()}`,
                stage: 5,
                action: `Usulan Restrukturisasi Diajukan (${newTenor} Bulan)`,
                actorName: userName,
                actorRole: userRole,
                timestamp: stamp,
                tone: 'amber',
                note: `${collNote.trim()} (Menunggu persetujuan internal Komite / Kepala Divisi / Direksi).`
              },
              ...c.history
            ]
          };
        }

        return {
          ...c,
          collectibility: health.collectibility,
          updatedAt: stamp,
          collectionLogs: [
            {
              id: `coll-${Date.now()}`,
              date: today,
              actorName: userName,
              actionType: 'Collection / Penagihan',
              note: collNote.trim()
            },
            ...c.collectionLogs
          ],
          history: [
            {
              id: `h-coll-${Date.now()}`,
              stage: 5,
              action:
                health.group === 'Perlu Perhatian'
                  ? 'Konfirmasi & Monitoring Keterlambatan Dicatat'
                  : 'Collection / Kunjungan Lapangan Dicatat',
              actorName: userName,
              actorRole: userRole,
              timestamp: stamp,
              tone: 'amber',
              note: collNote.trim()
            },
            ...c.history
          ]
        };
      },
      isRestructureProposal
        ? 'Usulan restrukturisasi dikirim dan menunggu persetujuan internal (Komite / Kepala Divisi / Direksi).'
        : 'Tindak lanjut monitoring / collection berhasil dicatat.'
    );
    setCollNote('');
  };

  // Persetujuan Internal Restrukturisasi (Komite / Kepala Divisi / Direksi)
  const handleDecideRestructure = async (decision: 'Setuju' | 'Tolak') => {
    if (!activeCase || !activeCase.pendingRestructure || !isKomitePumk) return;
    const proposal = activeCase.pendingRestructure;
    const stamp = nowStampWib();
    const today = new Date().toISOString().slice(0, 10);

    await applyCaseMutation(
      activeCase.id,
      (c) => {
        if (decision === 'Tolak') {
          return {
            ...c,
            pendingRestructure: undefined,
            updatedAt: stamp,
            history: [
              {
                id: `h-rest-rej-${Date.now()}`,
                stage: 5,
                action: 'Usulan Restrukturisasi Ditolak (Internal)',
                actorName: userName,
                actorRole: userRole,
                timestamp: stamp,
                tone: 'rose',
                note: `Usulan tenor ${proposal.proposedTenorMonths} bulan dari ${proposal.proposedBy} tidak disetujui.`
              },
              ...c.history
            ]
          };
        }

        const paidInstallments = c.installments.filter((i) => i.status === 'Lunas');
        const paidPrincipal = paidInstallments.reduce((sum, i) => sum + i.principalDue, 0);
        const remainingPrincipal = Math.max(
          0,
          (c.contract?.principalAmount || 0) - paidPrincipal
        );
        const rescheduled = generatePumkInstallments(
          remainingPrincipal,
          proposal.proposedTenorMonths,
          c.contract?.adminFeeRatePct ?? 3,
          today
        ).map((inst, idx) => ({
          ...inst,
          id: `inst-res-${Date.now()}-${idx + 1}`,
          termNumber: paidInstallments.length + idx + 1,
          status: 'Belum Jatuh Tempo' as const
        }));

        return {
          ...c,
          status: 'Aktif — Pembayaran Angsuran',
          collectibility: 'Lancar',
          simulationRefDate: undefined,
          pendingRestructure: undefined,
          updatedAt: stamp,
          installments: [...paidInstallments, ...rescheduled],
          collectionLogs: [
            {
              id: `coll-res-${Date.now()}`,
              date: today,
              actorName: userName,
              actionType: 'Restrukturisasi',
              note: `Disetujui internal (${proposal.proposedTenorMonths} bulan): ${proposal.note}`,
              restructuredTenorMonths: proposal.proposedTenorMonths
            },
            ...c.collectionLogs
          ],
          history: [
            {
              id: `h-rest-ok-${Date.now()}`,
              stage: 5,
              action: `Restrukturisasi Disetujui Internal (${proposal.proposedTenorMonths} Bulan)`,
              actorName: userName,
              actorRole: userRole,
              timestamp: stamp,
              tone: 'sky',
              note: `Sisa baki pokok dijadwalkan ulang atas usulan ${proposal.proposedBy}.`
            },
            ...c.history
          ]
        };
      },
      decision === 'Setuju'
        ? `Restrukturisasi disetujui internal (${proposal.proposedTenorMonths} bulan) dan jadwal angsuran baru aktif.`
        : 'Usulan restrukturisasi ditolak.'
    );
  };

  // Tahap 6: Penilaian Final Kelanjutan Usaha
  const handleSubmitFinalAssessment = async () => {
    if (!activeCase || (!isAnalisPumk && !isKomitePumk)) return;
    const allFourMet =
      assessIndependent && assessRevenueGrew && assessGoodPayment && assessReadyBank;
    const stamp = nowStampWib();
    const assessment = {
      businessIndependent: assessIndependent,
      revenueCapacityGrew: assessRevenueGrew,
      goodPaymentHistory: assessGoodPayment,
      readyForBankFinancing: assessReadyBank
    };

    const nextOutcome = allFourMet
      ? ('Graduation (Naik Kelas)' as const)
      : ('Repeat Financing' as const);

    await applyCaseMutation(
      activeCase.id,
      (c) => {
        const nextTier: PumkPartnerTier = allFourMet ? 'Siap Bank (KUR)' : c.partnerTier;
        const defaultNote = allFourMet
          ? 'Seluruh indikator penilaian final terpenuhi (4/4): usaha sudah mandiri, omzet dan kapasitas meningkat, riwayat pembayaran baik, dan siap diarahkan ke pembiayaan perbankan.'
          : 'Hasil penilaian final: mitra masih memerlukan pembinaan lanjutan atau pembiayaan ulang PUMK sebelum diarahkan ke pembiayaan perbankan.';

        return {
          ...c,
          stage: 6,
          status: allFourMet ? 'Graduation (Naik Kelas)' : 'Repeat Financing',
          partnerTier: nextTier,
          updatedAt: stamp,
          graduation: {
            decidedBy: userName,
            decidedAt: stamp,
            outcome: nextOutcome,
            newTier: nextTier,
            finalAssessment: assessment,
            note: gradNote.trim() || defaultNote
          },
          history: [
            {
              id: `h-final-${Date.now()}`,
              stage: 6,
              action: allFourMet
                ? 'Penilaian Final: Lulus & Siap Pembiayaan Perbankan'
                : 'Penilaian Final: Pembinaan Lanjutan / Repeat Financing PUMK',
              actorName: userName,
              actorRole: userRole,
              timestamp: stamp,
              tone: allFourMet ? 'emerald' : 'sky',
              note: gradNote.trim() || defaultNote
            },
            ...c.history
          ]
        };
      },
      allFourMet
        ? `${activeCase.businessProfile.businessName} ditetapkan Lulus Penilaian Final dan siap diarahkan ke pembiayaan perbankan.`
        : `${activeCase.businessProfile.businessName} ditetapkan untuk pembinaan lanjutan / Repeat Financing PUMK.`
    );
  };

  // ==================== FILTER SUBMODUL ====================

  const q = searchQuery.trim().toLowerCase();

  const matchesSearch = (c: PumkCase) =>
    !q ||
    c.regNo.toLowerCase().includes(q) ||
    c.applicantName.toLowerCase().includes(q) ||
    c.businessProfile.businessName.toLowerCase().includes(q) ||
    c.businessProfile.region.toLowerCase().includes(q) ||
    (c.contract?.contractNo || '').toLowerCase().includes(q) ||
    (c.contract?.vaNumber || '').toLowerCase().includes(q);

  const actionableCasesForRole = useMemo(
    () => flow.cases.filter((c) => Boolean(getCaseActionHint(c))),
    [flow.cases, roleLower]
  );

  const pengajuanCases = useMemo(
    () =>
      flow.cases
        .filter((c) => {
          if (!matchesSearch(c)) return false;
          if (statusFilter !== 'Semua' && c.status !== statusFilter) return false;
          return true;
        })
        .sort(
          (a, b) =>
            Number(Boolean(getCaseActionHint(b))) - Number(Boolean(getCaseActionHint(a)))
        ),
    [flow.cases, q, statusFilter, roleLower]
  );

  const analysisCases = useMemo(
    () =>
      flow.cases.filter(
        (c) =>
          (c.stage >= 2 && c.stage <= 3) ||
          Boolean(c.fiveC) ||
          c.status === 'Analisis 5C' ||
          c.status === 'Survei Lapangan' ||
          c.status === 'Rekomendasi PUMK' ||
          c.status === 'Komite Pendanaan'
      ).filter(matchesSearch),
    [flow.cases, q]
  );

  const loanCases = useMemo(
    () =>
      flow.cases
        .filter((c) => c.stage >= 4 || Boolean(c.contract))
        .filter(matchesSearch),
    [flow.cases, q]
  );

  const groupedPartners = useMemo(() => {
    const TIER_RANK: Record<PumkPartnerTier, number> = {
      Rintisan: 1,
      Berkembang: 2,
      Mandiri: 3,
      'Siap Bank (KUR)': 4
    };
    const COLL_RANK: Record<PumkCollectibility, number> = {
      Lancar: 1,
      Terlambat: 2,
      'Dalam Perhatian Khusus': 3,
      'Kurang Lancar': 4,
      Diragukan: 5,
      Macet: 6
    };
    const getPartnerKey = (c: PumkCase) => {
      const leg = (c.businessProfile.legalityNo || '').trim().toLowerCase();
      if (leg && leg !== '-' && leg !== 'dalam pembaruan') {
        return `legality:${leg}`;
      }
      return `name:${(c.businessProfile.businessName || '').trim().toLowerCase()}|${(
        c.applicantName || ''
      )
        .trim()
        .toLowerCase()}`;
    };

    const map = new Map<
      string,
      {
        partnerKey: string;
        latestCase: PumkCase;
        cases: PumkCase[];
        activeLoansCount: number;
        totalPlafonApproved: number;
        totalRemainingBalance: number;
        highestTier: PumkPartnerTier;
        worstCollectibility: PumkCollectibility;
        worstDpd: number;
      }
    >();

    flow.cases.forEach((c) => {
      const key = getPartnerKey(c);
      const isLoanActive =
        c.status === 'Aktif — Pembayaran Angsuran' ||
        c.status === 'Dalam Penanganan / Restrukturisasi';
      const approved = c.contract?.principalAmount || c.committeeDecision?.approvedPlafon || 0;
      const rem = calculateRemainingBalance(c);
      const health = evaluatePumkLoanHealth(c);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          partnerKey: key,
          latestCase: c,
          cases: [c],
          activeLoansCount: isLoanActive ? 1 : 0,
          totalPlafonApproved: approved,
          totalRemainingBalance: rem,
          highestTier: c.partnerTier,
          worstCollectibility: health.collectibility,
          worstDpd: health.maxDpd
        });
      } else {
        existing.cases.push(c);
        if (isLoanActive) existing.activeLoansCount += 1;
        existing.totalPlafonApproved += approved;
        existing.totalRemainingBalance += rem;
        if (TIER_RANK[c.partnerTier] > TIER_RANK[existing.highestTier]) {
          existing.highestTier = c.partnerTier;
        }
        if (COLL_RANK[health.collectibility] > COLL_RANK[existing.worstCollectibility]) {
          existing.worstCollectibility = health.collectibility;
        }
        if (health.maxDpd > existing.worstDpd) {
          existing.worstDpd = health.maxDpd;
        }
      }
    });

    return Array.from(map.values()).map((item) => ({
      ...item,
      group: getCollectibilityGroup(item.worstCollectibility)
    }));
  }, [flow.cases]);

  const partnerGroupCounts = useMemo(() => {
    const groups: Record<PumkPartnerGroup, number> = {
      Lancar: 0,
      'Perlu Perhatian': 0,
      Bermasalah: 0
    };
    const categories: Record<PumkCollectibility, number> = {
      Lancar: 0,
      Terlambat: 0,
      'Dalam Perhatian Khusus': 0,
      'Kurang Lancar': 0,
      Diragukan: 0,
      Macet: 0
    };
    groupedPartners.forEach((p) => {
      groups[p.group] += 1;
      categories[p.worstCollectibility] += 1;
    });
    return { groups, categories };
  }, [groupedPartners]);

  const filteredPartners = useMemo(() => {
    return groupedPartners.filter((p) => {
      if (
        partnerCollectibilityFilter !== 'Semua' &&
        p.worstCollectibility !== partnerCollectibilityFilter
      ) {
        return false;
      }
      if (!q) return true;
      const c = p.latestCase;
      return (
        c.businessProfile.businessName.toLowerCase().includes(q) ||
        c.applicantName.toLowerCase().includes(q) ||
        c.identity.representativeName.toLowerCase().includes(q) ||
        c.businessProfile.legalityNo.toLowerCase().includes(q) ||
        c.businessProfile.region.toLowerCase().includes(q) ||
        c.businessProfile.sector.toLowerCase().includes(q) ||
        p.cases.some((item) => item.regNo.toLowerCase().includes(q))
      );
    });
  }, [groupedPartners, q, partnerCollectibilityFilter]);

  const activePartner = useMemo(
    () => groupedPartners.find((p) => p.partnerKey === selectedPartnerKey) || null,
    [groupedPartners, selectedPartnerKey]
  );

  // Statistik global PUMK
  const summaryStats = useMemo(() => {
    const waitingAdmin = flow.cases.filter(
      (c) => c.status === 'Pengajuan Masuk' || c.status === 'Perlu Dilengkapi'
    ).length;
    const inEvaluation = flow.cases.filter(
      (c) =>
        c.status === 'Analisis 5C' ||
        c.status === 'Survei Lapangan' ||
        c.status === 'Rekomendasi PUMK' ||
        c.status === 'Komite Pendanaan'
    ).length;
    const activeLoans = flow.cases.filter(
      (c) =>
        c.status === 'Aktif — Pembayaran Angsuran' ||
        c.status === 'Dalam Penanganan / Restrukturisasi'
    );
    const totalBakiDebet = activeLoans.reduce((s, c) => s + calculateRemainingBalance(c), 0);
    const bermasalah = flow.cases.filter((c) => evaluatePumkLoanHealth(c).isBermasalah).length;
    return { waitingAdmin, inEvaluation, activeLoansCount: activeLoans.length, totalBakiDebet, bermasalah };
  }, [flow.cases]);

  // ==================== MODAL DETAIL KASUS PUMK ====================

  const renderCaseDetailModal = () => {
    if (!activeCase) return null;
    const firstUnpaidInst = activeCase.installments.find((i) => i.status !== 'Lunas');
    const activeHealth = evaluatePumkLoanHealth(activeCase);
    const paidCount = activeHealth.installments.filter((i) => i.effectiveStatus === 'Lunas').length;
    const remainingBalance = calculateRemainingBalance(activeCase);

    return (
      <PlanningFormModal
        open={true}
        title={`Workflow Pendanaan PUMK · ${activeCase.regNo}`}
        maxWidthClass="max-w-[95vw] xl:max-w-[1440px] h-[90vh]"
        bodyClassName="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden text-sm"
        onClose={closeDetail}
        headerExtra={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={activeCase.partnerTier} />
            <StatusBadge value={activeHealth.collectibility} />
            <StatusBadge value={activeCase.status} />
          </div>
        }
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
                  {activeCase.regNo} · {activeCase.identity.applicantForm} · {activeCase.businessProfile.region}
                </div>
                <h2 className="text-xl font-bold text-slate-950">
                  {activeCase.businessProfile.businessName}
                </h2>
                <div className="text-slate-600 mt-0.5">
                  Pemohon: <strong className="text-slate-900">{activeCase.applicantName}</strong> · Wakil:{' '}
                  {activeCase.identity.representativeName}
                </div>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-xs text-slate-500">Plafon Diminta / Akad</div>
                <div className="text-lg font-bold text-slate-950">
                  {formatRupiahFull(
                    activeCase.contract?.principalAmount ||
                      activeCase.committeeDecision?.approvedPlafon ||
                      activeCase.fundingRequest.requestedAmount
                  )}
                </div>
                <div className="text-xs text-slate-500">
                  Tenor {activeCase.contract?.tenorMonths || activeCase.fundingRequest.tenorMonths} bulan
                </div>
              </div>
            </div>

            {/* Stepper 6 Tahap PDF */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {PUMK_STAGE_LABELS.map((st) => {
                const isDone = st.stage < activeCase.stage || activeCase.status === 'Graduation (Naik Kelas)' || activeCase.status === 'Repeat Financing';
                const isCurrent = st.stage === activeCase.stage && activeCase.status !== 'Graduation (Naik Kelas)' && activeCase.status !== 'Repeat Financing';
                return (
                  <div
                    key={st.stage}
                    className={`rounded-lg border px-2.5 py-2 text-xs ${
                      isDone
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                        : isCurrent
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
          </div>
        }
      >
        {/* Sisi Kiri: Data Usaha & Panel Aksi Tahap Aktif */}
        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-6 space-y-5">
          {/* Ringkasan Formulir 5 Bagian (Bab 1.A PDF) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            <div className="font-bold text-slate-950 flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0B1F33]" />
              <span>Data Pengajuan Pemohon, Profil Usaha &amp; Kebutuhan Dana</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-1">
                <div className="font-semibold text-slate-900">Identitas &amp; Legalitas</div>
                <div>NIK Wakil: <span className="font-mono">{activeCase.identity.representativeIdNo}</span></div>
                <div>Telp: {activeCase.identity.phone} · Email: {activeCase.identity.email}</div>
                <div>Legalitas: {activeCase.businessProfile.legalForm} ({activeCase.businessProfile.legalityNo})</div>
                <div>Berlaku s.d.: {activeCase.businessProfile.legalityExpiry || '-'}</div>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-1">
                <div className="font-semibold text-slate-900">Kondisi Usaha</div>
                <div>Sektor: {activeCase.businessProfile.sector} ({activeCase.businessProfile.operatingDuration})</div>
                <div>Produk: {activeCase.businessCondition.productsServices}</div>
                <div>Omzet/bln: <strong>{formatRupiahFull(activeCase.businessCondition.monthlyRevenue)}</strong></div>
                <div>Biaya/bln: {formatRupiahFull(activeCase.businessCondition.monthlyCost)} · Pekerja: {activeCase.businessCondition.workerCount} org</div>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-1">
                <div className="font-semibold text-slate-900">Permohonan &amp; Rekening</div>
                <div>Tujuan: {activeCase.fundingRequest.purpose}</div>
                <div>Rincian: {activeCase.fundingRequest.budgetBreakdown}</div>
                <div>Rekening: {activeCase.fundingRequest.bankName} · <span className="font-mono">{activeCase.fundingRequest.bankAccount}</span></div>
                <div>a.n.: {activeCase.fundingRequest.bankAccountHolder}</div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="font-bold text-slate-950 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#0B1F33]" />
              <span>Checklist Dokumen Pendukung</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {activeCase.documents.map((doc) => {
                const curStatus = docStatuses[doc.id] || doc.status;
                return (
                  <div
                    key={doc.id}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 text-xs">{doc.label}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {doc.fileUrl ? (
                          <a
                            href={doc.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-700 underline"
                          >
                            {doc.fileName || 'Lihat berkas'}
                          </a>
                        ) : (
                          doc.fileName || 'Belum diunggah'
                        )}
                      </div>
                    </div>
                    {activeCase.stage === 1 && isVerifikatorPumk ? (
                      <select
                        value={curStatus}
                        onChange={(e) =>
                          setDocStatuses((prev) => ({
                            ...prev,
                            [doc.id]: e.target.value as PumkDocumentStatus
                          }))
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1 text-xs bg-white"
                      >
                        <option value="Menunggu Pemeriksaan">Menunggu Pemeriksaan</option>
                        <option value="Sesuai">Sesuai</option>
                        <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                        <option value="Belum Diunggah">Belum Diunggah</option>
                      </select>
                    ) : (
                      <StatusBadge value={doc.status} />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Aksi Tahap 1: Admin / Verifikator PUMK */}
            {activeCase.stage === 1 && (
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="text-xs font-semibold text-slate-800">
                  Pemeriksaan Awal Administrasi (Peran: Admin / Verifikator PUMK)
                </div>
                {isVerifikatorPumk ? (
                  <>
                    <textarea
                      rows={2}
                      value={adminNote}
                      onChange={(e) => setAdminNote(e.target.value)}
                      placeholder="Catatan verifikasi kelengkapan dokumen / daftar kekurangan..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleAdminVerification('Perlu Dilengkapi')}
                        className="px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <AlertTriangle className="w-4 h-4" />
                        <span>Kembalikan ke Pemohon (Perlu Dilengkapi)</span>
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleAdminVerification('Lolos Administrasi')}
                        className="px-4 py-2 rounded-lg bg-[#072924] hover:bg-[#0B3B33] text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Lolos Administrasi → Teruskan ke Analisis 5C</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="rounded-lg bg-slate-100 px-3.5 py-2.5 text-xs text-slate-600">
                    Menunggu pemeriksaan administrasi oleh <strong>Admin / Verifikator PUMK</strong> (login:{' '}
                    <code>pumk_verifikator</code>).
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Tahap 2: Analisis 5C & Survei Lapangan Geotag */}
          {(activeCase.stage >= 2 || Boolean(activeCase.fiveC) || Boolean(activeCase.fieldSurvey)) && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* Panel Analisis 5C */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="font-bold text-slate-950 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#0B1F33]" />
                    <span>Analisis Kelayakan 5C &amp; Credit Scoring</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeCase.fiveC && (
                      <span className="px-2.5 py-1 rounded-full bg-sky-50 text-sky-900 border border-sky-200 text-xs font-bold">
                        Skor {activeCase.fiveC.creditScore} / 100
                      </span>
                    )}
                    {activeCase.status === 'Analisis 5C' && isAnalisPumk && (
                      <button
                        type="button"
                        onClick={handleFillDummyFiveC}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#072924]" />
                        <span>Dummy Analisis 5C</span>
                      </button>
                    )}
                  </div>
                </div>

                {activeCase.status === 'Analisis 5C' && isAnalisPumk ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {[
                        { name: 'Character', weight: '25%', val: fiveCChar, set: setFiveCChar },
                        { name: 'Capacity', weight: '30%', val: fiveCCap, set: setFiveCCap },
                        { name: 'Capital', weight: '15%', val: fiveCCapit, set: setFiveCCapit },
                        { name: 'Condition', weight: '15%', val: fiveCCond, set: setFiveCCond },
                        { name: 'Collateral', weight: '15%', val: fiveCColl, set: setFiveCColl }
                      ].map((f) => (
                        <div key={f.name} className="flex flex-col justify-between">
                          <label className="block mb-1.5">
                            <div className="text-xs font-semibold text-slate-800">{f.name}</div>
                            <div className="text-[11px] font-medium text-slate-500">
                              Bobot {f.weight}
                            </div>
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={f.val}
                            onChange={(e) => f.set(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Estimasi Laba Bersih / Bln
                        </label>
                        <RupiahInput
                          value={fiveCNetIncome}
                          onValueChange={setFiveCNetIncome}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Plafon Awal Analis
                        </label>
                        <RupiahInput
                          value={fiveCPlafon}
                          onValueChange={setFiveCPlafon}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Catatan &amp; Fokus Survei Lapangan
                      </label>
                      <textarea
                        rows={2}
                        value={fiveCNote}
                        onChange={(e) => setFiveCNote(e.target.value)}
                        placeholder="Kesimpulan analisis 5C & aspek yang perlu dicek petugas survei lapangan..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <div className="text-sm text-slate-700">
                        Pratinjau Skor:{' '}
                        <strong className="text-slate-950">
                          {computeFiveCScore(
                            Number(fiveCChar) || 0,
                            Number(fiveCCap) || 0,
                            Number(fiveCCapit) || 0,
                            Number(fiveCCond) || 0,
                            Number(fiveCColl) || 0
                          )}
                        </strong>
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSaveFiveCAndAssignSurvey}
                        className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold text-xs cursor-pointer disabled:opacity-50"
                      >
                        Simpan 5C & Tugaskan Survei Lapangan
                      </button>
                    </div>
                  </div>
                ) : activeCase.fiveC ? (
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-5 gap-1.5 text-center">
                      {[
                        { k: 'Char', v: activeCase.fiveC.character },
                        { k: 'Cap', v: activeCase.fiveC.capacity },
                        { k: 'Capit', v: activeCase.fiveC.capital },
                        { k: 'Cond', v: activeCase.fiveC.condition },
                        { k: 'Coll', v: activeCase.fiveC.collateral }
                      ].map((item) => (
                        <div key={item.k} className="rounded-lg bg-slate-50 border border-slate-200 p-2">
                          <div className="text-slate-500">{item.k}</div>
                          <div className="font-bold text-slate-950">{item.v}</div>
                        </div>
                      ))}
                    </div>
                    <div className="text-slate-700">
                      DSR: <strong>{activeCase.fiveC.dsrPct}%</strong> · Estimasi Plafon:{' '}
                      <strong>{formatRupiahFull(activeCase.fiveC.preliminaryPlafon)}</strong>
                    </div>
                    <div className="text-slate-600">{activeCase.fiveC.note}</div>
                    <div className="text-slate-500">
                      Analis: {activeCase.fiveC.analystName} ({activeCase.fiveC.analyzedAt})
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    Menunggu penilaian kelayakan 5C oleh <strong>Analis Pembiayaan PUMK</strong> (login:{' '}
                    <code>pumk_analis</code>).
                  </div>
                )}
              </div>

              {/* Panel Survei Lapangan (PWA Petugas Lapangan) */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-slate-950 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#072924]" />
                    <span>Survei Lapangan (Mobile, Geotag)</span>
                  </div>
                  {activeCase.fieldSurvey && <StatusBadge value={activeCase.fieldSurvey.recommendation} />}
                </div>

                {activeCase.fieldSurvey ? (
                  <div className="space-y-2 text-xs">
                    <div className="font-mono font-semibold text-slate-800">
                      {activeCase.fieldSurvey.baSurveyNo}
                    </div>
                    <div className="text-slate-700">
                      Geotag:{' '}
                      <span className="font-mono">
                        {activeCase.fieldSurvey.geotagLat}, {activeCase.fieldSurvey.geotagLng}
                      </span>{' '}
                      · {activeCase.fieldSurvey.geotagAddress}
                    </div>
                    <div className="text-slate-700">
                      Kesesuaian Lokasi & Usaha:{' '}
                      <strong>{activeCase.fieldSurvey.businessExistsMatch ? 'Sesuai' : 'Tidak Sesuai'}</strong> ·
                      Omzet Observasi: <strong>{formatRupiahFull(activeCase.fieldSurvey.observedMonthlyRevenue)}</strong>
                    </div>
                    <div className="text-slate-600">{activeCase.fieldSurvey.conditionSummary}</div>
                    {activeCase.fieldSurvey.note && (
                      <div className="text-slate-600 italic">Catatan: {activeCase.fieldSurvey.note}</div>
                    )}
                    <div className="text-slate-500">
                      Petugas: {activeCase.fieldSurvey.officerName} ({activeCase.fieldSurvey.surveyedAt})
                    </div>
                  </div>
                ) : activeCase.status === 'Survei Lapangan' ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 space-y-1">
                    <div className="font-semibold">Menunggu Survei Lapangan (PWA Petugas)</div>
                    <div>
                      Petugas Lapangan mencatat geotag, foto usaha, dan mencocokkan kondisi nyata melalui{' '}
                      <strong>Portal Petugas Lapangan (login: petugas → tab Survei PUMK)</strong>.
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    Survei lapangan dijadwalkan setelah Analisis 5C selesai.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tahap 3: Rekomendasi Bidang PUMK & Keputusan Komite Pendanaan */}
          {(activeCase.stage >= 3 || Boolean(activeCase.pumkRecommendation) || Boolean(activeCase.committeeDecision)) && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* 3A: Rekomendasi Bidang PUMK */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="font-bold text-slate-950 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#0B1F33]" />
                  <span>Rekomendasi Bidang PUMK</span>
                </div>

                {activeCase.status === 'Rekomendasi PUMK' && isAnalisPumk ? (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Plafon Rekomendasi</label>
                        <RupiahInput
                          value={recPlafon}
                          onValueChange={setRecPlafon}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Tenor (Bulan)</label>
                        <input
                          type="number"
                          value={recTenor}
                          onChange={(e) => setRecTenor(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Jasa Admin (%/thn)</label>
                        <input
                          type="number"
                          step="0.5"
                          value={recAdminPct}
                          onChange={(e) => setRecAdminPct(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    </div>
                    <select
                      value={recStatus}
                      onChange={(e) =>
                        setRecStatus(
                          e.target.value as
                            | 'Direkomendasikan'
                            | 'Direkomendasikan dengan Penyesuaian'
                            | 'Tidak Direkomendasikan'
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                    >
                      <option value="Direkomendasikan">Direkomendasikan</option>
                      <option value="Direkomendasikan dengan Penyesuaian">
                        Direkomendasikan dengan Penyesuaian
                      </option>
                      <option value="Tidak Direkomendasikan">Tidak Direkomendasikan</option>
                    </select>
                    <textarea
                      rows={2}
                      value={recSummary}
                      onChange={(e) => setRecSummary(e.target.value)}
                      placeholder="Ringkasan rekomendasi Bidang PUMK untuk Komite Pendanaan..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveRecommendation}
                      className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Ajukan Rekomendasi ke Komite Pendanaan
                    </button>
                  </div>
                ) : activeCase.pumkRecommendation ? (
                  <div className="space-y-1.5 text-xs">
                    <div>
                      Status: <StatusBadge value={activeCase.pumkRecommendation.recommendation} />
                    </div>
                    <div>
                      Plafon: <strong>{formatRupiahFull(activeCase.pumkRecommendation.recommendedPlafon)}</strong> ·
                      Tenor <strong>{activeCase.pumkRecommendation.recommendedTenorMonths} bulan</strong> (Admin{' '}
                      {activeCase.pumkRecommendation.adminFeeRatePct}%/thn)
                    </div>
                    <div className="text-slate-600">{activeCase.pumkRecommendation.summary}</div>
                    <div className="text-slate-500">
                      Disusun: {activeCase.pumkRecommendation.preparedBy} ({activeCase.pumkRecommendation.preparedAt})
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    Menunggu penyusunan rekomendasi oleh <strong>Analis Pembiayaan PUMK</strong>.
                  </div>
                )}
              </div>

              {/* 3B: Keputusan Komite Pendanaan */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="font-bold text-slate-950 flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#0B1F33]" />
                  <span>Keputusan Komite Pendanaan</span>
                </div>

                {activeCase.status === 'Komite Pendanaan' ? (
                  isKomitePumk ? (
                    <div className="space-y-3 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Plafon Disetujui</label>
                          <RupiahInput
                            value={comPlafon}
                            onValueChange={setComPlafon}
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Tenor (Bln)</label>
                          <input
                            type="number"
                            value={comTenor}
                            onChange={(e) => setComTenor(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Jasa Admin (%)</label>
                          <input
                            type="number"
                            step="0.5"
                            value={comAdminPct}
                            onChange={(e) => setComAdminPct(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                          />
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        value={comNote}
                        onChange={(e) => setComNote(e.target.value)}
                        placeholder="Catatan keputusan Komite Pendanaan..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={comCoachingPlan}
                        onChange={(e) => setComCoachingPlan(e.target.value)}
                        placeholder="Rencana pembinaan (diisi jika keputusan Tolak)"
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleCommitteeDecision('Tolak')}
                          className="px-4 py-2 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900 font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Tolak & Arahkan Pembinaan</span>
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleCommitteeDecision('Setuju')}
                          className="px-4 py-2 rounded-lg bg-[#072924] hover:bg-[#0B3B33] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Setujui Pendanaan → Akad & Pencairan</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg bg-slate-100 px-3.5 py-2.5 text-xs text-slate-600">
                      Menunggu keputusan <strong>Komite Seleksi / Kepala Divisi / Direksi</strong> (login:{' '}
                      <code>komite</code>, <code>kadiv</code>, atau <code>direksi</code>).
                    </div>
                  )
                ) : activeCase.committeeDecision ? (
                  <div className="space-y-1.5 text-xs">
                    <div>
                      Keputusan:{' '}
                      <StatusBadge
                        value={
                          activeCase.committeeDecision.decision === 'Setuju' ? 'Disetujui' : 'Ditolak'
                        }
                      />
                    </div>
                    {activeCase.committeeDecision.decision === 'Setuju' && (
                      <div>
                        Plafon Final:{' '}
                        <strong>{formatRupiahFull(activeCase.committeeDecision.approvedPlafon)}</strong> · Tenor{' '}
                        <strong>{activeCase.committeeDecision.approvedTenorMonths} bulan</strong>
                      </div>
                    )}
                    <div className="text-slate-700">{activeCase.committeeDecision.note}</div>
                    {activeCase.committeeDecision.coachingPlan && (
                      <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-amber-900">
                        <strong>Rencana Pembinaan:</strong> {activeCase.committeeDecision.coachingPlan}
                      </div>
                    )}
                    <div className="text-slate-500">
                      Komite: {activeCase.committeeDecision.decidedBy} ({activeCase.committeeDecision.decidedAt})
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    Keputusan Komite Pendanaan dilakukan setelah rekomendasi Bidang PUMK siap.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tahap 4: Akad, E-Sign & Pencairan */}
          {(activeCase.stage >= 4 || Boolean(activeCase.contract)) && (
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="font-bold text-slate-950 flex items-center gap-2">
                <PenTool className="w-4 h-4 text-[#0B1F33]" />
                <span>Akad / Kontrak, E-Sign &amp; Pencairan Dana</span>
              </div>

              {!activeCase.contract ? (
                isVerifikatorPumk ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 rounded-lg p-3 text-xs">
                    <div className="text-slate-700">
                      Siap menerbitkan dokumen Akad & Nomor Virtual Account (VA) untuk plafon{' '}
                      <strong>
                        {formatRupiahFull(activeCase.committeeDecision?.approvedPlafon || 0)}
                      </strong>
                      .
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleIssueContract}
                      className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Terbitkan Akad & Virtual Account
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    Menunggu penerbitan Akad & VA oleh Admin / Verifikator PUMK.
                  </div>
                )
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 rounded-lg p-3">
                    <div>
                      <div className="text-slate-500">Nomor Akad</div>
                      <div className="font-mono font-bold text-slate-950">{activeCase.contract.contractNo}</div>
                    </div>
                    <div>
                      <div className="text-slate-500">Nomor Virtual Account (VA)</div>
                      <div className="font-mono font-bold text-sky-900">{activeCase.contract.vaNumber}</div>
                    </div>
                    <div>
                      <div className="text-slate-500">Pokok & Tenor</div>
                      <div className="font-bold text-slate-950">
                        {formatRupiahFull(activeCase.contract.principalAmount)} ({activeCase.contract.tenorMonths} bln)
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Angsuran / Bulan</div>
                      <div className="font-bold text-emerald-800">
                        {formatRupiahFull(activeCase.contract.monthlyInstallment)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-slate-200 p-3">
                      <div className="font-semibold text-slate-900">E-Sign Pemohon (Mitra PUMK)</div>
                      {activeCase.contract.applicantSign ? (
                        <div className="mt-1 text-emerald-800 font-medium">
                          Sudah ditandatangani oleh {activeCase.contract.applicantSign.name} (
                          {activeCase.contract.applicantSign.signedAt})
                        </div>
                      ) : (
                        <div className="mt-1 text-amber-800">
                          Menunggu tanda tangan elektronik pemohon di Portal Pemohon.
                        </div>
                      )}
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900">E-Sign PT Timah Tbk</div>
                        {activeCase.contract.companySign ? (
                          <div className="mt-1 text-emerald-800 font-medium">
                            {activeCase.contract.companySign.name} ({activeCase.contract.companySign.signedAt})
                          </div>
                        ) : (
                          <div className="mt-1 text-amber-800">Menunggu E-Sign Kepala Divisi / Direksi.</div>
                        )}
                      </div>
                      {!activeCase.contract.companySign && isPimpinanSign && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleCompanyESign}
                          className="px-3.5 py-2 rounded-lg bg-[#072924] text-white font-semibold cursor-pointer"
                        >
                          E-Sign PT Timah
                        </button>
                      )}
                    </div>
                  </div>

                  {activeCase.stage === 4 && (
                    <div className="pt-2 border-t border-slate-200">
                      {activeCase.contract.applicantSign && activeCase.contract.companySign ? (
                        isVerifikatorPumk ? (
                          <div className="flex flex-wrap items-end gap-3">
                            <div>
                              <label className="block text-slate-700 font-medium mb-1">Tanggal Pencairan</label>
                              <input
                                type="date"
                                value={disburseDate}
                                onChange={(e) => setDisburseDate(e.target.value)}
                                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                              />
                            </div>
                            <div className="flex-1 min-w-[200px]">
                              <label className="block text-slate-700 font-medium mb-1">Referensi Transfer</label>
                              <input
                                type="text"
                                value={disburseRef}
                                onChange={(e) => setDisburseRef(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={handleDisburseLoan}
                              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                            >
                              Catat Pencairan Dana & Aktifkan Angsuran VA
                            </button>
                          </div>
                        ) : (
                          <div className="text-slate-600">
                            Kedua E-Sign lengkap. Menunggu pencairan dana oleh Admin / Verifikator PUMK.
                          </div>
                        )
                      ) : (
                        <div className="text-slate-500">
                          Pencairan dana dapat dilakukan setelah Pemohon dan PT Timah Tbk menyelesaikan E-Sign.
                        </div>
                      )}
                    </div>
                  )}

                  {activeCase.contract.disbursedAt && (
                    <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-emerald-900">
                      Dana dicairkan pada <strong>{activeCase.contract.disbursedAt}</strong> · Ref:{' '}
                      <span className="font-mono">{activeCase.contract.disbursementRef}</span> · Oleh:{' '}
                      {activeCase.contract.disbursedBy}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tahap 5: Angsuran VA, Kolektibilitas, Pembinaan & Restrukturisasi */}
          {activeCase.stage >= 5 && activeCase.installments.length > 0 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-950 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#0B1F33]" />
                    <span>
                      Penagihan Angsuran Virtual Account ({paidCount}/
                      {activeCase.installments.length} Lunas)
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums">
                    Sisa Baki Debet Pokok: <strong className="text-slate-950">{formatRupiahFull(remainingBalance)}</strong>
                  </div>
                </div>

                <div
                  className={`rounded-lg border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                    activeHealth.isBermasalah
                      ? 'border-rose-200 bg-rose-50/70 text-rose-950'
                      : activeHealth.earlyWarningActive
                      ? 'border-amber-200 bg-amber-50/70 text-amber-950'
                      : 'border-emerald-200 bg-emerald-50/60 text-emerald-950'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold flex flex-wrap items-center gap-2">
                      <span>Kolektibilitas &amp; Early Warning (Otomatis DPD):</span>
                      <StatusBadge value={activeHealth.collectibility} />
                      <span className="font-mono">Maks. DPD {activeHealth.maxDpd} hari</span>
                    </div>
                    <div>{activeHealth.earlyWarningMessage}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500">Tindakan Sistem</div>
                    <div className="font-semibold">{activeHealth.systemAction}</div>
                  </div>
                </div>

                {firstUnpaidInst && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-slate-900">
                        Simulasi Pengelompokan DPD (Langsung Tersimpan) · Termin ke-{firstUnpaidInst.termNumber} (Jatuh Tempo{' '}
                        <span className="font-mono">{firstUnpaidInst.dueDate}</span>)
                      </div>
                      <div className="font-mono text-slate-600">
                        Tanggal Evaluasi: <strong>{activeHealth.effectiveRefDate}</strong>
                        {activeCase.simulationRefDate ? ' (Mode Simulasi)' : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { targetDays: null, coll: 'Lancar' as PumkCollectibility, label: '0 hari · Lancar (Normal)' },
                          { targetDays: 15, coll: 'Terlambat' as PumkCollectibility, label: '1–29 hr · Terlambat' },
                          { targetDays: 45, coll: 'Dalam Perhatian Khusus' as PumkCollectibility, label: '30–89 hr · Dalam Perhatian Khusus' },
                          { targetDays: 100, coll: 'Kurang Lancar' as PumkCollectibility, label: '90–119 hr · Kurang Lancar' },
                          { targetDays: 150, coll: 'Diragukan' as PumkCollectibility, label: '120–179 hr · Diragukan' },
                          { targetDays: 195, coll: 'Macet' as PumkCollectibility, label: '≥180 hr · Macet' }
                        ]
                      ).map((opt) => {
                        const isActive = activeHealth.collectibility === opt.coll;
                        return (
                          <button
                            key={opt.coll}
                            type="button"
                            disabled={saving}
                            onClick={() => handleApplyDpdSimulation(opt.targetDays)}
                            className={`px-2.5 py-1 rounded-full font-medium border cursor-pointer transition-colors disabled:opacity-50 ${
                              isActive
                                ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Mengklik kategori langsung menyimpan tanggal evaluasi simulasi pada pinjaman ini sehingga status di Data Mitra, Pinjaman, dan Portal Pemohon ikut berubah otomatis.
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto max-h-72 overflow-y-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Termin</th>
                        <th className="py-2 px-3">Jatuh Tempo</th>
                        <th className="py-2 px-3 text-right">Pokok + Jasa</th>
                        <th className="py-2 px-3">Status & Referensi</th>
                        <th className="py-2 px-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeHealth.installments.map((inst) => (
                        <tr key={inst.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-semibold text-slate-900">Ke-{inst.termNumber}</td>
                          <td className="py-2 px-3 font-mono text-slate-600">{inst.dueDate}</td>
                          <td className="py-2 px-3 text-right tabular-nums">
                            <div className="font-semibold text-slate-900">{formatRupiahFull(inst.totalDue)}</div>
                            <div className="text-slate-500">
                              Pokok {formatRupiahCompact(inst.principalDue)} · Jasa {formatRupiahCompact(inst.adminFeeDue)}
                            </div>
                          </td>
                          <td className="py-2 px-3">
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
                              <div className="text-slate-500 mt-0.5 font-mono">
                                {inst.paymentRef} ({inst.paidAt})
                              </div>
                            )}
                            {inst.reminderSentAt && !inst.paidAt && (
                              <div className="text-sky-700 mt-0.5">Pengingat: {inst.reminderSentAt}</div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {inst.effectiveStatus !== 'Lunas' && isVerifikatorPumk && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleSendReminder(inst.id, inst.termNumber)}
                                className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                              >
                                Pengingat VA
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Cabang otomatis 3 kelompok berdasarkan evaluasi DPD */}
              {activeHealth.group === 'Lancar' ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2.5 text-xs">
                    <div className="font-bold text-emerald-950">
                      Kelompok Lancar · Pembinaan, Akses Pasar &amp; Tiering
                    </div>
                    {(isAnalisPumk || isVerifikatorPumk) && (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <select
                            value={coachCategory}
                            onChange={(e) =>
                              setCoachCategory(e.target.value as 'Pembinaan' | 'Akses Pasar' | 'Tiering')
                            }
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                          >
                            <option value="Pembinaan">Pembinaan Usaha</option>
                            <option value="Akses Pasar">Akses Pasar / E-Katalog</option>
                            <option value="Tiering">Kenaikan Tiering Mitra</option>
                          </select>
                          {coachCategory === 'Tiering' && (
                            <select
                              value={coachNewTier}
                              onChange={(e) => setCoachNewTier(e.target.value as PumkPartnerTier)}
                              className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                            >
                              {TIER_OPTIONS.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={coachNote}
                            onChange={(e) => setCoachNote(e.target.value)}
                            placeholder="Catat program pembinaan, kurasi e-katalog, atau tiering..."
                            className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                          />
                          <button
                            type="button"
                            disabled={saving}
                            onClick={handleAddCoaching}
                            className="px-3 py-1.5 rounded-lg bg-[#072924] text-white font-semibold cursor-pointer"
                          >
                            Simpan
                          </button>
                        </div>
                      </div>
                    )}
                    {activeCase.coachingLogs.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {activeCase.coachingLogs.map((log) => (
                          <div key={log.id} className="rounded-lg bg-white border border-emerald-200 p-2">
                            <div className="font-semibold text-slate-900">
                              {log.category} · {log.date} · {log.actorName}
                            </div>
                            <div className="text-slate-700">{log.note}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {activeCase.collectionLogs.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs">
                      <div className="font-semibold text-slate-800">
                        Riwayat Penanganan Collection / Restrukturisasi Sebelumnya
                      </div>
                      {activeCase.collectionLogs.map((log) => (
                        <div key={log.id} className="rounded-lg bg-white border border-slate-200 p-2">
                          <div className="font-semibold text-slate-900">
                            {log.actionType} · {log.date} · {log.actorName}
                          </div>
                          <div className="text-slate-700">{log.note}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : activeHealth.group === 'Perlu Perhatian' ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-2.5 text-xs">
                    <div className="font-bold text-amber-950">
                      Kelompok Perhatian ({activeHealth.collectibility} · Maks. DPD {activeHealth.maxDpd} hari) · Pengingat, Konfirmasi &amp; Monitoring
                    </div>
                    <div className="text-amber-900">
                      Petugas memvalidasi kondisi usaha dan mencatat hasil konfirmasi pembayaran mitra (belum memerlukan restrukturisasi).
                    </div>
                    {(isAnalisPumk || isVerifikatorPumk || isKomitePumk) && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={collNote}
                          onChange={(e) => setCollNote(e.target.value)}
                          placeholder="Catat hasil konfirmasi, kendala usaha, dan komitmen bayar mitra..."
                          className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleCollectionOrRestructure}
                          className="px-3 py-1.5 rounded-lg bg-amber-700 text-white font-semibold cursor-pointer"
                        >
                          Simpan Monitoring
                        </button>
                      </div>
                    )}
                    {activeCase.collectionLogs.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {activeCase.collectionLogs.map((log) => (
                          <div key={log.id} className="rounded-lg bg-white border border-amber-200 p-2">
                            <div className="font-semibold text-slate-900">
                              {log.actionType} · {log.date} · {log.actorName}
                            </div>
                            <div className="text-slate-700">{log.note}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {activeCase.coachingLogs.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs">
                      <div className="font-semibold text-slate-800">
                        Riwayat Pembinaan &amp; Tiering Sebelumnya
                      </div>
                      {activeCase.coachingLogs.map((log) => (
                        <div key={log.id} className="rounded-lg bg-white border border-slate-200 p-2">
                          <div className="font-semibold text-slate-900">
                            {log.category} · {log.date} · {log.actorName}
                          </div>
                          <div className="text-slate-700">{log.note}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 space-y-3 text-xs">
                    <div className="font-bold text-rose-950">
                      Kelompok Bermasalah ({activeHealth.collectibility} · Maks. DPD {activeHealth.maxDpd} hari) · Collection, Kunjungan Lapangan &amp; Restrukturisasi
                    </div>

                    {activeCase.pendingRestructure && (
                      <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 space-y-2 text-amber-950">
                        <div className="font-bold flex flex-wrap items-center justify-between gap-2">
                          <span>Usulan Restrukturisasi Menunggu Persetujuan Internal</span>
                          <StatusBadge value={activeCase.pendingRestructure.status} />
                        </div>
                        <div>
                          Tenor Usulan: <strong>{activeCase.pendingRestructure.proposedTenorMonths} bulan</strong> ·
                          Diajukan oleh: {activeCase.pendingRestructure.proposedBy} ({activeCase.pendingRestructure.proposedAt})
                        </div>
                        <div className="text-slate-800">Alasan: {activeCase.pendingRestructure.note}</div>
                        {isKomitePumk ? (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleDecideRestructure('Tolak')}
                              className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-800 font-semibold cursor-pointer"
                            >
                              Tolak Usulan
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleDecideRestructure('Setuju')}
                              className="px-3 py-1.5 rounded-lg bg-[#072924] hover:bg-[#0B3B33] text-white font-semibold cursor-pointer"
                            >
                              Setujui Restrukturisasi (Persetujuan Internal)
                            </button>
                          </div>
                        ) : (
                          <div className="text-amber-800 italic">
                            Menunggu persetujuan internal Komite / Kepala Divisi / Direksi.
                          </div>
                        )}
                      </div>
                    )}

                    {(isAnalisPumk || isVerifikatorPumk || isKomitePumk) && (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <select
                            value={collActionType}
                            onChange={(e) =>
                              setCollActionType(
                                e.target.value as 'Collection / Penagihan' | 'Restrukturisasi'
                              )
                            }
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                          >
                            <option value="Collection / Penagihan">Collection &amp; Kunjungan Lapangan</option>
                            <option value="Restrukturisasi">Ajukan Usulan Restrukturisasi (Perlu Persetujuan)</option>
                          </select>
                          {collActionType === 'Restrukturisasi' && (
                            <input
                              type="number"
                              min={3}
                              max={36}
                              value={restructureTenor}
                              onChange={(e) => setRestructureTenor(e.target.value)}
                              placeholder="Tenor baru (bln)"
                              className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                            />
                          )}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={collNote}
                            onChange={(e) => setCollNote(e.target.value)}
                            placeholder={
                              collActionType === 'Restrukturisasi'
                                ? 'Alasan bisnis & kelayakan usulan restrukturisasi...'
                                : 'Catatan hasil collection / kunjungan lapangan...'
                            }
                            className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                          />
                          <button
                            type="button"
                            disabled={saving}
                            onClick={handleCollectionOrRestructure}
                            className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold cursor-pointer"
                          >
                            {collActionType === 'Restrukturisasi' ? 'Ajukan Usulan' : 'Catat Collection'}
                          </button>
                        </div>
                      </div>
                    )}
                    {activeCase.collectionLogs.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {activeCase.collectionLogs.map((log) => (
                          <div key={log.id} className="rounded-lg bg-white border border-rose-200 p-2">
                            <div className="font-semibold text-slate-900">
                              {log.actionType} · {log.date} · {log.actorName}
                            </div>
                            <div className="text-slate-700">{log.note}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {activeCase.coachingLogs.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs">
                      <div className="font-semibold text-slate-800">
                        Riwayat Pembinaan &amp; Tiering Sebelumnya
                      </div>
                      {activeCase.coachingLogs.map((log) => (
                        <div key={log.id} className="rounded-lg bg-white border border-slate-200 p-2">
                          <div className="font-semibold text-slate-900">
                            {log.category} · {log.date} · {log.actorName}
                          </div>
                          <div className="text-slate-700">{log.note}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tahap 6: Penilaian Final Pelunasan & Kelanjutan Usaha */}
          {activeCase.stage === 6 && (() => {
            const criteriaList = [
              {
                key: 'independent',
                label: 'Usaha sudah mandiri',
                hint: 'Operasional harian & pengelolaan keuangan usaha berjalan mandiri.',
                checked: assessIndependent,
                onChange: setAssessIndependent
              },
              {
                key: 'revenue',
                label: 'Omzet dan kapasitas usaha meningkat',
                hint: `Omzet awal pengajuan: ${formatRupiahFull(activeCase.businessCondition.monthlyRevenue)}/bln (${activeCase.businessCondition.capacityVolume}).`,
                checked: assessRevenueGrew,
                onChange: setAssessRevenueGrew
              },
              {
                key: 'payment',
                label: 'Riwayat pembayaran baik',
                hint: `Data VA: ${paidCount}/${activeCase.installments.length} termin Lunas · Kolektibilitas ${activeHealth.collectibility}.`,
                checked: assessGoodPayment,
                onChange: setAssessGoodPayment
              },
              {
                key: 'bank',
                label: 'Siap diarahkan ke pembiayaan perbankan',
                hint: 'Memenuhi kelayakan kredit / KUR pada lembaga perbankan komersial.',
                checked: assessReadyBank,
                onChange: setAssessReadyBank
              }
            ];
            const metCount = criteriaList.filter((item) => item.checked).length;
            const allFourMet = metCount === 4;

            return (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs">
                <div className="font-bold text-slate-950 text-sm flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#072924]" />
                  <span>Penilaian Final</span>
                </div>

                {activeCase.graduation ? (
                  <div className="space-y-3">
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-950 space-y-1.5">
                      <div className="font-bold text-sm">
                        {activeCase.graduation.outcome} (Tier: {activeCase.graduation.newTier})
                      </div>
                      <div>{activeCase.graduation.note}</div>
                      <div className="text-slate-600">
                        Ditetapkan oleh {activeCase.graduation.decidedBy} ({activeCase.graduation.decidedAt})
                      </div>
                    </div>

                    {activeCase.graduation.finalAssessment && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {[
                          {
                            label: 'Usaha sudah mandiri',
                            ok: activeCase.graduation.finalAssessment.businessIndependent
                          },
                          {
                            label: 'Omzet dan kapasitas usaha meningkat',
                            ok: activeCase.graduation.finalAssessment.revenueCapacityGrew
                          },
                          {
                            label: 'Riwayat pembayaran baik',
                            ok: activeCase.graduation.finalAssessment.goodPaymentHistory
                          },
                          {
                            label: 'Siap diarahkan ke pembiayaan perbankan',
                            ok: activeCase.graduation.finalAssessment.readyForBankFinancing
                          }
                        ].map((ind) => (
                          <div
                            key={ind.label}
                            className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 ${
                              ind.ok
                                ? 'border-emerald-200 bg-white text-emerald-950'
                                : 'border-amber-200 bg-white text-amber-950'
                            }`}
                          >
                            <span className="font-medium">{ind.label}</span>
                            <span className="font-bold">{ind.ok ? 'Ya' : 'Belum'}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : isAnalisPumk || isKomitePumk ? (
                  <div className="space-y-3">
                    <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                      {criteriaList.map((item) => (
                        <label
                          key={item.key}
                          className="p-3 flex items-start gap-3 cursor-pointer hover:bg-slate-50/70"
                        >
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={(e) => item.onChange(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded accent-[#072924] cursor-pointer"
                          />
                          <div className="space-y-0.5">
                            <div className="font-semibold text-slate-950">{item.label}</div>
                            <div className="text-slate-600">{item.hint}</div>
                          </div>
                        </label>
                      ))}
                    </div>

                    <textarea
                      rows={2}
                      value={gradNote}
                      onChange={(e) => setGradNote(e.target.value)}
                      placeholder="Catatan penilaian final..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white text-sm"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <span
                        className={`font-semibold ${
                          allFourMet ? 'text-emerald-800' : 'text-amber-800'
                        }`}
                      >
                        {allFourMet
                          ? 'Hasil: Lulus & Siap Diarahkan ke Pembiayaan Perbankan (Graduation)'
                          : `Hasil (${metCount}/4 terpenuhi): Pembinaan Lanjutan / Repeat Financing PUMK`}
                      </span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSubmitFinalAssessment}
                        className={`px-4 py-2 rounded-lg text-white font-semibold cursor-pointer disabled:opacity-50 ${
                          allFourMet
                            ? 'bg-[#072924] hover:bg-[#0B3B33]'
                            : 'bg-[#0B1F33] hover:bg-[#132F4C]'
                        }`}
                      >
                        Tetapkan Hasil Penilaian Final
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-slate-500">
                    Menunggu Penilaian Final kelanjutan usaha dari Analis PUMK atau Komite.
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Sisi Kanan: Riwayat Workflow PUMK */}
        <aside className="lg:w-[320px] xl:w-[340px] flex-shrink-0 min-h-0 overflow-y-auto p-5 lg:border-l lg:border-slate-200 bg-[#FAFAF8]/60 space-y-3 text-xs">
          <div className="font-bold text-sm text-slate-950">Riwayat Workflow PUMK</div>
          {activeCase.history.length === 0 ? (
            <div className="text-slate-500">Belum ada catatan aktivitas.</div>
          ) : (
            <div className="space-y-2.5">
              {activeCase.history.map((item) => {
                const toneMap = {
                  emerald: 'border-emerald-200 bg-emerald-50/80',
                  amber: 'border-amber-200 bg-amber-50/80',
                  rose: 'border-rose-200 bg-rose-50/80',
                  sky: 'border-sky-200 bg-sky-50/80',
                  slate: 'border-slate-200 bg-white'
                };
                return (
                  <div key={item.id} className={`rounded-lg border p-3 space-y-1 ${toneMap[item.tone]}`}>
                    <div className="font-semibold text-slate-900">
                      {item.action}
                    </div>
                    <div className="text-slate-700 font-medium">
                      {item.actorName} ({item.actorRole})
                    </div>
                    <div className="text-slate-500 font-mono">{item.timestamp}</div>
                    {item.note && (
                      <p className="text-slate-700 pt-1 border-t border-slate-200/70">{item.note}</p>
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

  // ==================== MODAL BUAT PENGAJUAN BARU ====================

  const renderNewCaseModal = () => (
    <PlanningFormModal
      open={showNewModal}
      title="Registrasi Pengajuan Pendanaan PUMK Baru"
      maxWidthClass="max-w-3xl"
      onClose={() => setShowNewModal(false)}
      headerExtra={
        <button
          type="button"
          onClick={handleFillDummyNewCase}
          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#072924]" />
          <span>Dummy Pengajuan</span>
        </button>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
        <div>
          <label className="block font-medium text-slate-800 mb-1">Nama Pemohon / Kelompok *</label>
          <input
            type="text"
            value={newApplicantName}
            onChange={(e) => setNewApplicantName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-800 mb-1">Bentuk Pemohon</label>
          <select
            value={newApplicantForm}
            onChange={(e) => setNewApplicantForm(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
          >
            <option value="Pelaku UMKM">Pelaku UMKM</option>
            <option value="Kelompok Masyarakat">Kelompok Masyarakat</option>
            <option value="Lembaga / Koperasi">Lembaga / Koperasi</option>
            <option value="Perorangan">Perorangan</option>
          </select>
        </div>
        <div>
          <label className="block font-medium text-slate-800 mb-1">Nama Usaha *</label>
          <input
            type="text"
            value={newBusinessName}
            onChange={(e) => setNewBusinessName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-800 mb-1">Wilayah Operasi</label>
          <select
            value={newRegion}
            onChange={(e) => setNewRegion(e.target.value)}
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
          <label className="block font-medium text-slate-800 mb-1">Nama Wakil / Pemilik</label>
          <input
            type="text"
            value={newRepName}
            onChange={(e) => setNewRepName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-800 mb-1">No NIB / Legalitas</label>
          <input
            type="text"
            value={newLegalNo}
            onChange={(e) => setNewLegalNo(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-800 mb-1">Plafon Diajukan</label>
          <RupiahInput
            value={newRequestedAmount}
            onValueChange={setNewRequestedAmount}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-800 mb-1">Tenor (Bulan)</label>
          <input
            type="number"
            value={newTenorMonths}
            onChange={(e) => setNewTenorMonths(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-800 mb-1">Omzet / Bulan</label>
          <RupiahInput
            value={newMonthlyRevenue}
            onValueChange={setNewMonthlyRevenue}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-800 mb-1">Biaya Operasional / Bulan</label>
          <RupiahInput
            value={newMonthlyCost}
            onValueChange={setNewMonthlyCost}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block font-medium text-slate-800 mb-1">Tujuan Penggunaan Dana</label>
          <textarea
            rows={2}
            value={newPurpose}
            onChange={(e) => setNewPurpose(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
        <button
          type="button"
          onClick={() => setShowNewModal(false)}
          className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium cursor-pointer"
        >
          Batal
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={handleCreateNewCase}
          className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer disabled:opacity-50"
        >
          Simpan Pengajuan PUMK
        </button>
      </div>
    </PlanningFormModal>
  );

  // ==================== HEADER & KONTEN PER SUBMODUL ====================

  const commonToolbar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {submoduleId === 'pengajuan' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="Semua">Semua Status</option>
            <option value="Pengajuan Masuk">Pengajuan Masuk</option>
            <option value="Perlu Dilengkapi">Perlu Dilengkapi</option>
            <option value="Analisis 5C">Analisis 5C</option>
            <option value="Survei Lapangan">Survei Lapangan</option>
            <option value="Rekomendasi PUMK">Rekomendasi PUMK</option>
            <option value="Komite Pendanaan">Komite Pendanaan</option>
            <option value="Ditolak — Pembinaan">Ditolak — Pembinaan</option>
            <option value="Akad & Pencairan">Akad & Pencairan</option>
            <option value="Aktif — Pembayaran Angsuran">Aktif — Pembayaran Angsuran</option>
          </select>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari no reg, usaha, wilayah, VA..."
            className="pl-9 pr-3.5 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          />
        </div>
        <button
          type="button"
          onClick={loadData}
          className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
        {(isVerifikatorPumk || isAnalisPumk) && submoduleId === 'pengajuan' && (
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Pengajuan PUMK</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <StatStrip
        stats={[
          {
            label: 'Pemeriksaan Awal (Admin PUMK)',
            value: String(summaryStats.waitingAdmin),
            note: 'Menunggu cek administrasi & berkas'
          },
          {
            label: 'Analisis 5C, Survei & Komite',
            value: String(summaryStats.inEvaluation),
            note: 'Penilaian Analis PUMK, Lapangan & Komite'
          },
          {
            label: 'Pinjaman VA Aktif',
            value: String(summaryStats.activeLoansCount),
            note: `Baki debet: ${formatRupiahCompact(summaryStats.totalBakiDebet)}`
          },
          {
            label: 'Perhatian Kolektibilitas',
            value: String(summaryStats.bermasalah),
            note: 'Early warning, collection & restrukturisasi'
          }
        ]}
      />

      {feedback && !activeCase && (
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

      {commonToolbar}

      {actionableCasesForRole.length > 0 &&
        (submoduleId === 'pengajuan' || submoduleId === 'data-mitra') && (
          <div className="rounded-xl border border-amber-300 bg-amber-50/80 px-4 py-3 text-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-amber-950 flex items-center gap-2">
                <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-amber-500 text-slate-950 text-xs font-bold">
                  {actionableCasesForRole.length}
                </span>
                <span>Permohonan Menunggu Tindakan Anda ({userRole})</span>
              </div>
              <span className="text-xs text-amber-900">
                Klik tombol di kanan untuk langsung membuka &amp; memproses permohonan.
              </span>
            </div>
            <div className="space-y-1.5">
              {actionableCasesForRole.map((c) => {
                const hint = getCaseActionHint(c);
                return (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-amber-200 px-3 py-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-slate-900">{c.regNo}</span>
                      <span className="font-semibold text-slate-950">
                        {c.businessProfile.businessName}
                      </span>
                      <StatusBadge value={c.status} />
                      {hint && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold">
                          {hint}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openDetail(c)}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer"
                    >
                      Tindak Sekarang →
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

      {/* SUBMODUL 1: PENGAJUAN */}
      {submoduleId === 'pengajuan' && (
        <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">No Reg</th>
                  <th className="py-3 px-4 font-semibold">Usaha & Pemohon</th>
                  <th className="py-3 px-4 font-semibold text-right">Plafon & Tenor</th>
                  <th className="py-3 px-4 font-semibold text-center">Berkas</th>
                  <th className="py-3 px-4 font-semibold">Status & Tahap</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pengajuanCases.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Belum ada pengajuan PUMK yang sesuai.
                    </td>
                  </tr>
                ) : (
                  pengajuanCases.map((c) => {
                    const completeDocs = c.documents.filter((d) => d.status === 'Sesuai').length;
                    const actionHint = getCaseActionHint(c);
                    const actionable = Boolean(actionHint);
                    return (
                      <tr
                        key={c.id}
                        className={actionable ? 'bg-amber-50/50 hover:bg-amber-50/80' : 'hover:bg-slate-50/70'}
                      >
                        <td className="py-3.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                          {c.regNo}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-950">
                            {c.businessProfile.businessName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {c.applicantName} · {c.businessProfile.region}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-slate-950">
                            {formatRupiahFull(c.fundingRequest.requestedAmount)}
                          </div>
                          <div className="text-xs text-slate-500">
                            Tenor {c.fundingRequest.tenorMonths} bulan
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center text-xs font-medium text-slate-700 whitespace-nowrap">
                          {completeDocs}/{c.documents.length} Sesuai
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge value={c.status} />
                            {actionHint && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold">
                                {actionHint}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openDetail(c)}
                            className={`px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                              actionable
                                ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                                : 'bg-[#0B1F33] hover:bg-[#132F4C] text-white'
                            }`}
                          >
                            {actionable ? 'Tindak Lanjut' : 'Detail'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBMODUL 2: ANALISIS 5C, SURVEI LAPANGAN & KOMITE */}
      {submoduleId === 'analisis-5c' && (
        <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Usaha & No Reg</th>
                  <th className="py-3 px-4 font-semibold text-center">Skor 5C & DSR</th>
                  <th className="py-3 px-4 font-semibold">Survei Lapangan (Geotag)</th>
                  <th className="py-3 px-4 font-semibold text-right">Rekomendasi Plafon</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {analysisCases.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Belum ada pengajuan pada tahap Analisis 5C / Survei / Komite.
                    </td>
                  </tr>
                ) : (
                  analysisCases.map((c) => {
                    const actionable = isCaseActionable(c, 'analisis');
                    return (
                    <tr
                      key={c.id}
                      className={actionable ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50/70'}
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-mono text-xs text-slate-500">{c.regNo}</div>
                        <div className="font-semibold text-slate-950">
                          {c.businessProfile.businessName}
                        </div>
                        <div className="text-xs text-slate-500">{c.businessProfile.region}</div>
                      </td>
                      <td className="py-3.5 px-4 text-center tabular-nums">
                        {c.fiveC ? (
                          <div>
                            <div className="font-bold text-slate-950">{c.fiveC.creditScore} / 100</div>
                            <div className="text-xs text-slate-500">DSR {c.fiveC.dsrPct}%</div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">Belum dinilai</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {c.fieldSurvey ? (
                          <div>
                            <div className="font-semibold text-emerald-800">
                              {c.fieldSurvey.baSurveyNo} · {c.fieldSurvey.recommendation}
                            </div>
                            <div className="text-slate-500 font-mono">
                              {c.fieldSurvey.geotagLat}, {c.fieldSurvey.geotagLng}
                            </div>
                          </div>
                        ) : (
                          <span className="text-amber-700 font-medium">
                            {c.status === 'Survei Lapangan' ? 'Antrean PWA Petugas Lapangan' : 'Menunggu 5C'}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-950">
                          {formatRupiahFull(
                            c.pumkRecommendation?.recommendedPlafon ||
                              c.fiveC?.preliminaryPlafon ||
                              c.fundingRequest.requestedAmount
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {c.pumkRecommendation?.recommendedTenorMonths || c.fundingRequest.tenorMonths} bln
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge value={c.status} />
                          {actionable && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold">
                              Perlu Tindak Lanjut
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openDetail(c)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBMODUL 3: PINJAMAN (AKAD, VA, ANGSURAN & KOLEKTIBILITAS) */}
      {submoduleId === 'pinjaman' && (
        <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Akad & Nomor VA</th>
                  <th className="py-3 px-4 font-semibold">Mitra Usaha</th>
                  <th className="py-3 px-4 font-semibold text-right">Plafon Cair & Baki Debet</th>
                  <th className="py-3 px-4 font-semibold text-center">Progres Angsuran</th>
                  <th className="py-3 px-4 font-semibold">Kolektibilitas & Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loanCases.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Belum ada pinjaman PUMK pada tahap Akad atau Angsuran.
                    </td>
                  </tr>
                ) : (
                  loanCases.map((c) => {
                    const health = evaluatePumkLoanHealth(c);
                    const paid = health.installments.filter((i) => i.effectiveStatus === 'Lunas').length;
                    const rem = calculateRemainingBalance(c);
                    const actionable = isCaseActionable(c, 'pinjaman');
                    return (
                      <tr
                        key={c.id}
                        className={actionable ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50/70'}
                      >
                        <td className="py-3.5 px-4 font-mono text-xs whitespace-nowrap">
                          <div className="font-bold text-slate-900">
                            {c.contract?.contractNo || 'Menunggu Penerbitan Akad'}
                          </div>
                          <div className="text-sky-800">
                            {c.contract?.vaNumber ? `VA: ${c.contract.vaNumber}` : c.regNo}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-950">
                            {c.businessProfile.businessName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {c.applicantName} · Tier: {c.partnerTier}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-slate-950">
                            {formatRupiahFull(
                              c.contract?.principalAmount || c.committeeDecision?.approvedPlafon || 0
                            )}
                          </div>
                          <div className="text-xs text-slate-500">
                            Sisa Baki: <strong>{formatRupiahFull(rem)}</strong>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center text-xs font-semibold tabular-nums whitespace-nowrap">
                          {c.installments.length > 0
                            ? `${paid}/${c.installments.length} Lunas`
                            : 'Menunggu Pencairan'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-col gap-1 items-start">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge value={health.collectibility} />
                              {actionable && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold">
                                  Perlu Tindak Lanjut
                                </span>
                              )}
                            </div>
                            <StatusBadge value={c.status} />
                            {health.maxDpd > 0 ? (
                              <span className="text-[11px] font-mono text-rose-700 font-semibold">
                                Maks. DPD {health.maxDpd} hari
                              </span>
                            ) : health.upcomingDueCount > 0 ? (
                              <span className="text-[11px] text-amber-700 font-medium">
                                Early Warning: {health.upcomingDueCount} jatuh tempo
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openDetail(c)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                          >
                            Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBMODUL 4: DATA MITRA (UNIK PER MITRA BINAAN) */}
      {submoduleId === 'data-mitra' && (
        <div className="space-y-4">
          {/* 3 Kelompok Kolektibilitas Mitra Otomatis */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-950 text-sm">Kelompok Lancar</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-emerald-900 tabular-nums">
                    {partnerGroupCounts.groups.Lancar} mitra
                  </span>
                  <StatusBadge value="Lancar" />
                </div>
              </div>
              <p className="text-xs text-slate-700">
                Mitra tidak memiliki tunggakan angsuran yang melewati batas keterlambatan.
              </p>
              <div className="text-xs text-emerald-900 font-medium">
                Tindak lanjut: pembinaan, akses pasar, dan tiering.
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-950 text-sm">Kelompok Perhatian</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-amber-900 tabular-nums">
                    {partnerGroupCounts.groups['Perlu Perhatian']} mitra
                  </span>
                  <StatusBadge value="Perlu Perhatian" />
                </div>
              </div>
              <p className="text-xs text-slate-700">
                Mitra mulai mengalami keterlambatan pembayaran (Terlambat / Dalam Perhatian Khusus).
              </p>
              <div className="text-xs text-amber-900 font-medium">
                Tindak lanjut: pengingat, konfirmasi, dan monitoring.
              </div>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-950 text-sm">Kelompok Bermasalah</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-rose-900 tabular-nums">
                    {partnerGroupCounts.groups.Bermasalah} mitra
                  </span>
                  <StatusBadge value="Bermasalah" />
                </div>
              </div>
              <p className="text-xs text-slate-700">
                Mitra memiliki tunggakan yang masuk kategori kurang lancar, diragukan, atau macet.
              </p>
              <div className="text-xs text-rose-900 font-medium">
                Tindak lanjut: collection, kunjungan lapangan, dan evaluasi restrukturisasi.
              </div>
            </div>
          </div>

          {/* Filter Kategori Kolektibilitas Mitra */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'Semua' as const, label: 'Semua Mitra', count: groupedPartners.length },
                ...COLLECTIBILITY_OPTIONS.map((cat) => ({
                  key: cat,
                  label: cat,
                  count: partnerGroupCounts.categories[cat]
                }))
              ]
            ).map((f) => {
              const active = partnerCollectibilityFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setPartnerCollectibilityFilter(f.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label} ({f.count})
                </button>
              );
            })}
          </div>

          <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Mitra Binaan</th>
                  <th className="py-3 px-4 font-semibold">Legalitas &amp; Wilayah</th>
                  <th className="py-3 px-4 font-semibold">Pengajuan &amp; Pinjaman</th>
                  <th className="py-3 px-4 font-semibold">Tier &amp; Kolektibilitas</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPartners.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Belum ada data mitra binaan PUMK.
                    </td>
                  </tr>
                ) : (
                  filteredPartners.map((partner) => {
                    const c = partner.latestCase;
                    const partnerHints = partner.cases
                      .map((item) => getCaseActionHint(item))
                      .filter((h): h is string => Boolean(h));
                    return (
                      <tr
                        key={partner.partnerKey}
                        className={
                          partnerHints.length > 0
                            ? 'bg-amber-50/40 hover:bg-amber-50/70'
                            : 'hover:bg-slate-50/70'
                        }
                      >
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-950">
                            {c.businessProfile.businessName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {c.identity.representativeName} · {c.identity.applicantForm} ·{' '}
                            {c.businessProfile.sector}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <div className="font-mono font-semibold text-slate-800">
                            {c.businessProfile.legalityNo}
                          </div>
                          <div className="text-slate-500">{c.businessProfile.region}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs tabular-nums">
                          <div className="font-semibold text-slate-900">
                            {partner.cases.length} Pengajuan PUMK
                          </div>
                          <div className="text-slate-500">
                            {partner.activeLoansCount > 0
                              ? `${partner.activeLoansCount} pinjaman aktif · Baki ${formatRupiahFull(
                                  partner.totalRemainingBalance
                                )}`
                              : `Terakhir: ${c.status}`}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-wrap gap-1.5 items-center">
                            <StatusBadge value={partner.highestTier} />
                            <StatusBadge value={partner.worstCollectibility} />
                            {partner.group !== 'Lancar' && <StatusBadge value={partner.group} />}
                            {partnerHints[0] && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold">
                                {partnerHints[0]}
                              </span>
                            )}
                          </div>
                          {partner.worstDpd > 0 && (
                            <div className="mt-1 text-xs font-mono font-semibold text-rose-700">
                              Maks. DPD {partner.worstDpd} hari
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedPartnerKey(partner.partnerKey)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                          >
                            Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      )}

      {/* MODAL PROFIL LENGKAP DATA MITRA BINAAN */}
      {activePartner && (() => {
        const p = activePartner.latestCase;
        const allCoaching = activePartner.cases.flatMap((c) => c.coachingLogs || []);
        return (
          <PlanningFormModal
            open={true}
            title={`Profil Data Mitra · ${p.businessProfile.businessName}`}
            maxWidthClass="max-w-[95vw] xl:max-w-[1440px] h-[90vh]"
            onClose={() => setSelectedPartnerKey(null)}
            headerExtra={
              <div className="flex flex-wrap gap-1.5 items-center">
                <StatusBadge value={activePartner.highestTier} />
                <StatusBadge value={activePartner.worstCollectibility} />
                {activePartner.group !== 'Lancar' && <StatusBadge value={activePartner.group} />}
                {activePartner.worstDpd > 0 && (
                  <span className="text-xs font-mono font-semibold text-rose-700">
                    Maks. DPD {activePartner.worstDpd} hari
                  </span>
                )}
              </div>
            }
          >
            <div className="space-y-5 text-sm">
              {/* 4 Kartu Ringkasan Portofolio Mitra */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <div className="text-xs font-medium text-slate-500">Total Pengajuan PUMK</div>
                  <div className="mt-0.5 text-lg font-bold text-slate-950 tabular-nums">
                    {activePartner.cases.length} pengajuan
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500">Pinjaman VA Aktif</div>
                  <div className="mt-0.5 text-lg font-bold text-slate-950 tabular-nums">
                    {activePartner.activeLoansCount} pinjaman
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500">Total Plafon Disetujui</div>
                  <div className="mt-0.5 text-lg font-bold text-emerald-700 tabular-nums">
                    {formatRupiahFull(activePartner.totalPlafonApproved)}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500">Total Sisa Baki Debet</div>
                  <div className="mt-0.5 text-lg font-bold text-slate-950 tabular-nums">
                    {formatRupiahFull(activePartner.totalRemainingBalance)}
                  </div>
                </div>
              </div>

              {/* Profil Lengkap Mitra & Usaha */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                    1. Identitas &amp; Kontak Mitra
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3">
                    <div>
                      <div className="text-xs font-medium text-slate-500">Nama Pemohon / Lembaga</div>
                      <div className="mt-0.5 font-semibold text-slate-950">{p.identity.applicantName}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Bentuk Mitra</div>
                      <div className="mt-0.5 font-medium text-slate-900">{p.identity.applicantForm}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Pemilik / Wakil Pengurus</div>
                      <div className="mt-0.5 font-medium text-slate-900">{p.identity.representativeName}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">NIK Wakil</div>
                      <div className="mt-0.5 font-mono font-medium text-slate-900">{p.identity.representativeIdNo}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Telepon</div>
                      <div className="mt-0.5 font-medium text-slate-900">{p.identity.phone}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Email</div>
                      <div className="mt-0.5 font-medium text-slate-900 break-all">{p.identity.email}</div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">Dasar Kewenangan</div>
                      <div className="mt-0.5 text-slate-900">{p.identity.authorityBasis}</div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">Alamat Domisili</div>
                      <div className="mt-0.5 text-slate-900 leading-relaxed">{p.identity.address}</div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                    2. Profil &amp; Legalitas Usaha
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3">
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">Nama Usaha</div>
                      <div className="mt-0.5 font-semibold text-slate-950">{p.businessProfile.businessName}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Bidang / Sektor Usaha</div>
                      <div className="mt-0.5 font-medium text-slate-900">{p.businessProfile.sector}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Lama Beroperasi</div>
                      <div className="mt-0.5 font-medium text-slate-900">{p.businessProfile.operatingDuration}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Bentuk Legalitas</div>
                      <div className="mt-0.5 font-medium text-slate-900">{p.businessProfile.legalForm}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">No. NIB / Legalitas</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-950">{p.businessProfile.legalityNo}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Masa Berlaku Legalitas</div>
                      <div className="mt-0.5 font-mono text-slate-900">{p.businessProfile.legalityExpiry || '-'}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Wilayah Operasi</div>
                      <div className="mt-0.5 font-medium text-slate-900">{p.businessProfile.region}</div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">Alamat Lokasi Usaha</div>
                      <div className="mt-0.5 text-slate-900 leading-relaxed">{p.businessProfile.businessAddress}</div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                    3. Kondisi &amp; Kapasitas Usaha
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3">
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">Produk / Jasa Utama</div>
                      <div className="mt-0.5 font-semibold text-slate-950 leading-relaxed">{p.businessCondition.productsServices}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Kapasitas Produksi / Volume</div>
                      <div className="mt-0.5 text-slate-900">{p.businessCondition.capacityVolume}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Jumlah Pekerja / Anggota</div>
                      <div className="mt-0.5 font-semibold text-slate-900">{p.businessCondition.workerCount} orang</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Omzet Bulanan</div>
                      <div className="mt-0.5 font-bold text-slate-950 tabular-nums">
                        {formatRupiahFull(p.businessCondition.monthlyRevenue)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Biaya Operasional Bulanan</div>
                      <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                        {formatRupiahFull(p.businessCondition.monthlyCost)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Estimasi Laba Bersih / Bln</div>
                      <div className="mt-0.5 font-bold text-emerald-700 tabular-nums">
                        {formatRupiahFull(
                          Math.max(
                            0,
                            p.businessCondition.monthlyRevenue - p.businessCondition.monthlyCost
                          )
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Pembiayaan Lain Berjalan</div>
                      <div className="mt-0.5 text-slate-900">{p.businessCondition.otherFinancing}</div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">Saluran Penjualan &amp; Pelanggan</div>
                      <div className="mt-0.5 text-slate-900 leading-relaxed">{p.businessCondition.salesChannelCustomers}</div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="text-base font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                    4. Rekening Bank &amp; Pembinaan Mitra
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3">
                    <div>
                      <div className="text-xs font-medium text-slate-500">Nama Bank</div>
                      <div className="mt-0.5 font-semibold text-slate-950">{p.fundingRequest.bankName}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Nomor Rekening</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-950">{p.fundingRequest.bankAccount}</div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-xs font-medium text-slate-500">Atas Nama Rekening</div>
                      <div className="mt-0.5 font-medium text-slate-900">{p.fundingRequest.bankAccountHolder}</div>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <div className="text-xs font-medium text-slate-500">
                      Catatan Pembinaan, Akses Pasar &amp; Tiering ({allCoaching.length})
                    </div>
                    {allCoaching.length === 0 ? (
                      <div className="text-xs text-slate-500">Belum ada catatan pembinaan khusus.</div>
                    ) : (
                      <div className="space-y-1.5 max-h-32 overflow-y-auto">
                        {allCoaching.map((log) => (
                          <div key={log.id} className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                            <div className="font-semibold text-slate-900">
                              {log.category} · {log.date} · {log.actorName}
                            </div>
                            <div className="text-slate-700">{log.note}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 5. Daftar Pengajuan & Pinjaman PUMK Milik Mitra */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="text-base font-bold text-slate-950">
                    Riwayat Pengajuan &amp; Pinjaman PUMK Mitra ({activePartner.cases.length})
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="py-2.5 px-4 font-semibold">No. Reg &amp; Tanggal</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Plafon &amp; Tenor</th>
                        <th className="py-2.5 px-4 font-semibold">Akad / Virtual Account</th>
                        <th className="py-2.5 px-4 font-semibold">Status</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activePartner.cases.map((c) => {
                        const itemHealth = evaluatePumkLoanHealth(c);
                        const actionHint = getCaseActionHint(c);
                        return (
                          <tr
                            key={c.id}
                            className={
                              actionHint
                                ? 'bg-amber-50/40 hover:bg-amber-50/70'
                                : 'hover:bg-slate-50/70'
                            }
                          >
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-mono font-semibold text-slate-900">{c.regNo}</div>
                              <div className="text-xs text-slate-500">{c.createdAt}</div>
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                              <div className="font-semibold text-slate-950">
                                {formatRupiahFull(
                                  c.contract?.principalAmount ||
                                    c.committeeDecision?.approvedPlafon ||
                                    c.fundingRequest.requestedAmount
                                )}
                              </div>
                              <div className="text-xs text-slate-500">
                                {c.contract?.tenorMonths || c.fundingRequest.tenorMonths} bulan
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                              {c.contract ? `${c.contract.contractNo} · VA ${c.contract.vaNumber}` : '-'}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <StatusBadge value={c.status} />
                                {c.stage >= 5 && <StatusBadge value={itemHealth.collectibility} />}
                                {actionHint && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold">
                                    {actionHint}
                                  </span>
                                )}
                              </div>
                              {itemHealth.maxDpd > 0 && (
                                <div className="mt-1 text-xs font-mono font-semibold text-rose-700">
                                  DPD {itemHealth.maxDpd} hari
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPartnerKey(null);
                                  openDetail(c);
                                }}
                                className="px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
                              >
                                Lihat Pengajuan
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </PlanningFormModal>
        );
      })()}

      {renderCaseDetailModal()}
      {renderNewCaseModal()}
    </div>
  );
};
