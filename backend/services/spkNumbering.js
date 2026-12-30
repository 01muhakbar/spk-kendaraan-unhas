const { z } = require('zod');
const SPK = require('../models/SPK');
const SystemSetting = require('../models/SystemSetting');
const sequelize = require('../config/database');

const NUMBERING_SETTING_KEYS = [
  'SPK_AUTO_RESET_TAHUNAN',
  'SPK_PADDING_DIGITS',
  'SPK_STARTING_NUMBER',
  'SPK_KODE_FORMAT'
];

const DEFAULT_SPK_NUMBERING_CONFIG = {
  autoResetTahunan: true,
  paddingDigits: 3,
  startingNumber: 1,
  kodeFormat: 'RT/P-Kend'
};

const spkNumberingConfigSchema = z.object({
  autoResetTahunan: z.boolean({
    required_error: 'Status Auto-Reset Tahunan wajib dipilih.',
    invalid_type_error: 'Status Auto-Reset Tahunan harus bernilai boolean.'
  }),
  paddingDigits: z.coerce
    .number()
    .int('Digit padding harus berupa angka bulat.')
    .refine((v) => v === 3 || v === 4, 'Digit padding hanya mendukung 3 digit (001) atau 4 digit (0001).'),
  startingNumber: z.coerce
    .number()
    .int('Nomor awal harus berupa angka bulat.')
    .min(1, 'Nomor awal minimal 1.')
    .max(999999, 'Nomor awal maksimal 999999.'),
  kodeFormat: z
    .string()
    .trim()
    .min(2, 'Kode format SPK minimal 2 karakter.')
    .max(40, 'Kode format SPK maksimal 40 karakter.')
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9/_.-]*[A-Za-z0-9]$/,
      'Kode format hanya boleh berisi huruf, angka, garis miring (/), titik (.), strip (-), atau underscore (_), tanpa spasi.'
    )
    .refine((v) => !v.includes('//'), 'Kode format tidak boleh mengandung garis miring ganda (//).')
});

const getWitaYear = () => new Date(Date.now() + 8 * 60 * 60 * 1000).getUTCFullYear();

const resolveSpkYear = ({ tanggalLaporan = null, tahun = null } = {}) => {
  if (typeof tanggalLaporan === 'string') {
    const match = tanggalLaporan.trim().match(/^(\d{4})-\d{2}-\d{2}/);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (Number.isInteger(parsed) && parsed >= 2000 && parsed <= 2100) {
        return parsed;
      }
    }
  }
  if (tahun !== undefined && tahun !== null && tahun !== '') {
    const parsedYear = Number(tahun);
    if (Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100) {
      return parsedYear;
    }
  }
  return getWitaYear();
};

const parseConfigRows = (rows = []) => {
  const map = new Map();
  if (Array.isArray(rows)) {
    for (const row of rows) {
      if (row?.setting_key) {
        map.set(row.setting_key, row.setting_value);
      }
    }
  }

  const rawReset = map.get('SPK_AUTO_RESET_TAHUNAN');
  const autoResetTahunan =
    rawReset === undefined || rawReset === null
      ? DEFAULT_SPK_NUMBERING_CONFIG.autoResetTahunan
      : String(rawReset).trim().toLowerCase() !== 'false';

  const rawPadding = Number(map.get('SPK_PADDING_DIGITS'));
  const paddingDigits = rawPadding === 4 ? 4 : 3;

  const rawStart = parseInt(map.get('SPK_STARTING_NUMBER'), 10);
  const startingNumber = Number.isInteger(rawStart) && rawStart >= 1 && rawStart <= 999999
    ? rawStart
    : DEFAULT_SPK_NUMBERING_CONFIG.startingNumber;

  const rawKode = typeof map.get('SPK_KODE_FORMAT') === 'string'
    ? map.get('SPK_KODE_FORMAT').trim()
    : '';
  const kodeFormat = rawKode && /^[A-Za-z0-9][A-Za-z0-9/_.-]*[A-Za-z0-9]$/.test(rawKode) && !rawKode.includes('//')
    ? rawKode
    : DEFAULT_SPK_NUMBERING_CONFIG.kodeFormat;

  return {
    autoResetTahunan,
    paddingDigits,
    startingNumber,
    kodeFormat
  };
};

const getSpkNumberingConfig = async (transaction = null) => {
  try {
    const options = { where: { setting_key: NUMBERING_SETTING_KEYS } };
    if (transaction) options.transaction = transaction;
    const rows = await SystemSetting.findAll(options);
    return parseConfigRows(rows);
  } catch {
    return { ...DEFAULT_SPK_NUMBERING_CONFIG };
  }
};

