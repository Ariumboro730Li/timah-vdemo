import React, { useMemo, useState } from 'react';
import { ChevronRight, Search, X } from 'lucide-react';
import { JsonRecord } from '../../types/admin';

export function formatRupiahCompact(amount: number): string {
  if (!Number.isFinite(amount)) return 'Rp 0';
  if (amount >= 1_000_000_000) {
    return `Rp ${(amount / 1_000_000_000).toLocaleString('id-ID', {
      maximumFractionDigits: 2
    })} M`;
  }
  if (amount >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toLocaleString('id-ID', {
      maximumFractionDigits: 1
    })} Jt`;
  }
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

export function formatRupiahFull(amount: number): string {
  if (!Number.isFinite(amount)) return 'Rp 0';
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

const GREEN_TOKENS = [
  'aktif',
  'hijau',
  'disetujui',
  'disahkan',
  'selesai',
  'siap',
  'lancar',
  'terverifikasi',
  'ditandatangani',
  'lulus',
  'on track',
  'terkendali',
  'prioritas',
  'tersedia',
  'diterapkan',
  'mandiri',
  'naik kelas',
  'terserap penuh',
  'sesuai rencana',
  'layak penuh',
  'berlaku',
  'pencairan termin',
  'lunas',
  'graduation',
  'repeat financing',
  'direkomendasikan',
  'sesuai'
];

const AMBER_TOKENS = [
  'review',
  'menunggu',
  'kuning',
  'pelaksanaan',
  'survei',
  'verifikasi',
  'pemantauan',
  'bersyarat',
  'berkembang',
  'dijadwalkan',
  'fast-track',
  'akselerasi',
  'draft',
  'sedang',
  'pengawasan',
  'perlu cek',
  'onboarding',
  'penilaian',
  'diperlukan',
  'komite',
  'evaluasi',
  'revisi',
  'perlu dilengkapi',
  'jatuh tempo',
  'analisis 5c',
  'rekomendasi pumk',
  'akad & pencairan',
  'dalam perhatian',
  'perlu perhatian',
  'terlambat',
  'pengajuan masuk',
  'diajukan'
];

const RED_TOKENS = [
  'merah',
  'macet',
  'bermasalah',
  'blacklist',
  'daftar hitam',
  'ditolak',
  'gugur',
  'restrukturisasi',
  'menunggak',
  'kurang lancar',
  'diragukan',
  'perlu perbaikan',
  'tidak layak'
];

export const StatusBadge: React.FC<{ value: string }> = ({ value }) => {
  const lower = value.toLowerCase();

  let tone = 'bg-slate-100 text-slate-700 border-slate-200';
  if (RED_TOKENS.some((tok) => lower.includes(tok))) {
    tone = 'bg-rose-50 text-rose-800 border-rose-200';
  } else if (AMBER_TOKENS.some((tok) => lower.includes(tok))) {
    tone = 'bg-amber-50 text-amber-800 border-amber-200';
  } else if (GREEN_TOKENS.some((tok) => lower.includes(tok))) {
    tone = 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-sm font-medium ${tone}`}>
      {value}
    </span>
  );
};

export interface KpiStat {
  label: string;
  value: string;
  note?: string;
}

export const StatStrip: React.FC<{ stats: KpiStat[] }> = ({ stats }) => (
  <div
    className={`grid grid-cols-1 sm:grid-cols-2 ${
      stats.length >= 4 ? 'xl:grid-cols-4' : 'lg:grid-cols-3'
    } gap-4`}
  >
    {stats.map((s) => (
      <div key={s.label} className="bg-white border border-slate-200/90 rounded-xl px-5 py-4">
        <div className="text-sm font-medium text-slate-500">{s.label}</div>
        <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
          {s.value}
        </div>
        {s.note && <div className="mt-1 text-sm text-slate-600">{s.note}</div>}
      </div>
    ))}
  </div>
);

export interface ColumnDef {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  type?: 'text' | 'currency' | 'percent' | 'status' | 'mono';
}

export interface SimpleDataTableProps {
  title: string;
  subtitle?: string;
  columns: ColumnDef[];
  rows: JsonRecord[];
  searchPlaceholder?: string;
  detailTitleKey?: string;
  fieldLabels?: Record<string, string>;
}

