const Vehicle = require('../models/Vehicle');
const SPK = require('../models/SPK');
const RiwayatLegalitas = require('../models/RiwayatLegalitas');
const User = require('../models/User');
const sequelize = require('../config/database');
const { DataTypes, Op } = require('sequelize');
const { z } = require('zod');
const { getClientIp, logAuditSafe } = require('../services/auditLogger');
const { broadcastVehicleEvent } = require('../services/vehicleEventsHub');

const normalizePlateDisplay = (value) => String(value || '').trim().replace(/\s+/g, ' ').toUpperCase();
const normalizePlateCompact = (value) => String(value || '').replace(/\s+/g, '').toUpperCase();
const toPlain = (record) => (record && typeof record.toJSON === 'function' ? record.toJSON() : record);

const VALID_JENIS_BBM = new Set(['BENSIN', 'SOLAR', 'HYBRID', 'LISTRIK_EV']);
const VALID_STATUS_OPERASIONAL = new Set(['AKTIF', 'RUSAK_BERAT', 'USUL_PENGHAPUSAN', 'NONAKTIF']);

let ensureColumnsPromise = null;
const ensureVehicleAssetColumns = async () => {
  if (ensureColumnsPromise) return ensureColumnsPromise;
  ensureColumnsPromise = (async () => {
    try {
      const qi = sequelize.getQueryInterface();
      const cols = await qi.describeTable('master_vehicles');
      const addIfMissing = async (colName, def) => {
        if (!Object.hasOwn(cols, colName)) {
          await qi.addColumn('master_vehicles', colName, def);
        }
      };
      await addIfMissing('unit_kerja', { type: DataTypes.STRING(120), allowNull: true });
      await addIfMissing('kode_aset', { type: DataTypes.STRING(60), allowNull: true });
      await addIfMissing('tahun_pembuatan', { type: DataTypes.INTEGER, allowNull: true });
      await addIfMissing('jenis_bbm', { type: DataTypes.ENUM('BENSIN', 'SOLAR', 'HYBRID', 'LISTRIK_EV'), allowNull: true });
      await addIfMissing('status_operasional', {
        type: DataTypes.ENUM('AKTIF', 'RUSAK_BERAT', 'USUL_PENGHAPUSAN', 'NONAKTIF'),
        allowNull: false,
        defaultValue: 'AKTIF'
      });
    } catch {
      // Abaikan secara aman pada unit test mock tanpa koneksi MySQL aktif
    }
  })();
  return ensureColumnsPromise;
};

const getWitaTodayDateOnly = () => new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);

const recomputeStatusLegalitas = (tglPajak, tglStnk) => {
  const dates = [tglPajak, tglStnk]
    .filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.trim()))
    .map((d) => d.trim())
    .sort();
  if (dates.length === 0) return 'AKTIF';

  const earliestMs = Date.parse(`${dates[0]}T00:00:00Z`);
  const todayMs = Date.parse(`${getWitaTodayDateOnly()}T00:00:00Z`);
  const diffDays = Math.floor((earliestMs - todayMs) / (24 * 60 * 60 * 1000));
  if (diffDays < 0) return 'EXPIRED';
  if (diffDays <= 30) return 'WARNING';
  return 'AKTIF';
};

const normalizeJenisBbm = (raw) => {
  if (raw === undefined || raw === null) return { value: null };
  const text = String(raw).trim().toUpperCase().replace(/[\s/-]+/g, '_');
  if (!text) return { value: null };
  if (VALID_JENIS_BBM.has(text)) return { value: text };
  if (text.includes('LISTRIK') || text === 'EV') return { value: 'LISTRIK_EV' };
  if (text.includes('BENSIN') || text.includes('PERTALITE') || text.includes('PERTAMAX')) return { value: 'BENSIN' };
  if (text.includes('SOLAR') || text.includes('DEX') || text.includes('DIESEL')) return { value: 'SOLAR' };
  if (text.includes('HYBRID')) return { value: 'HYBRID' };
  return { error: 'Jenis BBM harus bernilai BENSIN, SOLAR, HYBRID, atau LISTRIK_EV.' };
};

