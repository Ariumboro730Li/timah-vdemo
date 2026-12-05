export interface DynamicLpjPdfInput {
  ticketNo: string;
  title: string;
  partnerName: string;
  locationDetail: string;
  region: string;
  beneficiaryCount: number;
  approvedBudget: number;
  totalReceived: number;
  totalSpent: number;
  remainingBalance: number;
  outcomeSummary: string;
  submittedDate?: string;
  expenseItems: { itemName: string; amount: number }[];
  tranches: {
    termNumber: number;
    label: string;
    amount: number;
    percentage: number;
    status: string;
  }[];
  progressReports: {
    termNumber?: number;
    spentAmount: number;
  }[];
}

function fmtRp(n: number): string {
  return `Rp ${Math.max(0, Math.round(n)).toLocaleString('id-ID')}`;
}

function clipStr(str: string, maxChars: number): string {
  const s = String(str || '').trim();
  if (s.length <= maxChars) return s;
  return `${s.slice(0, Math.max(1, maxChars - 3))}...`;
}

/**
 * Browser-safe pure-TypeScript PDF 1.4 canvas builder (uses TextEncoder,
 * zero Node dependencies) for generating realistic dynamic LPJ PDFs.
 */
class BrowserPdfCanvas {
  private readonly width = 595;
  private readonly height = 842;
  private cmds: string[] = [];

  private esc(text: string): string {
    return String(text)
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .replace(/[^\x20-\x7E]/g, '-');
  }

  fillRect(x: number, yTop: number, w: number, h: number, r: number, g: number, b: number) {
    const y = this.height - yTop - h;
    this.cmds.push(`q ${r} ${g} ${b} rg ${x} ${y} ${w} ${h} re f Q`);
  }

  strokeRect(
    x: number,
    yTop: number,
    w: number,
    h: number,
    lineWidth = 0.75,
    r = 0.78,
    g = 0.82,
    b = 0.87
  ) {
    const y = this.height - yTop - h;
    this.cmds.push(`q ${lineWidth} w ${r} ${g} ${b} RG ${x} ${y} ${w} ${h} re S Q`);
  }

  line(
    x1: number,
    y1Top: number,
    x2: number,
    y2Top: number,
    lineWidth = 0.75,
    r = 0.78,
    g = 0.82,
    b = 0.87
  ) {
    const y1 = this.height - y1Top;
    const y2 = this.height - y2Top;
    this.cmds.push(`q ${lineWidth} w ${r} ${g} ${b} RG ${x1} ${y1} m ${x2} ${y2} l S Q`);
  }

  text(
    x: number,
    yTop: number,
    str: string,
    opts: {
      size?: number;
      bold?: boolean;
      color?: [number, number, number];
      align?: 'left' | 'right' | 'center';
    } = {}
  ) {
    const size = opts.size ?? 10;
    const bold = opts.bold ?? false;
    const [r, g, b] = opts.color ?? [0.08, 0.12, 0.18];
    const align = opts.align ?? 'left';
    const font = bold ? '/F2' : '/F1';
    const safe = this.esc(str);

    let drawX = x;
    if (align === 'right') {
      drawX = x - safe.length * size * 0.49;
    } else if (align === 'center') {
      drawX = x - (safe.length * size * 0.49) / 2;
    }

    const y = this.height - yTop;
    this.cmds.push(
      `q ${r} ${g} ${b} rg BT ${font} ${size} Tf 1 0 0 1 ${drawX.toFixed(1)} ${y.toFixed(
        1
      )} Tm (${safe}) Tj ET Q`
    );
  }

  wrappedText(
    x: number,
    yTop: number,
    str: string,
    maxChars: number,
    lineHeight = 14,
    opts: { size?: number; bold?: boolean; color?: [number, number, number] } = {}
  ): number {
    const words = String(str || '').split(/\s+/);
    const lines: string[] = [];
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
    lines.slice(0, 6).forEach((ln, idx) => {
      this.text(x, yTop + idx * lineHeight, ln, opts);
    });
    return yTop + Math.min(lines.length, 6) * lineHeight;
  }

