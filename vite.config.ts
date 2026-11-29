import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const SNAPSHOT_FILE = path.join(DATA_DIR, 'snapshot.json');
const SEED_FILE = path.join(DATA_DIR, 'snapshot.seed.json');
const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

function ensureSnapshotExists() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(SNAPSHOT_FILE) && fs.existsSync(SEED_FILE)) {
    fs.copyFileSync(SEED_FILE, SNAPSHOT_FILE);
  }
}

function ensureUploadsDirExists() {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function readRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

function readRequestBuffer(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > maxBytes) {
        aborted = true;
        reject(new Error('FILE_TOO_LARGE'));
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (!aborted) resolve(Buffer.concat(chunks));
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

function attachSnapshotMiddleware(middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void }) {
  middlewares.use(async (req, res, next) => {
    const rawUrl = req.url || '';
    const [urlPath, queryString] = rawUrl.split('?');
    const query = new URLSearchParams(queryString || '');

    // Upload Proposal PDF -> data/uploads/<storedFileName>.pdf
    if (urlPath === '/api/uploads/proposal' && req.method === 'POST') {
      try {
        ensureUploadsDirExists();
        const fileBuffer = await readRequestBuffer(req, MAX_PDF_BYTES);
        if (fileBuffer.length < 5) {
          sendJson(res, 400, { error: 'File PDF kosong atau tidak valid.' });
          return;
        }
        // Validate PDF magic header (%PDF-)
        const headerSig = fileBuffer.subarray(0, 5).toString('ascii');
        if (headerSig !== '%PDF-') {
          sendJson(res, 400, { error: 'File yang diunggah wajib berformat PDF yang valid (.pdf).' });
          return;
        }

        const headerName = req.headers['x-file-name'];
        const decodedName = typeof headerName === 'string' && headerName.trim()
          ? decodeURIComponent(headerName).trim()
          : 'proposal.pdf';
        const baseName = path.basename(decodedName);
        const cleanFileName = baseName.toLowerCase().endsWith('.pdf') ? baseName : `${baseName}.pdf`;
        const safeSlug = cleanFileName
          .replace(/\.pdf$/i, '')
          .replace(/[^a-zA-Z0-9._-]+/g, '_')
          .slice(0, 60) || 'proposal';
        const storedFileName = `${Date.now()}-${safeSlug}.pdf`;
        const targetPath = path.join(UPLOADS_DIR, storedFileName);

        fs.writeFileSync(targetPath, fileBuffer);

        sendJson(res, 200, {
          ok: true,
          fileName: cleanFileName,
          storedFileName,
          url: `/api/uploads/${encodeURIComponent(storedFileName)}`,
          sizeBytes: fileBuffer.length,
          uploadedAt: new Date().toISOString()
        });
      } catch (err: any) {
        if (err?.message === 'FILE_TOO_LARGE') {
          sendJson(res, 413, { error: 'Ukuran file PDF melebihi batas maksimal 15 MB.' });
          return;
        }
        sendJson(res, 500, { error: err?.message || 'Gagal mengunggah file PDF proposal.' });
      }
      return;
    }

    // Serve uploaded Proposal PDF inline or as download
    if (urlPath.startsWith('/api/uploads/') && req.method === 'GET') {
      try {
        const requested = decodeURIComponent(urlPath.slice('/api/uploads/'.length));
        const safeBase = path.basename(requested);
        if (!safeBase || !safeBase.toLowerCase().endsWith('.pdf')) {
          sendJson(res, 400, { error: 'Nama file PDF tidak valid.' });
          return;
        }
        const filePath = path.join(UPLOADS_DIR, safeBase);
        if (!fs.existsSync(filePath)) {
          sendJson(res, 404, { error: 'File PDF proposal tidak ditemukan di server.' });
          return;
        }

        const displayName = path.basename(query.get('name') || safeBase).replace(/["\r\n]/g, '');
        const disposition = query.get('download') === '1' ? 'attachment' : 'inline';
        const fileBuf = fs.readFileSync(filePath);

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Length', String(fileBuf.length));
        res.setHeader('Content-Disposition', `${disposition}; filename="${displayName}"`);
        res.setHeader('Cache-Control', 'no-store');
        res.end(fileBuf);
      } catch (err: any) {
        sendJson(res, 500, { error: err?.message || 'Gagal membaca file PDF proposal.' });
      }
      return;
    }

    if (urlPath === '/api/snapshot' && req.method === 'GET') {
      try {
        ensureSnapshotExists();
        if (!fs.existsSync(SNAPSHOT_FILE)) {
          sendJson(res, 404, { error: 'File data/snapshot.json belum tersedia.' });
          return;
        }
        const raw = fs.readFileSync(SNAPSHOT_FILE, 'utf-8');
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(raw);
      } catch (err: any) {
        sendJson(res, 500, { error: err?.message || 'Gagal membaca data/snapshot.json' });
      }
      return;
    }

    if (urlPath === '/api/snapshot' && (req.method === 'PUT' || req.method === 'POST')) {
      try {
        ensureSnapshotExists();
        const bodyText = await readRequestBody(req);
        const parsed = JSON.parse(bodyText);

        let currentRevision = 0;
        if (fs.existsSync(SNAPSHOT_FILE)) {
          try {
            const existing = JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf-8'));
            currentRevision = Number(existing?.meta?.revision || 0);
          } catch {
            currentRevision = 0;
          }
        }

        const nextRevision = Math.max(currentRevision + 1, Number(parsed?.meta?.revision || 0));
        const updatedSnapshot = {
          ...parsed,
          meta: {
            version: parsed?.meta?.version || '1.0.0',
            revision: nextRevision,
            updatedAt: new Date().toISOString(),
            lastOperation: parsed?.meta?.lastOperation || 'Pembaruan data'
          }
        };

        // Atomic write via temp file to prevent partial JSON corruption
        const tempFile = `${SNAPSHOT_FILE}.tmp`;
        fs.writeFileSync(tempFile, JSON.stringify(updatedSnapshot, null, 2) + '\n', 'utf-8');
        fs.renameSync(tempFile, SNAPSHOT_FILE);

        sendJson(res, 200, { ok: true, meta: updatedSnapshot.meta });
      } catch (err: any) {
        sendJson(res, 500, { error: err?.message || 'Gagal menyimpan data/snapshot.json' });
      }
      return;
    }

    if (urlPath === '/api/snapshot/reset' && req.method === 'POST') {
      try {
        if (!fs.existsSync(SEED_FILE)) {
          sendJson(res, 404, { error: 'File data/snapshot.seed.json tidak ditemukan.' });
          return;
        }
        const seedRaw = JSON.parse(fs.readFileSync(SEED_FILE, 'utf-8'));
        const resetSnapshot = {
          ...seedRaw,
          meta: {
            version: seedRaw?.meta?.version || '1.0.0',
            revision: 1,
            updatedAt: new Date().toISOString(),
            lastOperation: 'Reset snapshot ke data awal (seed)'
          }
        };
        const tempFile = `${SNAPSHOT_FILE}.tmp`;
        fs.writeFileSync(tempFile, JSON.stringify(resetSnapshot, null, 2) + '\n', 'utf-8');
        fs.renameSync(tempFile, SNAPSHOT_FILE);

        sendJson(res, 200, resetSnapshot);
      } catch (err: any) {
        sendJson(res, 500, { error: err?.message || 'Gagal mereset snapshot' });
      }
      return;
    }

    next();
  });
}

function jsonSnapshotApiPlugin(): Plugin {
  return {
    name: 'json-snapshot-api',
    configureServer(server) {
      attachSnapshotMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachSnapshotMiddleware(server.middlewares);
    }
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), jsonSnapshotApiPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: true,
    open: false,
    watch: {
      ignored: ['**/data/snapshot.json', '**/data/snapshot.json.tmp', '**/data/uploads/**']
    }
  }
});
