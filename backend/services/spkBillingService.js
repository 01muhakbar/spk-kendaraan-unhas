const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_WARRANTY_UNITS = new Set(['HARI', 'BULAN', 'TAHUN', 'TANPA_GARANSI']);
const BULAN_SHORT_ID = [
  '', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

let columnsEnsuredPromise = null;

/**
 * Runtime idempotent column guard for production MySQL / SQLite test DBs.
 * Adds missing columns non-destructively without touching existing rows or ENUMs.
 */
const ensureBillingAuditColumns = async () => {
  if (columnsEnsuredPromise) return columnsEnsuredPromise;
  columnsEnsuredPromise = (async () => {
    try {
      const qi = sequelize.getQueryInterface();
      if (!qi || typeof qi.describeTable !== 'function') return;

      try {
        const vendorCols = await qi.describeTable('master_vendors');
        if (vendorCols && !Object.hasOwn(vendorCols, 'tarif_jasa_persen')) {
          await qi.addColumn('master_vendors', 'tarif_jasa_persen', {
            type: DataTypes.DECIMAL(5, 2),
            allowNull: false,
            defaultValue: 10.00
          });
        }
      } catch {
        // Ignore when running mocked unit tests without real table
      }

      try {
        const spkCols = await qi.describeTable('spk_perbaikan');
        if (spkCols) {
          const defs = [
            ['tanggalSelesaiBengkel', { type: DataTypes.DATEONLY, allowNull: true }],
            ['garansiNilai', { type: DataTypes.INTEGER, allowNull: true }],
            ['garansiSatuan', { type: DataTypes.STRING(20), allowNull: true }],
            ['tanggalBerakhirGaransi', { type: DataTypes.DATEONLY, allowNull: true }],
            ['nomor_nota', { type: DataTypes.STRING(100), allowNull: true }],
            ['tanggal_nota', { type: DataTypes.DATEONLY, allowNull: true }],
            ['override_tanpa_nota', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }],
            ['override_reason', { type: DataTypes.TEXT, allowNull: true }],
            ['override_by', { type: DataTypes.UUID, allowNull: true }],
            ['override_at', { type: DataTypes.DATE, allowNull: true }],
            ['is_rekap_historis', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }],
            ['tahap_perbaikan', { type: DataTypes.STRING(30), allowNull: true, defaultValue: 'DIKERJAKAN' }],
            ['indent_info', { type: DataTypes.JSON, allowNull: true }],
            ['riwayat_tahap_perbaikan', { type: DataTypes.JSON, allowNull: true }],
            ['status_antrean', { type: DataTypes.STRING(30), allowNull: true }],
            ['catatan_antrean', { type: DataTypes.STRING(250), allowNull: true }],
            ['tanggal_rencana_masuk', { type: DataTypes.DATEONLY, allowNull: true }],
            ['change_orders', { type: DataTypes.JSON, allowNull: true }],
            ['chat_meta', { type: DataTypes.JSON, allowNull: true }],
            ['invoice_batch_id', { type: DataTypes.UUID, allowNull: true }],
            ['status_pembayaran', { type: DataTypes.STRING(30), allowNull: true }],
            ['parent_spk_id', { type: DataTypes.UUID, allowNull: true }],
            ['is_warranty_claim', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }],
            ['warranty_claim_reason', { type: DataTypes.TEXT, allowNull: true }]
          ];
          for (const [col, def] of defs) {
            if (!Object.hasOwn(spkCols, col)) {
              await qi.addColumn('spk_perbaikan', col, def);
            }
          }
        }
      } catch {
        // Ignore when running mocked unit tests without real table
      }

      try {
        const rawTables = await qi.showAllTables();
        const existingTables = new Set(
          (Array.isArray(rawTables) ? rawTables : []).map((t) => (typeof t === 'string' ? t : t.tableName || t.name || String(t)))
        );
        if (!existingTables.has('invoice_batches')) {
          const InvoiceBatch = require('../models/InvoiceBatch');
          await InvoiceBatch.sync();
        }
      } catch {
        // Ignore in mocked test environments
      }
    } catch {
      // Non-fatal in mocked environments
    }
  })();
  return columnsEnsuredPromise;
};

