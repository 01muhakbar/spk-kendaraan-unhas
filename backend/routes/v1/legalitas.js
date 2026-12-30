const express = require('express');
const router = express.Router();
const { DataTypes, Op } = require('sequelize');
const { z } = require('zod');
const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('cloudinary').v2;
const { Vehicle, RiwayatLegalitas, Signatory, SystemSetting, SPK } = require('../../models');
const { generateSamsatLetterPDF } = require('../../services/samsatPdfGenerator');
const { generateLegalitasExcel } = require('../../services/legalitasExcelGenerator');
const sequelize = require('../../config/database');
const moment = require('moment');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAuditSafe } = require('../../services/auditLogger');
const {
  addLegalitasEventsClient,
  removeLegalitasEventsClient,
  broadcastLegalitasEvent
} = require('../../services/legalitasEventsHub');
const { broadcastVehicleEvent } = require('../../services/vehicleEventsHub');

router.use(authenticate, authorizeRoles('ADMIN'));

const VALID_JENIS_PENGURUSAN = [
  'PAJAK_1_TAHUN',
  'PLAT_5_TAHUN',
  'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN'
];

const BUKTI_ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const buktiStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'spk_unhas/legalitas',
    resource_type: 'auto',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'pdf']
  }
});

const uploadBuktiMiddleware = multer({
  storage: buktiStorage,
  limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 2 },
  fileFilter: (req, file, callback) => {
    if (!BUKTI_ALLOWED_MIME.includes(file.mimetype)) {
      const err = new Error('Format file bukti pembayaran harus JPG, PNG, WEBP, atau PDF.');
      err.code = 'INVALID_BUKTI_FORMAT';
      return callback(err);
    }
    callback(null, true);
  }
}).single('file');

const toPlain = (record) => (record && typeof record.toJSON === 'function' ? record.toJSON() : (record ? { ...record } : null));
const normalizePlate = (val) => String(val || '').trim().replace(/\s+/g, ' ').toUpperCase();
const normalizePlateCompact = (val) => String(val || '').replace(/\s+/g, '').toUpperCase();

const isSafeDocumentUrl = (val) => {
  if (val === undefined || val === null || String(val).trim() === '') return true;
  const trimmed = String(val).trim();
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const recomputeStatusLegalitas = (tglPajak, tglStnk, referenceDate = new Date()) => {
  const today = moment(referenceDate).startOf('day');
  const thirtyDaysFromNow = today.clone().add(30, 'days');

  const dates = [tglPajak, tglStnk]
    .filter(Boolean)
    .map((d) => moment(String(d).slice(0, 10), 'YYYY-MM-DD', true))
    .filter((m) => m.isValid());

  if (dates.length === 0) return 'AKTIF';

  dates.sort((a, b) => a.valueOf() - b.valueOf());
  const earliest = dates[0];

  if (earliest.isBefore(today, 'day')) return 'EXPIRED';
  if (earliest.isSameOrBefore(thirtyDaysFromNow, 'day')) return 'WARNING';
  return 'AKTIF';
};

const sumSpkRincianBiaya = (rincianBiaya) => {
  let list = rincianBiaya;
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list);
    } catch {
      return 0;
    }
  }
  if (!Array.isArray(list)) return 0;
  return list.reduce((sum, item) => {
    const amount = Number(item?.biaya ?? item?.nominal ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) return sum;
    return sum + Math.round(amount);
  }, 0);
};

const findDuplicateVehiclePlate = async (rawPlate, excludeVehicleId, transaction = null) => {
  const targetCompact = normalizePlateCompact(rawPlate);
  if (!targetCompact) return null;
  if (typeof Vehicle.findAll !== 'function') return null;
  try {
    const opts = { attributes: ['id', 'nomor_polisi'] };
    if (transaction) opts.transaction = transaction;
    const rows = await Vehicle.findAll(opts);
    if (!Array.isArray(rows)) return null;
    return rows.find((row) => {
      if (excludeVehicleId && String(row.id) === String(excludeVehicleId)) return false;
      return normalizePlateCompact(row.nomor_polisi) === targetCompact;
    }) || null;
  } catch {
    return null;
  }
};

const optionalSafeUrlSchema = z.preprocess(
  (val) => (val === undefined || val === null || String(val).trim() === '' ? null : String(val).trim()),
  z
    .string()
    .max(500, 'URL bukti dokumen maksimal 500 karakter.')
    .refine(isSafeDocumentUrl, 'Link bukti pembayaran harus menggunakan URL http:// atau https:// yang valid.')
    .nullable()
);

const optionalShortString = (maxLen) => z.preprocess(
  (val) => (val === undefined ? undefined : (val === null || String(val).trim() === '' ? null : String(val).trim())),
  z.string().max(maxLen).nullable().optional()
);

