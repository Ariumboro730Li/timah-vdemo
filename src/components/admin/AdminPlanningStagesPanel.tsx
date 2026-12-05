import React, { useEffect, useState } from 'react';
import { ArrowRight, Eye, Plus, RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import { OPERATIONAL_REGIONS } from '../../lib/auth';
import { fetchPpmFlow, savePpmFlow } from '../../lib/ppmApi';
import {
  PpmFlowSnapshot,
  PpmKpiItem,
  PpmRkapItem,
  PpmRoadmapItem,
  PpmSocialMappingItem
} from '../../types/ppm';
import { formatRupiahFull, StatStrip, StatusBadge } from './AdminPrimitives';
import { IntegerInput, parseIntegerInput, parseRupiahInput, RupiahInput } from '../RupiahInput';

export type PlanningSubmoduleId = 'roadmap' | 'social-mapping' | 'program';

interface AdminPlanningStagesPanelProps {
  submoduleId: Exclude<PlanningSubmoduleId, 'program'>;
  approverName: string;
  userRole: string;
  onNavigateSubmodule: (sub: PlanningSubmoduleId) => void;
}

const PILAR_OPTIONS = [
  'Ekonomi & Kemandirian',
  'Pendidikan & Vokasi',
  'Kesehatan Masyarakat',
  'Lingkungan & Pesisir',
  'Infrastruktur Sosial'
];

const SDGS_LIST = [
  'SDG 1: Tanpa Kemiskinan',
  'SDG 2: Tanpa Kelaparan',
  'SDG 3: Kehidupan Sehat',
  'SDG 4: Pendidikan Berkualitas',
  'SDG 6: Air Bersih & Sanitasi',
  'SDG 8: Pekerjaan Layak & Ekonomi',
  'SDG 12: Konsumsi & Produksi Bertanggung Jawab',
  'SDG 14: Ekosistem Lautan',
  'SDG 15: Ekosistem Daratan',
  'SDG 17: Kemitraan Tujuan'
];

const UNIT_BIDANG_OPTIONS = [
  'Bidang Perencanaan & Evaluasi TJSL',
  'Bidang Implementasi PPM & Sosial',
  'Bidang Pemberdayaan Ekonomi & PUMK',
  'Bidang Lingkungan & Reklamasi Sosial'
];

const REGION_DISTRICTS: Record<string, string[]> = {
  'Kota Pangkalpinang': ['Kecamatan Rangkui', 'Kecamatan Bukit Intan', 'Kecamatan Pangkalbalam'],
  'Kabupaten Bangka': ['Kecamatan Belinyu', 'Kecamatan Sungailiat', 'Kecamatan Merawang'],
  'Kabupaten Bangka Barat': ['Kecamatan Mentok', 'Kecamatan Jebus', 'Kecamatan Parittiga'],
  'Kabupaten Bangka Tengah': ['Kecamatan Koba', 'Kecamatan Pangkalan Baru', 'Kecamatan Sungaiselan'],
  'Kabupaten Bangka Selatan': ['Kecamatan Toboali', 'Kecamatan Lepar', 'Kecamatan Payung'],
  'Kabupaten Belitung': ['Kecamatan Tanjungpandan', 'Kecamatan Sijuk', 'Kecamatan Membalong'],
  'Kabupaten Belitung Timur': ['Kecamatan Manggar', 'Kecamatan Gantung', 'Kecamatan Kelapa Kampit'],
  'Kabupaten Karimun (Kepulauan Riau)': ['Kecamatan Kundur', 'Kecamatan Karimun', 'Kecamatan Meral']
};

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export const PlanningFormModal: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  headerExtra?: React.ReactNode;
  stickySubheader?: React.ReactNode;
  maxWidthClass?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}> = ({
  open,
  title,
  onClose,
  headerExtra,
  stickySubheader,
  maxWidthClass = 'max-w-3xl',
  bodyClassName = 'p-6 overflow-y-auto flex-1 space-y-4 text-sm',
  children
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`bg-white border border-slate-200 rounded-2xl shadow-2xl w-full ${maxWidthClass} max-h-[92vh] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-slate-200 bg-white flex-shrink-0">
          <h2 className="text-lg font-bold text-slate-950">{title}</h2>
          <div className="flex items-center gap-2">
            {headerExtra}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        {stickySubheader && (
          <div className="px-6 py-4 border-b border-slate-200 bg-white flex-shrink-0 space-y-3 text-sm">
            {stickySubheader}
          </div>
        )}
        <div className={bodyClassName}>{children}</div>
      </div>
    </div>
  );
};

export const PlanningFlowStepper: React.FC<{
  activeSubmodule: PlanningSubmoduleId;
  counts: {
    roadmaps: number;
    socialMappings: number;
    programs: number;
    rkapItems?: number;
    kpiItems?: number;
  };
  onNavigate: (sub: PlanningSubmoduleId) => void;
}> = ({ activeSubmodule, counts, onNavigate }) => {
  const steps: { id: PlanningSubmoduleId; label: string; count: number }[] = [
    { id: 'roadmap', label: 'Roadmap', count: counts.roadmaps },
    { id: 'social-mapping', label: 'Social Mapping', count: counts.socialMappings },
    { id: 'program', label: 'Program (ToC, KPI & RKAP)', count: counts.programs }
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold text-slate-500 mr-1">Alur Perencanaan:</span>
      {steps.map((step, idx) => {
        const isActive = step.id === activeSubmodule;
        return (
          <React.Fragment key={step.id}>
            <button
              type="button"
              onClick={() => onNavigate(step.id)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#0B1F33] text-white'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <span>{step.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md font-semibold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                }`}
              >
                {step.count}
              </span>
            </button>
            {idx < steps.length - 1 && <ArrowRight className="w-4 h-4 text-slate-400 flex-shrink-0" />}
          </React.Fragment>
        );
      })}
    </div>
  );
};