const normalizeStatusOperasional = (raw, { defaultToAktif = false } = {}) => {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { value: defaultToAktif ? 'AKTIF' : undefined };
  }
  const text = String(raw).trim().toUpperCase().replace(/[\s/-]+/g, '_');
  if (VALID_STATUS_OPERASIONAL.has(text)) return { value: text };
  if (text.includes('RUSAK')) return { value: 'RUSAK_BERAT' };
  if (text.includes('HAPUS') || text.includes('LELANG')) return { value: 'USUL_PENGHAPUSAN' };
  if (text.includes('NON')) return { value: 'NONAKTIF' };
  if (text.includes('AKTIF')) return { value: 'AKTIF' };
  return { error: 'Status Operasional harus bernilai AKTIF, RUSAK_BERAT, USUL_PENGHAPUSAN, atau NONAKTIF.' };
};

const parseOptionalNonNegativeInt = (rawValue, fieldLabel) => {
  if (rawValue === undefined || rawValue === null) return { value: null };
  const text = String(rawValue).trim();
  if (text === '') return { value: null };
  // Dukung format export lama seperti "1998 cc" maupun angka murni "1998"
  const stripped = text.replace(/\s*cc$/i, '').trim();
  if (!/^\d+$/.test(stripped)) {
    return { error: `${fieldLabel} harus berupa angka bulat positif.` };
  }
  const num = parseInt(stripped, 10);
  if (!Number.isSafeInteger(num) || num < 0) {
    return { error: `${fieldLabel} harus berupa angka bulat positif.` };
  }
  return { value: num };
};

const resolveUniqueConstraintError = (error) => {
  const paths = (error?.errors || []).map((e) => String(e.path || '').toLowerCase());
  const msg = String(error?.message || '').toLowerCase();
  if (paths.includes('no_rangka') || msg.includes('no_rangka')) {
    return 'Gagal menyimpan: Nomor Rangka sudah terdaftar pada kendaraan lain.';
  }
  if (paths.includes('no_mesin') || msg.includes('no_mesin')) {
    return 'Gagal menyimpan: Nomor Mesin sudah terdaftar pada kendaraan lain.';
  }
  return 'Gagal menyimpan: Nomor Rangka/Mesin sudah terdaftar pada kendaraan lain.';
};

