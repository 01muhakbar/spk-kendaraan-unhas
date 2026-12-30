require('./pdfkitFontResolver');
const PDFDocument = require('pdfkit');
const { getLogoBuffer } = require('./samsatPdfGenerator');
const {
  extractBillingTotals,
  computeLeadTimeDays,
  formatDateShortId,
  resolveVendorTarifJasa
} = require('./spkBillingService');

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN_ID = [
  '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const SATUAN_TERBILANG = [
  '', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan',
  'sepuluh', 'sebelas', 'dua belas', 'tiga belas', 'empat belas', 'lima belas', 'enam belas',
  'tujuh belas', 'delapan belas', 'sembilan belas'
];
const PULUHAN = ['', '', 'dua puluh', 'tiga puluh'];

const formatTanggalTerbilang = (dateString) => {
  if (!dateString) return '—';
  const d = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '—';
  const tgl = d.getDate();
  const bln = BULAN_ID[d.getMonth() + 1];
  const thn = d.getFullYear();

  let tglTerbilang = '';
  if (tgl === 1) tglTerbilang = 'satu';
  else if (tgl < 20) tglTerbilang = SATUAN_TERBILANG[tgl];
  else if (tgl < 30) tglTerbilang = tgl === 20 ? 'dua puluh' : `dua puluh ${SATUAN_TERBILANG[tgl % 10]}`;
  else tglTerbilang = tgl === 30 ? 'tiga puluh' : 'tiga puluh satu';

  const ribuan = Math.floor(thn / 1000);
  const sisa = thn % 1000;
  const ratusan = Math.floor(sisa / 100);
  const puluhan = sisa % 100;
  let thnTerbilang = '';
  if (ribuan) thnTerbilang += `${SATUAN_TERBILANG[ribuan]} ribu`;
  if (ratusan) thnTerbilang += ` ${SATUAN_TERBILANG[ratusan]} ratus`;
  if (puluhan >= 20) {
    thnTerbilang += ` ${PULUHAN[Math.floor(puluhan / 10)]}${puluhan % 10 ? ` ${SATUAN_TERBILANG[puluhan % 10]}` : ''}`;
  } else if (puluhan > 0) {
    thnTerbilang += ` ${SATUAN_TERBILANG[puluhan]}`;
  }

  return `hari ${HARI_ID[d.getDay()]} tanggal ${tglTerbilang} bulan ${bln} tahun ${thnTerbilang.trim()}`;
};