const resetEnsureColumnsCache = () => {
  columnsEnsuredPromise = null;
};

const resolveVendorTarifJasa = (vendor) => {
  const raw = vendor?.tarif_jasa_persen;
  if (raw === undefined || raw === null || raw === '') return 10;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 100) return 10;
  return Math.round(num * 100) / 100;
};

const parseNonNegativeRupiah = (val) => {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val < 0) return null;
    return Math.round(val);
  }
  const cleaned = String(val).replace(/[^\d.-]/g, '');
  if (!cleaned) return 0;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
};

const normalizeTabelPekerjaan = (rows, options = {}) => {
  const {
    tarifJasaPersen = 10,
    maxRows = 100
  } = options;

  if (!Array.isArray(rows)) {
    return { error: 'tabelPekerjaan harus berupa array daftar pekerjaan.' };
  }

  const rate = Number.isFinite(Number(tarifJasaPersen)) && Number(tarifJasaPersen) >= 0 && Number(tarifJasaPersen) <= 100
    ? Number(tarifJasaPersen)
    : 10;

  const normalized = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || typeof row !== 'object') {
      return { error: 'Format baris Tabel Pekerjaan tidak valid.' };
    }
    const jenisPekerjaan = typeof row.jenisPekerjaan === 'string' ? row.jenisPekerjaan.trim() : '';
    const satuan = row.satuan !== undefined && row.satuan !== null ? String(row.satuan).trim() : '';
    const kuantitas = row.kuantitas !== undefined && row.kuantitas !== null ? String(row.kuantitas).trim() : '';
    const rawTanggalBeli = typeof row.tanggalBeli === 'string' ? row.tanggalBeli.trim() : '';

    const sparepartParsed = parseNonNegativeRupiah(row.biayaSparepart);
    if (sparepartParsed === null) {
      return { error: `Baris ${i + 1}: Biaya Sparepart harus berupa angka >= 0.` };
    }

    const hasExplicitJasa = row.jasaService !== undefined && row.jasaService !== null && String(row.jasaService).trim() !== '';
    const jasaParsed = hasExplicitJasa ? parseNonNegativeRupiah(row.jasaService) : null;
    if (hasExplicitJasa && jasaParsed === null) {
      return { error: `Baris ${i + 1}: Biaya Jasa Service harus berupa angka >= 0.` };
    }

    if (!jenisPekerjaan && !satuan && !kuantitas && !rawTanggalBeli && sparepartParsed === 0 && (!jasaParsed || jasaParsed === 0)) {
      continue;
    }

    if (!jenisPekerjaan) {
      return { error: 'Setiap baris Tabel Pekerjaan wajib memiliki Jenis Pekerjaan & Spesifikasi.' };
    }

    let tanggalBeli = null;
    if (rawTanggalBeli) {
      if (!ISO_DATE_RE.test(rawTanggalBeli)) {
        return { error: `Baris ${i + 1}: Format Tanggal Beli harus YYYY-MM-DD.` };
      }
      const yearNum = Number(rawTanggalBeli.slice(0, 4));
      if (yearNum < 2000 || yearNum > 2100) {
        return { error: `Baris ${i + 1}: Tahun Tanggal Beli tidak valid (${rawTanggalBeli}).` };
      }
      tanggalBeli = rawTanggalBeli;
    }

    const expectedAutoJasa = Math.round(sparepartParsed * (rate / 100));
    let jasaService;
    let jasaManual;

    if (row.jasaManual === true) {
      jasaService = jasaParsed !== null ? jasaParsed : expectedAutoJasa;
      jasaManual = true;
    } else if (sparepartParsed === 0 && jasaParsed !== null && jasaParsed > 0) {
      // Item jasa murni tanpa sparepart
      jasaService = jasaParsed;
      jasaManual = true;
    } else {
      // Server-side recalculation untuk baris otomatis
      jasaService = expectedAutoJasa;
      jasaManual = false;
    }

    const catatanJasaManual = typeof row.catatanJasaManual === 'string'
      ? row.catatanJasaManual.trim().slice(0, 200)
      : '';

    const needsManualReason = Boolean(
      jasaManual && (
        (sparepartParsed === 0 && jasaService > 0) ||
        (sparepartParsed > 0 && jasaService > Math.round(expectedAutoJasa * 2))
      )
    );

    if (needsManualReason && catatanJasaManual.length < 3) {
      return {
        error: `Baris ${i + 1} (${jenisPekerjaan}): Alasan Jasa Manual wajib diisi (minimal 3 karakter) karena tarif jasa menyimpang signifikan dari tarif standar ${rate}%.`
      };
    }

    const item = {
      jenisPekerjaan: jenisPekerjaan.slice(0, 250),
      satuan: satuan.slice(0, 50),
      kuantitas: kuantitas.slice(0, 30)
    };

    if (tanggalBeli) item.tanggalBeli = tanggalBeli;
    if (sparepartParsed > 0 || jasaService > 0 || row.biayaSparepart !== undefined || row.jasaService !== undefined || row.jasaManual === true) {
      item.biayaSparepart = sparepartParsed;
      item.jasaService = jasaService;
      item.jasaManual = jasaManual;
      if (jasaManual && catatanJasaManual) {
        item.catatanJasaManual = catatanJasaManual;
      }
    }

    normalized.push(item);
  }

  if (normalized.length === 0) {
    return { error: 'Tabel Pekerjaan wajib berisi minimal 1 item pekerjaan.' };
  }
  if (normalized.length > maxRows) {
    return { error: `Tabel Pekerjaan maksimal ${maxRows} baris.` };
  }
  return { rows: normalized };
};