// Helper to sanitize & validate payload
const sanitizeVehiclePayload = (body, { isCreate = false } = {}) => {
  const {
    nomor_polisi,
    merek_type,
    jenis_kendaraan,
    nama_sopir,
    unit_kerja,
    kode_aset,
    tahun_pembuatan,
    jenis_bbm,
    status_operasional,
    model,
    warna,
    isi_silinder,
    jumlah_roda,
    no_rangka,
    no_mesin,
    tgl_jatuh_tempo_pajak,
    tgl_jatuh_tempo_stnk,
    status_legalitas
  } = body || {};

  const ccParsed = parseOptionalNonNegativeInt(isi_silinder, 'Isi Silinder');
  if (ccParsed.error) {
    return { error: ccParsed.error };
  }

  let parsedTahun = null;
  if (tahun_pembuatan !== undefined && tahun_pembuatan !== null && String(tahun_pembuatan).trim() !== '') {
    const tParsed = parseOptionalNonNegativeInt(tahun_pembuatan, 'Tahun Pembuatan');
    const maxAllowedYear = new Date(Date.now() + 8 * 60 * 60 * 1000).getUTCFullYear() + 1;
    if (tParsed.error || tParsed.value < 1970 || tParsed.value > maxAllowedYear) {
      return { error: `Tahun Pembuatan harus berupa tahun 4 digit antara 1970 sampai ${maxAllowedYear}.` };
    }
    parsedTahun = tParsed.value;
  }

  const bbmParsed = normalizeJenisBbm(jenis_bbm);
  if (bbmParsed.error) {
    return { error: bbmParsed.error };
  }

  const statusOpParsed = normalizeStatusOperasional(status_operasional, { defaultToAktif: isCreate });
  if (statusOpParsed.error) {
    return { error: statusOpParsed.error };
  }

  const sanitized = {
    nomor_polisi: nomor_polisi ? normalizePlateDisplay(nomor_polisi) : '',
    merek_type: merek_type ? String(merek_type).trim() : '',
    jenis_kendaraan: jenis_kendaraan ? String(jenis_kendaraan).trim() : '',
    nama_sopir: nama_sopir && String(nama_sopir).trim() !== '' ? String(nama_sopir).trim() : null,
    model: model && String(model).trim() !== '' ? String(model).trim() : null,
    warna: warna && String(warna).trim() !== '' ? String(warna).trim() : null,
    isi_silinder: ccParsed.value,
    // Nomor Rangka & Nomor Mesin harus uppercase dan jika kosong disimpan sebagai null agar tidak melanggar unique constraint
    no_rangka: no_rangka && String(no_rangka).trim() !== '' ? String(no_rangka).trim().toUpperCase() : null,
    no_mesin: no_mesin && String(no_mesin).trim() !== '' ? String(no_mesin).trim().toUpperCase() : null
  };

  if (unit_kerja !== undefined) {
    const cleanUnit = unit_kerja && String(unit_kerja).trim() !== '' ? String(unit_kerja).trim().slice(0, 120) : null;
    sanitized.unit_kerja = cleanUnit;
  }
  if (kode_aset !== undefined) {
    const cleanKode = kode_aset && String(kode_aset).trim() !== '' ? String(kode_aset).trim().replace(/\s+/g, ' ').toUpperCase().slice(0, 60) : null;
    sanitized.kode_aset = cleanKode;
  }
  if (tahun_pembuatan !== undefined) {
    sanitized.tahun_pembuatan = parsedTahun;
  }
  if (jenis_bbm !== undefined) {
    sanitized.jenis_bbm = bbmParsed.value;
  }
  if (statusOpParsed.value !== undefined) {
    sanitized.status_operasional = statusOpParsed.value;
  }

  if (jumlah_roda !== undefined && jumlah_roda !== null && String(jumlah_roda).trim() !== '') {
    const rodaParsed = parseOptionalNonNegativeInt(jumlah_roda, 'Jumlah Roda');
    if (rodaParsed.error || rodaParsed.value < 2 || rodaParsed.value > 24) {
      return { error: 'Jumlah Roda harus berupa angka bulat antara 2 sampai 24.' };
    }
    sanitized.jumlah_roda = rodaParsed.value;
  }

  const validateOptionalDate = (val, label) => {
    if (val === undefined) return { provided: false };
    if (val === null || String(val).trim() === '') return { provided: true, value: null };
    const clean = String(val).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
      return { error: `Format ${label} harus YYYY-MM-DD.` };
    }
    return { provided: true, value: clean };
  };

  const pajakDate = validateOptionalDate(tgl_jatuh_tempo_pajak, 'Tanggal Jatuh Tempo Pajak');
  if (pajakDate.error) return { error: pajakDate.error };
  const stnkDate = validateOptionalDate(tgl_jatuh_tempo_stnk, 'Tanggal Berlaku STNK');
  if (stnkDate.error) return { error: stnkDate.error };

  if (pajakDate.provided) sanitized.tgl_jatuh_tempo_pajak = pajakDate.value;
  if (stnkDate.provided) sanitized.tgl_jatuh_tempo_stnk = stnkDate.value;

  if (pajakDate.provided || stnkDate.provided) {
    sanitized.status_legalitas = recomputeStatusLegalitas(
      pajakDate.provided ? pajakDate.value : null,
      stnkDate.provided ? stnkDate.value : null
    );
  } else if (status_legalitas !== undefined) {
    sanitized.status_legalitas = status_legalitas || 'AKTIF';
  }

  return { payload: sanitized };
};

const findDuplicateKodeAset = async (rawKode, excludeId = null) => {
  const target = rawKode ? String(rawKode).trim().replace(/\s+/g, ' ').toUpperCase() : '';
  if (!target) return null;
  const rows = await Vehicle.findAll({ attributes: ['id', 'kode_aset', 'nomor_polisi'] });
  if (!Array.isArray(rows)) return null;
  return rows.find((row) => {
    if (excludeId && String(row.id) === String(excludeId)) return false;
    const rowKode = row.kode_aset ? String(row.kode_aset).trim().replace(/\s+/g, ' ').toUpperCase() : '';
    return rowKode && rowKode === target;
  }) || null;
};

const findDuplicatePlateVehicle = async (rawPlate, excludeId = null) => {
  const targetCompact = normalizePlateCompact(rawPlate);
  if (!targetCompact) return null;
  const rows = await Vehicle.findAll({ attributes: ['id', 'nomor_polisi'] });
  if (!Array.isArray(rows)) return null;
  return rows.find((row) => {
    if (excludeId && String(row.id) === String(excludeId)) return false;
    return normalizePlateCompact(row.nomor_polisi) === targetCompact;
  }) || null;
};

