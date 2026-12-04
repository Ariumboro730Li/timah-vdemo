import { AdminMenuDef, NavGroupId } from '../types/admin';

export const ADMIN_NAV_GROUPS: { id: NavGroupId; label: string }[] = [
  { id: 'utama', label: 'Ringkasan' },
  { id: 'siklus', label: 'Siklus Program CSR' },
  { id: 'sumberdaya', label: 'Keuangan, Mitra & Dokumen' },
  { id: 'tatakelola', label: 'Tata Kelola & Sistem' }
];

export const ADMIN_MENUS: AdminMenuDef[] = [
  {
    no: 1,
    id: 'dashboard',
    label: 'Dashboard',
    group: 'utama',
    summary: 'Pemantauan eksekutif, manajerial, dan operasional real-time sesuai tingkat kepemimpinan.',
    kakRef: 'Modul 5 KAK',
    submodules: [
      {
        id: 'eksekutif',
        label: 'Dashboard Eksekutif',
        description: 'Ringkasan strategis untuk Direksi & Kepala Divisi: serapan anggaran per pilar, SROI, dan portofolio PUMK.'
      },
      {
        id: 'manajerial',
        label: 'Manajerial',
        description: 'Pemantauan Kepala Bidang: status RAG seluruh program, pipeline proposal, dan deviasi rencana vs realisasi.'
      },
      {
        id: 'operasional',
        label: 'Operasional',
        description: 'Tampilan kerja harian Staf & PIC: antrean verifikasi dokumen, tindak lanjut temuan, dan jadwal kunjungan.'
      }
    ]
  },
  {
    no: 2,
    id: 'perencanaan',
    label: 'Perencanaan',
    group: 'siklus',
    summary: 'Penyusunan peta kebutuhan sosial wilayah, rancangan program, RKAP tahunan, dan indikator KPI.',
    kakRef: 'Modul 1 KAK (P-01..P-11)',
    submodules: [
      {
        id: 'roadmap',
        label: 'Roadmap',
        description: 'Rencana jangka panjang TJSL selaras dengan RJPP perusahaan dan target TPB/SDGs.'
      },
      {
        id: 'social-mapping',
        label: 'Social Mapping',
        description: 'Pemetaan kebutuhan masyarakat Ring 1–3 berbasis data BPS/DTSEN/Podes dan stakeholder kunci.'
      },
      {
        id: 'program',
        label: 'Program',
        description: 'Desain program (ToC/LogFrame), penetapan KPI & RKAP per program, serta alur review dan persetujuan berjenjang.'
      }
    ]
  },
  {
    no: 3,
    id: 'implementasi',
    label: 'Implementasi',
    group: 'siklus',
    summary: 'Eksekusi bantuan PPM reguler, bantuan darurat Charity, dan Program Flagship beserta seleksi & scoring proposalnya.',
    kakRef: 'Modul 2 KAK (2a–2d)',
    submodules: [
      {
        id: 'ppm',
        label: 'PPM',
        description: 'Pelaksanaan program pemberdayaan berbasis kontrak SPK, scoring proposal, progres fisik lapangan, dan serah terima BAST.'
      },
      {
        id: 'charity',
        label: 'Charity',
        description: 'Bantuan sosial kemasyarakatan & jalur cepat darurat bencana (fast-track) lengkap dengan cek anomali.'
      },
      {
        id: 'flagship',
        label: 'Flagship',
        description: 'Program unggulan multi-tahun dengan pengukuran benefit impact, SROI, serta tahapan kenaikan kelas.'
      }
    ]
  },
  {
    no: 4,
    id: 'pumk',
    label: 'Koperasi & PUMK',
    group: 'siklus',
    summary: 'Pembinaan koperasi dan pendanaan modal kerja UMKM dari pengajuan hingga pelunasan & kenaikan kelas.',
    kakRef: 'Modul 3 KAK (K-01..K-12)',
    submodules: [
      {
        id: 'data-mitra',
        label: 'Data Mitra',
        description: 'Registri mitra binaan UMKM & koperasi sehat beserta legalitas AHU/NIB dan status kesiapan bank.'
      },
      {
        id: 'pengajuan',
        label: 'Pengajuan',
        description: 'Antrean permohonan pendanaan PUMK baru yang menunggu verifikasi dokumen dan survei lapangan.'
      },
      {
        id: 'analisis-5c',
        label: 'Analisis 5C',
        description: 'Penilaian kelayakan Character, Capacity, Capital, Condition, Collateral serta rekomendasi plafon.'
      },
      {
        id: 'pinjaman',
        label: 'Pinjaman',
        description: 'Monitoring akad Virtual Account, saldo baki debet, keterlambatan DPD, kolektibilitas, dan restrukturisasi.'
      }
    ]
  },
  {
    no: 5,
    id: 'monev',
    label: 'Monitoring & Evaluasi',
    group: 'siklus',
    summary: 'Pengawasan progres kegiatan, verifikasi kunjungan lapangan, evaluasi dampak, dan pembelajaran berkelanjutan.',
    kakRef: 'Modul 4 KAK (M-01..M-10)',
    submodules: [
      {
        id: 'monitoring-program',
        label: 'Monitoring Program',
        description: 'Pemantauan progres fisik vs keuangan, status RAG, analisis deviasi, dan tindak lanjut lapangan.'
      },
      {
        id: 'kunjungan',
        label: 'Kunjungan',
        description: 'Jadwal dan hasil kunjungan petugas lapangan berbasis geotag koordinat, foto bukti, dan checklist digital.'
      },
      {
        id: 'evaluasi-dampak',
        label: 'Evaluasi Dampak',
        description: 'Evaluasi OECD-DAC, rasio SROI, dan lessons learned yang terhubung kembali ke siklus Perencanaan.'
      }
    ]
  },
  {
    no: 6,
    id: 'anggaran',
    label: 'Anggaran',
    group: 'sumberdaya',
    summary: 'Pengendalian pagu tahunan per pilar, pemantauan komitmen, realisasi biaya, dan pencairan dana.',
    kakRef: 'Modul Pendukung #4',
    submodules: [
      {
        id: 'rencana-anggaran',
        label: 'Rencana Anggaran',
        description: 'Alokasi pagu tahunan per pilar program beserta nilai komitmen dan sisa anggaran tersedia.'
      },
      {
        id: 'realisasi',
        label: 'Realisasi',
        description: 'Perbandingan realisasi penyerapan anggaran terhadap rencana triwulanan dan kode internal SAP.'
      },
      {
        id: 'pencairan',
        label: 'Pencairan',
        description: 'Riwayat dan antrean penerbitan SP2D/SAP ke rekening penerima maupun mitra pelaksana.'
      }
    ]
  },
  {
    no: 7,
    id: 'mitra',
    label: 'Manajemen Mitra',
    group: 'sumberdaya',
    summary: 'Pengelolaan database mitra pelaksana (LSM, kampus, vendor), kelayakan legal, dan evaluasi kinerja.',
    kakRef: 'Modul Pendukung #3',
    submodules: [
      {
        id: 'data-mitra',
        label: 'Data Mitra',
        description: 'Daftar mitra pelaksana dan pendamping lapangan yang bekerja sama dalam eksekusi program.'
      },
      {
        id: 'verifikasi',
        label: 'Verifikasi',
        description: 'Status kelengkapan legalitas badan hukum AHU/NIB, NPWP, dan uji kepatuhan (due diligence).'
      },
      {
        id: 'penilaian',
        label: 'Penilaian',
        description: 'Evaluasi ketepatan waktu, mutu laporan, serta status rekomendasi atau pembinaan mitra.'
      }
    ]
  },
  {
    no: 8,
    id: 'penerima',
    label: 'Manajemen Penerima',
    group: 'sumberdaya',
    summary: 'Buku induk penerima manfaat tunggal (Single Beneficiary Registry) untuk mencegah bantuan ganda.',
    kakRef: 'Modul Pendukung #1 (SBR)',
    submodules: [
      {
        id: 'database-penerima',
        label: 'Database Penerima Manfaat',
        description: 'Identitas tunggal NIK/NPWP lintas program & tahun beserta status deduplikasi, graduasi, dan daftar hitam.'
      }
    ]
  },
  {
    no: 9,
    id: 'dokumen',
    label: 'Dokumen',
    group: 'sumberdaya',
    summary: 'Arsip terpusat seluruh berkas legal dan bukti pelaksanaan dari pengajuan hingga penutupan.',
    kakRef: 'Modul Pendukung #5 & #7',
    submodules: [
      { id: 'proposal', label: 'Proposal', description: 'Berkas proposal PDF yang diunggah pemohon melalui portal eksternal.' },
      { id: 'spk', label: 'SPK', description: 'Surat Perintah Kerja pelaksanaan kegiatan PPM bersama mitra pelaksana.' },
      { id: 'mou', label: 'MoU', description: 'Nota kesepahaman kerja sama strategis lintas instansi dan program unggulan.' },
      { id: 'bast', label: 'BAST', description: 'Berita Acara Serah Terima barang/sarana beserta pencatatan inventaris aset.' },
      { id: 'lpj', label: 'LPJ', description: 'Laporan Pertanggungjawaban penggunaan dana dan bukti dokumentasi lapangan.' }
    ]
  },
  {
    no: 10,
    id: 'persetujuan',
    label: 'Persetujuan',
    group: 'tatakelola',
    summary: 'Kotak masuk keputusan berjenjang sesuai matriks kewenangan nominal dan riwayat pengesahan.',
    kakRef: 'Lampiran B & Pendukung #5',
    submodules: [
      {
        id: 'approval',
        label: 'Approval',
        description: 'Antrean berkas RKAP, seleksi proposal, charity, dan pencairan yang menunggu keputusan pimpinan.'
      },
      {
        id: 'riwayat-persetujuan',
        label: 'Riwayat Persetujuan',
        description: 'Jejak catatan seluruh keputusan yang telah disahkan atau ditolak beserta waktu dan pejabat pengesah.'
      }
    ]
  },
  {
    no: 11,
    id: 'pelaporan',
    label: 'Pelaporan',
    group: 'tatakelola',
    summary: 'Konsolidasi otomatis laporan periodik perusahaan tanpa rekap manual antar-spreadsheet.',
    kakRef: 'M-09 & K-11 KAK',
    submodules: [
      {
        id: 'laporan-csr',
        label: 'Laporan CSR',
        description: 'Laporan realisasi kegiatan PPM & pemberdayaan masyarakat lingkar tambang.'
      },
      {
        id: 'tjsl',
        label: 'TJSL',
        description: 'Laporan kontribusi TPB/SDGs, Sustainability Reporting (GRI), dan kepatuhan regulasi.'
      },
      {
        id: 'pumk',
        label: 'PUMK',
        description: 'Laporan saldo pinjaman, rasio NPL, tingkat kolektibilitas, dan graduasi UMKM binaan.'
      }
    ]
  },
  {
    no: 12,
    id: 'master',
    label: 'Master Data',
    group: 'tatakelola',
    summary: 'Pengaturan data referensi standar yang digunakan seragam di seluruh modul aplikasi.',
    kakRef: 'Modul Pendukung #9',
    submodules: [
      { id: 'wilayah', label: 'Wilayah', description: 'Daftar kabupaten/kota wilayah operasi PT Timah Tbk dan klasifikasi Ring 1–3.' },
      { id: 'kategori', label: 'Kategori', description: 'Kategori program bantuan, pemetaan pilar, dan batas maksimal nominal (sub-limit).' },
      { id: 'program', label: 'Program', description: 'Katalog templat kegiatan standar dan estimasi biaya acuan.' },
      { id: 'kpi', label: 'KPI', description: 'Kamus indikator kinerja standar beserta satuan ukur dan frekuensi pemantauan.' }
    ]
  },
  {
    no: 13,
    id: 'administrasi',
    label: 'Administrasi',
    group: 'tatakelola',
    summary: 'Pengelolaan pengguna lintas portal, definisi peran, aturan hak akses, dan parameter aplikasi.',
    kakRef: 'Bab 12 & Pendukung #9',
    submodules: [
      {
        id: 'user',
        label: 'User',
        description: 'Daftar pengguna Internal, Pemohon, dan Petugas Lapangan yang bersumber langsung dari src/snapshots/user.json.'
      },
      {
        id: 'role',
        label: 'Role',
        description: 'Struktur peran operasional dan pimpinan sesuai pembagian tanggung jawab pada KAK.'
      },
      {
        id: 'permission',
        label: 'Permission',
        description: 'Matriks kewenangan persetujuan nominal, privasi data (UU PDP), dan pembatasan audit.'
      },
      {
        id: 'konfigurasi',
        label: 'Konfigurasi',
        description: 'Parameter aturan aplikasi yang dapat disesuaikan tanpa mengubah kode program.'
      }
    ]
  }
];
