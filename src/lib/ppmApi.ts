import { PpmFlowSnapshot } from '../types/ppm';

export async function fetchPpmFlow(): Promise<PpmFlowSnapshot> {
  const res = await fetch('/api/snapshots/ppm_flow', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Gagal memuat data alur Program PPM dari server.');
  }
  const data = (await res.json()) as Partial<PpmFlowSnapshot>;
  return {
    version: typeof data.version === 'number' ? data.version : 1,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    roadmaps: Array.isArray(data.roadmaps) ? data.roadmaps : [],
    socialMappings: Array.isArray(data.socialMappings) ? data.socialMappings : [],
    programs: Array.isArray(data.programs) ? data.programs : [],
    rkapItems: Array.isArray(data.rkapItems) ? data.rkapItems : [],
    kpiItems: Array.isArray(data.kpiItems) ? data.kpiItems : [],
    cases: Array.isArray(data.cases) ? data.cases : []
  };
}

export async function savePpmFlow(snapshot: PpmFlowSnapshot): Promise<PpmFlowSnapshot> {
  const res = await fetch('/api/snapshots/ppm_flow', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(snapshot)
  });
  if (!res.ok) {
    throw new Error('Gagal menyimpan data alur Program PPM ke src/snapshots/ppm_flow.json.');
  }
  return (await res.json()) as PpmFlowSnapshot;
}

/** Read-modify-write against the latest server snapshot so concurrent portal actions do not overwrite each other. */
export async function mutatePpmFlow(
  updater: (latest: PpmFlowSnapshot) => PpmFlowSnapshot
): Promise<PpmFlowSnapshot> {
  const latest = await fetchPpmFlow();
  const next = updater(latest);
  return savePpmFlow(next);
}

const AUTO_TRANCHE_LABEL_RE =
  /^Termin \d+( \((Uang Muka \/ Awal|Pelunasan \/ Akhir|Tahap Lanjutan|Pembayaran Penuh)\))?$/;

/** Formats default termin labels dynamically based on total number of termins. */
export function formatTrancheLabel(
  rawLabel: string | undefined,
  termNumber: number,
  totalTerms: number
): string {
  const trimmed = (rawLabel || '').trim();
  if (trimmed && !AUTO_TRANCHE_LABEL_RE.test(trimmed)) {
    return trimmed;
  }
  if (totalTerms <= 1) return `Termin ${termNumber} (Pembayaran Penuh)`;
  if (termNumber === 1) return 'Termin 1 (Uang Muka / Awal)';
  if (termNumber === totalTerms) return `Termin ${termNumber} (Pelunasan / Akhir)`;
  return `Termin ${termNumber} (Tahap Lanjutan)`;
}
