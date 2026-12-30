const express = require('express');
const router = express.Router();
const multer = require('multer');
const SystemSetting = require('../../models/SystemSetting');
const sequelize = require('../../config/database');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAuditSafe } = require('../../services/auditLogger');
const {
  addSettingsClient,
  removeSettingsClient,
  broadcastSettingsUpdate
} = require('../../services/settingsEventsHub');
const {
  spkNumberingConfigSchema,
  getSpkNumberingConfig,
  buildSpkNumberingPreviews
} = require('../../services/spkNumbering');

if (!SystemSetting) {
  console.error('CRITICAL: SystemSetting model is undefined upon import in settings.js');
}

const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('cloudinary').v2;

// Konfigurasi Cloudinary akan otomatis membaca CLOUDINARY_URL dari environment
// format CLOUDINARY_URL=cloudinary://API_KEY:API_SECRET@CLOUD_NAME

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'spk_unhas', // Folder di dalam Cloudinary
    allowed_formats: ['jpg', 'jpeg', 'png', 'gif']
  },
});

const upload = multer({ 
  storage: storage,
  // Leave room for multipart overhead below Vercel's 4.5 MB payload limit.
  limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 0 },
  fileFilter: (req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/gif'].includes(file.mimetype)) {
      const error = new Error('Format logo harus JPG, PNG, atau GIF.');
      error.code = 'INVALID_LOGO_FORMAT';
      return callback(error);
    }
    callback(null, true);
  }
});

const uploadLogo = upload.single('logo');

const settingsError = (res, error, message) => {
  console.error('Settings operation failed:', error.name, error.original?.code || error.code || 'UNKNOWN');
  return res.status(500).json({ error: message });
};

// GET /api/v1/settings/events — SSE publik ringan untuk sinkronisasi realtime logo & judul aplikasi
router.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const clientId = addSettingsClient(res);
  res.write(`event: connected\ndata: ${JSON.stringify({ clientId, timestamp: new Date().toISOString() })}\n\n`);

  req.on('close', () => {
    removeSettingsClient(clientId);
  });
});

// GET /api/v1/settings/logo
router.get('/logo', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!SystemSetting) throw new Error('SystemSetting model is not loaded');
    const setting = await SystemSetting.findOne({ where: { setting_key: 'LOGO_KOP_SURAT' } });
    if (!setting) {
      return res.json({ logo_url: null });
    }
    res.json({ logo_url: setting.setting_value });
  } catch (error) {
    settingsError(res, error, 'Gagal memuat logo institusi. Silakan coba lagi.');
  }
});

// POST /api/v1/settings/logo
router.post('/logo', authenticate, authorizeRoles('ADMIN'), async (req, res, next) => {
  // Check the settings table before creating an asset in Cloudinary.
  try {
    if (!SystemSetting) throw new Error('SystemSetting model is not loaded');
    await SystemSetting.findOne({ where: { setting_key: 'LOGO_KOP_SURAT' } });
  } catch (error) {
    return settingsError(res, error, 'Penyimpanan pengaturan belum tersedia. Silakan coba lagi.');
  }
  uploadLogo(req, res, (error) => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Ukuran logo maksimal 4 MB.' });
    }
    if (error.code === 'INVALID_LOGO_FORMAT') {
      return res.status(400).json({ error: error.message });
    }
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ error: 'Unggah satu file gambar melalui kolom logo.' });
    }
    console.error('Logo upload failed:', error.name, error.http_code || error.code || 'UNKNOWN');
    const status = error.http_code === 400 ? 400 : 502;
    return res.status(status).json({ error: status === 400
      ? 'File logo tidak dapat dibaca. Gunakan gambar JPG, PNG, atau GIF yang valid.'
      : 'Layanan unggah logo tidak tersedia. Silakan coba lagi.' });
  });
}, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Tidak ada file gambar yang diunggah' });
    }

    const logoUrl = req.file.path; // Cloudinary returns the full URL in path
    
    await SystemSetting.upsert({
      setting_key: 'LOGO_KOP_SURAT',
      setting_value: logoUrl
    });

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'UPDATE_LOGO_SETTINGS',
      entitas: 'SETTINGS',
      entitasId: 'LOGO_KOP_SURAT',
      detailPerubahan: { logo_url: logoUrl },
      ipAddress: getClientIp(req)
    });

    broadcastSettingsUpdate({ logo_url: logoUrl });

    res.json({ message: 'Logo berhasil disimpan', logo_url: logoUrl });
  } catch (error) {
    // Only remove the asset created by this request, and only when a read
    // confirms it was not saved (a connection failure can hide a committed write).
    if (req.file?.filename) {
      try {
        const saved = await SystemSetting.findOne({ where: { setting_key: 'LOGO_KOP_SURAT' } });
        if (saved?.setting_value !== req.file.path) {
          await cloudinary.uploader.destroy(req.file.filename);
        }
      } catch (cleanupError) {
        console.error('Logo cleanup deferred:', cleanupError.name);
      }
    }
    settingsError(res, error, 'Gagal menyimpan logo institusi. Muat ulang pengaturan sebelum mencoba lagi.');
  }
});