const formatDate = (dateString) => {
  if (!dateString) return '—';
  const d = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getDate()} ${BULAN_ID[d.getMonth() + 1]} ${d.getFullYear()}`;
};

const formatHariTanggal = (dateString) => {
  if (!dateString) return '—';
  const d = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '—';
  return `${HARI_ID[d.getDay()]}, ${d.getDate()} ${BULAN_ID[d.getMonth() + 1]} ${d.getFullYear()}`;
};

const capitalizeEachWord = (str) => {
  if (!str) return '';
  return String(str).toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
};

const parseJSONArray = (data) => {
  if (Array.isArray(data)) return data;
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

const replaceVars = (text, spk) => {
  if (!text) return text;
  const effectiveSerahTerima = spk.tanggalSelesaiBengkel || spk.tanggalMasukBengkel;
  return String(text)
    .replace(/\{\{tanggal_laporan\}\}/g, formatDate(spk.tanggalLaporan))
    .replace(/\{\{tanggal_masuk_bengkel\}\}/g, formatDate(spk.tanggalMasukBengkel))
    .replace(/\{\{tanggal_masuk_terbilang\}\}/g, formatTanggalTerbilang(spk.tanggalMasukBengkel))
    .replace(/\{\{tanggal_selesai_bengkel\}\}/g, formatDate(effectiveSerahTerima))
    .replace(/\{\{tanggal_selesai_terbilang\}\}/g, formatTanggalTerbilang(effectiveSerahTerima));
};

const formatRupiah = (amount) => {
  const num = Math.round(Number(amount) || 0);
  return `Rp ${num.toLocaleString('id-ID')}`;
};

const parseNumericQty = (rawQty) => {
  if (rawQty === undefined || rawQty === null || rawQty === '') return null;
  const num = Number(String(rawQty).replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(num) && num > 0 ? num : null;
};

const drawKopSurat = (doc, { logoBuffer, kopSettings = {}, leftMargin = 50, rightMargin = 545 }) => {
  const headerTop = 36;
  const logoWidth = 62;
  const logoHeight = 62;

  if (logoBuffer) {
    doc.image(logoBuffer, leftMargin, headerTop, { width: logoWidth, fit: [logoWidth, logoHeight] });
  }

  const centerLeft = leftMargin + logoWidth + 12;
  const centerWidth = 240;

  const kopKiri1 = kopSettings.KOP_KIRI_1 ?? 'KEMENTERIAN PENDIDIKAN TINGGI, SAINS,';
  const kopKiri2 = kopSettings.KOP_KIRI_2 ?? 'DAN TEKNOLOGI';
  const kopKiri3 = kopSettings.KOP_KIRI_3 ?? 'UNIVERSITAS HASANUDDIN';
  const kopKiri4 = kopSettings.KOP_KIRI_4 ?? '';

  const textBlockHeight = kopKiri4.trim() ? 52 : 40;
  const textStartY = headerTop + Math.max(0, (logoHeight - textBlockHeight) / 2);

  doc.font('Times-Roman').fontSize(10);
  if (kopKiri1) doc.text(kopKiri1, centerLeft, textStartY, { width: centerWidth, lineGap: 1 });
  if (kopKiri2) doc.text(kopKiri2, centerLeft, doc.y, { width: centerWidth, lineGap: 1 });
  if (kopKiri3) doc.font('Times-Bold').fontSize(13).text(kopKiri3, centerLeft, doc.y + 1, { width: centerWidth, characterSpacing: 0.8 });
  if (kopKiri4 && kopKiri4.trim()) {
    doc.font('Times-Bold').fontSize(11.5).text(kopKiri4, centerLeft, doc.y + 1, { width: centerWidth, characterSpacing: 0.6 });
  }
  const leftBottom = doc.y;

  const rightLeft = 365;
  const rightWidth = rightMargin - rightLeft;
  const rightLines = [
    kopSettings.KOP_KANAN_1 ?? 'Jalan Perintis Kemerdekaan Km. 10',
    kopSettings.KOP_KANAN_2 ?? 'Tamalanrea, Makassar 90245',
    kopSettings.KOP_KANAN_3 ?? 'Telepon (0411) 586200',
    kopSettings.KOP_KANAN_4 ?? 'e-mail: office@unhas.ac.id',
    kopSettings.KOP_KANAN_5 ?? 'Laman: www.unhas.ac.id'
  ].filter(l => l && l.trim() !== '');

  doc.font('Times-Roman').fontSize(8);
  let rightY = textStartY + 2;
  for (const line of rightLines) {
    doc.text(line, rightLeft, rightY, { width: rightWidth, align: 'right' });
    rightY += 10;
  }

  return Math.max(leftBottom, rightY, headerTop + logoHeight) + 18;
};

const drawKeyValueTable = (doc, rows, { x = 50, y, labelWidth = 115, fontSize = 10.5 } = {}) => {
  let currentY = y;
  doc.fontSize(fontSize);
  for (const [label, value, boldValue = false] of rows) {
    doc.font('Times-Roman').text(label, x, currentY, { width: labelWidth });
    doc.text(':', x + labelWidth, currentY, { width: 10 });
    doc.font(boldValue ? 'Times-Bold' : 'Times-Roman').text(value || '-', x + labelWidth + 12, currentY, { width: 545 - (x + labelWidth + 12) });
    currentY = doc.y + 3;
  }
  return currentY;
};

const drawTableCell = (doc, text, x, y, width, height, { align = 'left', bold = false, fontSize = 9, fill = null } = {}) => {
  if (fill) {
    doc.save();
    doc.rect(x, y, width, height).fill(fill);
    doc.restore();
  }
  doc.rect(x, y, width, height).stroke('#000000');
  doc.font(bold ? 'Times-Bold' : 'Times-Roman').fontSize(fontSize).fillColor('#000000');
  doc.text(text || '', x + 4, y + 5, { width: width - 8, align });
};

/**
 * Menghasilkan Buffer PDF 5-lembar dokumen SPK UNHAS.
 */
const generateSpkPDF = async ({
  spk = {},
  pejabat = [],
  kopSettings = {},
  lembarSettings = {},
  logoUrl = null
}) => {
  const logoBuffer = await getLogoBuffer(logoUrl);
  const kendaraan = spk.vehicle || {};
  const vendor = spk.vendor || {};

  const kasiTU = pejabat.find(p => p.kategori_peran === 'KASI_TU');
  const teknisiList = pejabat.filter(p => p.kategori_peran === 'TEKNISI');
  const teknisi1 = teknisiList[0];
  const teknisi2 = teknisiList[1];
  const kepalaSubdit = pejabat.find(p => p.kategori_peran === 'KASUBDIT');

  const daftarKerusakan = parseJSONArray(spk.daftarKerusakan).filter(item => item && String(item).trim() !== '');
  const tabelPengecekan = parseJSONArray(spk.tabelPengecekan);
  const tabelPekerjaan = parseJSONArray(spk.tabelPekerjaan);

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 36, bottom: 36, left: 50, right: 50 },
        info: {
          Title: `SPK_${(spk.nomorSPK || 'PENGAJUAN').replace(/\//g, '-')}_${(kendaraan.nomor_polisi || 'UNHAS').replace(/\s+/g, '-')}`,
          Author: 'Universitas Hasanuddin'
        }
      });

      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);

      const left = 50;
      const right = 545;
      const contentWidth = right - left;

      // ─── LEMBAR 1 ───
      let y = drawKopSurat(doc, { logoBuffer, kopSettings, leftMargin: left, rightMargin: right });
      doc.font('Times-Roman').fontSize(10.5).text('Kepada Yth.', left, y);
      doc.text(':', left + 80, y);
      doc.font('Times-Bold').text(kasiTU?.jabatan || 'Kepala Seksi Tata Usaha dan Rumah Tangga', left + 92, y);
      doc.font('Times-Roman').text('Universitas Hasanuddin', left + 92, doc.y + 1);
      doc.text('di Makassar', left + 92, doc.y + 1);

      y = doc.y + 18;
      doc.text(
        replaceVars(lembarSettings.LEMBAR1_PENGANTAR, spk) || 'Dengan hormat dilaporkan bahwa kendaraan dinas operasional Universitas Hasanuddin:',
        left, y, { width: contentWidth, align: 'justify' }
      );

      y = drawKeyValueTable(doc, [
        ['Nomor Polisi', (kendaraan.nomor_polisi || '-').toUpperCase(), true],
        ['Merek / Type', capitalizeEachWord(kendaraan.merek_type) || '-'],
        ['Jenis Kendaraan', capitalizeEachWord(kendaraan.jenis_kendaraan) || '-'],
        ['Pengguna / Sopir', capitalizeEachWord(kendaraan.nama_sopir) || '-'],
        ['Tanggal Laporan', `Makassar, ${formatDate(spk.tanggalLaporan)}`]
      ], { x: left, y: doc.y + 10 });

      y += 8;
      doc.font('Times-Bold').fontSize(10.5).text(
        replaceVars(lembarSettings.LEMBAR1_DUGAAN, spk) || 'Adapun dugaan kerusakan sebagai berikut:',
        left, y
      );
      y = doc.y + 6;
      doc.font('Times-Roman').fontSize(10.5);
      daftarKerusakan.forEach((item, idx) => {
        doc.text(`${idx + 1}. ${item}`, left + 12, y, { width: contentWidth - 12 });
        y = doc.y + 4;
      });

      doc.text(
        replaceVars(lembarSettings.LEMBAR1_PENUTUP, spk) || 'Demikian laporan ini dibuat dengan sebenar-benarnya untuk dapat ditindaklanjuti sebagaimana mestinya.',
        left, y + 12, { width: contentWidth, align: 'justify' }
      );

      const sigY1 = doc.y + 36;
      const sigXRight = right - 190;
      doc.font('Times-Roman').fontSize(10).text(`Makassar, ${formatDate(spk.tanggalLaporan)}`, sigXRight, sigY1, { width: 190, align: 'center' });
      doc.text('Yang Melaporkan / Sopir,', sigXRight, doc.y + 1, { width: 190, align: 'center' });
      const pelaporNama = spk.pelaporType === 'Manual'
        ? '(.........................................)'
        : (capitalizeEachWord(kendaraan.nama_sopir) || '___________________');
      doc.font(pelaporNama.startsWith('(') ? 'Times-Roman' : 'Times-Bold')
        .text(pelaporNama, sigXRight, doc.y + 48, { width: 190, align: 'center' });

      // ─── LEMBAR 2 ───
      doc.addPage();
      y = drawKopSurat(doc, { logoBuffer, kopSettings, leftMargin: left, rightMargin: right });
      doc.font('Times-Roman').fontSize(10.5).text('Tanggal', left, y);
      doc.text(':', left + 140, y);
      doc.text(`Makassar, ${formatDate(spk.tanggalLaporan)}`, left + 152, y);
      y = doc.y + 4;
      doc.text('Kepada Yth.', left, y);
      doc.text(':', left + 140, y);
      doc.text(kepalaSubdit?.jabatan || 'Kepala Subdit. Kerumahtanggaan dan Keprotokolan', left + 152, y);
      doc.text('Universitas Hasanuddin', left + 152, doc.y + 1);
      doc.text('di Makassar', left + 152, doc.y + 1);

      y = doc.y + 20;
      doc.font('Times-Bold').fontSize(11).text(
        (replaceVars(lembarSettings.LEMBAR2_JUDUL, spk) || 'Surat Pengantar Pemeriksaan Kendaraan Dinas').toUpperCase(),
        left, y, { width: contentWidth, align: 'center' }
      );

      y = doc.y + 16;
      doc.font('Times-Roman').fontSize(10.5).text(
        replaceVars(lembarSettings.LEMBAR2_PENGANTAR, spk) || `Bersama ini kami sampaikan bahwa berdasarkan bukti pengecekan fisik terlampir pada tanggal ${formatDate(spk.tanggalLaporan)}, mohon bantuan Tim Teknisi Kendaraan Dinas Universitas Hasanuddin untuk melakukan pemeriksaan/pengecekan fisik terhadap kendaraan dinas dengan data sebagai berikut:`,
        left, y, { width: contentWidth, align: 'justify' }
      );

      y = drawKeyValueTable(doc, [
        ['Nomor Polisi', (kendaraan.nomor_polisi || '-').toUpperCase(), true],
        ['Merek / Type', capitalizeEachWord(kendaraan.merek_type) || '-'],
        ['Jenis Kendaraan', capitalizeEachWord(kendaraan.jenis_kendaraan) || '-'],
        ['Pengguna / Sopir', capitalizeEachWord(kendaraan.nama_sopir) || '-']
      ], { x: left + 15, y: doc.y + 12 });

      doc.font('Times-Roman').fontSize(10.5).text(
        replaceVars(lembarSettings.LEMBAR2_PENUTUP, spk) || 'Demikian surat pengantar ini dibuat untuk dapat ditindaklanjuti sebagaimana mestinya.',
        left, y + 12, { width: contentWidth, align: 'justify' }
      );

      const sigY2 = doc.y + 40;
      const sigX2 = right - 220;
      doc.font('Times-Roman').fontSize(10.5).text(`Makassar, ${formatDate(spk.tanggalLaporan)}`, sigX2, sigY2, { width: 220, align: 'right' });
      doc.text(`${kasiTU?.jabatan || 'Kepala Seksi Tata Usaha dan RT'},`, sigX2, doc.y + 4, { width: 220, align: 'right' });
      doc.font('Times-Bold').text(kasiTU?.nama_lengkap || 'Jayadi Arifin, SE', sigX2, doc.y + 52, { width: 220, align: 'right' });
      doc.font('Times-Roman').text(`NIP. ${kasiTU?.nip_nik || '197209162014091001'}`, sigX2, doc.y + 2, { width: 220, align: 'right' });

      // ─── LEMBAR 3 ───
      doc.addPage();
      y = drawKopSurat(doc, { logoBuffer, kopSettings, leftMargin: left, rightMargin: right });
      doc.font('Times-Bold').fontSize(11).text(
        (replaceVars(lembarSettings.LEMBAR3_JUDUL, spk) || 'Bukti Pengecekan / Pemeriksaan Fisik Kendaraan Dinas').toUpperCase(),
        left, y, { width: contentWidth, align: 'center' }
      );

      y = drawKeyValueTable(doc, [
        ['Nomor Polisi', (kendaraan.nomor_polisi || '-').toUpperCase(), true],
        ['Merek / Type', capitalizeEachWord(kendaraan.merek_type) || '-'],
        ['Hari / Tanggal', formatHariTanggal(spk.tanggalPengecekan)]
      ], { x: left, y: doc.y + 12 });

      y += 10;
      const colW = [30, 195, 70, 70, 130]; // sum = 495 = contentWidth
      drawTableCell(doc, 'No.', left, y, colW[0], 36, { align: 'center', bold: true, fill: '#f3f4f6' });
      drawTableCell(doc, 'Komponen Yang Dicek', left + colW[0], y, colW[1], 36, { bold: true, fill: '#f3f4f6' });
      drawTableCell(doc, 'Rekomendasi Hasil Pemeriksaan', left + colW[0] + colW[1], y, colW[2] + colW[3], 18, { align: 'center', bold: true, fontSize: 8.5, fill: '#f3f4f6' });
      drawTableCell(doc, 'Perbaikan', left + colW[0] + colW[1], y + 18, colW[2], 18, { align: 'center', bold: true, fontSize: 8.5, fill: '#f3f4f6' });
      drawTableCell(doc, 'Penggantian', left + colW[0] + colW[1] + colW[2], y + 18, colW[3], 18, { align: 'center', bold: true, fontSize: 8.5, fill: '#f3f4f6' });
      drawTableCell(doc, 'Keterangan', left + colW[0] + colW[1] + colW[2] + colW[3], y, colW[4], 36, { bold: true, fill: '#f3f4f6' });
      y += 36;

      const cekRows = tabelPengecekan.length > 0
        ? tabelPengecekan
        : Array.from({ length: 5 }, () => ({ komponenRusak: '', rekomendasi: '', keterangan: '' }));

      cekRows.forEach((row, idx) => {
        const rowH = 22;
        drawTableCell(doc, String(idx + 1), left, y, colW[0], rowH, { align: 'center' });
        drawTableCell(doc, row.komponenRusak || '', left + colW[0], y, colW[1], rowH);
        drawTableCell(doc, row.rekomendasi === 'Perbaikan' ? 'V' : '', left + colW[0] + colW[1], y, colW[2], rowH, { align: 'center' });
        drawTableCell(doc, row.rekomendasi === 'Penggantian' ? 'V' : '', left + colW[0] + colW[1] + colW[2], y, colW[3], rowH, { align: 'center' });
        drawTableCell(doc, row.keterangan || '', left + colW[0] + colW[1] + colW[2] + colW[3], y, colW[4], rowH);
        y += rowH;
      });

      doc.font('Times-Roman').fontSize(10.5).text(
        replaceVars(lembarSettings.LEMBAR3_PENUTUP, spk) || 'Demikian hasil pengecekan ini kami laporkan untuk dapat ditindaklanjuti.',
        left, y + 20, { width: contentWidth }
      );
      y = doc.y + 18;
      doc.font('Times-Bold').text('Tim Teknisi Otomotif Unhas', left, y);
      y = doc.y + 12;

      const techRows = [
        ['1.', teknisi1?.nama_lengkap || 'Arifuddin, ST', `NIP. ${teknisi1?.nip_nik || '7371123008640002'}`],
        ['2.', teknisi2?.nama_lengkap || 'Syaripuddin, S.E', `NIP. ${teknisi2?.nip_nik || '198508272018015001'}`]
      ];
      for (const [no, nama, nip] of techRows) {
        doc.font('Times-Roman').fontSize(10.5).text(no, left, y);
        doc.font('Times-Bold').text(nama, left + 22, y);
        doc.font('Times-Roman').text(nip, left + 22, doc.y + 2);
        doc.text('(.................................)', left + 220, y + 6);
        y = doc.y + 18;
      }

      // ─── LEMBAR 4 ───
      doc.addPage();
      y = drawKopSurat(doc, { logoBuffer, kopSettings, leftMargin: left, rightMargin: right });
      doc.font('Times-Bold').fontSize(11).text(
        (replaceVars(lembarSettings.LEMBAR4_JUDUL, spk) || 'PERMINTAAN PEMERIKSAAN / PERBAIKAN KENDARAAN').toUpperCase(),
        left, y, { width: contentWidth, align: 'center' }
      );
      doc.font('Times-Roman').fontSize(9.5).text(`Nomor: ${spk.nomorSPK || '—'}`, left, doc.y + 2, { width: contentWidth, align: 'center' });

      y = doc.y + 16;
      doc.font('Times-Roman').fontSize(10.5).text('Kepada Yth.', left, y);
      doc.text(':', left + 75, y);
      doc.font('Times-Bold').text(vendor.nama_bengkel || '___________________', left + 87, y);
      if (vendor.alamat_kontak) {
        doc.font('Times-Roman').text(vendor.alamat_kontak, left + 87, doc.y + 2, { width: contentWidth - 87 });
      }

      y = doc.y + 14;
      doc.font('Times-Roman').fontSize(10.5).text(
        replaceVars(lembarSettings.LEMBAR4_PENGANTAR, spk) || 'Mohon diperiksa/ diperbaiki Kendaraan Dinas Universitas Hasanuddin:',
        left, y, { width: contentWidth, align: 'justify' }
      );

      y = drawKeyValueTable(doc, [
        ['Nomor Polisi', (kendaraan.nomor_polisi || '-').toUpperCase(), true],
        ['Merek / Type', capitalizeEachWord(kendaraan.merek_type) || '-'],
        ['Jenis Kendaraan', capitalizeEachWord(kendaraan.jenis_kendaraan) || '-'],
        ['Pengguna / Sopir', capitalizeEachWord(kendaraan.nama_sopir) || '-']
      ], { x: left + 15, y: doc.y + 10 });

      doc.font('Times-Bold').fontSize(10.5).text(
        replaceVars(lembarSettings.LEMBAR4_PEKERJAAN, spk) || 'Adapun pekerjaan yang dimohonkan:',
        left, y + 8
      );
      y = doc.y + 4;
      doc.font('Times-Roman').fontSize(10.5);
      daftarKerusakan.forEach((item, idx) => {
        doc.text(`${idx + 1}. ${item}`, left + 15, y, { width: contentWidth - 15 });
        y = doc.y + 2;
      });

      doc.text(
        replaceVars(lembarSettings.LEMBAR4_PENUTUP, spk) || 'Demikian surat permintaan ini disampaikan, atas perhatian dan kerja samanya diucapkan terima kasih.',
        left, y + 12, { width: contentWidth, align: 'justify' }
      );

      // Tanda tangan Lembar 4 di tengah (center) sesuai hasil audit terbaru
      const centerBoxW = 260;
      const centerBoxX = left + (contentWidth - centerBoxW) / 2;
      const sigY4 = doc.y + 32;
      doc.font('Times-Roman').fontSize(10.5).text(`Makassar, ${formatDate(spk.tanggalPersetujuan)}`, centerBoxX, sigY4, { width: centerBoxW, align: 'center' });
      doc.font('Times-Bold').text('Disetujui:', centerBoxX, doc.y + 2, { width: centerBoxW, align: 'center' });
      doc.font('Times-Roman').text('Kepala Subdit. Kerumahtanggaan', centerBoxX, doc.y + 8, { width: centerBoxW, align: 'center' });
      doc.text('dan Keprotokolan,', centerBoxX, doc.y + 1, { width: centerBoxW, align: 'center' });
      doc.font('Times-Bold').text(kepalaSubdit?.nama_lengkap || 'Baharuddin, S.S., M. Si.', centerBoxX, doc.y + 52, { width: centerBoxW, align: 'center' });
      doc.font('Times-Roman').text(`NIP. ${kepalaSubdit?.nip_nik || '197512172014091003'}`, centerBoxX, doc.y + 2, { width: centerBoxW, align: 'center' });

      // ─── LEMBAR 5 ───
      doc.addPage();
      y = drawKopSurat(doc, { logoBuffer, kopSettings, leftMargin: left, rightMargin: right });
      doc.font('Times-Bold').fontSize(11).text(
        (replaceVars(lembarSettings.LEMBAR5_JUDUL, spk) || 'Tanda Terima Pekerjaan Perbaikan Kendaraan Dinas').toUpperCase(),
        left, y, { width: contentWidth, align: 'center' }
      );

      const effectiveDateL5 = spk.tanggalSelesaiBengkel || spk.tanggalMasukBengkel;
      const leadTimeDays = computeLeadTimeDays(spk.tanggalMasukBengkel, spk.tanggalSelesaiBengkel);
      const leadTimeLabel = leadTimeDays === null
        ? ''
        : (leadTimeDays === 0 ? ' (Selesai di hari yang sama)' : ` (Durasi: ${leadTimeDays} hari)`);

      doc.font('Times-Roman').fontSize(10).text(
        replaceVars(lembarSettings.LEMBAR5_PENGANTAR, spk) || `Pada hari ini, ${formatHariTanggal(effectiveDateL5)} atau ${formatTanggalTerbilang(effectiveDateL5)}, telah diserahterimakan kendaraan dinas sebagai berikut:`,
        left, doc.y + 12, { width: contentWidth, align: 'justify' }
      );

      const l5MetaRows = [
        ['Nomor Polisi (DD)', (kendaraan.nomor_polisi || '-').toUpperCase(), true],
        ['Jenis Kendaraan', capitalizeEachWord(kendaraan.jenis_kendaraan) || '-'],
        ['Merek / Type', capitalizeEachWord(kendaraan.merek_type) || '-'],
        ['Masuk Tanggal', formatDate(spk.tanggalMasukBengkel)],
        ['Selesai Tanggal', spk.tanggalSelesaiBengkel ? `${formatDate(spk.tanggalSelesaiBengkel)}${leadTimeLabel}` : '—'],
        ['Garansi Perbaikan', spk.masaGaransi || '—', true]
      ];
      y = drawKeyValueTable(doc, l5MetaRows, { x: left + 15, y: doc.y + 10, labelWidth: 125, fontSize: 10 });

      doc.font('Times-Bold').fontSize(10).text('Tabel Pekerjaan:', left, y + 6);
      y = doc.y + 4;

      const pekRows = spk.tabelPekerjaanType === 'Manual'
        ? Array.from({ length: 8 }, () => ({ jenisPekerjaan: '', satuan: '', kuantitas: '' }))
        : (tabelPekerjaan.length > 0 ? tabelPekerjaan : Array.from({ length: 4 }, () => ({ jenisPekerjaan: '', satuan: '', kuantitas: '' })));
      const hasAnyTanggalBeli = spk.tabelPekerjaanType !== 'Manual' && pekRows.some((r) => Boolean(r?.tanggalBeli));

      const drawL5Header = (startY) => {
        if (hasAnyTanggalBeli) {
          const w = [26, 66, 253, 75, 75]; // 495
          drawTableCell(doc, 'No.', left, startY, w[0], 22, { align: 'center', bold: true, fill: '#f3f4f6' });
          drawTableCell(doc, 'Tgl Beli', left + w[0], startY, w[1], 22, { align: 'center', bold: true, fill: '#f3f4f6' });
          drawTableCell(doc, 'Jenis Pekerjaan & Spesifikasi', left + w[0] + w[1], startY, w[2], 22, { bold: true, fill: '#f3f4f6' });
          drawTableCell(doc, 'Satuan', left + w[0] + w[1] + w[2], startY, w[3], 22, { align: 'center', bold: true, fill: '#f3f4f6' });
          drawTableCell(doc, 'Kuantitas', left + w[0] + w[1] + w[2] + w[3], startY, w[4], 22, { align: 'center', bold: true, fill: '#f3f4f6' });
          return { nextY: startY + 22, widths: w };
        }
        const w = [30, 295, 85, 85]; // 495
        drawTableCell(doc, 'No.', left, startY, w[0], 22, { align: 'center', bold: true, fill: '#f3f4f6' });
        drawTableCell(doc, 'Jenis Pekerjaan & Spesifikasi', left + w[0], startY, w[1], 22, { bold: true, fill: '#f3f4f6' });
        drawTableCell(doc, 'Satuan', left + w[0] + w[1], startY, w[2], 22, { align: 'center', bold: true, fill: '#f3f4f6' });
        drawTableCell(doc, 'Kuantitas', left + w[0] + w[1] + w[2], startY, w[3], 22, { align: 'center', bold: true, fill: '#f3f4f6' });
        return { nextY: startY + 22, widths: w };
      };

      let l5Table = drawL5Header(y);
      y = l5Table.nextY;

      pekRows.forEach((row, idx) => {
        const textW = hasAnyTanggalBeli ? l5Table.widths[2] - 8 : l5Table.widths[1] - 8;
        doc.font('Times-Roman').fontSize(9);
        const textH = doc.heightOfString(row.jenisPekerjaan || '', { width: textW });
        const rowH = Math.max(20, Math.ceil(textH) + 8);
        if (y + rowH > 740) {
          doc.addPage();
          y = 44;
          l5Table = drawL5Header(y);
          y = l5Table.nextY;
        }
        const w = l5Table.widths;
        if (hasAnyTanggalBeli) {
          drawTableCell(doc, String(idx + 1), left, y, w[0], rowH, { align: 'center' });
          drawTableCell(doc, row.tanggalBeli ? formatDateShortId(row.tanggalBeli) : '—', left + w[0], y, w[1], rowH, { align: 'center', fontSize: 8.5 });
          drawTableCell(doc, row.jenisPekerjaan || '', left + w[0] + w[1], y, w[2], rowH);
          drawTableCell(doc, row.satuan || '', left + w[0] + w[1] + w[2], y, w[3], rowH, { align: 'center' });
          drawTableCell(doc, row.kuantitas != null ? String(row.kuantitas) : '', left + w[0] + w[1] + w[2] + w[3], y, w[4], rowH, { align: 'center' });
        } else {
          drawTableCell(doc, String(idx + 1), left, y, w[0], rowH, { align: 'center' });
          drawTableCell(doc, row.jenisPekerjaan || '', left + w[0], y, w[1], rowH);
          drawTableCell(doc, row.satuan || '', left + w[0] + w[1], y, w[2], rowH, { align: 'center' });
          drawTableCell(doc, row.kuantitas != null ? String(row.kuantitas) : '', left + w[0] + w[1] + w[2], y, w[3], rowH, { align: 'center' });
        }
        y += rowH;
      });

      const billing = extractBillingTotals(spk.rincian_biaya, tabelPekerjaan);
      if (billing.grandTotal > 0 || spk.nomor_nota) {
        if (y + 68 > 750) {
          doc.addPage();
          y = 44;
        }
        y += 8;
        const boxH = billing.isStructured ? 54 : 36;
        doc.save();
        doc.rect(left, y, contentWidth, boxH).fill('#f8fafc').stroke('#94a3b8');
        doc.restore();
        doc.font('Times-Bold').fontSize(9).fillColor('#000000')
          .text('Ringkasan Biaya Perbaikan:', left + 8, y + 6);
        if (spk.nomor_nota) {
          doc.font('Times-Roman').fontSize(8.5).text(
            `No. Nota: ${spk.nomor_nota}${spk.tanggal_nota ? ` (${formatDate(spk.tanggal_nota)})` : ''}`,
            left + 210, y + 6, { width: contentWidth - 218, align: 'right' }
          );
        }
        if (billing.isStructured) {
          doc.font('Times-Roman').fontSize(8.5).text(
            `Subtotal Sparepart: ${formatRupiah(billing.subtotalSparepart)}   |   Jasa Service (${billing.tarifJasaPersen}%): ${formatRupiah(billing.subtotalJasa)}`,
            left + 8, y + 20, { width: contentWidth - 16 }
          );
          doc.font('Times-Bold').fontSize(9.5).text(
            `Grand Total: ${formatRupiah(billing.grandTotal)}`,
            left + 8, y + 34, { width: contentWidth - 16 }
          );
          doc.font('Times-Italic').fontSize(7.5).fillColor('#475569').text(
            'Rincian biaya per item tersedia pada Lampiran Rincian Biaya (Lembar 5B).',
            left + 210, y + 36, { width: contentWidth - 218, align: 'right' }
          );
        } else {
          doc.font('Times-Bold').fontSize(9.5).text(
            `Total Biaya Perbaikan: ${formatRupiah(billing.grandTotal)}`,
            left + 8, y + 20, { width: contentWidth - 16 }
          );
        }
        doc.fillColor('#000000');
        y += boxH;
      }

      if (y + 185 > 800) {
        doc.addPage();
        y = 44;
      }

      y += 12;
      doc.moveTo(left, y).lineTo(right, y).stroke('#9ca3af');
      y += 10;

      const halfW = contentWidth / 2;
      doc.font('Times-Roman').fontSize(9.5).text('Yang Menerima,', left, y, { width: halfW, align: 'center' });
      doc.font('Times-Bold').text('Sopir / Pengguna', left, doc.y + 1, { width: halfW, align: 'center' });
      const penerimaNama = spk.penerimaType === 'Manual'
        ? '(.........................................)'
        : (capitalizeEachWord(kendaraan.nama_sopir) || '___________________');
      doc.font(penerimaNama.startsWith('(') ? 'Times-Roman' : 'Times-Bold')
        .text(penerimaNama, left, y + 50, { width: halfW, align: 'center' });

      doc.font('Times-Roman').fontSize(9.5).text('Yang Menyerahkan,', left + halfW, y, { width: halfW, align: 'center' });
      doc.font('Times-Bold').text('Pihak Bengkel', left + halfW, y + 12, { width: halfW, align: 'center' });
      doc.font('Times-Roman').text('(.........................................)', left + halfW, y + 50, { width: halfW, align: 'center' });
      doc.font('Times-Bold').text(vendor.nama_bengkel || '___________________', left + halfW, y + 64, { width: halfW, align: 'center' });

      const bottomY = y + 92;
      doc.font('Times-Bold').fontSize(9.5).text('Tim Teknisi Unhas', left, bottomY);
      let ty = bottomY + 14;
      for (const [, nama, nip] of techRows) {
        doc.font('Times-Bold').fontSize(9.5).text(nama, left, ty);
        doc.font('Times-Roman').text(nip, left, doc.y + 1);
        doc.text('(........................)', left + 145, ty + 4);
        ty = doc.y + 12;
      }

      doc.font('Times-Bold').fontSize(9.5).text('Mengetahui:', left + halfW, bottomY, { width: halfW, align: 'center' });
      doc.font('Times-Roman').text('Kepala Subdit. Kerumahtanggaan\ndan Keprotokolan,', left + halfW, bottomY + 12, { width: halfW, align: 'center' });
      doc.font('Times-Bold').text(kepalaSubdit?.nama_lengkap || 'Baharuddin, S.S., M. Si.', left + halfW, bottomY + 62, { width: halfW, align: 'center' });
      doc.font('Times-Roman').text(`NIP. ${kepalaSubdit?.nip_nik || '197512172014091003'}`, left + halfW, bottomY + 74, { width: halfW, align: 'center' });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};

