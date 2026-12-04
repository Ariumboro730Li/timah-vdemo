export type ApplicantCategory =
  | 'Perorangan'
  | 'Kelompok Masyarakat'
  | 'Lembaga / Koperasi'
  | 'Pelaku UMKM';

export interface ActiveSession {
  portal: 'pemohon' | 'internal' | 'petugas';
  id: string;
  name: string;
  roleLabel: string;
  identifier: string;
  detailLabel: string;
  detailValue: string;
  regionOrUnit: string;
  loginMethod: string;
  signedInAt: string;
}

const SESSION_KEY = 'timah_portal_active_session_v1';

export const OPERATIONAL_REGIONS = [
  'Kota Pangkalpinang',
  'Kabupaten Bangka',
  'Kabupaten Bangka Barat',
  'Kabupaten Bangka Tengah',
  'Kabupaten Bangka Selatan',
  'Kabupaten Belitung',
  'Kabupaten Belitung Timur',
  'Kabupaten Karimun (Kepulauan Riau)',
  'Wilayah Operasi Lainnya'
] as const;

export function getActiveSession(): ActiveSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ActiveSession;
  } catch {
    return null;
  }
}

export function setActiveSession(session: ActiveSession) {
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearActiveSession() {
  window.localStorage.removeItem(SESSION_KEY);
}

async function postAuthJson(
  endpoint: string,
  payload: Record<string, unknown>
): Promise<{ ok: true; session: ActiveSession } | { ok: false; error: string }> {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = (await res.json().catch(() => ({}))) as {
      session?: ActiveSession;
      error?: string;
    };

    if (!res.ok || !data.session) {
      return {
        ok: false,
        error: data.error || 'Terjadi kendala saat memproses permintaan ke server.'
      };
    }

    setActiveSession(data.session);
    return { ok: true, session: data.session };
  } catch {
    return {
      ok: false,
      error: 'Koneksi ke layanan snapshots/user.json gagal. Pastikan server berjalan.'
    };
  }
}

export function registerApplicantAccount(input: {
  username: string;
  category: ApplicantCategory;
  fullName: string;
  nik: string;
  email: string;
  phone: string;
  region: string;
  password: string;
}) {
  return postAuthJson('/api/auth/register', input);
}

export function loginApplicantAccount(username: string, password: string) {
  return postAuthJson('/api/auth/login/pemohon', { username, password });
}

export function loginInternalWithCredentials(username: string, password: string) {
  return postAuthJson('/api/auth/login/internal', { username, password });
}

export function loginInternalWithSso() {
  return postAuthJson('/api/auth/login/internal-sso', {});
}

export function loginFieldOfficerAccount(username: string, password: string) {
  return postAuthJson('/api/auth/login/petugas', { username, password });
}
