import React from 'react';
import { AdminMenuId, AllAdminSnapshots, JsonRecord } from '../../types/admin';
import {
  ColumnDef,
  formatRupiahCompact,
  KpiStat,
  SimpleDataTable,
  StatStrip
} from './AdminPrimitives';

interface SubmoduleViewSpec {
  title: string;
  subtitle: string;
  stats: KpiStat[];
  columns: ColumnDef[];
  rows: JsonRecord[];
  searchPlaceholder?: string;
  detailTitleKey?: string;
  fieldLabels?: Record<string, string>;
}

function getSubmoduleViewSpec(
  menuId: Exclude<AdminMenuId, 'dashboard'>,
  submoduleId: string,
  snapshots: AllAdminSnapshots
): SubmoduleViewSpec {
  const { user, planning, implementation, pumk, monev, governance } = snapshots;

  switch (menuId) {
    case 'perencanaan': {
      if (submoduleId === 'roadmap') {
        return {
          title: 'Roadmap Jangka Panjang TJSL (P-01)',
          subtitle: 'Sumber: src/snapshots/planning.json',
          stats: [
            { label: 'Total Pilar Roadmap', value: `${planning.roadmap.length} Tema`, note: 'Periode 2025–2029' },
            {
              label: 'Rata-Rata Progres',
              value: `${Math.round(
                planning.roadmap.reduce((s, r) => s + Number(r.progres || 0), 0) /
                  Math.max(1, planning.roadmap.length)
              )}%`,
              note: 'Selaras RJPP & SDGs'
            },
            { label: 'Status Pelaksanaan', value: 'Aktif', note: 'Seluruh wilayah lingkar tambang' }
          ],
          columns: [
            { key: 'periode', label: 'Periode', type: 'mono' },
            { key: 'tema', label: 'Tema Strategis Roadmap' },
            { key: 'pilar', label: 'Pilar' },
            { key: 'sdgs', label: 'Tagging SDGs' },
            { key: 'progres', label: 'Progres', align: 'right', type: 'percent' },
            { key: 'status', label: 'Status', type: 'status' }
          ],
          rows: planning.roadmap,
          detailTitleKey: 'tema'
        };
      }
      if (submoduleId === 'social-mapping') {
        return {
          title: 'Peta Kebutuhan Wilayah / Social Mapping (P-02)',
          subtitle: 'Data kondisi sosial-ekonomi Ring 1–3 & stakeholder kunci (src/snapshots/planning.json)',
          stats: [
            { label: 'Wilayah Terpetakan', value: `${planning.socialMapping.length} Kecamatan` },
            {
              label: 'Prioritas Tinggi',
              value: `${planning.socialMapping.filter((s) => String(s.kategori).includes('Tinggi')).length} Lokasi`
            },
            { label: 'Cakupan Ring 1', value: `${planning.socialMapping.filter((s) => s.ring === 'Ring 1').length} Lokasi` }
          ],
          columns: [
            { key: 'wilayah', label: 'Wilayah / Kecamatan' },
            { key: 'ring', label: 'Zona', type: 'mono' },
            { key: 'indeksKebutuhan', label: 'Indeks Kebutuhan', align: 'right' },
            { key: 'isuPrioritas', label: 'Isu Prioritas' },
            { key: 'kategori', label: 'Prioritas', type: 'status' }
          ],
          rows: planning.socialMapping,
          detailTitleKey: 'wilayah'
        };
      }
      if (submoduleId === 'program') {
        return {
          title: 'Desain & Library Program (P-04, P-06, P-07)',
          subtitle: 'Theory of Change, skor prioritas, standar biaya, serta safeguard risiko',
          stats: [
            { label: 'Rancangan Program', value: `${planning.programs.length} Program` },
            {
              label: 'Total Estimasi Biaya',
              value: formatRupiahCompact(
                planning.programs.reduce((s, p) => s + Number(p.standarBiaya || 0), 0)
              )
            },
            { label: 'Siap Masuk RKAP', value: `${planning.programs.filter((p) => String(p.status).includes('Siap')).length} Program` }
          ],
          columns: [
            { key: 'kode', label: 'Kode', type: 'mono' },
            { key: 'nama', label: 'Nama Program' },
            { key: 'pilar', label: 'Pilar' },
            { key: 'standarBiaya', label: 'Standar Biaya', align: 'right', type: 'currency' },
            { key: 'skorPrioritas', label: 'Skor', align: 'right' },
            { key: 'status', label: 'Status', type: 'status' }
          ],
          rows: planning.programs,
          detailTitleKey: 'nama'
        };
      }
      if (submoduleId === 'rkap') {
        return {
          title: 'Daftar Rencana Kerja & Anggaran (RKAP TJSL · P-05)',
          subtitle: 'Sumber: src/snapshots/planning.json',
          stats: [
            { label: 'Total Item RKAP', value: `${planning.rkap.length} Kegiatan` },
            {
              label: 'Total Pagu RKAP',
              value: formatRupiahCompact(planning.rkap.reduce((s, r) => s + Number(r.pagu || 0), 0))
            },
            {
              label: 'Disahkan Direksi',
              value: `${planning.rkap.filter((r) => String(r.status).includes('Direksi')).length} Kegiatan`
            }
          ],
          columns: [
            { key: 'kode', label: 'Kode RKAP', type: 'mono' },
            { key: 'kegiatan', label: 'Nama Kegiatan' },
            { key: 'bidang', label: 'Bidang' },
            { key: 'wilayah', label: 'Wilayah' },
            { key: 'pagu', label: 'Pagu Anggaran', align: 'right', type: 'currency' },
            { key: 'status', label: 'Status', type: 'status' }
          ],
          rows: planning.rkap,
          detailTitleKey: 'kegiatan'
        };
      }
      return {
        title: 'Penetapan KPI & Baseline Program (P-08)',
        subtitle: 'Indikator terukur yang mengalir ke Implementasi dan Monev',
        stats: [
          { label: 'Indikator KPI', value: `${planning.kpi.length} KPI` },
          { label: 'Status Hijau', value: `${planning.kpi.filter((k) => k.rag === 'Hijau').length} KPI` },
          { label: 'Status Kuning', value: `${planning.kpi.filter((k) => k.rag === 'Kuning').length} KPI` }
        ],
        columns: [
          { key: 'kode', label: 'Kode KPI', type: 'mono' },
          { key: 'program', label: 'Program' },
          { key: 'indikator', label: 'Indikator Kinerja' },
          { key: 'baseline', label: 'Baseline' },
          { key: 'target', label: 'Target' },
          { key: 'capaian', label: 'Capaian' },
          { key: 'rag', label: 'RAG', type: 'status' }
        ],
        rows: planning.kpi,
        detailTitleKey: 'indikator'
      };
    }

    case 'implementasi': {
      if (submoduleId === 'ppm') {
        return {
          title: 'Pelaksanaan Program PPM & Kontrak SPK (Modul 2a)',
          subtitle: 'Sumber: src/snapshots/implementation.json',
          stats: [
            { label: 'Total Kontrak SPK', value: `${implementation.ppm.length} Proyek` },
            {
              label: 'Total Nilai Kontrak',
              value: formatRupiahCompact(implementation.ppm.reduce((s, p) => s + Number(p.anggaran || 0), 0))
            },
            {
              label: 'Selesai & BAST',
              value: `${implementation.ppm.filter((p) => Number(p.progresPersen) === 100).length} Proyek`
            }
          ],
          columns: [
            { key: 'spkNo', label: 'No. SPK', type: 'mono' },
            { key: 'namaKegiatan', label: 'Kegiatan PPM' },
            { key: 'mitraPelaksana', label: 'Mitra Pelaksana' },
            { key: 'anggaran', label: 'Anggaran', align: 'right', type: 'currency' },
            { key: 'progresPersen', label: 'Progres', align: 'right', type: 'percent' },
            { key: 'status', label: 'Status', type: 'status' }
          ],
          rows: implementation.ppm,
          detailTitleKey: 'namaKegiatan'
        };
      }
      if (submoduleId === 'charity') {
        return {
          title: 'Penyaluran Bantuan TJSL / Charity & Jalur Darurat (Modul 2b)',
          subtitle: 'Kontrol sub-limit kategori, jalur fast-track 12 jam, dan deteksi anomali',
          stats: [
            { label: 'Tiket Charity', value: `${implementation.charity.length} Permohonan` },
            {
              label: 'Total Nominal',
              value: formatRupiahCompact(implementation.charity.reduce((s, c) => s + Number(c.nominal || 0), 0))
            },
            {
              label: 'Jalur Fast-Track',
              value: `${implementation.charity.filter((c) => String(c.jalur).includes('Fast-Track')).length} Tiket`
            }
          ],
          columns: [
            { key: 'tiket', label: 'No. Tiket', type: 'mono' },
            { key: 'pemohon', label: 'Penerima / Lembaga' },
            { key: 'kategori', label: 'Kategori' },
            { key: 'jalur', label: 'Jalur' },
            { key: 'nominal', label: 'Nominal', align: 'right', type: 'currency' },
            { key: 'fraudFlag', label: 'Pemeriksaan' },
            { key: 'status', label: 'Status', type: 'status' }
          ],
          rows: implementation.charity,
          detailTitleKey: 'pemohon'
        };
      }
      if (submoduleId === 'flagship') {
        return {
          title: 'Program Flagship / Unggulan Multi-Tahun (Modul 2c)',
          subtitle: 'Pemantauan benefit impact, rasio SROI, skor kinerja, dan skema graduation',
          stats: [
            { label: 'Program Flagship', value: `${implementation.flagship.length} Program` },
            {
              label: 'Penerima Manfaat',
              value: `${implementation.flagship.reduce((s, f) => s + Number(f.penerimaManfaat || 0), 0)} Orang`
            },
            { label: 'Status Hijau', value: `${implementation.flagship.filter((f) => f.rag === 'Hijau').length} Program` }
          ],
          columns: [
            { key: 'kode', label: 'Kode', type: 'mono' },
            { key: 'nama', label: 'Program Unggulan' },
            { key: 'wilayah', label: 'Wilayah' },
            { key: 'skorKinerja', label: 'Skor', align: 'right' },
            { key: 'sroi', label: 'SROI', align: 'center' },
            { key: 'tierGraduasi', label: 'Tier', type: 'status' },
            { key: 'rag', label: 'RAG', type: 'status' }
          ],
          rows: implementation.flagship,
          detailTitleKey: 'nama'
        };
      }
      return {
        title: 'Seleksi & Scoring Proposal Portal (Modul 2d)',
        subtitle: 'Penilaian rubrik terbobot 0–100, cek kemiripan NLP, dan forum komite',
        stats: [
          { label: 'Proposal Masuk', value: `${implementation.scoringProposals.length} Berkas` },
          {
            label: 'Total RAB Diajukan',
            value: formatRupiahCompact(
              implementation.scoringProposals.reduce((s, p) => s + Number(p.nilaiRab || 0), 0)
            )
          },
          {
            label: 'Rekomendasi Prioritas (>= 80)',
            value: `${implementation.scoringProposals.filter((p) => Number(p.skorTotal || 0) >= 80).length} Proposal`
          }
        ],
        columns: [
          { key: 'tiket', label: 'No. Tiket', type: 'mono' },
          { key: 'pemohon', label: 'Pemohon' },
          { key: 'wilayah', label: 'Wilayah' },
          { key: 'nilaiRab', label: 'Nilai RAB', align: 'right', type: 'currency' },
          { key: 'skorTotal', label: 'Skor', align: 'right' },
          { key: 'rekomendasi', label: 'Rekomendasi', type: 'status' },
          { key: 'status', label: 'Tahap', type: 'status' }
        ],
        rows: implementation.scoringProposals,
        detailTitleKey: 'pemohon'
      };
    }

    case 'pumk': {
      if (submoduleId === 'data-mitra') {
        return {
          title: 'Data Mitra UMKM & Koperasi Binaan (K-01, K-10)',
          subtitle: 'Sumber: src/snapshots/pumk.json',
          stats: [
            { label: 'Mitra & Koperasi', value: `${pumk.partners.length} Entitas` },
            { label: 'Siap Bank (KUR)', value: `${pumk.partners.filter((p) => String(p.tier).includes('Siap Bank')).length} Mitra` },
            { label: 'Terkurasi E-Katalog', value: `${pumk.partners.filter((p) => String(p.status).includes('E-Katalog')).length} Mitra` }
          ],
          columns: [
            { key: 'kode', label: 'Kode', type: 'mono' },
            { key: 'namaUsaha', label: 'Nama Usaha / Koperasi' },
            { key: 'pemilik', label: 'Penanggung Jawab' },
            { key: 'jenisMitra', label: 'Jenis' },
            { key: 'wilayah', label: 'Wilayah' },
            { key: 'tier', label: 'Kelas', type: 'status' }
          ],
          rows: pumk.partners,
          detailTitleKey: 'namaUsaha'
        };
      }
      if (submoduleId === 'pengajuan') {
        return {
          title: 'Antrean Pengajuan Pendanaan PUMK Baru (K-02, K-04)',
          subtitle: 'Onboarding permohonan, kelengkapan NIB/AHU, dan survei lapangan',
          stats: [
            { label: 'Pengajuan Aktif', value: `${pumk.applications.length} Permohonan` },
            {
              label: 'Total Plafon Diajukan',
              value: formatRupiahCompact(
                pumk.applications.reduce((s, a) => s + Number(a.plafonAjuan || 0), 0)
              )
            },
            { label: 'Menunggu Komite', value: `${pumk.applications.filter((a) => String(a.status).includes('Komite')).length} Berkas` }
          ],
          columns: [
            { key: 'noReg', label: 'No. Registrasi', type: 'mono' },
            { key: 'namaUsaha', label: 'Nama Usaha' },
            { key: 'pemohon', label: 'Pemilik' },
            { key: 'plafonAjuan', label: 'Plafon Ajuan', align: 'right', type: 'currency' },
            { key: 'tenorBulan', label: 'Tenor (Bln)', align: 'center' },
            { key: 'status', label: 'Tahap SOP', type: 'status' }
          ],
          rows: pumk.applications,
          detailTitleKey: 'namaUsaha'
        };
      }
      if (submoduleId === 'analisis-5c') {
        return {
          title: 'Analisis Kelayakan 5C & Credit Scoring (K-03)',
          subtitle: 'Skor Character, Capacity, Capital, Condition, Collateral beserta rekomendasi plafon',
          stats: [
            { label: 'Berkas Dianalisa', value: `${pumk.fiveCAnalysis.length} Usaha` },
            {
              label: 'Total Rekomendasi Plafon',
              value: formatRupiahCompact(
                pumk.fiveCAnalysis.reduce((s, f) => s + Number(f.rekomendasiPlafon || 0), 0)
              )
            },
            {
              label: 'Skor >= 80 (Layak Penuh)',
              value: `${pumk.fiveCAnalysis.filter((f) => Number(f.creditScore || 0) >= 80).length} Usaha`
            }
          ],
          columns: [
            { key: 'noReg', label: 'No. Reg', type: 'mono' },
            { key: 'namaUsaha', label: 'Nama Usaha' },
            { key: 'character', label: 'Chr', align: 'center' },
            { key: 'capacity', label: 'Cap', align: 'center' },
            { key: 'capital', label: 'Cpt', align: 'center' },
            { key: 'creditScore', label: 'Credit Score', align: 'right' },
            { key: 'rekomendasiPlafon', label: 'Rekomendasi Plafon', align: 'right', type: 'currency' },
            { key: 'keputusan', label: 'Hasil', type: 'status' }
          ],
          rows: pumk.fiveCAnalysis,
          detailTitleKey: 'namaUsaha'
        };
      }
      return {
        title: 'Portofolio Pinjaman Aktif & Kolektibilitas (K-06, K-07)',
        subtitle: 'Pemantauan Virtual Account, sisa pokok, keterlambatan DPD, dan restrukturisasi',
        stats: [
          {
            label: 'Total Sisa Pokok',
            value: formatRupiahCompact(pumk.loans.reduce((s, l) => s + Number(l.sisaPokok || 0), 0))
          },
          { label: 'Kolektibilitas Lancar', value: `${pumk.loans.filter((l) => l.kolektibilitas === 'Lancar').length} Debitur` },
          { label: 'Watchlist / Macet', value: `${pumk.loans.filter((l) => Number(l.dpd || 0) > 0).length} Debitur` }
        ],
        columns: [
          { key: 'noAkad', label: 'No. Akad', type: 'mono' },
          { key: 'mitra', label: 'Mitra Binaan' },
          { key: 'sisaPokok', label: 'Sisa Pokok', align: 'right', type: 'currency' },
          { key: 'dpd', label: 'DPD (Hari)', align: 'center' },
          { key: 'kolektibilitas', label: 'Kolektibilitas', type: 'status' },
          { key: 'graduasi', label: 'Graduasi', type: 'status' }
        ],
        rows: pumk.loans,
        detailTitleKey: 'mitra'
      };
    }

    case 'monev': {
      if (submoduleId === 'monitoring-program') {
        return {
          title: 'Monitoring Progres Program & Action Tracker (M-02)',
          subtitle: 'Sumber: src/snapshots/monev.json',
          stats: [
            { label: 'Program Dipantau', value: `${monev.monitoringPrograms.length} Program` },
            { label: 'Status Hijau', value: `${monev.monitoringPrograms.filter((m) => m.rag === 'Hijau').length} Program` },
            { label: 'Dalam Action Tracker', value: `${monev.monitoringPrograms.filter((m) => m.rag !== 'Hijau').length} Program` }
          ],
          columns: [
            { key: 'program', label: 'Nama Program' },
            { key: 'fisikPersen', label: 'Fisik', align: 'right', type: 'percent' },
            { key: 'keuanganPersen', label: 'Keuangan', align: 'right', type: 'percent' },
            { key: 'deviasi', label: 'Deviasi' },
            { key: 'rag', label: 'RAG', type: 'status' },
            { key: 'tindakLanjut', label: 'Tindak Lanjut' }
          ],
          rows: monev.monitoringPrograms,
          detailTitleKey: 'program'
        };
      }
      if (submoduleId === 'kunjungan') {
        return {
          title: 'Kunjungan Petugas Lapangan & Bukti Geotag (M-03)',
          subtitle: 'Sinkronisasi data dari Aplikasi PWA Petugas Lapangan',
          stats: [
            { label: 'Total Kunjungan', value: `${monev.visits.length} Laporan` },
            { label: 'Terverifikasi', value: `${monev.visits.filter((v) => v.status === 'Terverifikasi').length} Kunjungan` },
            { label: 'Dijadwalkan / Review', value: `${monev.visits.filter((v) => v.status !== 'Terverifikasi').length} Kunjungan` }
          ],
          columns: [
            { key: 'kode', label: 'Kode', type: 'mono' },
            { key: 'petugas', label: 'Petugas' },
            { key: 'objek', label: 'Objek Kunjungan' },
            { key: 'wilayah', label: 'Wilayah' },
            { key: 'geotag', label: 'Geotag', type: 'mono' },
            { key: 'status', label: 'Status', type: 'status' }
          ],
          rows: monev.visits,
          detailTitleKey: 'objek'
        };
      }
      return {
        title: 'Evaluasi Dampak OECD-DAC, SROI & Closed-Loop (M-05, M-08)',
        subtitle: 'Pembelajaran hasil evaluasi yang diteruskan ke Perencanaan tahun berikutnya',
        stats: [
          { label: 'Evaluasi Selesai', value: `${monev.impactEvaluations.length} Program` },
          {
            label: 'Rata-Rata Skor OECD-DAC',
            value: `${(
              monev.impactEvaluations.reduce((s, e) => s + Number(e.skorOecd || 0), 0) /
              Math.max(1, monev.impactEvaluations.length)
            ).toFixed(1)} / 100`
          },
          {
            label: 'Diterapkan ke RKAP',
            value: `${monev.impactEvaluations.filter((e) => String(e.statusClosedLoop).includes('RKAP')).length} Rekomendasi`
          }
        ],
        columns: [
          { key: 'tahun', label: 'Tahun', align: 'center' },
          { key: 'program', label: 'Program Dievaluasi' },
          { key: 'metode', label: 'Metodologi' },
          { key: 'skorOecd', label: 'Skor OECD', align: 'right' },
          { key: 'rasioSroi', label: 'Rasio SROI', align: 'center' },
          { key: 'statusClosedLoop', label: 'Closed-Loop', type: 'status' }
        ],
        rows: monev.impactEvaluations,
        detailTitleKey: 'program'
      };
    }

    case 'anggaran': {
      if (submoduleId === 'rencana-anggaran') {
        return {
          title: 'Rencana Pagu & Komitmen Anggaran per Pilar',
          subtitle: 'Sumber: src/snapshots/planning.json',
          stats: [
            {
              label: 'Total Pagu 2026',
              value: formatRupiahCompact(planning.budgetPlans.reduce((s, b) => s + Number(b.paguTahunan || 0), 0))
            },
            {
              label: 'Total Komitmen',
              value: formatRupiahCompact(planning.budgetPlans.reduce((s, b) => s + Number(b.komitmen || 0), 0))
            },
            {
              label: 'Total Realisasi',
              value: formatRupiahCompact(planning.budgetPlans.reduce((s, b) => s + Number(b.realisasi || 0), 0))
            }
          ],
          columns: [
            { key: 'kode', label: 'Kode', type: 'mono' },
            { key: 'pilar', label: 'Pilar Program' },
            { key: 'paguTahunan', label: 'Pagu Tahunan', align: 'right', type: 'currency' },
            { key: 'komitmen', label: 'Komitmen', align: 'right', type: 'currency' },
            { key: 'realisasi', label: 'Realisasi', align: 'right', type: 'currency' },
            { key: 'serapanPersen', label: 'Serapan', align: 'right', type: 'percent' },
            { key: 'status', label: 'Status', type: 'status' }
          ],
          rows: planning.budgetPlans,
          detailTitleKey: 'pilar'
        };
      }
      if (submoduleId === 'realisasi') {
        return {
          title: 'Realisasi Anggaran vs Rencana (SAP Internal Order)',
          subtitle: 'Pemantauan serapan biaya per periode dan kode SAP',
          stats: [
            {
              label: 'Total Rencana',
              value: formatRupiahCompact(planning.budgetRealizations.reduce((s, r) => s + Number(r.rencana || 0), 0))
            },
            {
              label: 'Total Terealisasi',
              value: formatRupiahCompact(planning.budgetRealizations.reduce((s, r) => s + Number(r.realisasi || 0), 0))
            },
            { label: 'Program Tercatat', value: `${planning.budgetRealizations.length} Item` }
          ],
          columns: [
            { key: 'periode', label: 'Periode' },
            { key: 'kodeSap', label: 'Kode SAP', type: 'mono' },
            { key: 'program', label: 'Program' },
            { key: 'rencana', label: 'Rencana', align: 'right', type: 'currency' },
            { key: 'realisasi', label: 'Realisasi', align: 'right', type: 'currency' },
            { key: 'status', label: 'Status', type: 'status' }
          ],
          rows: planning.budgetRealizations,
          detailTitleKey: 'program'
        };
      }
      return {
        title: 'Antrean & Riwayat Pencairan Dana (SAP Finance)',
        subtitle: 'Verifikasi pencairan termin proyek & transfer langsung penerima',
        stats: [
          { label: 'Transaksi Pencairan', value: `${planning.disbursements.length} SP2D` },
          {
            label: 'Total Dana Diproses',
            value: formatRupiahCompact(planning.disbursements.reduce((s, d) => s + Number(d.nominal || 0), 0))
          },
          {
            label: 'Sudah Cair',
            value: `${planning.disbursements.filter((d) => String(d.status).includes('Cair')).length} Transaksi`
          }
        ],
        columns: [
          { key: 'noSp2d', label: 'Ref. SAP', type: 'mono' },
          { key: 'program', label: 'Program' },
          { key: 'penerima', label: 'Penerima Dana' },
          { key: 'termin', label: 'Termin' },
          { key: 'nominal', label: 'Nominal', align: 'right', type: 'currency' },
          { key: 'status', label: 'Status', type: 'status' }
        ],
        rows: planning.disbursements,
        detailTitleKey: 'program'
      };
    }

    case 'mitra': {
      const subtitleMap: Record<string, string> = {
        'data-mitra': 'Registri LSM, perguruan tinggi, konsultan, dan vendor pelaksana (src/snapshots/governance.json)',
        verifikasi: 'Pemeriksaan legalitas AHU/NIB, NPWP, dan uji kepatuhan mitra pelaksana',
        penilaian: 'Skor evaluasi kinerja mitra pascapelaksanaan dan pengawasan daftar hitam'
      };
      return {
        title:
          submoduleId === 'verifikasi'
            ? 'Verifikasi & Due Diligence Mitra'
            : submoduleId === 'penilaian'
            ? 'Penilaian Kinerja Mitra Pelaksana'
            : 'Data Mitra Pelaksana & Pendamping',
        subtitle: subtitleMap[submoduleId] || '',
        stats: [
          { label: 'Total Mitra Pelaksana', value: `${governance.vendors.length} Mitra` },
          {
            label: 'Mitra Terverifikasi',
            value: `${governance.vendors.filter((v) => v.statusVerifikasi === 'Terverifikasi').length} Mitra`
          },
          {
            label: 'Rata-Rata Skor Kinerja',
            value: `${Math.round(
              governance.vendors.reduce((s, v) => s + Number(v.skorKinerja || 0), 0) /
                Math.max(1, governance.vendors.length)
            )} / 100`
          }
        ],
        columns: [
          { key: 'kode', label: 'Kode Mitra', type: 'mono' },
          { key: 'nama', label: 'Nama Lembaga / Vendor' },
          { key: 'jenis', label: 'Kategori' },
          { key: 'legalitas', label: 'Legalitas', type: 'mono' },
          { key: 'statusVerifikasi', label: 'Verifikasi', type: 'status' },
          { key: 'skorKinerja', label: 'Skor Kinerja', align: 'right' },
          { key: 'status', label: 'Status', type: 'status' }
        ],
        rows: governance.vendors,
        detailTitleKey: 'nama'
      };
    }

    case 'penerima':
      return {
        title: 'Database Penerima Manfaat Tunggal (Single Beneficiary Registry)',
        subtitle: 'Identitas berbasis NIK/NPWP lintas program & tahun untuk mencegah duplikasi (src/snapshots/governance.json)',
        stats: [
          { label: 'Entitas Terdaftar', value: `${governance.beneficiaries.length} Penerima` },
          {
            label: 'Lolos Deduplikasi',
            value: `${governance.beneficiaries.filter((b) => !String(b.status).includes('Daftar Hitam')).length} Entitas`
          },
          {
            label: 'Daftar Hitam (Blacklist)',
            value: `${governance.beneficiaries.filter((b) => String(b.status).includes('Daftar Hitam')).length} Entitas`
          }
        ],
        columns: [
          { key: 'nikNpwp', label: 'NIK / NPWP', type: 'mono' },
          { key: 'nama', label: 'Nama Penerima Manfaat' },
          { key: 'jenis', label: 'Jenis' },
          { key: 'wilayah', label: 'Wilayah' },
          { key: 'totalBantuan', label: 'Total Bantuan', align: 'right', type: 'currency' },
          { key: 'graduasi', label: 'Graduasi', type: 'status' },
          { key: 'status', label: 'Status SBR', type: 'status' }
        ],
        rows: governance.beneficiaries,
        detailTitleKey: 'nama'
      };

    case 'dokumen': {
      const jenisMap: Record<string, string> = {
        proposal: 'Proposal',
        spk: 'SPK',
        mou: 'MoU',
        bast: 'BAST',
        lpj: 'LPJ'
      };
      const targetJenis = jenisMap[submoduleId] || 'Proposal';
      const filteredDocs = implementation.documents.filter((d) => d.jenis === targetJenis);
      return {
        title: `Arsip Dokumen ${targetJenis}`,
        subtitle: 'Sumber: src/snapshots/implementation.json',
        stats: [
          { label: `Total Dokumen ${targetJenis}`, value: `${filteredDocs.length} Berkas` },
          { label: 'Total Seluruh Arsip', value: `${implementation.documents.length} Dokumen` },
          {
            label: 'Selesai / Terverifikasi',
            value: `${implementation.documents.filter((d) => !String(d.status).includes('Menunggu')).length} Dokumen`
          }
        ],
        columns: [
          { key: 'nomor', label: 'Nomor Dokumen', type: 'mono' },
          { key: 'judul', label: 'Judul Berkas' },
          { key: 'pihakTerkait', label: 'Pihak Terkait' },
          { key: 'format', label: 'Format' },
          { key: 'tanggal', label: 'Tanggal' },
          { key: 'status', label: 'Status', type: 'status' }
        ],
        rows: filteredDocs,
        detailTitleKey: 'judul'
      };
    }

    case 'persetujuan': {
      if (submoduleId === 'riwayat-persetujuan') {
        return {
          title: 'Riwayat Persetujuan Berjenjang',
          subtitle: 'Jejak keputusan resmi pejabat sesuai matriks kewenangan (src/snapshots/governance.json)',
          stats: [
            { label: 'Keputusan Tercatat', value: `${governance.approvalHistory.length} Dokumen` },
            {
              label: 'Total Nilai Disahkan',
              value: formatRupiahCompact(
                governance.approvalHistory.reduce((s, a) => s + Number(a.nominal || 0), 0)
              )
            },
            { label: 'Antrean Menunggu', value: `${governance.approvals.length} Berkas` }
          ],
          columns: [
            { key: 'nomor', label: 'No. Persetujuan', type: 'mono' },
            { key: 'perihal', label: 'Perihal Program / Bantuan' },
            { key: 'nominal', label: 'Nominal', align: 'right', type: 'currency' },
            { key: 'penyetuju', label: 'Pejabat Pengesah' },
            { key: 'tanggal', label: 'Waktu' },
            { key: 'keputusan', label: 'Keputusan', type: 'status' }
          ],
          rows: governance.approvalHistory,
          detailTitleKey: 'perihal'
        };
      }
      return {
        title: 'Antrean Persetujuan (Approval)',
        subtitle: 'Terkunci berjenjang: <= Rp 20 Jt (Kabid) · 20–100 Jt (Kadiv) · > 100 Jt (Direksi)',
        stats: [
          { label: 'Menunggu Keputusan', value: `${governance.approvals.length} Berkas` },
          {
            label: 'Total Nilai Antrean',
            value: formatRupiahCompact(
              governance.approvals.reduce((s, a) => s + Number(a.nominal || 0), 0)
            )
          },
          { label: 'Sudah Disahkan', value: `${governance.approvalHistory.length} Riwayat` }
        ],
        columns: [
          { key: 'nomor', label: 'No. Berkas', type: 'mono' },
          { key: 'modul', label: 'Modul Asal' },
          { key: 'perihal', label: 'Perihal' },
          { key: 'nominal', label: 'Nominal', align: 'right', type: 'currency' },
          { key: 'tingkatKewenangan', label: 'Kewenangan' },
          { key: 'status', label: 'Status', type: 'status' }
        ],
        rows: governance.approvals,
        detailTitleKey: 'perihal'
      };
    }

    case 'pelaporan': {
      const reportCategoryMap: Record<string, string> = {
        'laporan-csr': 'Laporan CSR',
        tjsl: 'TJSL',
        pumk: 'PUMK'
      };
      const targetCat = reportCategoryMap[submoduleId] || 'Laporan CSR';
      const filteredReports = monev.reports.filter((r) => r.kategori === targetCat);
      return {
        title: `Pusat Pelaporan Otomatis — ${targetCat}`,
        subtitle: 'Sumber: src/snapshots/monev.json',
        stats: [
          { label: `Laporan ${targetCat}`, value: `${filteredReports.length} Paket Laporan` },
          { label: 'Total Paket Pelaporan', value: `${monev.reports.length} Laporan` },
          { label: 'Format Keluaran', value: 'PDF & Excel', note: 'Terkonsolidasi langsung tanpa rekap manual' }
        ],
        columns: [
          { key: 'kategori', label: 'Jenis' },
          { key: 'judul', label: 'Judul Laporan' },
          { key: 'periode', label: 'Periode' },
          { key: 'standar', label: 'Standar Acuan' },
          { key: 'cakupan', label: 'Cakupan Data' },
          { key: 'status', label: 'Status', type: 'status' }
        ],
        rows: filteredReports,
        detailTitleKey: 'judul'
      };
    }

    case 'master': {
      if (submoduleId === 'wilayah') {
        return {
          title: 'Master Wilayah Operasi PT Timah Tbk',
          subtitle: 'Sumber: src/snapshots/governance.json',
          stats: [
            { label: 'Total Wilayah', value: `${governance.masterRegions.length} Kabupaten/Kota` },
            { label: 'Zona Ring 1', value: `${governance.masterRegions.filter((r) => r.ring === 'Ring 1').length} Wilayah` },
            { label: 'Provinsi', value: '2 Provinsi', note: 'Kep. Bangka Belitung & Kep. Riau' }
          ],
          columns: [
            { key: 'kode', label: 'Kode', type: 'mono' },
            { key: 'nama', label: 'Kabupaten / Kota' },
            { key: 'ring', label: 'Zona Ring', type: 'mono' },
            { key: 'provinsi', label: 'Provinsi' },
            { key: 'status', label: 'Status', type: 'status' }
          ],
          rows: governance.masterRegions,
          detailTitleKey: 'nama'
        };
      }
      if (submoduleId === 'kategori') {
        return {
          title: 'Master Kategori Bantuan & Sub-Limit Anggaran',
          subtitle: 'Referensi klasifikasi program & batas penyaluran per kategori',
          stats: [
            { label: 'Total Kategori', value: `${governance.masterCategories.length} Kategori` },
            { label: 'Pilar Terhubung', value: '4 Pilar' },
            { label: 'Jalur Fast-Track', value: 'Darurat Bencana' }
          ],
          columns: [
            { key: 'kode', label: 'Kode', type: 'mono' },
            { key: 'nama', label: 'Kategori Bantuan' },
            { key: 'pilar', label: 'Pilar' },
            { key: 'subLimitCharity', label: 'Sub-Limit Charity', align: 'right', type: 'currency' },
            { key: 'status', label: 'Status', type: 'status' }
          ],
          rows: governance.masterCategories,
          detailTitleKey: 'nama'
        };
      }
      if (submoduleId === 'program') {
        return {
          title: 'Master Katalog & Templat Program (P-06)',
          subtitle: 'Standar jenis kegiatan dan acuan unit cost perencanaan',
          stats: [
            { label: 'Templat Program', value: `${governance.masterPrograms.length} Templat` },
            { label: 'Cakupan Skema', value: 'PPM, Flagship, PUMK' },
            { label: 'Status Katalog', value: 'Aktif' }
          ],
          columns: [
            { key: 'kode', label: 'Kode', type: 'mono' },
            { key: 'nama', label: 'Templat Program' },
            { key: 'jenis', label: 'Skema' },
            { key: 'estimasiBiaya', label: 'Acuan Biaya', align: 'right', type: 'currency' },
            { key: 'status', label: 'Status', type: 'status' }
          ],
          rows: governance.masterPrograms,
          detailTitleKey: 'nama'
        };
      }
      return {
        title: 'Kamus Indikator Kinerja (Master KPI Library · M-01)',
        subtitle: 'Standar indikator Reach, Ekonomi, Sosial, Lingkungan, dan Dampak SROI',
        stats: [
          { label: 'Total Indikator Baku', value: `${governance.masterKpis.length} KPI` },
          { label: 'Kategori Dampak', value: 'Reach · Ekonomi · Dampak' },
          { label: 'Sumber Data', value: 'Survei & Sistem' }
        ],
        columns: [
          { key: 'kode', label: 'Kode KPI', type: 'mono' },
          { key: 'nama', label: 'Indikator Kinerja' },
          { key: 'kategori', label: 'Kategori' },
          { key: 'satuan', label: 'Satuan' },
          { key: 'frekuensi', label: 'Frekuensi' }
        ],
        rows: governance.masterKpis,
        detailTitleKey: 'nama'
      };
    }

    case 'administrasi': {
      if (submoduleId === 'user') {
        const mergedUsers: JsonRecord[] = [
          ...user.internalUsers.map((u) => ({
            id: u.id,
            portal: 'Internal',
            username: u.username,
            nama: u.fullName,
            peran: u.role,
            identitas: `NIP ${u.nip}`,
            wilayahUnit: u.unit
          })),
          ...user.petugasLapangan.map((p) => ({
            id: p.id,
            portal: 'PWA Petugas',
            username: p.username,
            nama: p.fullName,
            peran: p.role,
            identitas: p.employeeCode,
            wilayahUnit: p.area
          })),
          ...user.pemohon.map((m) => ({
            id: m.id,
            portal: 'Pemohon',
            username: m.username,
            nama: m.fullName,
            peran: m.category,
            identitas: `NIK ${m.nik}`,
            wilayahUnit: m.region
          }))
        ];
        return {
          title: 'Manajemen Pengguna Terdaftar (src/snapshots/user.json)',
          subtitle: 'Pembacaan langsung akun Internal, PWA Petugas Lapangan, dan Pemohon terdaftar',
          stats: [
            { label: 'Akun Internal', value: `${user.internalUsers.length} User` },
            { label: 'Petugas Lapangan (PWA)', value: `${user.petugasLapangan.length} User` },
            { label: 'Akun Pemohon Publik', value: `${user.pemohon.length} User` }
          ],
          columns: [
            { key: 'portal', label: 'Portal', type: 'status' },
            { key: 'username', label: 'Username', type: 'mono' },
            { key: 'nama', label: 'Nama Pengguna' },
            { key: 'peran', label: 'Peran / Kategori' },
            { key: 'identitas', label: 'Kode / NIK', type: 'mono' },
            { key: 'wilayahUnit', label: 'Unit / Wilayah' }
          ],
          rows: mergedUsers,
          detailTitleKey: 'nama'
        };
      }
      if (submoduleId === 'role') {
        return {
          title: 'Definisi Peran Pengguna (Dokumen peran.txt & RACI KAK)',
          subtitle: 'Daftar lengkap peran operasional, pimpinan, pengawasan, dan mitra',
          stats: [
            { label: 'Peran Terdefinisi', value: `${governance.roles.length} Role` },
            { label: 'Cakupan Akses', value: 'Seluruh Menu (Tahap Awal)' },
            { label: 'Status', value: 'Siap Penyesuaian Peran' }
          ],
          columns: [
            { key: 'nama', label: 'Nama Peran' },
            { key: 'deskripsi', label: 'Tugas & Tanggung Jawab Utama' },
            { key: 'status', label: 'Status', type: 'status' }
          ],
          rows: governance.roles,
          detailTitleKey: 'nama'
        };
      }
      if (submoduleId === 'permission') {
        return {
          title: 'Matriks Hak Akses & Perlindungan Data (RBAC & UU PDP)',
          subtitle: 'Aturan kewenangan persetujuan nominal dan proteksi data pribadi penerima',
          stats: [
            { label: 'Aturan Akses', value: `${governance.permissions.length} Kebijakan` },
            { label: 'Kepatuhan Privasi', value: 'UU No. 27/2022 (PDP)' },
            { label: 'Jejak Audit', value: 'Read-Only Permanen' }
          ],
          columns: [
            { key: 'modul', label: 'Area Kebijakan' },
            { key: 'hakAkses', label: 'Ketentuan Akses' },
            { key: 'catatan', label: 'Penjelasan' }
          ],
          rows: governance.permissions,
          detailTitleKey: 'modul'
        };
      }
      return {
        title: 'Konfigurasi Aturan Aplikasi Tanpa Coding (S-08 KAK)',
        subtitle: 'Ambang penilaian proposal, batas persetujuan nominal, dan SLA layanan',
        stats: [
          { label: 'Parameter Aktif', value: `${governance.configs.length} Pengaturan` },
          { label: 'Sumber Config', value: 'src/snapshots/governance.json' },
          { label: 'Sifat Pengaturan', value: 'Dinamis' }
        ],
        columns: [
          { key: 'parameter', label: 'Parameter Sistem' },
          { key: 'nilai', label: 'Nilai Berlaku', type: 'mono' },
          { key: 'keterangan', label: 'Keterangan' }
        ],
        rows: governance.configs,
        detailTitleKey: 'parameter'
      };
    }
  }
}

interface ModuleWorkspaceProps {
  menuId: Exclude<AdminMenuId, 'dashboard'>;
  submoduleId: string;
  snapshots: AllAdminSnapshots;
}

export const ModuleWorkspace: React.FC<ModuleWorkspaceProps> = ({
  menuId,
  submoduleId,
  snapshots
}) => {
  const spec = getSubmoduleViewSpec(menuId, submoduleId, snapshots);

  return (
    <div className="space-y-6">
      <StatStrip stats={spec.stats} />
      <SimpleDataTable
        title={spec.title}
        subtitle={spec.subtitle}
        columns={spec.columns}
        rows={spec.rows}
        searchPlaceholder={spec.searchPlaceholder}
        detailTitleKey={spec.detailTitleKey}
        fieldLabels={spec.fieldLabels}
      />
    </div>
  );
};
