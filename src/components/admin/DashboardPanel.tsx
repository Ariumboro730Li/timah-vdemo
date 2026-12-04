import React from 'react';
import { ArrowRight } from 'lucide-react';
import { AdminMenuId, AllAdminSnapshots } from '../../types/admin';
import {
  formatRupiahCompact,
  formatRupiahFull,
  StatStrip,
  StatusBadge
} from './AdminPrimitives';

interface DashboardPanelProps {
  submoduleId: string;
  snapshots: AllAdminSnapshots;
  onNavigateMenu: (menuId: AdminMenuId, submoduleId?: string) => void;
}

export const DashboardPanel: React.FC<DashboardPanelProps> = ({
  submoduleId,
  snapshots,
  onNavigateMenu
}) => {
  const { planning, implementation, pumk, monev, governance, user } = snapshots;

  const totalPagu = planning.budgetPlans.reduce((sum, b) => sum + Number(b.paguTahunan || 0), 0);
  const totalRealisasi = planning.budgetPlans.reduce((sum, b) => sum + Number(b.realisasi || 0), 0);
  const serapanPersen = totalPagu > 0 ? ((totalRealisasi / totalPagu) * 100).toFixed(1) : '0';

  const totalSisaPumk = pumk.loans.reduce((sum, l) => sum + Number(l.sisaPokok || 0), 0);
  const nplBalance = pumk.loans
    .filter((l) => Number(l.dpd || 0) > 90)
    .reduce((sum, l) => sum + Number(l.sisaPokok || 0), 0);
  const nplRatio = totalSisaPumk > 0 ? ((nplBalance / totalSisaPumk) * 100).toFixed(1) : '0.0';

  const totalBeneficiaries = implementation.flagship.reduce(
    (sum, f) => sum + Number(f.penerimaManfaat || 0),
    0
  );

  // 1a. Dashboard Eksekutif
  if (submoduleId === 'eksekutif') {
    return (
      <div className="space-y-6">
        <StatStrip
          stats={[
            {
              label: 'Serapan Anggaran CSR / TJSL',
              value: `${serapanPersen}%`,
              note: `${formatRupiahCompact(totalRealisasi)} dari pagu ${formatRupiahCompact(totalPagu)}`
            },
            {
              label: 'Penerima Program Flagship',
              value: `${totalBeneficiaries.toLocaleString('id-ID')} Orang`,
              note: `${implementation.flagship.length} program unggulan berjalan`
            },
            {
              label: 'Saldo Pinjaman PUMK Aktif',
              value: formatRupiahCompact(totalSisaPumk),
              note: `Rasio kredit macet (NPL): ${nplRatio}%`
            },
            {
              label: 'Persetujuan Menunggu Direksi / Kadiv',
              value: `${governance.approvals.length} Berkas`,
              note: 'RKAP, Seleksi Proposal & Bantuan Charity'
            }
          ]}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Realisasi Anggaran per Pilar */}
          <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Realisasi Anggaran per Pilar</h3>
                <p className="text-sm text-slate-500">Perbandingan pagu tahunan terhadap pencairan berjalan</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateMenu('anggaran', 'rencana-anggaran')}
                className="text-sm font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Buka Anggaran</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {planning.budgetPlans.map((b) => {
                const pct = Number(b.serapanPersen || 0);
                return (
                  <div key={String(b.id)} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium text-slate-800">{String(b.pilar)}</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatRupiahCompact(Number(b.realisasi || 0))} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0B1F33]"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Flagship Impact & SROI Summary */}
          <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Dampak &amp; SROI Flagship</h3>
                <p className="text-sm text-slate-500">Capaian nilai sosial &amp; tingkat kemandirian</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateMenu('implementasi', 'flagship')}
                className="text-sm font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Detail</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {implementation.flagship.map((f) => (
                <div key={String(f.id)} className="py-3.5 first:pt-1 last:pb-0 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">{String(f.nama)}</div>
                    <div className="text-sm text-slate-500 mt-0.5">
                      {String(f.wilayah)} · SROI <strong className="text-slate-800">{String(f.sroi)}</strong>
                    </div>
                  </div>
                  <StatusBadge value={String(f.tierGraduasi)} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 1b. Dashboard Manajerial
  if (submoduleId === 'manajerial') {
    return (
      <div className="space-y-6">
        <StatStrip
          stats={[
            {
              label: 'Kegiatan PPM Aktif',
              value: `${implementation.ppm.length} SPK`,
              note: 'Pantauan progres fisik & BAST'
            },
            {
              label: 'Proposal Dalam Seleksi',
              value: `${implementation.scoringProposals.length} Usulan`,
              note: 'Penilaian rubrik 0–100 & Rapat Komite'
            },
            {
              label: 'Pengajuan PUMK Antrean',
              value: `${pumk.applications.length} Mitra`,
              note: 'Analisis 5C & survei lapangan'
            },
            {
              label: 'Program Perlu Perhatian (RAG Kuning)',
              value: `${monev.monitoringPrograms.filter((m) => String(m.rag) !== 'Hijau').length} Program`,
              note: 'Dalam pemantauan Action Tracker'
            }
          ]}
        />

        <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">Status Pelaksanaan &amp; Deviasi Program</h3>
              <p className="text-sm text-slate-500">Pemantauan manajerial lintas bidang per kegiatan</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateMenu('monev', 'monitoring-program')}
              className="text-sm font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Buka Monev</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 text-sm font-semibold">
                  <th className="py-3 px-4">Program / Kegiatan</th>
                  <th className="py-3 px-4">Fisik / Keuangan</th>
                  <th className="py-3 px-4">Deviasi</th>
                  <th className="py-3 px-4">Status RAG</th>
                  <th className="py-3 px-4">Tindak Lanjut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monev.monitoringPrograms.map((m) => (
                  <tr key={String(m.id)} className="hover:bg-slate-50">
                    <td className="py-3.5 px-4 font-medium text-slate-900">{String(m.program)}</td>
                    <td className="py-3.5 px-4 tabular-nums">
                      {String(m.fisikPersen)}% / {String(m.keuanganPersen)}%
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">{String(m.deviasi)}</td>
                    <td className="py-3.5 px-4">
                      <StatusBadge value={String(m.rag)} />
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">{String(m.tindakLanjut)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // 1c. Dashboard Operasional
  return (
    <div className="space-y-6">
      <StatStrip
        stats={[
          {
            label: 'Antrean Persetujuan & Review',
            value: `${governance.approvals.length} Tugas`,
            note: 'Butuh pemeriksaan berjenjang'
          },
          {
            label: 'Kunjungan Petugas Lapangan',
            value: `${monev.visits.length} Laporan`,
            note: 'Geotag lokasi & foto dokumentasi'
          },
          {
            label: 'Dokumen Menunggu Verifikasi',
            value: `${implementation.documents.filter((d) => String(d.status).toLowerCase().includes('menunggu')).length} Berkas`,
            note: 'LPJ / BAST / Kontrak SPK'
          },
          {
            label: 'Akun Terdaftar (user.json)',
            value: `${user.internalUsers.length + user.pemohon.length + user.petugasLapangan.length} Pengguna`,
            note: `${user.internalUsers.length} Internal · ${user.pemohon.length} Pemohon · ${user.petugasLapangan.length} Petugas`
          }
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Antrean Persetujuan Aktif</h3>
            <button
              type="button"
              onClick={() => onNavigateMenu('persetujuan', 'approval')}
              className="text-sm font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Kelola</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {governance.approvals.map((a) => (
              <div key={String(a.id)} className="py-3 flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-sm font-semibold text-sky-900">{String(a.nomor)}</div>
                  <div className="font-medium text-slate-900">{String(a.perihal)}</div>
                  <div className="text-sm text-slate-500 mt-0.5">
                    {formatRupiahFull(Number(a.nominal || 0))} · {String(a.tingkatKewenangan)}
                  </div>
                </div>
                <StatusBadge value={String(a.status)} />
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Aktivitas Kunjungan Petugas PWA</h3>
            <button
              type="button"
              onClick={() => onNavigateMenu('monev', 'kunjungan')}
              className="text-sm font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Semua Kunjungan</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {monev.visits.map((v) => (
              <div key={String(v.id)} className="py-3 flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-sm font-semibold text-emerald-800">{String(v.kode)}</div>
                  <div className="font-medium text-slate-900">{String(v.objek)}</div>
                  <div className="text-sm text-slate-500 mt-0.5">
                    {String(v.petugas)} · {String(v.tanggal)} ({String(v.geotag)})
                  </div>
                </div>
                <StatusBadge value={String(v.status)} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