// GET /api/v1/settings/kop
router.get('/kop', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!SystemSetting) throw new Error('SystemSetting model is not loaded');
    const keys = [
      'APP_TITLE',
      'KOP_KIRI_1', 'KOP_KIRI_2', 'KOP_KIRI_3', 'KOP_KIRI_4',
      'KOP_KANAN_1', 'KOP_KANAN_2', 'KOP_KANAN_3', 'KOP_KANAN_4', 'KOP_KANAN_5'
    ];
    const settings = await SystemSetting.findAll({
      where: { setting_key: keys }
    });
    
    // Default values matching the image
    const config = {
      APP_TITLE: 'SPK Kendaraan UNHAS',
      KOP_KIRI_1: 'KEMENTERIAN PENDIDIKAN TINGGI, SAINS,',
      KOP_KIRI_2: 'DAN TEKNOLOGI',
      KOP_KIRI_3: 'UNIVERSITAS HASANUDDIN',
      KOP_KIRI_4: '',
      KOP_KANAN_1: 'Jalan Perintis Kemerdekaan Km. 10',
      KOP_KANAN_2: 'Tamalanrea, Makassar 90245',
      KOP_KANAN_3: 'Telepon (0411) 586200',
      KOP_KANAN_4: 'e-mail: office@unhas.ac.id',
      KOP_KANAN_5: 'Laman: www.unhas.ac.id'
    };

    settings.forEach(s => {
      config[s.setting_key] = s.setting_value;
    });

    res.json(config);
  } catch (error) {
    settingsError(res, error, 'Gagal memuat kop surat. Silakan coba lagi.');
  }
});

// POST /api/v1/settings/kop
router.post('/kop', authenticate, authorizeRoles('ADMIN'), async (req, res) => {
  try {
    if (!SystemSetting) throw new Error('SystemSetting model is not loaded');
    const keys = [
      'APP_TITLE',
      'KOP_KIRI_1', 'KOP_KIRI_2', 'KOP_KIRI_3', 'KOP_KIRI_4',
      'KOP_KANAN_1', 'KOP_KANAN_2', 'KOP_KANAN_3', 'KOP_KANAN_4', 'KOP_KANAN_5'
    ];
    
    const entries = keys.filter(key => req.body?.[key] !== undefined);
    if (!entries.length || entries.some(key => typeof req.body[key] !== 'string')) {
      return res.status(400).json({ error: 'Pengaturan harus berisi teks yang valid.' });
    }
    if (entries.includes('APP_TITLE')) {
      const trimmedTitle = req.body.APP_TITLE.trim();
      if (trimmedTitle.length < 2) {
        return res.status(400).json({ error: 'Judul aplikasi minimal 2 karakter dan tidak boleh kosong.' });
      }
      if (trimmedTitle.length > 150) {
        return res.status(400).json({ error: 'Judul aplikasi maksimal 150 karakter.' });
      }
    }
    if (entries.some(key => key !== 'APP_TITLE' && req.body[key].length > 200)) {
      return res.status(400).json({ error: 'Setiap baris teks Kop Surat maksimal 200 karakter.' });
    }

    const sanitizedValues = {};
    for (const key of entries) {
      sanitizedValues[key] = key === 'APP_TITLE' ? req.body[key].trim() : req.body[key];
    }

    await sequelize.transaction(async (transaction) => {
      for (const key of entries) {
        await SystemSetting.upsert({
          setting_key: key,
          setting_value: sanitizedValues[key]
        }, { transaction });
      }
    });

    const isTitleOnly = entries.includes('APP_TITLE') && entries.length === 1;

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'UPDATE_KOP_SETTINGS',
      entitas: 'SETTINGS',
      entitasId: isTitleOnly ? 'APP_TITLE' : 'KOP_SURAT',
      detailPerubahan: {
        updated_keys: entries,
        ...(entries.includes('APP_TITLE') ? { app_title: sanitizedValues.APP_TITLE } : {})
      },
      ipAddress: getClientIp(req)
    });

    broadcastSettingsUpdate({
      scope: isTitleOnly ? 'APP_TITLE' : 'KOP',
      ...(entries.includes('APP_TITLE') ? { APP_TITLE: sanitizedValues.APP_TITLE } : {}),
      kop: sanitizedValues
    });
    
    res.json({
      message: isTitleOnly
        ? 'Judul aplikasi berhasil disimpan.'
        : 'Pengaturan Kop Surat berhasil disimpan.'
    });
  } catch (error) {
    settingsError(res, error, 'Gagal menyimpan kop surat. Silakan coba lagi.');
  }
});

