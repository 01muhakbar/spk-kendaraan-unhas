const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const BULAN_SHORT_ID = [
  '', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

const INDONESIAN_MONTHS = {
  januari: 1, jan: 1,
  februari: 2, feb: 2, pebruari: 2,
  maret: 3, mar: 3,
  april: 4, apr: 4,
  mei: 5, may: 5,
  juni: 6, jun: 6,
  juli: 7, jul: 7,
  agustus: 8, agu: 8, agt: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  oktober: 10, okt: 10, oct: 10,
  november: 11, nov: 11, nop: 11, nopember: 11,
  desember: 12, des: 12, dec: 12
};

/** Parses JSON array safely from array or JSON string. */
export const parseSpkJsonArray = (data) => {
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

export const parseSpkJsonSafe = (data) => {
  if (data && typeof data === 'object') return data;
  if (typeof data === 'string') {
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  }
  return null;
};

export const resolveVendorRate = (vendor) => {
  const raw = vendor?.tarif_jasa_persen;
  if (raw === undefined || raw === null || raw === '') return 10;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 100) return 10;
  return Math.round(num * 100) / 100;
};

export const formatRibuanId = (raw) => {
  const digits = String(raw ?? '').replace(/[^\d]/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
};

const EMBEDDED_QTY_UNIT_RE = /(?:^|\s)(\d+(?:[.,]\d+)?)\s*(pcs|buah|bh|set|liter|ltr|btl|botol|kaleng|klg|unit|biji|pasang|psg|lembar|lbr|roll|meter|paket|pkt|dus|box|kotak)\b\.?$/i;
const EMBEDDED_QTY_ANYWHERE_RE = /\b(\d+(?:[.,]\d+)?)\s*(pcs|buah|bh|set|liter|ltr|btl|botol|kaleng|klg|unit|biji|pasang|psg|lembar|lbr|roll|meter|paket|pkt|dus|box|kotak)\b/i;

/**
 * Detects embedded quantity + unit inside item descriptions like "Ganti ban luar 3 buah"
 * without altering technical part specs like "195/65 R15" or "5W-30".
 */
export const detectEmbeddedQtyUnit = (text) => {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const match = raw.match(EMBEDDED_QTY_UNIT_RE) || raw.match(EMBEDDED_QTY_ANYWHERE_RE);
  if (!match) return null;
  const qty = match[1].replace(',', '.');
  const unit = match[2].toLowerCase();
  const rawMatch = `${match[1]} ${match[2]}`;
  const cleanedName = raw
    .replace(match[0], ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s\-–:,]+$/, '')
    .trim();
  if (!cleanedName) return null;
  return { qty, unit, rawMatch, cleanedName };
};

const OCR_HOMOGLYPH_MAP = {
  '\u0391': 'A', '\u03B1': 'a',
  '\u0392': 'B', '\u03B2': 'b',
  '\u0395': 'E', '\u03B5': 'e',
  '\u0396': 'Z', '\u03B6': 'z',
  '\u0397': 'H', '\u03B7': 'h',
  '\u0399': 'I', '\u03B9': 'i',
  '\u039A': 'K', '\u03BA': 'k',
  '\u039C': 'M', '\u03BC': 'm',
  '\u039D': 'N', '\u03BD': 'n',
  '\u039F': 'O', '\u03BF': 'o',
  '\u03A1': 'P', '\u03C1': 'p',
  '\u03A4': 'T', '\u03C4': 't',
  '\u03A5': 'Y', '\u03C5': 'y',
  '\u03A7': 'X', '\u03C7': 'x',
  '\u0410': 'A', '\u0430': 'a',
  '\u0412': 'B', '\u0432': 'b',
  '\u0415': 'E', '\u0435': 'e',
  '\u041A': 'K', '\u043A': 'k',
  '\u041C': 'M', '\u043C': 'm',
  '\u041D': 'H', '\u043D': 'h',
  '\u041E': 'O', '\u043E': 'o',
  '\u0420': 'P', '\u0440': 'p',
  '\u0421': 'C', '\u0441': 'c',
  '\u0422': 'T', '\u0442': 't',
  '\u0425': 'X', '\u0445': 'x'
};

export const normalizeOcrHomoglyphs = (raw) => {
  const str = String(raw ?? '');
  let hadHomoglyph = false;
  const normalized = str.replace(/[\u0391-\u03C9\u0410-\u044F]/g, (ch) => {
    if (OCR_HOMOGLYPH_MAP[ch]) {
      hadHomoglyph = true;
      return OCR_HOMOGLYPH_MAP[ch];
    }
    return ch;
  });
  return { normalized, hadHomoglyph };
};

export const parseNumericQty = (rawQty) => {
  if (rawQty === undefined || rawQty === null || rawQty === '') return null;
  const num = Number(String(rawQty).replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(num) && num > 0 ? num : null;
};

export const computeIndicativeUnitPrice = (biayaSparepart, kuantitas) => {
  const sp = Number(biayaSparepart) || 0;
  const qty = parseNumericQty(kuantitas);
  if (!qty || sp <= 0) return null;
  return Math.round(sp / qty);
};

export const computeAutoJasa = (biayaSparepart, tarifJasaPersen = 10) => {
  const sp = Math.max(0, Math.round(Number(biayaSparepart) || 0));
  const rate = Number.isFinite(Number(tarifJasaPersen)) ? Number(tarifJasaPersen) : 10;
  return Math.round(sp * (rate / 100));
};

/** Returns true when a manual service override deviates >2x from standard tariff or is a pure service line. */
export const requiresManualJasaReason = ({ biayaSparepart, jasaService, tarifJasaPersen = 10, jasaManual }) => {
  if (!jasaManual) return false;
  const sp = Math.max(0, Math.round(Number(biayaSparepart) || 0));
  const js = Math.max(0, Math.round(Number(jasaService) || 0));
  if (sp === 0 && js > 0) return true;
  const expected = computeAutoJasa(sp, tarifJasaPersen);
  return sp > 0 && js > Math.round(expected * 2);
};

/** Builds editable Tabel Pekerjaan rows from spk.tabelPekerjaan, falling back to daftarKerusakan. */
export const buildEditableTabelPekerjaan = (spk, { defaultTanggalBeli = '', tarifJasaPersen } = {}) => {
  const rate = tarifJasaPersen !== undefined ? tarifJasaPersen : resolveVendorRate(spk?.vendor);
  const existing = parseSpkJsonArray(spk?.tabelPekerjaan)
    .filter((row) => row && typeof row === 'object')
    .map((row) => {
      const sp = row.biayaSparepart !== undefined && row.biayaSparepart !== null && row.biayaSparepart !== ''
        ? Math.max(0, Math.round(Number(row.biayaSparepart) || 0))
        : '';
      const hasManual = row.jasaManual === true;
      const js = row.jasaService !== undefined && row.jasaService !== null && row.jasaService !== ''
        ? Math.max(0, Math.round(Number(row.jasaService) || 0))
        : (sp !== '' ? computeAutoJasa(sp, rate) : '');
      return {
        tanggalBeli: row.tanggalBeli ? String(row.tanggalBeli) : (defaultTanggalBeli || ''),
        jenisPekerjaan: row.jenisPekerjaan ? String(row.jenisPekerjaan) : '',
        satuan: row.satuan ? String(row.satuan) : '',
        kuantitas: row.kuantitas !== undefined && row.kuantitas !== null ? String(row.kuantitas) : '',
        biayaSparepart: sp === '' ? '' : String(sp),
        jasaService: js === '' ? '' : String(js),
        jasaManual: hasManual,
        catatanJasaManual: typeof row.catatanJasaManual === 'string' ? row.catatanJasaManual : ''
      };
    });

  if (existing.length > 0) return existing;

  const fallbackDamage = parseSpkJsonArray(spk?.daftarKerusakan)
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);

  if (fallbackDamage.length > 0) {
    return fallbackDamage.map((item) => ({
      tanggalBeli: defaultTanggalBeli || '',
      jenisPekerjaan: item,
      satuan: '',
      kuantitas: '',
      biayaSparepart: '',
      jasaService: '',
      jasaManual: false,
      catatanJasaManual: ''
    }));
  }

  return [{
    tanggalBeli: defaultTanggalBeli || '',
    jenisPekerjaan: '',
    satuan: '',
    kuantitas: '',
    biayaSparepart: '',
    jasaService: '',
    jasaManual: false,
    catatanJasaManual: ''
  }];
};

export const computeFrontendBillingSummary = (rows = [], tarifJasaPersen = 10) => {
  let subtotalSparepart = 0;
  let subtotalJasa = 0;
  let jumlahItemJasaManual = 0;
  let hasCostData = false;

  for (const row of rows) {
    const sp = Math.max(0, Math.round(Number(row?.biayaSparepart) || 0));
    const js = Math.max(0, Math.round(Number(row?.jasaService) || 0));
    if (sp > 0 || js > 0 || String(row?.biayaSparepart || '').trim() !== '' || String(row?.jasaService || '').trim() !== '') {
      hasCostData = true;
    }
    subtotalSparepart += sp;
    subtotalJasa += js;
    if (row?.jasaManual === true) jumlahItemJasaManual += 1;
  }

  return {
    tarifJasaPersen,
    subtotalSparepart,
    subtotalJasa,
    grandTotal: subtotalSparepart + subtotalJasa,
    jumlahItemJasaManual,
    hasCostData
  };
};

export const extractSpkBillingTotals = (spk) => {
  const parsed = parseSpkJsonSafe(spk?.rincian_biaya);
  const rows = parseSpkJsonArray(spk?.tabelPekerjaan);
  const fallbackRate = resolveVendorRate(spk?.vendor);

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
      tarifJasaPersen: Number(parsed.tarifJasaPersen) || fallbackRate,
      subtotalSparepart,
      subtotalJasa,
      grandTotal,
      jumlahItemJasaManual,
      ringkasan: parsed.ringkasan || '',
      legacyItems: []
    };
  }

  if (Array.isArray(parsed)) {
    const items = parsed.filter((it) => it && typeof it === 'object');
    const grandTotal = items.reduce((s, it) => s + (Number(it.biaya) || 0), 0);
    const firstDesc = items.find((it) => typeof it.keterangan === 'string' && it.keterangan.trim())?.keterangan || '';
    return {
      isStructured: false,
      tarifJasaPersen: fallbackRate,
      subtotalSparepart: 0,
      subtotalJasa: 0,
      grandTotal,
      jumlahItemJasaManual: rows.filter((r) => r?.jasaManual === true).length,
      ringkasan: firstDesc,
      legacyItems: items
    };
  }

  const fromRows = computeFrontendBillingSummary(rows, fallbackRate);
  return {
    isStructured: fromRows.hasCostData,
    tarifJasaPersen: fallbackRate,
    subtotalSparepart: fromRows.subtotalSparepart,
    subtotalJasa: fromRows.subtotalJasa,
    grandTotal: fromRows.grandTotal,
    jumlahItemJasaManual: fromRows.jumlahItemJasaManual,
    ringkasan: '',
    legacyItems: []
  };
};