const computeBillingSummary = (rows = [], { tarifJasaPersen = 10, ringkasan = '', existingPajak = null } = {}) => {
  const safeRows = Array.isArray(rows) ? rows : [];
  let subtotalSparepart = 0;
  let subtotalJasa = 0;
  let jumlahItemJasaManual = 0;
  let hasCostData = false;

  for (const row of safeRows) {
    const sp = Number(row?.biayaSparepart) || 0;
    const js = Number(row?.jasaService) || 0;
    if (sp > 0 || js > 0 || row?.biayaSparepart !== undefined || row?.jasaService !== undefined) {
      hasCostData = true;
    }
    subtotalSparepart += sp;
    subtotalJasa += js;
    if (row?.jasaManual === true) jumlahItemJasaManual += 1;
  }

  const grandTotal = subtotalSparepart + subtotalJasa;
  const pajak = existingPajak && typeof existingPajak === 'object'
    ? {
        pph23Persen: existingPajak.pph23Persen ?? null,
        pph23Nominal: existingPajak.pph23Nominal ?? null,
        catatanPajak: existingPajak.catatanPajak ?? null
      }
    : { pph23Persen: null, pph23Nominal: null, catatanPajak: null };

  return {
    hasCostData,
    summary: {
      tarifJasaPersen,
      subtotalSparepart,
      subtotalJasa,
      grandTotal,
      jumlahItem: safeRows.length,
      jumlahItemJasaManual,
      ringkasan: typeof ringkasan === 'string' ? ringkasan.trim().slice(0, 250) : '',
      pajak
    }
  };
};

const parseJsonSafe = (val) => {
  if (val && typeof val === 'object') return val;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return null;
    }
  }
  return null;
};

/**
 * Backward-compatible extractor for both structured rincian_biaya object and legacy array format.
 */
