import fs from 'node:fs';
import path from 'node:path';

/**
 * Lightweight pure-Node PDF 1.4 generator for crisp vector documents (headers,
 * ruled tables, bordered callout boxes, signature blocks) without external deps.
 */
class PdfPageCanvas {
  constructor(width = 595, height = 842) {
    this.width = width;
    this.height = height;
    this.cmds = [];
  }

  esc(text) {
    return String(text)
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .replace(/[^\x20-\x7E]/g, '-');
  }

  fillRect(x, yTop, w, h, r, g, b) {
    const y = this.height - yTop - h;
    this.cmds.push(`q ${r} ${g} ${b} rg ${x} ${y} ${w} ${h} re f Q`);
  }

  strokeRect(x, yTop, w, h, lineWidth = 0.75, r = 0.78, g = 0.82, b = 0.87) {
    const y = this.height - yTop - h;
    this.cmds.push(`q ${lineWidth} w ${r} ${g} ${b} RG ${x} ${y} ${w} ${h} re S Q`);
  }

  line(x1, y1Top, x2, y2Top, lineWidth = 0.75, r = 0.78, g = 0.82, b = 0.87) {
    const y1 = this.height - y1Top;
    const y2 = this.height - y2Top;
    this.cmds.push(`q ${lineWidth} w ${r} ${g} ${b} RG ${x1} ${y1} m ${x2} ${y2} l S Q`);
  }

  text(x, yTop, str, { size = 10, bold = false, color = [0.08, 0.12, 0.18], align = 'left' } = {}) {
    const font = bold ? '/F2' : '/F1';
    const [r, g, b] = color;
    const safe = this.esc(str);
    // Approximate width for right/center alignment (Helvetica ~0.52 * size avg)
    let drawX = x;
    if (align === 'right') {
      drawX = x - safe.length * size * 0.49;
    } else if (align === 'center') {
      drawX = x - (safe.length * size * 0.49) / 2;
    }
    const y = this.height - yTop;
    this.cmds.push(`q ${r} ${g} ${b} rg BT ${font} ${size} Tf 1 0 0 1 ${drawX.toFixed(1)} ${y.toFixed(1)} Tm (${safe}) Tj ET Q`);
  }