export const computeLeadTimeDays = (masukIso, selesaiIso) => {
  if (!masukIso || !selesaiIso) return null;
  if (!ISO_DATE_RE.test(String(masukIso)) || !ISO_DATE_RE.test(String(selesaiIso))) return null;
  const start = Date.parse(`${masukIso}T00:00:00Z`);
  const end = Date.parse(`${selesaiIso}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Math.round((end - start) / (24 * 60 * 60 * 1000));
};

export const formatLeadTimeLabel = (days) => {
  if (days === null || days === undefined) return '—';
  if (days === 0) return 'Selesai hari sama';
  return `Durasi: ${days} hari`;
};

export const formatDateShortId = (iso) => {
  if (!iso || !ISO_DATE_RE.test(String(iso))) return '—';
  const [y, m, d] = String(iso).split('-');
  return `${Number(d)} ${BULAN_SHORT_ID[Number(m)] || m} ${y}`;
};

export const computeWarrantyPreview = (nilai, satuan, tanggalSelesai) => {
  if (!satuan || satuan === 'TANPA_GARANSI') {
    return { expiryIso: null, label: satuan === 'TANPA_GARANSI' ? 'Tanpa Garansi' : '' };
  }
  const numVal = Number(nilai);
  if (!Number.isInteger(numVal) || numVal < 1) return { expiryIso: null, label: '' };

  let expiryIso = null;
  if (tanggalSelesai && ISO_DATE_RE.test(tanggalSelesai)) {
    const [y, m, d] = tanggalSelesai.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (!Number.isNaN(dt.getTime())) {
      if (satuan === 'HARI') {
        dt.setUTCDate(dt.getUTCDate() + numVal);
      } else if (satuan === 'BULAN') {
        const targetMonth = dt.getUTCMonth() + numVal;
        const expectedDay = dt.getUTCDate();
        dt.setUTCDate(1);
        dt.setUTCMonth(targetMonth);
        const lastDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
        dt.setUTCDate(Math.min(expectedDay, lastDay));
      } else if (satuan === 'TAHUN') {
        const targetYear = dt.getUTCFullYear() + numVal;
        const expectedDay = dt.getUTCDate();
        const expectedMonth = dt.getUTCMonth();
        dt.setUTCDate(1);
        dt.setUTCFullYear(targetYear);
        dt.setUTCMonth(expectedMonth);
        const lastDay = new Date(Date.UTC(targetYear, expectedMonth + 1, 0)).getUTCDate();
        dt.setUTCDate(Math.min(expectedDay, lastDay));
      }
      expiryIso = dt.toISOString().slice(0, 10);
    }
  }

  const unitLabel = { HARI: 'Hari', BULAN: 'Bulan', TAHUN: 'Tahun' }[satuan] || satuan;
  const label = expiryIso ? `${numVal} ${unitLabel} (s.d. ${formatDateShortId(expiryIso)})` : `${numVal} ${unitLabel}`;
  return { expiryIso, label };
};

export const parseWarrantyFromSpk = (spk) => {
  if (spk?.garansiSatuan) {
    return {
      nilai: spk.garansiSatuan === 'TANPA_GARANSI' ? '' : String(spk.garansiNilai || ''),
      satuan: spk.garansiSatuan
    };
  }
  const legacy = String(spk?.masaGaransi || '').trim();
  if (!legacy) return { nilai: '', satuan: '' };
  if (/tanpa\s+garansi/i.test(legacy)) return { nilai: '', satuan: 'TANPA_GARANSI' };
  const match = legacy.match(/(\d+)\s*(hari|bulan|tahun)/i);
  if (match) {
    return { nilai: match[1], satuan: match[2].toUpperCase() };
  }
  return { nilai: '', satuan: '' };
};

export const isSpkWaitingNota = (spk) => (
  spk?.status === 'SELESAI' && !(spk?.nota_url && String(spk.nota_url).trim())
);

export const getSpkNotaAuditState = (spk) => {
  if (!spk) return { key: 'NONE', label: '', badgeClass: '' };
  if (spk.status === 'ARSIP' && spk.override_tanpa_nota) {
    return {
      key: 'OVERRIDE_TANPA_NOTA',
      label: 'ARSIP — Override Tanpa Nota',
      badgeClass: 'bg-red-100 text-red-800 border-red-300'
    };
  }
  if (isSpkWaitingNota(spk)) {
    return {
      key: 'MENUNGGU_NOTA',
      label: 'Selesai (Menunggu Nota)',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300'
    };
  }
  if (spk.status === 'SELESAI') {
    return {
      key: 'SIAP_ARSIP',
      label: 'Selesai (Siap Arsip)',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300'
    };
  }
  return { key: 'NONE', label: '', badgeClass: '' };
};

/** Parses flexible Indonesian/ISO dates and rejects malformed years like "22 april 206". */
const parseFlexibleDateCell = (raw) => {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { iso: '', error: null };

  const currentMaxYear = new Date().getFullYear() + 1;
  const checkParts = (y, m, d) => {
    if (!Number.isInteger(y) || y < 2000 || y > currentMaxYear) {
      return { iso: '', error: `Tahun tidak valid pada tanggal "${trimmed}" (gunakan format YYYY-MM-DD, misal 2026-04-22).` };
    }
    if (m < 1 || m > 12 || d < 1 || d > 31) {
      return { iso: '', error: `Tanggal tidak valid: "${trimmed}".` };
    }
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) {
      return { iso: '', error: `Tanggal kalender tidak valid: "${trimmed}".` };
    }
    return {
      iso: `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      error: null
    };
  };

  let m = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) return checkParts(Number(m[1]), Number(m[2]), Number(m[3]));

  m = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (m) return checkParts(Number(m[3]), Number(m[2]), Number(m[1]));

  m = trimmed.match(/^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{2,4})$/);
  if (m) {
    const monthNum = INDONESIAN_MONTHS[m[2].toLowerCase()];
    if (!monthNum) {
      return { iso: '', error: `Nama bulan tidak dikenali pada "${trimmed}".` };
    }
    return checkParts(Number(m[3]), monthNum, Number(m[1]));
  }

  return { iso: '', error: `Format tanggal tidak dikenali: "${trimmed}" (gunakan YYYY-MM-DD).` };
};

