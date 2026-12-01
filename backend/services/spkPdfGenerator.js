require('./pdfkitFontResolver');
const PDFDocument = require('pdfkit');
const { getLogoBuffer } = require('./samsatPdfGenerator');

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
  return String(text)
    .replace(/\{\{tanggal_laporan\}\}/g, formatDate(spk.tanggalLaporan))
    .replace(/\{\{tanggal_masuk_bengkel\}\}/g, formatDate(spk.tanggalMasukBengkel))
    .replace(/\{\{tanggal_masuk_terbilang\}\}/g, formatTanggalTerbilang(spk.tanggalMasukBengkel));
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

      doc.font('Times-Roman').fontSize(10).text(
        replaceVars(lembarSettings.LEMBAR5_PENGANTAR, spk) || `Pada hari ini, ${formatHariTanggal(spk.tanggalMasukBengkel)} atau ${formatTanggalTerbilang(spk.tanggalMasukBengkel)}, telah diserahterimakan kendaraan dinas sebagai berikut:`,
        left, doc.y + 12, { width: contentWidth, align: 'justify' }
      );

      y = drawKeyValueTable(doc, [
        ['Nomor Polisi (DD)', (kendaraan.nomor_polisi || '-').toUpperCase(), true],
        ['Jenis Kendaraan', capitalizeEachWord(kendaraan.jenis_kendaraan) || '-'],
        ['Merek / Type', capitalizeEachWord(kendaraan.merek_type) || '-'],
        ['Masuk Tanggal', formatDate(spk.tanggalMasukBengkel)],
        ['Garansi Perbaikan', spk.masaGaransi || '—', true]
      ], { x: left + 15, y: doc.y + 10, labelWidth: 125, fontSize: 10 });

      doc.font('Times-Bold').fontSize(10).text('Tabel Pekerjaan:', left, y + 8);
      y = doc.y + 4;
      const pekW = [30, 295, 85, 85]; // 495
      drawTableCell(doc, 'No.', left, y, pekW[0], 22, { align: 'center', bold: true, fill: '#f3f4f6' });
      drawTableCell(doc, 'Jenis Pekerjaan & Spesifikasi', left + pekW[0], y, pekW[1], 22, { bold: true, fill: '#f3f4f6' });
      drawTableCell(doc, 'Satuan', left + pekW[0] + pekW[1], y, pekW[2], 22, { align: 'center', bold: true, fill: '#f3f4f6' });
      drawTableCell(doc, 'Kuantitas', left + pekW[0] + pekW[1] + pekW[2], y, pekW[3], 22, { align: 'center', bold: true, fill: '#f3f4f6' });
      y += 22;

      const pekRows = spk.tabelPekerjaanType === 'Manual'
        ? Array.from({ length: 8 }, () => ({ jenisPekerjaan: '', satuan: '', kuantitas: '' }))
        : (tabelPekerjaan.length > 0 ? tabelPekerjaan : Array.from({ length: 4 }, () => ({ jenisPekerjaan: '', satuan: '', kuantitas: '' })));

      pekRows.forEach((row, idx) => {
        const rowH = 20;
        drawTableCell(doc, String(idx + 1), left, y, pekW[0], rowH, { align: 'center' });
        drawTableCell(doc, row.jenisPekerjaan || '', left + pekW[0], y, pekW[1], rowH);
        drawTableCell(doc, row.satuan || '', left + pekW[0] + pekW[1], y, pekW[2], rowH, { align: 'center' });
        drawTableCell(doc, row.kuantitas != null ? String(row.kuantitas) : '', left + pekW[0] + pekW[1] + pekW[2], y, pekW[3], rowH, { align: 'center' });
        y += rowH;
      });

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

module.exports = {
  generateSpkPDF
};