  wrappedText(x, yTop, str, maxChars, lineHeight = 14, opts = {}) {
    const words = String(str).split(/\s+/);
    const lines = [];
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).trim().length > maxChars) {
        if (current) lines.push(current);
        current = w;
      } else {
        current = (current + ' ' + w).trim();
      }
    }
    if (current) lines.push(current);
    lines.forEach((ln, idx) => {
      this.text(x, yTop + idx * lineHeight, ln, opts);
    });
    return yTop + lines.length * lineHeight;
  }

  toPdfBuffer() {
    const stream = this.cmds.join('\n');
    const objects = [
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.width} ${this.height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj`,
      '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj',
      `6 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj`
    ];

    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const obj of objects) {
      offsets.push(Buffer.byteLength(pdf, 'utf8'));
      pdf += obj + '\n';
    }
    const xrefOffset = Buffer.byteLength(pdf, 'utf8');
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += '0000000000 65535 f \n';
    for (let i = 1; i <= objects.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    return Buffer.from(pdf, 'utf8');
  }
}

function drawHeader(p, docBadge, title, subtitle) {
  p.fillRect(0, 0, 595, 86, 0.043, 0.122, 0.2);
  p.text(42, 32, 'PT TIMAH Tbk - DIVISI CSR & TJSL', { size: 9, bold: true, color: [0.65, 0.8, 0.95] });
  p.text(553, 32, docBadge, { size: 9, bold: true, color: [0.98, 0.8, 0.35], align: 'right' });
  p.text(42, 54, title, { size: 15, bold: true, color: [1, 1, 1] });
  p.text(42, 71, subtitle, { size: 9.5, color: [0.82, 0.87, 0.92] });
}

function drawFooter(p, docCode) {
  p.line(42, 795, 553, 795, 0.6, 0.82, 0.85, 0.89);
  p.text(42, 812, `Dokumen Sistem TJSL & CSR PT Timah Tbk · ${docCode}`, {
    size: 8.5,
    color: [0.45, 0.5, 0.56]
  });
  p.text(553, 812, 'Halaman 1 dari 1', { size: 8.5, color: [0.45, 0.5, 0.56], align: 'right' });
}

// 1. Kuitansi / Nota / Invoice
function buildKuitansiPdf() {
  const p = new PdfPageCanvas();
  drawHeader(
    p,
    'BUKTI TRANSAKSI LPJ',
    'KUITANSI & REKAPITULASI NOTA PENGELUARAN',
    'Pertanggungjawaban Keuangan Program Pemberdayaan Masyarakat (PPM)'
  );

  // Meta Box
  p.fillRect(42, 104, 511, 88, 0.975, 0.98, 0.988);
  p.strokeRect(42, 104, 511, 88, 0.8);
  p.text(56, 124, 'No. Kuitansi / Invoice', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(190, 124, ': KWT/PPM-2026-230/LPJ-FINAL', { size: 9.5, bold: true });
  p.text(56, 142, 'Diterima Dari', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(190, 142, ': PT Timah Tbk (Divisi CSR & TJSL)', { size: 9.5, bold: true });
  p.text(56, 160, 'Mitra Pelaksana', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(190, 160, ': Kelompok Nelayan Pesisir Belinyu', { size: 9.5, bold: true });
  p.text(56, 178, 'Program / Lokasi', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(190, 178, ': Pelatihan Vokasi Literasi Digital - Kec. Membalong', { size: 9.5 });

  // Highlight Nominal Box
  p.fillRect(42, 206, 511, 44, 0.92, 0.98, 0.95);
  p.strokeRect(42, 206, 511, 44, 0.9, 0.55, 0.82, 0.68);
  p.text(56, 224, 'TOTAL REALISASI PENGELUARAN TERVERIFIKASI', { size: 8.5, bold: true, color: [0.05, 0.35, 0.22] });
  p.text(56, 240, 'Terbilang: Enam Puluh Dua Juta Tujuh Ratus Dua Puluh Ribu Rupiah', { size: 9.5, color: [0.08, 0.25, 0.18] });
  p.text(539, 234, 'Rp 62.720.000', { size: 13, bold: true, color: [0.04, 0.32, 0.18], align: 'right' });

  // Expense Table
  p.text(42, 274, 'Rincian Nota, Faktur & Bukti Belanja Kegiatan', { size: 11, bold: true });
  const tY = 286;
  p.fillRect(42, tY, 511, 24, 0.94, 0.955, 0.97);
  p.strokeRect(42, tY, 511, 24, 0.75);
  p.text(52, tY + 15, 'No', { size: 8.5, bold: true });
  p.text(78, tY + 15, 'No. Nota & Tanggal', { size: 8.5, bold: true });
  p.text(198, tY + 15, 'Uraian Pengeluaran / Pos Anggaran', { size: 8.5, bold: true });
  p.text(412, tY + 15, 'Termin', { size: 8.5, bold: true });
  p.text(543, tY + 15, 'Nominal (Rp)', { size: 8.5, bold: true, align: 'right' });

  const rows = [
    ['1', 'INV-1201 · 2026-12-04', 'Pengadaan Paket Perangkat Komputer & Jaringan', 'Termin 1', '18.500.000'],
    ['2', 'NOTA-1202 · 2026-12-04', 'Rak Perpustakaan Desa & Koleksi Buku Literasi', 'Termin 1', '10.940.000'],
    ['3', 'INV-1209 · 2026-12-05', 'Modul Pelatihan Vokasi & Honor Instruktur', 'Termin 2', '12.236.000'],
    ['4', 'NOTA-1211 · 2026-12-05', 'Konsumsi & Perlengkapan 64 Peserta Pelatihan', 'Termin 2', '8.500.000'],
    ['5', 'INV-1218 · 2026-12-05', 'Uji Kompetensi Peserta & Sertifikasi Vokasi', 'Termin 3', '8.244.000'],
    ['6', 'NOTA-1220 · 2026-12-05', 'Operasional Penutupan, Dokumentasi & BAST', 'Termin 3', '4.300.000']
  ];

  let curY = tY + 24;
  rows.forEach((r) => {
    p.strokeRect(42, curY, 511, 28, 0.6);
    p.text(52, curY + 17, r[0], { size: 9 });
    p.text(78, curY + 17, r[1], { size: 8.5, color: [0.3, 0.35, 0.42] });
    p.text(198, curY + 17, r[2], { size: 9 });
    p.text(412, curY + 17, r[3], { size: 8.5, color: [0.25, 0.3, 0.38] });
    p.text(543, curY + 17, r[4], { size: 9, bold: true, align: 'right' });
    curY += 28;
  });

  // Totals Footer
  p.fillRect(42, curY, 511, 26, 0.96, 0.97, 0.985);
  p.strokeRect(42, curY, 511, 26, 0.75);
  p.text(320, curY + 17, 'Total Realisasi Penggunaan Dana', { size: 9.5, bold: true });
  p.text(543, curY + 17, 'Rp 62.720.000', { size: 10, bold: true, align: 'right' });

  curY += 26;
  p.strokeRect(42, curY, 511, 24, 0.6);
  p.text(320, curY + 16, 'Total Dana Diterima (Termin 1 - 3)', { size: 9, color: [0.35, 0.4, 0.46] });
  p.text(543, curY + 16, 'Rp 64.000.000', { size: 9, align: 'right' });

  curY += 24;
  p.strokeRect(42, curY, 511, 24, 0.6);
  p.text(320, curY + 16, 'Sisa Saldo Dana Tidak Terpakai', { size: 9, color: [0.05, 0.4, 0.24] });
  p.text(543, curY + 16, 'Rp 1.280.000', { size: 9.5, bold: true, color: [0.05, 0.4, 0.24], align: 'right' });

  // Signature block
  const sigY = 610;
  p.text(60, sigY, 'Mengetahui, Tim Keuangan Mitra', { size: 9, color: [0.35, 0.4, 0.46] });
  p.text(370, sigY, 'Membalong, 05 Desember 2026', { size: 9, color: [0.35, 0.4, 0.46] });
  p.text(370, sigY + 14, 'Penanggung Jawab Pelaksana', { size: 9, color: [0.35, 0.4, 0.46] });

  p.strokeRect(370, sigY + 32, 74, 34, 0.75, 0.55, 0.62, 0.7);
  p.text(407, sigY + 48, 'MATERAI', { size: 7.5, bold: true, color: [0.4, 0.48, 0.56], align: 'center' });
  p.text(407, sigY + 58, 'Rp 10.000', { size: 7.5, color: [0.4, 0.48, 0.56], align: 'center' });

  p.line(60, sigY + 88, 220, sigY + 88, 0.7);
  p.text(60, sigY + 102, 'Bendahara Kelompok Pelaksana', { size: 9, bold: true });
  p.line(370, sigY + 88, 535, sigY + 88, 0.7);
  p.text(370, sigY + 102, 'Ketua Kelompok Nelayan Pesisir Belinyu', { size: 9, bold: true });

  drawFooter(p, 'KWT/PPM-2026-230/LPJ');
  return p.toPdfBuffer();
}

// 2. Dokumen LPJ Akhir
function buildLpjPdf() {
  const p = new PdfPageCanvas();
  drawHeader(
    p,
    'DOKUMEN LPJ AKHIR',
    'LAPORAN PERTANGGUNGJAWABAN (LPJ) AKHIR KEGIATAN',
    'Program Pemberdayaan Masyarakat (PPM) - PT Timah Tbk'
  );

  // Identitas Program
  p.fillRect(42, 104, 511, 96, 0.975, 0.98, 0.988);
  p.strokeRect(42, 104, 511, 96, 0.8);
  p.text(56, 122, 'IDENTITAS PROGRAM & PERJANJIAN', { size: 9, bold: true, color: [0.05, 0.2, 0.35] });
  p.text(56, 140, 'No. Tiket / SPK', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(185, 140, ': PPM-2026-230 / SPK/PPM-2026-230', { size: 9.5, bold: true });
  p.text(56, 156, 'Judul Kegiatan', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(185, 156, ': Pelatihan Vokasi Literasi Digital & Perpustakaan Desa - Kec. Membalong', { size: 9.5 });
  p.text(56, 172, 'Mitra / Penerima', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(185, 172, ': Kelompok Nelayan Pesisir Belinyu (64 Penerima Manfaat Langsung)', { size: 9.5 });
  p.text(56, 188, 'Lokasi & Pagu', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(185, 188, ': Kec. Membalong, Kab. Belitung · Pagu Disetujui Rp 64.000.000', { size: 9.5 });

  // Bab I
  p.text(42, 224, 'BAB I. RINGKASAN PELAKSANAAN & CAPAIAN OUTPUT', { size: 10.5, bold: true });
  p.line(42, 230, 553, 230, 0.8, 0.82, 0.85, 0.9);
  let nextY = p.wrappedText(
    42,
    248,
    'Seluruh rangkaian kegiatan Pelatihan Vokasi Literasi Digital dan Perpustakaan Desa telah dilaksanakan 100% sesuai target kerja sama. Sarana perpustakaan desa, perangkat pembelajaran digital, serta sesi pendampingan teknis berjalan optimal dengan keterlibatan aktif 64 penerima manfaat.',
    88,
    14,
    { size: 9.5, color: [0.18, 0.22, 0.28] }
  );
  nextY = p.wrappedText(
    42,
    nextY + 6,
    'Hasil uji kompetensi menunjukkan 89% peserta lulus kualifikasi literasi digital dasar dan pengelolaan usaha berbasis daring, melampaui target minimum KPI sebesar 80%.',
    88,
    14,
    { size: 9.5, color: [0.18, 0.22, 0.28] }
  );

  // Bab II
  const b2Y = nextY + 18;
  p.text(42, b2Y, 'BAB II. REKAPITULASI PENERIMAAN & REALISASI ANGGARAN', { size: 10.5, bold: true });
  p.line(42, b2Y + 6, 553, b2Y + 6, 0.8, 0.82, 0.85, 0.9);

  const tblY = b2Y + 18;
  p.fillRect(42, tblY, 511, 22, 0.94, 0.955, 0.97);
  p.strokeRect(42, tblY, 511, 22, 0.75);
  p.text(54, tblY + 14, 'Tahap Pencairan', { size: 8.5, bold: true });
  p.text(275, tblY + 14, 'Dana Cair', { size: 8.5, bold: true, align: 'right' });
  p.text(395, tblY + 14, 'Realisasi Tahap', { size: 8.5, bold: true, align: 'right' });
  p.text(542, tblY + 14, 'Akumulasi Realisasi', { size: 8.5, bold: true, align: 'right' });

  const trRows = [
    ['Termin 1 (Uang Muka / Awal)', 'Rp 32.000.000', 'Rp 29.440.000', 'Rp 29.440.000 (46%)'],
    ['Termin 2 (Tahap Lanjutan)', 'Rp 19.200.000', 'Rp 20.736.000', 'Rp 50.176.000 (78%)'],
    ['Termin 3 (Pelunasan / Akhir)', 'Rp 12.800.000', 'Rp 12.544.000', 'Rp 62.720.000 (98%)']
  ];
  let rY = tblY + 22;
  trRows.forEach((r) => {
    p.strokeRect(42, rY, 511, 24, 0.6);
    p.text(54, rY + 15, r[0], { size: 9 });
    p.text(275, rY + 15, r[1], { size: 9, align: 'right' });
    p.text(395, rY + 15, r[2], { size: 9, align: 'right' });
    p.text(542, rY + 15, r[3], { size: 9, bold: true, align: 'right' });
    rY += 24;
  });
  p.fillRect(42, rY, 511, 24, 0.92, 0.98, 0.95);
  p.strokeRect(42, rY, 511, 24, 0.75);
  p.text(54, rY + 15, 'TOTAL REALISASI LPJ', { size: 9, bold: true, color: [0.05, 0.35, 0.22] });
  p.text(275, rY + 15, 'Rp 64.000.000', { size: 9, bold: true, align: 'right' });
  p.text(395, rY + 15, 'Rp 62.720.000', { size: 9, bold: true, align: 'right' });
  p.text(542, rY + 15, 'Sisa: Rp 1.280.000', { size: 9, bold: true, color: [0.05, 0.35, 0.22], align: 'right' });

  // Bab III
  const b3Y = rY + 46;
  p.text(42, b3Y, 'BAB III. PERNYATAAN PERTANGGUNGJAWABAN', { size: 10.5, bold: true });
  p.line(42, b3Y + 6, 553, b3Y + 6, 0.8, 0.82, 0.85, 0.9);
  p.wrappedText(
    42,
    b3Y + 22,
    'Demikian Laporan Pertanggungjawaban (LPJ) ini dibuat dengan sebenar-benarnya disertai bukti kuitansi pengeluaran, Berita Acara Serah Terima (BAST), dan dokumentasi lapangan sebagai dasar evaluasi penutupan program oleh PT Timah Tbk.',
    88,
    14,
    { size: 9.5, color: [0.18, 0.22, 0.28] }
  );

  // Signature
  const sY = 665;
  p.text(365, sY, 'Membalong, 05 Desember 2026', { size: 9, color: [0.35, 0.4, 0.46] });
  p.text(365, sY + 14, 'Penanggung Jawab Mitra Pelaksana', { size: 9, color: [0.35, 0.4, 0.46] });
  p.line(365, sY + 66, 535, sY + 66, 0.75);
  p.text(365, sY + 80, 'Ketua Kelompok Nelayan Pesisir Belinyu', { size: 9, bold: true });

  drawFooter(p, 'LPJ-AKHIR/PPM-2026-230');
  return p.toPdfBuffer();
}

// 3. BAST (Berita Acara Serah Terima)
function buildBastPdf() {
  const p = new PdfPageCanvas();
  drawHeader(
    p,
    'BERITA ACARA SERAH TERIMA',
    'BERITA ACARA SERAH TERIMA (BAST) HASIL KEGIATAN',
    'Nomor Resmi: BAST/CSR-TIMAH/2026/PPM-2026-230'
  );

  let y = 114;
  y = p.wrappedText(
    42,
    y,
    'Pada hari ini, Jumat tanggal 05 bulan Desember tahun 2026, bertempat di Kecamatan Membalong, Kabupaten Belitung, telah dilakukan serah terima hasil pelaksanaan Program Pemberdayaan Masyarakat (PPM) PT Timah Tbk oleh dan antara:',
    88,
    14,
    { size: 9.5, color: [0.15, 0.2, 0.26] }
  );

  p.fillRect(42, y + 8, 511, 78, 0.975, 0.98, 0.988);
  p.strokeRect(42, y + 8, 511, 78, 0.8);
  p.text(56, y + 26, '1. PIHAK PERTAMA', { size: 9.5, bold: true });
  p.text(175, y + 26, ': Divisi CSR & TJSL PT Timah Tbk (Bidang Implementasi Program)', { size: 9.5 });
  p.text(56, y + 44, '2. PIHAK KEDUA', { size: 9.5, bold: true });
  p.text(175, y + 44, ': Kelompok Nelayan Pesisir Belinyu (Mitra & Pengelola Lokasi)', { size: 9.5 });
  p.text(56, y + 62, 'Dasar Perjanjian', { size: 9.5, bold: true });
  p.text(175, y + 62, ': SPK/PPM-2026-230 · Nilai Disetujui Rp 64.000.000 (64 Penerima)', { size: 9.5 });

  const tY = y + 104;
  p.text(42, tY, 'Daftar Output Kegiatan & Sarana yang Diserahterimakan:', { size: 10.5, bold: true });
  p.fillRect(42, tY + 12, 511, 22, 0.94, 0.955, 0.97);
  p.strokeRect(42, tY + 12, 511, 22, 0.75);
  p.text(52, tY + 26, 'No', { size: 8.5, bold: true });
  p.text(80, tY + 26, 'Uraian Output / Barang / Sarana', { size: 8.5, bold: true });
  p.text(355, tY + 26, 'Volume', { size: 8.5, bold: true });
  p.text(543, tY + 26, 'Kondisi Fisik', { size: 8.5, bold: true, align: 'right' });

  const items = [
    ['1', 'Unit Komputer & Perangkat Akses Literasi Digital Desa', '4 Set', '100% Baik & Aktif'],
    ['2', 'Rak Buku & Koleksi Bahan Bacaan Perpustakaan Desa', '1 Paket', 'Lengkap & Terpasang'],
    ['3', 'Modul Pelatihan Vokasi & Sertifikat Peserta Pelatihan', '64 Peserta', 'Selesai & Diterima'],
    ['4', 'Laporan Pertanggungjawaban & Dokumentasi Akhir Kegiatan', '1 Berkas', 'Terverifikasi Lengkap']
  ];
  let rowY = tY + 34;
  items.forEach((it) => {
    p.strokeRect(42, rowY, 511, 26, 0.6);
    p.text(52, rowY + 16, it[0], { size: 9 });
    p.text(80, rowY + 16, it[1], { size: 9 });
    p.text(355, rowY + 16, it[2], { size: 9 });
    p.text(543, rowY + 16, it[3], { size: 9, bold: true, color: [0.05, 0.38, 0.22], align: 'right' });
    rowY += 26;
  });

  p.wrappedText(
    42,
    rowY + 20,
    'Dengan ditandatanganinya Berita Acara Serah Terima ini, hasil kegiatan telah diterima dalam kondisi baik untuk dikelola dan dimanfaatkan secara berkelanjutan bagi kepentingan masyarakat sasaran.',
    88,
    14,
    { size: 9.5, color: [0.15, 0.2, 0.26] }
  );

  // Two-column signature block
  const sY = 585;
  p.strokeRect(42, sY, 245, 130, 0.75);
  p.text(164, sY + 20, 'PIHAK PERTAMA', { size: 9, bold: true, align: 'center' });
  p.text(164, sY + 34, 'PT Timah Tbk - Bidang Implementasi CSR', { size: 8.5, color: [0.35, 0.4, 0.46], align: 'center' });
  p.line(70, sY + 95, 258, sY + 95, 0.7);
  p.text(164, sY + 110, 'Siti Rahmawati', { size: 9, bold: true, align: 'center' });

  p.strokeRect(308, sY, 245, 130, 0.75);
  p.text(430, sY + 20, 'PIHAK KEDUA', { size: 9, bold: true, align: 'center' });
  p.text(430, sY + 34, 'Mitra & Penerima Manfaat Membalong', { size: 8.5, color: [0.35, 0.4, 0.46], align: 'center' });
  p.line(336, sY + 95, 524, sY + 95, 0.7);
  p.text(430, sY + 110, 'Kelompok Nelayan Pesisir Belinyu', { size: 9, bold: true, align: 'center' });

  drawFooter(p, 'BAST/CSR-TIMAH/2026/PPM-2026-230');
  return p.toPdfBuffer();
}

// 4. Dokumentasi Hasil Akhir
function buildDokumentasiPdf() {
  const p = new PdfPageCanvas();
  drawHeader(
    p,
    'DOKUMENTASI HASIL AKHIR',
    'DOKUMENTASI VISUAL & BUKTI KEGIATAN AKHIR',
    'Program PPM-2026-230 · Kec. Membalong, Kabupaten Belitung'
  );

  p.fillRect(42, 102, 511, 44, 0.975, 0.98, 0.988);
  p.strokeRect(42, 102, 511, 44, 0.8);
  p.text(56, 120, 'Koordinat Geotag: -2.13160, 106.11690 · Tanggal Verifikasi: 05 Desember 2026', { size: 9.5, bold: true });
  p.text(56, 136, 'Jumlah Penerima Manfaat Tercatat Hadir: 64 Orang (Daftar Hadir Terlampir)', { size: 9, color: [0.35, 0.4, 0.46] });

  const cards = [
    {
      x: 42,
      y: 162,
      tag: 'FOTO 01 · SARANA PERPUSTAKAAN DESA',
      caption: 'Ruang Perpustakaan Desa & 4 unit perangkat komputer literasi digital siap operasional.',
      bg: [0.91, 0.95, 0.98]
    },
    {
      x: 306,
      y: 162,
      tag: 'FOTO 02 · SESI PELATIHAN VOKASI',
      caption: 'Pelaksanaan kelas pelatihan digital bagi warga sasaran bersama instruktur pendamping.',
      bg: [0.92, 0.97, 0.94]
    },
    {
      x: 42,
      y: 382,
      tag: 'FOTO 03 · PRAKTIK PENERIMA MANFAAT',
      caption: 'Peserta mempraktikkan modul administrasi usaha daring dan pengelolaan katalog desa.',
      bg: [0.98, 0.96, 0.91]
    },
    {
      x: 306,
      y: 382,
      tag: 'FOTO 04 · SERAH TERIMA BAST AKHIR',
      caption: 'Penyerahan resmi sarana dan penandatanganan BAST bersama perangkat desa & mitra.',
      bg: [0.94, 0.94, 0.98]
    }
  ];

  cards.forEach((c) => {
    p.strokeRect(c.x, c.y, 247, 202, 0.85);
    p.fillRect(c.x + 10, c.y + 10, 227, 132, c.bg[0], c.bg[1], c.bg[2]);
    p.strokeRect(c.x + 10, c.y + 10, 227, 132, 0.6, 0.72, 0.78, 0.85);
    // Decorative stylized frame lines inside photo box
    p.line(c.x + 10, c.y + 142, c.x + 95, c.y + 82, 0.8, 0.6, 0.68, 0.78);
    p.line(c.x + 95, c.y + 82, c.x + 155, c.y + 118, 0.8, 0.6, 0.68, 0.78);
    p.line(c.x + 155, c.y + 118, c.x + 237, c.y + 72, 0.8, 0.6, 0.68, 0.78);
    p.text(c.x + 123, c.y + 62, c.tag, { size: 8.5, bold: true, color: [0.15, 0.25, 0.38], align: 'center' });
    p.text(c.x + 123, c.y + 132, 'Geotag Terverifikasi · 2026-12-05 WIB', { size: 7.5, color: [0.35, 0.42, 0.5], align: 'center' });
    p.wrappedText(c.x + 12, c.y + 158, c.caption, 42, 12, { size: 8.5, color: [0.2, 0.24, 0.3] });
  });

  // Summary Testimonial Box
  p.fillRect(42, 602, 511, 90, 0.975, 0.985, 0.98);
  p.strokeRect(42, 602, 511, 90, 0.8);
  p.text(56, 622, 'RINGKASAN TESTIMONI & KEHADIRAN PENERIMA MANFAAT', { size: 9, bold: true, color: [0.05, 0.35, 0.22] });
  p.wrappedText(
    56,
    640,
    'Sebanyak 64 peserta terdaftar aktif mengikuti seluruh sesi pelatihan hingga uji kompetensi. Masyarakat Membalong kini memiliki akses fasilitas literasi digital permanen untuk kegiatan belajar dan pemasaran UMKM desa.',
    85,
    14,
    { size: 9, color: [0.18, 0.22, 0.28] }
  );

  drawFooter(p, 'DOK-AKHIR/PPM-2026-230');
  return p.toPdfBuffer();
}

const publicDir = path.resolve(process.cwd(), 'public');
fs.writeFileSync(path.join(publicDir, 'dummy-kuitansi-nota-lpj.pdf'), buildKuitansiPdf());
fs.writeFileSync(path.join(publicDir, 'dummy-dokumen-lpj-akhir.pdf'), buildLpjPdf());
fs.writeFileSync(path.join(publicDir, 'dummy-bast-kegiatan.pdf'), buildBastPdf());
fs.writeFileSync(path.join(publicDir, 'dummy-dokumentasi-hasil-akhir.pdf'), buildDokumentasiPdf());
console.log('Generated 4 dummy LPJ PDFs in public/');
