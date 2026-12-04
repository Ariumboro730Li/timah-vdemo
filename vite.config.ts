import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const SNAPSHOTS_DIR = path.resolve(process.cwd(), 'src', 'snapshots');
const UPLOADS_DIR = path.join(SNAPSHOTS_DIR, 'uploads');
const USER_SNAPSHOT_FILE = path.join(SNAPSHOTS_DIR, 'user.json');
const DOMAIN_SNAPSHOTS = new Set([
  'planning',
  'implementation',
  'pumk',
  'monev',
  'governance',
  'pemohon',
  'ppm_flow'
]);

interface SnapshotPemohon {
  id: string;
  username: string;
  category: string;
  fullName: string;
  nik: string;
  email: string;
  phone: string;
  region: string;
  address?: string;
  legalityNo?: string;
  leaderName?: string;
  businessField?: string;
  bankName?: string;
  bankAccount?: string;
  bankAccountHolder?: string;
  password: string;
  createdAt: string;
}

interface SnapshotInternalUser {
  id: string;
  username: string;
  nip: string;
  email: string;
  fullName: string;
  role: string;
  unit: string;
  password: string;
  createdAt: string;
}

interface SnapshotFieldOfficer {
  id: string;
  username: string;
  employeeCode: string;
  fullName: string;
  role: string;
  area: string;
  password: string;
  createdAt: string;
}

interface UserSnapshotData {
  version: number;
  updatedAt: string;
  pemohon: SnapshotPemohon[];
  internalUsers: SnapshotInternalUser[];
  petugasLapangan: SnapshotFieldOfficer[];
}

const DEFAULT_USER_SNAPSHOT: UserSnapshotData = {
  version: 1,
  updatedAt: '2026-12-02T05:00:00.000Z',
  pemohon: [
    {
      id: 'pmh-001',
      username: 'pemohon',
      category: 'Kelompok Masyarakat',
      fullName: 'Kelompok Nelayan Pesisir Belinyu',
      nik: '1901051408860099',
      email: 'pemohon@contoh.id',
      phone: '081234567890',
      region: 'Kabupaten Bangka',
      password: '12345678',
      createdAt: '2026-12-02T05:00:00.000Z'
    }
  ],
  internalUsers: [
    {
      id: 'int-001',
      username: 'superadmin',
      nip: '19900101001',
      email: 'superadmin@pttimah.co.id',
      fullName: 'Super Admin CSR & TJSL',
      role: 'Super Admin',
      unit: 'Divisi CSR & TJSL — Kantor Pusat',
      password: '12345678',
      createdAt: '2026-12-02T05:00:00.000Z'
    },
    {
      id: 'int-002',
      username: 'perencanaan',
      nip: '19920415002',
      email: 'perencanaan@pttimah.co.id',
      fullName: 'Budi Santoso',
      role: 'PIC Perencanaan',
      unit: 'Bidang Perencanaan & RKAP CSR',
      password: '12345678',
      createdAt: '2026-12-03T06:15:00.000Z'
    },
    {
      id: 'int-003',
      username: 'kadiv',
      nip: '19830720003',
      email: 'kadiv.csr@pttimah.co.id',
      fullName: 'Hendri Wijaya',
      role: 'Kepala Divisi',
      unit: 'Divisi CSR & TJSL — Kantor Pusat',
      password: '12345678',
      createdAt: '2026-12-03T06:15:00.000Z'
    },
    {
      id: 'int-004',
      username: 'direksi',
      nip: '19761108004',
      email: 'direksi.tjsl@pttimah.co.id',
      fullName: 'Ir. Rahmat Hidayat',
      role: 'Direksi / Komite',
      unit: 'Direksi & Komite TJSL PT Timah Tbk',
      password: '12345678',
      createdAt: '2026-12-03T06:15:00.000Z'
    },
    {
      id: 'int-005',
      username: 'implementasi',
      nip: '19910812005',
      email: 'implementasi@pttimah.co.id',
      fullName: 'Siti Rahmawati',
      role: 'Bidang Implementasi',
      unit: 'Bidang Implementasi Program CSR',
      password: '12345678',
      createdAt: '2026-12-03T06:15:00.000Z'
    },
    {
      id: 'int-006',
      username: 'reviewer',
      nip: '19930519006',
      email: 'reviewer@pttimah.co.id',
      fullName: 'Dian Pratama',
      role: 'Reviewer BI/BK',
      unit: 'Tim Penilai & Scoring BI/BK',
      password: '12345678',
      createdAt: '2026-12-03T08:05:00.000Z'
    },
    {
      id: 'int-007',
      username: 'komite',
      nip: '19810924007',
      email: 'komite@pttimah.co.id',
      fullName: 'Drs. Agus Setiawan',
      role: 'Komite Seleksi',
      unit: 'Komite Seleksi & Pendanaan TJSL',
      password: '12345678',
      createdAt: '2026-12-03T08:05:00.000Z'
    }
  ],
  petugasLapangan: [
    {
      id: 'ptg-001',
      username: 'petugas',
      employeeCode: 'PTG-BBL-001',
      fullName: 'Rizal Pratama',
      role: 'Petugas Lapangan',
      area: 'Wilayah Operasi Bangka Barat & Utara',
      password: '12345678',
      createdAt: '2026-12-02T05:00:00.000Z'
    }
  ]
};