const parseRupiahCell = (raw) => {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { value: null, error: null, normalizedMixed: false };
  // Strip currency prefix & whitespace
  let cleaned = trimmed.replace(/^rp\.?\s*/i, '').replace(/\s+/g, '');
  let normalizedMixed = false;

  // Handle mixed OCR thousand separators such as "1,470.000" or "251,407.416"
  if (/^\d{1,3}([.,]\d{3})+$/.test(cleaned)) {
    const hasDot = cleaned.includes('.');
    const hasComma = cleaned.includes(',');
    if (hasDot && hasComma) normalizedMixed = true;
    cleaned = cleaned.replace(/[.,]/g, '');
  } else {
    cleaned = cleaned.replace(/[.,](?=\d{3}(?:\D|$))/g, '');
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) {
    return { value: null, error: `Nilai rupiah tidak valid: "${trimmed}".`, normalizedMixed: false };
  }
  return { value: Math.round(num), error: null, normalizedMixed };
};

const parseCsvLine = (line, delimiter = ',') => {
  const cells = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
};

/**
 * Dry-run CSV parser for bulk item import with error reporting and non-blocking chronology soft warnings.
 */
export const parseItemsCsvDryRun = (
  csvText,
  { tarifJasaPersen = 10, tanggalMasukBengkel = '', tanggalSelesaiBengkel = '' } = {}
) => {
  const cleanText = String(csvText || '').replace(/^\uFEFF/, '').trim();
  if (!cleanText) {
    return { rows: [], errors: ['File CSV kosong.'], warnings: [], summary: computeFrontendBillingSummary([], tarifJasaPersen) };
  }

  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) {
    return {
      rows: [],
      errors: ['CSV harus berisi minimal 1 baris header dan 1 baris data item.'],
      warnings: [],
      summary: computeFrontendBillingSummary([], tarifJasaPersen)
    };
  }

  const headerLine = lines[0];
  const delimiter = (headerLine.split(';').length > headerLine.split(',').length) ? ';' : ',';
  const headers = parseCsvLine(headerLine, delimiter).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));

  const findCol = (aliases) => headers.findIndex((h) => aliases.some((a) => h.includes(a)));
  const idxTanggal = findCol(['tanggalbeli', 'tglbeli', 'tanggal', 'tgl']);
  const idxItem = findCol(['keterangan', 'jenispekerjaan', 'item', 'namapart', 'pekerjaan', 'uraian']);
  const idxQty = findCol(['qty', 'kuantitas', 'jumlahitem', 'vol']);
  const idxSatuan = findCol(['satuan', 'unit']);
  const idxSparepart = findCol(['sparepart', 'biayasparepart', 'hargasparepart', 'harga']);
  const idxJasa = findCol(['jasa', 'jasaservice', 'biayajasa']);
  const idxAlasanJasa = findCol(['alasanjasa', 'catatanjasa', 'justifikasi']);

  if (idxItem === -1) {
    return {
      rows: [],
      errors: ['Kolom wajib "Keterangan / Item" tidak ditemukan pada header CSV. Gunakan Template CSV resmi.'],
      warnings: [],
      summary: computeFrontendBillingSummary([], tarifJasaPersen)
    };
  }

  const validRows = [];
  const errors = [];
  const warnings = [];

  for (let i = 1; i < lines.length; i++) {
    const lineNum = i + 1;
    const cells = parseCsvLine(lines[i], delimiter);
    if (cells.every((c) => c === '')) continue;

    const rawItemName = (cells[idxItem] || '').trim();
    if (!rawItemName) {
      errors.push(`Baris ${lineNum}: Keterangan / Nama Item wajib diisi.`);
      continue;
    }
    const { normalized: itemName, hadHomoglyph } = normalizeOcrHomoglyphs(rawItemName);
    if (hadHomoglyph) {
      warnings.push(`Baris ${lineNum} (${itemName}): Terdeteksi karakter non-Latin/OCR (misal huruf Yunani ΧΑΑ) — otomatis dinormalisasi ke Latin.`);
    }

    const rawDate = idxTanggal >= 0 ? (cells[idxTanggal] || '') : '';
    const dateRes = parseFlexibleDateCell(rawDate);
    if (dateRes.error) {
      errors.push(`Baris ${lineNum} (${itemName}): ${dateRes.error}`);
      continue;
    }

    const rawSp = idxSparepart >= 0 ? (cells[idxSparepart] || '') : '';
    const spRes = parseRupiahCell(rawSp);
    if (spRes.error) {
      errors.push(`Baris ${lineNum} (${itemName}): ${spRes.error}`);
      continue;
    }
    if (spRes.normalizedMixed) {
      warnings.push(`Baris ${lineNum} (${itemName}): Format pemisah ribuan campuran "${rawSp}" dinormalisasi menjadi Rp ${spRes.value.toLocaleString('id-ID')} — mohon periksa kembali.`);
    }

    const rawJs = idxJasa >= 0 ? (cells[idxJasa] || '') : '';
    const jsRes = parseRupiahCell(rawJs);
    if (jsRes.error) {
      errors.push(`Baris ${lineNum} (${itemName}): ${jsRes.error}`);
      continue;
    }
    if (jsRes.normalizedMixed) {
      warnings.push(`Baris ${lineNum} (${itemName}): Format jasa campuran "${rawJs}" dinormalisasi menjadi Rp ${jsRes.value.toLocaleString('id-ID')} — mohon periksa kembali.`);
    }

    const biayaSparepart = spRes.value ?? 0;
    const expectedJasa = computeAutoJasa(biayaSparepart, tarifJasaPersen);
    let jasaService = expectedJasa;
    let jasaManual = false;

    if (jsRes.value !== null) {
      jasaService = jsRes.value;
      if (jasaService !== expectedJasa) {
        jasaManual = true;
        warnings.push(`Baris ${lineNum} (${itemName}): Jasa Service Rp ${jasaService.toLocaleString('id-ID')} berbeda dari tarif ${tarifJasaPersen}% (otomatis ditandai Manual).`);
      }
    }

    if (dateRes.iso) {
      const beforeMasuk = tanggalMasukBengkel && ISO_DATE_RE.test(tanggalMasukBengkel) && dateRes.iso < tanggalMasukBengkel;
      const afterSelesai = tanggalSelesaiBengkel && ISO_DATE_RE.test(tanggalSelesaiBengkel) && dateRes.iso > tanggalSelesaiBengkel;
      if (beforeMasuk || afterSelesai) {
        warnings.push(
          `Baris ${lineNum} (${itemName}): Tanggal Beli ${dateRes.iso} berada di luar rentang Masuk–Selesai (${tanggalMasukBengkel || '?'} s.d. ${tanggalSelesaiBengkel || '?'}) — tetap diizinkan (soft warning).`
        );
      }
    }

    validRows.push({
      tanggalBeli: dateRes.iso || tanggalMasukBengkel || '',
      jenisPekerjaan: itemName.slice(0, 250),
      kuantitas: idxQty >= 0 ? String(cells[idxQty] || '').trim().slice(0, 30) : '',
      satuan: idxSatuan >= 0 ? String(cells[idxSatuan] || '').trim().slice(0, 50) : '',
      biayaSparepart: String(biayaSparepart),
      jasaService: String(jasaService),
      jasaManual,
      catatanJasaManual: idxAlasanJasa >= 0 ? String(cells[idxAlasanJasa] || '').trim().slice(0, 200) : ''
    });
  }

  if (validRows.length > 100) {
    warnings.push(`Total ${validRows.length} baris melebihi batas 100 item per SPK; hanya 100 baris pertama yang akan dimuat.`);
  }

  const cappedRows = validRows.slice(0, 100);
  return {
    rows: cappedRows,
    errors,
    warnings,
    summary: computeFrontendBillingSummary(cappedRows, tarifJasaPersen)
  };
};