const legalitasWriteBaseSchema = z.object({
  jenisPengurusan: z.enum(VALID_JENIS_PENGURUSAN, {
    message: 'Jenis pengurusan tidak valid. Pilih Pajak Tahunan, Ganti Plat 5 Tahun, atau keduanya.'
  }),
  tanggalPembayaran: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal pembayaran harus berformat YYYY-MM-DD.'),
  biayaPengurusan: z.preprocess(
    (val) => (val === '' || val === null || val === undefined ? 0 : Number(val)),
    z.number({ message: 'Biaya pengurusan harus berupa angka.' })
      .finite('Biaya pengurusan tidak valid.')
      .min(0, 'Biaya pengurusan tidak boleh bernilai negatif.')
  ),
  dokumenBuktiUrl: optionalSafeUrlSchema.optional(),
  nomorPolisiBaru: optionalShortString(30),
  nomorDokumenBiaya: optionalShortString(100),
  digunakanPada: optionalShortString(150),
  rincianBiaya: z.any().optional()
});

const createLegalitasSchema = legalitasWriteBaseSchema.extend({
  vehicleId: z.string().trim().min(1, 'Kendaraan wajib dipilih.')
});

let legalitasColumnsReady = false;
async function ensureLegalitasDetailColumns() {
  if (legalitasColumnsReady) return;
  try {
    if (!sequelize || typeof sequelize.getQueryInterface !== 'function') {
      legalitasColumnsReady = true;
      return;
    }
    const qi = sequelize.getQueryInterface();
    if (!qi || typeof qi.describeTable !== 'function') {
      legalitasColumnsReady = true;
      return;
    }
    const cols = await qi.describeTable('riwayat_legalitas');
    if (cols) {
      if (!Object.hasOwn(cols, 'rincian_biaya')) {
        await qi.addColumn('riwayat_legalitas', 'rincian_biaya', { type: DataTypes.JSON, allowNull: true });
      }
      if (!Object.hasOwn(cols, 'nomor_dokumen_biaya')) {
        await qi.addColumn('riwayat_legalitas', 'nomor_dokumen_biaya', { type: DataTypes.STRING(100), allowNull: true });
      }
      if (!Object.hasOwn(cols, 'digunakan_pada')) {
        await qi.addColumn('riwayat_legalitas', 'digunakan_pada', { type: DataTypes.STRING(150), allowNull: true });
      }
    }
    legalitasColumnsReady = true;
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('Skip/warn ensureLegalitasDetailColumns:', err.message);
    }
    legalitasColumnsReady = true;
  }
}

function normalizeRincianBiaya(rincianBiaya) {
  if (!Array.isArray(rincianBiaya)) return null;
  const cleaned = rincianBiaya
    .map((item) => ({
      uraian: String(item?.uraian || '').trim(),
      nominal: Math.max(0, Math.round(Number(item?.nominal) || 0))
    }))
    .filter((item) => item.uraian.length > 0);
  return cleaned.length > 0 ? cleaned : null;
}

async function fetchKopSettingsAndLogo() {
  const defaultKop = {
    KOP_KIRI_1: 'KEMENTERIAN PENDIDIKAN TINGGI, SAINS,',
    KOP_KIRI_2: 'DAN TEKNOLOGI',
    KOP_KIRI_3: 'UNIVERSITAS HASANUDDIN',
    KOP_KIRI_4: '',
    KOP_KANAN_1: 'Jalan Perintis Kemerdekaan Km. 10',
    KOP_KANAN_2: 'Tamalanrea, Makassar 90245',
    KOP_KANAN_3: '',
    KOP_KANAN_4: 'e-mail: office@unhas.ac.id',
    KOP_KANAN_5: 'Laman: www.unhas.ac.id'
  };

  const settings = await SystemSetting.findAll();
  const kopSettings = { ...defaultKop };
  let logoUrl = null;

  settings.forEach((s) => {
    if (s.setting_key === 'LOGO_KOP_SURAT') {
      logoUrl = s.setting_value;
    } else {
      kopSettings[s.setting_key] = s.setting_value;
    }
  });

  return { kopSettings, logoUrl };
}

// GET /api/v1/legalitas/events — SSE realtime Legalitas (khusus ADMIN)
router.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const clientId = addLegalitasEventsClient(res, req.user);
  res.write(`event: connected\ndata: ${JSON.stringify({ clientId, timestamp: new Date().toISOString() })}\n\n`);

  req.on('close', () => {
    removeLegalitasEventsClient(clientId);
  });
});