const extractBillingTotals = (rincianBiaya, tabelPekerjaan = []) => {
  const parsed = parseJsonSafe(rincianBiaya);
  const rows = Array.isArray(tabelPekerjaan) ? tabelPekerjaan : (parseJsonSafe(tabelPekerjaan) || []);

  if (parsed && !Array.isArray(parsed) && typeof parsed === 'object') {
    const subtotalSparepart = Number(parsed.subtotalSparepart) || 0;
    const subtotalJasa = Number(parsed.subtotalJasa) || 0;
    const grandTotal = parsed.grandTotal !== undefined
      ? (Number(parsed.grandTotal) || 0)
      : (subtotalSparepart + subtotalJasa);
    const jumlahItemJasaManual = parsed.jumlahItemJasaManual !== undefined
      ? (Number(parsed.jumlahItemJasaManual) || 0)
      : rows.filter((r) => r?.jasaManual === true).length;

    return {
      isStructured: true,
      tarifJasaPersen: Number(parsed.tarifJasaPersen) || 10,
      subtotalSparepart,
      subtotalJasa,
      grandTotal,
      jumlahItemJasaManual,
      ringkasan: parsed.ringkasan || '',
      pajak: parsed.pajak || null,
      legacyItems: []
    };
  }

  if (Array.isArray(parsed)) {
    const validItems = parsed.filter((item) => item && typeof item === 'object');
    const grandTotal = validItems.reduce((sum, item) => sum + (Number(item.biaya) || 0), 0);
    const firstDesc = validItems.find((item) => typeof item.keterangan === 'string' && item.keterangan.trim())?.keterangan || '';
    return {
      isStructured: false,
      tarifJasaPersen: 10,
      subtotalSparepart: 0,
      subtotalJasa: 0,
      grandTotal,
      jumlahItemJasaManual: rows.filter((r) => r?.jasaManual === true).length,
      ringkasan: firstDesc,
      pajak: null,
      legacyItems: validItems
    };
  }

  const fromRows = computeBillingSummary(rows);
  return {
    isStructured: fromRows.hasCostData,
    tarifJasaPersen: 10,
    subtotalSparepart: fromRows.summary.subtotalSparepart,
    subtotalJasa: fromRows.summary.subtotalJasa,
    grandTotal: fromRows.summary.grandTotal,
    jumlahItemJasaManual: fromRows.summary.jumlahItemJasaManual,
    ringkasan: '',
    pajak: null,
    legacyItems: []
  };
};

const addCalendarDurationISO = (baseIso, nilai, satuan) => {
  if (!baseIso || !ISO_DATE_RE.test(baseIso)) return null;
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return null;

  if (satuan === 'HARI') {
    dt.setUTCDate(dt.getUTCDate() + nilai);
  } else if (satuan === 'BULAN') {
    const targetMonth = dt.getUTCMonth() + nilai;
    const expectedDay = dt.getUTCDate();
    dt.setUTCDate(1);
    dt.setUTCMonth(targetMonth);
    const lastDayOfMonth = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    dt.setUTCDate(Math.min(expectedDay, lastDayOfMonth));
  } else if (satuan === 'TAHUN') {
    const targetYear = dt.getUTCFullYear() + nilai;
    const expectedDay = dt.getUTCDate();
    const expectedMonth = dt.getUTCMonth();
    dt.setUTCDate(1);
    dt.setUTCFullYear(targetYear);
    dt.setUTCMonth(expectedMonth);
    const lastDayOfMonth = new Date(Date.UTC(targetYear, expectedMonth + 1, 0)).getUTCDate();
    dt.setUTCDate(Math.min(expectedDay, lastDayOfMonth));
  } else {
    return null;
  }

  return dt.toISOString().slice(0, 10);
};

