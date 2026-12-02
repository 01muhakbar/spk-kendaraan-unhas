const ExcelJS = require('exceljs');
const { getLogoBuffer, formatTanggalIndo } = require('./samsatPdfGenerator');
const { terbilangRupiah } = require('../utils/terbilangRupiah');

const detectImageExtension = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return 'jpeg';
  // PNG magic bytes: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'png';
  }
  return 'jpeg';
};

const JENIS_PENGURUSAN_TEXT = {
  PAJAK_1_TAHUN: 'Pembayaran Pajak Tahunan',
  PLAT_5_TAHUN: 'Pergantian Plat 5 Tahun / STNK',
  PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN: 'Pembayaran Pajak Tahunan dan Pergantian Plat 5 Tahun'
};

/**
 * Normalizes cost breakdown rows with backward-compatible fallback when older records
 * only contain the total `biaya_pengurusan`.
 */
const buildNormalizedBiayaItems = (record, overrideItems = null, hideZeroRows = false) => {
  let rawItems = Array.isArray(overrideItems) && overrideItems.length > 0
    ? overrideItems
    : Array.isArray(record?.rincian_biaya) && record.rincian_biaya.length > 0
    ? record.rincian_biaya
    : null;

  if (!rawItems) {
    const year = String(record?.tanggal_pembayaran || '').slice(0, 4) || new Date().getFullYear();
    const labelBase = JENIS_PENGURUSAN_TEXT[record?.jenis_pengurusan] || 'Pembayaran Biaya Pengurusan Legalitas';
    rawItems = [
      {
        uraian: `${labelBase} Kendaraan Tahun ${year}`,
        nominal: Number(record?.biaya_pengurusan) || 0
      }
    ];
  }

  let normalized = rawItems
    .map((item) => ({
      uraian: String(item?.uraian || '').trim() || 'Komponen Biaya Pengurusan',
      nominal: Math.max(0, Number(item?.nominal) || 0)
    }));

  if (hideZeroRows) {
    const nonZero = normalized.filter((item) => item.nominal > 0);
    if (nonZero.length > 0) {
      normalized = nonZero;
    }
  }

  return normalized;
};

/**
 * Generates a print-ready 1-page A4 Excel (.xlsx) workbook for
 * "DAFTAR PERINCIAN PENGGUNAAN BIAYA PENGURUSAN KENDARAAN DINAS UNIVERSITAS HASANUDDIN".
 */