// POST /api/v1/legalitas/upload-bukti — Unggah foto/scan bukti pembayaran (JPG/PNG/WEBP/PDF, maks 4 MB)
router.post('/upload-bukti', (req, res) => {
  uploadBuktiMiddleware(req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: 'Ukuran file bukti maksimal 4 MB.' });
      }
      if (err.code === 'INVALID_BUKTI_FORMAT') {
        return res.status(400).json({ error: err.message });
      }
      return res.status(400).json({ error: err.message || 'Gagal mengunggah bukti pembayaran.' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'File bukti pembayaran wajib diunggah.' });
    }

    const fileUrl = req.file.path || req.file.secure_url || req.file.url || null;
    if (!fileUrl) {
      return res.status(500).json({ error: 'Gagal mendapatkan URL file bukti dari penyimpanan.' });
    }

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'UPLOAD_BUKTI_LEGALITAS',
      entitas: 'LEGALITAS',
      entitasId: null,
      detailPerubahan: {
        filename: req.file.originalname || null,
        mimetype: req.file.mimetype || null,
        size: req.file.size || null,
        url: fileUrl
      },
      ipAddress: getClientIp(req)
    });

    return res.status(201).json({
      url: fileUrl,
      filename: req.file.originalname || null,
      mimetype: req.file.mimetype || null,
      size: req.file.size || null
    });
  });
});