// GET /api/v1/settings/lembar
router.get('/lembar', authenticate, authorizeRoles('ADMIN', 'VENDOR', 'CLIENT'), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!SystemSetting) throw new Error('SystemSetting model is not loaded');
    const keys = [
      'LEMBAR1_PENGANTAR', 'LEMBAR1_DUGAAN', 'LEMBAR1_PENUTUP',
      'LEMBAR2_JUDUL', 'LEMBAR2_PENGANTAR', 'LEMBAR2_PENUTUP',
      'LEMBAR3_JUDUL', 'LEMBAR3_PENUTUP',
      'LEMBAR4_JUDUL', 'LEMBAR4_PENGANTAR', 'LEMBAR4_PEKERJAAN', 'LEMBAR4_PENUTUP',
      'LEMBAR5_JUDUL', 'LEMBAR5_PENGANTAR'
    ];
    const settings = await SystemSetting.findAll({
      where: { setting_key: keys }
    });
    
    // Default values matching the current text in PrintSPK.jsx
    const config = {
      LEMBAR1_PENGANTAR: 'Dengan hormat dilaporkan bahwa kendaraan dinas operasional Universitas Hasanuddin:',
      LEMBAR1_DUGAAN: 'Adapun dugaan kerusakan sebagai berikut:',
      LEMBAR1_PENUTUP: 'Demikian laporan ini dibuat dengan sebenar-benarnya untuk dapat ditindaklanjuti sebagaimana mestinya.',
      LEMBAR2_JUDUL: 'Surat Pengantar Pemeriksaan Kendaraan Dinas',
      LEMBAR2_PENGANTAR: 'Bersama ini kami sampaikan bahwa berdasarkan bukti pengecekan fisik terlampir pada tanggal {{tanggal_laporan}}, mohon bantuan Tim Teknisi Kendaraan Dinas Universitas Hasanuddin untuk melakukan pemeriksaan/pengecekan fisik terhadap kendaraan dinas dengan data sebagai berikut:',
      LEMBAR2_PENUTUP: 'Demikian surat pengantar ini dibuat untuk dapat ditindaklanjuti sebagaimana mestinya.',
      LEMBAR3_JUDUL: 'Bukti Pengecekan / Pemeriksaan Fisik Kendaraan Dinas',
      LEMBAR3_PENUTUP: 'Demikian hasil pengecekan ini kami laporkan untuk dapat ditindaklanjuti.',
      LEMBAR4_JUDUL: 'PERMINTAAN PEMERIKSAAN / PERBAIKAN KENDARAAN',
      LEMBAR4_PENGANTAR: 'Mohon diperiksa/ diperbaiki Kendaraan Dinas Universitas Hasanuddin:',
      LEMBAR4_PEKERJAAN: 'Adapun pekerjaan yang dimohonkan:',
      LEMBAR4_PENUTUP: 'Demikian surat permintaan ini disampaikan, atas perhatian dan kerja samanya diucapkan terima kasih.',
      LEMBAR5_JUDUL: 'Tanda Terima Pekerjaan Perbaikan Kendaraan Dinas',
      LEMBAR5_PENGANTAR: 'Pada hari ini, {{tanggal_masuk_bengkel}} atau {{tanggal_masuk_terbilang}}, telah diserahterimakan kendaraan dinas sebagai berikut:'
    };

    settings.forEach(s => {
      config[s.setting_key] = s.setting_value;
    });

    res.json(config);
  } catch (error) {
    settingsError(res, error, 'Gagal memuat pengaturan teks lembar. Silakan coba lagi.');
  }
});