const formatDateShortId = (iso) => {
  if (!iso || !ISO_DATE_RE.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${Number(d)} ${BULAN_SHORT_ID[Number(m)] || m} ${y}`;
};

const computeWarranty = ({ garansiNilai, garansiSatuan, masaGaransi, tanggalSelesaiBengkel }) => {
  const hasStructured = garansiSatuan !== undefined && garansiSatuan !== null && String(garansiSatuan).trim() !== '';

  if (!hasStructured) {
    if (masaGaransi !== undefined) {
      const trimmed = typeof masaGaransi === 'string' ? masaGaransi.trim().slice(0, 100) : null;
      return {
        masaGaransi: trimmed,
        garansiNilai: undefined,
        garansiSatuan: undefined,
        tanggalBerakhirGaransi: undefined
      };
    }
    return {};
  }

  const unit = String(garansiSatuan).trim().toUpperCase();
  if (!VALID_WARRANTY_UNITS.has(unit)) {
    return { error: 'Satuan garansi tidak valid (gunakan HARI, BULAN, TAHUN, atau TANPA_GARANSI).' };
  }

  if (unit === 'TANPA_GARANSI') {
    return {
      garansiNilai: 0,
      garansiSatuan: 'TANPA_GARANSI',
      tanggalBerakhirGaransi: null,
      masaGaransi: 'Tanpa Garansi'
    };
  }

  const numVal = Number(garansiNilai);
  if (!Number.isInteger(numVal) || numVal < 1 || numVal > 3650) {
    return { error: 'Nilai masa garansi harus berupa bilangan bulat antara 1 hingga 3650.' };
  }

  const unitLabelMap = { HARI: 'Hari', BULAN: 'Bulan', TAHUN: 'Tahun' };
  const expiry = addCalendarDurationISO(tanggalSelesaiBengkel, numVal, unit);
  const labelBase = `${numVal} ${unitLabelMap[unit]}`;
  const labelFull = expiry ? `${labelBase} (s.d. ${formatDateShortId(expiry)})` : labelBase;

  return {
    garansiNilai: numVal,
    garansiSatuan: unit,
    tanggalBerakhirGaransi: expiry,
    masaGaransi: labelFull
  };
};

const computeLeadTimeDays = (tanggalMasukBengkel, tanggalSelesaiBengkel) => {
  if (!tanggalMasukBengkel || !tanggalSelesaiBengkel) return null;
  if (!ISO_DATE_RE.test(String(tanggalMasukBengkel)) || !ISO_DATE_RE.test(String(tanggalSelesaiBengkel))) return null;
  const start = Date.parse(`${tanggalMasukBengkel}T00:00:00Z`);
  const end = Date.parse(`${tanggalSelesaiBengkel}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Math.round((end - start) / (24 * 60 * 60 * 1000));
};

const toIsoDateOnly = (raw) => {
  if (!raw) return null;
  const str = String(raw).trim();
  if (ISO_DATE_RE.test(str)) return str;
  const dt = new Date(str);
  if (Number.isNaN(dt.getTime())) return null;
  return new Date(dt.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
};

/**
 * Computes separated SLA metrics:
 * - totalDowntimeDays: Masuk -> Selesai (or Masuk -> today if still in repair)
 * - partsWaitingDays: sum of MENUNGGU_SPAREPART intervals (rounded whole days)
 * - pickupWaitingDays: sum of SIAP_DIAMBIL intervals (unit ready, waiting driver pickup)
 * - activeRepairDays: max(0, totalDowntimeDays - partsWaitingDays - pickupWaitingDays)
 */
const computeSlaMetrics = (spk, referenceDateIso = null) => {
  if (!spk || spk.is_rekap_historis) {
    return {
      isNonSla: Boolean(spk?.is_rekap_historis),
      totalDowntimeDays: null,
      partsWaitingDays: 0,
      pickupWaitingDays: 0,
      activeRepairDays: null
    };
  }
  const refIso = referenceDateIso || new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const logs = Array.isArray(spk.riwayat_tahap_perbaikan)
    ? spk.riwayat_tahap_perbaikan
    : (parseJsonSafe(spk.riwayat_tahap_perbaikan) || []);

  let partsWaitingDays = 0;
  let pickupWaitingDays = 0;
  for (const entry of logs) {
    if (!entry) continue;
    if (entry.tahap === 'MENUNGGU_SPAREPART') {
      if (typeof entry.durasi_hari === 'number' && Number.isFinite(entry.durasi_hari) && entry.ended_at) {
        partsWaitingDays += Math.max(0, entry.durasi_hari);
        continue;
      }
      const startIso = toIsoDateOnly(entry.started_at);
      const endIso = toIsoDateOnly(entry.ended_at) || spk.tanggalSelesaiBengkel || refIso;
      const diff = computeLeadTimeDays(startIso, endIso);
      if (diff !== null) partsWaitingDays += diff;
    } else if (entry.tahap === 'SIAP_DIAMBIL') {
      if (typeof entry.durasi_hari === 'number' && Number.isFinite(entry.durasi_hari) && entry.ended_at) {
        pickupWaitingDays += Math.max(0, entry.durasi_hari);
        continue;
      }
      const startIso = toIsoDateOnly(entry.started_at);
      const endIso = toIsoDateOnly(entry.ended_at) || spk.tanggalSelesaiBengkel || refIso;
      const diff = computeLeadTimeDays(startIso, endIso);
      if (diff !== null) pickupWaitingDays += diff;
    }
  }

  const endDateForDowntime = spk.tanggalSelesaiBengkel || (spk.status === 'DALAM_PERBAIKAN' ? refIso : null);
  const totalDowntimeDays = computeLeadTimeDays(spk.tanggalMasukBengkel, endDateForDowntime);
  if (totalDowntimeDays === null) {
    return {
      isNonSla: false,
      totalDowntimeDays: null,
      partsWaitingDays,
      pickupWaitingDays,
      activeRepairDays: null
    };
  }
  const cappedPartsWaiting = Math.min(partsWaitingDays, totalDowntimeDays);
  const cappedPickupWaiting = Math.min(pickupWaitingDays, Math.max(0, totalDowntimeDays - cappedPartsWaiting));
  const activeRepairDays = Math.max(0, totalDowntimeDays - cappedPartsWaiting - cappedPickupWaiting);
  return {
    isNonSla: false,
    totalDowntimeDays,
    partsWaitingDays: cappedPartsWaiting,
    pickupWaitingDays: cappedPickupWaiting,
    activeRepairDays
  };
};

const normalizeNomorNota = (raw) => {
  if (raw === undefined || raw === null) return '';
  return String(raw).trim().replace(/\s+/g, ' ').toUpperCase();
};

const OCR_HOMOGLYPH_MAP = {
  '\u0391': 'A', '\u03B1': 'a', // Greek Alpha
  '\u0392': 'B', '\u03B2': 'b', // Greek Beta
  '\u0395': 'E', '\u03B5': 'e', // Greek Epsilon
  '\u0396': 'Z', '\u03B6': 'z', // Greek Zeta
  '\u0397': 'H', '\u03B7': 'h', // Greek Eta
  '\u0399': 'I', '\u03B9': 'i', // Greek Iota
  '\u039A': 'K', '\u03BA': 'k', // Greek Kappa
  '\u039C': 'M', '\u03BC': 'm', // Greek Mu
  '\u039D': 'N', '\u03BD': 'n', // Greek Nu
  '\u039F': 'O', '\u03BF': 'o', // Greek Omicron
  '\u03A1': 'P', '\u03C1': 'p', // Greek Rho
  '\u03A4': 'T', '\u03C4': 't', // Greek Tau
  '\u03A5': 'Y', '\u03C5': 'y', // Greek Upsilon
  '\u03A7': 'X', '\u03C7': 'x', // Greek Chi (e.g. DD 1321 ΧΑΑ -> DD 1321 XAA)
  '\u0410': 'A', '\u0430': 'a', // Cyrillic A
  '\u0412': 'B', '\u0432': 'b', // Cyrillic Ve
  '\u0415': 'E', '\u0435': 'e', // Cyrillic Ie
  '\u041A': 'K', '\u043A': 'k', // Cyrillic Ka
  '\u041C': 'M', '\u043C': 'm', // Cyrillic Em
  '\u041D': 'H', '\u043D': 'h', // Cyrillic En
  '\u041E': 'O', '\u043E': 'o', // Cyrillic O
  '\u0420': 'P', '\u0440': 'p', // Cyrillic Er
  '\u0421': 'C', '\u0441': 'c', // Cyrillic Es
  '\u0422': 'T', '\u0442': 't', // Cyrillic Te
  '\u0425': 'X', '\u0445': 'x'  // Cyrillic Ha
};

const normalizeOcrHomoglyphs = (raw) => {
  if (raw === undefined || raw === null) return '';
  return String(raw).replace(/[\u0391-\u03C9\u0410-\u044F]/g, (ch) => OCR_HOMOGLYPH_MAP[ch] || ch);
};

module.exports = {
  ISO_DATE_RE,
  ensureBillingAuditColumns,
  resetEnsureColumnsCache,
  resolveVendorTarifJasa,
  normalizeTabelPekerjaan,
  computeBillingSummary,
  extractBillingTotals,
  computeWarranty,
  computeLeadTimeDays,
  computeSlaMetrics,
  normalizeNomorNota,
  normalizeOcrHomoglyphs,
  formatDateShortId
};
