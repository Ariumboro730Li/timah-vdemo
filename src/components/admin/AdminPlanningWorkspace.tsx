import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Plus, RefreshCw, Search, Sparkles, Trash2 } from 'lucide-react';
import { OPERATIONAL_REGIONS } from '../../lib/auth';
import { fetchPpmFlow, savePpmFlow } from '../../lib/ppmApi';
import { getUrlParam, updateUrlParams } from '../../lib/urlState';
import {
  PpmFlowSnapshot,
  PpmKpiItem,
  PpmMechanism,
  PpmProgramApprovalLog,
  PpmProgramPlan,
  PpmRkapItem
} from '../../types/ppm';
import { formatRupiahFull, StatStrip, StatusBadge } from './AdminPrimitives';
import { IntegerInput, parseIntegerInput, parseRupiahInput, RupiahInput } from '../RupiahInput';
import {
  PlanningFlowStepper,
  PlanningFormModal,
  PlanningSubmoduleId
} from './AdminPlanningStagesPanel';

interface AdminPlanningWorkspaceProps {
  approverName: string;
  userRole: string;
  openNewProgramSignal?: number;
  onFlowChanged?: (next: PpmFlowSnapshot) => void;
  onNavigateSubmodule?: (sub: PlanningSubmoduleId) => void;
}

const PILAR_OPTIONS = [
  'Ekonomi & Kemandirian',
  'Pendidikan & Vokasi',
  'Kesehatan Masyarakat',
  'Lingkungan & Pesisir',
  'Infrastruktur Sosial'
];

const UNIT_BIDANG_OPTIONS = [
  'Bidang Perencanaan & Evaluasi TJSL',
  'Bidang Implementasi PPM & Sosial',
  'Bidang Pemberdayaan Ekonomi & PUMK',
  'Bidang Lingkungan & Reklamasi Sosial'
];

const REGION_DISTRICTS: Record<string, string[]> = {
  'Kota Pangkalpinang': ['Kecamatan Rangkui', 'Kecamatan Bukit Intan', 'Kecamatan Pangkalbalam', 'Kecamatan Girimaya'],
  'Kabupaten Bangka': ['Kecamatan Belinyu', 'Kecamatan Sungailiat', 'Kecamatan Merawang', 'Kecamatan Pemali'],
  'Kabupaten Bangka Barat': ['Kecamatan Mentok', 'Kecamatan Jebus', 'Kecamatan Parittiga', 'Kecamatan Kelapa'],
  'Kabupaten Bangka Tengah': ['Kecamatan Koba', 'Kecamatan Pangkalan Baru', 'Kecamatan Sungaiselan', 'Kecamatan Lubuk Besar'],
  'Kabupaten Bangka Selatan': ['Kecamatan Toboali', 'Kecamatan Lepar', 'Kecamatan Payung', 'Kecamatan Air Gegas'],
  'Kabupaten Belitung': ['Kecamatan Tanjungpandan', 'Kecamatan Sijuk', 'Kecamatan Membalong', 'Kecamatan Selat Nasik'],
  'Kabupaten Belitung Timur': ['Kecamatan Manggar', 'Kecamatan Gantung', 'Kecamatan Kelapa Kampit', 'Kecamatan Damar'],
  'Kabupaten Karimun (Kepulauan Riau)': ['Kecamatan Kundur', 'Kecamatan Karimun', 'Kecamatan Meral', 'Kecamatan Tebing']
};

const DUMMY_POOLS: Record<
  string,
  {
    actions: string[];
    topics: string[];
    outputs: string[];
    criteria: string[];
  }
> = {
  'Ekonomi & Kemandirian': {
    actions: ['Pemberdayaan', 'Pengembangan Sentra', 'Hilirisasi Produk', 'Penguatan Usaha'],
    topics: [
      'Olahan Hasil Laut & Ikan Asap',
      'Budidaya Lada Putih & Rempah',
      'Pertanian Hortikultura Lahan Pasca Tambang',
      'Kopi & Madu Hutan Pelawan',
      'Kerajinan Tenun & Anyaman Lokal',
      'Budidaya Kepiting Bakau & Keramba'
    ],
    outputs: [
      'omzet kelompok meningkat minimal 30%',
      'terbentuk minimal 2 unit usaha produktif mandiri',
      'produk bersertifikat PIRT/Halal dan masuk pasar regional'
    ],
    criteria: [
      'Kelompok usaha atau koperasi aktif minimal 1 tahun di wilayah operasi PT Timah Tbk.',
      'Pokdarwis/Pokdakan/KWT berbadan hukum atau terdaftar resmi di pemerintah desa setempat.'
    ]
  },
  'Pendidikan & Vokasi': {
    actions: ['Pelatihan Vokasi', 'Peningkatan Kompetensi', 'Workshop Terapan', 'Pengembangan Kelas'],
    topics: [
      'Teknisi Kelistrikan & Panel Surya',
      'Otomotif & Las Industri Pemuda Desa',
      'Digital Marketing & Desain Kemasan UMKM',
      'Tata Boga & Pengolahan Pangan Higienis',
      'Literasi Digital & Perpustakaan Desa'
    ],
    outputs: [
      'minimal 80% peserta lulus uji kompetensi',
      'lulusan terserap kerja atau membuka usaha mandiri dalam 6 bulan',
      'tersedia kurikulum dan modul praktik berkelanjutan'
    ],
    criteria: [
      'Lembaga pelatihan, sekolah vokasi, atau karang taruna desa di ring-1 wilayah operasi.',
      'Memiliki ruang praktik memadai dan komitmen pendampingan pascapelatihan.'
    ]
  },
  'Kesehatan Masyarakat': {
    actions: ['Penguatan Layanan', 'Gerakan Pencegahan', 'Revitalisasi Fasilitas', 'Edukasi & Pendampingan'],
    topics: [
      'Posyandu Balita & Pencegahan Stunting',
      'Sanitasi Total & Akses Air Bersih Desa',
      'Kader Kesehatan Ibu dan Lansia Pesisir',
      'Gizi Seimbang Keluarga Nelayan'
    ],
    outputs: [
      'cakupan kunjungan posyandu meningkat hingga 90%',
      'penurunan angka risiko stunting di desa binaan',
      'kader kesehatan aktif melakukan pemantauan bulanan'
    ],
    criteria: [
      'Pemerintah desa, PKK, atau kelompok kader posyandu yang bermitra dengan puskesmas setempat.',
      'Memiliki data sasaran keluarga rentan yang terverifikasi desa.'
    ]
  },
  'Lingkungan & Pesisir': {
    actions: ['Rehabilitasi', 'Konservasi Berbasis Masyarakat', 'Pengelolaan Terpadu', 'Gerakan Pemulihan'],
    topics: [
      'Ekosistem Mangrove & Sabuk Hijau Pesisir',
      'Bank Sampah & Daur Ulang Plastik Desa',
      'Terumbu Karang & Wisata Bahari Berkelanjutan',
      'Penghijauan Daerah Aliran Sungai'
    ],
    outputs: [
      'tingkat hidup bibit tanam mencapai minimal 85%',
      'volume sampah terkelola meningkat 40% per bulan',
      'terbentuk kelompok pengawas lingkungan desa'
    ],
    criteria: [
      'Kelompok sadar lingkungan, komunitas pesisir, atau BUMDes yang aktif menjaga ekosistem.',
      'Mendapat dukungan resmi pemerintah desa dan memiliki rencana perawatan berkala.'
    ]
  },
  'Infrastruktur Sosial': {
    actions: ['Pembangunan', 'Rehabilitasi', 'Peningkatan Kualitas', 'Penyediaan Sarana'],
    topics: [
      'Tambatan Perahu & Balai Nelayan Pesisir',
      'Sarana Air Bersih & Sumur Bor Komunal',
      'Rumah Produksi Bersama & Gudang Panen',
      'Penerangan Jalan Umum Tenaga Surya Desa'
    ],
    outputs: [
      'fasilitas beroperasi 100% dan dimanfaatkan warga setiap hari',
      'terbentuk pengelola pemeliharaan sarana tingkat desa',
      'efisiensi aktivitas ekonomi dan sosial warga meningkat signifikan'
    ],
    criteria: [
      'Pemerintah desa, BUMDes, atau kelompok masyarakat dengan status lahan jelas dan bebas sengketa.',
      'Sanggup menyediakan swadaya gotong royong dan komitmen pemeliharaan aset.'
    ]
  }
};

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function nowDateTime(): { label: string; ms: number } {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const label = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return { label, ms: d.getTime() };
}

function parseTimestampMs(raw?: string, fallbackMs = 0): number {
  if (!raw) return fallbackMs;
  const normalized = raw.includes(' ') ? raw.replace(' ', 'T') : `${raw}T00:00:00`;
  const parsed = Date.parse(normalized);
  return Number.isNaN(parsed) ? fallbackMs : parsed;
}

type StatusFilter =
  | 'Semua'
  | 'Draft / Revisi'
  | 'Review Substansi'
  | 'Review Kadiv'
  | 'Persetujuan Direksi'
  | 'Siap Publikasi'
  | 'Dipublikasikan';