// GET /api/v1/legalitas/tco — Rekap Total Cost of Ownership (Biaya SPK aktual + Biaya Legalitas)
router.get('/tco', async (req, res) => {
  try {
    await ensureLegalitasDetailColumns();
    const rawYear = String(req.query.year || new Date().getFullYear()).trim().toUpperCase();
    if (rawYear !== 'ALL' && !/^\d{4}$/.test(rawYear)) {
      return res.status(400).json({ error: 'Parameter year harus berupa tahun 4 digit atau ALL.' });
    }

    const [vehicles, riwayatList, spkList] = await Promise.all([
      Vehicle.findAll(),
      RiwayatLegalitas.findAll(),
      typeof SPK?.findAll === 'function'
        ? SPK.findAll({
            attributes: ['id', 'vehicleId', 'status', 'tanggalLaporan', 'tanggalPersetujuan', 'tanggalMasukBengkel', 'rincian_biaya'],
            where: { status: { [Op.in]: ['SELESAI', 'ARSIP'] } }
          }).catch(() => [])
        : Promise.resolve([])
    ]);

    const yearsSet = new Set([String(new Date().getFullYear())]);
    const legalitasMap = new Map();
    const spkMap = new Map();

    for (const r of (Array.isArray(riwayatList) ? riwayatList : [])) {
      const y = String(r.tanggal_pembayaran || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) yearsSet.add(y);
      if (rawYear !== 'ALL' && y !== rawYear) continue;
      const vid = String(r.vehicleId || '');
      if (!vid) continue;
      const prev = legalitasMap.get(vid) || { total: 0, count: 0 };
      prev.total += Math.max(0, Math.round(Number(r.biaya_pengurusan) || 0));
      prev.count += 1;
      legalitasMap.set(vid, prev);
    }

    for (const s of (Array.isArray(spkList) ? spkList : [])) {
      if (!['SELESAI', 'ARSIP'].includes(s.status)) continue;
      const dateRef = String(s.tanggalPersetujuan || s.tanggalMasukBengkel || s.tanggalLaporan || '');
      const y = dateRef.slice(0, 4);
      if (/^\d{4}$/.test(y)) yearsSet.add(y);
      if (rawYear !== 'ALL' && y !== rawYear) continue;
      const vid = String(s.vehicleId || '');
      if (!vid) continue;
      const cost = sumSpkRincianBiaya(s.rincian_biaya);
      const prev = spkMap.get(vid) || { total: 0, count: 0, withCostCount: 0 };
      prev.total += cost;
      prev.count += 1;
      if (cost > 0) prev.withCostCount += 1;
      spkMap.set(vid, prev);
    }

    const rows = [];
    let summaryTotalSpk = 0;
    let summaryTotalLegalitas = 0;

    for (const v of (Array.isArray(vehicles) ? vehicles : [])) {
      const plainV = toPlain(v);
      const vid = String(plainV.id);
      const legInfo = legalitasMap.get(vid) || { total: 0, count: 0 };
      const spkInfo = spkMap.get(vid) || { total: 0, count: 0, withCostCount: 0 };
      const grandTotal = spkInfo.total + legInfo.total;
      if (grandTotal <= 0 && spkInfo.count === 0 && legInfo.count === 0) continue;

      summaryTotalSpk += spkInfo.total;
      summaryTotalLegalitas += legInfo.total;
      rows.push({
        vehicle: {
          id: plainV.id,
          nomor_polisi: plainV.nomor_polisi,
          merek_type: plainV.merek_type,
          jenis_kendaraan: plainV.jenis_kendaraan,
          nama_sopir: plainV.nama_sopir
        },
        totalSpk: spkInfo.total,
        spkCount: spkInfo.count,
        spkWithCostCount: spkInfo.withCostCount,
        totalLegalitas: legInfo.total,
        legalitasCount: legInfo.count,
        grandTotal
      });
    }

    rows.sort((a, b) => {
      if (b.grandTotal !== a.grandTotal) return b.grandTotal - a.grandTotal;
      return String(a.vehicle.nomor_polisi || '').localeCompare(String(b.vehicle.nomor_polisi || ''), 'id', { numeric: true });
    });

    return res.json({
      year: rawYear,
      availableYears: [...yearsSet].sort((a, b) => b.localeCompare(a)),
      summary: {
        totalSpk: summaryTotalSpk,
        totalLegalitas: summaryTotalLegalitas,
        grandTotal: summaryTotalSpk + summaryTotalLegalitas,
        vehicleCount: rows.length
      },
      items: rows
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/legalitas - Proses transaksi pembayaran pajak
router.post('/', async (req, res) => {
  await ensureLegalitasDetailColumns();

  const parsed = createLegalitasSchema.safeParse(req.body || {});
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message || 'Lengkapi data yang diwajibkan.';
    return res.status(400).json({ error: firstError, details: parsed.error.issues });
  }

  const {
    vehicleId,
    jenisPengurusan,
    tanggalPembayaran,
    biayaPengurusan,
    dokumenBuktiUrl,
    nomorPolisiBaru,
    rincianBiaya,
    nomorDokumenBiaya,
    digunakanPada
  } = parsed.data;

  const normalizedRincian = normalizeRincianBiaya(rincianBiaya);
  const effectiveBiaya = normalizedRincian
    ? normalizedRincian.reduce((sum, item) => sum + item.nominal, 0)
    : Math.round(biayaPengurusan);

  if (['PLAT_5_TAHUN', 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN'].includes(jenisPengurusan)) {
    if (!nomorPolisiBaru || nomorPolisiBaru.trim() === '') {
      return res.status(400).json({ error: 'Nomor Polisi baru wajib diisi untuk pergantian plat.' });
    }
  }

  const t = await sequelize.transaction();

  try {
    // 1. Ambil data kendaraan saat ini
    const vehicle = await Vehicle.findByPk(vehicleId, { transaction: t });
    if (!vehicle) {
      await t.rollback();
      return res.status(404).json({ error: 'Kendaraan tidak ditemukan.' });
    }

    let nextPlate = vehicle.nomor_polisi;
    if (['PLAT_5_TAHUN', 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN'].includes(jenisPengurusan) && nomorPolisiBaru) {
      const normalizedNewPlate = normalizePlate(nomorPolisiBaru);
      if (normalizePlateCompact(normalizedNewPlate) !== normalizePlateCompact(vehicle.nomor_polisi)) {
        const dup = await findDuplicateVehiclePlate(normalizedNewPlate, vehicle.id, t);
        if (dup) {
          await t.rollback();
          return res.status(409).json({
            error: `Nomor Polisi "${normalizedNewPlate}" sudah terdaftar pada kendaraan lain di Master Kendaraan.`
          });
        }
      }
      nextPlate = normalizedNewPlate;
    }

    // 2. Catat histori pembayaran ke tabel Riwayat_Legalitas
    const riwayatBaru = await RiwayatLegalitas.create({
      vehicleId,
      jenis_pengurusan: jenisPengurusan,
      tanggal_pembayaran: tanggalPembayaran,
      biaya_pengurusan: effectiveBiaya,
      bukti_dokumen_url: dokumenBuktiUrl || null,
      rincian_biaya: normalizedRincian,
      nomor_dokumen_biaya: nomorDokumenBiaya || null,
      digunakan_pada: digunakanPada || null
    }, { transaction: t });

    // 3. Kalkulasi perpanjangan tanggal jatuh tempo secara presisi (tanpa mengotori kolom yang tidak diurus)
    const updateData = {};
    let nextPajak = vehicle.tgl_jatuh_tempo_pajak || null;
    let nextStnk = vehicle.tgl_jatuh_tempo_stnk || null;

    if (jenisPengurusan === 'PAJAK_1_TAHUN' || jenisPengurusan === 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN') {
      const basePajak = moment(vehicle.tgl_jatuh_tempo_pajak || tanggalPembayaran, 'YYYY-MM-DD', true);
      nextPajak = (basePajak.isValid() ? basePajak : moment(tanggalPembayaran)).add(1, 'years').format('YYYY-MM-DD');
      updateData.tgl_jatuh_tempo_pajak = nextPajak;
    }

    if (jenisPengurusan === 'PLAT_5_TAHUN' || jenisPengurusan === 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN') {
      const baseStnk = moment(vehicle.tgl_jatuh_tempo_stnk || tanggalPembayaran, 'YYYY-MM-DD', true);
      nextStnk = (baseStnk.isValid() ? baseStnk : moment(tanggalPembayaran)).add(5, 'years').format('YYYY-MM-DD');
      updateData.tgl_jatuh_tempo_stnk = nextStnk;
      updateData.nomor_polisi = nextPlate;
    }

    // Hitung ulang status legalitas dari kedua jatuh tempo (tidak memaksa AKTIF jika komponen lain masih EXPIRED)
    const computedStatus = recomputeStatusLegalitas(nextPajak, nextStnk);
    updateData.status_legalitas = computedStatus;

    // 4. Update tabel Master Kendaraan
    await vehicle.update(updateData, { transaction: t });

    // 5. Commit transaksi jika semua langkah berhasil
    await t.commit();

    const updatedVehiclePlain = {
      ...toPlain(vehicle),
      ...updateData
    };

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'BAYAR_LEGALITAS',
      entitas: 'LEGALITAS',
      entitasId: riwayatBaru.id,
      detailPerubahan: {
        vehicleId,
        nomor_polisi: updatedVehiclePlain.nomor_polisi,
        jenis_pengurusan: jenisPengurusan,
        biaya_pengurusan: effectiveBiaya,
        tanggal_pembayaran: tanggalPembayaran,
        status_legalitas_sesudah: computedStatus,
        tgl_jatuh_tempo_pajak: nextPajak,
        tgl_jatuh_tempo_stnk: nextStnk
      },
      ipAddress: getClientIp(req)
    });

    broadcastLegalitasEvent({
      type: 'LEGALITAS_CREATED',
      record: { ...toPlain(riwayatBaru), vehicle: updatedVehiclePlain },
      vehicle: updatedVehiclePlain,
      actorName: req.user?.nama_lengkap || null
    });
    broadcastVehicleEvent({
      type: 'VEHICLE_UPDATED',
      vehicle: updatedVehiclePlain,
      actorName: req.user?.nama_lengkap || null
    });

    const statusNote = computedStatus === 'AKTIF'
      ? 'Status legalitas kendaraan kini AKTIF.'
      : `Status legalitas kendaraan saat ini ${computedStatus} karena masih ada jatuh tempo komponen lain yang perlu ditindaklanjuti.`;

    res.status(201).json({
      message: `Pembayaran pajak/legalitas berhasil dicatat. ${statusNote}`,
      data: riwayatBaru,
      vehicle: updatedVehiclePlain
    });
  } catch (error) {
    await t.rollback();
    console.error('Gagal mencatat legalitas:', error);
    res.status(500).json({ error: error.message || 'Terjadi kesalahan server' });
  }
});

// GET /api/v1/legalitas/riwayat - Mendapatkan riwayat pembayaran
router.get('/riwayat', async (req, res) => {
  try {
    await ensureLegalitasDetailColumns();
    const riwayat = await RiwayatLegalitas.findAll({
      include: [{ model: Vehicle, as: 'vehicle' }],
      order: [['tanggal_pembayaran', 'DESC'], ['createdAt', 'DESC']]
    });
    res.json(riwayat);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/v1/legalitas/:id - Update riwayat pembayaran
router.put('/:id', async (req, res) => {
  try {
    await ensureLegalitasDetailColumns();
    const record = await RiwayatLegalitas.findByPk(req.params.id);
    if (!record) return res.status(404).json({ error: 'Data riwayat legalitas tidak ditemukan.' });

    const parsed = legalitasWriteBaseSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Data riwayat pembayaran tidak valid.';
      return res.status(400).json({ error: firstError, details: parsed.error.issues });
    }

    const {
      jenisPengurusan,
      tanggalPembayaran,
      biayaPengurusan,
      dokumenBuktiUrl,
      nomorPolisiBaru,
      rincianBiaya,
      nomorDokumenBiaya,
      digunakanPada
    } = parsed.data;

    const normalizedRincian = rincianBiaya !== undefined ? normalizeRincianBiaya(rincianBiaya) : undefined;
    const effectiveBiaya = normalizedRincian
      ? normalizedRincian.reduce((sum, item) => sum + item.nominal, 0)
      : Math.round(biayaPengurusan);

    let updatedVehiclePlain = null;
    if (['PLAT_5_TAHUN', 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN'].includes(jenisPengurusan) && nomorPolisiBaru) {
      const vehicle = await Vehicle.findByPk(record.vehicleId);
      if (vehicle) {
        const normalizedNewPlate = normalizePlate(nomorPolisiBaru);
        if (normalizePlateCompact(normalizedNewPlate) !== normalizePlateCompact(vehicle.nomor_polisi)) {
          const dup = await findDuplicateVehiclePlate(normalizedNewPlate, vehicle.id);
          if (dup) {
            return res.status(409).json({
              error: `Nomor Polisi "${normalizedNewPlate}" sudah digunakan oleh kendaraan lain di Master Kendaraan.`
            });
          }
          await vehicle.update({ nomor_polisi: normalizedNewPlate });
          updatedVehiclePlain = { ...toPlain(vehicle), nomor_polisi: normalizedNewPlate };
        }
      }
    }

    const beforeSnapshot = {
      jenis_pengurusan: record.jenis_pengurusan,
      tanggal_pembayaran: record.tanggal_pembayaran,
      biaya_pengurusan: record.biaya_pengurusan,
      bukti_dokumen_url: record.bukti_dokumen_url || null
    };

    const updatePayload = {
      jenis_pengurusan: jenisPengurusan,
      tanggal_pembayaran: tanggalPembayaran,
      biaya_pengurusan: effectiveBiaya,
      bukti_dokumen_url: dokumenBuktiUrl !== undefined ? dokumenBuktiUrl : record.bukti_dokumen_url
    };

    if (rincianBiaya !== undefined) {
      updatePayload.rincian_biaya = normalizedRincian;
    }
    if (nomorDokumenBiaya !== undefined) {
      updatePayload.nomor_dokumen_biaya = nomorDokumenBiaya;
    }
    if (digunakanPada !== undefined) {
      updatePayload.digunakan_pada = digunakanPada;
    }

    await record.update(updatePayload);

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'UPDATE_LEGALITAS',
      entitas: 'LEGALITAS',
      entitasId: record.id,
      detailPerubahan: {
        jenis_pengurusan: jenisPengurusan,
        biaya_pengurusan: effectiveBiaya,
        tanggal_pembayaran: tanggalPembayaran,
        sebelum: beforeSnapshot,
        sesudah: {
          jenis_pengurusan: jenisPengurusan,
          tanggal_pembayaran: tanggalPembayaran,
          biaya_pengurusan: effectiveBiaya,
          bukti_dokumen_url: updatePayload.bukti_dokumen_url || null
        }
      },
      ipAddress: getClientIp(req)
    });

    broadcastLegalitasEvent({
      type: 'LEGALITAS_UPDATED',
      record: toPlain(record),
      vehicle: updatedVehiclePlain,
      actorName: req.user?.nama_lengkap || null
    });
    if (updatedVehiclePlain) {
      broadcastVehicleEvent({
        type: 'VEHICLE_UPDATED',
        vehicle: updatedVehiclePlain,
        actorName: req.user?.nama_lengkap || null
      });
    }

    res.json({
      message: 'Riwayat pembayaran berhasil diperbarui.',
      data: record,
      ...(updatedVehiclePlain ? { vehicle: updatedVehiclePlain } : {})
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/v1/legalitas/:id - Hapus riwayat pembayaran (dengan audit snapshot keuangan lengkap)
router.delete('/:id', async (req, res) => {
  try {
    const record = await RiwayatLegalitas.findByPk(req.params.id, {
      include: [{ model: Vehicle, as: 'vehicle' }]
    });
    if (!record) return res.status(404).json({ error: 'Data riwayat legalitas tidak ditemukan.' });

    const deletedSnapshot = {
      id: record.id,
      vehicleId: record.vehicleId,
      nomor_polisi: record.vehicle?.nomor_polisi || null,
      jenis_pengurusan: record.jenis_pengurusan,
      tanggal_pembayaran: record.tanggal_pembayaran,
      biaya_pengurusan: record.biaya_pengurusan,
      rincian_biaya: record.rincian_biaya || null,
      nomor_dokumen_biaya: record.nomor_dokumen_biaya || null,
      digunakan_pada: record.digunakan_pada || null,
      bukti_dokumen_url: record.bukti_dokumen_url || null
    };

    await record.destroy();

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'DELETE_LEGALITAS',
      entitas: 'LEGALITAS',
      entitasId: deletedSnapshot.id,
      detailPerubahan: deletedSnapshot,
      ipAddress: getClientIp(req)
    });

    broadcastLegalitasEvent({
      type: 'LEGALITAS_DELETED',
      recordId: deletedSnapshot.id,
      actorName: req.user?.nama_lengkap || null
    });

    res.json({ message: 'Riwayat pembayaran berhasil dihapus.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/legalitas/cetak-surat - Generate Surat Rekomendasi & Kuasa SAMSAT PDF
router.post('/cetak-surat', async (req, res) => {
  try {
    const { vehicleId, nomorSurat, perihalSurat, pemberiKuasaId, penerimaKuasaId, jumlahRoda } = req.body;

    if (!vehicleId || !pemberiKuasaId || !penerimaKuasaId) {
      return res.status(400).json({ error: 'Parameter tidak lengkap: vehicleId, pemberiKuasaId, dan penerimaKuasaId wajib diisi.' });
    }

    const vehicleData = await Vehicle.findOne({
      where: { id: vehicleId },
      attributes: [
        'id',
        'nomor_polisi',
        'merek_type',
        'jenis_kendaraan',
        'model',
        'no_rangka',
        'no_mesin',
        'warna',
        'isi_silinder',
        'jumlah_roda'
      ]
    });

    if (!vehicleData) {
      return res.status(404).json({ error: 'Data kendaraan tidak ditemukan.' });
    }

    const pemberiKuasa = await Signatory.findByPk(pemberiKuasaId);
    if (!pemberiKuasa) {
      return res.status(404).json({ error: 'Data pejabat pemberi kuasa tidak ditemukan.' });
    }

    const penerimaKuasa = await Signatory.findByPk(penerimaKuasaId);
    if (!penerimaKuasa) {
      return res.status(404).json({ error: 'Data staf penerima kuasa tidak ditemukan.' });
    }

    const sanitizedVehicle = {
      id: vehicleData.id,
      nomor_polisi: vehicleData.nomor_polisi ? vehicleData.nomor_polisi.trim() : '-',
      merek_type: vehicleData.merek_type ? vehicleData.merek_type.trim() : '-',
      merek: vehicleData.merek_type ? vehicleData.merek_type.trim() : '-',
      jenis_kendaraan: vehicleData.jenis_kendaraan ? vehicleData.jenis_kendaraan.trim() : '-',
      jenis: vehicleData.jenis_kendaraan ? vehicleData.jenis_kendaraan.trim() : '-',
      model: vehicleData.model && vehicleData.model.trim() ? vehicleData.model.trim() : '-',
      no_rangka: vehicleData.no_rangka && vehicleData.no_rangka.trim() ? vehicleData.no_rangka.trim() : '-',
      no_mesin: vehicleData.no_mesin && vehicleData.no_mesin.trim() ? vehicleData.no_mesin.trim() : '-',
      warna: vehicleData.warna && vehicleData.warna.trim() ? vehicleData.warna.trim() : '-',
      isi_silinder: vehicleData.isi_silinder != null ? `${vehicleData.isi_silinder} cc` : '-',
      jumlah_roda: (jumlahRoda !== undefined && jumlahRoda !== null && String(jumlahRoda).trim() !== '')
        ? parseInt(jumlahRoda, 10)
        : (vehicleData.jumlah_roda || null)
    };

    const sanitizedPemberi = {
      nama: pemberiKuasa.nama_lengkap || '-',
      nama_lengkap: pemberiKuasa.nama_lengkap || '-',
      nip: pemberiKuasa.nip_nik || '-',
      nip_nik: pemberiKuasa.nip_nik || '-',
      jabatan: pemberiKuasa.jabatan || 'Kepala Subdirektorat Kerumahtanggaan dan Keprotokolan',
      alamat: 'Jl. P. Kemerdekaan Km. 10 Makassar'
    };

    const sanitizedPenerima = {
      nama: penerimaKuasa.nama_lengkap || '-',
      nama_lengkap: penerimaKuasa.nama_lengkap || '-',
      nip: penerimaKuasa.nip_nik || '-',
      nip_nik: penerimaKuasa.nip_nik || '-',
      jabatan: penerimaKuasa.jabatan || 'Staf Operasional',
      alamat: 'Jl. P. Kemerdekaan Km. 10 Makassar'
    };

    const { kopSettings, logoUrl } = await fetchKopSettingsAndLogo();

    const pdfBuffer = await generateSamsatLetterPDF({
      vehicle: sanitizedVehicle,
      pemberiKuasa: sanitizedPemberi,
      penerimaKuasa: sanitizedPenerima,
      nomorSurat: nomorSurat || '65969/UN4.1.6.1.3/PL.10.04/2026',
      perihalSurat: perihalSurat || 'Pembayaran Pajak Tahunan dan Pergantian STNK',
      kopSettings,
      logoUrl
    });

    const cleanPlat = (sanitizedVehicle.nomor_polisi || 'KENDARAAN').replace(/\s+/g, '_');
    const filename = `Surat_Kuasa_SAMSAT_${cleanPlat}_${new Date().getFullYear()}.pdf`;

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'CETAK_SURAT_SAMSAT',
      entitas: 'LEGALITAS',
      entitasId: vehicleId,
      detailPerubahan: { nomor_polisi: sanitizedVehicle.nomor_polisi, nomor_surat: nomorSurat || null },
      ipAddress: getClientIp(req)
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.status(200).send(pdfBuffer);
  } catch (error) {
    console.error('Gagal membuat PDF Surat SAMSAT:', error);
    res.status(500).json({ error: 'Gagal membuat PDF: ' + error.message });
  }
});

async function handleExportExcel(req, res) {
  try {
    await ensureLegalitasDetailColumns();
    const record = await RiwayatLegalitas.findByPk(req.params.id, {
      include: [{ model: Vehicle, as: 'vehicle' }]
    });
    if (!record) {
      return res.status(404).json({ error: 'Data riwayat legalitas tidak ditemukan' });
    }

    const params = { ...req.query, ...(req.body && typeof req.body === 'object' ? req.body : {}) };
    const hideZeroRows = params.hideZeroRows === true || params.hideZeroRows === 'true' || params.hideZeroRows === '1';
    const nomorDokumen = typeof params.nomorDokumen === 'string' ? params.nomorDokumen.trim() : '';
    const pengurusanText = typeof params.pengurusanText === 'string' ? params.pengurusanText.trim() : '';
    const digunakanPada = typeof params.digunakanPada === 'string' ? params.digunakanPada.trim() : '';
    const tanggalDokumen = typeof params.tanggalDokumen === 'string' ? params.tanggalDokumen.trim() : '';
    const saveRincian = params.saveRincian === true || params.saveRincian === 'true';

    const hasRincianPayload = Array.isArray(params.rincianBiaya);
    const normalizedRincian = hasRincianPayload ? normalizeRincianBiaya(params.rincianBiaya) : null;

    if (saveRincian) {
      const updatePayload = {};
      if (hasRincianPayload) {
        updatePayload.rincian_biaya = normalizedRincian;
        if (normalizedRincian) {
          updatePayload.biaya_pengurusan = normalizedRincian.reduce((sum, item) => sum + item.nominal, 0);
        }
      }
      if (typeof params.nomorDokumen === 'string') {
        updatePayload.nomor_dokumen_biaya = nomorDokumen || null;
      }
      if (typeof params.digunakanPada === 'string') {
        updatePayload.digunakan_pada = digunakanPada || null;
      }
      if (Object.keys(updatePayload).length > 0 && typeof record.update === 'function') {
        await record.update(updatePayload);
        broadcastLegalitasEvent({
          type: 'LEGALITAS_UPDATED',
          record: toPlain(record),
          actorName: req.user?.nama_lengkap || null
        });
      }
    }

    const signatories = await Signatory.findAll();
    const resolveSignatory = (id, fallbackFn) => {
      if (id !== undefined && id !== null && id !== '') {
        const found = signatories.find((s) => String(s.id) === String(id));
        if (found) return found;
      }
      return fallbackFn(signatories) || null;
    };

    const pejabatMengetahui = resolveSignatory(
      params.pejabatMengetahuiId,
      (list) => list.find((s) => s.kategori_peran === 'KASUBDIT') || list[0]
    );
    const pejabatKeuangan = resolveSignatory(
      params.pejabatKeuanganId,
      (list) => list.find((s) => s.kategori_peran === 'TEKNISI')
        || list.find((s) => !pejabatMengetahui || s.id !== pejabatMengetahui.id)
    );

    const { kopSettings, logoUrl } = await fetchKopSettingsAndLogo();

    const excelBuffer = await generateLegalitasExcel({
      record,
      vehicle: record.vehicle || {},
      pejabatMengetahui,
      pejabatKeuangan,
      kopSettings,
      logoUrl,
      options: {
        hideZeroRows,
        nomorDokumen: nomorDokumen || undefined,
        pengurusanText: pengurusanText || undefined,
        digunakanPada: digunakanPada || undefined,
        tanggalDokumen: tanggalDokumen || undefined,
        rincianBiaya: normalizedRincian || undefined
      }
    });

    const noPolisiRaw = record.vehicle?.nomor_polisi || 'KENDARAAN';
    const cleanPlat = String(noPolisiRaw).trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]/g, '') || 'KENDARAAN';
    const yearFallback = record.tanggal_pembayaran ? new Date(record.tanggal_pembayaran).getFullYear() : new Date().getFullYear();
    const docNomorRaw = nomorDokumen || record.nomor_dokumen_biaya || `${String(record.id || '').slice(0, 6)}_Kend-UH_${yearFallback}`;
    const cleanNomor = String(docNomorRaw).trim().replace(/[\\/]+/g, '-').replace(/[^A-Za-z0-9._-]/g, '_') || 'DOKUMEN';
    const filename = `Perincian_Biaya_${cleanPlat}_${cleanNomor}.xlsx`;

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'EXPORT_EXCEL_LEGALITAS',
      entitas: 'LEGALITAS',
      entitasId: record.id,
      detailPerubahan: {
        nomor_polisi: record.vehicle?.nomor_polisi || null,
        jenis_pengurusan: record.jenis_pengurusan,
        nomor_dokumen: docNomorRaw,
        hide_zero_rows: hideZeroRows,
        saved_rincian: saveRincian
      },
      ipAddress: getClientIp(req)
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', excelBuffer.length);
    return res.status(200).send(excelBuffer);
  } catch (error) {
    console.error('Gagal mengekspor Excel Perincian Biaya Legalitas:', error);
    return res.status(500).json({ error: 'Gagal membuat Excel: ' + error.message });
  }
}

router.get('/:id/export-excel', handleExportExcel);
router.post('/:id/export-excel', handleExportExcel);

module.exports = router;