// POST /api/v1/settings/lembar
router.post('/lembar', authenticate, authorizeRoles('ADMIN'), async (req, res) => {
  try {
    if (!SystemSetting) throw new Error('SystemSetting model is not loaded');
    const keys = [
      'LEMBAR1_PENGANTAR', 'LEMBAR1_DUGAAN', 'LEMBAR1_PENUTUP',
      'LEMBAR2_JUDUL', 'LEMBAR2_PENGANTAR', 'LEMBAR2_PENUTUP',
      'LEMBAR3_JUDUL', 'LEMBAR3_PENUTUP',
      'LEMBAR4_JUDUL', 'LEMBAR4_PENGANTAR', 'LEMBAR4_PEKERJAAN', 'LEMBAR4_PENUTUP',
      'LEMBAR5_JUDUL', 'LEMBAR5_PENGANTAR'
    ];
    
    const entries = keys.filter(key => req.body?.[key] !== undefined);
    if (!entries.length || entries.some(key => typeof req.body[key] !== 'string')) {
      return res.status(400).json({ error: 'Pengaturan harus berisi teks yang valid.' });
    }
    if (entries.some(key => req.body[key].length > 1000)) {
      return res.status(400).json({ error: 'Setiap teks lembar cetak maksimal 1000 karakter.' });
    }
    await sequelize.transaction(async (transaction) => {
      for (const key of entries) {
        await SystemSetting.upsert({
          setting_key: key,
          setting_value: req.body[key]
        }, { transaction });
      }
    });

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'UPDATE_LEMBAR_SETTINGS',
      entitas: 'SETTINGS',
      entitasId: 'LEMBAR_TEKS',
      detailPerubahan: { updated_keys: entries },
      ipAddress: getClientIp(req)
    });

    broadcastSettingsUpdate({
      scope: 'LEMBAR',
      updated_keys: entries
    });
    
    res.json({ message: 'Pengaturan teks lembar cetak berhasil disimpan.' });
  } catch (error) {
    settingsError(res, error, 'Gagal menyimpan pengaturan teks lembar. Silakan coba lagi.');
  }
});

// GET /api/v1/settings/spk-numbering — Konfigurasi penomoran SPK tahunan + live preview
router.get('/spk-numbering', authenticate, authorizeRoles('ADMIN'), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!SystemSetting) throw new Error('SystemSetting model is not loaded');
    const config = await getSpkNumberingConfig();
    const previews = await buildSpkNumberingPreviews(config);
    return res.json({ config, previews });
  } catch (error) {
    return settingsError(res, error, 'Gagal memuat pengaturan penomoran SPK. Silakan coba lagi.');
  }
});

// POST /api/v1/settings/spk-numbering — Simpan konfigurasi penomoran SPK tahunan (ADMIN + Audit Trail + SSE)
router.post('/spk-numbering', authenticate, authorizeRoles('ADMIN'), async (req, res) => {
  try {
    if (!SystemSetting) throw new Error('SystemSetting model is not loaded');
    const parsed = spkNumberingConfigSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message || 'Konfigurasi penomoran SPK tidak valid.';
      return res.status(400).json({ error: firstErr });
    }

    const previousConfig = await getSpkNumberingConfig();
    const nextConfig = parsed.data;

    await sequelize.transaction(async (transaction) => {
      const pairs = [
        ['SPK_AUTO_RESET_TAHUNAN', String(nextConfig.autoResetTahunan)],
        ['SPK_PADDING_DIGITS', String(nextConfig.paddingDigits)],
        ['SPK_STARTING_NUMBER', String(nextConfig.startingNumber)],
        ['SPK_KODE_FORMAT', nextConfig.kodeFormat]
      ];
      for (const [setting_key, setting_value] of pairs) {
        await SystemSetting.upsert({ setting_key, setting_value }, { transaction });
      }
    });

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'UPDATE_SPK_NUMBERING_SETTINGS',
      entitas: 'SETTINGS',
      entitasId: 'SPK_NUMBERING',
      detailPerubahan: {
        sebelum: previousConfig,
        sesudah: nextConfig
      },
      ipAddress: getClientIp(req)
    });

    const previews = await buildSpkNumberingPreviews(nextConfig);

    broadcastSettingsUpdate({
      scope: 'SPK_NUMBERING',
      spkNumbering: nextConfig,
      previews
    });

    return res.json({
      message: 'Pengaturan penomoran SPK berhasil disimpan. Berlaku untuk SPK baru yang diterbitkan setelah ini.',
      config: nextConfig,
      previews
    });
  } catch (error) {
    return settingsError(res, error, 'Gagal menyimpan pengaturan penomoran SPK. Silakan coba lagi.');
  }
});

module.exports = router;
