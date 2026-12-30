const Vehicle = require('../models/Vehicle');
const SPK = require('../models/SPK');
const RiwayatLegalitas = require('../models/RiwayatLegalitas');
const User = require('../models/User');
const { Op } = require('sequelize');
const { z } = require('zod');
const { getClientIp, logAuditSafe } = require('../services/auditLogger');
const { broadcastVehicleEvent } = require('../services/vehicleEventsHub');

const normalizePlateDisplay = (value) => String(value || '').trim().replace(/\s+/g, ' ').toUpperCase();
const normalizePlateCompact = (value) => String(value || '').replace(/\s+/g, '').toUpperCase();
const toPlain = (record) => (record && typeof record.toJSON === 'function' ? record.toJSON() : record);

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
const sanitizeVehiclePayload = (body) => {
  const {
    nomor_polisi,
    merek_type,
    jenis_kendaraan,
    nama_sopir,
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

  if (jumlah_roda !== undefined && jumlah_roda !== null && String(jumlah_roda).trim() !== '') {
    const rodaParsed = parseOptionalNonNegativeInt(jumlah_roda, 'Jumlah Roda');
    if (rodaParsed.error || rodaParsed.value < 2 || rodaParsed.value > 24) {
      return { error: 'Jumlah Roda harus berupa angka bulat antara 2 sampai 24.' };
    }
    sanitized.jumlah_roda = rodaParsed.value;
  }

  if (tgl_jatuh_tempo_pajak !== undefined) sanitized.tgl_jatuh_tempo_pajak = tgl_jatuh_tempo_pajak || null;
  if (tgl_jatuh_tempo_stnk !== undefined) sanitized.tgl_jatuh_tempo_stnk = tgl_jatuh_tempo_stnk || null;
  if (status_legalitas !== undefined) sanitized.status_legalitas = status_legalitas || 'AKTIF';

  return { payload: sanitized };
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

// GET all vehicles with expanded global search
const getVehicles = async (req, res) => {
  try {
    const { search } = req.query;
    let whereClause = {};

    if (search && String(search).trim() !== '') {
      const q = String(search).trim();
      whereClause = {
        [Op.or]: [
          { nomor_polisi: { [Op.like]: `%${q}%` } },
          { merek_type: { [Op.like]: `%${q}%` } },
          { jenis_kendaraan: { [Op.like]: `%${q}%` } },
          { nama_sopir: { [Op.like]: `%${q}%` } },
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

    const vehicles = await Vehicle.findAll({ where: whereClause });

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

    const dupPlate = await findDuplicatePlateVehicle(payload.nomor_polisi);
    if (dupPlate) {
      return res.status(409).json({
        error: `Nomor Polisi "${dupPlate.nomor_polisi}" sudah terdaftar di Master Kendaraan.`
      });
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
    if (!Array.isArray(req.body) || req.body.length === 0) {
      return res.status(400).json({ error: 'Data impor tidak boleh kosong.' });
    }

    const existingRows = await Vehicle.findAll({
      attributes: ['id', 'nomor_polisi', 'no_rangka', 'no_mesin']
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

    const rowsToInsert = [];
    const duplicateRows = [];
    const seenPlates = new Set();
    const seenRangka = new Set();
    const seenMesin = new Set();

    for (let i = 0; i < req.body.length; i++) {
      const item = req.body[i] || {};
      const rowNumber = i + 1;
      const { payload, error: sanitizeError } = sanitizeVehiclePayload({
        nomor_polisi: item.Nomor_Polisi ?? item.nomor_polisi,
        merek_type: item.Merek_Type ?? item.merek_type,
        jenis_kendaraan: item.Jenis_Kendaraan ?? item.jenis_kendaraan,
        nama_sopir: item.Pengguna_Sopir ?? item.nama_sopir ?? item.pengguna,
        model: item.Model ?? item.model,
        warna: item.Warna ?? item.warna,
        isi_silinder: item.Isi_Silinder ?? item.isi_silinder,
        jumlah_roda: item.Jumlah_Roda ?? item.jumlah_roda ?? item.roda,
        no_rangka: item.No_Rangka ?? item.no_rangka,
        no_mesin: item.No_Mesin ?? item.no_mesin
      });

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

      seenPlates.add(compactPlate);
      if (payload.no_rangka) seenRangka.add(payload.no_rangka);
      if (payload.no_mesin) seenMesin.add(payload.no_mesin);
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