function ensureSnapshotsDir() {
  if (!fs.existsSync(SNAPSHOTS_DIR)) {
    fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true });
  }
}

function readSnapshotFile<T>(filePath: string, fallbackData: T): T {
  ensureSnapshotsDir();
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(fallbackData, null, 2) + '\n', 'utf-8');
    return structuredClone(fallbackData);
  }
  const raw = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(raw) as T;
}

function writeSnapshotFile<T extends { updatedAt?: string }>(filePath: string, data: T) {
  ensureSnapshotsDir();
  const payload = {
    ...data,
    updatedAt: new Date().toISOString()
  };
  const tmpFile = `${filePath}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2) + '\n', 'utf-8');
  fs.renameSync(tmpFile, filePath);
}

function ensureUserSnapshot(): UserSnapshotData {
  const parsed = readSnapshotFile<Partial<UserSnapshotData>>(USER_SNAPSHOT_FILE, DEFAULT_USER_SNAPSHOT);
  return {
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    pemohon: Array.isArray(parsed.pemohon) ? parsed.pemohon : [],
    internalUsers: Array.isArray(parsed.internalUsers) ? parsed.internalUsers : [],
    petugasLapangan: Array.isArray(parsed.petugasLapangan) ? parsed.petugasLapangan : []
  };
}

function writeUserSnapshot(snapshot: UserSnapshotData) {
  writeSnapshotFile(USER_SNAPSHOT_FILE, snapshot);
}

function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf-8').trim();
        resolve((text ? JSON.parse(text) : {}) as T);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function buildPemohonSession(user: SnapshotPemohon, loginMethod: string) {
  return {
    portal: 'pemohon' as const,
    id: user.id,
    name: user.fullName,
    roleLabel: user.category,
    identifier: user.username,
    detailLabel: 'Username & Kategori',
    detailValue: `@${user.username} · ${user.category}`,
    regionOrUnit: user.region,
    loginMethod,
    signedInAt: new Date().toISOString()
  };
}

function buildInternalSession(user: SnapshotInternalUser, loginMethod: string) {
  return {
    portal: 'internal' as const,
    id: user.id,
    name: user.fullName,
    roleLabel: user.role,
    identifier: user.username,
    detailLabel: 'Username & Peran',
    detailValue: `@${user.username} · ${user.role}`,
    regionOrUnit: user.unit,
    loginMethod,
    signedInAt: new Date().toISOString()
  };
}

function buildPetugasSession(user: SnapshotFieldOfficer, loginMethod: string) {
  return {
    portal: 'petugas' as const,
    id: user.id,
    name: user.fullName,
    roleLabel: user.role,
    identifier: user.username,
    detailLabel: 'Username & Kode Tugas',
    detailValue: `@${user.username} · ${user.employeeCode}`,
    regionOrUnit: user.area,
    loginMethod,
    signedInAt: new Date().toISOString()
  };
}

async function handleUsernameLogin<T extends { username: string; password: string }>(
  req: IncomingMessage,
  res: ServerResponse,
  options: {
    getList: (snap: UserSnapshotData) => T[];
    buildSession: (user: T) => ReturnType<typeof buildPemohonSession | typeof buildInternalSession | typeof buildPetugasSession>;
    portalLabel: string;
  }
) {
  try {
    const body = await readJsonBody<{ username?: string; password?: string }>(req);
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!username || !password) {
      sendJson(res, 400, { error: 'Masukkan username dan kata sandi.' });
      return;
    }

    if (username.includes('@')) {
      sendJson(res, 400, { error: `Gunakan username ${options.portalLabel} untuk masuk, bukan alamat email.` });
      return;
    }

    const snap = ensureUserSnapshot();
    const found = options.getList(snap).find((u) => (u.username || '').toLowerCase() === username);

    if (!found) {
      sendJson(res, 401, {
        error: `Username ${options.portalLabel} tidak ditemukan di snapshots/user.json.`
      });
      return;
    }

    if (found.password !== password) {
      sendJson(res, 401, { error: `Kata sandi akun ${options.portalLabel} tidak sesuai.` });
      return;
    }

    sendJson(res, 200, { session: options.buildSession(found) });
  } catch {
    sendJson(res, 400, { error: `Format permintaan login ${options.portalLabel} tidak valid.` });
  }
}

function attachAuthSnapshotMiddleware(middlewares: {
  use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void;
}) {
  middlewares.use(async (req, res, next) => {
    const urlPath = (req.url || '').split('?')[0];

    if (urlPath === '/api/snapshots/user' && req.method === 'GET') {
      try {
        const snap = ensureUserSnapshot();
        sendJson(res, 200, {
          version: snap.version,
          updatedAt: snap.updatedAt,
          pemohon: snap.pemohon.map(({ password: _pw, ...safe }) => safe),
          internalUsers: snap.internalUsers.map(({ password: _pw, ...safe }) => safe),
          petugasLapangan: snap.petugasLapangan.map(({ password: _pw, ...safe }) => safe)
        });
      } catch {
        sendJson(res, 500, { error: 'Gagal membaca src/snapshots/user.json.' });
      }
      return;
    }

    if (urlPath.startsWith('/api/snapshots/')) {
      const domainName = urlPath.slice('/api/snapshots/'.length).replace(/\/+$/, '');
      if (DOMAIN_SNAPSHOTS.has(domainName)) {
        const filePath = path.join(SNAPSHOTS_DIR, `${domainName}.json`);
        if (req.method === 'GET') {
          try {
            const data = readSnapshotFile<Record<string, unknown>>(filePath, {
              version: 1,
              updatedAt: new Date().toISOString()
            });
            sendJson(res, 200, data);
          } catch {
            sendJson(res, 500, { error: `Gagal membaca src/snapshots/${domainName}.json.` });
          }
          return;
        }
        if (req.method === 'PUT') {
          try {
            const payload = await readJsonBody<Record<string, unknown>>(req);
            writeSnapshotFile(filePath, payload);
            sendJson(res, 200, readSnapshotFile<Record<string, unknown>>(filePath, payload));
          } catch {
            sendJson(res, 400, { error: `Gagal menyimpan src/snapshots/${domainName}.json.` });
          }
          return;
        }
      }
    }

    if (urlPath === '/api/auth/register' && req.method === 'POST') {
      try {
        const body = await readJsonBody<{
          username?: string;
          category?: string;
          fullName?: string;
          nik?: string;
          email?: string;
          phone?: string;
          region?: string;
          password?: string;
        }>(req);

        const username = String(body.username || '').trim().toLowerCase();
        const category = String(body.category || '').trim();
        const fullName = String(body.fullName || '').trim();
        const nik = String(body.nik || '').replace(/\D/g, '');
        const email = String(body.email || '').trim().toLowerCase();
        const phone = String(body.phone || '').trim();
        const region = String(body.region || '').trim();
        const password = String(body.password || '');

        if (!/^[a-z0-9._-]{4,32}$/.test(username)) {
          sendJson(res, 400, {
            error: 'Username wajib 4–32 karakter (huruf kecil, angka, titik, atau garis bawah tanpa spasi).'
          });
          return;
        }
        if (!fullName) {
          sendJson(res, 400, { error: 'Nama lengkap atau nama lembaga/kelompok wajib diisi.' });
          return;
        }
        if (nik.length !== 16) {
          sendJson(res, 400, { error: 'NIK penanggung jawab harus tepat 16 digit angka.' });
          return;
        }
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          sendJson(res, 400, { error: 'Format alamat email tidak valid.' });
          return;
        }
        if (phone.replace(/\D/g, '').length < 9) {
          sendJson(res, 400, { error: 'Nomor HP / WhatsApp aktif minimal 9 digit.' });
          return;
        }
        if (password.length < 8) {
          sendJson(res, 400, { error: 'Kata sandi minimal 8 karakter.' });
          return;
        }

        const snap = ensureUserSnapshot();
        if (snap.pemohon.some((p) => (p.username || '').toLowerCase() === username)) {
          sendJson(res, 409, { error: 'Username ini sudah terdaftar di snapshots/user.json. Pilih username lain.' });
          return;
        }
        if (snap.pemohon.some((p) => p.nik === nik)) {
          sendJson(res, 409, { error: 'NIK ini sudah terdaftar di snapshots/user.json. Silakan masuk menggunakan username Anda.' });
          return;
        }

        const nextSeq = String(snap.pemohon.length + 1).padStart(3, '0');
        const newPemohon: SnapshotPemohon = {
          id: `pmh-${nextSeq}-${Date.now().toString().slice(-4)}`,
          username,
          category: category || 'Kelompok Masyarakat',
          fullName,
          nik,
          email,
          phone,
          region: region || 'Kota Pangkalpinang',
          password,
          createdAt: new Date().toISOString()
        };

        snap.pemohon.push(newPemohon);
        writeUserSnapshot(snap);

        sendJson(res, 201, {
          session: buildPemohonSession(newPemohon, 'Registrasi Akun Pemohon (snapshots/user.json)')
        });
      } catch {
        sendJson(res, 400, { error: 'Format permintaan registrasi tidak valid.' });
      }
      return;
    }

    if (urlPath === '/api/auth/pemohon/profile' && req.method === 'GET') {
      try {
        const parsedUrl = new URL(req.url || '', 'http://localhost');
        const username = String(parsedUrl.searchParams.get('username') || '').trim().toLowerCase();
        const snap = ensureUserSnapshot();
        const found = snap.pemohon.find((u) => (u.username || '').toLowerCase() === username);
        if (!found) {
          sendJson(res, 404, { error: 'Profil pemohon tidak ditemukan.' });
          return;
        }
        const { password: _pw, ...safeProfile } = found;
        sendJson(res, 200, { profile: safeProfile });
      } catch {
        sendJson(res, 500, { error: 'Gagal memuat profil pemohon.' });
      }
      return;
    }

    if (urlPath === '/api/auth/pemohon/profile' && req.method === 'PUT') {
      try {
        const body = await readJsonBody<{
          username?: string;
          category?: string;
          fullName?: string;
          nik?: string;
          email?: string;
          phone?: string;
          region?: string;
          address?: string;
          legalityNo?: string;
          leaderName?: string;
          businessField?: string;
          bankName?: string;
          bankAccount?: string;
          bankAccountHolder?: string;
        }>(req);

        const username = String(body.username || '').trim().toLowerCase();
        const snap = ensureUserSnapshot();
        const idx = snap.pemohon.findIndex((u) => (u.username || '').toLowerCase() === username);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Akun pemohon tidak ditemukan di snapshots/user.json.' });
          return;
        }

        const fullName = String(body.fullName ?? snap.pemohon[idx].fullName).trim();
        const nik = String(body.nik ?? snap.pemohon[idx].nik).replace(/\D/g, '');
        const email = String(body.email ?? snap.pemohon[idx].email).trim().toLowerCase();
        const phone = String(body.phone ?? snap.pemohon[idx].phone).trim();

        if (!fullName) {
          sendJson(res, 400, { error: 'Nama organisasi atau perorangan wajib diisi.' });
          return;
        }
        if (nik.length !== 16) {
          sendJson(res, 400, { error: 'NIK penanggung jawab harus tepat 16 digit angka.' });
          return;
        }
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          sendJson(res, 400, { error: 'Format email tidak valid.' });
          return;
        }
        if (phone.replace(/\D/g, '').length < 9) {
          sendJson(res, 400, { error: 'Nomor HP / WhatsApp minimal 9 digit.' });
          return;
        }

        const updated: SnapshotPemohon = {
          ...snap.pemohon[idx],
          category: String(body.category ?? snap.pemohon[idx].category).trim() || snap.pemohon[idx].category,
          fullName,
          nik,
          email,
          phone,
          region: String(body.region ?? snap.pemohon[idx].region).trim() || snap.pemohon[idx].region,
          address: String(body.address ?? snap.pemohon[idx].address ?? '').trim(),
          legalityNo: String(body.legalityNo ?? snap.pemohon[idx].legalityNo ?? '').trim(),
          leaderName: String(body.leaderName ?? snap.pemohon[idx].leaderName ?? '').trim(),
          businessField: String(body.businessField ?? snap.pemohon[idx].businessField ?? '').trim(),
          bankName: String(body.bankName ?? snap.pemohon[idx].bankName ?? '').trim(),
          bankAccount: String(body.bankAccount ?? snap.pemohon[idx].bankAccount ?? '').trim(),
          bankAccountHolder: String(body.bankAccountHolder ?? snap.pemohon[idx].bankAccountHolder ?? '').trim()
        };

        snap.pemohon[idx] = updated;
        writeUserSnapshot(snap);

        const { password: _pw, ...safeProfile } = updated;
        sendJson(res, 200, {
          profile: safeProfile,
          session: buildPemohonSession(updated, 'Username (snapshots/user.json)')
        });
      } catch {
        sendJson(res, 400, { error: 'Gagal menyimpan pembaruan profil pemohon.' });
      }
      return;
    }

    if (urlPath === '/api/uploads/document' && req.method === 'POST') {
      try {
        const body = await readJsonBody<{
          fileName?: string;
          mimeType?: string;
          dataBase64?: string;
        }>(req);

        const rawName = String(body.fileName || '').trim();
        const mimeType = String(body.mimeType || 'application/octet-stream').trim();
        const dataBase64 = String(body.dataBase64 || '').trim();

        if (!rawName || !dataBase64) {
          sendJson(res, 400, { error: 'Pilih file terlebih dahulu sebelum mengunggah.' });
          return;
        }

        const cleanBase64 = dataBase64.includes(',') ? dataBase64.split(',').pop() || '' : dataBase64;
        const buffer = Buffer.from(cleanBase64, 'base64');
        const maxBytes = 15 * 1024 * 1024;
        if (buffer.length === 0 || buffer.length > maxBytes) {
          sendJson(res, 400, { error: 'Ukuran berkas tidak valid atau melebihi batas 15 MB.' });
          return;
        }

        if (!fs.existsSync(UPLOADS_DIR)) {
          fs.mkdirSync(UPLOADS_DIR, { recursive: true });
        }

        const safeBase = path
          .basename(rawName)
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 80);
        const storedName = `${Date.now()}-${safeBase}`;
        fs.writeFileSync(path.join(UPLOADS_DIR, storedName), buffer);

        sendJson(res, 201, {
          fileName: path.basename(rawName),
          storedName,
          url: `/api/uploads/${encodeURIComponent(storedName)}`,
          sizeBytes: buffer.length,
          mimeType,
          uploadedAt: new Date().toISOString()
        });
      } catch {
        sendJson(res, 400, { error: 'Gagal mengunggah berkas dokumen.' });
      }
      return;
    }

    if (urlPath.startsWith('/api/uploads/') && req.method === 'GET') {
      try {
        const requested = decodeURIComponent(urlPath.slice('/api/uploads/'.length));
        const safeName = path.basename(requested);
        const fullPath = path.join(UPLOADS_DIR, safeName);
        if (!fs.existsSync(fullPath)) {
          sendJson(res, 404, { error: 'Berkas tidak ditemukan.' });
          return;
        }
        const ext = path.extname(safeName).toLowerCase();
        const mimeMap: Record<string, string> = {
          '.pdf': 'application/pdf',
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.webp': 'image/webp',
          '.doc': 'application/msword',
          '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          '.xls': 'application/vnd.ms-excel',
          '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        };
        res.statusCode = 200;
        res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
        res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
        fs.createReadStream(fullPath).pipe(res);
      } catch {
        sendJson(res, 500, { error: 'Gagal membuka berkas dokumen.' });
      }
      return;
    }

    if (urlPath === '/api/auth/login/pemohon' && req.method === 'POST') {
      await handleUsernameLogin(req, res, {
        getList: (snap) => snap.pemohon,
        buildSession: (u) => buildPemohonSession(u, 'Username (snapshots/user.json)'),
        portalLabel: 'pemohon'
      });
      return;
    }

    if (urlPath === '/api/auth/login/internal' && req.method === 'POST') {
      await handleUsernameLogin(req, res, {
        getList: (snap) => snap.internalUsers,
        buildSession: (u) => buildInternalSession(u, 'Username Internal (snapshots/user.json)'),
        portalLabel: 'internal'
      });
      return;
    }

    if (urlPath === '/api/auth/login/petugas' && req.method === 'POST') {
      await handleUsernameLogin(req, res, {
        getList: (snap) => snap.petugasLapangan,
        buildSession: (u) => buildPetugasSession(u, 'PWA Petugas Lapangan (snapshots/user.json)'),
        portalLabel: 'petugas lapangan'
      });
      return;
    }

    if (urlPath === '/api/auth/login/internal-sso' && req.method === 'POST') {
      try {
        const snap = ensureUserSnapshot();
        const superAdmin =
          snap.internalUsers.find((u) => u.role.toLowerCase() === 'super admin') ||
          snap.internalUsers[0];

        if (!superAdmin) {
          sendJson(res, 404, { error: 'User internal belum tersedia di snapshots/user.json.' });
          return;
        }

        sendJson(res, 200, {
          session: buildInternalSession(superAdmin, 'SSO Korporat (snapshots/user.json)')
        });
      } catch {
        sendJson(res, 500, { error: 'Gagal memproses SSO Korporat.' });
      }
      return;
    }

    next();
  });
}

function snapshotAuthPlugin(): Plugin {
  return {
    name: 'timah-snapshot-auth-api',
    configureServer(server) {
      ensureUserSnapshot();
      attachAuthSnapshotMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      ensureUserSnapshot();
      attachAuthSnapshotMiddleware(server.middlewares);
    }
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), snapshotAuthPlugin()],
  server: {
    host: true,
    port: 5173,
    watch: {
      ignored: ['**/src/snapshots/**']
    }
  },
  preview: {
    host: true,
    port: 5173
  }
});