// GET all vehicles with expanded global search & optional operationalOnly filter
const getVehicles = async (req, res) => {
  try {
    await ensureVehicleAssetColumns();
    const { search, operationalOnly } = req.query;
    let whereClause = {};

    if (search && String(search).trim() !== '') {
      const q = String(search).trim();
      whereClause = {
        [Op.or]: [
          { nomor_polisi: { [Op.like]: `%${q}%` } },
          { merek_type: { [Op.like]: `%${q}%` } },
          { jenis_kendaraan: { [Op.like]: `%${q}%` } },
          { nama_sopir: { [Op.like]: `%${q}%` } },
          { unit_kerja: { [Op.like]: `%${q}%` } },
          { kode_aset: { [Op.like]: `%${q}%` } },
          { model: { [Op.like]: `%${q}%` } },
          { warna: { [Op.like]: `%${q}%` } },
          { no_rangka: { [Op.like]: `%${q}%` } },
          { no_mesin: { [Op.like]: `%${q}%` } }
        ]
      };
    }

    if (req.user?.role === 'CLIENT') {
      if (!req.user.kendaraan_id) {
        return res.json([]);
      }
      whereClause = Object.keys(whereClause).length > 0
        ? { [Op.and]: [{ id: req.user.kendaraan_id }, whereClause] }
        : { id: req.user.kendaraan_id };
    }

    let vehicles = await Vehicle.findAll({ where: whereClause });
    if (String(operationalOnly || '').toLowerCase() === 'true') {
      vehicles = vehicles.filter((v) => !v.status_operasional || v.status_operasional === 'AKTIF');
    }

    // Sorting deterministik di level server (Numerik Plat Nomor, lalu alfabetis sebagai tie-breaker)
    const sortedVehicles = [...vehicles].sort((a, b) => {
      const numA = parseInt((a.nomor_polisi || '').match(/\d+/)?.[0] || 0, 10);
      const numB = parseInt((b.nomor_polisi || '').match(/\d+/)?.[0] || 0, 10);
      if (numA !== numB) return numA - numB;
      return String(a.nomor_polisi || '').localeCompare(String(b.nomor_polisi || ''), 'id');
    });

    res.json(sortedVehicles);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// POST create vehicle
const createVehicle = async (req, res) => {
  try {
    await ensureVehicleAssetColumns();
    const { payload, error: sanitizeError } = sanitizeVehiclePayload(req.body, { isCreate: true });
    if (sanitizeError) {
      return res.status(400).json({ error: sanitizeError });
    }

    if (!payload.nomor_polisi) {
      return res.status(400).json({ error: 'Nomor Polisi wajib diisi' });
    }
    if (!payload.merek_type) {
      return res.status(400).json({ error: 'Merek / Type wajib diisi' });
    }
    if (!payload.jenis_kendaraan) {
      return res.status(400).json({ error: 'Jenis Kendaraan wajib diisi' });
    }

    const dupPlate = await findDuplicatePlateVehicle(payload.nomor_polisi);
    if (dupPlate) {
      return res.status(409).json({
        error: `Nomor Polisi "${dupPlate.nomor_polisi}" sudah terdaftar di Master Kendaraan.`
      });
    }

    if (payload.kode_aset) {
      const dupKode = await findDuplicateKodeAset(payload.kode_aset);
      if (dupKode) {
        return res.status(409).json({
          error: `Kode Aset/BMN "${dupKode.kode_aset}" sudah digunakan oleh kendaraan ${dupKode.nomor_polisi}.`
        });
      }
    }

    const newVehicle = await Vehicle.create(payload);
    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'CREATE_VEHICLE',
      entitas: 'VEHICLE',
      entitasId: newVehicle.id,
      detailPerubahan: { nomor_polisi: newVehicle.nomor_polisi, merek_type: newVehicle.merek_type },
      ipAddress: getClientIp(req)
    });

    broadcastVehicleEvent({
      type: 'VEHICLE_CREATED',
      vehicle: toPlain(newVehicle),
      actorName: req.user?.nama_lengkap || null
    });

    res.status(201).json(newVehicle);
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({
        error: resolveUniqueConstraintError(error)
      });
    }
    res.status(400).json({ error: error.message });
  }
};