function renderCellValue(val: JsonRecord[string], col: ColumnDef) {
  if (val === undefined || val === null || val === '') {
    return <span className="text-slate-400">—</span>;
  }
  if (col.type === 'currency' && typeof val === 'number') {
    return <span className="font-medium text-slate-900 tabular-nums">{formatRupiahFull(val)}</span>;
  }
  if (col.type === 'percent' && typeof val === 'number') {
    return <span className="font-semibold text-slate-900 tabular-nums">{val}%</span>;
  }
  if (col.type === 'status') {
    return <StatusBadge value={String(val)} />;
  }
  if (col.type === 'mono') {
    return <span className="font-mono text-sm font-medium text-sky-900">{String(val)}</span>;
  }
  return <span className="text-slate-800">{String(val)}</span>;
}

function prettifyKey(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}

export const SimpleDataTable: React.FC<SimpleDataTableProps> = ({
  title,
  subtitle,
  columns,
  rows,
  searchPlaceholder = 'Cari data...',
  detailTitleKey,
  fieldLabels = {}
}) => {
  const [query, setQuery] = useState('');
  const [selectedRow, setSelectedRow] = useState<JsonRecord | null>(null);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      Object.values(row).some((val) => val !== undefined && String(val).toLowerCase().includes(q))
    );
  }, [rows, query]);

  return (
    <>
      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        {/* Clean Table Toolbar */}
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {title}{' '}
              <span className="text-slate-400 font-normal">({filteredRows.length})</span>
            </h3>
            {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full pl-10 pr-3.5 py-2 rounded-lg border border-slate-200 bg-[#FAFAF8] text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B1F33] focus:bg-white transition"
            />
          </div>
        </div>

        {/* Clean Responsive Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 text-sm font-semibold">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`py-3 px-4 whitespace-nowrap ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                    }`}
                  >
                    {col.label}
                  </th>
                ))}
                <th className="py-3 px-4 text-right w-12">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + 1} className="py-10 text-center text-slate-500">
                    Tidak ada data yang cocok dengan pencarian &ldquo;{query}&rdquo;.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => (
                  <tr
                    key={String(row.id || idx)}
                    onClick={() => setSelectedRow(row)}
                    className="hover:bg-slate-50/90 transition-colors cursor-pointer group"
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`py-3.5 px-4 align-top ${
                          col.align === 'right'
                            ? 'text-right'
                            : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                        }`}
                      >
                        {renderCellValue(row[col.key], col)}
                      </td>
                    ))}
                    <td className="py-3.5 px-4 text-right align-middle">
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-800 inline-block transition-colors" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Clean Slide-over Detail Drawer for Easy Reading & Analysis */}
      {selectedRow && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[1px] flex justify-end"
          onClick={() => setSelectedRow(null)}
        >
          <div
            className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-sky-800 uppercase tracking-wider">
                  Rincian Data
                </div>
                <h4 className="mt-1 text-xl font-bold text-slate-950">
                  {String(
                    (detailTitleKey && selectedRow[detailTitleKey]) ||
                      selectedRow.nama ||
                      selectedRow.judul ||
                      selectedRow.program ||
                      selectedRow.kegiatan ||
                      selectedRow.perihal ||
                      selectedRow.id ||
                      title
                  )}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                aria-label="Tutup rincian"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 divide-y divide-slate-100">
              {Object.entries(selectedRow)
                .filter(([k]) => k !== 'id')
                .map(([key, val]) => {
                  const colDef = columns.find((c) => c.key === key);
                  const displayLabel = fieldLabels[key] || colDef?.label || prettifyKey(key);
                  const formattedVal =
                    colDef?.type === 'currency' && typeof val === 'number'
                      ? formatRupiahFull(val)
                      : colDef?.type === 'percent' && typeof val === 'number'
                      ? `${val}%`
                      : val === undefined || val === ''
                      ? '—'
                      : String(val);

                  return (
                    <div key={key} className="py-3.5 space-y-1">
                      <dt className="text-sm font-medium text-slate-500">{displayLabel}</dt>
                      <dd className="text-slate-900 font-medium leading-relaxed">
                        {colDef?.type === 'status' ? (
                          <StatusBadge value={String(val)} />
                        ) : (
                          formattedVal
                        )}
                      </dd>
                    </div>
                  );
                })}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="px-5 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