  toPdfFile(fileName: string): File {
    const encoder = new TextEncoder();
    const stream = this.cmds.join('\n');
    const streamLen = encoder.encode(stream).length;
    const objects = [
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.width} ${this.height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj`,
      '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj',
      `6 0 obj << /Length ${streamLen} >> stream\n${stream}\nendstream endobj`
    ];

    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const obj of objects) {
      offsets.push(encoder.encode(pdf).length);
      pdf += obj + '\n';
    }
    const xrefOffset = encoder.encode(pdf).length;
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += '0000000000 65535 f \n';
    for (let i = 1; i <= objects.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

    const bytes = encoder.encode(pdf);
    return new File([bytes], fileName, { type: 'application/pdf' });
  }
}

function drawHeader(p: BrowserPdfCanvas, docBadge: string, title: string, subtitle: string) {
  p.fillRect(0, 0, 595, 86, 0.043, 0.122, 0.2);
  p.text(42, 32, 'PT TIMAH Tbk - DIVISI CSR & TJSL', {
    size: 9,
    bold: true,
    color: [0.65, 0.8, 0.95]
  });
  p.text(553, 32, docBadge, { size: 9, bold: true, color: [0.98, 0.8, 0.35], align: 'right' });
  p.text(42, 54, title, { size: 15, bold: true, color: [1, 1, 1] });
  p.text(42, 71, clipStr(subtitle, 78), { size: 9.5, color: [0.82, 0.87, 0.92] });
}

function drawFooter(p: BrowserPdfCanvas, docCode: string) {
  p.line(42, 795, 553, 795, 0.6, 0.82, 0.85, 0.89);
  p.text(42, 812, `Dokumen Sistem TJSL & CSR PT Timah Tbk - ${docCode}`, {
    size: 8.5,
    color: [0.45, 0.5, 0.56]
  });
  p.text(553, 812, 'Halaman 1 dari 1', {
    size: 8.5,
    color: [0.45, 0.5, 0.56],
    align: 'right'
  });
}

function buildDynamicKuitansiPdf(input: DynamicLpjPdfInput): File {
  const p = new BrowserPdfCanvas();
  const dateStr = input.submittedDate || new Date().toISOString().slice(0, 10);
  drawHeader(
    p,
    'BUKTI TRANSAKSI LPJ',
    'KUITANSI & REKAPITULASI NOTA PENGELUARAN',
    `Pertanggungjawaban Keuangan ${input.ticketNo} - PT Timah Tbk`
  );

  p.fillRect(42, 104, 511, 88, 0.975, 0.98, 0.988);
  p.strokeRect(42, 104, 511, 88, 0.8);
  p.text(56, 124, 'No. Kuitansi / Referensi', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(190, 124, `: KWT/${input.ticketNo}/LPJ-FINAL`, { size: 9.5, bold: true });
  p.text(56, 142, 'Diterima Dari', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(190, 142, ': PT Timah Tbk (Divisi CSR & TJSL)', { size: 9.5, bold: true });
  p.text(56, 160, 'Mitra Pelaksana', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(190, 160, `: ${clipStr(input.partnerName, 52)}`, { size: 9.5, bold: true });
  p.text(56, 178, 'Program / Lokasi', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(190, 178, `: ${clipStr(`${input.title} (${input.region})`, 54)}`, { size: 9 });

  p.fillRect(42, 206, 511, 44, 0.92, 0.98, 0.95);
  p.strokeRect(42, 206, 511, 44, 0.9, 0.55, 0.82, 0.68);
  p.text(56, 224, 'TOTAL REALISASI PENGELUARAN TERVERIFIKASI', {
    size: 8.5,
    bold: true,
    color: [0.05, 0.35, 0.22]
  });
  p.text(56, 240, `Tanggal Pelaporan: ${dateStr} · Penerima Manfaat: ${input.beneficiaryCount} orang`, {
    size: 9,
    color: [0.08, 0.25, 0.18]
  });
  p.text(539, 234, fmtRp(input.totalSpent), {
    size: 13,
    bold: true,
    color: [0.04, 0.32, 0.18],
    align: 'right'
  });

  p.text(42, 274, 'Rincian Pos Pengeluaran & Bukti Transaksi LPJ', { size: 11, bold: true });
  const tY = 286;
  p.fillRect(42, tY, 511, 24, 0.94, 0.955, 0.97);
  p.strokeRect(42, tY, 511, 24, 0.75);
  p.text(52, tY + 15, 'No', { size: 8.5, bold: true });
  p.text(80, tY + 15, 'No. Bukti', { size: 8.5, bold: true });
  p.text(168, tY + 15, 'Uraian Pengeluaran / Pos Anggaran', { size: 8.5, bold: true });
  p.text(543, tY + 15, 'Nominal', { size: 8.5, bold: true, align: 'right' });

  const displayExpenses =
    input.expenseItems.length > 0
      ? input.expenseItems.slice(0, 7)
      : [{ itemName: 'Realisasi Pelaksanaan Program PPM', amount: input.totalSpent }];

  let curY = tY + 24;
  displayExpenses.forEach((exp, idx) => {
    p.strokeRect(42, curY, 511, 26, 0.6);
    p.text(52, curY + 16, String(idx + 1), { size: 9 });
    p.text(80, curY + 16, `INV-${String(idx + 1).padStart(2, '0')}/${dateStr.slice(5)}`, {
      size: 8.5,
      color: [0.3, 0.35, 0.42]
    });
    p.text(168, curY + 16, clipStr(exp.itemName, 48), { size: 8.8 });
    p.text(543, curY + 16, fmtRp(exp.amount), { size: 9, bold: true, align: 'right' });
    curY += 26;
  });

  p.fillRect(42, curY, 511, 25, 0.96, 0.97, 0.985);
  p.strokeRect(42, curY, 511, 25, 0.75);
  p.text(300, curY + 16, 'Total Realisasi Penggunaan Dana', { size: 9.5, bold: true });
  p.text(543, curY + 16, fmtRp(input.totalSpent), { size: 10, bold: true, align: 'right' });

  curY += 25;
  p.strokeRect(42, curY, 511, 23, 0.6);
  p.text(300, curY + 15, 'Total Dana Diterima', { size: 9, color: [0.35, 0.4, 0.46] });
  p.text(543, curY + 15, fmtRp(input.totalReceived), { size: 9, align: 'right' });

  curY += 23;
  p.strokeRect(42, curY, 511, 23, 0.6);
  p.text(300, curY + 15, 'Sisa Saldo Dana Tidak Terpakai', {
    size: 9,
    color: [0.05, 0.4, 0.24]
  });
  p.text(543, curY + 15, fmtRp(input.remainingBalance), {
    size: 9.5,
    bold: true,
    color: [0.05, 0.4, 0.24],
    align: 'right'
  });

  const sigY = Math.max(curY + 38, 610);
  p.text(60, sigY, 'Tim Keuangan Pelaksana', { size: 9, color: [0.35, 0.4, 0.46] });
  p.text(370, sigY, `${clipStr(input.region, 24)}, ${dateStr}`, {
    size: 9,
    color: [0.35, 0.4, 0.46]
  });
  p.text(370, sigY + 14, 'Penanggung Jawab Mitra', { size: 9, color: [0.35, 0.4, 0.46] });

  p.strokeRect(370, sigY + 30, 74, 32, 0.75, 0.55, 0.62, 0.7);
  p.text(407, sigY + 45, 'MATERAI', {
    size: 7.5,
    bold: true,
    color: [0.4, 0.48, 0.56],
    align: 'center'
  });
  p.text(407, sigY + 55, 'Rp 10.000', {
    size: 7.5,
    color: [0.4, 0.48, 0.56],
    align: 'center'
  });

  p.line(60, sigY + 84, 220, sigY + 84, 0.7);
  p.text(60, sigY + 98, 'Bendahara Kegiatan', { size: 9, bold: true });
  p.line(370, sigY + 84, 535, sigY + 84, 0.7);
  p.text(370, sigY + 98, clipStr(input.partnerName, 30), { size: 9, bold: true });

  drawFooter(p, `KWT/${input.ticketNo}/LPJ`);
  return p.toPdfFile(`Kuitansi-Nota-Invoice-${input.ticketNo}.pdf`);
}

function buildDynamicLpjPdf(input: DynamicLpjPdfInput): File {
  const p = new BrowserPdfCanvas();
  const dateStr = input.submittedDate || new Date().toISOString().slice(0, 10);
  drawHeader(
    p,
    'DOKUMEN LPJ AKHIR',
    'LAPORAN PERTANGGUNGJAWABAN (LPJ) AKHIR KEGIATAN',
    `Program Pemberdayaan Masyarakat (PPM) · ${input.ticketNo}`
  );

  p.fillRect(42, 104, 511, 96, 0.975, 0.98, 0.988);
  p.strokeRect(42, 104, 511, 96, 0.8);
  p.text(56, 122, 'IDENTITAS PROGRAM & PERJANJIAN', {
    size: 9,
    bold: true,
    color: [0.05, 0.2, 0.35]
  });
  p.text(56, 140, 'No. Tiket / SPK', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(185, 140, `: ${input.ticketNo} / SPK/${input.ticketNo}`, { size: 9.5, bold: true });
  p.text(56, 156, 'Judul Kegiatan', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(185, 156, `: ${clipStr(input.title, 56)}`, { size: 9.5 });
  p.text(56, 172, 'Mitra / Penerima', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(
    185,
    172,
    `: ${clipStr(input.partnerName, 34)} (${input.beneficiaryCount.toLocaleString('id-ID')} Penerima)`,
    { size: 9.5 }
  );
  p.text(56, 188, 'Lokasi & Pagu', { size: 9, color: [0.42, 0.47, 0.53] });
  p.text(
    185,
    188,
    `: ${clipStr(`${input.locationDetail}, ${input.region}`, 38)} - ${fmtRp(input.approvedBudget)}`,
    { size: 9.5 }
  );

  p.text(42, 224, 'BAB I. RINGKASAN PELAKSANAAN & CAPAIAN OUTPUT', { size: 10.5, bold: true });
  p.line(42, 230, 553, 230, 0.8, 0.82, 0.85, 0.9);
  const nextY = p.wrappedText(42, 248, input.outcomeSummary, 88, 14, {
    size: 9.5,
    color: [0.18, 0.22, 0.28]
  });

  const b2Y = Math.max(nextY + 18, 330);
  p.text(42, b2Y, 'BAB II. REKAPITULASI PENERIMAAN & REALISASI ANGGARAN', {
    size: 10.5,
    bold: true
  });
  p.line(42, b2Y + 6, 553, b2Y + 6, 0.8, 0.82, 0.85, 0.9);

  const tblY = b2Y + 18;
  p.fillRect(42, tblY, 511, 22, 0.94, 0.955, 0.97);
  p.strokeRect(42, tblY, 511, 22, 0.75);
  p.text(54, tblY + 14, 'Tahap Pencairan', { size: 8.5, bold: true });
  p.text(295, tblY + 14, 'Dana Cair', { size: 8.5, bold: true, align: 'right' });
  p.text(420, tblY + 14, 'Porsi', { size: 8.5, bold: true, align: 'right' });
  p.text(542, tblY + 14, 'Status / Akumulasi', { size: 8.5, bold: true, align: 'right' });

  const sortedTranches =
    input.tranches.length > 0
      ? [...input.tranches].sort((a, b) => a.termNumber - b.termNumber).slice(0, 6)
      : [
          {
            termNumber: 1,
            label: 'Termin 1 (Realisasi Penuh)',
            amount: input.totalReceived,
            percentage: 100,
            status: 'Dicairkan'
          }
        ];

  let rY = tblY + 22;
  sortedTranches.forEach((tr) => {
    const rep = input.progressReports.find((r) => (r.termNumber ?? 1) === tr.termNumber);
    const statusText = rep ? `${fmtRp(rep.spentAmount)}` : tr.status;
    p.strokeRect(42, rY, 511, 24, 0.6);
    p.text(54, rY + 15, clipStr(tr.label, 30), { size: 9 });
    p.text(295, rY + 15, fmtRp(tr.amount), { size: 9, align: 'right' });
    p.text(420, rY + 15, `${tr.percentage}%`, { size: 9, align: 'right' });
    p.text(542, rY + 15, statusText, { size: 9, bold: true, align: 'right' });
    rY += 24;
  });

  p.fillRect(42, rY, 511, 24, 0.92, 0.98, 0.95);
  p.strokeRect(42, rY, 511, 24, 0.75);
  p.text(54, rY + 15, 'TOTAL REALISASI LPJ', {
    size: 9,
    bold: true,
    color: [0.05, 0.35, 0.22]
  });
  p.text(295, rY + 15, fmtRp(input.totalReceived), { size: 9, bold: true, align: 'right' });
  p.text(420, rY + 15, fmtRp(input.totalSpent), { size: 9, bold: true, align: 'right' });
  p.text(542, rY + 15, `Sisa: ${fmtRp(input.remainingBalance)}`, {
    size: 9,
    bold: true,
    color: [0.05, 0.35, 0.22],
    align: 'right'
  });

  const b3Y = Math.min(rY + 42, 620);
  p.text(42, b3Y, 'BAB III. PERNYATAAN PERTANGGUNGJAWABAN', { size: 10.5, bold: true });
  p.line(42, b3Y + 6, 553, b3Y + 6, 0.8, 0.82, 0.85, 0.9);
  p.wrappedText(
    42,
    b3Y + 22,
    `Demikian Laporan Pertanggungjawaban (LPJ) ${input.ticketNo} ini disusun dengan sebenar-benarnya disertai bukti kuitansi, BAST, dan dokumentasi lapangan untuk evaluasi penutupan program oleh PT Timah Tbk.`,
    88,
    14,
    { size: 9.5, color: [0.18, 0.22, 0.28] }
  );

  const sY = 675;
  p.text(365, sY, `${clipStr(input.region, 24)}, ${dateStr}`, {
    size: 9,
    color: [0.35, 0.4, 0.46]
  });
  p.text(365, sY + 14, 'Penanggung Jawab Mitra Pelaksana', { size: 9, color: [0.35, 0.4, 0.46] });
  p.line(365, sY + 62, 535, sY + 62, 0.75);
  p.text(365, sY + 76, clipStr(input.partnerName, 30), { size: 9, bold: true });

  drawFooter(p, `LPJ-AKHIR/${input.ticketNo}`);
  return p.toPdfFile(`Dokumen-LPJ-Akhir-${input.ticketNo}.pdf`);
}

function buildDynamicBastPdf(input: DynamicLpjPdfInput): File {
  const p = new BrowserPdfCanvas();
  const dateStr = input.submittedDate || new Date().toISOString().slice(0, 10);
  drawHeader(
    p,
    'BERITA ACARA SERAH TERIMA',
    'BERITA ACARA SERAH TERIMA (BAST) HASIL KEGIATAN',
    `Nomor Resmi: BAST/CSR-TIMAH/${input.ticketNo}`
  );

  let y = 114;
  y = p.wrappedText(
    42,
    y,
    `Pada tanggal ${dateStr}, bertempat di ${input.locationDetail}, ${input.region}, telah dilakukan serah terima hasil pelaksanaan Program Pemberdayaan Masyarakat (PPM) PT Timah Tbk untuk kegiatan "${input.title}" oleh dan antara:`,
    88,
    14,
    { size: 9.5, color: [0.15, 0.2, 0.26] }
  );

  p.fillRect(42, y + 8, 511, 78, 0.975, 0.98, 0.988);
  p.strokeRect(42, y + 8, 511, 78, 0.8);
  p.text(56, y + 26, '1. PIHAK PERTAMA', { size: 9.5, bold: true });
  p.text(175, y + 26, ': Divisi CSR & TJSL PT Timah Tbk (Bidang Implementasi)', { size: 9.5 });
  p.text(56, y + 44, '2. PIHAK KEDUA', { size: 9.5, bold: true });
  p.text(175, y + 44, `: ${clipStr(input.partnerName, 44)}`, { size: 9.5 });
  p.text(56, y + 62, 'Dasar Perjanjian', { size: 9.5, bold: true });
  p.text(
    175,
    y + 62,
    `: SPK/${input.ticketNo} - Nilai ${fmtRp(input.approvedBudget)} (${input.beneficiaryCount} Penerima)`,
    { size: 9.5 }
  );

  const tY = y + 104;
  p.text(42, tY, 'Daftar Output Kegiatan & Sarana yang Diserahterimakan:', {
    size: 10.5,
    bold: true
  });
  p.fillRect(42, tY + 12, 511, 22, 0.94, 0.955, 0.97);
  p.strokeRect(42, tY + 12, 511, 22, 0.75);
  p.text(52, tY + 26, 'No', { size: 8.5, bold: true });
  p.text(80, tY + 26, 'Uraian Output / Barang / Sarana', { size: 8.5, bold: true });
  p.text(355, tY + 26, 'Volume', { size: 8.5, bold: true });
  p.text(543, tY + 26, 'Kondisi Fisik', { size: 8.5, bold: true, align: 'right' });

  const items = [
    ['1', clipStr(`Sarana / Output Utama: ${input.title}`, 44), '1 Paket', '100% Baik & Aktif'],
    ['2', 'Pendampingan & Partisipasi Penerima Manfaat', `${input.beneficiaryCount} Orang`, 'Selesai & Terlibat'],
    ['3', 'Laporan Realisasi Anggaran & Kuitansi Pengeluaran', fmtRp(input.totalSpent), 'Lengkap & Sah'],
    ['4', 'Laporan Pertanggungjawaban (LPJ) & Dokumentasi Akhir', '1 Berkas', 'Terverifikasi Lengkap']
  ];
  let rowY = tY + 34;
  items.forEach((it) => {
    p.strokeRect(42, rowY, 511, 26, 0.6);
    p.text(52, rowY + 16, it[0], { size: 9 });
    p.text(80, rowY + 16, it[1], { size: 9 });
    p.text(355, rowY + 16, it[2], { size: 9 });
    p.text(543, rowY + 16, it[3], {
      size: 9,
      bold: true,
      color: [0.05, 0.38, 0.22],
      align: 'right'
    });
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

  const sY = 590;
  p.strokeRect(42, sY, 245, 125, 0.75);
  p.text(164, sY + 20, 'PIHAK PERTAMA', { size: 9, bold: true, align: 'center' });
  p.text(164, sY + 34, 'PT Timah Tbk - Divisi CSR & TJSL', {
    size: 8.5,
    color: [0.35, 0.4, 0.46],
    align: 'center'
  });
  p.line(70, sY + 90, 258, sY + 90, 0.7);
  p.text(164, sY + 106, 'Bidang Implementasi CSR', { size: 9, bold: true, align: 'center' });

  p.strokeRect(308, sY, 245, 125, 0.75);
  p.text(430, sY + 20, 'PIHAK KEDUA', { size: 9, bold: true, align: 'center' });
  p.text(430, sY + 34, clipStr(`Mitra - ${input.region}`, 32), {
    size: 8.5,
    color: [0.35, 0.4, 0.46],
    align: 'center'
  });
  p.line(336, sY + 90, 524, sY + 90, 0.7);
  p.text(430, sY + 106, clipStr(input.partnerName, 28), {
    size: 9,
    bold: true,
    align: 'center'
  });

  drawFooter(p, `BAST/CSR-TIMAH/${input.ticketNo}`);
  return p.toPdfFile(`BAST-Serah-Terima-${input.ticketNo}.pdf`);
}

function buildDynamicDokumentasiPdf(input: DynamicLpjPdfInput): File {
  const p = new BrowserPdfCanvas();
  const dateStr = input.submittedDate || new Date().toISOString().slice(0, 10);
  drawHeader(
    p,
    'DOKUMENTASI HASIL AKHIR',
    'DOKUMENTASI VISUAL & BUKTI KEGIATAN AKHIR',
    `${input.ticketNo} - ${input.locationDetail}, ${input.region}`
  );

  p.fillRect(42, 102, 511, 44, 0.975, 0.98, 0.988);
  p.strokeRect(42, 102, 511, 44, 0.8);
  p.text(56, 120, `Program: ${clipStr(input.title, 62)}`, { size: 9.5, bold: true });
  p.text(
    56,
    136,
    `Tanggal: ${dateStr} · Penerima Hadir: ${input.beneficiaryCount} Orang · Mitra: ${clipStr(
      input.partnerName,
      26
    )}`,
    { size: 8.8, color: [0.35, 0.4, 0.46] }
  );

  const cards = [
    {
      x: 42,
      y: 162,
      tag: 'FOTO 01 - LOKASI & SARANA KEGIATAN',
      caption: `Kondisi lokasi pelaksanaan di ${clipStr(input.locationDetail, 26)} beserta sarana utama.`,
      bg: [0.91, 0.95, 0.98] as [number, number, number]
    },
    {
      x: 306,
      y: 162,
      tag: 'FOTO 02 - PELAKSANAAN AKTIVITAS',
      caption: `Pelaksanaan kegiatan bersama ${input.beneficiaryCount} penerima manfaat sasaran.`,
      bg: [0.92, 0.97, 0.94] as [number, number, number]
    },
    {
      x: 42,
      y: 382,
      tag: 'FOTO 03 - PEMANFAATAN OUTPUT',
      caption: 'Output kegiatan dimanfaatkan langsung secara aktif oleh peserta dan kelompok mitra.',
      bg: [0.98, 0.96, 0.91] as [number, number, number]
    },
    {
      x: 306,
      y: 382,
      tag: 'FOTO 04 - SERAH TERIMA BAST AKHIR',
      caption: `Penyerahan hasil kegiatan ${input.ticketNo} dan penutupan bersama perwakilan lokasi.`,
      bg: [0.94, 0.94, 0.98] as [number, number, number]
    }
  ];

  cards.forEach((c) => {
    p.strokeRect(c.x, c.y, 247, 202, 0.85);
    p.fillRect(c.x + 10, c.y + 10, 227, 132, c.bg[0], c.bg[1], c.bg[2]);
    p.strokeRect(c.x + 10, c.y + 10, 227, 132, 0.6, 0.72, 0.78, 0.85);
    p.line(c.x + 10, c.y + 142, c.x + 95, c.y + 82, 0.8, 0.6, 0.68, 0.78);
    p.line(c.x + 95, c.y + 82, c.x + 155, c.y + 118, 0.8, 0.6, 0.68, 0.78);
    p.line(c.x + 155, c.y + 118, c.x + 237, c.y + 72, 0.8, 0.6, 0.68, 0.78);
    p.text(c.x + 123, c.y + 62, c.tag, {
      size: 8.2,
      bold: true,
      color: [0.15, 0.25, 0.38],
      align: 'center'
    });
    p.text(c.x + 123, c.y + 132, `Geotag Terverifikasi - ${dateStr}`, {
      size: 7.5,
      color: [0.35, 0.42, 0.5],
      align: 'center'
    });
    p.wrappedText(c.x + 12, c.y + 158, c.caption, 42, 12, {
      size: 8.5,
      color: [0.2, 0.24, 0.3]
    });
  });

  p.fillRect(42, 602, 511, 92, 0.975, 0.985, 0.98);
  p.strokeRect(42, 602, 511, 92, 0.8);
  p.text(56, 622, 'RINGKASAN HASIL & DAMPAK PROGRAM', {
    size: 9,
    bold: true,
    color: [0.05, 0.35, 0.22]
  });
  p.wrappedText(56, 640, input.outcomeSummary, 85, 13, {
    size: 8.8,
    color: [0.18, 0.22, 0.28]
  });

  drawFooter(p, `DOK-AKHIR/${input.ticketNo}`);
  return p.toPdfFile(`Dokumentasi-Hasil-Akhir-${input.ticketNo}.pdf`);
}

export function generateDynamicLpjDummyFiles(input: DynamicLpjPdfInput): {
  receiptFile: File;
  lpjFile: File;
  bastFile: File;
  finalDocFile: File;
} {
  return {
    receiptFile: buildDynamicKuitansiPdf(input),
    lpjFile: buildDynamicLpjPdf(input),
    bastFile: buildDynamicBastPdf(input),
    finalDocFile: buildDynamicDokumentasiPdf(input)
  };
}