export const generateItemsCsvTemplate = () => {
  const header = 'Tanggal Beli,Keterangan / Item,Qty,Satuan,Biaya Sparepart (Rp),Jasa Service (Rp)';
  const sample1 = '2026-08-14,Busi Vios,4,pcs,196000,';
  const sample2 = '2026-08-15,Ban Luar 195/65 R15,3,pcs,4620823,';
  const sample3 = '2026-08-16,Spooring & Balancing,1,paket,0,250000';
  return '\uFEFF' + [header, sample1, sample2, sample3].join('\r\n');
};

const safeCsvCell = (val) => {
  const str = String(val ?? '');
  const guarded = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${guarded.replace(/"/g, '""')}"`;
};

export const exportSpkItemsToCsv = (spk) => {
  const rows = parseSpkJsonArray(spk?.tabelPekerjaan);
  const billing = extractSpkBillingTotals(spk);
  const headers = [
    'No', 'Nomor SPK', 'No. Polisi', 'Bengkel', 'Tanggal Beli',
    'Keterangan / Item Pekerjaan', 'Qty', 'Satuan',
    'Harga Satuan Indikatif (Rp)', 'Biaya Sparepart (Rp)',
    `Jasa Service (${billing.tarifJasaPersen}%) (Rp)`, 'Status Jasa', 'Catatan Jasa Manual', 'Jumlah (Rp)'
  ];

  const dataLines = rows.map((row, idx) => {
    const sp = Number(row.biayaSparepart) || 0;
    const js = Number(row.jasaService) || 0;
    const unitInd = computeIndicativeUnitPrice(sp, row.kuantitas);
    return [
      idx + 1,
      spk?.nomorSPK || '-',
      spk?.vehicle?.nomor_polisi || '-',
      spk?.vendor?.nama_bengkel || '-',
      row.tanggalBeli || '',
      row.jenisPekerjaan || '',
      row.kuantitas || '',
      row.satuan || '',
      unitInd !== null ? unitInd : '',
      sp,
      js,
      row.jasaManual ? 'Manual' : `Otomatis (${billing.tarifJasaPersen}%)`,
      row.jasaManual ? (row.catatanJasaManual || '') : '',
      sp + js
    ].map(safeCsvCell).join(',');
  });

  const totalLine = [
    '', '', '', '', '', 'GRAND TOTAL', '', '', '',
    billing.subtotalSparepart,
    billing.subtotalJasa,
    billing.jumlahItemJasaManual > 0 ? `${billing.jumlahItemJasaManual} item Manual` : 'Otomatis',
    '',
    billing.grandTotal
  ].map(safeCsvCell).join(',');

  return '\uFEFF' + [headers.map(safeCsvCell).join(','), ...dataLines, totalLine].join('\r\n');
};