const generateLegalitasExcel = async ({
  record,
  vehicle = {},
  pejabatMengetahui = null,
  pejabatKeuangan = null,
  kopSettings = {},
  logoUrl = null,
  options = {}
}) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sistem Informasi Manajemen Aset Kendaraan Dinas UNHAS';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Perincian Biaya', {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: {
        left: 0.5,
        right: 0.5,
        top: 0.5,
        bottom: 0.5,
        header: 0.25,
        footer: 0.25
      }
    },
    views: [{ showGridLines: true }]
  });

  // 5-column layout (A..E) balancing Kop Surat and Cost Table
  sheet.columns = [
    { key: 'colA', width: 6 },
    { key: 'colB', width: 18 },
    { key: 'colC', width: 38 },
    { key: 'colD', width: 5 },
    { key: 'colE', width: 23 }
  ];

  const FONT_FAMILY = 'Times New Roman';
  const hideZeroRows = Boolean(options.hideZeroRows);
  const items = buildNormalizedBiayaItems(record, options.rincianBiaya, hideZeroRows);
  const totalNominal = items.reduce((sum, item) => sum + item.nominal, 0);

  // ─── KOP SURAT UNHAS (Rows 1 - 5) ───
  const logoBuffer = await getLogoBuffer(logoUrl);
  if (logoBuffer) {
    const imageId = workbook.addImage({
      buffer: logoBuffer,
      extension: detectImageExtension(logoBuffer)
    });
    sheet.addImage(imageId, {
      tl: { col: 0.2, row: 0.15 },
      ext: { width: 66, height: 66 }
    });
  }

  const kopKiri1 = kopSettings.KOP_KIRI_1 || 'KEMENTERIAN PENDIDIKAN TINGGI, SAINS,';
  const kopKiri2 = kopSettings.KOP_KIRI_2 || 'DAN TEKNOLOGI';
  const kopKiri3 = kopSettings.KOP_KIRI_3 || 'UNIVERSITAS HASANUDDIN';
  const kopKiri4 = kopSettings.KOP_KIRI_4 || '';

  const rightLines = [
    kopSettings.KOP_KANAN_1 || 'Jalan Perintis Kemerdekaan Km. 10',
    kopSettings.KOP_KANAN_2 || 'Tamalanrea, Makassar 90245',
    kopSettings.KOP_KANAN_3 || '',
    kopSettings.KOP_KANAN_4 || 'e-mail: office@unhas.ac.id',
    kopSettings.KOP_KANAN_5 || 'Laman: www.unhas.ac.id'
  ];

  const leftLines = [
    { text: kopKiri1, bold: false, size: 10 },
    { text: kopKiri2, bold: false, size: 10 },
    { text: kopKiri3, bold: true, size: 12 },
    { text: kopKiri4, bold: true, size: 10.5 },
    { text: '', bold: false, size: 8 }
  ];

  for (let i = 0; i < 5; i += 1) {
    const r = i + 1;
    const row = sheet.getRow(r);
    row.height = i === 2 ? 17 : 14;

    const cCell = sheet.getCell(`C${r}`);
    cCell.value = leftLines[i].text;
    cCell.font = { name: FONT_FAMILY, size: leftLines[i].size, bold: leftLines[i].bold };
    cCell.alignment = { vertical: 'middle', horizontal: 'left' };

    sheet.mergeCells(`D${r}:E${r}`);
    const rightCell = sheet.getCell(`D${r}`);
    rightCell.value = rightLines[i] || '';
    rightCell.font = { name: FONT_FAMILY, size: 8.5 };
    rightCell.alignment = { vertical: 'middle', horizontal: 'right' };
  }

  // Double border separator below Kop Surat
  for (const col of ['A', 'B', 'C', 'D', 'E']) {
    sheet.getCell(`${col}5`).border = {
      bottom: { style: 'double', color: { argb: 'FF111827' } }
    };
  }
  sheet.getRow(6).height = 10;

  // ─── JUDUL DOKUMEN (Rows 7 - 9) ───
  const titles = [
    'DAFTAR PERINCIAN PENGGUNAAN BIAYA',
    'PENGURUSAN KENDARAAN DINAS',
    'UNIVERSITAS HASANUDDIN'
  ];
  titles.forEach((titleText, idx) => {
    const r = 7 + idx;
    sheet.mergeCells(`A${r}:E${r}`);
    const cell = sheet.getCell(`A${r}`);
    cell.value = titleText;
    cell.font = { name: FONT_FAMILY, size: 11, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    sheet.getRow(r).height = 16;
  });
  sheet.getRow(10).height = 10;

  // ─── IDENTITAS PENGURUSAN (Rows 11 - 16) ───
  const docYear = String(record?.tanggal_pembayaran || '').slice(0, 4) || new Date().getFullYear();
  const nomorDokumen = (options.nomorDokumen || record?.nomor_dokumen_biaya || `___/Kend-UH/${docYear}`).trim();
  const pengurusanText = (
    options.pengurusanText ||
    `${JENIS_PENGURUSAN_TEXT[record?.jenis_pengurusan] || record?.jenis_pengurusan || '-'} Tahun ${docYear}`
  ).trim();
  const merekText = (vehicle.merek_type || '-').trim();
  const jenisModelText = [vehicle.jenis_kendaraan, vehicle.model].filter(Boolean).join(' / ') || '-';
  const noPolisiText = (vehicle.nomor_polisi || '-').toUpperCase();
  const digunakanPadaText = (options.digunakanPada || record?.digunakan_pada || vehicle.nama_sopir || 'Kantor Pusat').trim();

  const metadataRows = [
    { label: 'Nomor', value: nomorDokumen, boldValue: false },
    { label: 'Pengurusan', value: pengurusanText, boldValue: false },
    { label: 'Merek', value: merekText, boldValue: false },
    { label: 'Jenis/Model', value: jenisModelText, boldValue: false },
    { label: 'No. Polisi', value: noPolisiText, boldValue: true },
    { label: 'Digunakan Pada', value: digunakanPadaText, boldValue: false }
  ];

  metadataRows.forEach((meta, idx) => {
    const r = 11 + idx;
    sheet.mergeCells(`A${r}:B${r}`);
    sheet.mergeCells(`C${r}:E${r}`);

    const labelCell = sheet.getCell(`A${r}`);
    labelCell.value = meta.label;
    labelCell.font = { name: FONT_FAMILY, size: 10 };
    labelCell.alignment = { vertical: 'middle', horizontal: 'left' };

    const valCell = sheet.getCell(`C${r}`);
    valCell.value = `:  ${meta.value}`;
    valCell.font = { name: FONT_FAMILY, size: 10, bold: meta.boldValue };
    valCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

    sheet.getRow(r).height = 16;
  });

  sheet.getRow(17).height = 10;

  // ─── TABEL RINCIAN BIAYA ───
  const headerRowNum = 18;
  sheet.getRow(headerRowNum).height = 20;
  sheet.mergeCells(`B${headerRowNum}:C${headerRowNum}`);
  sheet.mergeCells(`D${headerRowNum}:E${headerRowNum}`);

  const headerBorder = {
    top: { style: 'medium', color: { argb: 'FF000000' } },
    bottom: { style: 'medium', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } }
  };
  const headerFill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF3F4F6' }
  };

  const hNo = sheet.getCell(`A${headerRowNum}`);
  hNo.value = 'No';
  hNo.font = { name: FONT_FAMILY, size: 10, bold: true };
  hNo.alignment = { vertical: 'middle', horizontal: 'center' };
  hNo.fill = headerFill;
  hNo.border = { ...headerBorder, left: { style: 'medium', color: { argb: 'FF000000' } } };

  const hUraian = sheet.getCell(`B${headerRowNum}`);
  hUraian.value = 'Uraian';
  hUraian.font = { name: FONT_FAMILY, size: 10, bold: true };
  hUraian.alignment = { vertical: 'middle', horizontal: 'center' };
  hUraian.fill = headerFill;
  sheet.getCell(`B${headerRowNum}`).border = headerBorder;
  sheet.getCell(`C${headerRowNum}`).border = headerBorder;

  const hBiaya = sheet.getCell(`D${headerRowNum}`);
  hBiaya.value = 'Biaya (Rp)';
  hBiaya.font = { name: FONT_FAMILY, size: 10, bold: true };
  hBiaya.alignment = { vertical: 'middle', horizontal: 'center' };
  hBiaya.fill = headerFill;
  sheet.getCell(`D${headerRowNum}`).border = { ...headerBorder, right: undefined };
  sheet.getCell(`E${headerRowNum}`).border = { ...headerBorder, left: undefined, right: { style: 'medium', color: { argb: 'FF000000' } } };

  const startRow = headerRowNum + 1;
  items.forEach((item, idx) => {
    const r = startRow + idx;
    const isLast = idx === items.length - 1;
    const bottomStyle = isLast ? 'medium' : 'thin';

    sheet.mergeCells(`B${r}:C${r}`);
    sheet.getRow(r).height = item.uraian.length > 48 ? 28 : 18;

    const cNo = sheet.getCell(`A${r}`);
    cNo.value = idx + 1;
    cNo.font = { name: FONT_FAMILY, size: 10 };
    cNo.alignment = { vertical: 'middle', horizontal: 'center' };
    cNo.border = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: bottomStyle, color: { argb: 'FF000000' } },
      left: { style: 'medium', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    };

    const cUraian = sheet.getCell(`B${r}`);
    cUraian.value = item.uraian;
    cUraian.font = { name: FONT_FAMILY, size: 10 };
    cUraian.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    const uraianBorder = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: bottomStyle, color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    };
    sheet.getCell(`B${r}`).border = uraianBorder;
    sheet.getCell(`C${r}`).border = uraianBorder;

    const cRp = sheet.getCell(`D${r}`);
    cRp.value = 'Rp';
    cRp.font = { name: FONT_FAMILY, size: 10 };
    cRp.alignment = { vertical: 'middle', horizontal: 'left' };
    cRp.border = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: bottomStyle, color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } }
    };

    const cNominal = sheet.getCell(`E${r}`);
    cNominal.value = item.nominal;
    cNominal.font = { name: FONT_FAMILY, size: 10 };
    cNominal.alignment = { vertical: 'middle', horizontal: 'right' };
    cNominal.numFmt = '#,##0.00';
    cNominal.border = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: bottomStyle, color: { argb: 'FF000000' } },
      right: { style: 'medium', color: { argb: 'FF000000' } }
    };
  });

  const endRow = startRow + items.length - 1;

  // ─── BARIS JUMLAH (Formula Dinamis) ───
  const sumRow = endRow + 1;
  sheet.getRow(sumRow).height = 22;
  sheet.mergeCells(`B${sumRow}:C${sumRow}`);

  const sumLabel = sheet.getCell(`B${sumRow}`);
  sumLabel.value = 'J u m l a h';
  sumLabel.font = { name: FONT_FAMILY, size: 10.5, bold: true };
  sumLabel.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getCell(`B${sumRow}`).border = { bottom: { style: 'medium', color: { argb: 'FF000000' } } };
  sheet.getCell(`C${sumRow}`).border = { bottom: { style: 'medium', color: { argb: 'FF000000' } } };

  const sumRp = sheet.getCell(`D${sumRow}`);
  sumRp.value = 'Rp';
  sumRp.font = { name: FONT_FAMILY, size: 10.5, bold: true };
  sumRp.alignment = { vertical: 'middle', horizontal: 'left' };

  const sumValue = sheet.getCell(`E${sumRow}`);
  sumValue.value = { formula: `SUM(E${startRow}:E${endRow})`, result: totalNominal };
  sumValue.font = { name: FONT_FAMILY, size: 10.5, bold: true };
  sumValue.alignment = { vertical: 'middle', horizontal: 'right' };
  sumValue.numFmt = '#,##0.00';

  sheet.getRow(sumRow + 1).height = 10;

  // ─── KOTAK TERBILANG OTOMATIS ───
  const terbilangRow = sumRow + 2;
  sheet.mergeCells(`A${terbilangRow}:E${terbilangRow}`);
  const terbilangText = `Terbilang : ${terbilangRupiah(totalNominal)}`;
  sheet.getRow(terbilangRow).height = terbilangText.length > 78 ? 30 : 20;

  const terbilangCell = sheet.getCell(`A${terbilangRow}`);
  terbilangCell.value = terbilangText;
  terbilangCell.font = { name: FONT_FAMILY, size: 10, bold: true };
  terbilangCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

  for (const col of ['A', 'B', 'C', 'D', 'E']) {
    sheet.getCell(`${col}${terbilangRow}`).border = {
      top: { style: 'medium', color: { argb: 'FF000000' } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      left: col === 'A' ? { style: 'medium', color: { argb: 'FF000000' } } : undefined,
      right: col === 'E' ? { style: 'medium', color: { argb: 'FF000000' } } : undefined
    };
  }

  sheet.getRow(terbilangRow + 1).height = 12;

  // ─── BLOK PENGESAHAN ───
  const signTop = terbilangRow + 2;
  const tanggalDokumenStr = options.tanggalDokumen || record?.tanggal_pembayaran || new Date();
  const tanggalIndo = formatTanggalIndo(tanggalDokumenStr);

  sheet.mergeCells(`D${signTop}:E${signTop}`);
  const tglCell = sheet.getCell(`D${signTop}`);
  tglCell.value = `Makassar, ${tanggalIndo}`;
  tglCell.font = { name: FONT_FAMILY, size: 10 };
  tglCell.alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getRow(signTop).height = 16;

  const rowLabelSign = signTop + 1;
  sheet.mergeCells(`A${rowLabelSign}:C${rowLabelSign}`);
  sheet.mergeCells(`D${rowLabelSign}:E${rowLabelSign}`);
  const leftRoleCell = sheet.getCell(`A${rowLabelSign}`);
  leftRoleCell.value = 'Diketahui Oleh :';
  leftRoleCell.font = { name: FONT_FAMILY, size: 10 };

  const rightRoleCell = sheet.getCell(`D${rowLabelSign}`);
  rightRoleCell.value = 'Yang Menggunakan Keuangan';
  rightRoleCell.font = { name: FONT_FAMILY, size: 10 };
  sheet.getRow(rowLabelSign).height = 16;

  const rowJabatanSign = signTop + 2;
  sheet.mergeCells(`A${rowJabatanSign}:C${rowJabatanSign}`);
  const leftJabatanCell = sheet.getCell(`A${rowJabatanSign}`);
  leftJabatanCell.value = pejabatMengetahui?.jabatan || 'Kepala Subdirektorat Kerumahtanggaan dan Keprotokolan.';
  leftJabatanCell.font = { name: FONT_FAMILY, size: 10 };
  leftJabatanCell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
  sheet.getRow(rowJabatanSign).height = 24;

  // Ruang Tanda Tangan
  sheet.getRow(signTop + 3).height = 16;
  sheet.getRow(signTop + 4).height = 16;
  sheet.getRow(signTop + 5).height = 16;

  const rowNamaSign = signTop + 6;
  sheet.mergeCells(`A${rowNamaSign}:C${rowNamaSign}`);
  sheet.mergeCells(`D${rowNamaSign}:E${rowNamaSign}`);
  const leftNamaCell = sheet.getCell(`A${rowNamaSign}`);
  leftNamaCell.value = pejabatMengetahui?.nama_lengkap || '___________________';
  leftNamaCell.font = { name: FONT_FAMILY, size: 10, bold: true };

  const rightNamaCell = sheet.getCell(`D${rowNamaSign}`);
  rightNamaCell.value = pejabatKeuangan?.nama_lengkap || '___________________';
  rightNamaCell.font = { name: FONT_FAMILY, size: 10, bold: true };
  sheet.getRow(rowNamaSign).height = 16;

  const rowNipSign = signTop + 7;
  sheet.mergeCells(`A${rowNipSign}:C${rowNipSign}`);
  sheet.mergeCells(`D${rowNipSign}:E${rowNipSign}`);
  const leftNipCell = sheet.getCell(`A${rowNipSign}`);
  leftNipCell.value = `NIP. ${pejabatMengetahui?.nip_nik || '-'}`;
  leftNipCell.font = { name: FONT_FAMILY, size: 10 };

  const rightNipCell = sheet.getCell(`D${rowNipSign}`);
  rightNipCell.value = `NIP. ${pejabatKeuangan?.nip_nik || '-'}`;
  rightNipCell.font = { name: FONT_FAMILY, size: 10 };
  sheet.getRow(rowNipSign).height = 16;

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
};

module.exports = {
  generateLegalitasExcel,
  buildNormalizedBiayaItems,
  detectImageExtension,
  JENIS_PENGURUSAN_TEXT
};