export const AdminPlanningWorkspace: React.FC<AdminPlanningWorkspaceProps> = ({
  approverName,
  userRole,
  openNewProgramSignal = 0,
  onFlowChanged,
  onNavigateSubmodule
}) => {
  const roleLower = userRole.toLowerCase();
  const isSuperAdmin = roleLower.includes('super admin');
  const canPlan = isSuperAdmin || roleLower.includes('perencanaan');
  const canSubstanceReview =
    isSuperAdmin || roleLower.includes('reviewer') || roleLower.includes('implementasi');
  const canKadivReview = isSuperAdmin || roleLower.includes('kepala divisi');
  const canDireksiApprove = isSuperAdmin || roleLower.includes('direksi');
  const canPublishImplementasi = isSuperAdmin || roleLower.includes('implementasi');

  const [flow, setFlow] = useState<PpmFlowSnapshot>({
    version: 1,
    updatedAt: '',
    programs: [],
    cases: []
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Semua');
  const filterInitializedRef = useRef(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(() =>
    getUrlParam('program')
  );
  const [detailTab, setDetailTab] = useState<'program' | 'kpi' | 'rkap'>('program');

  useEffect(() => {
    const onPopState = () => {
      setSelectedProgramId(getUrlParam('program'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Form Buat Program Baru
  const [showNewForm, setShowNewForm] = useState(false);
  const [prgTitle, setPrgTitle] = useState('');
  const [prgPilar, setPrgPilar] = useState(PILAR_OPTIONS[0]);
  const [prgActivity, setPrgActivity] = useState('');
  const [prgRegion, setPrgRegion] = useState<string>(OPERATIONAL_REGIONS[1]);
  const [prgLocation, setPrgLocation] = useState('');
  const [prgStart, setPrgStart] = useState('2026-12-10');
  const [prgEnd, setPrgEnd] = useState('2027-06-30');
  const [prgKpi, setPrgKpi] = useState('');
  const [prgBeneficiaries, setPrgBeneficiaries] = useState('');
  const [prgCriteria, setPrgCriteria] = useState('');
  const [prgMechanism, setPrgMechanism] = useState<PpmMechanism>('Pengajuan Terbuka');
  const [prgRoadmapId, setPrgRoadmapId] = useState('');
  const [prgSocialMappingIds, setPrgSocialMappingIds] = useState<string[]>([]);
  const [prgTocInput, setPrgTocInput] = useState('');
  const [prgTocOutput, setPrgTocOutput] = useState('');
  const [prgTocOutcome, setPrgTocOutcome] = useState('');
  const [prgTocImpact, setPrgTocImpact] = useState('');
  const [prgAssumptions, setPrgAssumptions] = useState('');
  const [prgRisks, setPrgRisks] = useState('');

  const [rkapDrafts, setRkapDrafts] = useState<
    Record<string, { budget: string; kpi: string; beneficiaries: string }>
  >({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  // Modal Tambah / Edit KPI per Program
  const [kpiModalProgramId, setKpiModalProgramId] = useState<string | null>(null);
  const [editingKpiId, setEditingKpiId] = useState<string | null>(null);
  const [kpiName, setKpiName] = useState('');
  const [kpiDefinition, setKpiDefinition] = useState('');
  const [kpiUnit, setKpiUnit] = useState('Orang');
  const [kpiBaseline, setKpiBaseline] = useState('');
  const [kpiTarget, setKpiTarget] = useState('');
  const [kpiPeriod, setKpiPeriod] = useState('Semester II 2026');
  const [kpiSource, setKpiSource] = useState('Laporan Progres Mitra & Verifikasi Petugas Lapangan');

  // Modal Tambah / Edit RKAP per Program
  const [rkapModalProgramId, setRkapModalProgramId] = useState<string | null>(null);
  const [editingRkapId, setEditingRkapId] = useState<string | null>(null);
  const [rkYear, setRkYear] = useState('2026');
  const [rkVersion, setRkVersion] = useState('v1.0');
  const [rkUnit, setRkUnit] = useState(UNIT_BIDANG_OPTIONS[0]);
  const [rkQuarter, setRkQuarter] = useState('TW I – TW III');
  const [rkBudget, setRkBudget] = useState('');
  const [rkBreakdown, setRkBreakdown] = useState('');
  const [rkRevisionNote, setRkRevisionNote] = useState('');

  useEffect(() => {
    if (openNewProgramSignal > 0 && canPlan) {
      setSelectedProgramId(null);
      setShowNewForm(true);
    }
  }, [openNewProgramSignal, canPlan]);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchPpmFlow();
      setFlow(data);
      onFlowChanged?.(data);

      if (!filterInitializedRef.current) {
        filterInitializedRef.current = true;
        const prgs = data.programs || [];
        let defaultFilter: StatusFilter = 'Semua';
        if (!isSuperAdmin) {
          if (roleLower.includes('kepala divisi') && prgs.some((p) => p.status === 'Review Kepala Divisi')) {
            defaultFilter = 'Review Kadiv';
          } else if (roleLower.includes('direksi') && prgs.some((p) => p.status === 'Persetujuan Direksi')) {
            defaultFilter = 'Persetujuan Direksi';
          } else if (roleLower.includes('reviewer') && prgs.some((p) => p.status === 'Review Substansi')) {
            defaultFilter = 'Review Substansi';
          } else if (roleLower.includes('implementasi')) {
            if (prgs.some((p) => p.status === 'Disetujui Direksi')) {
              defaultFilter = 'Siap Publikasi';
            } else if (prgs.some((p) => p.status === 'Review Substansi')) {
              defaultFilter = 'Review Substansi';
            }
          } else if (
            roleLower.includes('perencanaan') &&
            prgs.some((p) => p.status === 'Perlu Revisi' || p.status === 'Draft Program')
          ) {
            defaultFilter = 'Draft / Revisi';
          }
        }
        setStatusFilter(defaultFilter);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat data perencanaan program.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const persistFlow = async (next: PpmFlowSnapshot, okText: string) => {
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await savePpmFlow(next);
      setFlow(saved);
      onFlowChanged?.(saved);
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

  const isPublishedStatus = (status: PpmProgramPlan['status']) =>
    status === 'Dipublikasikan' ||
    status === 'Dibuka' ||
    status === 'Berjalan' ||
    status === 'Selesai';

  const counts = useMemo(() => {
    const programs = flow.programs;
    return {
      draft: programs.filter((p) => p.status === 'Draft Program' || p.status === 'Perlu Revisi')
        .length,
      substansi: programs.filter((p) => p.status === 'Review Substansi').length,
      kadiv: programs.filter((p) => p.status === 'Review Kepala Divisi').length,
      direksi: programs.filter((p) => p.status === 'Persetujuan Direksi').length,
      ready: programs.filter((p) => p.status === 'Disetujui Direksi').length,
      published: programs.filter((p) => isPublishedStatus(p.status)).length
    };
  }, [flow.programs]);

  const filteredPrograms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return flow.programs.filter((p) => {
      const matchesStatus =
        statusFilter === 'Semua'
          ? true
          : statusFilter === 'Draft / Revisi'
          ? p.status === 'Draft Program' || p.status === 'Perlu Revisi'
          : statusFilter === 'Review Substansi'
          ? p.status === 'Review Substansi'
          : statusFilter === 'Review Kadiv'
          ? p.status === 'Review Kepala Divisi'
          : statusFilter === 'Persetujuan Direksi'
          ? p.status === 'Persetujuan Direksi'
          : statusFilter === 'Siap Publikasi'
          ? p.status === 'Disetujui Direksi'
          : isPublishedStatus(p.status);

      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q) ||
        p.pilar.toLowerCase().includes(q)
      );
    });
  }, [flow.programs, statusFilter, searchQuery]);

  const activeProgram = useMemo(
    () => flow.programs.find((p) => p.id === selectedProgramId) || null,
    [flow.programs, selectedProgramId]
  );

  const handleFillDummyProgram = () => {
    const allRoadmaps = flow.roadmaps || [];
    const allSms = flow.socialMappings || [];

    // Utamakan Roadmap yang dipilih user; jika belum dipilih, utamakan roadmap yang punya Social Mapping
    const roadmapsWithSm = allRoadmaps.filter((rm) =>
      allSms.some((sm) => sm.roadmapId === rm.id)
    );
    const selectedRoadmap =
      allRoadmaps.find((rm) => rm.id === prgRoadmapId) ||
      (roadmapsWithSm.length > 0 ? pickRandom(roadmapsWithSm) : null) ||
      (allRoadmaps.length > 0 ? pickRandom(allRoadmaps) : null);

    // Filter Social Mapping strictly mengikuti Roadmap yang dipilih
    const roadmapSms = selectedRoadmap
      ? allSms.filter((sm) => sm.roadmapId === selectedRoadmap.id)
      : [];

    // Utamakan Social Mapping yang sudah dipilih user & sesuai Roadmap; jika belum, ambil 1 dari Roadmap tersebut
    let chosenSms = roadmapSms.filter((sm) => prgSocialMappingIds.includes(sm.id));
    if (chosenSms.length === 0 && roadmapSms.length > 0) {
      chosenSms = [pickRandom(roadmapSms)];
    }
    const primarySm = chosenSms[0] || null;

    const pilar =
      primarySm?.recommendedPilar || selectedRoadmap?.priorityPilar || pickRandom(PILAR_OPTIONS);
    const pool = DUMMY_POOLS[pilar] || DUMMY_POOLS['Ekonomi & Kemandirian'];

    const regionCandidates = OPERATIONAL_REGIONS.filter((r) => r !== 'Wilayah Operasi Lainnya');
    const region = primarySm?.region || pickRandom(regionCandidates);
    const district =
      chosenSms.length > 1
        ? chosenSms.map((s) => s.district).join(' & ')
        : primarySm?.district || pickRandom(REGION_DISTRICTS[region] || ['Kecamatan Sekitar']);

    const action = pickRandom(pool.actions);
    const topic = pickRandom(pool.topics);
    const output = pickRandom(pool.outputs);
    const criteria = pickRandom(pool.criteria);

    const beneficiaries = (Math.floor(Math.random() * 14) + 3) * 15; // 45..240 orang

    const startOffsetDays = Math.floor(Math.random() * 45) + 7;
    const durationMonths = Math.floor(Math.random() * 6) + 4; // 4..9 bulan
    const startDate = new Date();
    startDate.setDate(startDate.getDate() + startOffsetDays);
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + durationMonths);

    const mechanism: PpmMechanism =
      Math.random() < 0.8 ? 'Pengajuan Terbuka' : 'Penetapan Langsung';

    const smRefNote =
      chosenSms.length > 0
        ? ` berdasarkan hasil Social Mapping ${chosenSms.map((s) => s.code).join(', ')}`
        : '';

    setPrgTitle(`${action} ${topic} — ${district}`);
    setPrgPilar(pilar);
    setPrgMechanism(mechanism);
    setPrgRegion(region);
    setPrgLocation(`${district}, ${region}`);
    setPrgStart(formatIsoDate(startDate));
    setPrgEnd(formatIsoDate(endDate));
    setPrgBeneficiaries(String(beneficiaries));
    setPrgActivity(
      `Pelaksanaan program ${action.toLowerCase()} ${topic.toLowerCase()} di ${district} (${region})${smRefNote} meliputi pendampingan teknis, pengadaan sarana pendukung, serta penguatan kelembagaan kelompok sasaran selama ${durationMonths} bulan.`
    );
    setPrgKpi(`Minimal ${beneficiaries} penerima manfaat terlibat aktif dan ${output}.`);
    setPrgCriteria(criteria);
    if (selectedRoadmap) setPrgRoadmapId(selectedRoadmap.id);
    setPrgSocialMappingIds(chosenSms.map((s) => s.id));
    setPrgTocInput(
      `Alokasi anggaran RKAP (ditetapkan di menu RKAP), pendamping lapangan, serta sarana produksi/pelatihan.`
    );
    setPrgTocOutput(
      `Terlaksana ${durationMonths} bulan pendampingan untuk ${beneficiaries} penerima manfaat di ${district}.`
    );
    setPrgTocOutcome(
      `Penerima manfaat mampu mengelola kegiatan secara mandiri sehingga ${output}.`
    );
    setPrgTocImpact(
      `Meningkatnya kesejahteraan dan ketahanan sosial-ekonomi masyarakat ${primarySm?.ringCategory || 'Ring-1'} ${region}.`
    );
    setPrgAssumptions(
      'Pemerintah desa dan kelompok masyarakat berkomitmen aktif mengikuti pendampingan penuh.'
    );
    setPrgRisks(
      'Cuaca ekstrem atau fluktuasi harga bahan baku; dimitigasi dengan jadwal fleksibel dan pendampingan berkala.'
    );
    setFeedback(null);
  };

  const handleCreateProgram = async () => {
    if (!prgTitle.trim() || !prgActivity.trim()) {
      setFeedback({ type: 'err', text: 'Lengkapi nama program dan uraian kegiatan.' });
      return;
    }

    const seq = String(flow.programs.length + 1).padStart(2, '0');
    const now = nowDateTime();
    const newProgram: PpmProgramPlan = {
      id: `prg-ppm-${now.ms}`,
      code: `PPM-PRG-2026-${seq}`,
      title: prgTitle.trim(),
      pilar: prgPilar,
      activitySummary: prgActivity.trim(),
      region: prgRegion,
      locationDetail: prgLocation.trim() || prgRegion,
      startDate: prgStart,
      endDate: prgEnd,
      budgetRkap: 0,
      targetKpi: prgKpi.trim(),
      targetBeneficiaries: parseIntegerInput(prgBeneficiaries) || 30,
      criteria:
        prgCriteria.trim() ||
        'Kelompok masyarakat atau mitra lokal di wilayah operasi PT Timah Tbk.',
      mechanism: prgMechanism,
      status: 'Draft Program',
      createdAt: now.label,
      createdBy: approverName,
      versionNo: 'v1.0',
      history: [
        {
          id: `hist-${now.ms}`,
          stage: 'Disusun (BP)',
          decision: 'Draft v1.0',
          actorName: approverName,
          note: 'Rancangan program PPM dibuat.',
          actedAt: now.label,
          timestampMs: now.ms,
          tone: 'slate'
        }
      ],
      roadmapId: prgRoadmapId || undefined,
      socialMappingId: prgSocialMappingIds[0] || undefined,
      socialMappingIds: prgSocialMappingIds.length > 0 ? prgSocialMappingIds : undefined,
      tocInput: prgTocInput.trim() || undefined,
      tocOutput: prgTocOutput.trim() || undefined,
      tocOutcome: prgTocOutcome.trim() || undefined,
      tocImpact: prgTocImpact.trim() || undefined,
      assumptions: prgAssumptions.trim() || undefined,
      risks: prgRisks.trim() || undefined
    };

    await persistFlow(
      { ...flow, programs: [newProgram, ...flow.programs] },
      `Rancangan Program "${newProgram.title}" (v1.0) tersimpan. Lanjutkan penetapan indikator di menu KPI dan alokasi anggaran di menu RKAP sebelum diajukan review.`
    );

    setShowNewForm(false);
    setPrgTitle('');
    setPrgActivity('');
    setPrgLocation('');
    setPrgKpi('');
    setPrgBeneficiaries('');
    setPrgCriteria('');
    setPrgRoadmapId('');
    setPrgSocialMappingIds([]);
    setPrgTocInput('');
    setPrgTocOutput('');
    setPrgTocOutcome('');
    setPrgTocImpact('');
    setPrgAssumptions('');
    setPrgRisks('');
  };

  const handleSubmitDraftToSubstanceReview = async (prg: PpmProgramPlan) => {
    const draft = rkapDrafts[prg.id];
    const linkedRkaps = (flow.rkapItems || []).filter(
      (r) => r.programId === prg.id && (r.allocatedBudget || 0) > 0
    );
    const rkapTotal = linkedRkaps.reduce((sum, r) => sum + (r.allocatedBudget || 0), 0);
    const linkedKpis = (flow.kpiItems || []).filter((k) => k.programId === prg.id);
    const kpiText = (
      draft?.kpi ||
      prg.targetKpi ||
      (linkedKpis.length > 0 ? `${linkedKpis[0].indicatorName}: ${linkedKpis[0].target}` : '')
    ).trim();
    const beneficiariesNum =
      parseIntegerInput(draft?.beneficiaries ?? String(prg.targetBeneficiaries || '')) ||
      prg.targetBeneficiaries;
    const revNote = (reviewNotes[prg.id] || '').trim();

    if (linkedKpis.length === 0 || !rkapTotal) {
      const missing: string[] = [];
      if (linkedKpis.length === 0) missing.push('indikator KPI di menu KPI');
      if (!rkapTotal) missing.push('alokasi anggaran di menu RKAP');
      setFeedback({
        type: 'err',
        text: `Belum dapat dikirim ke Review Substansi. Lengkapi ${missing.join(' dan ')} terlebih dahulu.`
      });
      return;
    }

    const isRevision = prg.status === 'Perlu Revisi';
    const now = nowDateTime();
    const currentVer = prg.versionNo || 'v1.0';
    let nextVer = currentVer;
    if (isRevision) {
      const m = currentVer.match(/v(\d+)\.(\d+)/);
      nextVer = m ? `v${m[1]}.${Number(m[2]) + 1}` : `${currentVer}-rev`;
    }

    const newLog: PpmProgramApprovalLog = {
      id: `hist-${now.ms}`,
      stage: isRevision ? `Revisi (${nextVer})` : 'Diajukan Review',
      decision: isRevision ? 'Draft Revisi' : 'Kirim Review Substansi',
      actorName: approverName,
      note: isRevision
        ? revNote || 'Perbaikan rancangan program, KPI, dan anggaran sesuai catatan review.'
        : 'KPI & RKAP lengkap; diajukan ke tahap Review Substansi.',
      actedAt: now.label,
      timestampMs: now.ms,
      tone: isRevision ? 'amber' : 'slate'
    };

    await persistFlow(
      {
        ...flow,
        programs: flow.programs.map((p) =>
          p.id === prg.id
            ? {
                ...p,
                budgetRkap: rkapTotal,
                targetKpi: kpiText,
                targetBeneficiaries: beneficiariesNum,
                versionNo: nextVer,
                history: [...(p.history || []), newLog],
                status: 'Review Substansi' as const
              }
            : p
        )
      },
      isRevision
        ? `Draft Revisi (${nextVer}) untuk "${prg.title}" disimpan dan dikirim ulang ke Review Substansi.`
        : `Program "${prg.title}" dikirim ke tahap Review Substansi (masukan BI, BK, KEU, SPI/MR).`
    );
  };

  const handleSubstanceDecision = async (prg: PpmProgramPlan, approved: boolean) => {
    const note = (reviewNotes[prg.id] || '').trim();
    if (!approved && !note) {
      setFeedback({ type: 'err', text: 'Tuliskan catatan review substansi jika mengembalikan untuk revisi.' });
      return;
    }

    const now = nowDateTime();
    const finalNote =
      note ||
      'Selaras dengan roadmap, kebutuhan wilayah, kelayakan implementasi, anggaran, KPI, dan mitigasi risiko.';
    const newLog: PpmProgramApprovalLog = {
      id: `hist-${now.ms}`,
      stage: 'Review Substansi',
      decision: approved ? 'Disetujui' : 'Perlu Revisi',
      actorName: approverName,
      note: finalNote,
      actedAt: now.label,
      timestampMs: now.ms,
      tone: approved ? 'emerald' : 'rose'
    };

    await persistFlow(
      {
        ...flow,
        programs: flow.programs.map((p) =>
          p.id === prg.id
            ? {
                ...p,
                status: approved ? ('Review Kepala Divisi' as const) : ('Perlu Revisi' as const),
                history: [...(p.history || []), newLog]
              }
            : p
        )
      },
      approved
        ? `Review Substansi selesai. "${prg.title}" diteruskan ke Review Berjenjang (Kabid → Kepala Divisi).`
        : `Program "${prg.title}" dikembalikan ke BP (PIC Perencanaan) untuk revisi.`
    );
  };

  const handleKadivDecision = async (prg: PpmProgramPlan, approved: boolean) => {
    const note = (reviewNotes[prg.id] || '').trim();
    if (!approved && !note) {
      setFeedback({ type: 'err', text: 'Tuliskan catatan revisi untuk PIC Perencanaan.' });
      return;
    }

    const now = nowDateTime();
    const finalNote =
      note || 'Rancangan program, RKAP, dan KPI sesuai. Diteruskan ke Direksi/Komite.';
    const newLog: PpmProgramApprovalLog = {
      id: `hist-${now.ms}`,
      stage: 'Review Kadiv',
      decision: approved ? 'Disetujui' : 'Perlu Revisi',
      actorName: approverName,
      note: finalNote,
      actedAt: now.label,
      timestampMs: now.ms,
      tone: approved ? 'emerald' : 'rose'
    };

    await persistFlow(
      {
        ...flow,
        programs: flow.programs.map((p) =>
          p.id === prg.id
            ? {
                ...p,
                status: approved ? ('Persetujuan Direksi' as const) : ('Perlu Revisi' as const),
                history: [...(p.history || []), newLog]
              }
            : p
        )
      },
      approved
        ? `Review Kepala Divisi disetujui. "${prg.title}" diteruskan ke Direksi / Komite.`
        : `Program "${prg.title}" dikembalikan ke PIC Perencanaan untuk revisi.`
    );
  };

  const handleDireksiDecision = async (prg: PpmProgramPlan, approved: boolean) => {
    const note = (reviewNotes[prg.id] || '').trim();
    if (!approved && !note) {
      setFeedback({ type: 'err', text: 'Tuliskan catatan revisi terlebih dahulu.' });
      return;
    }

    const now = nowDateTime();
    const finalNote =
      note || 'Program dan anggaran RKAP disetujui. Siap dipublikasikan ke Implementasi.';
    const newLog: PpmProgramApprovalLog = {
      id: `hist-${now.ms}`,
      stage: 'Persetujuan Direksi',
      decision: approved ? 'Disetujui' : 'Perlu Revisi',
      actorName: approverName,
      note: finalNote,
      actedAt: now.label,
      timestampMs: now.ms,
      tone: approved ? 'emerald' : 'rose'
    };

    await persistFlow(
      {
        ...flow,
        programs: flow.programs.map((p) =>
          p.id === prg.id
            ? {
                ...p,
                status: approved ? ('Disetujui Direksi' as const) : ('Perlu Revisi' as const),
                history: [...(p.history || []), newLog]
              }
            : p
        )
      },
      approved
        ? `Direksi menyetujui "${prg.title}". Siap dipublikasikan oleh PIC Implementasi.`
        : `Program "${prg.title}" dikembalikan untuk revisi.`
    );
  };

  const handlePublish = async (prg: PpmProgramPlan) => {
    const now = nowDateTime();
    const newLog: PpmProgramApprovalLog = {
      id: `hist-${now.ms}`,
      stage: 'Publikasi',
      decision: 'Dipublikasikan',
      actorName: approverName,
      note: 'Program aktif di Implementasi → PPM & Portal Pemohon.',
      actedAt: now.label,
      timestampMs: now.ms,
      tone: 'emerald'
    };

    await persistFlow(
      {
        ...flow,
        programs: flow.programs.map((p) =>
          p.id === prg.id
            ? {
                ...p,
                status: 'Dipublikasikan' as const,
                publishedBy: approverName,
                publishedAt: now.label,
                history: [...(p.history || []), newLog]
              }
            : p
        )
      },
      `Program "${prg.title}" berhasil dipublikasikan dan kini tampil di menu Implementasi → PPM serta Portal Pemohon.`
    );
  };

  // --- KPI & RKAP PER PROGRAM ---
  const openAddKpiModal = (programId: string) => {
    setEditingKpiId(null);
    setKpiName('');
    setKpiDefinition('');
    setKpiUnit('Orang');
    setKpiBaseline('');
    setKpiTarget('');
    setKpiPeriod('Semester II 2026');
    setKpiSource('Laporan Progres Mitra & Verifikasi Petugas Lapangan');
    setKpiModalProgramId(programId);
  };

  const openEditKpiModal = (kpi: PpmKpiItem) => {
    setEditingKpiId(kpi.id);
    setKpiName(kpi.indicatorName);
    setKpiDefinition(kpi.definition);
    setKpiUnit(kpi.unit);
    setKpiBaseline(kpi.baseline);
    setKpiTarget(kpi.target);
    setKpiPeriod(kpi.period);
    setKpiSource(kpi.dataSource);
    setKpiModalProgramId(kpi.programId);
  };

  const openAddRkapModal = (programId: string) => {
    setEditingRkapId(null);
    setRkYear('2026');
    setRkVersion('v1.0');
    setRkUnit(UNIT_BIDANG_OPTIONS[0]);
    setRkQuarter('TW I – TW III');
    setRkBudget('');
    setRkBreakdown('');
    setRkRevisionNote('');
    setRkapModalProgramId(programId);
  };

  const openEditRkapModal = (rkap: PpmRkapItem) => {
    setEditingRkapId(rkap.id);
    setRkYear(rkap.fiscalYear);
    setRkVersion(rkap.versionNo);
    setRkUnit(rkap.unitBidang);
    setRkQuarter(rkap.quarterPlan);
    setRkBudget(String(rkap.allocatedBudget));
    setRkBreakdown(rkap.activityBreakdown);
    setRkRevisionNote(rkap.revisionNote || '');
    setRkapModalProgramId(rkap.programId);
  };

  const fillDummyKpiForProgram = (prg: PpmProgramPlan) => {
    const templates = [
      {
        name: `Peningkatan Kapasitas / Pendapatan Peserta ${prg.pilar}`,
        def: `Persentase kenaikan pendapatan atau kapasitas produktif peserta program "${prg.title}" dibanding baseline awal.`,
        unit: '%',
        baseline: '0%',
        target: `+${pickRandom([25, 30, 35, 40])}%`
      },
      {
        name: 'Jumlah Penerima Manfaat Aktif Terlatih',
        def: `Total penerima manfaat di ${prg.locationDetail} yang menyelesaikan pendampingan dan aktif mengelola kegiatan.`,
        unit: 'Orang',
        baseline: '0 Orang',
        target: `${prg.targetBeneficiaries} Orang`
      },
      {
        name: 'Unit Usaha / Sarana Produktif Beroperasi Mandiri',
        def: 'Jumlah unit usaha atau sarana sosial yang beroperasi aktif minimal 6 bulan pascaserah terima.',
        unit: 'Unit',
        baseline: '0 Unit',
        target: `${pickRandom([2, 3, 4])} Unit`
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

  const handleSaveKpiForProgram = async () => {
    const prg = flow.programs.find((p) => p.id === kpiModalProgramId);
    if (!prg) return;
    if (!kpiName.trim() || !kpiTarget.trim()) {
      setFeedback({ type: 'err', text: 'Lengkapi nama indikator KPI dan target capaian.' });
      return;
    }
    const existingKpis = flow.kpiItems || [];
    let nextKpis: PpmKpiItem[];
    let msg = '';

    if (editingKpiId) {
      nextKpis = existingKpis.map((k) =>
        k.id === editingKpiId
          ? {
              ...k,
              indicatorName: kpiName.trim(),
              definition: kpiDefinition.trim() || 'Indikator keberhasilan pelaksanaan program.',
              unit: kpiUnit.trim() || 'Orang',
              baseline: kpiBaseline.trim() || '0',
              target: kpiTarget.trim(),
              period: kpiPeriod.trim() || 'Semester II 2026',
              dataSource: kpiSource.trim() || 'Laporan Mitra & Survei Lapangan'
            }
          : k
      );
      msg = `Indikator KPI "${kpiName.trim()}" pada program "${prg.title}" berhasil diperbarui.`;
    } else {
      const seq = String(existingKpis.length + 1).padStart(2, '0');
      const item: PpmKpiItem = {
        id: `kpi-${Date.now()}`,
        code: `KPI-2026-${seq}`,
        programId: prg.id,
        programTitle: prg.title,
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
      nextKpis = [item, ...existingKpis];
      msg = `Indikator KPI "${item.indicatorName}" ditambahkan ke program "${prg.title}".`;
    }

    const nextPrograms = !prg.targetKpi
      ? flow.programs.map((p) =>
          p.id === prg.id ? { ...p, targetKpi: `${kpiName.trim()}: ${kpiTarget.trim()}` } : p
        )
      : flow.programs;

    await persistFlow({ ...flow, programs: nextPrograms, kpiItems: nextKpis }, msg);
    setKpiModalProgramId(null);
    setEditingKpiId(null);
    setKpiName('');
    setKpiDefinition('');
    setKpiTarget('');
  };

  const handleDeleteKpi = async (kpiId: string) => {
    const nextKpis = (flow.kpiItems || []).filter((k) => k.id !== kpiId);
    await persistFlow({ ...flow, kpiItems: nextKpis }, 'Indikator KPI dihapus.');
  };

  const fillDummyRkapForProgram = (prg: PpmProgramPlan) => {
    const budget = pickRandom([75, 100, 125, 150, 200, 250, 300]) * 1_000_000;
    setRkYear('2026');
    setRkVersion('v1.0');
    setRkUnit(pickRandom(UNIT_BIDANG_OPTIONS));
    setRkQuarter(pickRandom(['TW I – TW II', 'TW I – TW III', 'TW II – TW IV']));
    setRkBudget(String(budget));
    setRkBreakdown(
      `Alokasi anggaran untuk "${prg.title}" (${prg.region}): 40% sarana/prasarana utama, 35% pelatihan & pendampingan teknis, 15% penguatan kelembagaan, 10% monitoring & evaluasi.`
    );
    setRkRevisionNote('Usulan awal alokasi anggaran RKAP program.');
  };

  const handleSaveRkapForProgram = async () => {
    const prg = flow.programs.find((p) => p.id === rkapModalProgramId);
    if (!prg) return;
    const budgetNum = parseRupiahInput(rkBudget);
    if (!budgetNum || !rkBreakdown.trim()) {
      setFeedback({ type: 'err', text: 'Lengkapi alokasi anggaran (Rp) dan rincian kegiatan RKAP.' });
      return;
    }
    const existingRkaps = flow.rkapItems || [];
    let nextRkaps: PpmRkapItem[];
    let msg = '';

    if (editingRkapId) {
      nextRkaps = existingRkaps.map((r) =>
        r.id === editingRkapId
          ? {
              ...r,
              fiscalYear: rkYear,
              versionNo: rkVersion.trim() || r.versionNo,
              unitBidang: rkUnit,
              quarterPlan: rkQuarter,
              allocatedBudget: budgetNum,
              activityBreakdown: rkBreakdown.trim(),
              revisionNote: rkRevisionNote.trim() || r.revisionNote,
              updatedAt: new Date().toISOString().slice(0, 10),
              updatedBy: approverName
            }
          : r
      );
      msg = `Alokasi RKAP pada program "${prg.title}" berhasil diperbarui (${formatRupiahFull(budgetNum)}).`;
    } else {
      const seq = String(existingRkaps.length + 1).padStart(2, '0');
      const item: PpmRkapItem = {
        id: `rkap-${Date.now()}`,
        code: `RKAP-${rkYear}-${seq}`,
        fiscalYear: rkYear,
        versionNo: rkVersion.trim() || 'v1.0',
        programId: prg.id,
        programTitle: prg.title,
        pilar: prg.pilar,
        region: prg.region,
        unitBidang: rkUnit,
        quarterPlan: rkQuarter,
        allocatedBudget: budgetNum,
        activityBreakdown: rkBreakdown.trim(),
        revisionNote: rkRevisionNote.trim() || undefined,
        status: 'Draft',
        updatedAt: new Date().toISOString().slice(0, 10),
        updatedBy: approverName
      };
      nextRkaps = [item, ...existingRkaps];
      msg = `Alokasi RKAP ${item.code} (${formatRupiahFull(budgetNum)}) ditambahkan ke program "${prg.title}".`;
    }

    const nextPrograms = flow.programs.map((p) =>
      p.id === prg.id
        ? {
            ...p,
            budgetRkap: nextRkaps
              .filter((r) => r.programId === prg.id)
              .reduce((sum, r) => sum + (r.allocatedBudget || 0), 0)
          }
        : p
    );

    await persistFlow({ ...flow, programs: nextPrograms, rkapItems: nextRkaps }, msg);
    setRkapModalProgramId(null);
    setEditingRkapId(null);
    setRkBudget('');
    setRkBreakdown('');
  };

  const handleDeleteRkap = async (rkapId: string, programId: string) => {
    const nextRkaps = (flow.rkapItems || []).filter((r) => r.id !== rkapId);
    const nextPrograms = flow.programs.map((p) =>
      p.id === programId
        ? {
            ...p,
            budgetRkap: nextRkaps
              .filter((r) => r.programId === programId)
              .reduce((sum, r) => sum + (r.allocatedBudget || 0), 0)
          }
        : p
    );
    await persistFlow(
      { ...flow, programs: nextPrograms, rkapItems: nextRkaps },
      'Alokasi RKAP dihapus.'
    );
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-base text-slate-600">
        Memuat data perencanaan program...
      </div>
    );
  }

  // =========================================================================
  // MODAL DETAIL PROGRAM PERENCANAAN
  // =========================================================================
  const activeProgramModal = activeProgram
    ? (() => {
        const prg = activeProgram;
        const draft = rkapDrafts[prg.id] || {
          budget: prg.budgetRkap ? String(prg.budgetRkap) : '',
          kpi: prg.targetKpi || '',
          beneficiaries: prg.targetBeneficiaries ? String(prg.targetBeneficiaries) : ''
        };

        const linkedRoadmap = (flow.roadmaps || []).find((rm) => rm.id === prg.roadmapId);
        const smIds = prg.socialMappingIds?.length
          ? prg.socialMappingIds
          : prg.socialMappingId
          ? [prg.socialMappingId]
          : [];
        const linkedSms = (flow.socialMappings || []).filter((sm) => smIds.includes(sm.id));
        const linkedKpis = (flow.kpiItems || []).filter((k) => k.programId === prg.id);
        const linkedRkaps = (flow.rkapItems || []).filter((r) => r.programId === prg.id);
        const totalProgramRkap = linkedRkaps.reduce((sum, r) => sum + (r.allocatedBudget || 0), 0);

        return (
          <PlanningFormModal
            open={true}
            title={`Detail Program · ${prg.code}`}
            maxWidthClass="max-w-[95vw] xl:max-w-[1520px] h-[90vh]"
            bodyClassName="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden text-sm"
            onClose={() => {
              setSelectedProgramId(null);
              setDetailTab('program');
              updateUrlParams({ program: null });
              setFeedback(null);
            }}
            headerExtra={<StatusBadge value={prg.status} />}
            stickySubheader={
              <>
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

                <div>
                  <div className="text-sm font-medium text-slate-500">
                    {prg.code} · {prg.pilar} · {prg.mechanism}
                  </div>
                  <h2 className="mt-0.5 text-xl font-bold text-slate-950">{prg.title}</h2>
                </div>

                {/* Panel Aksi & Approval (Fixed di Atas Tab Program / KPI / RKAP) */}
                  {(prg.status === 'Draft Program' || prg.status === 'Perlu Revisi') && (() => {
                    const hasKpi = linkedKpis.length > 0;
                    const hasRkap = linkedRkaps.some((r) => (r.allocatedBudget || 0) > 0);
                    const readyForReview = hasKpi && hasRkap;
                    return (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2.5 py-1 rounded-md font-semibold ${
                                hasKpi
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              KPI: {hasKpi ? `${linkedKpis.length} indikator` : 'Belum diisi'}
                            </span>
                            <span
                              className={`px-2.5 py-1 rounded-md font-semibold ${
                                hasRkap
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              RKAP:{' '}
                              {hasRkap ? formatRupiahFull(totalProgramRkap) : 'Belum diisi'}
                            </span>
                            {!readyForReview ? (
                              <span className="text-amber-800 font-medium">
                                Lengkapi KPI & RKAP untuk kirim ke Review Substansi.
                              </span>
                            ) : (
                              <span className="text-emerald-800 font-medium">
                                Siap diajukan ke Review Substansi.
                              </span>
                            )}
                          </div>
                          {canPlan ? (
                            <button
                              type="button"
                              disabled={saving || !readyForReview}
                              onClick={() => handleSubmitDraftToSubstanceReview(prg)}
                              className={`px-4 py-2 rounded-lg font-semibold ${
                                readyForReview
                                  ? 'bg-[#0B1F33] hover:bg-[#132F4C] text-white cursor-pointer'
                                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {prg.status === 'Perlu Revisi'
                                ? 'Simpan Revisi & Kirim ke Review Substansi'
                                : 'Kirim ke Review Substansi'}
                            </button>
                          ) : (
                            <span className="text-slate-600">
                              Menunggu PIC Perencanaan (<code>perencanaan</code>).
                            </span>
                          )}
                        </div>
                        {canPlan && prg.status === 'Perlu Revisi' && (
                          <input
                            type="text"
                            value={reviewNotes[prg.id] || ''}
                            onChange={(e) =>
                              setReviewNotes((prev) => ({ ...prev, [prg.id]: e.target.value }))
                            }
                            placeholder="Catatan perubahan versi revisi (disimpan ke riwayat perubahan)"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                          />
                        )}
                      </div>
                    );
                  })()}

                  {prg.status === 'Review Substansi' && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5 text-sm">
                      <div className="font-semibold text-slate-950">
                        Review Substansi (Masukan BI, BK, KEU, SPI/MR)
                      </div>
                      {canSubstanceReview ? (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={reviewNotes[prg.id] || ''}
                            onChange={(e) =>
                              setReviewNotes((prev) => ({ ...prev, [prg.id]: e.target.value }))
                            }
                            placeholder="Catatan review substansi (wajib jika kembalikan revisi)"
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2"
                          />
                          <div className="flex flex-wrap gap-2 flex-shrink-0">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleSubstanceDecision(prg, false)}
                              className="px-3.5 py-2 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 font-semibold cursor-pointer"
                            >
                              Kembalikan Revisi
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleSubstanceDecision(prg, true)}
                              className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer"
                            >
                              Lolos → Review Kadiv
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-slate-600">
                          Menunggu Review Substansi oleh Reviewer (<code>reviewer</code>) atau Bidang
                          Implementasi (<code>implementasi</code>).
                        </p>
                      )}
                    </div>
                  )}

                  {prg.status === 'Review Kepala Divisi' && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5 text-sm">
                      <div className="font-semibold text-slate-950">Review Kepala Divisi</div>
                      {canKadivReview ? (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={reviewNotes[prg.id] || ''}
                            onChange={(e) =>
                              setReviewNotes((prev) => ({ ...prev, [prg.id]: e.target.value }))
                            }
                            placeholder="Catatan review Kepala Divisi (wajib jika minta revisi)"
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2"
                          />
                          <div className="flex flex-wrap gap-2 flex-shrink-0">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleKadivDecision(prg, false)}
                              className="px-3.5 py-2 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 font-semibold cursor-pointer"
                            >
                              Minta Revisi
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleKadivDecision(prg, true)}
                              className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer"
                            >
                              Setujui → Direksi
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-slate-600">
                          Menunggu review Kepala Divisi (<code>kadiv</code>).
                        </p>
                      )}
                    </div>
                  )}

                  {prg.status === 'Persetujuan Direksi' && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5 text-sm">
                      <div className="font-semibold text-slate-950">
                        Persetujuan Direksi / Komite
                      </div>
                      {canDireksiApprove ? (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={reviewNotes[prg.id] || ''}
                            onChange={(e) =>
                              setReviewNotes((prev) => ({ ...prev, [prg.id]: e.target.value }))
                            }
                            placeholder="Catatan persetujuan Direksi / Komite"
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2"
                          />
                          <div className="flex flex-wrap gap-2 flex-shrink-0">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleDireksiDecision(prg, false)}
                              className="px-3.5 py-2 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 font-semibold cursor-pointer"
                            >
                              Minta Revisi
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleDireksiDecision(prg, true)}
                              className="px-4 py-2 rounded-lg bg-emerald-800 text-white font-semibold cursor-pointer"
                            >
                              Setujui Program & Anggaran
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-slate-600">
                          Menunggu persetujuan Direksi / Komite (<code>direksi</code>).
                        </p>
                      )}
                    </div>
                  )}

                  {prg.status === 'Disetujui Direksi' && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="text-emerald-950 font-medium">
                        Disetujui Direksi. Siap dipublikasikan ke modul Implementasi & Portal
                        Pemohon.
                      </span>
                      {canPublishImplementasi ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handlePublish(prg)}
                          className="px-4 py-2 rounded-lg bg-[#0B1F33] text-white font-semibold cursor-pointer"
                        >
                          Publikasikan ke Implementasi
                        </button>
                      ) : (
                        <span className="text-slate-600">
                          Menunggu Bidang Implementasi (<code>implementasi</code>).
                        </span>
                      )}
                    </div>
                  )}

                  {isPublishedStatus(prg.status) && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900 font-medium">
                      Sudah dipublikasikan dan aktif di menu Implementasi → PPM serta Portal
                      Pemohon.
                    </div>
                  )}

                  {/* 3 Tab: Program, KPI, RKAP */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {(
                      [
                        { id: 'program', label: 'Program' },
                        { id: 'kpi', label: `KPI (${linkedKpis.length})` },
                        { id: 'rkap', label: `RKAP (${linkedRkaps.length})` }
                      ] as const
                    ).map((t) => {
                      const active = detailTab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setDetailTab(t.id)}
                          className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0B1F33] text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
              </>
            }
          >
              {/* Sisi Kiri (80%): Konten Tab Program / KPI / RKAP — scroll terpisah */}
              <div className="lg:w-4/5 flex-1 min-h-0 overflow-y-auto p-6 space-y-5 min-w-0">

                {/* ==================== TAB KPI ==================== */}
                {detailTab === 'kpi' && (
                  <div className="space-y-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-950">
                          Daftar Indikator KPI Program ({linkedKpis.length})
                        </div>
                        <p className="text-slate-600">
                          Indikator keberhasilan yang ditetapkan untuk program ini dan mengalir ke
                          Implementasi & Evaluasi.
                        </p>
                      </div>
                      {canPlan &&
                        (prg.status === 'Draft Program' || prg.status === 'Perlu Revisi') && (
                          <button
                            type="button"
                            onClick={() => openAddKpiModal(prg.id)}
                            className="px-3.5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Tambah KPI</span>
                          </button>
                        )}
                    </div>

                    {linkedKpis.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-slate-600">
                        Belum ada indikator KPI untuk program ini. Klik{' '}
                        <strong>Tambah KPI</strong> untuk menetapkan indikator & target.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {linkedKpis.map((k) => (
                          <div
                            key={k.id}
                            className="rounded-xl border border-slate-200 bg-white p-4 flex items-start justify-between gap-3"
                          >
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-slate-500 font-semibold">
                                  {k.code}
                                </span>
                                <span className="font-bold text-slate-950 text-base">
                                  {k.indicatorName}
                                </span>
                              </div>
                              <p className="text-slate-700">{k.definition}</p>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600 pt-1">
                                <span>
                                  <strong>Baseline → Target:</strong> {k.baseline} →{' '}
                                  <span className="text-emerald-700 font-semibold">
                                    {k.target}
                                  </span>{' '}
                                  ({k.unit})
                                </span>
                                <span>
                                  <strong>Periode:</strong> {k.period}
                                </span>
                                <span>
                                  <strong>Sumber Data:</strong> {k.dataSource}
                                </span>
                              </div>
                            </div>
                            {canPlan &&
                              (prg.status === 'Draft Program' || prg.status === 'Perlu Revisi') && (
                                <div className="inline-flex items-center gap-1 flex-shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openEditKpiModal(k)}
                                    className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                    title="Edit KPI"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteKpi(k.id)}
                                    className="p-2 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                    title="Hapus KPI"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ==================== TAB RKAP ==================== */}
                {detailTab === 'rkap' && (
                  <div className="space-y-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-950">
                          Daftar Alokasi RKAP Program ({linkedRkaps.length}) · Total{' '}
                          {formatRupiahFull(totalProgramRkap)}
                        </div>
                        <p className="text-slate-600">
                          Rincian alokasi anggaran resmi program per bidang dan triwulan.
                        </p>
                      </div>
                      {canPlan &&
                        (prg.status === 'Draft Program' || prg.status === 'Perlu Revisi') && (
                          <button
                            type="button"
                            onClick={() => openAddRkapModal(prg.id)}
                            className="px-3.5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Tambah RKAP</span>
                          </button>
                        )}
                    </div>

                    {linkedRkaps.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-slate-600">
                        Belum ada alokasi anggaran RKAP untuk program ini. Klik{' '}
                        <strong>Tambah RKAP</strong> untuk menyusun anggaran.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {linkedRkaps.map((r) => (
                          <div
                            key={r.id}
                            className="rounded-xl border border-slate-200 bg-white p-4 flex items-start justify-between gap-3"
                          >
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-semibold text-slate-700">
                                  {r.code} ({r.versionNo})
                                </span>
                                <span className="font-bold text-slate-950 text-base">
                                  {formatRupiahFull(r.allocatedBudget)}
                                </span>
                                <StatusBadge value={r.status} />
                              </div>
                              <div className="text-slate-700">
                                <strong>{r.unitBidang}</strong> · Tahun Buku {r.fiscalYear} ·{' '}
                                {r.quarterPlan}
                              </div>
                              <p className="text-slate-600">{r.activityBreakdown}</p>
                            </div>
                            {canPlan &&
                              (prg.status === 'Draft Program' || prg.status === 'Perlu Revisi') && (
                                <div className="inline-flex items-center gap-1 flex-shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openEditRkapModal(r)}
                                    className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                    title="Edit RKAP"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRkap(r.id, prg.id)}
                                    className="p-2 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                    title="Hapus RKAP"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ==================== TAB PROGRAM ==================== */}
                {detailTab === 'program' && (
                  <div className="space-y-5">

          <p className="text-sm text-slate-700 leading-relaxed">{prg.activitySummary}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm bg-slate-50 rounded-lg p-4">
            <div>
              <span className="text-slate-500 block">Lokasi & Jadwal</span>
              <span className="font-medium text-slate-900">
                {prg.locationDetail}, {prg.region} ({prg.startDate} s.d. {prg.endDate})
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Anggaran RKAP</span>
              <span className="font-bold text-slate-950">
                {prg.budgetRkap > 0 ? formatRupiahFull(prg.budgetRkap) : 'Belum ditentukan'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Target Penerima Manfaat</span>
              <span className="font-semibold text-slate-950">
                {prg.targetBeneficiaries.toLocaleString('id-ID')} orang
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Target / KPI</span>
              <span className="font-medium text-slate-900">
                {prg.targetKpi || 'Belum ditentukan'}
              </span>
            </div>
            <div className="sm:col-span-2 lg:col-span-4 pt-2 border-t border-slate-200 text-slate-700">
              <span className="font-semibold text-slate-900">Kriteria Calon Mitra:</span>{' '}
              {prg.criteria}
            </div>
          </div>

          {(prg.tocInput ||
            prg.tocOutput ||
            prg.tocOutcome ||
            prg.tocImpact ||
            prg.assumptions ||
            prg.risks) && (
            <div className="rounded-lg border border-slate-200 bg-[#FAFAF8] p-4 space-y-2 text-sm">
              <div className="font-semibold text-slate-950">Theory of Change / LogFrame</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-slate-700">
                {prg.tocInput && (
                  <div>
                    <strong className="text-slate-900">Input:</strong> {prg.tocInput}
                  </div>
                )}
                {prg.tocOutput && (
                  <div>
                    <strong className="text-slate-900">Output:</strong> {prg.tocOutput}
                  </div>
                )}
                {prg.tocOutcome && (
                  <div>
                    <strong className="text-slate-900">Outcome:</strong> {prg.tocOutcome}
                  </div>
                )}
                {prg.tocImpact && (
                  <div>
                    <strong className="text-slate-900">Impact:</strong> {prg.tocImpact}
                  </div>
                )}
                {prg.assumptions && (
                  <div>
                    <strong className="text-slate-900">Asumsi:</strong> {prg.assumptions}
                  </div>
                )}
                {prg.risks && (
                  <div>
                    <strong className="text-slate-900">Risiko & Mitigasi:</strong> {prg.risks}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-slate-700">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="font-semibold text-slate-900">Roadmap Acuan</div>
              {linkedRoadmap ? (
                <div className="mt-1">
                  <span className="font-mono font-semibold">{linkedRoadmap.code}</span> —{' '}
                  {linkedRoadmap.title} ({linkedRoadmap.period})
                </div>
              ) : (
                <div className="mt-1 text-slate-500">Belum ditautkan ke Roadmap</div>
              )}
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="font-semibold text-slate-900">
                Social Mapping Dasar ({linkedSms.length})
              </div>
              {linkedSms.length > 0 ? (
                <ul className="mt-1 space-y-1">
                  {linkedSms.map((sm) => (
                    <li key={sm.id}>
                      <span className="font-mono font-semibold">{sm.code}</span> —{' '}
                      {sm.title || sm.district} ({sm.district}, {sm.region} · Skor{' '}
                      {sm.priorityScore})
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-1 text-slate-500">Belum ditautkan ke Social Mapping</div>
              )}
            </div>
          </div>

                  </div>
                )}
              </div>

              {/* Sisi Kanan: Riwayat Approval langsung dari prg.history[] — scroll terpisah */}
              <aside className="lg:w-[320px] xl:w-[340px] flex-shrink-0 min-h-0 overflow-y-auto p-5 lg:border-l lg:border-slate-200 bg-[#FAFAF8]/60 space-y-3 text-sm">
                <div className="font-bold text-slate-950">Riwayat Approval</div>
                {(() => {
                  const items = [...(prg.history || [])].sort(
                    (a, b) =>
                      (b.timestampMs || parseTimestampMs(b.actedAt)) -
                      (a.timestampMs || parseTimestampMs(a.actedAt))
                  );
                  const toneClass: Record<PpmProgramApprovalLog['tone'], string> = {
                    emerald: 'border-emerald-200 bg-emerald-50/80',
                    rose: 'border-rose-200 bg-rose-50/80',
                    amber: 'border-amber-200 bg-amber-50/80',
                    slate: 'border-slate-200 bg-white'
                  };
                  if (items.length === 0) {
                    return <div className="text-slate-500">Belum ada riwayat approval.</div>;
                  }
                  return (
                    <div className="space-y-2.5">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className={`rounded-lg border p-3 space-y-1 ${toneClass[item.tone]}`}
                        >
                          <div className="font-semibold text-slate-900">{item.stage}</div>
                          <div className="font-medium text-slate-800">
                            {item.decision} · {item.actorName}
                          </div>
                          <div className="text-slate-500 font-mono">{item.actedAt}</div>
                          {item.note && (
                            <p className="text-slate-700 pt-1 border-t border-slate-200/70">
                              {item.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </aside>
          </PlanningFormModal>
        );
      })()
    : null;

  // =========================================================================
  // HALAMAN AWAL: TABEL DAFTAR PROGRAM PERENCANAAN
  // =========================================================================
  return (
    <div className="space-y-6">
      {onNavigateSubmodule && (
        <PlanningFlowStepper
          activeSubmodule="program"
          counts={{
            roadmaps: (flow.roadmaps || []).length,
            socialMappings: (flow.socialMappings || []).length,
            programs: flow.programs.length,
            rkapItems: (flow.rkapItems || []).length,
            kpiItems: (flow.kpiItems || []).length
          }}
          onNavigate={onNavigateSubmodule}
        />
      )}

      <StatStrip
        stats={[
          { label: 'Draft / Revisi', value: String(counts.draft), note: 'Disusun & direvisi BP' },
          {
            label: 'Review Substansi & Kadiv',
            value: String(counts.substansi + counts.kadiv),
            note: `${counts.substansi} substansi · ${counts.kadiv} Kadiv`
          },
          { label: 'Persetujuan Direksi', value: String(counts.direksi), note: 'Menunggu persetujuan akhir' },
          {
            label: 'Dipublikasikan',
            value: String(counts.published),
            note: counts.ready > 0 ? `${counts.ready} siap dipublikasikan` : 'Aktif di Implementasi'
          }
        ]}
      />

      {feedback && (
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

      {/* Filter & Tombol Aksi */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              'Semua',
              'Draft / Revisi',
              'Review Substansi',
              'Review Kadiv',
              'Persetujuan Direksi',
              'Siap Publikasi',
              'Dipublikasikan'
            ] as StatusFilter[]
          ).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium border cursor-pointer ${
                statusFilter === tab
                  ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari program atau wilayah..."
              className="pl-9 pr-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:border-slate-900 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Muat Ulang</span>
          </button>
          {canPlan && (
            <button
              type="button"
              onClick={() => setShowNewForm(true)}
              className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Program</span>
            </button>
          )}
        </div>
      </div>

      {/* Modal Buat Program Baru */}
      <PlanningFormModal
        open={showNewForm && canPlan}
        title="Susun Program PPM Baru"
        onClose={() => setShowNewForm(false)}
        headerExtra={
          <button
            type="button"
            onClick={handleFillDummyProgram}
            className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#072924]" />
            <span>Dummy Program</span>
          </button>
        }
      >

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="md:col-span-2">
              <label className="block font-medium text-slate-800 mb-1">
                Referensi Roadmap
              </label>
              <select
                value={prgRoadmapId}
                onChange={(e) => {
                  const id = e.target.value;
                  setPrgRoadmapId(id);
                  // Reset/filter Social Mapping agar hanya menyisakan yang terhubung ke Roadmap terpilih
                  setPrgSocialMappingIds((prev) =>
                    id
                      ? prev.filter((smId) =>
                          (flow.socialMappings || []).some(
                            (sm) => sm.id === smId && sm.roadmapId === id
                          )
                        )
                      : []
                  );
                  const rm = (flow.roadmaps || []).find((x) => x.id === id);
                  if (rm) setPrgPilar(rm.priorityPilar);
                }}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base bg-white"
              >
                <option value="">
                  {(flow.roadmaps || []).length > 0
                    ? '-- Pilih Roadmap Acuan --'
                    : '-- Belum ada Roadmap (buat di tab Roadmap terlebih dahulu) --'}
                </option>
                {(flow.roadmaps || []).map((rm) => {
                  const smCount = (flow.socialMappings || []).filter(
                    (sm) => sm.roadmapId === rm.id
                  ).length;
                  return (
                    <option key={rm.id} value={rm.id}>
                      {rm.code} — {rm.title} ({rm.priorityPilar} · {smCount} Social Mapping)
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block font-medium text-slate-800 mb-1.5">
                Referensi Social Mapping — sesuai Roadmap terpilih (bisa pilih lebih dari satu)
              </label>
              {!prgRoadmapId ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-slate-500">
                  Pilih <strong>Referensi Roadmap</strong> terlebih dahulu untuk menampilkan daftar
                  Social Mapping yang terkait.
                </div>
              ) : (() => {
                const roadmapSms = (flow.socialMappings || []).filter(
                  (sm) => sm.roadmapId === prgRoadmapId
                );
                if (roadmapSms.length === 0) {
                  return (
                    <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50/70 px-3.5 py-2.5 text-amber-800">
                      Belum ada Social Mapping yang terhubung ke Roadmap ini. Tambahkan di tab{' '}
                      <strong>Social Mapping</strong> dengan memilih Roadmap ini terlebih dahulu.
                    </div>
                  );
                }
                return (
                  <div className="flex flex-wrap gap-2">
                    {roadmapSms.map((sm) => {
                      const active = prgSocialMappingIds.includes(sm.id);
                      const linkedPrograms = (flow.programs || []).filter(
                        (p) =>
                          p.socialMappingId === sm.id ||
                          (p.socialMappingIds || []).includes(sm.id)
                      );
                      return (
                        <button
                          key={sm.id}
                          type="button"
                          onClick={() => {
                            const next = active
                              ? prgSocialMappingIds.filter((x) => x !== sm.id)
                              : [...prgSocialMappingIds, sm.id];
                            setPrgSocialMappingIds(next);
                            if (!active && next.length === 1) {
                              setPrgRegion(sm.region);
                              setPrgLocation(`${sm.district}, ${sm.region}`);
                              setPrgPilar(sm.recommendedPilar);
                            }
                          }}
                          className={`px-3 py-1.5 rounded-lg border text-sm font-medium text-left cursor-pointer inline-flex flex-wrap items-center gap-1.5 ${
                            active
                              ? 'bg-[#072924] text-white border-[#072924]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <span>
                            {sm.code} · {sm.title || `${sm.district}, ${sm.region}`} (Skor{' '}
                            {sm.priorityScore})
                          </span>
                          {linkedPrograms.length > 0 && (
                            <span
                              className={`text-xs px-1.5 py-0.5 rounded font-semibold ${
                                active
                                  ? 'bg-white/15 text-emerald-100'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              Program: {linkedPrograms.map((p) => p.code).join(', ')}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            <div className="md:col-span-2">
              <label className="block font-medium text-slate-800 mb-1">Nama Program *</label>
              <input
                type="text"
                value={prgTitle}
                onChange={(e) => setPrgTitle(e.target.value)}
                placeholder="Contoh: Pengolahan Hasil Kebun Sawah Belinyu"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-800 mb-1">Pilar</label>
              <select
                value={prgPilar}
                onChange={(e) => setPrgPilar(e.target.value)}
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
              <label className="block font-medium text-slate-800 mb-1">Mekanisme Mitra</label>
              <select
                value={prgMechanism}
                onChange={(e) => setPrgMechanism(e.target.value as PpmMechanism)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base bg-white"
              >
                <option value="Pengajuan Terbuka">Pengajuan Terbuka (via Portal Pemohon)</option>
                <option value="Penetapan Langsung">Penetapan Langsung oleh PT Timah</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-800 mb-1">Wilayah</label>
              <select
                value={prgRegion}
                onChange={(e) => setPrgRegion(e.target.value)}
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
              <label className="block font-medium text-slate-800 mb-1">Detail Lokasi</label>
              <input
                type="text"
                value={prgLocation}
                onChange={(e) => setPrgLocation(e.target.value)}
                placeholder="Contoh: Kecamatan Belinyu"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-800 mb-1">Jadwal Mulai</label>
              <input
                type="date"
                value={prgStart}
                onChange={(e) => setPrgStart(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-800 mb-1">Jadwal Selesai</label>
              <input
                type="date"
                value={prgEnd}
                onChange={(e) => setPrgEnd(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium text-slate-800 mb-1">
                Target Penerima Manfaat (Orang)
              </label>
              <IntegerInput
                value={prgBeneficiaries}
                onValueChange={setPrgBeneficiaries}
                placeholder="1.000"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium text-slate-800 mb-1">Uraian Kegiatan *</label>
              <textarea
                rows={2}
                value={prgActivity}
                onChange={(e) => setPrgActivity(e.target.value)}
                placeholder="Jelaskan kegiatan utama yang direncanakan."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium text-slate-800 mb-1">Target / KPI Program</label>
              <input
                type="text"
                value={prgKpi}
                onChange={(e) => setPrgKpi(e.target.value)}
                placeholder="Contoh: 50 warga terlatih dan hasil panen meningkat 25%"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium text-slate-800 mb-1">Kriteria Calon Mitra</label>
              <input
                type="text"
                value={prgCriteria}
                onChange={(e) => setPrgCriteria(e.target.value)}
                placeholder="Syarat kelompok atau mitra yang dapat mengajukan."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>

            <div className="md:col-span-2 border-t border-slate-200 pt-3">
              <div className="font-semibold text-slate-900 mb-2">
                Desain Theory of Change / LogFrame (Opsional)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={prgTocInput}
                  onChange={(e) => setPrgTocInput(e.target.value)}
                  placeholder="Input (anggaran, SDM, sarana pendukung)"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={prgTocOutput}
                  onChange={(e) => setPrgTocOutput(e.target.value)}
                  placeholder="Output (keluaran langsung kegiatan)"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={prgTocOutcome}
                  onChange={(e) => setPrgTocOutcome(e.target.value)}
                  placeholder="Outcome (perubahan perilaku/kapasitas mitra)"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={prgTocImpact}
                  onChange={(e) => setPrgTocImpact(e.target.value)}
                  placeholder="Impact (dampak jangka panjang wilayah)"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={prgAssumptions}
                  onChange={(e) => setPrgAssumptions(e.target.value)}
                  placeholder="Asumsi keberhasilan program"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={prgRisks}
                  onChange={(e) => setPrgRisks(e.target.value)}
                  placeholder="Risiko awal & rencana mitigasi"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <span className="text-slate-500">
              Alokasi anggaran resmi ditetapkan berikutnya di menu <strong>RKAP</strong>.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleCreateProgram}
                className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white text-sm font-semibold cursor-pointer"
              >
                Simpan Rancangan Program
              </button>
            </div>
          </div>
      </PlanningFormModal>

      {/* Tabel Daftar Program */}
      {filteredPrograms.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <div className="text-base font-semibold text-slate-900">
            Belum ada program pada status ini
          </div>
          {canPlan && !showNewForm && (
            <button
              type="button"
              onClick={() => setShowNewForm(true)}
              className="px-5 py-2.5 rounded-lg bg-[#0B1F33] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Program PPM Baru</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Kode</th>
                  <th className="py-3 px-4 font-semibold">Program PPM</th>
                  <th className="py-3 px-4 font-semibold">Lokasi</th>
                  <th className="py-3 px-4 font-semibold text-right">Anggaran RKAP</th>
                  <th className="py-3 px-4 font-semibold text-right">Target Penerima</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPrograms.map((prg) => (
                  <tr key={prg.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {prg.code}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-950">{prg.title}</div>
                      <div className="text-slate-500">
                        {prg.pilar} · {prg.mechanism}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      <div>{prg.region}</div>
                      <div className="text-slate-500">{prg.locationDetail}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-slate-950 tabular-nums whitespace-nowrap">
                      {prg.budgetRkap > 0 ? formatRupiahFull(prg.budgetRkap) : 'Belum diisi'}
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-800 tabular-nums whitespace-nowrap">
                      {prg.targetBeneficiaries.toLocaleString('id-ID')} orang
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge value={prg.status} />
                      {prg.status === 'Draft Program' && (() => {
                        const hasK = (flow.kpiItems || []).some((k) => k.programId === prg.id);
                        const hasR = (flow.rkapItems || []).some(
                          (r) => r.programId === prg.id && (r.allocatedBudget || 0) > 0
                        );
                        if (hasK && hasR) return null;
                        const label =
                          !hasK && !hasR
                            ? 'Menunggu KPI & RKAP'
                            : !hasK
                            ? 'Menunggu KPI'
                            : 'Menunggu RKAP';
                        return <div className="text-amber-700 font-medium mt-1">{label}</div>;
                      })()}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProgramId(prg.id);
                          setDetailTab('program');
                          updateUrlParams({ program: prg.id });
                          setFeedback(null);
                          fetchPpmFlow()
                            .then((latest) => {
                              setFlow(latest);
                              onFlowChanged?.(latest);
                            })
                            .catch(() => {});
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeProgramModal}

      {/* Modal Tambah KPI untuk Program */}
      {(() => {
        const prg = flow.programs.find((p) => p.id === kpiModalProgramId) || null;
        if (!prg) return null;
        return (
          <PlanningFormModal
            open={true}
            title={`${editingKpiId ? 'Edit KPI' : 'Tambah KPI'} · ${prg.code}`}
            onClose={() => {
              setKpiModalProgramId(null);
              setEditingKpiId(null);
            }}
            headerExtra={
              <button
                type="button"
                onClick={() => fillDummyKpiForProgram(prg)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#072924]" />
                <span>Dummy KPI</span>
              </button>
            }
          >
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-slate-700">
              <strong className="text-slate-950">Program:</strong> {prg.title} ({prg.region})
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block font-medium text-slate-800 mb-1">Nama Indikator *</label>
                <input
                  type="text"
                  value={kpiName}
                  onChange={(e) => setKpiName(e.target.value)}
                  placeholder="Contoh: Peningkatan Pendapatan Rata-rata Anggota Kelompok"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-medium text-slate-800 mb-1">Definisi Operasional</label>
                <textarea
                  rows={2}
                  value={kpiDefinition}
                  onChange={(e) => setKpiDefinition(e.target.value)}
                  placeholder="Jelaskan cara pengukuran indikator."
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-800 mb-1">Satuan</label>
                <input
                  type="text"
                  value={kpiUnit}
                  onChange={(e) => setKpiUnit(e.target.value)}
                  placeholder="Orang / % / Unit"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-800 mb-1">Periode Pengukuran</label>
                <input
                  type="text"
                  value={kpiPeriod}
                  onChange={(e) => setKpiPeriod(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-800 mb-1">Baseline Awal</label>
                <input
                  type="text"
                  value={kpiBaseline}
                  onChange={(e) => setKpiBaseline(e.target.value)}
                  placeholder="Contoh: 0% atau 0 Orang"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-800 mb-1">Target Capaian *</label>
                <input
                  type="text"
                  value={kpiTarget}
                  onChange={(e) => setKpiTarget(e.target.value)}
                  placeholder="Contoh: +30% atau 60 Orang"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-medium text-slate-800 mb-1">
                  Sumber Data Verifikasi
                </label>
                <input
                  type="text"
                  value={kpiSource}
                  onChange={(e) => setKpiSource(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setKpiModalProgramId(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveKpiForProgram}
                className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
              >
                Simpan KPI
              </button>
            </div>
          </PlanningFormModal>
        );
      })()}

      {/* Modal Tambah RKAP untuk Program */}
      {(() => {
        const prg = flow.programs.find((p) => p.id === rkapModalProgramId) || null;
        if (!prg) return null;
        return (
          <PlanningFormModal
            open={true}
            title={`${editingRkapId ? 'Edit RKAP' : 'Tambah RKAP'} · ${prg.code}`}
            onClose={() => {
              setRkapModalProgramId(null);
              setEditingRkapId(null);
            }}
            headerExtra={
              <button
                type="button"
                onClick={() => fillDummyRkapForProgram(prg)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#072924]" />
                <span>Dummy RKAP</span>
              </button>
            }
          >
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-slate-700">
              <strong className="text-slate-950">Program:</strong> {prg.title} ({prg.region})
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-800 mb-1">Tahun Buku</label>
                <input
                  type="text"
                  value={rkYear}
                  onChange={(e) => setRkYear(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-800 mb-1">Versi RKAP</label>
                <input
                  type="text"
                  value={rkVersion}
                  onChange={(e) => setRkVersion(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-800 mb-1">Cascading per Bidang</label>
                <select
                  value={rkUnit}
                  onChange={(e) => setRkUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base bg-white"
                >
                  {UNIT_BIDANG_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-800 mb-1">
                  Jadwal Pencairan (Triwulan)
                </label>
                <input
                  type="text"
                  value={rkQuarter}
                  onChange={(e) => setRkQuarter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-medium text-slate-800 mb-1">
                  Alokasi Anggaran RKAP (Rp) *
                </label>
                <RupiahInput
                  value={rkBudget}
                  onValueChange={setRkBudget}
                  placeholder="150.000.000"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-medium text-slate-800 mb-1">
                  Rincian Kegiatan & Pos Biaya *
                </label>
                <textarea
                  rows={2}
                  value={rkBreakdown}
                  onChange={(e) => setRkBreakdown(e.target.value)}
                  placeholder="Uraikan rincian penggunaan anggaran per pos kegiatan."
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRkapModalProgramId(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveRkapForProgram}
                className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
              >
                Simpan RKAP
              </button>
            </div>
          </PlanningFormModal>
        );
      })()}
    </div>
  );
};