/**
 * Menghasilkan Buffer PDF Lampiran Rincian Biaya Perbaikan (Lembar 5B) untuk Bagian Keuangan & SPI.
 */
const generateSpkRincianBiayaPDF = async ({
  spk = {},
  pejabat = [],
  kopSettings = {},
  logoUrl = null
}) => {
  const logoBuffer = await getLogoBuffer(logoUrl);
  const kendaraan = spk.vehicle || {};
  const vendor = spk.vendor || {};
  const kepalaSubdit = pejabat.find((p) => p.kategori_peran === 'KASUBDIT');
  const tabelPekerjaan = parseJSONArray(spk.tabelPekerjaan);
  const billing = extractBillingTotals(spk.rincian_biaya, tabelPekerjaan);
  const tarifPersen = billing.isStructured ? billing.tarifJasaPersen : resolveVendorTarifJasa(vendor);
  const leadTimeDays = computeLeadTimeDays(spk.tanggalMasukBengkel, spk.tanggalSelesaiBengkel);

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 36, bottom: 36, left: 50, right: 50 },
        info: {
          Title: `Lampiran_5B_${(spk.nomorSPK || 'SPK').replace(/\//g, '-')}_${(kendaraan.nomor_polisi || 'UNHAS').replace(/\s+/g, '-')}`,
          Author: 'Universitas Hasanuddin'
        }
      });

      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);

      const left = 50;
      const right = 545;
      const contentWidth = right - left;

      let y = drawKopSurat(doc, { logoBuffer, kopSettings, leftMargin: left, rightMargin: right });
      doc.font('Times-Bold').fontSize(11).text(
        'LAMPIRAN RINCIAN BIAYA PERBAIKAN KENDARAAN DINAS (LEMBAR 5B)',
        left, y, { width: contentWidth, align: 'center' }
      );
      doc.font('Times-Roman').fontSize(9.5).text(
        `Nomor SPK: ${spk.nomorSPK || '—'}`,
        left, doc.y + 2, { width: contentWidth, align: 'center' }
      );

      const statusNotaLabel = spk.nota_url
        ? 'Nota Lengkap'
        : (spk.override_tanpa_nota ? 'ARSIP — Override Tanpa Nota' : 'Menunggu Nota');

      y = drawKeyValueTable(doc, [
        ['Nomor Polisi / Merek', `${(kendaraan.nomor_polisi || '-').toUpperCase()} — ${capitalizeEachWord(kendaraan.merek_type) || '-'}`, true],
        ['Unit Kerja / Sopir', `${kendaraan.unit_kerja || '-'} / ${capitalizeEachWord(kendaraan.nama_sopir) || '-'}`],
        ['Bengkel Rekanan', `${vendor.nama_bengkel || '-'} (Tarif Jasa Service: ${tarifPersen}%)`, true],
        ['Masuk / Selesai Bengkel', `${formatDate(spk.tanggalMasukBengkel)} s.d. ${formatDate(spk.tanggalSelesaiBengkel)}${leadTimeDays !== null ? ` (${leadTimeDays === 0 ? 'Hari yang sama' : `${leadTimeDays} hari`})` : ''}`],
        ['Nomor / Tanggal Nota', `${spk.nomor_nota || '—'} / ${formatDate(spk.tanggal_nota)}  [${statusNotaLabel}]`],
        ['Garansi Perbaikan', spk.masaGaransi || '—']
      ], { x: left, y: doc.y + 10, labelWidth: 130, fontSize: 9.5 });

      y += 8;
      // Columns summing to 495
      const colW = [22, 54, 152, 47, 74, 70, 76];
      const drawHeader5B = (startY) => {
        let cx = left;
        const headers = [
          ['No.', 'center'],
          ['Tgl Beli', 'center'],
          ['Keterangan / Item Pekerjaan', 'left'],
          ['Qty', 'center'],
          ['Sparepart (Rp)', 'right'],
          [`Jasa (${tarifPersen}%)`, 'right'],
          ['Jumlah (Rp)', 'right']
        ];
        headers.forEach(([label, align], i) => {
          drawTableCell(doc, label, cx, startY, colW[i], 24, { align, bold: true, fontSize: 8, fill: '#f3f4f6' });
          cx += colW[i];
        });
        return startY + 24;
      };

      y = drawHeader5B(y);

      const rowsToRender = tabelPekerjaan.length > 0
        ? tabelPekerjaan
        : (billing.legacyItems.length > 0
            ? billing.legacyItems.map((it) => ({
                jenisPekerjaan: it.keterangan || 'Total Perbaikan',
                satuan: '',
                kuantitas: '1',
                biayaSparepart: Number(it.biaya) || 0,
                jasaService: 0,
                jasaManual: true
              }))
            : []);

      let sumSparepart = 0;
      let sumJasa = 0;

      rowsToRender.forEach((row, idx) => {
        const sp = Number(row.biayaSparepart) || 0;
        const js = Number(row.jasaService) || 0;
        const jumlah = sp + js;
        sumSparepart += sp;
        sumJasa += js;

        const qtyNum = parseNumericQty(row.kuantitas);
        const unitIndicative = (qtyNum && sp > 0) ? Math.round(sp / qtyNum) : null;
        const itemText = unitIndicative
          ? `${row.jenisPekerjaan || ''}\n(@ ${formatRupiah(unitIndicative)}${row.satuan ? ` / ${row.satuan}` : ''})`
          : (row.jenisPekerjaan || '');
        const qtyText = [row.kuantitas, row.satuan].filter(Boolean).join(' ') || '—';
        const jasaText = row.jasaManual ? `${js.toLocaleString('id-ID')}\n[Manual]` : js.toLocaleString('id-ID');

        doc.font('Times-Roman').fontSize(8);
        const hItem = doc.heightOfString(itemText, { width: colW[2] - 8 });
        const hJasa = doc.heightOfString(jasaText, { width: colW[5] - 8 });
        const rowH = Math.max(22, Math.ceil(Math.max(hItem, hJasa)) + 8);

        if (y + rowH > 745) {
          doc.addPage();
          y = 44;
          y = drawHeader5B(y);
        }

        let cx = left;
        drawTableCell(doc, String(idx + 1), cx, y, colW[0], rowH, { align: 'center', fontSize: 8 }); cx += colW[0];
        drawTableCell(doc, row.tanggalBeli ? formatDateShortId(row.tanggalBeli) : '—', cx, y, colW[1], rowH, { align: 'center', fontSize: 7.5 }); cx += colW[1];
        drawTableCell(doc, itemText, cx, y, colW[2], rowH, { fontSize: 8 }); cx += colW[2];
        drawTableCell(doc, qtyText, cx, y, colW[3], rowH, { align: 'center', fontSize: 8 }); cx += colW[3];
        drawTableCell(doc, sp.toLocaleString('id-ID'), cx, y, colW[4], rowH, { align: 'right', fontSize: 8 }); cx += colW[4];
        drawTableCell(doc, jasaText, cx, y, colW[5], rowH, { align: 'right', fontSize: 7.5 }); cx += colW[5];
        drawTableCell(doc, jumlah.toLocaleString('id-ID'), cx, y, colW[6], rowH, { align: 'right', bold: true, fontSize: 8 });
        y += rowH;
      });

      const finalSparepart = billing.isStructured ? billing.subtotalSparepart : sumSparepart;
      const finalJasa = billing.isStructured ? billing.subtotalJasa : sumJasa;
      const finalGrand = billing.grandTotal || (finalSparepart + finalJasa);

      if (y + 150 > 790) {
        doc.addPage();
        y = 44;
      }

      const labelColSpanW = colW[0] + colW[1] + colW[2] + colW[3];
      drawTableCell(doc, 'TOTAL RINCIAN BIAYA', left, y, labelColSpanW, 24, { align: 'right', bold: true, fontSize: 8.5, fill: '#e2e8f0' });
      drawTableCell(doc, finalSparepart.toLocaleString('id-ID'), left + labelColSpanW, y, colW[4], 24, { align: 'right', bold: true, fontSize: 8.5, fill: '#e2e8f0' });
      drawTableCell(doc, finalJasa.toLocaleString('id-ID'), left + labelColSpanW + colW[4], y, colW[5], 24, { align: 'right', bold: true, fontSize: 8.5, fill: '#e2e8f0' });
      drawTableCell(doc, formatRupiah(finalGrand), left + labelColSpanW + colW[4] + colW[5], y, colW[6], 24, { align: 'right', bold: true, fontSize: 8.5, fill: '#dcfce7' });
      y += 30;

      if (billing.jumlahItemJasaManual > 0) {
        doc.font('Times-Italic').fontSize(8.5).fillColor('#92400e').text(
          `Catatan Audit: Terdapat ${billing.jumlahItemJasaManual} item dengan tarif Jasa Service disesuaikan secara manual (ditandai [Manual]).`,
          left, y, { width: contentWidth }
        );
        y = doc.y + 4;
      }
      if (spk.override_tanpa_nota) {
        doc.font('Times-Bold').fontSize(8.5).fillColor('#991b1b').text(
          `PERHATIAN AUDIT: SPK ini diarsipkan melalui jalur Admin Full Override tanpa nota fisik. Alasan: ${spk.override_reason || '-'}`,
          left, y, { width: contentWidth }
        );
        y = doc.y + 6;
      }
      doc.fillColor('#000000');

      const halfW = contentWidth / 2;
      const sigY = y + 14;
      doc.font('Times-Roman').fontSize(9.5).text('Diserahkan / Ditagihkan oleh,', left, sigY, { width: halfW, align: 'center' });
      doc.font('Times-Bold').text(vendor.nama_bengkel || 'Pihak Bengkel Rekanan', left, sigY + 12, { width: halfW, align: 'center' });
      doc.font('Times-Roman').text('(.........................................)', left, sigY + 56, { width: halfW, align: 'center' });

      doc.font('Times-Roman').fontSize(9.5).text('Diverifikasi / Mengetahui,', left + halfW, sigY, { width: halfW, align: 'center' });
      doc.text('Kepala Subdit. Kerumahtanggaan dan Keprotokolan,', left + halfW, sigY + 12, { width: halfW, align: 'center' });
      doc.font('Times-Bold').text(kepalaSubdit?.nama_lengkap || 'Baharuddin, S.S., M. Si.', left + halfW, sigY + 56, { width: halfW, align: 'center' });
      doc.font('Times-Roman').text(`NIP. ${kepalaSubdit?.nip_nik || '197512172014091003'}`, left + halfW, sigY + 68, { width: halfW, align: 'center' });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};

module.exports = {
  generateSpkPDF,
  generateSpkRincianBiayaPDF
};
