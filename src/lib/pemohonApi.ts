import { ActiveSession, setActiveSession } from './auth';
import { PemohonProfile, PemohonSnapshotData } from '../types/pemohon';

export async function fetchPemohonSnapshot(): Promise<PemohonSnapshotData> {
  const res = await fetch('/api/snapshots/pemohon', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Gagal memuat data pengajuan dari server.');
  }
  const data = (await res.json()) as Partial<PemohonSnapshotData>;
  return {
    version: typeof data.version === 'number' ? data.version : 1,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    submissions: Array.isArray(data.submissions) ? data.submissions : []
  };
}

export async function savePemohonSnapshot(data: PemohonSnapshotData): Promise<PemohonSnapshotData> {
  const res = await fetch('/api/snapshots/pemohon', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    throw new Error('Gagal menyimpan data ke src/snapshots/pemohon.json.');
  }
  return (await res.json()) as PemohonSnapshotData;
}

export async function fetchPemohonProfile(username: string): Promise<PemohonProfile> {
  const res = await fetch(`/api/auth/pemohon/profile?username=${encodeURIComponent(username)}`, {
    cache: 'no-store'
  });
  const data = (await res.json().catch(() => ({}))) as {
    profile?: PemohonProfile;
    error?: string;
  };
  if (!res.ok || !data.profile) {
    throw new Error(data.error || 'Gagal memuat profil pemohon.');
  }
  return data.profile;
}

export async function updatePemohonProfile(
  payload: Partial<PemohonProfile> & { username: string }
): Promise<{ profile: PemohonProfile; session: ActiveSession }> {
  const res = await fetch('/api/auth/pemohon/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = (await res.json().catch(() => ({}))) as {
    profile?: PemohonProfile;
    session?: ActiveSession;
    error?: string;
  };
  if (!res.ok || !data.profile || !data.session) {
    throw new Error(data.error || 'Gagal menyimpan pembaruan profil.');
  }
  setActiveSession(data.session);
  return { profile: data.profile, session: data.session };
}

export interface UploadedDocumentInfo {
  fileName: string;
  storedName: string;
  url: string;
  sizeBytes: number;
  sizeLabel: string;
  mimeType: string;
  uploadedAt: string;
}

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas dari perangkat Anda.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadPemohonDocument(file: File): Promise<UploadedDocumentInfo> {
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Ukuran berkas melebihi batas maksimal 15 MB.');
  }
  const dataBase64 = await readFileAsBase64(file);
  const res = await fetch('/api/uploads/document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      dataBase64
    })
  });
  const data = (await res.json().catch(() => ({}))) as Partial<UploadedDocumentInfo> & {
    error?: string;
  };
  if (!res.ok || !data.fileName || !data.url) {
    throw new Error(data.error || 'Gagal mengunggah berkas ke server.');
  }
  return {
    fileName: data.fileName,
    storedName: data.storedName || data.fileName,
    url: data.url,
    sizeBytes: data.sizeBytes || file.size,
    sizeLabel: formatFileSize(data.sizeBytes || file.size),
    mimeType: data.mimeType || file.type || 'application/octet-stream',
    uploadedAt: data.uploadedAt || new Date().toISOString().slice(0, 10)
  };
}