// PUT update vehicle
const updateVehicle = async (req, res) => {
  try {
    await ensureVehicleAssetColumns();
    const vehicle = await Vehicle.findByPk(req.params.id);
    if (!vehicle) {
      return res.status(404).json({ error: 'Kendaraan tidak ditemukan.' });
    }

    const { payload, error: sanitizeError } = sanitizeVehiclePayload(req.body);
    if (sanitizeError) {
      return res.status(400).json({ error: sanitizeError });
    }

    if (!payload.nomor_polisi) {
      return res.status(400).json({ error: 'Nomor Polisi wajib diisi' });
    }
    if (!payload.merek_type) {
      return res.status(400).json({ error: 'Merek / Type wajib diisi' });
    }
    if (!payload.jenis_kendaraan) {
      return res.status(400).json({ error: 'Jenis Kendaraan wajib diisi' });
    }

    const dupPlate = await findDuplicatePlateVehicle(payload.nomor_polisi, req.params.id);
    if (dupPlate) {
      return res.status(409).json({
        error: `Nomor Polisi "${dupPlate.nomor_polisi}" sudah digunakan oleh kendaraan lain.`
      });
    }

    if (payload.kode_aset) {
      const dupKode = await findDuplicateKodeAset(payload.kode_aset, req.params.id);
      if (dupKode) {
        return res.status(409).json({
          error: `Kode Aset/BMN "${dupKode.kode_aset}" sudah digunakan oleh kendaraan ${dupKode.nomor_polisi}.`
        });
      }
    }

    // Jika salah satu tanggal jatuh tempo diubah, hitung ulang status_legalitas memakai gabungan tanggal lama + baru
    if (Object.hasOwn(payload, 'tgl_jatuh_tempo_pajak') || Object.hasOwn(payload, 'tgl_jatuh_tempo_stnk')) {
      const mergedPajak = Object.hasOwn(payload, 'tgl_jatuh_tempo_pajak')
        ? payload.tgl_jatuh_tempo_pajak
        : vehicle.tgl_jatuh_tempo_pajak;
      const mergedStnk = Object.hasOwn(payload, 'tgl_jatuh_tempo_stnk')
        ? payload.tgl_jatuh_tempo_stnk
        : vehicle.tgl_jatuh_tempo_stnk;
      payload.status_legalitas = recomputeStatusLegalitas(mergedPajak, mergedStnk);
    }

    await vehicle.update(payload);
    const updatedVehicle = await Vehicle.findByPk(req.params.id);
    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'UPDATE_VEHICLE',
      entitas: 'VEHICLE',
      entitasId: req.params.id,
      detailPerubahan: { nomor_polisi: payload.nomor_polisi, merek_type: payload.merek_type },
      ipAddress: getClientIp(req)
    });

    broadcastVehicleEvent({
      type: 'VEHICLE_UPDATED',
      vehicle: toPlain(updatedVehicle),
      actorName: req.user?.nama_lengkap || null
    });

    return res.json(updatedVehicle);
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({
        error: resolveUniqueConstraintError(error)
      });
    }
    res.status(400).json({ error: error.message });
  }
};

// DELETE vehicle — Dilindungi pengecekan relasi SPK, Riwayat Legalitas, & Akun Sopir agar tidak ada data historis yang hilang
const deleteVehicle = async (req, res) => {
  try {
    const vehicle = await Vehicle.findByPk(req.params.id);
    if (!vehicle) {
      return res.status(404).json({ error: 'Kendaraan tidak ditemukan.' });
    }

    const [spkCount, legalitasCount, userCount] = await Promise.all([
      typeof SPK.count === 'function' ? SPK.count({ where: { vehicleId: vehicle.id }, paranoid: false }) : 0,
      typeof RiwayatLegalitas.count === 'function' ? RiwayatLegalitas.count({ where: { vehicleId: vehicle.id } }) : 0,
      typeof User.count === 'function' ? User.count({ where: { kendaraan_id: vehicle.id } }) : 0
    ]);

    if (spkCount > 0 || legalitasCount > 0 || userCount > 0) {
      const reasons = [];
      if (spkCount > 0) reasons.push(`${spkCount} Riwayat SPK`);
      if (legalitasCount > 0) reasons.push(`${legalitasCount} Riwayat Legalitas`);
      if (userCount > 0) reasons.push(`${userCount} Akun Sopir`);
      return res.status(409).json({
        error: `Kendaraan ${vehicle.nomor_polisi} tidak dapat dihapus karena masih terhubung dengan ${reasons.join(', ')}.`,
        relations: { spkCount, legalitasCount, userCount }
      });
    }

    const deletedSnapshot = {
      id: vehicle.id,
      nomor_polisi: vehicle.nomor_polisi,
      merek_type: vehicle.merek_type
    };

    if (typeof vehicle.destroy === 'function') {
      await vehicle.destroy();
    } else {
      await Vehicle.destroy({ where: { id: vehicle.id } });
    }

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'DELETE_VEHICLE',
      entitas: 'VEHICLE',
      entitasId: deletedSnapshot.id,
      detailPerubahan: {
        nomor_polisi: deletedSnapshot.nomor_polisi,
        merek_type: deletedSnapshot.merek_type
      },
      ipAddress: getClientIp(req)
    });

    broadcastVehicleEvent({
      type: 'VEHICLE_DELETED',
      vehicleId: deletedSnapshot.id,
      actorName: req.user?.nama_lengkap || null
    });

    return res.status(204).send();
  } catch (error) {
    if (error.name === 'SequelizeForeignKeyConstraintError') {
      return res.status(409).json({
        error: 'Kendaraan tidak dapat dihapus karena masih terhubung dengan data SPK, Legalitas, atau Akun Sopir.'
      });
    }
    res.status(500).json({ error: error.message });
  }
};