export const AdminPlanningStagesPanel: React.FC<AdminPlanningStagesPanelProps> = ({
  submoduleId,
  approverName,
  userRole,
  onNavigateSubmodule
}) => {
  const roleLower = userRole.toLowerCase();
  const isSuperAdmin = roleLower.includes('super admin');
  const canPlan = isSuperAdmin || roleLower.includes('perencanaan');
  const canApproveRkap =
    isSuperAdmin || roleLower.includes('kepala divisi') || roleLower.includes('direksi');

  const [flow, setFlow] = useState<PpmFlowSnapshot>({
    version: 1,
    updatedAt: '',
    roadmaps: [],
    socialMappings: [],
    programs: [],
    rkapItems: [],
    kpiItems: [],
    cases: []
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [detailRoadmapId, setDetailRoadmapId] = useState<string | null>(null);
  const [detailSmId, setDetailSmId] = useState<string | null>(null);
  const [detailRkapId, setDetailRkapId] = useState<string | null>(null);
  const [detailKpiId, setDetailKpiId] = useState<string | null>(null);

  // Roadmap form
  const [rmTitle, setRmTitle] = useState('');
  const [rmPeriod, setRmPeriod] = useState('2026–2030');
  const [rmRjpp, setRmRjpp] = useState('');
  const [rmDirection, setRmDirection] = useState('');
  const [rmPilar, setRmPilar] = useState(PILAR_OPTIONS[0]);
  const [rmStakeholders, setRmStakeholders] = useState('');
  const [rmSdgs, setRmSdgs] = useState<string[]>(['SDG 8: Pekerjaan Layak & Ekonomi']);
  const [rmStatus, setRmStatus] = useState<'Draft' | 'Aktif' | 'Review'>('Aktif');

  // Social Mapping form
  const [smTitle, setSmTitle] = useState('');
  const [smRegion, setSmRegion] = useState<string>(OPERATIONAL_REGIONS[1]);
  const [smDistrict, setSmDistrict] = useState('');
  const [smRing, setSmRing] = useState<'Ring 1' | 'Ring 2' | 'Ring 3'>('Ring 1');
  const [smSource, setSmSource] = useState('BPS, DTSEN & Podes 2026');
  const [smSocioEco, setSmSocioEco] = useState('');
  const [smStakeholders, setSmStakeholders] = useState('');
  const [smNeeds, setSmNeeds] = useState('');
  const [smPriorityScore, setSmPriorityScore] = useState('85');
  const [smPilar, setSmPilar] = useState(PILAR_OPTIONS[0]);
  const [smRoadmapId, setSmRoadmapId] = useState('');

  // RKAP form
  const [rkProgramId, setRkProgramId] = useState('');
  const [rkYear, setRkYear] = useState('2026');
  const [rkVersion, setRkVersion] = useState('v1.0');
  const [rkUnit, setRkUnit] = useState(UNIT_BIDANG_OPTIONS[0]);
  const [rkQuarter, setRkQuarter] = useState('TW I – TW III');
  const [rkBudget, setRkBudget] = useState('');
  const [rkBreakdown, setRkBreakdown] = useState('');
  const [rkRevisionNote, setRkRevisionNote] = useState('');

  // KPI form
  const [kpiProgramId, setKpiProgramId] = useState('');
  const [kpiName, setKpiName] = useState('');
  const [kpiDefinition, setKpiDefinition] = useState('');
  const [kpiUnit, setKpiUnit] = useState('Orang');
  const [kpiBaseline, setKpiBaseline] = useState('');
  const [kpiTarget, setKpiTarget] = useState('');
  const [kpiPeriod, setKpiPeriod] = useState('Semester II 2026');
  const [kpiSource, setKpiSource] = useState('Laporan Progres Mitra & Verifikasi Petugas Lapangan');

  const roadmaps = flow.roadmaps || [];
  const socialMappings = flow.socialMappings || [];
  const programs = flow.programs || [];
  const rkapItems = flow.rkapItems || [];
  const kpiItems = flow.kpiItems || [];

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchPpmFlow();
      setFlow(data);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat data perencanaan.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    setShowForm(false);
    setDetailRoadmapId(null);
    setDetailSmId(null);
    setDetailRkapId(null);
    setDetailKpiId(null);
    setFeedback(null);
  }, [submoduleId]);

  const persistFlow = async (next: PpmFlowSnapshot, okText: string) => {
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await savePpmFlow(next);
      setFlow(saved);
      setFeedback({ type: 'ok', text: okText });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan perubahan.'
      });
    } finally {
      setSaving(false);
    }
  };

  // --- DUMMY GENERATORS (procedural, non-hardcoded) ---
  const fillDummyRoadmap = () => {
    const pilar = pickRandom(PILAR_OPTIONS);
    const themes = [
      'Kemandirian Ekonomi Pesisir & Pasca Tambang',
      'Transformasi Pendidikan Vokasi & Talenta Lokal',
      'Penguatan Ekosistem Kesehatan & Sanitasi Ring-1',
      'Rehabilitasi Mangrove & Ekonomi Biru Berkelanjutan',
      'Modernisasi Infrastruktur Sosial & Balai Produktif'
    ];
    const startYear = pickRandom([2026, 2027]);
    const sdg1 = pickRandom(SDGS_LIST);
    const sdg2 = pickRandom(SDGS_LIST.filter((s) => s !== sdg1));
    setRmTitle(`Roadmap ${pickRandom(themes)} ${startYear}–${startYear + 4}`);
    setRmPeriod(`${startYear}–${startYear + 4}`);
    setRmPilar(pilar);
    setRmRjpp(`Selaras dengan RJPP PT Timah Tbk Pilar ESG & Keberlanjutan Wilayah Operasi (${pilar}).`);
    setRmDirection(
      `Meningkatkan kemandirian sosial-ekonomi masyarakat Ring 1–3 melalui intervensi ${pilar.toLowerCase()} berbasis potensi lokal dan kolaborasi multipihak.`
    );
    setRmStakeholders('Pemerintah Daerah, Pemerintah Desa Ring-1, Koperasi/BUMDes, Pokdakan, Tokoh Masyarakat');
    setRmSdgs([sdg1, sdg2]);
    setRmStatus('Aktif');
  };

  const fillDummySocialMapping = () => {
    const selectedRoadmap =
      roadmaps.find((rm) => rm.id === smRoadmapId) ||
      (roadmaps.length > 0 ? pickRandom(roadmaps) : null);
    const region = pickRandom(OPERATIONAL_REGIONS.filter((r) => r !== 'Wilayah Operasi Lainnya'));
    const district = pickRandom(REGION_DISTRICTS[region] || ['Kecamatan Sekitar']);
    const pilar = selectedRoadmap?.priorityPilar || pickRandom(PILAR_OPTIONS);
    const score = Math.floor(Math.random() * 25) + 75;
    setSmTitle(`Pemetaan Kebutuhan ${pilar} — ${district}`);
    setSmRegion(region);
    setSmDistrict(district);
    setSmRing(pickRandom(['Ring 1', 'Ring 1', 'Ring 2']));
    setSmSource(
      pickRandom([
        'BPS, DTSEN & Podes 2026',
        'Survei Lapangan & Data Podes 2026',
        'Musrenbangdes & BPS 2026'
      ])
    );
    setSmSocioEco(
      selectedRoadmap
        ? `Pemetaan wilayah ${district} (${region}) mengacu pada ${selectedRoadmap.title}: masyarakat lokal membutuhkan penguatan kapasitas pada pilar ${pilar} dengan potensi sumber daya lokal yang belum tergarap optimal.`
        : `Mayoritas warga ${district} bermata pencaharian nelayan tradisional dan pekebun skala kecil; indeks kerentanan pendapatan sedang dengan potensi bahan baku lokal tinggi.`
    );
    setSmStakeholders(
      selectedRoadmap?.stakeholderPriorities
        ? `${selectedRoadmap.stakeholderPriorities} di ${district}`
        : `Camat ${district.replace('Kecamatan ', '')}, Kepala Desa, Ketua Pokdakan/KWT, Puskesmas & Karang Taruna`
    );
    setSmNeeds(
      selectedRoadmap
        ? `Sesuai arah strategis "${selectedRoadmap.title}", warga ${district} memerlukan program ${pilar.toLowerCase()} berupa pendampingan teknis, penguatan kelembagaan, dan sarana pendukung prioritas.`
        : `Dibutuhkan pendampingan teknis, penguatan kelembagaan kelompok usaha, serta sarana produksi/layanan dasar pada pilar ${pilar}.`
    );
    setSmPriorityScore(String(score));
    setSmPilar(pilar);
    if (selectedRoadmap) setSmRoadmapId(selectedRoadmap.id);
  };

  const fillDummyRkap = () => {
    const targetPrg =
      programs.find((p) => p.id === rkProgramId) ||
      (programs.length > 0 ? pickRandom(programs) : null);
    const budget = targetPrg?.budgetRkap || pickRandom([100, 150, 200, 250, 300]) * 1_000_000;
    if (targetPrg) setRkProgramId(targetPrg.id);
    setRkYear('2026');
    setRkVersion('v1.0');
    setRkUnit(pickRandom(UNIT_BIDANG_OPTIONS));
    setRkQuarter(pickRandom(['TW I – TW II', 'TW I – TW III', 'TW II – TW IV']));
    setRkBudget(String(budget));
    setRkBreakdown(
      targetPrg
        ? `Rincian anggaran untuk ${targetPrg.title} (${targetPrg.region}): 40% sarana/prasarana utama, 35% pelatihan & pendampingan teknis, 15% penguatan kelembagaan, 10% monitoring & evaluasi.`
        : '40% pengadaan sarana/prasarana utama, 35% pelatihan & pendampingan teknis lapangan, 15% penguatan kelembagaan/legalitas, 10% monitoring & evaluasi.'
    );
    setRkRevisionNote('Usulan awal konsolidasi RKAP tahunan.');
  };

  const fillDummyKpi = () => {
    const targetPrg =
      programs.find((p) => p.id === kpiProgramId) ||
      (programs.length > 0 ? pickRandom(programs) : null);
    if (targetPrg) setKpiProgramId(targetPrg.id);
    const templates = [
      {
        name: targetPrg
          ? `Peningkatan Kapasitas / Pendapatan Peserta ${targetPrg.pilar}`
          : 'Peningkatan Pendapatan Rata-rata Penerima Manfaat',
        def: 'Persentase kenaikan pendapatan atau kapasitas produktif anggota kelompok binaan dibanding kondisi baseline.',
        unit: '%',
        baseline: '0%',
        target: '+30%'
      },
      {
        name: 'Jumlah Penerima Manfaat Aktif Terlatih',
        def: 'Total warga sasaran yang menyelesaikan pendampingan dan aktif mengelola kegiatan program.',
        unit: 'Orang',
        baseline: '0 Orang',
        target: `${targetPrg?.targetBeneficiaries || 60} Orang`
      },
      {
        name: 'Unit Usaha / Sarana Produktif Beroperasi Mandiri',
        def: 'Jumlah unit usaha atau sarana sosial yang beroperasi aktif minimal 6 bulan pascaserah terima.',
        unit: 'Unit',
        baseline: '0 Unit',
        target: '2 Unit'
      }
    ];
    const tpl = pickRandom(templates);
    setKpiName(tpl.name);
    setKpiDefinition(tpl.def);
    setKpiUnit(tpl.unit);
    setKpiBaseline(tpl.baseline);
    setKpiTarget(tpl.target);
    setKpiPeriod(pickRandom(['Semester II 2026', 'TW IV 2026', 'Tahun Buku 2026']));
    setKpiSource('Laporan Progres Bulanan Mitra, Berita Acara Monitoring, & Evaluasi Akhir');
  };

  // --- SAVE HANDLERS ---
  const handleSaveRoadmap = async () => {
    if (!rmTitle.trim() || !rmDirection.trim()) {
      setFeedback({ type: 'err', text: 'Lengkapi judul roadmap dan arah strategis.' });
      return;
    }
    const seq = String(roadmaps.length + 1).padStart(2, '0');
    const item: PpmRoadmapItem = {
      id: `rm-${Date.now()}`,
      code: `RM-2026-${seq}`,
      title: rmTitle.trim(),
      period: rmPeriod.trim() || '2026–2030',
      rjppAlignment: rmRjpp.trim() || 'Selaras RJPP PT Timah Tbk',
      strategicDirection: rmDirection.trim(),
      priorityPilar: rmPilar,
      stakeholderPriorities: rmStakeholders.trim() || 'Pemerintah Daerah & Masyarakat Ring-1',
      sdgsTags: rmSdgs.length > 0 ? rmSdgs : ['SDG 8: Pekerjaan Layak & Ekonomi'],
      status: rmStatus,
      createdAt: new Date().toISOString().slice(0, 10),
      createdBy: approverName
    };
    await persistFlow(
      { ...flow, roadmaps: [item, ...roadmaps] },
      `Roadmap "${item.title}" berhasil ditambahkan.`
    );
    setShowForm(false);
    setRmTitle('');
    setRmDirection('');
  };

  const handleSaveSocialMapping = async () => {
    if (!smTitle.trim() || !smDistrict.trim() || !smNeeds.trim()) {
      setFeedback({
        type: 'err',
        text: 'Lengkapi nama social mapping, kecamatan/wilayah, dan hasil needs assessment.'
      });
      return;
    }
    const seq = String(socialMappings.length + 1).padStart(2, '0');
    const item: PpmSocialMappingItem = {
      id: `sm-${Date.now()}`,
      code: `SM-2026-${seq}`,
      title: smTitle.trim(),
      region: smRegion,
      district: smDistrict.trim(),
      ringCategory: smRing,
      dataSource: smSource.trim() || 'BPS / DTSEN / Podes',
      socioEcoSummary: smSocioEco.trim() || 'Data sosial-ekonomi wilayah operasi.',
      stakeholders: smStakeholders.trim() || 'Pemerintah Desa & Tokoh Masyarakat',
      needsAssessment: smNeeds.trim(),
      priorityScore: Math.min(100, Math.max(1, parseIntegerInput(smPriorityScore) || 80)),
      recommendedPilar: smPilar,
      roadmapId: smRoadmapId || undefined,
      createdAt: new Date().toISOString().slice(0, 10),
      createdBy: approverName
    };
    await persistFlow(
      { ...flow, socialMappings: [item, ...socialMappings] },
      `Social Mapping "${item.title}" berhasil disimpan.`
    );
    setShowForm(false);
    setSmTitle('');
    setSmDistrict('');
    setSmNeeds('');
  };

  const handleSaveRkap = async () => {
    const budgetNum = parseRupiahInput(rkBudget);
    if (!budgetNum || !rkBreakdown.trim()) {
      setFeedback({ type: 'err', text: 'Lengkapi alokasi anggaran dan rincian kegiatan RKAP.' });
      return;
    }
    const linkedPrg = programs.find((p) => p.id === rkProgramId) || null;
    const seq = String(rkapItems.length + 1).padStart(2, '0');
    const item: PpmRkapItem = {
      id: `rkap-${Date.now()}`,
      code: `RKAP-${rkYear}-${seq}`,
      fiscalYear: rkYear,
      versionNo: rkVersion.trim() || 'v1.0',
      programId: linkedPrg?.id || '',
      programTitle: linkedPrg?.title || 'Alokasi Program Umum TJSL',
      pilar: linkedPrg?.pilar || PILAR_OPTIONS[0],
      region: linkedPrg?.region || OPERATIONAL_REGIONS[1],
      unitBidang: rkUnit,
      quarterPlan: rkQuarter,
      allocatedBudget: budgetNum,
      activityBreakdown: rkBreakdown.trim(),
      revisionNote: rkRevisionNote.trim() || undefined,
      status: 'Draft',
      updatedAt: new Date().toISOString().slice(0, 10),
      updatedBy: approverName
    };

    // Sinkronkan total anggaran RKAP (jumlah seluruh item RKAP untuk program ini) ke Program terkait
    const nextRkapItems = [item, ...rkapItems];
    const nextPrograms = linkedPrg
      ? programs.map((p) =>
          p.id === linkedPrg.id
            ? {
                ...p,
                budgetRkap: nextRkapItems
                  .filter((r) => r.programId === linkedPrg.id)
                  .reduce((sum, r) => sum + (r.allocatedBudget || 0), 0)
              }
            : p
        )
      : programs;

    await persistFlow(
      { ...flow, programs: nextPrograms, rkapItems: nextRkapItems },
      `Usulan RKAP ${item.code} (${item.versionNo}) berhasil disimpan & disinkronkan ke Program.`
    );
    setShowForm(false);
    setRkBudget('');
    setRkBreakdown('');
  };

  const handleUpdateRkapStatus = async (
    item: PpmRkapItem,
    nextStatus: PpmRkapItem['status'],
    bumpVersion = false
  ) => {
    let nextVer = item.versionNo;
    if (bumpVersion) {
      const m = item.versionNo.match(/v(\d+)\.(\d+)/);
      nextVer = m ? `v${m[1]}.${Number(m[2]) + 1}` : `${item.versionNo}-rev`;
    }
    const nextList = rkapItems.map((r) =>
      r.id === item.id
        ? {
            ...r,
            status: nextStatus,
            versionNo: nextVer,
            updatedAt: new Date().toISOString().slice(0, 10),
            updatedBy: approverName
          }
        : r
    );
    await persistFlow(
      { ...flow, rkapItems: nextList },
      `Status RKAP ${item.code} (${nextVer}) diperbarui menjadi ${nextStatus}.`
    );
  };

  const handleSaveKpi = async () => {
    if (!kpiName.trim() || !kpiTarget.trim()) {
      setFeedback({ type: 'err', text: 'Lengkapi nama indikator KPI dan target capaian.' });
      return;
    }
    const linkedPrg = programs.find((p) => p.id === kpiProgramId) || null;
    const seq = String(kpiItems.length + 1).padStart(2, '0');
    const item: PpmKpiItem = {
      id: `kpi-${Date.now()}`,
      code: `KPI-2026-${seq}`,
      programId: linkedPrg?.id || '',
      programTitle: linkedPrg?.title || 'Indikator Lintas Program TJSL',
      indicatorName: kpiName.trim(),
      definition: kpiDefinition.trim() || 'Indikator keberhasilan pelaksanaan program.',
      unit: kpiUnit.trim() || 'Orang',
      baseline: kpiBaseline.trim() || '0',
      target: kpiTarget.trim(),
      period: kpiPeriod.trim() || 'Semester II 2026',
      dataSource: kpiSource.trim() || 'Laporan Mitra & Survei Lapangan',
      createdAt: new Date().toISOString().slice(0, 10),
      createdBy: approverName
    };

    // Sinkronkan ringkasan KPI ke Program terkait bila targetKpi masih kosong
    const nextPrograms =
      linkedPrg && !linkedPrg.targetKpi
        ? programs.map((p) =>
            p.id === linkedPrg.id ? { ...p, targetKpi: `${item.indicatorName}: ${item.target}` } : p
          )
        : programs;

    await persistFlow(
      { ...flow, programs: nextPrograms, kpiItems: [item, ...kpiItems] },
      `Indikator KPI "${item.indicatorName}" berhasil ditetapkan.`
    );
    setShowForm(false);
    setKpiName('');
    setKpiDefinition('');
    setKpiTarget('');
  };

  const handleDeleteItem = async (
    kind: 'roadmap' | 'social-mapping' | 'rkap' | 'kpi',
    id: string
  ) => {
    if (kind === 'roadmap') {
      await persistFlow(
        { ...flow, roadmaps: roadmaps.filter((x) => x.id !== id) },
        'Roadmap dihapus.'
      );
    } else if (kind === 'social-mapping') {
      await persistFlow(
        { ...flow, socialMappings: socialMappings.filter((x) => x.id !== id) },
        'Data Social Mapping dihapus.'
      );
    } else if (kind === 'rkap') {
      const removed = rkapItems.find((x) => x.id === id);
      const nextRkap = rkapItems.filter((x) => x.id !== id);
      const nextPrograms = removed?.programId
        ? programs.map((p) =>
            p.id === removed.programId
              ? {
                  ...p,
                  budgetRkap: nextRkap
                    .filter((r) => r.programId === removed.programId)
                    .reduce((sum, r) => sum + (r.allocatedBudget || 0), 0)
                }
              : p
          )
        : programs;
      await persistFlow(
        { ...flow, programs: nextPrograms, rkapItems: nextRkap },
        'Item RKAP dihapus.'
      );
    } else {
      await persistFlow(
        { ...flow, kpiItems: kpiItems.filter((x) => x.id !== id) },
        'Indikator KPI dihapus.'
      );
    }
  };

  const totalRkapBudget = rkapItems.reduce((acc, r) => acc + (r.allocatedBudget || 0), 0);

  return (
    <div className="space-y-6">
      <PlanningFlowStepper
        activeSubmodule={submoduleId}
        counts={{
          roadmaps: roadmaps.length,
          socialMappings: socialMappings.length,
          programs: programs.length,
          rkapItems: rkapItems.length,
          kpiItems: kpiItems.length
        }}
        onNavigate={onNavigateSubmodule}
      />

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* ==================== 1. ROADMAP ==================== */}
      {submoduleId === 'roadmap' && (
        <div className="space-y-5">
          <StatStrip
            stats={[
              { label: 'Total Roadmap', value: String(roadmaps.length) },
              {
                label: 'Roadmap Aktif',
                value: String(roadmaps.filter((r) => r.status === 'Aktif').length)
              },
              {
                label: 'Pilar Tercakup',
                value: String(new Set(roadmaps.map((r) => r.priorityPilar)).size)
              },
              {
                label: 'SDGs Terhubung',
                value: String(new Set(roadmaps.flatMap((r) => r.sdgsTags)).size)
              }
            ]}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {canPlan && (
                <button
                  type="button"
                  onClick={() => setShowForm((v) => !v)}
                  className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Roadmap</span>
                </button>
              )}
              <button
                type="button"
                onClick={loadData}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Muat Ulang</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSubmodule('social-mapping')}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Lanjut ke Social Mapping</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <PlanningFormModal
            open={showForm && canPlan}
            title="Tambah Roadmap TJSL"
            onClose={() => setShowForm(false)}
            headerExtra={
              <button
                type="button"
                onClick={fillDummyRoadmap}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#072924]" />
                <span>Dummy Roadmap</span>
              </button>
            }
          >

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-800 mb-1">Judul Roadmap *</label>
                  <input
                    type="text"
                    value={rmTitle}
                    onChange={(e) => setRmTitle(e.target.value)}
                    placeholder="Contoh: Roadmap Kemandirian Ekonomi Pesisir 2026–2030"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-800 mb-1">Periode</label>
                  <input
                    type="text"
                    value={rmPeriod}
                    onChange={(e) => setRmPeriod(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-800 mb-1">Pilar Prioritas</label>
                  <select
                    value={rmPilar}
                    onChange={(e) => setRmPilar(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base bg-white"
                  >
                    {PILAR_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-800 mb-1">
                    Keselarasan dengan RJPP
                  </label>
                  <input
                    type="text"
                    value={rmRjpp}
                    onChange={(e) => setRmRjpp(e.target.value)}
                    placeholder="Contoh: Pilar Keberlanjutan & Pemberdayaan Wilayah Operasi PT Timah Tbk"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-800 mb-1">Arah Strategis *</label>
                  <textarea
                    rows={2}
                    value={rmDirection}
                    onChange={(e) => setRmDirection(e.target.value)}
                    placeholder="Uraikan arah strategis jangka panjang TJSL."
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-800 mb-1">
                    Prioritas Pemangku Kepentingan
                  </label>
                  <input
                    type="text"
                    value={rmStakeholders}
                    onChange={(e) => setRmStakeholders(e.target.value)}
                    placeholder="Pemda, Desa Ring-1, Kelompok Nelayan, Koperasi, dll."
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-800 mb-1.5">Tagging SDGs</label>
                  <div className="flex flex-wrap gap-2">
                    {SDGS_LIST.map((sdg) => {
                      const active = rmSdgs.includes(sdg);
                      return (
                        <button
                          key={sdg}
                          type="button"
                          onClick={() =>
                            setRmSdgs((prev) =>
                              prev.includes(sdg) ? prev.filter((x) => x !== sdg) : [...prev, sdg]
                            )
                          }
                          className={`px-3 py-1.5 rounded-lg border text-sm font-medium cursor-pointer ${
                            active
                              ? 'bg-[#072924] text-white border-[#072924]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {sdg}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveRoadmap}
                  className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                >
                  Simpan Roadmap
                </button>
              </div>
          </PlanningFormModal>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-slate-500">Memuat data roadmap...</div>
            ) : roadmaps.length === 0 ? (
              <div className="p-10 text-center text-slate-600">
                Belum ada Roadmap TJSL. Klik <strong>Tambah Roadmap</strong> untuk memulai.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-[#FAFAF8] text-slate-600">
                      <th className="py-3 px-4 font-semibold">Kode & Periode</th>
                      <th className="py-3 px-4 font-semibold">Roadmap & Arah Strategis</th>
                      <th className="py-3 px-4 font-semibold">Pilar, SDGs & Social Mapping Terkait</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {roadmaps.map((rm) => {
                      const linkedSms = socialMappings.filter((sm) => sm.roadmapId === rm.id);
                      const linkedPrograms = programs.filter((p) => p.roadmapId === rm.id);
                      return (
                      <tr key={rm.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-mono font-semibold text-slate-800">{rm.code}</div>
                          <div className="text-slate-600 mt-0.5">{rm.period}</div>
                        </td>
                        <td className="py-3.5 px-4 align-top max-w-md">
                          <div className="font-semibold text-slate-950">{rm.title}</div>
                          <p className="text-slate-600 mt-1">{rm.strategicDirection}</p>
                          <div className="text-slate-500 mt-1">RJPP: {rm.rjppAlignment}</div>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-medium text-slate-900">{rm.priorityPilar}</div>
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {rm.sdgsTags.map((tag) => (
                              <span
                                key={tag}
                                className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium"
                              >
                                {tag.split(':')[0]}
                              </span>
                            ))}
                          </div>
                          <div className="mt-2 pt-2 border-t border-slate-100 text-slate-600 space-y-1">
                            <div>
                              <strong className="text-slate-800">
                                Social Mapping ({linkedSms.length}):
                              </strong>{' '}
                              {linkedSms.length > 0
                                ? linkedSms
                                    .map((s) => `${s.code} (${s.title || s.district})`)
                                    .join(', ')
                                : 'Belum ditautkan'}
                            </div>
                            {linkedPrograms.length > 0 && (
                              <div>
                                <strong className="text-slate-800">
                                  Program ({linkedPrograms.length}):
                                </strong>{' '}
                                {linkedPrograms.map((p) => p.code).join(', ')}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <StatusBadge value={rm.status} />
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailRoadmapId(rm.id)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                              <span>Detail</span>
                            </button>
                            {canPlan && (
                              <button
                                type="button"
                                onClick={() => handleDeleteItem('roadmap', rm.id)}
                                className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                title="Hapus"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== 2. SOCIAL MAPPING ==================== */}
      {submoduleId === 'social-mapping' && (
        <div className="space-y-5">
          <StatStrip
            stats={[
              { label: 'Wilayah Dipetakan', value: String(socialMappings.length) },
              {
                label: 'Prioritas Ring 1',
                value: String(socialMappings.filter((s) => s.ringCategory === 'Ring 1').length)
              },
              {
                label: 'Rata-rata Skor Prioritas',
                value:
                  socialMappings.length > 0
                    ? `${Math.round(
                        socialMappings.reduce((a, b) => a + b.priorityScore, 0) /
                          socialMappings.length
                      )} / 100`
                    : '-'
              },
              { label: 'Roadmap Terkait', value: String(roadmaps.length) }
            ]}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {canPlan && (
                <button
                  type="button"
                  onClick={() => setShowForm((v) => !v)}
                  className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Input Social Mapping</span>
                </button>
              )}
              <button
                type="button"
                onClick={loadData}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Muat Ulang</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSubmodule('program')}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Lanjut ke Desain Program</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <PlanningFormModal
            open={showForm && canPlan}
            title="Input Peta Kebutuhan Wilayah (Social Mapping)"
            onClose={() => setShowForm(false)}
            headerExtra={
              <button
                type="button"
                onClick={fillDummySocialMapping}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#072924]" />
                <span>Dummy Social Mapping</span>
              </button>
            }
          >

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-800 mb-1">
                    Roadmap
                  </label>
                  <select
                    value={smRoadmapId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSmRoadmapId(id);
                      const rm = roadmaps.find((x) => x.id === id);
                      if (rm) setSmPilar(rm.priorityPilar);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base bg-white"
                  >
                    <option value="">
                      {roadmaps.length > 0
                        ? '-- Pilih Roadmap Acuan --'
                        : '-- Belum ada Roadmap (tambahkan di tab Roadmap terlebih dahulu) --'}
                    </option>
                    {roadmaps.map((rm) => (
                      <option key={rm.id} value={rm.id}>
                        {rm.code} — {rm.title} ({rm.priorityPilar})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-800 mb-1">
                    Nama / Judul Social Mapping *
                  </label>
                  <input
                    type="text"
                    value={smTitle}
                    onChange={(e) => setSmTitle(e.target.value)}
                    placeholder="Contoh: Pemetaan Kebutuhan Ekonomi Pesisir Kecamatan Belinyu"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-800 mb-1">Wilayah Operasi</label>
                  <select
                    value={smRegion}
                    onChange={(e) => setSmRegion(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base bg-white"
                  >
                    {OPERATIONAL_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-800 mb-1">
                    Kecamatan / Desa Sasaran *
                  </label>
                  <input
                    type="text"
                    value={smDistrict}
                    onChange={(e) => setSmDistrict(e.target.value)}
                    placeholder="Contoh: Kecamatan Belinyu"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-800 mb-1">Kategori Ring</label>
                  <select
                    value={smRing}
                    onChange={(e) => setSmRing(e.target.value as 'Ring 1' | 'Ring 2' | 'Ring 3')}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base bg-white"
                  >
                    <option value="Ring 1">Ring 1 (Prioritas Utama)</option>
                    <option value="Ring 2">Ring 2 (Penyangga)</option>
                    <option value="Ring 3">Ring 3 (Sekitar Operasi)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-800 mb-1">
                    Sumber Data (BPS / DTSEN / Podes)
                  </label>
                  <input
                    type="text"
                    value={smSource}
                    onChange={(e) => setSmSource(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-800 mb-1">
                    Rekomendasi Pilar Prioritas
                  </label>
                  <select
                    value={smPilar}
                    onChange={(e) => setSmPilar(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base bg-white"
                  >
                    {PILAR_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-800 mb-1">
                    Skor Prioritas Wilayah (1–100)
                  </label>
                  <IntegerInput value={smPriorityScore} onValueChange={setSmPriorityScore} />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-800 mb-1">
                    Ringkasan Data Sosial-Ekonomi-Lingkungan
                  </label>
                  <textarea
                    rows={2}
                    value={smSocioEco}
                    onChange={(e) => setSmSocioEco(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-800 mb-1">
                    Stakeholder Mapping
                  </label>
                  <input
                    type="text"
                    value={smStakeholders}
                    onChange={(e) => setSmStakeholders(e.target.value)}
                    placeholder="Pemdes, Tokoh Masyarakat, Koperasi, Pokdakan, dll."
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-800 mb-1">
                    Hasil Needs Assessment & Pemetaan *
                  </label>
                  <textarea
                    rows={2}
                    value={smNeeds}
                    onChange={(e) => setSmNeeds(e.target.value)}
                    placeholder="Catat kebutuhan prioritas masyarakat yang menjadi dasar program."
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveSocialMapping}
                  className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                >
                  Simpan Social Mapping
                </button>
              </div>
          </PlanningFormModal>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-slate-500">Memuat data social mapping...</div>
            ) : socialMappings.length === 0 ? (
              <div className="p-10 text-center text-slate-600">
                Belum ada data Social Mapping. Klik <strong>Input Social Mapping</strong> untuk
                mencatat peta kebutuhan wilayah.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-[#FAFAF8] text-slate-600">
                      <th className="py-3 px-4 font-semibold">Wilayah & Ring</th>
                      <th className="py-3 px-4 font-semibold">Needs Assessment & Relasi Roadmap</th>
                      <th className="py-3 px-4 font-semibold">Pilar, Skor & Program Terkait</th>
                      <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {socialMappings.map((sm) => {
                      const parentRoadmap = roadmaps.find((rm) => rm.id === sm.roadmapId);
                      const linkedPrograms = programs.filter(
                        (p) =>
                          p.socialMappingId === sm.id ||
                          (p.socialMappingIds || []).includes(sm.id)
                      );
                      return (
                      <tr key={sm.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-mono text-slate-500">{sm.code}</div>
                          <div className="font-semibold text-slate-950">
                            {sm.title || `Pemetaan ${sm.district}`}
                          </div>
                          <div className="text-slate-600 mt-0.5">
                            {sm.district}, {sm.region} · <strong>{sm.ringCategory}</strong>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top max-w-md">
                          <div className="text-slate-900">{sm.needsAssessment}</div>
                          <div className="text-slate-500 mt-1">
                            Sumber: {sm.dataSource} · Stakeholder: {sm.stakeholders}
                          </div>
                          {parentRoadmap && (
                            <div className="text-slate-700 mt-1">
                              <strong>Roadmap:</strong> {parentRoadmap.code} —{' '}
                              {parentRoadmap.title}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-medium text-slate-900">{sm.recommendedPilar}</div>
                          <div className="mt-1 inline-flex px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                            Skor {sm.priorityScore} / 100
                          </div>
                          <div className="mt-2 pt-2 border-t border-slate-100 text-slate-600">
                            <strong className="text-slate-800">
                              Program ({linkedPrograms.length}):
                            </strong>{' '}
                            {linkedPrograms.length > 0
                              ? linkedPrograms.map((p) => `${p.code} (${p.title})`).join(', ')
                              : 'Belum ada program'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailSmId(sm.id)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                              <span>Detail</span>
                            </button>
                            {canPlan && (
                              <button
                                type="button"
                                onClick={() => handleDeleteItem('social-mapping', sm.id)}
                                className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                title="Hapus"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODAL DETAIL ROADMAP ==================== */}
      {(() => {
        const rm = roadmaps.find((x) => x.id === detailRoadmapId) || null;
        if (!rm) return null;
        const linkedSms = socialMappings.filter((sm) => sm.roadmapId === rm.id);
        const linkedPrograms = programs.filter((p) => p.roadmapId === rm.id);
        return (
          <PlanningFormModal
            open={true}
            title={`Detail Roadmap · ${rm.code}`}
            onClose={() => setDetailRoadmapId(null)}
            headerExtra={<StatusBadge value={rm.status} />}
          >
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-950">{rm.title}</h3>
                <div className="text-slate-600 mt-1">
                  Periode {rm.period} · Pilar {rm.priorityPilar} · Disusun oleh {rm.createdBy} (
                  {rm.createdAt})
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 rounded-lg p-4">
                <div className="md:col-span-2">
                  <div className="text-slate-500 font-medium">Arah Strategis</div>
                  <div className="text-slate-900 mt-0.5">{rm.strategicDirection}</div>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-500 font-medium">Keselarasan RJPP</div>
                  <div className="text-slate-900 mt-0.5">{rm.rjppAlignment}</div>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-500 font-medium">Prioritas Pemangku Kepentingan</div>
                  <div className="text-slate-900 mt-0.5">{rm.stakeholderPriorities}</div>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-500 font-medium mb-1">Tagging SDGs</div>
                  <div className="flex flex-wrap gap-1.5">
                    {rm.sdgsTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-800 font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="font-semibold text-slate-950">
                    Social Mapping Terkait ({linkedSms.length})
                  </div>
                  {linkedSms.length > 0 ? (
                    <ul className="mt-1.5 space-y-1 text-slate-700">
                      {linkedSms.map((s) => (
                        <li key={s.id}>
                          <strong className="font-mono">{s.code}</strong> —{' '}
                          {s.title || s.district} ({s.region} · Skor {s.priorityScore})
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="mt-1 text-slate-500">Belum ada Social Mapping ditautkan.</div>
                  )}
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="font-semibold text-slate-950">
                    Program Terkait ({linkedPrograms.length})
                  </div>
                  {linkedPrograms.length > 0 ? (
                    <ul className="mt-1.5 space-y-1 text-slate-700">
                      {linkedPrograms.map((p) => (
                        <li key={p.id}>
                          <strong className="font-mono">{p.code}</strong> — {p.title} ({p.status})
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="mt-1 text-slate-500">Belum ada Program ditautkan.</div>
                  )}
                </div>
              </div>
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDetailRoadmapId(null)}
                  className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </PlanningFormModal>
        );
      })()}

      {/* ==================== MODAL DETAIL SOCIAL MAPPING ==================== */}
      {(() => {
        const sm = socialMappings.find((x) => x.id === detailSmId) || null;
        if (!sm) return null;
        const parentRm = roadmaps.find((rm) => rm.id === sm.roadmapId);
        const linkedPrograms = programs.filter(
          (p) => p.socialMappingId === sm.id || (p.socialMappingIds || []).includes(sm.id)
        );
        return (
          <PlanningFormModal
            open={true}
            title={`Detail Social Mapping · ${sm.code}`}
            onClose={() => setDetailSmId(null)}
            headerExtra={
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-sm font-semibold">
                Skor {sm.priorityScore} / 100
              </span>
            }
          >
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-950">
                  {sm.title || `Pemetaan ${sm.district}`}
                </h3>
                <div className="text-slate-600 mt-1">
                  {sm.district}, {sm.region} · <strong>{sm.ringCategory}</strong> · Pilar{' '}
                  {sm.recommendedPilar}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 rounded-lg p-4">
                <div>
                  <div className="text-slate-500 font-medium">Sumber Data</div>
                  <div className="text-slate-900 mt-0.5">{sm.dataSource}</div>
                </div>
                <div>
                  <div className="text-slate-500 font-medium">Dicatat Oleh</div>
                  <div className="text-slate-900 mt-0.5">
                    {sm.createdBy} ({sm.createdAt})
                  </div>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-500 font-medium">Acuan Roadmap</div>
                  <div className="text-slate-900 mt-0.5">
                    {parentRm
                      ? `${parentRm.code} — ${parentRm.title} (${parentRm.period})`
                      : 'Belum ditautkan ke Roadmap'}
                  </div>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-500 font-medium">Data Sosial-Ekonomi-Lingkungan</div>
                  <div className="text-slate-900 mt-0.5">{sm.socioEcoSummary}</div>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-500 font-medium">Stakeholder Mapping</div>
                  <div className="text-slate-900 mt-0.5">{sm.stakeholders}</div>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-500 font-medium">Hasil Needs Assessment</div>
                  <div className="text-slate-900 mt-0.5">{sm.needsAssessment}</div>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3.5">
                <div className="font-semibold text-slate-950">
                  Program yang Menggunakan Pemetaan Ini ({linkedPrograms.length})
                </div>
                {linkedPrograms.length > 0 ? (
                  <ul className="mt-1.5 space-y-1 text-slate-700">
                    {linkedPrograms.map((p) => (
                      <li key={p.id}>
                        <strong className="font-mono">{p.code}</strong> — {p.title} ({p.status})
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-1 text-slate-500">Belum ada program yang ditautkan.</div>
                )}
              </div>
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDetailSmId(null)}
                  className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </PlanningFormModal>
        );
      })()}

      {/* ==================== MODAL DETAIL RKAP ==================== */}
      {(() => {
        const r = rkapItems.find((x) => x.id === detailRkapId) || null;
        if (!r) return null;
        return (
          <PlanningFormModal
            open={true}
            title={`Detail RKAP · ${r.code} (${r.versionNo})`}
            onClose={() => setDetailRkapId(null)}
            headerExtra={<StatusBadge value={r.status} />}
          >
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-950">{r.programTitle}</h3>
                <div className="text-slate-600 mt-1">
                  Tahun Buku {r.fiscalYear} · {r.unitBidang} · {r.region}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 rounded-lg p-4">
                <div>
                  <div className="text-slate-500 font-medium">Alokasi Anggaran</div>
                  <div className="text-base font-bold text-slate-950 mt-0.5">
                    {formatRupiahFull(r.allocatedBudget)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 font-medium">Jadwal Pencairan</div>
                  <div className="text-slate-900 mt-0.5">{r.quarterPlan}</div>
                </div>
                <div>
                  <div className="text-slate-500 font-medium">Pilar</div>
                  <div className="text-slate-900 mt-0.5">{r.pilar}</div>
                </div>
                <div>
                  <div className="text-slate-500 font-medium">Diperbarui Oleh</div>
                  <div className="text-slate-900 mt-0.5">
                    {r.updatedBy} ({r.updatedAt})
                  </div>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-500 font-medium">Rincian Kegiatan & Pos Biaya</div>
                  <div className="text-slate-900 mt-0.5">{r.activityBreakdown}</div>
                </div>
                {r.revisionNote && (
                  <div className="md:col-span-2">
                    <div className="text-slate-500 font-medium">Catatan Versi</div>
                    <div className="text-slate-900 mt-0.5">{r.revisionNote}</div>
                  </div>
                )}
              </div>
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDetailRkapId(null)}
                  className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </PlanningFormModal>
        );
      })()}

      {/* ==================== MODAL DETAIL KPI ==================== */}
      {(() => {
        const k = kpiItems.find((x) => x.id === detailKpiId) || null;
        if (!k) return null;
        return (
          <PlanningFormModal
            open={true}
            title={`Detail Indikator KPI · ${k.code}`}
            onClose={() => setDetailKpiId(null)}
          >
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-950">{k.indicatorName}</h3>
                <div className="text-slate-600 mt-1">Program: {k.programTitle}</div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 rounded-lg p-4">
                <div>
                  <div className="text-slate-500 font-medium">Baseline → Target</div>
                  <div className="font-bold text-slate-950 mt-0.5">
                    {k.baseline} → <span className="text-emerald-700">{k.target}</span> ({k.unit})
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 font-medium">Periode Pengukuran</div>
                  <div className="text-slate-900 mt-0.5">{k.period}</div>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-500 font-medium">Definisi Operasional</div>
                  <div className="text-slate-900 mt-0.5">{k.definition}</div>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-500 font-medium">Sumber Data Verifikasi</div>
                  <div className="text-slate-900 mt-0.5">{k.dataSource}</div>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-500 font-medium">Ditetapkan Oleh</div>
                  <div className="text-slate-900 mt-0.5">
                    {k.createdBy} ({k.createdAt}) · Mengalir ke Modul 2 (Implementasi) & Modul 4
                    (Evaluasi)
                  </div>
                </div>
              </div>
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDetailKpiId(null)}
                  className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </PlanningFormModal>
        );
      })()}
    </div>
  );
};