const acquireNumberingLock = async (transaction) => {
  if (!transaction || !transaction.LOCK?.UPDATE) return;
  try {
    await SystemSetting.findOne({
      where: { setting_key: 'SPK_AUTO_RESET_TAHUNAN' },
      transaction,
      lock: transaction.LOCK.UPDATE
    });
  } catch {
    // Tetap lanjut jika DB mock pada unit test tidak mengimplementasikan SystemSetting.findOne
  }
};

const formatSpkNumber = ({ nomorUrut, tahun, paddingDigits = 3, kodeFormat = 'RT/P-Kend' }) => {
  const safeDigits = paddingDigits === 4 ? 4 : 3;
  const paddedUrut = String(nomorUrut).padStart(safeDigits, '0');
  const safeKode = String(kodeFormat || 'RT/P-Kend').trim().replace(/^\/+|\/+$/g, '') || 'RT/P-Kend';
  return {
    paddedUrut,
    nomorSPK: `${paddedUrut}/${safeKode}/${tahun}`
  };
};

/**
 * Hitung nomor urut SPK berikutnya berdasarkan Tahun dari Tanggal Laporan (bukan jam server)
 * dan konfigurasi penomoran di system_settings.
 * Menggunakan paranoid: false agar nomor SPK yang pernah di-soft-delete (void) tidak pernah dipakai ulang.
 */
const allocateSPKNumber = async (
  transaction = null,
  {
    tanggalLaporan = null,
    tahun = null,
    isManualEdit = false,
    nomorUrutInput = null,
    configOverride = null
  } = {}
) => {
  const config = configOverride || await getSpkNumberingConfig(transaction);
  if (transaction) {
    await acquireNumberingLock(transaction);
  }

  const resolvedTahun = resolveSpkYear({ tanggalLaporan, tahun });
  let finalNomorUrut;

  if (isManualEdit && nomorUrutInput) {
    finalNomorUrut = parseInt(nomorUrutInput, 10);
    if (!Number.isInteger(finalNomorUrut) || finalNomorUrut < 1) {
      throw new Error('Nomor urut SPK manual tidak valid.');
    }
  } else {
    const queryOptions = {
      attributes: [[sequelize.fn('MAX', sequelize.col('nomorUrut')), 'max_nomor']],
      where: config.autoResetTahunan ? { tahun: resolvedTahun } : {},
      paranoid: false
    };
    if (transaction) {
      queryOptions.transaction = transaction;
      if (transaction.LOCK?.UPDATE) {
        queryOptions.lock = transaction.LOCK.UPDATE;
      }
    }
    const maxSpk = await SPK.findOne(queryOptions);
    const maxNumber = Number(maxSpk?.getDataValue?.('max_nomor') ?? maxSpk?.max_nomor ?? 0) || 0;
    finalNomorUrut = Math.max(maxNumber + 1, config.startingNumber);
  }

  const { paddedUrut, nomorSPK } = formatSpkNumber({
    nomorUrut: finalNomorUrut,
    tahun: resolvedTahun,
    paddingDigits: config.paddingDigits,
    kodeFormat: config.kodeFormat
  });

  return {
    nomorSPK,
    nomorUrut: finalNomorUrut,
    paddedUrut,
    tahun: resolvedTahun,
    config
  };
};

const buildSpkNumberingPreviews = async (config) => {
  const currentYear = getWitaYear();
  const nextYear = currentYear + 1;
  const [currentPreview, nextPreview] = await Promise.all([
    allocateSPKNumber(null, { tahun: currentYear, configOverride: config }),
    allocateSPKNumber(null, { tahun: nextYear, configOverride: config })
  ]);

  return {
    currentYear: {
      tahun: currentYear,
      nomorUrut: currentPreview.nomorUrut,
      nomorSPK: currentPreview.nomorSPK
    },
    nextYear: {
      tahun: nextYear,
      nomorUrut: nextPreview.nomorUrut,
      nomorSPK: nextPreview.nomorSPK
    }
  };
};

module.exports = {
  NUMBERING_SETTING_KEYS,
  DEFAULT_SPK_NUMBERING_CONFIG,
  spkNumberingConfigSchema,
  getWitaYear,
  resolveSpkYear,
  getSpkNumberingConfig,
  formatSpkNumber,
  allocateSPKNumber,
  buildSpkNumberingPreviews
};