// POST bulk import vehicles — Mode aman anti-overwrite & anti-duplikat (data kendaraan lama 100% utuh)
const bulkImportVehicles = async (req, res) => {
  try {
    await ensureVehicleAssetColumns();
    if (!Array.isArray(req.body) || req.body.length === 0) {
      return res.status(400).json({ error: 'Data impor tidak boleh kosong.' });
    }

    const existingRows = await Vehicle.findAll({
      attributes: ['id', 'nomor_polisi', 'no_rangka', 'no_mesin', 'kode_aset']
    });
    const existingPlateSet = new Set(
      (Array.isArray(existingRows) ? existingRows : [])
        .map((v) => normalizePlateCompact(v.nomor_polisi))
        .filter(Boolean)
    );
    const existingRangkaSet = new Set(
      (Array.isArray(existingRows) ? existingRows : [])
        .map((v) => (v.no_rangka ? String(v.no_rangka).trim().toUpperCase() : ''))
        .filter(Boolean)
    );
    const existingMesinSet = new Set(
      (Array.isArray(existingRows) ? existingRows : [])
        .map((v) => (v.no_mesin ? String(v.no_mesin).trim().toUpperCase() : ''))
        .filter(Boolean)
    );
    const existingKodeAsetSet = new Set(
      (Array.isArray(existingRows) ? existingRows : [])
        .map((v) => (v.kode_aset ? String(v.kode_aset).trim().replace(/\s+/g, ' ').toUpperCase() : ''))
        .filter(Boolean)
    );

    const rowsToInsert = [];
    const duplicateRows = [];
    const seenPlates = new Set();
    const seenRangka = new Set();
    const seenMesin = new Set();
    const seenKodeAset = new Set();

    for (let i = 0; i < req.body.length; i++) {
      const item = req.body[i] || {};
      const rowNumber = i + 1;
      const { payload, error: sanitizeError } = sanitizeVehiclePayload({
        nomor_polisi: item.Nomor_Polisi ?? item.nomor_polisi,
        merek_type: item.Merek_Type ?? item.merek_type,
        jenis_kendaraan: item.Jenis_Kendaraan ?? item.jenis_kendaraan,
        nama_sopir: item.Pengguna_Sopir ?? item.nama_sopir ?? item.pengguna,
        unit_kerja: item.Unit_Kerja ?? item.unit_kerja,
        kode_aset: item.Kode_Aset ?? item.kode_aset ?? item.Kode_BMN,
        tahun_pembuatan: item.Tahun_Pembuatan ?? item.tahun_pembuatan,
        jenis_bbm: item.Jenis_BBM ?? item.jenis_bbm,
        status_operasional: item.Status_Operasional ?? item.status_operasional,
        model: item.Model ?? item.model,
        warna: item.Warna ?? item.warna,
        isi_silinder: item.Isi_Silinder ?? item.isi_silinder,
        jumlah_roda: item.Jumlah_Roda ?? item.jumlah_roda ?? item.roda,
        no_rangka: item.No_Rangka ?? item.no_rangka,
        no_mesin: item.No_Mesin ?? item.no_mesin,
        tgl_jatuh_tempo_pajak: item.Tgl_Jatuh_Tempo_Pajak ?? item.tgl_jatuh_tempo_pajak,
        tgl_jatuh_tempo_stnk: item.Tgl_Jatuh_Tempo_STNK ?? item.tgl_jatuh_tempo_stnk
      }, { isCreate: true });

      if (sanitizeError) {
        return res.status(400).json({ error: `Baris ${rowNumber}: ${sanitizeError}` });
      }
      if (!payload.nomor_polisi) {
        return res.status(400).json({ error: `Validasi gagal pada baris ${rowNumber}: Nomor Polisi wajib diisi.` });
      }
      if (!payload.merek_type) {
        return res.status(400).json({ error: `Validasi gagal pada baris ${rowNumber} (${payload.nomor_polisi}): Merek / Type wajib diisi.` });
      }
      if (!payload.jenis_kendaraan) {
        return res.status(400).json({ error: `Validasi gagal pada baris ${rowNumber} (${payload.nomor_polisi}): Jenis Kendaraan wajib diisi.` });
      }

      const compactPlate = normalizePlateCompact(payload.nomor_polisi);
      if (existingPlateSet.has(compactPlate) || seenPlates.has(compactPlate)) {
        duplicateRows.push(`Baris ${rowNumber} (${payload.nomor_polisi}): Nomor Polisi sudah terdaftar — dilewati agar data lama tetap aman.`);
        continue;
      }
      if (payload.no_rangka && (existingRangkaSet.has(payload.no_rangka) || seenRangka.has(payload.no_rangka))) {
        duplicateRows.push(`Baris ${rowNumber} (${payload.nomor_polisi}): Nomor Rangka sudah terdaftar — dilewati.`);
        continue;
      }
      if (payload.no_mesin && (existingMesinSet.has(payload.no_mesin) || seenMesin.has(payload.no_mesin))) {
        duplicateRows.push(`Baris ${rowNumber} (${payload.nomor_polisi}): Nomor Mesin sudah terdaftar — dilewati.`);
        continue;
      }
      if (payload.kode_aset && (existingKodeAsetSet.has(payload.kode_aset) || seenKodeAset.has(payload.kode_aset))) {
        duplicateRows.push(`Baris ${rowNumber} (${payload.nomor_polisi}): Kode Aset/BMN sudah terdaftar — dilewati.`);
        continue;
      }

      seenPlates.add(compactPlate);
      if (payload.no_rangka) seenRangka.add(payload.no_rangka);
      if (payload.no_mesin) seenMesin.add(payload.no_mesin);
      if (payload.kode_aset) seenKodeAset.add(payload.kode_aset);
      rowsToInsert.push(payload);
    }

    if (rowsToInsert.length === 0) {
      return res.status(200).json({
        message: `Tidak ada kendaraan baru yang ditambahkan. ${duplicateRows.length} baris dilewati karena sudah terdaftar (data lama tetap aman).`,
        importedCount: 0,
        duplicateCount: duplicateRows.length,
        duplicates: duplicateRows
      });
    }

    // Mode aman: ignoreDuplicates (tanpa updateOnDuplicate) agar 152+ kendaraan lama tidak pernah tertimpa
    await Vehicle.bulkCreate(rowsToInsert, {
      ignoreDuplicates: true
    });

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'IMPORT_VEHICLES',
      entitas: 'VEHICLE',
      entitasId: 'BULK',
      detailPerubahan: {
        imported_count: rowsToInsert.length,
        duplicate_skipped_count: duplicateRows.length
      },
      ipAddress: getClientIp(req)
    });

    broadcastVehicleEvent({
      type: 'VEHICLES_IMPORTED',
      actorName: req.user?.nama_lengkap || null
    });

    const msg = duplicateRows.length > 0
      ? `Berhasil mengimpor ${rowsToInsert.length} kendaraan baru (${duplicateRows.length} duplikat dilewati agar data lama tetap aman).`
      : `Berhasil mengimpor ${rowsToInsert.length} kendaraan baru.`;

    res.status(200).json({
      message: msg,
      importedCount: rowsToInsert.length,
      duplicateCount: duplicateRows.length,
      duplicates: duplicateRows
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({
        error: resolveUniqueConstraintError(error)
      });
    }
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validasi gagal: Data CSV tidak sesuai format', details: error.errors });
    }
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  getVehicles,
  createVehicle,
  updateVehicle,
  deleteVehicle,
  bulkImportVehicles
};
