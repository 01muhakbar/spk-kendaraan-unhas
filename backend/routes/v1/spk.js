const express = require('express');
const router = express.Router();
const { randomUUID } = require('node:crypto');
const SPK = require('../../models/SPK');
const Vehicle = require('../../models/Vehicle');
const VendorMaster = require('../../models/VendorMaster');
const Signatory = require('../../models/Signatory');
const SystemSetting = require('../../models/SystemSetting');
const AuditLog = require('../../models/AuditLog');
const sequelize = require('../../config/database');
const { Op } = require('sequelize');
const { z } = require('zod');
const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('cloudinary').v2;
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAudit } = require('../../services/auditLogger');
const { sanitizeCsvCell } = require('../../utils/csvSafe');
const { generateSpkPDF, generateSpkRincianBiayaPDF } = require('../../services/spkPdfGenerator');
const { addClient, removeClient, broadcastSpkEvent, broadcastBulkSpkTransitions } = require('../../services/spkEventsHub');
const { parseNomorSpkParts, sortSpkRecords } = require('../../utils/spkOrder');
const { allocateSPKNumber, getWitaYear } = require('../../services/spkNumbering');
const {
  ISO_DATE_RE,
  ensureBillingAuditColumns,
  resolveVendorTarifJasa,
  normalizeTabelPekerjaan,
  computeBillingSummary,
  extractBillingTotals,
  computeWarranty,
  computeLeadTimeDays,
  computeSlaMetrics,
  normalizeNomorNota,
  normalizeOcrHomoglyphs
} = require('../../services/spkBillingService');

const toPlainSpk = (record) => (record && typeof record.toJSON === 'function' ? record.toJSON() : record);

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

const checkDuplicateNomorNota = async ({ nomorNota, vendorId, excludeSpkId = null, transaction = null }) => {
  const normalizedTarget = normalizeNomorNota(nomorNota);
  if (!normalizedTarget || !vendorId) return null;
  const rows = await SPK.findAll({
    attributes: ['id', 'nomorSPK', 'nomor_nota', 'vehicleId'],
    where: {
      vendorId,
      nomor_nota: { [Op.ne]: null }
    },
    include: [{ model: Vehicle, as: 'vehicle', attributes: ['nomor_polisi'] }],
    transaction
  });
  if (!Array.isArray(rows)) return null;
  const match = rows.find((row) => {
    if (excludeSpkId && String(row.id) === String(excludeSpkId)) return false;
    return normalizeNomorNota(row.nomor_nota) === normalizedTarget;
  });
  if (!match) return null;
  return {
    id: match.id,
    nomorSPK: match.nomorSPK || '-',
    nomorPolisi: match.vehicle?.nomor_polisi || '-',
    nomor_nota: match.nomor_nota
  };
};

const checkSpkReadAccess = (spk, user) => {
  if (user.role === 'VENDOR') {
    if (spk.vendorId !== user.bengkel_id || ['PENGAJUAN', 'DITOLAK'].includes(spk.status)) {
      return 'Akses ditolak: SPK bukan milik bengkel Anda atau belum terbit.';
    }
  } else if (user.role === 'CLIENT') {
    if (spk.created_by !== user.id) {
      return 'Akses ditolak: Anda tidak memiliki izin melihat SPK ini.';
    }
  }
  return null;
};

if (!SPK || !Vehicle || !VendorMaster) {
  console.error('CRITICAL: One or more models are undefined upon import in spk.js');
}

const SPK_INCLUDES = [
  { model: Vehicle, as: 'vehicle' },
  { model: VendorMaster, as: 'vendor' }
];

const SPK_LIST_ORDER = [
  [sequelize.literal("CASE WHEN status = 'PENGAJUAN' THEN 0 ELSE 1 END"), 'ASC'],
  ['tahun', 'DESC'],
  ['nomorUrut', 'DESC'],
  ['createdAt', 'DESC']
];

const VALID_SPK_STATUSES = [
  'PENGAJUAN',
  'SPK_TERBIT',
  'DALAM_PERBAIKAN',
  'SELESAI',
  'ARSIP',
  'DITOLAK'
];

const STATUS_REQUIRES_ISSUED_SPK = new Set([
  'SPK_TERBIT',
  'DALAM_PERBAIKAN',
  'SELESAI',
  'ARSIP'
]);

const TRANSITION_RULES = {
  'PENGAJUAN->SPK_TERBIT': {
    roles: ['ADMIN'],
    aksi: 'APPROVE_SPK'
  },
  'PENGAJUAN->DITOLAK': {
    roles: ['ADMIN'],
    aksi: 'REJECT_SPK'
  },
  'SPK_TERBIT->DALAM_PERBAIKAN': {
    roles: ['ADMIN', 'VENDOR'],
    aksi: 'START_REPAIR'
  },
  'DALAM_PERBAIKAN->SELESAI': {
    roles: ['ADMIN', 'VENDOR'],
    aksi: 'FINISH_REPAIR'
  },
  'SELESAI->ARSIP': {
    roles: ['ADMIN'],
    aksi: 'ARCHIVE_SPK'
  }
};

const EDITABLE_FIELDS = [
  'tanggalLaporan',
  'daftarKerusakan',
  'tabelPengecekan',
  'tanggalPengecekan',
  'tanggalPersetujuan',
  'tabelPekerjaan',
  'masaGaransi',
  'garansiNilai',
  'garansiSatuan',
  'tanggalBerakhirGaransi',
  'tanggalMasukBengkel',
  'tanggalSelesaiBengkel',
  'is_rekap_historis',
  'penerimaType',
  'pelaporType',
  'tabelPekerjaanType',
  'vehicleId',
  'vendorId',
  'foto_kondisi_awal',
  'foto_hasil_perbaikan',
  'nota_url',
  'nomor_nota',
  'tanggal_nota',
  'rincian_biaya'
];

const todayISO = () => new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);

const hasNonEmptyDamageList = (daftarKerusakan) => {
  if (!Array.isArray(daftarKerusakan)) return false;
  return daftarKerusakan.some((item) => typeof item === 'string' && item.trim().length > 0);
};

const EVIDENCE_ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const evidenceStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'spk_unhas/evidence',
    resource_type: 'auto',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'pdf']
  }
});

const evidenceFileFilter = (req, file, callback) => {
  const type = String(req.query.type || 'kondisi_awal');
  if (!['nota', 'bukti_inden'].includes(type) && file.mimetype === 'application/pdf') {
    const err = new Error('Foto kondisi/hasil perbaikan hanya mendukung format JPG, PNG, atau WEBP.');
    err.code = 'INVALID_EVIDENCE_FORMAT';
    return callback(err);
  }
  if (!EVIDENCE_ALLOWED_MIME.includes(file.mimetype)) {
    const err = new Error('Format file bukti harus JPG, PNG, WEBP, atau PDF.');
    err.code = 'INVALID_EVIDENCE_FORMAT';
    return callback(err);
  }
  callback(null, true);
};

const uploadPhotoEvidenceMiddleware = multer({
  storage: evidenceStorage,
  limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 2 },
  fileFilter: evidenceFileFilter
}).single('file');

const uploadNotaEvidenceMiddleware = multer({
  storage: evidenceStorage,
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 2 },
  fileFilter: evidenceFileFilter
}).single('file');

const parseJsonObjectSafe = (val) => {
  if (val && typeof val === 'object' && !Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
};

const closeOpenIndentLogs = (rawLogs, endIso, actorName = null) => {
  const logs = parseJSONArray(rawLogs).map((entry) => ({ ...entry }));
  let modified = false;
  for (let i = 0; i < logs.length; i++) {
    const entry = logs[i];
    if (entry && (entry.tahap === 'MENUNGGU_SPAREPART' || entry.tahap === 'SIAP_DIAMBIL') && !entry.ended_at) {
      const startIso = typeof entry.started_at === 'string' ? entry.started_at.slice(0, 10) : endIso;
      const diff = computeLeadTimeDays(startIso, endIso);
      logs[i] = {
        ...entry,
        ended_at: endIso,
        durasi_hari: diff !== null ? diff : 0,
        resumed_by: actorName || entry.resumed_by || null
      };
      modified = true;
    }
  }
  return { logs, modified };
};

const CHANGE_ORDER_PEJABAT_THRESHOLD = 2000000;

const buildExportRows = (list) => list.map((spk) => {
  const billing = extractBillingTotals(spk.rincian_biaya, spk.tabelPekerjaan);
  const isRekapHistoris = Boolean(spk.is_rekap_historis);
  const sla = computeSlaMetrics(spk);
  const indentObj = parseJsonObjectSafe(spk.indent_info);
  const coList = parseJSONArray(spk.change_orders);
  const coPendingCount = coList.filter((c) => c && c.status === 'PENDING').length;
  const coApprovedTotal = coList
    .filter((c) => c && c.status === 'APPROVED')
    .reduce((sum, c) => sum + (Number(c.totalEstimasi) || 0), 0);
  const hasNota = Boolean(spk.nota_url && String(spk.nota_url).trim());
  const statusNota = spk.override_tanpa_nota
    ? 'ARSIP — Override Tanpa Nota'
    : hasNota
    ? 'Nota Lengkap'
    : spk.status === 'SELESAI'
    ? 'Menunggu Nota'
    : '-';

  return {
    id: spk.id,
    nomorSPK: spk.nomorSPK || '-',
    status: spk.status,
    tahapPerbaikan: spk.status === 'DALAM_PERBAIKAN' ? (spk.tahap_perbaikan || 'DIKERJAKAN') : '-',
    statusAntrean: spk.status === 'SPK_TERBIT' ? (spk.status_antrean || '') : '',
    statusNota,
    tanggalLaporan: spk.tanggalLaporan || '',
    tanggalPersetujuan: spk.tanggalPersetujuan || '',
    tanggalMasukBengkel: spk.tanggalMasukBengkel || '',
    tanggalSelesaiBengkel: spk.tanggalSelesaiBengkel || '',
    rekapHistorisNonSla: isRekapHistoris ? 'Ya' : 'Tidak',
    totalDowntimeHari: isRekapHistoris ? 'Non-SLA' : (sla.totalDowntimeDays !== null ? sla.totalDowntimeDays : ''),
    durasiTungguPartHari: isRekapHistoris ? 'Non-SLA' : sla.partsWaitingDays,
    durasiTungguJemputHari: isRekapHistoris ? 'Non-SLA' : (sla.pickupWaitingDays || 0),
    activeRepairHari: isRekapHistoris ? 'Non-SLA' : (sla.activeRepairDays !== null ? sla.activeRepairDays : ''),
    statusFisikKendaraan: indentObj?.status_fisik_kendaraan || '',
    etaPart: indentObj?.eta_part || '',
    coPendingCount,
    coApprovedTotal,
    statusPembayaran: spk.is_warranty_claim ? 'Klaim Garansi (Rp 0)' : (spk.status_pembayaran || (spk.status === 'ARSIP' ? 'SIAP_DITAGIH' : '')),
    klaimGaransi: spk.is_warranty_claim ? 'Ya' : 'Tidak',
    nomorPolisi: spk.vehicle?.nomor_polisi || '-',
    merekType: spk.vehicle?.merek_type || '-',
    namaBengkel: spk.vendor?.nama_bengkel || '-',
    nomorNota: spk.nomor_nota || '',
    tanggalNota: spk.tanggal_nota || '',
    subtotalSparepart: billing.subtotalSparepart,
    subtotalJasa: billing.subtotalJasa,
    grandTotal: billing.grandTotal,
    jumlahItemJasaManual: billing.jumlahItemJasaManual,
    daftarKerusakan: Array.isArray(spk.daftarKerusakan) ? spk.daftarKerusakan.join('; ') : '',
    masaGaransi: spk.masaGaransi || '',
    tanggalBerakhirGaransi: spk.tanggalBerakhirGaransi || '',
    overrideReason: spk.override_reason || '',
    overrideBy: spk.override_by || '',
    overrideAt: spk.override_at ? new Date(spk.override_at).toISOString() : ''
  };
});

const VENDOR_EXPORT_ALLOWED_STATUSES = new Set([
  'SPK_TERBIT',
  'DALAM_PERBAIKAN',
  'SELESAI',
  'ARSIP',
  'MENUNGGU_NOTA',
  'MENUNGGU_SPAREPART',
  'MENUNGGU_PERSETUJUAN',
  'SIAP_DIAMBIL'
]);

const buildScopedExportWhere = (req) => {
  const where = {};
  const requestedStatus = req.query.status ? String(req.query.status).trim().toUpperCase() : '';
  const requestedIds = req.query.ids
    ? String(req.query.ids)
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 500)
    : [];
  if (requestedIds.length > 0) {
    where.id = { [Op.in]: requestedIds };
  }
  if (req.user.role === 'VENDOR') {
    if (!req.user.bengkel_id) {
      const err = new Error('Akun vendor belum terhubung dengan Master Bengkel.');
      err.statusCode = 403;
      throw err;
    }
    where.vendorId = req.user.bengkel_id;
    if (requestedStatus === 'MENUNGGU_NOTA') {
      where.status = 'SELESAI';
      where[Op.or] = [{ nota_url: null }, { nota_url: '' }];
    } else if (['MENUNGGU_SPAREPART', 'MENUNGGU_PERSETUJUAN', 'SIAP_DIAMBIL'].includes(requestedStatus)) {
      where.status = 'DALAM_PERBAIKAN';
      where.tahap_perbaikan = requestedStatus;
    } else if (requestedStatus) {
      where.status = VENDOR_EXPORT_ALLOWED_STATUSES.has(requestedStatus)
        ? requestedStatus
        : '__VENDOR_FORBIDDEN_STATUS__';
    } else {
      where.status = { [Op.notIn]: ['PENGAJUAN', 'DITOLAK'] };
    }
  } else if (requestedStatus === 'MENUNGGU_NOTA') {
    where.status = 'SELESAI';
    where[Op.or] = [{ nota_url: null }, { nota_url: '' }];
  } else if (['MENUNGGU_SPAREPART', 'MENUNGGU_PERSETUJUAN', 'SIAP_DIAMBIL'].includes(requestedStatus)) {
    where.status = 'DALAM_PERBAIKAN';
    where.tahap_perbaikan = requestedStatus;
  } else if (requestedStatus === 'OVERRIDE_TANPA_NOTA') {
    where.status = 'ARSIP';
    where.override_tanpa_nota = true;
  } else if (requestedStatus) {
    where.status = requestedStatus;
  }
  return where;
};

// Semua endpoint SPK wajib terautentikasi
router.use(authenticate);
router.use(async (_req, _res, next) => {
  await ensureBillingAuditColumns();
  next();
});

// POST /api/v1/spk/upload-evidence?type=kondisi_awal|hasil_perbaikan|nota|bukti_inden
router.post('/upload-evidence', authorizeRoles('ADMIN', 'VENDOR', 'CLIENT'), (req, res, next) => {
  const evidenceType = String(req.query.type || 'kondisi_awal');
  if (!['kondisi_awal', 'hasil_perbaikan', 'nota', 'bukti_inden'].includes(evidenceType)) {
    return res.status(400).json({ error: 'Tipe bukti tidak valid (gunakan kondisi_awal, hasil_perbaikan, nota, atau bukti_inden).' });
  }
  if (req.user.role === 'CLIENT' && evidenceType !== 'kondisi_awal') {
    return res.status(403).json({ message: 'Akses ditolak: Sopir hanya dapat mengunggah foto kondisi awal.', error: 'Akses ditolak: Sopir hanya dapat mengunggah foto kondisi awal.' });
  }
  if (req.user.role === 'VENDOR' && !['hasil_perbaikan', 'nota', 'bukti_inden'].includes(evidenceType)) {
    return res.status(403).json({ message: 'Akses ditolak: Bengkel hanya dapat mengunggah foto hasil perbaikan, nota, atau bukti pemesanan sparepart.', error: 'Akses ditolak: Bengkel hanya dapat mengunggah foto hasil perbaikan, nota, atau bukti pemesanan sparepart.' });
  }

  const uploader = evidenceType === 'nota' ? uploadNotaEvidenceMiddleware : uploadPhotoEvidenceMiddleware;
  uploader(req, res, (error) => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: evidenceType === 'nota'
          ? 'Ukuran dokumen nota maksimal 10 MB.'
          : 'Ukuran file foto bukti maksimal 4 MB.'
      });
    }
    if (error.code === 'INVALID_EVIDENCE_FORMAT') {
      return res.status(400).json({ error: error.message });
    }
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ error: 'Unggah satu file bukti melalui field "file".' });
    }
    const status = error.http_code === 400 ? 400 : 502;
    return res.status(status).json({ error: status === 400 ? 'File bukti tidak valid.' : 'Layanan unggah bukti tidak tersedia. Silakan coba lagi.' });
  });
}, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Tidak ada file bukti yang diunggah.' });
    }
    const evidenceType = String(req.query.type || 'kondisi_awal');
    await logAudit({
      userId: req.user.id,
      aksi: 'UPLOAD_EVIDENCE',
      entitas: 'SPK',
      entitasId: 'UPLOAD',
      detailPerubahan: { type: evidenceType, public_id: req.file.filename || null },
      ipAddress: getClientIp(req)
    });
    return res.status(201).json({
      url: req.file.path,
      public_id: req.file.filename || null,
      type: evidenceType
    });
  } catch (error) {
    return res.status(500).json({ error: 'Gagal menyimpan metadata bukti.' });
  }
});

// GET /api/v1/spk/export/csv — ADMIN atau VENDOR (terfilter ketat ke bengkel_id miliknya)
router.get('/export/csv', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    const where = buildScopedExportWhere(req);
    const list = await SPK.findAll({
      where,
      include: SPK_INCLUDES,
      order: SPK_LIST_ORDER
    });

    const rows = buildExportRows(sortSpkRecords(list));
    const headers = [
      'ID', 'Nomor SPK', 'Status', 'Tahap Perbaikan', 'Status Antrean', 'Status Nota',
      'Tanggal Laporan', 'Tanggal Persetujuan', 'Tanggal Masuk Bengkel', 'Tanggal Selesai Bengkel',
      'Rekap Historis (Non-SLA)', 'Total Downtime (Hari)', 'Durasi Tunggu Part (Hari)', 'Durasi Tunggu Jemput (Hari)', 'Active Repair Time (Hari)',
      'Status Fisik Kendaraan', 'ETA Part', 'Pengajuan Tambahan Pending', 'Biaya Tambahan Disetujui (Rp)',
      'Status Pembayaran', 'Klaim Garansi',
      'No. Polisi', 'Merek/Type', 'Bengkel', 'Nomor Nota', 'Tanggal Nota',
      'Subtotal Sparepart (Rp)', 'Subtotal Jasa Service (Rp)', 'Grand Total (Rp)', 'Item Jasa Manual',
      'Daftar Kerusakan', 'Masa Garansi', 'Berakhir Garansi', 'Alasan Override Tanpa Nota', 'Override Oleh (ID)', 'Override Pada'
    ];
    const csvLines = [
      headers.map(sanitizeCsvCell).join(','),
      ...rows.map((r) => [
        r.id, r.nomorSPK, r.status, r.tahapPerbaikan, r.statusAntrean, r.statusNota,
        r.tanggalLaporan, r.tanggalPersetujuan, r.tanggalMasukBengkel, r.tanggalSelesaiBengkel,
        r.rekapHistorisNonSla, r.totalDowntimeHari, r.durasiTungguPartHari, r.durasiTungguJemputHari, r.activeRepairHari,
        r.statusFisikKendaraan, r.etaPart, r.coPendingCount, r.coApprovedTotal,
        r.statusPembayaran, r.klaimGaransi,
        r.nomorPolisi, r.merekType, r.namaBengkel, r.nomorNota, r.tanggalNota,
        r.subtotalSparepart, r.subtotalJasa, r.grandTotal, r.jumlahItemJasaManual,
        r.daftarKerusakan, r.masaGaransi, r.tanggalBerakhirGaransi, r.overrideReason, r.overrideBy, r.overrideAt
      ].map(sanitizeCsvCell).join(','))
    ];

    await logAudit({
      userId: req.user.id,
      aksi: 'EXPORT_CSV',
      entitas: 'SPK',
      entitasId: 'BULK',
      detailPerubahan: { count: rows.length, role: req.user.role },
      ipAddress: getClientIp(req)
    });

    const filename = `spk-export-${todayISO()}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send('\uFEFF' + csvLines.join('\r\n'));
  } catch (error) {
    return res.status(error.statusCode || 500).json({ error: error.message });
  }
});

// GET /api/v1/spk/export/json — ADMIN atau VENDOR (terfilter ketat ke bengkel_id miliknya)
router.get('/export/json', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    const where = buildScopedExportWhere(req);
    const list = await SPK.findAll({
      where,
      include: SPK_INCLUDES,
      order: SPK_LIST_ORDER
    });

    const rows = buildExportRows(sortSpkRecords(list));

    await logAudit({
      userId: req.user.id,
      aksi: 'EXPORT_JSON',
      entitas: 'SPK',
      entitasId: 'BULK',
      detailPerubahan: { count: rows.length, role: req.user.role },
      ipAddress: getClientIp(req)
    });

    const filename = `spk-export-${todayISO()}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(JSON.stringify(rows, null, 2));
  } catch (error) {
    return res.status(error.statusCode || 500).json({ error: error.message });
  }
});

// GET /api/v1/spk/events — Real-time Server-Sent Events (SSE) terproteksi RBAC
router.get('/events', authorizeRoles('ADMIN', 'VENDOR', 'CLIENT'), (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  const clientId = addClient(res, req.user);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, role: req.user.role })}\n\n`);

  req.on('close', () => {
    removeClient(clientId);
  });
});

// GET /api/v1/spk/active-warranties — Daftar seluruh SPK bergaransi aktif + riwayat klaim garansi (ADMIN & VENDOR)
router.get('/active-warranties', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    if (req.user.role === 'VENDOR' && !req.user.bengkel_id) {
      return res.status(403).json({ error: 'Akun bengkel belum terhubung dengan Master Bengkel.' });
    }
    const today = todayISO();
    const vendorScope = req.user.role === 'VENDOR' ? { vendorId: req.user.bengkel_id } : {};

    const [activeList, claimRows] = await Promise.all([
      SPK.findAll({
        where: {
          ...vendorScope,
          status: { [Op.in]: ['SELESAI', 'ARSIP'] },
          tanggalBerakhirGaransi: { [Op.gte]: today }
        },
        include: SPK_INCLUDES,
        order: [['tanggalBerakhirGaransi', 'ASC']]
      }),
      SPK.findAll({
        where: {
          ...vendorScope,
          is_warranty_claim: true
        },
        include: SPK_INCLUDES,
        order: [['createdAt', 'DESC']]
      })
    ]);

    const claimsByParent = new Map();
    for (const c of (claimRows || [])) {
      const plain = toPlainSpk(c);
      if (!plain.parent_spk_id) continue;
      const key = String(plain.parent_spk_id);
      if (!claimsByParent.has(key)) claimsByParent.set(key, []);
      claimsByParent.get(key).push({
        id: plain.id,
        nomorSPK: plain.nomorSPK || '-',
        status: plain.status,
        tanggalLaporan: plain.tanggalLaporan || null,
        warranty_claim_reason: plain.warranty_claim_reason || '',
        daftarKerusakan: parseJSONArray(plain.daftarKerusakan)
      });
    }

    const result = (activeList || []).map((item) => {
      const plain = toPlainSpk(item);
      const pek = parseJSONArray(plain.tabelPekerjaan)
        .map((r) => (typeof r?.jenisPekerjaan === 'string' ? r.jenisPekerjaan.trim() : ''))
        .filter(Boolean);
      const daysRemaining = computeLeadTimeDays(today, plain.tanggalBerakhirGaransi);
      const claims = claimsByParent.get(String(plain.id)) || [];
      return {
        id: plain.id,
        nomorSPK: plain.nomorSPK || '-',
        status: plain.status,
        vehicleId: plain.vehicleId,
        vendorId: plain.vendorId,
        vehicle: plain.vehicle || null,
        vendor: plain.vendor || null,
        tanggalSelesaiBengkel: plain.tanggalSelesaiBengkel || null,
        masaGaransi: plain.masaGaransi || null,
        tanggalBerakhirGaransi: plain.tanggalBerakhirGaransi || null,
        daysRemaining: daysRemaining !== null ? daysRemaining : 0,
        items: pek.length > 0 ? pek : parseJSONArray(plain.daftarKerusakan).filter(Boolean),
        claimCount: claims.length,
        claims
      };
    });

    return res.json(result);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/spk/:id/warranty-claim — Buat SPK Klaim Garansi (Rp 0 / Non-Tagih) terhubung ke SPK Induk [Khusus ADMIN]
router.post('/:id/warranty-claim', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const { daftarKerusakan, warranty_claim_reason, tanggalLaporan } = req.body || {};
    const cleanReason = typeof warranty_claim_reason === 'string' ? warranty_claim_reason.trim() : '';
    if (cleanReason.length < 3) {
      return res.status(400).json({ error: 'Alasan / kronologi keluhan berulang untuk Klaim Garansi wajib diisi (minimal 3 karakter).' });
    }
    if (cleanReason.length > 1000) {
      return res.status(400).json({ error: 'Alasan klaim garansi maksimal 1000 karakter.' });
    }
    if (!hasNonEmptyDamageList(daftarKerusakan)) {
      return res.status(400).json({ error: 'Daftar keluhan/item yang diklaim garansi wajib diisi minimal 1 item.' });
    }
    const cleanedKerusakan = daftarKerusakan
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter((item) => item.length > 0)
      .slice(0, 30);

    const resolvedDate = typeof tanggalLaporan === 'string' && ISO_DATE_RE.test(tanggalLaporan.trim())
      ? tanggalLaporan.trim()
      : todayISO();

    const result = await sequelize.transaction(async (transaction) => {
      const parentSpk = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES, transaction });
      if (!parentSpk) {
        return { status: 404, body: { error: 'SPK induk tidak ditemukan.' } };
      }
      if (!['SELESAI', 'ARSIP'].includes(parentSpk.status)) {
        return { status: 400, body: { error: 'Klaim garansi hanya dapat diajukan dari SPK yang sudah Selesai atau Arsip.' } };
      }
      const today = todayISO();
      if (!parentSpk.tanggalBerakhirGaransi || String(parentSpk.tanggalBerakhirGaransi).slice(0, 10) < today) {
        return { status: 400, body: { error: 'Masa garansi pada SPK induk sudah berakhir atau tidak bergaransi.' } };
      }
      if (!parentSpk.vendorId) {
        return { status: 400, body: { error: 'SPK induk tidak memiliki bengkel pelaksana.' } };
      }

      const numberInfo = await allocateSPKNumber(transaction, { tanggalLaporan: resolvedDate });
      const created = await SPK.create({
        nomorSPK: numberInfo.nomorSPK,
        nomorUrut: numberInfo.nomorUrut,
        tahun: numberInfo.tahun,
        tanggalLaporan: resolvedDate,
        tanggalPersetujuan: resolvedDate,
        daftarKerusakan: cleanedKerusakan,
        tabelPengecekan: cleanedKerusakan.map((item) => ({
          komponenRusak: item,
          rekomendasi: `Klaim Garansi (SPK Induk: ${parentSpk.nomorSPK || parentSpk.id})`,
          keterangan: cleanReason
        })),
        tabelPekerjaan: cleanedKerusakan.map((item) => ({
          jenisPekerjaan: `[KLAIM GARANSI] ${item}`,
          satuan: 'paket',
          kuantitas: '1',
          biayaSparepart: 0,
          jasaService: 0,
          jumlah: 0
        })),
        penerimaType: 'Otomatis',
        pelaporType: 'Otomatis',
        tabelPekerjaanType: 'Otomatis',
        vehicleId: parentSpk.vehicleId,
        vendorId: parentSpk.vendorId,
        status: 'SPK_TERBIT',
        tahap_perbaikan: 'DIKERJAKAN',
        parent_spk_id: parentSpk.id,
        is_warranty_claim: true,
        warranty_claim_reason: cleanReason,
        status_pembayaran: 'KLAIM_GARANSI',
        created_by: req.user.id,
        approved_by: req.user.id,
        updated_by: req.user.id
      }, { transaction });

      await logAudit({
        userId: req.user.id,
        aksi: 'CREATE_WARRANTY_CLAIM',
        entitas: 'SPK',
        entitasId: created.id,
        detailPerubahan: {
          nomorSPK: created.nomorSPK,
          parent_spk_id: parentSpk.id,
          parent_nomorSPK: parentSpk.nomorSPK || null,
          vehicleId: parentSpk.vehicleId,
          vendorId: parentSpk.vendorId,
          warranty_claim_reason: cleanReason
        },
        ipAddress: getClientIp(req),
        transaction
      });

      const reloaded = await SPK.findByPk(created.id, { include: SPK_INCLUDES, transaction });
      return { status: 201, body: reloaded || created };
    });

    if (result.status === 201) {
      broadcastSpkEvent({
        type: 'CREATED',
        spk: toPlainSpk(result.body),
        actorName: req.user.nama_lengkap,
        actorRole: req.user.role
      });
    }
    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// GET /api/v1/spk/active-warranty/:vehicleId — Cek garansi aktif sebelumnya untuk kendaraan (Cost Avoidance)
router.get('/active-warranty/:vehicleId', authorizeRoles('ADMIN', 'CLIENT'), async (req, res) => {
  try {
    const vehicleId = String(req.params.vehicleId || '').trim();
    if (!vehicleId) return res.json([]);
    if (req.user.role === 'CLIENT' && String(req.user.kendaraan_id || '') !== vehicleId) {
      return res.status(403).json({
        message: 'Akses ditolak: Anda hanya dapat melihat garansi kendaraan dinas milik Anda.',
        error: 'Akses ditolak: Anda hanya dapat melihat garansi kendaraan dinas milik Anda.'
      });
    }

    const today = todayISO();
    const list = await SPK.findAll({
      where: {
        vehicleId,
        status: { [Op.in]: ['SELESAI', 'ARSIP'] },
        tanggalBerakhirGaransi: { [Op.gte]: today }
      },
      include: SPK_INCLUDES,
      order: [['tanggalBerakhirGaransi', 'DESC']]
    });

    const formatted = list.map((item) => {
      const pek = parseJSONArray(item.tabelPekerjaan)
        .map((r) => (typeof r?.jenisPekerjaan === 'string' ? r.jenisPekerjaan.trim() : ''))
        .filter(Boolean);
      return {
        id: item.id,
        nomorSPK: item.nomorSPK || '-',
        status: item.status,
        vendorName: item.vendor?.nama_bengkel || '-',
        tanggalSelesaiBengkel: item.tanggalSelesaiBengkel || null,
        masaGaransi: item.masaGaransi || null,
        tanggalBerakhirGaransi: item.tanggalBerakhirGaransi || null,
        items: pek.length > 0 ? pek : parseJSONArray(item.daftarKerusakan).filter(Boolean)
      };
    });

    return res.json(formatted);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// GET next SPK number berbasis Tanggal Laporan & konfigurasi penomoran (khusus ADMIN)
router.get('/next-number', authorizeRoles('ADMIN'), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const tanggalLaporan = typeof req.query.tanggalLaporan === 'string' ? req.query.tanggalLaporan.trim() : null;
    const tahun = req.query.tahun !== undefined ? Number(req.query.tahun) : null;
    const allocation = await allocateSPKNumber(null, { tanggalLaporan, tahun });
    return res.json({
      nextUrut: allocation.paddedUrut,
      nomorUrut: allocation.nomorUrut,
      nomorSPK: allocation.nomorSPK,
      tahun: allocation.tahun,
      config: allocation.config
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// GET semua SPK dengan Data Scoping otomatis per Role (Lapis 2)
router.get('/', authorizeRoles('ADMIN', 'VENDOR', 'CLIENT'), async (req, res) => {
  try {
    const where = {};

    if (req.user.role === 'VENDOR') {
      if (!req.user.bengkel_id) {
        return res.status(403).json({ message: 'Akun vendor belum terhubung dengan Master Bengkel.', error: 'Akun vendor belum terhubung dengan Master Bengkel.' });
      }
      where.vendorId = req.user.bengkel_id;
      where.status = { [Op.notIn]: ['PENGAJUAN', 'DITOLAK'] };
    } else if (req.user.role === 'CLIENT') {
      where.created_by = req.user.id;
    }

    const data = await SPK.findAll({
      where,
      include: SPK_INCLUDES,
      order: SPK_LIST_ORDER
    });
    res.json(sortSpkRecords(data));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/v1/spk/:id/download-pdf — Unduh PDF SPK resmi (Anti-IDOR, Status >= SPK_TERBIT untuk VENDOR/CLIENT, & Audit Trail)
router.get('/:id/download-pdf', authorizeRoles('ADMIN', 'VENDOR', 'CLIENT'), async (req, res) => {
  try {
    const spk = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES });
    if (!spk) return res.status(404).json({ error: 'SPK tidak ditemukan' });

    // 1. Cek Kepemilikan (Anti-IDOR)
    if (req.user.role === 'CLIENT' && spk.created_by !== req.user.id) {
      return res.status(403).json({
        message: 'Akses ditolak: Anda tidak memiliki izin mengunduh dokumen SPK milik pengguna lain.',
        error: 'Akses ditolak: Anda tidak memiliki izin mengunduh dokumen SPK milik pengguna lain.'
      });
    }
    if (req.user.role === 'VENDOR' && spk.vendorId !== req.user.bengkel_id) {
      return res.status(403).json({
        message: 'Akses ditolak: Dokumen SPK bukan milik bengkel Anda.',
        error: 'Akses ditolak: Dokumen SPK bukan milik bengkel Anda.'
      });
    }

    // 2. Cek Kelayakan Status Dokumen (VENDOR & CLIENT wajib >= SPK_TERBIT)
    if (['VENDOR', 'CLIENT'].includes(req.user.role) && ['PENGAJUAN', 'DITOLAK'].includes(spk.status)) {
      return res.status(403).json({
        message: 'Unduhan ditolak: Dokumen SPK resmi hanya dapat diunduh setelah berstatus SPK_TERBIT.',
        error: 'Unduhan ditolak: Dokumen SPK resmi hanya dapat diunduh setelah berstatus SPK_TERBIT.'
      });
    }

    const [pejabat, settingsRows] = await Promise.all([
      Signatory.findAll(),
      SystemSetting.findAll()
    ]);

    const kopSettings = {};
    const lembarSettings = {};
    let logoUrl = null;

    settingsRows.forEach((s) => {
      if (s.setting_key === 'LOGO_KOP_SURAT') {
        logoUrl = s.setting_value;
      } else if (s.setting_key.startsWith('LEMBAR')) {
        lembarSettings[s.setting_key] = s.setting_value;
      } else {
        kopSettings[s.setting_key] = s.setting_value;
      }
    });

    const pdfBuffer = await generateSpkPDF({
      spk,
      pejabat,
      kopSettings,
      lembarSettings,
      logoUrl
    });

    await logAudit({
      userId: req.user.id,
      aksi: 'DOWNLOAD_PDF',
      entitas: 'SPK',
      entitasId: spk.id,
      detailPerubahan: {
        status: spk.status,
        nomorSPK: spk.nomorSPK || null
      },
      ipAddress: getClientIp(req)
    });

    const safeNomor = (spk.nomorSPK || spk.id).replace(/[^a-zA-Z0-9_-]/g, '-');
    const safePlat = (spk.vehicle?.nomor_polisi || 'UNHAS').replace(/\s+/g, '-');
    const filename = `SPK_${safeNomor}_${safePlat}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.status(200).send(pdfBuffer);
  } catch (error) {
    console.error('Gagal generate PDF SPK:', error);
    return res.status(500).json({ error: 'Gagal membuat PDF SPK: ' + error.message });
  }
});

// GET /api/v1/spk/:id/download-rincian-pdf — Unduh Lampiran Rincian Biaya (Lembar 5B) eksklusif ADMIN & VENDOR
router.get('/:id/download-rincian-pdf', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    const spk = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES });
    if (!spk) return res.status(404).json({ error: 'SPK tidak ditemukan' });

    const accessError = checkSpkReadAccess(spk, req.user);
    if (accessError) {
      return res.status(403).json({ message: accessError, error: accessError });
    }
    if (['VENDOR', 'CLIENT'].includes(req.user.role) && ['PENGAJUAN', 'DITOLAK'].includes(spk.status)) {
      return res.status(403).json({
        message: 'Unduhan ditolak: Lampiran rincian biaya hanya dapat diunduh setelah SPK terbit.',
        error: 'Unduhan ditolak: Lampiran rincian biaya hanya dapat diunduh setelah SPK terbit.'
      });
    }

    const [pejabat, settingsRows] = await Promise.all([
      Signatory.findAll(),
      SystemSetting.findAll()
    ]);

    const kopSettings = {};
    let logoUrl = null;
    settingsRows.forEach((s) => {
      if (s.setting_key === 'LOGO_KOP_SURAT') logoUrl = s.setting_value;
      else if (!s.setting_key.startsWith('LEMBAR')) kopSettings[s.setting_key] = s.setting_value;
    });

    const pdfBuffer = await generateSpkRincianBiayaPDF({
      spk,
      pejabat,
      kopSettings,
      logoUrl
    });

    await logAudit({
      userId: req.user.id,
      aksi: 'DOWNLOAD_RINCIAN_5B_PDF',
      entitas: 'SPK',
      entitasId: spk.id,
      detailPerubahan: { status: spk.status, nomorSPK: spk.nomorSPK || null },
      ipAddress: getClientIp(req)
    });

    const safeNomor = (spk.nomorSPK || spk.id).replace(/[^a-zA-Z0-9_-]/g, '-');
    const safePlat = (spk.vehicle?.nomor_polisi || 'UNHAS').replace(/\s+/g, '-');
    const filename = `Lampiran5B_Biaya_${safeNomor}_${safePlat}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.status(200).send(pdfBuffer);
  } catch (error) {
    console.error('Gagal generate PDF Lampiran 5B:', error);
    return res.status(500).json({ error: 'Gagal membuat PDF Lampiran Rincian Biaya: ' + error.message });
  }
});

// PATCH /api/v1/spk/:id/repair-stage — Sub-status operasional di dalam DALAM_PERBAIKAN (DIKERJAKAN | MENUNGGU_SPAREPART | UPDATE_ETA | SIAP_DIAMBIL)
const VALID_REPAIR_STAGES = new Set(['DIKERJAKAN', 'MENUNGGU_SPAREPART', 'UPDATE_ETA', 'SIAP_DIAMBIL']);
const VALID_INDENT_REASONS = new Set([
  'STOK_KOSONG_LOKAL',
  'INDEN_PUSAT',
  'PENGIRIMAN_LUAR_KOTA',
  'MENUNGGU_KONFIRMASI_HARGA'
]);
const VALID_PHYSICAL_STATUSES = new Set(['MENGINAP_BENGKEL', 'DIPAKAI_SEMENTARA']);
const VALID_QUEUE_STATUSES = new Set(['UNIT_BELUM_DIANTAR', 'ANTRIAN_PENUH', 'DIJADWALKAN']);

router.patch('/:id/repair-stage', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    const {
      tahap_perbaikan,
      items,
      alasan_inden,
      eta_part,
      revised_eta_selesai,
      status_fisik_kendaraan,
      bukti_url,
      catatan,
      tanggal_mulai,
      tanggal_tiba
    } = req.body || {};

    const nextStage = typeof tahap_perbaikan === 'string' ? tahap_perbaikan.trim().toUpperCase() : '';
    if (!VALID_REPAIR_STAGES.has(nextStage)) {
      return res.status(400).json({
        error: 'Tahap perbaikan tidak valid (gunakan DIKERJAKAN, MENUNGGU_SPAREPART, UPDATE_ETA, atau SIAP_DIAMBIL).'
      });
    }

    const result = await sequelize.transaction(async (transaction) => {
      const spk = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES, transaction });
      if (!spk) return { status: 404, body: { error: 'SPK tidak ditemukan.' } };

      if (req.user.role === 'VENDOR' && spk.vendorId !== req.user.bengkel_id) {
        return {
          status: 403,
          body: { message: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.', error: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.' }
        };
      }
      if (spk.status !== 'DALAM_PERBAIKAN') {
        return {
          status: 400,
          body: { error: `Tahap perbaikan hanya dapat diubah saat status DALAM_PERBAIKAN (status saat ini: ${spk.status}).` }
        };
      }

      const oldStage = spk.tahap_perbaikan || 'DIKERJAKAN';
      const actorName = req.user.nama_lengkap || req.user.email;
      const nowIsoDate = todayISO();

      if (nextStage === 'UPDATE_ETA') {
        if (spk.tahap_perbaikan !== 'MENUNGGU_SPAREPART') {
          return {
            status: 400,
            body: { error: 'Pembaruan ETA hanya berlaku saat SPK sedang berstatus Menunggu Sparepart (Inden).' }
          };
        }
        const cleanEtaPart = typeof eta_part === 'string' ? eta_part.trim() : '';
        const cleanRevisedEta = typeof revised_eta_selesai === 'string' ? revised_eta_selesai.trim() : '';
        if (!ISO_DATE_RE.test(cleanEtaPart)) {
          return { status: 400, body: { error: 'Estimasi Tiba Part (ETA) baru wajib diisi dengan format YYYY-MM-DD.' } };
        }
        if (!ISO_DATE_RE.test(cleanRevisedEta)) {
          return { status: 400, body: { error: 'Estimasi Selesai Baru (Revised ETA) wajib diisi dengan format YYYY-MM-DD.' } };
        }
        if (cleanRevisedEta < cleanEtaPart) {
          return { status: 400, body: { error: 'Estimasi Selesai Baru tidak boleh lebih awal dari Estimasi Tiba Part (ETA).' } };
        }
        const cleanNote = typeof catatan === 'string' ? catatan.trim().slice(0, 500) : '';
        const prevIndent = parseJsonObjectSafe(spk.indent_info) || {};
        const prevHistory = Array.isArray(prevIndent.eta_history) ? [...prevIndent.eta_history] : [];
        const historyEntry = {
          prev_eta_part: prevIndent.eta_part || null,
          new_eta_part: cleanEtaPart,
          prev_revised_eta: prevIndent.revised_eta_selesai || null,
          new_revised_eta: cleanRevisedEta,
          reason: cleanNote || null,
          updated_at: new Date().toISOString(),
          actor_name: actorName,
          actor_role: req.user.role
        };
        const nextHistory = [...prevHistory, historyEntry];
        const nextIndentInfo = {
          ...prevIndent,
          eta_part: cleanEtaPart,
          revised_eta_selesai: cleanRevisedEta,
          eta_history: nextHistory
        };

        const logs = parseJSONArray(spk.riwayat_tahap_perbaikan).map((entry) => ({ ...entry }));
        for (let i = logs.length - 1; i >= 0; i--) {
          if (logs[i] && logs[i].tahap === 'MENUNGGU_SPAREPART' && !logs[i].ended_at) {
            logs[i] = {
              ...logs[i],
              eta_part: cleanEtaPart,
              revised_eta_selesai: cleanRevisedEta,
              eta_history: nextHistory
            };
            break;
          }
        }

        await spk.update({
          indent_info: nextIndentInfo,
          riwayat_tahap_perbaikan: logs,
          updated_by: req.user.id
        }, { transaction });

        await logAudit({
          userId: req.user.id,
          aksi: 'UPDATE_INDENT_ETA',
          entitas: 'SPK',
          entitasId: spk.id,
          detailPerubahan: {
            nomorSPK: spk.nomorSPK || null,
            ...historyEntry
          },
          ipAddress: getClientIp(req),
          transaction
        });

        const reloaded = await spk.reload({ include: SPK_INCLUDES, transaction });
        return { status: 200, body: reloaded };
      }

      const updates = {
        tahap_perbaikan: nextStage,
        updated_by: req.user.id
      };

      if (nextStage === 'MENUNGGU_SPAREPART') {
        const cleanedItems = Array.isArray(items)
          ? items.map((x) => (typeof x === 'string' ? x.trim().slice(0, 200) : '')).filter(Boolean)
          : [];
        if (cleanedItems.length === 0) {
          return { status: 400, body: { error: 'Minimal 1 nama/spesifikasi item sparepart yang dipesan wajib diisi.' } };
        }
        if (cleanedItems.length > 20) {
          return { status: 400, body: { error: 'Daftar sparepart inden maksimal 20 item.' } };
        }

        const reasonCode = typeof alasan_inden === 'string' ? alasan_inden.trim().toUpperCase() : '';
        if (!VALID_INDENT_REASONS.has(reasonCode)) {
          return { status: 400, body: { error: 'Alasan inden wajib dipilih.' } };
        }

        const cleanEtaPart = typeof eta_part === 'string' ? eta_part.trim() : '';
        const cleanRevisedEta = typeof revised_eta_selesai === 'string' ? revised_eta_selesai.trim() : '';
        if (!ISO_DATE_RE.test(cleanEtaPart)) {
          return { status: 400, body: { error: 'Estimasi Tiba Part (ETA) wajib diisi dengan format YYYY-MM-DD.' } };
        }
        if (!ISO_DATE_RE.test(cleanRevisedEta)) {
          return { status: 400, body: { error: 'Estimasi Selesai Baru (Revised ETA) wajib diisi dengan format YYYY-MM-DD.' } };
        }
        if (cleanRevisedEta < cleanEtaPart) {
          return { status: 400, body: { error: 'Estimasi Selesai Baru tidak boleh lebih awal dari Estimasi Tiba Part (ETA).' } };
        }

        const physCode = typeof status_fisik_kendaraan === 'string' ? status_fisik_kendaraan.trim().toUpperCase() : '';
        if (!VALID_PHYSICAL_STATUSES.has(physCode)) {
          return { status: 400, body: { error: 'Status Fisik Kendaraan wajib dipilih (Menginap di Bengkel atau Dipakai Sementara).' } };
        }

        const cleanBuktiUrl = typeof bukti_url === 'string' ? bukti_url.trim() : '';
        if (cleanBuktiUrl && !isValidSafeUrl(cleanBuktiUrl)) {
          return { status: 400, body: { error: 'URL bukti pemesanan sparepart tidak valid.' } };
        }

        const cleanStartIso = (typeof tanggal_mulai === 'string' && ISO_DATE_RE.test(tanggal_mulai.trim()))
          ? tanggal_mulai.trim()
          : nowIsoDate;
        const cleanNote = typeof catatan === 'string' ? catatan.trim().slice(0, 500) : '';

        // Close any previous open indent entry before opening a new one
        const { logs } = closeOpenIndentLogs(spk.riwayat_tahap_perbaikan, cleanStartIso, actorName);
        const newIndentEntry = {
          id: randomUUID(),
          tahap: 'MENUNGGU_SPAREPART',
          started_at: cleanStartIso,
          ended_at: null,
          durasi_hari: null,
          items: cleanedItems,
          alasan_inden: reasonCode,
          eta_part: cleanEtaPart,
          revised_eta_selesai: cleanRevisedEta,
          status_fisik_kendaraan: physCode,
          bukti_url: cleanBuktiUrl || null,
          catatan: cleanNote || null,
          actor_name: actorName,
          actor_role: req.user.role
        };

        logs.push(newIndentEntry);
        updates.indent_info = {
          items: cleanedItems,
          alasan_inden: reasonCode,
          eta_part: cleanEtaPart,
          revised_eta_selesai: cleanRevisedEta,
          status_fisik_kendaraan: physCode,
          bukti_url: cleanBuktiUrl || null,
          catatan: cleanNote || null,
          started_at: cleanStartIso
        };
        updates.riwayat_tahap_perbaikan = logs;
      } else {
        // DIKERJAKAN (Part Tiba -> Lanjut) or SIAP_DIAMBIL
        const cleanEndIso = (typeof tanggal_tiba === 'string' && ISO_DATE_RE.test(tanggal_tiba.trim()))
          ? tanggal_tiba.trim()
          : nowIsoDate;
        const { logs } = closeOpenIndentLogs(spk.riwayat_tahap_perbaikan, cleanEndIso, actorName);
        const cleanNote = typeof catatan === 'string' ? catatan.trim().slice(0, 500) : '';
        logs.push({
          id: randomUUID(),
          tahap: nextStage,
          started_at: cleanEndIso,
          ended_at: null,
          catatan: cleanNote || null,
          actor_name: actorName,
          actor_role: req.user.role
        });
        updates.indent_info = null;
        updates.riwayat_tahap_perbaikan = logs;
      }

      await spk.update(updates, { transaction });

      await logAudit({
        userId: req.user.id,
        aksi: 'UPDATE_REPAIR_STAGE',
        entitas: 'SPK',
        entitasId: spk.id,
        detailPerubahan: {
          nomorSPK: spk.nomorSPK || null,
          tahap_sebelum: oldStage,
          tahap_sesudah: nextStage,
          indent_info: updates.indent_info || null
        },
        ipAddress: getClientIp(req),
        transaction
      });

      const reloaded = await spk.reload({ include: SPK_INCLUDES, transaction });
      return { status: 200, body: reloaded };
    });

    if (result.status === 200) {
      broadcastSpkEvent({
        type: 'UPDATED',
        spk: toPlainSpk(result.body),
        actorName: req.user.nama_lengkap,
        actorRole: req.user.role
      });
    }
    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// PATCH /api/v1/spk/:id/queue-status — Konfirmasi antrean ringan saat SPK_TERBIT (UNIT_BELUM_DIANTAR | ANTRIAN_PENUH | DIJADWALKAN)
router.patch('/:id/queue-status', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    const { status_antrean, catatan_antrean, tanggal_rencana_masuk } = req.body || {};
    const rawCode = status_antrean ? String(status_antrean).trim().toUpperCase() : '';
    if (rawCode && !VALID_QUEUE_STATUSES.has(rawCode)) {
      return res.status(400).json({
        error: 'Status antrean tidak valid (gunakan UNIT_BELUM_DIANTAR, ANTRIAN_PENUH, atau DIJADWALKAN).'
      });
    }
    const cleanNote = typeof catatan_antrean === 'string' ? catatan_antrean.trim().slice(0, 250) : '';
    const cleanPlanDate = typeof tanggal_rencana_masuk === 'string' ? tanggal_rencana_masuk.trim() : '';
    if (cleanPlanDate && !ISO_DATE_RE.test(cleanPlanDate)) {
      return res.status(400).json({ error: 'Format Tanggal Rencana Masuk harus YYYY-MM-DD.' });
    }
    if (rawCode === 'DIJADWALKAN' && !cleanPlanDate) {
      return res.status(400).json({ error: 'Tanggal Rencana Masuk wajib diisi saat memilih status Sudah Dijadwalkan Masuk.' });
    }
    const resolvedPlanDate = rawCode === 'DIJADWALKAN' ? cleanPlanDate : null;

    const result = await sequelize.transaction(async (transaction) => {
      const spk = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES, transaction });
      if (!spk) return { status: 404, body: { error: 'SPK tidak ditemukan.' } };

      if (req.user.role === 'VENDOR' && spk.vendorId !== req.user.bengkel_id) {
        return {
          status: 403,
          body: { message: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.', error: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.' }
        };
      }
      if (spk.status !== 'SPK_TERBIT') {
        return {
          status: 400,
          body: { error: 'Konfirmasi antrean hanya berlaku saat status SPK_TERBIT (belum masuk bengkel).' }
        };
      }

      await spk.update({
        status_antrean: rawCode || null,
        catatan_antrean: cleanNote || null,
        tanggal_rencana_masuk: resolvedPlanDate,
        updated_by: req.user.id
      }, { transaction });

      await logAudit({
        userId: req.user.id,
        aksi: 'UPDATE_QUEUE_STATUS',
        entitas: 'SPK',
        entitasId: spk.id,
        detailPerubahan: {
          nomorSPK: spk.nomorSPK || null,
          status_antrean: rawCode || null,
          tanggal_rencana_masuk: resolvedPlanDate,
          catatan_antrean: cleanNote || null
        },
        ipAddress: getClientIp(req),
        transaction
      });

      const reloaded = await spk.reload({ include: SPK_INCLUDES, transaction });
      return { status: 200, body: reloaded };
    });

    if (result.status === 200) {
      broadcastSpkEvent({
        type: 'UPDATED',
        spk: toPlainSpk(result.body),
        actorName: req.user.nama_lengkap,
        actorRole: req.user.role
      });
    }
    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/spk/:id/change-orders — Ajukan Tambahan Pekerjaan / Biaya (Change Order / Supplement Approval)
router.post('/:id/change-orders', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    const { alasan_tambahan, items, foto_temuan_url } = req.body || {};
    const cleanReason = typeof alasan_tambahan === 'string' ? alasan_tambahan.trim() : '';
    if (cleanReason.length < 3) {
      return res.status(400).json({ error: 'Alasan / temuan kerusakan tambahan wajib diisi (minimal 3 karakter).' });
    }
    if (cleanReason.length > 1000) {
      return res.status(400).json({ error: 'Alasan tambahan maksimal 1000 karakter.' });
    }
    const cleanFotoTemuan = typeof foto_temuan_url === 'string' ? foto_temuan_url.trim() : '';
    if (cleanFotoTemuan && !isValidSafeUrl(cleanFotoTemuan)) {
      return res.status(400).json({ error: 'URL foto temuan kerusakan tidak valid.' });
    }

    const result = await sequelize.transaction(async (transaction) => {
      const spk = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES, transaction });
      if (!spk) return { status: 404, body: { error: 'SPK tidak ditemukan.' } };

      if (req.user.role === 'VENDOR' && spk.vendorId !== req.user.bengkel_id) {
        return {
          status: 403,
          body: { message: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.', error: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.' }
        };
      }
      if (spk.status !== 'DALAM_PERBAIKAN') {
        return {
          status: 400,
          body: { error: `Pengajuan tambahan pekerjaan/biaya hanya berlaku saat status DALAM_PERBAIKAN (status saat ini: ${spk.status}).` }
        };
      }

      const tarifJasaPersen = resolveVendorTarifJasa(spk.vendor);
      const { error: normErr, rows: normalizedItems } = normalizeTabelPekerjaan(items, {
        tarifJasaPersen,
        maxRows: 30
      });
      if (normErr) return { status: 400, body: { error: normErr } };
      if (normalizedItems.length === 0) {
        return { status: 400, body: { error: 'Minimal 1 rincian item pekerjaan tambahan wajib diisi.' } };
      }

      const { summary } = computeBillingSummary(normalizedItems, { tarifJasaPersen });
      if (!summary || summary.grandTotal <= 0) {
        return { status: 400, body: { error: 'Total estimasi biaya tambahan harus lebih besar dari Rp 0.' } };
      }

      const existingOrders = parseJSONArray(spk.change_orders);
      const previousStage = spk.tahap_perbaikan && spk.tahap_perbaikan !== 'MENUNGGU_PERSETUJUAN'
        ? spk.tahap_perbaikan
        : 'DIKERJAKAN';
      const nowIso = new Date().toISOString();
      const newOrder = {
        id: randomUUID(),
        status: 'PENDING',
        alasan_tambahan: cleanReason,
        foto_temuan_url: cleanFotoTemuan || null,
        items: normalizedItems,
        tarifJasaPersen,
        subtotalSparepart: summary.subtotalSparepart,
        subtotalJasa: summary.subtotalJasa,
        totalEstimasi: summary.grandTotal,
        butuhVerifikasiPejabat: summary.grandTotal > CHANGE_ORDER_PEJABAT_THRESHOLD,
        previous_stage: previousStage,
        requested_by_id: req.user.id,
        requested_by_name: req.user.nama_lengkap || req.user.email,
        requested_by_role: req.user.role,
        requested_at: nowIso,
        decided_by_id: null,
        decided_by_name: null,
        decided_at: null,
        decision_note: null,
        pejabat_verified: false,
        merged_to_tabel: false
      };

      const updatedOrders = [...existingOrders, newOrder];
      await spk.update({
        change_orders: updatedOrders,
        tahap_perbaikan: 'MENUNGGU_PERSETUJUAN',
        updated_by: req.user.id
      }, { transaction });

      await logAudit({
        userId: req.user.id,
        aksi: 'CHANGE_ORDER_REQUEST',
        entitas: 'SPK',
        entitasId: spk.id,
        detailPerubahan: {
          nomorSPK: spk.nomorSPK || null,
          change_order_id: newOrder.id,
          total_estimasi: newOrder.totalEstimasi,
          butuh_verifikasi_pejabat: newOrder.butuhVerifikasiPejabat,
          item_count: normalizedItems.length,
          alasan_tambahan: cleanReason
        },
        ipAddress: getClientIp(req),
        transaction
      });

      const reloaded = await spk.reload({ include: SPK_INCLUDES, transaction });
      return { status: 201, body: reloaded, changeOrder: newOrder };
    });

    if (result.status === 201) {
      broadcastSpkEvent({
        type: 'UPDATED',
        spk: toPlainSpk(result.body),
        actorName: req.user.nama_lengkap,
        actorRole: req.user.role
      });
    }
    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// PATCH /api/v1/spk/:id/change-orders/:coId — Persetujuan / Penolakan Change Order (Eksklusif ADMIN + verifikasi pejabat > Rp 2 Jt)
router.patch('/:id/change-orders/:coId', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const { decision, decision_note, pejabat_verified, merge_to_tabel = true } = req.body || {};
    const normalizedDecision = typeof decision === 'string' ? decision.trim().toUpperCase() : '';
    if (!['APPROVED', 'REJECTED'].includes(normalizedDecision)) {
      return res.status(400).json({ error: 'Keputusan tidak valid (gunakan APPROVED atau REJECTED).' });
    }
    const cleanNote = typeof decision_note === 'string' ? decision_note.trim().slice(0, 1000) : '';
    if (normalizedDecision === 'REJECTED' && cleanNote.length < 3) {
      return res.status(400).json({ error: 'Alasan penolakan tambahan biaya wajib diisi (minimal 3 karakter).' });
    }

    const result = await sequelize.transaction(async (transaction) => {
      const spk = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES, transaction });
      if (!spk) return { status: 404, body: { error: 'SPK tidak ditemukan.' } };

      if (spk.status === 'ARSIP') {
        return { status: 403, body: { error: 'SPK sudah berstatus ARSIP dan terkunci permanen.' } };
      }

      const existingOrders = parseJSONArray(spk.change_orders).map((c) => ({ ...c }));
      const idx = existingOrders.findIndex((c) => c && String(c.id) === String(req.params.coId));
      if (idx === -1) {
        return { status: 404, body: { error: 'Pengajuan tambahan biaya tidak ditemukan pada SPK ini.' } };
      }

      const targetOrder = existingOrders[idx];
      if (targetOrder.status !== 'PENDING') {
        return { status: 400, body: { error: `Pengajuan tambahan biaya ini sudah diputuskan sebelumnya (${targetOrder.status}).` } };
      }

      if (normalizedDecision === 'APPROVED' && targetOrder.butuhVerifikasiPejabat && pejabat_verified !== true) {
        return {
          status: 400,
          body: {
            error: `Estimasi tambahan Rp ${Number(targetOrder.totalEstimasi).toLocaleString('id-ID')} melebihi batas Rp 2.000.000. Centang konfirmasi verifikasi pejabat berwenang terlebih dahulu.`
          }
        };
      }

      const nowIso = new Date().toISOString();
      const shouldMerge = normalizedDecision === 'APPROVED' && merge_to_tabel !== false;

      existingOrders[idx] = {
        ...targetOrder,
        status: normalizedDecision,
        decided_by_id: req.user.id,
        decided_by_name: req.user.nama_lengkap || req.user.email,
        decided_at: nowIso,
        decision_note: cleanNote || null,
        pejabat_verified: Boolean(pejabat_verified),
        merged_to_tabel: shouldMerge
      };

      const updates = {
        change_orders: existingOrders,
        updated_by: req.user.id
      };

      if (shouldMerge && Array.isArray(targetOrder.items) && targetOrder.items.length > 0) {
        const currentTabel = parseJSONArray(spk.tabelPekerjaan);
        const mergedTabel = [...currentTabel, ...targetOrder.items].slice(0, 100);
        const tarifJasaPersen = resolveVendorTarifJasa(spk.vendor);
        const prevBilling = extractBillingTotals(spk.rincian_biaya, currentTabel);
        const { hasCostData, summary } = computeBillingSummary(mergedTabel, {
          tarifJasaPersen,
          ringkasan: prevBilling.ringkasan,
          existingPajak: prevBilling.pajak
        });
        updates.tabelPekerjaan = mergedTabel;
        updates.tabelPekerjaanType = 'Otomatis';
        if (hasCostData) {
          updates.rincian_biaya = summary;
        }
      }

      const hasOtherPending = existingOrders.some((c) => c && c.status === 'PENDING');
      if (!hasOtherPending && spk.tahap_perbaikan === 'MENUNGGU_PERSETUJUAN') {
        updates.tahap_perbaikan = targetOrder.previous_stage || 'DIKERJAKAN';
      }

      await spk.update(updates, { transaction });

      await logAudit({
        userId: req.user.id,
        aksi: normalizedDecision === 'APPROVED' ? 'CHANGE_ORDER_APPROVE' : 'CHANGE_ORDER_REJECT',
        entitas: 'SPK',
        entitasId: spk.id,
        detailPerubahan: {
          nomorSPK: spk.nomorSPK || null,
          change_order_id: targetOrder.id,
          decision: normalizedDecision,
          total_estimasi: targetOrder.totalEstimasi,
          butuh_verifikasi_pejabat: Boolean(targetOrder.butuhVerifikasiPejabat),
          pejabat_verified: Boolean(pejabat_verified),
          merged_to_tabel: shouldMerge,
          decision_note: cleanNote || null
        },
        ipAddress: getClientIp(req),
        transaction
      });

      const reloaded = await spk.reload({ include: SPK_INCLUDES, transaction });
      return { status: 200, body: reloaded };
    });

    if (result.status === 200) {
      broadcastSpkEvent({
        type: 'UPDATED',
        spk: toPlainSpk(result.body),
        actorName: req.user.nama_lengkap,
        actorRole: req.user.role
      });
    }
    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// PATCH /api/v1/spk/:id/nota — Unggah Nota Susulan + Anti Double Billing Nomor Nota (VENDOR & ADMIN)
router.patch('/:id/nota', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    const { nota_url, nomor_nota, tanggal_nota, confirmDuplicateNota } = req.body || {};

    const result = await sequelize.transaction(async (transaction) => {
      const spk = await SPK.findByPk(req.params.id, {
        include: SPK_INCLUDES,
        transaction
      });
      if (!spk) return { status: 404, body: { error: 'SPK tidak ditemukan.' } };

      if (spk.status === 'ARSIP') {
        return {
          status: 403,
          body: { message: 'Data SPK sudah berstatus ARSIP dan terkunci permanen.', error: 'Data SPK sudah berstatus ARSIP dan terkunci permanen.' }
        };
      }

      if (req.user.role === 'VENDOR') {
        if (spk.vendorId !== req.user.bengkel_id) {
          return {
            status: 403,
            body: { message: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.', error: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.' }
          };
        }
        if (!['DALAM_PERBAIKAN', 'SELESAI'].includes(spk.status)) {
          return {
            status: 400,
            body: { error: `Unggah nota hanya diperbolehkan saat status DALAM_PERBAIKAN atau SELESAI (status saat ini: ${spk.status}).` }
          };
        }
      }

      const trimmedUrl = typeof nota_url === 'string' ? nota_url.trim() : '';
      if (!trimmedUrl || !isValidSafeUrl(trimmedUrl)) {
        return { status: 400, body: { error: 'Dokumen / foto nota perbaikan yang valid wajib diunggah.' } };
      }

      const trimmedNomor = typeof nomor_nota === 'string' ? nomor_nota.trim().slice(0, 100) : '';
      const trimmedTanggal = typeof tanggal_nota === 'string' ? tanggal_nota.trim() : '';
      if (trimmedTanggal && !ISO_DATE_RE.test(trimmedTanggal)) {
        return { status: 400, body: { error: 'Format Tanggal Nota harus YYYY-MM-DD.' } };
      }

      let duplicateConfirmed = false;
      if (trimmedNomor && spk.vendorId) {
        const dup = await checkDuplicateNomorNota({
          nomorNota: trimmedNomor,
          vendorId: spk.vendorId,
          excludeSpkId: spk.id,
          transaction
        });
        if (dup) {
          if (req.user.role !== 'ADMIN' || confirmDuplicateNota !== true) {
            return {
              status: 409,
              body: {
                error: `Nomor Nota "${trimmedNomor}" sudah pernah digunakan pada SPK ${dup.nomorSPK} (${dup.nomorPolisi}) untuk bengkel yang sama. Periksa kembali untuk mencegah penagihan ganda (double billing).`,
                duplicateSpk: dup,
                requiresConfirmation: req.user.role === 'ADMIN'
              }
            };
          }
          duplicateConfirmed = true;
        }
      }

      await spk.update({
        nota_url: trimmedUrl,
        nomor_nota: trimmedNomor || spk.nomor_nota || null,
        tanggal_nota: trimmedTanggal || spk.tanggal_nota || null,
        override_tanpa_nota: false,
        updated_by: req.user.id
      }, { transaction });

      await logAudit({
        userId: req.user.id,
        aksi: 'UPLOAD_NOTA_SUSULAN',
        entitas: 'SPK',
        entitasId: spk.id,
        detailPerubahan: {
          status: spk.status,
          nomorSPK: spk.nomorSPK || null,
          nomor_nota: trimmedNomor || null,
          tanggal_nota: trimmedTanggal || null,
          duplicate_nota_confirmed: duplicateConfirmed
        },
        ipAddress: getClientIp(req),
        transaction
      });

      const reloaded = await spk.reload({ include: SPK_INCLUDES, transaction });
      return { status: 200, body: reloaded };
    });

    if (result.status === 200) {
      broadcastSpkEvent({
        type: 'UPDATED',
        spk: toPlainSpk(result.body),
        actorName: req.user.nama_lengkap,
        actorRole: req.user.role
      });
    }
    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// GET /api/v1/spk/trash — Daftar SPK yang di-soft-delete agar dapat dipulihkan Admin (Zero Data Loss)
router.get('/trash', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const deletedList = await SPK.findAll({
      where: { deletedAt: { [Op.ne]: null } },
      paranoid: false,
      include: SPK_INCLUDES,
      order: [['deletedAt', 'DESC']]
    });
    return res.json(deletedList);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/spk/:id/restore — Pulihkan SPK dari status soft-delete (Eksklusif ADMIN)
router.post('/:id/restore', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const result = await sequelize.transaction(async (transaction) => {
      const spk = await SPK.findByPk(req.params.id, {
        paranoid: false,
        include: SPK_INCLUDES,
        transaction
      });
      if (!spk) {
        return { status: 404, body: { error: 'SPK tidak ditemukan.' } };
      }
      if (!spk.deletedAt) {
        return { status: 400, body: { error: 'SPK masih aktif dan tidak berada di daftar terhapus.' } };
      }

      await spk.restore({ transaction });
      await logAudit({
        userId: req.user.id,
        aksi: 'RESTORE_SPK',
        entitas: 'SPK',
        entitasId: spk.id,
        detailPerubahan: {
          nomorSPK: spk.nomorSPK || null,
          status: spk.status
        },
        ipAddress: getClientIp(req),
        transaction
      });

      const reloaded = await spk.reload({ include: SPK_INCLUDES, transaction });
      return { status: 200, body: reloaded };
    });

    if (result.status === 200) {
      broadcastSpkEvent({
        type: 'RESTORED',
        spk: toPlainSpk(result.body),
        actorName: req.user.nama_lengkap,
        actorRole: req.user.role
      });
    }
    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// GET satu SPK by id dengan pengecekan Anti-IDOR
router.get('/:id', authorizeRoles('ADMIN', 'VENDOR', 'CLIENT'), async (req, res) => {
  try {
    const data = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES });
    if (!data) return res.status(404).json({ error: 'SPK tidak ditemukan' });

    const accessError = checkSpkReadAccess(data, req.user);
    if (accessError) {
      return res.status(403).json({ message: accessError, error: accessError });
    }

    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const buildUpdatedChatMeta = (prevMetaRaw, { senderRole, senderName, preview }) => {
  const prev = parseJsonObjectSafe(prevMetaRaw) || {};
  const nowIso = new Date().toISOString();
  return {
    total_count: (Number(prev.total_count) || 0) + 1,
    last_message_at: nowIso,
    last_message_by: senderName || senderRole,
    last_message_role: senderRole,
    last_message_preview: String(preview || '').slice(0, 120),
    unread_admin: senderRole === 'ADMIN' ? 0 : (Number(prev.unread_admin) || 0) + 1,
    unread_vendor: senderRole === 'VENDOR' ? 0 : (Number(prev.unread_vendor) || 0) + 1,
    unread_client: senderRole === 'CLIENT' ? 0 : (Number(prev.unread_client) || 0) + 1,
    read_at_admin: senderRole === 'ADMIN' ? nowIso : (prev.read_at_admin || null),
    read_at_vendor: senderRole === 'VENDOR' ? nowIso : (prev.read_at_vendor || null),
    read_at_client: senderRole === 'CLIENT' ? nowIso : (prev.read_at_client || null)
  };
};

// GET /api/v1/spk/:id/vendor-notes — Riwayat log komunikasi 2-arah (Bengkel Rekanan ↔ Admin Rektorat)
router.get('/:id/vendor-notes', authorizeRoles('ADMIN', 'VENDOR', 'CLIENT'), async (req, res) => {
  try {
    const spk = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES });
    if (!spk) return res.status(404).json({ error: 'SPK tidak ditemukan' });

    const accessError = checkSpkReadAccess(spk, req.user);
    if (accessError) {
      return res.status(403).json({ message: accessError, error: accessError });
    }

    const [vendorLogs, adminLogs] = await Promise.all([
      AuditLog.findAll({
        where: { entitas: 'SPK', entitas_id: spk.id, aksi: 'VENDOR_NOTE' },
        order: [['created_at', 'DESC']]
      }),
      AuditLog.findAll({
        where: { entitas: 'SPK', entitas_id: spk.id, aksi: 'ADMIN_NOTE' },
        order: [['created_at', 'DESC']]
      })
    ]);

    const combinedLogs = [...(vendorLogs || []), ...(adminLogs || [])];
    const notes = combinedLogs
      .map((row) => {
        const plain = toPlainSpk(row);
        const detail = plain.detail_perubahan || {};
        const role = detail.penulis_role || (plain.aksi === 'ADMIN_NOTE' ? 'ADMIN' : 'VENDOR');
        return {
          id: plain.id,
          aksi: plain.aksi,
          status: detail.status || spk.status,
          catatan_kendala: detail.catatan_kendala || '',
          estimasi_biaya_tambahan: detail.estimasi_biaya_tambahan ?? null,
          estimasi_selesai: detail.estimasi_selesai || null,
          penulis: detail.penulis || (role === 'ADMIN' ? 'Admin Rektorat' : 'Bengkel Rekanan'),
          penulis_role: role,
          created_at: plain.created_at || plain.createdAt || null
        };
      })
      .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

    return res.json(notes);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/spk/:id/vendor-notes/read — Tandai seluruh pesan catatan pada SPK telah dibaca oleh peran aktif
router.post('/:id/vendor-notes/read', authorizeRoles('ADMIN', 'VENDOR', 'CLIENT'), async (req, res) => {
  try {
    const spk = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES });
    if (!spk) return res.status(404).json({ error: 'SPK tidak ditemukan' });

    const accessError = checkSpkReadAccess(spk, req.user);
    if (accessError) {
      return res.status(403).json({ message: accessError, error: accessError });
    }

    const prev = parseJsonObjectSafe(spk.chat_meta) || {};
    const nowIso = new Date().toISOString();
    const roleKey = req.user.role === 'ADMIN' ? 'admin' : req.user.role === 'VENDOR' ? 'vendor' : 'client';
    const nextMeta = {
      ...prev,
      [`unread_${roleKey}`]: 0,
      [`read_at_${roleKey}`]: nowIso
    };

    await spk.update({ chat_meta: nextMeta });
    return res.json({ id: spk.id, chat_meta: nextMeta });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/spk/:id/vendor-note — Bengkel mencatat kendala/estimasi tambahan tanpa rollback status sepihak
router.post('/:id/vendor-note', authorizeRoles('VENDOR'), async (req, res) => {
  try {
    const spk = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES });
    if (!spk) return res.status(404).json({ error: 'SPK tidak ditemukan' });

    if (spk.vendorId !== req.user.bengkel_id) {
      return res.status(403).json({
        message: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.',
        error: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.'
      });
    }

    if (!['SPK_TERBIT', 'DALAM_PERBAIKAN'].includes(spk.status)) {
      return res.status(400).json({
        error: `Catatan kendala bengkel hanya dapat ditambahkan saat status SPK_TERBIT atau DALAM_PERBAIKAN (status saat ini: ${spk.status}).`
      });
    }

    const { catatan_kendala, estimasi_biaya_tambahan, estimasi_selesai } = req.body || {};
    const trimmedNote = typeof catatan_kendala === 'string' ? catatan_kendala.trim() : '';
    if (!trimmedNote) {
      return res.status(400).json({ error: 'Catatan kendala / progres bengkel wajib diisi.' });
    }
    if (trimmedNote.length > 1000) {
      return res.status(400).json({ error: 'Catatan kendala maksimal 1000 karakter.' });
    }

    let parsedExtraCost = null;
    if (estimasi_biaya_tambahan !== undefined && estimasi_biaya_tambahan !== null && estimasi_biaya_tambahan !== '') {
      const numericCost = Number(estimasi_biaya_tambahan);
      if (!Number.isFinite(numericCost) || numericCost < 0) {
        return res.status(400).json({ error: 'Estimasi biaya tambahan harus berupa angka >= 0.' });
      }
      parsedExtraCost = numericCost;
    }

    const trimmedEstDate = typeof estimasi_selesai === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(estimasi_selesai.trim())
      ? estimasi_selesai.trim()
      : null;

    const notePayload = {
      status: spk.status,
      catatan_kendala: trimmedNote,
      estimasi_biaya_tambahan: parsedExtraCost,
      estimasi_selesai: trimmedEstDate,
      penulis: req.user.nama_lengkap || req.user.email,
      penulis_role: 'VENDOR'
    };

    const createdLog = await logAudit({
      userId: req.user.id,
      aksi: 'VENDOR_NOTE',
      entitas: 'SPK',
      entitasId: spk.id,
      detailPerubahan: notePayload,
      ipAddress: getClientIp(req)
    });

    const nextChatMeta = buildUpdatedChatMeta(spk.chat_meta, {
      senderRole: 'VENDOR',
      senderName: notePayload.penulis,
      preview: trimmedNote
    });
    await spk.update({ chat_meta: nextChatMeta });

    const responseNote = {
      id: createdLog?.id || null,
      aksi: 'VENDOR_NOTE',
      ...notePayload,
      chat_meta: nextChatMeta,
      created_at: createdLog?.created_at || new Date().toISOString()
    };

    broadcastSpkEvent({
      type: 'VENDOR_NOTE',
      spk: toPlainSpk(spk),
      note: responseNote,
      actorName: req.user.nama_lengkap,
      actorRole: req.user.role
    });

    return res.status(201).json(responseNote);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/spk/:id/admin-note — Admin Rektorat mengirim balasan/instruksi komunikasi 2-arah ke Bengkel & Sopir
router.post('/:id/admin-note', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const spk = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES });
    if (!spk) return res.status(404).json({ error: 'SPK tidak ditemukan' });

    if (spk.status === 'ARSIP') {
      return res.status(400).json({ error: 'SPK sudah berstatus ARSIP (terkunci). Tidak dapat mengirim catatan baru.' });
    }

    const { catatan_kendala } = req.body || {};
    const trimmedNote = typeof catatan_kendala === 'string' ? catatan_kendala.trim() : '';
    if (!trimmedNote) {
      return res.status(400).json({ error: 'Isi pesan / balasan Admin wajib diisi.' });
    }
    if (trimmedNote.length > 1000) {
      return res.status(400).json({ error: 'Pesan maksimal 1000 karakter.' });
    }

    const notePayload = {
      status: spk.status,
      catatan_kendala: trimmedNote,
      estimasi_biaya_tambahan: null,
      estimasi_selesai: null,
      penulis: req.user.nama_lengkap || req.user.email,
      penulis_role: 'ADMIN'
    };

    const createdLog = await logAudit({
      userId: req.user.id,
      aksi: 'ADMIN_NOTE',
      entitas: 'SPK',
      entitasId: spk.id,
      detailPerubahan: notePayload,
      ipAddress: getClientIp(req)
    });

    const nextChatMeta = buildUpdatedChatMeta(spk.chat_meta, {
      senderRole: 'ADMIN',
      senderName: notePayload.penulis,
      preview: trimmedNote
    });
    await spk.update({ chat_meta: nextChatMeta });

    const responseNote = {
      id: createdLog?.id || null,
      aksi: 'ADMIN_NOTE',
      ...notePayload,
      chat_meta: nextChatMeta,
      created_at: createdLog?.created_at || new Date().toISOString()
    };

    broadcastSpkEvent({
      type: 'VENDOR_NOTE',
      spk: toPlainSpk(spk),
      note: responseNote,
      actorName: req.user.nama_lengkap,
      actorRole: req.user.role
    });

    return res.status(201).json(responseNote);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// GET /api/v1/spk/:id/pekerjaan-history — Riwayat penyesuaian Tabel Pekerjaan Lembar 5 (Before vs After)
router.get('/:id/pekerjaan-history', authorizeRoles('ADMIN', 'VENDOR', 'CLIENT'), async (req, res) => {
  try {
    const spk = await SPK.findByPk(req.params.id, { include: SPK_INCLUDES });
    if (!spk) return res.status(404).json({ error: 'SPK tidak ditemukan' });

    const accessError = checkSpkReadAccess(spk, req.user);
    if (accessError) {
      return res.status(403).json({ message: accessError, error: accessError });
    }

    const logs = await AuditLog.findAll({
      where: { entitas: 'SPK', entitas_id: spk.id, aksi: 'UPDATE_TABEL_PEKERJAAN' },
      order: [['created_at', 'DESC']]
    });

    const history = logs.map((row) => {
      const plain = toPlainSpk(row);
      const detail = plain.detail_perubahan || {};
      return {
        id: plain.id,
        sebelum: Array.isArray(detail.sebelum) ? detail.sebelum : [],
        sesudah: Array.isArray(detail.sesudah) ? detail.sesudah : [],
        alasan_perubahan: detail.alasan_perubahan || null,
        actor_name: detail.actor_name || 'Pengguna',
        actor_role: detail.actor_role || null,
        status: detail.status || spk.status,
        created_at: plain.created_at || plain.createdAt || null
      };
    });

    return res.json(history);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// PATCH /api/v1/spk/:id/tabel-pekerjaan — Penyesuaian Tabel Pekerjaan Lembar 5 (VENDOR lapangan & ADMIN monitoring/koreksi)
router.patch('/:id/tabel-pekerjaan', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    const { tabelPekerjaan, alasan_perubahan } = req.body || {};

    const result = await sequelize.transaction(async (transaction) => {
      const spk = await SPK.findByPk(req.params.id, {
        include: SPK_INCLUDES,
        transaction
      });
      if (!spk) {
        return { status: 404, body: { error: 'SPK tidak ditemukan' } };
      }

      if (spk.status === 'ARSIP') {
        return {
          status: 403,
          body: { message: 'Data SPK sudah berstatus ARSIP dan terkunci permanen.', error: 'Data SPK sudah berstatus ARSIP dan terkunci permanen.' }
        };
      }

      if (req.user.role === 'VENDOR') {
        if (spk.vendorId !== req.user.bengkel_id) {
          return {
            status: 403,
            body: { message: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.', error: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.' }
          };
        }
        if (!['SPK_TERBIT', 'DALAM_PERBAIKAN'].includes(spk.status)) {
          return {
            status: 400,
            body: { error: `Penyesuaian Tabel Pekerjaan oleh bengkel hanya diperbolehkan saat status SPK_TERBIT atau DALAM_PERBAIKAN (status saat ini: ${spk.status}).` }
          };
        }
      }

      const tarifJasaPersen = resolveVendorTarifJasa(spk.vendor);
      const { error: normError, rows: normalizedRows } = normalizeTabelPekerjaan(tabelPekerjaan, {
        tarifJasaPersen,
        maxRows: 100
      });
      if (normError) {
        return { status: 400, body: { error: normError } };
      }

      const trimmedReason = typeof alasan_perubahan === 'string' ? alasan_perubahan.trim() : '';
      if (req.user.role === 'VENDOR' && !trimmedReason) {
        return { status: 400, body: { error: 'Alasan / catatan penyesuaian pekerjaan lapangan wajib diisi oleh pihak bengkel.' } };
      }
      if (trimmedReason.length > 1000) {
        return { status: 400, body: { error: 'Alasan penyesuaian maksimal 1000 karakter.' } };
      }

      const sebelum = parseJSONArray(spk.tabelPekerjaan);
      const existingBilling = extractBillingTotals(spk.rincian_biaya, sebelum);
      const { hasCostData, summary: billingSummary } = computeBillingSummary(normalizedRows, {
        tarifJasaPersen,
        ringkasan: existingBilling.ringkasan,
        existingPajak: existingBilling.pajak
      });

      const updateFields = {
        tabelPekerjaan: normalizedRows,
        tabelPekerjaanType: 'Otomatis',
        updated_by: req.user.id
      };
      if (hasCostData) {
        updateFields.rincian_biaya = billingSummary;
      }

      await spk.update(updateFields, { transaction });

      await logAudit({
        userId: req.user.id,
        aksi: 'UPDATE_TABEL_PEKERJAAN',
        entitas: 'SPK',
        entitasId: spk.id,
        detailPerubahan: {
          status: spk.status,
          sebelum,
          sesudah: normalizedRows,
          alasan_perubahan: trimmedReason || null,
          actor_name: req.user.nama_lengkap || req.user.email,
          actor_role: req.user.role
        },
        ipAddress: getClientIp(req),
        transaction
      });

      const reloaded = await spk.reload({ transaction });
      return { status: 200, body: reloaded };
    });

    if (result.status === 200) {
      broadcastSpkEvent({
        type: 'PEKERJAAN_UPDATED',
        spk: toPlainSpk(result.body),
        actorName: req.user.nama_lengkap,
        actorRole: req.user.role
      });
    }

    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// POST — buat pengajuan SPK baru (CLIENT atau ADMIN, status awal wajib PENGAJUAN)
router.post('/', authorizeRoles('ADMIN', 'CLIENT'), async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const {
      tanggalLaporan,
      daftarKerusakan,
      tabelPengecekan,
      tanggalPengecekan,
      tabelPekerjaan,
      penerimaType,
      pelaporType,
      tabelPekerjaanType,
      vehicleId: requestedVehicleId,
      foto_kondisi_awal
    } = req.body;

    if (req.user.role === 'CLIENT' && !req.user.kendaraan_id) {
      await t.rollback();
      return res.status(403).json({
        message: 'Akun Anda belum terhubung dengan kendaraan dinas. Silakan hubungi Admin Rektorat terlebih dahulu.',
        error: 'Akun Anda belum terhubung dengan kendaraan dinas. Silakan hubungi Admin Rektorat terlebih dahulu.'
      });
    }

    const vehicleId = (req.user.role === 'CLIENT' && req.user.kendaraan_id)
      ? req.user.kendaraan_id
      : requestedVehicleId;

    if (req.user.role === 'CLIENT' && req.user.kendaraan_id && requestedVehicleId && requestedVehicleId !== req.user.kendaraan_id) {
      await t.rollback();
      return res.status(403).json({
        message: 'Akses ditolak: Anda hanya dapat mengajukan SPK untuk kendaraan dinas yang ditugaskan.',
        error: 'Akses ditolak: Anda hanya dapat mengajukan SPK untuk kendaraan dinas yang ditugaskan.'
      });
    }

    if (!vehicleId) {
      await t.rollback();
      return res.status(400).json({ error: 'Kendaraan (No. Polisi) wajib dipilih.' });
    }

    const vehicle = await Vehicle.findByPk(vehicleId, { transaction: t });
    if (!vehicle) {
      await t.rollback();
      return res.status(404).json({ error: 'Kendaraan tidak ditemukan di Master Kendaraan.' });
    }
    if (vehicle.status_operasional && vehicle.status_operasional !== 'AKTIF') {
      await t.rollback();
      const statusLabelMap = {
        RUSAK_BERAT: 'Rusak Berat',
        USUL_PENGHAPUSAN: 'Usul Penghapusan',
        NONAKTIF: 'Nonaktif'
      };
      const statusLabel = statusLabelMap[vehicle.status_operasional] || vehicle.status_operasional;
      return res.status(400).json({
        error: `Kendaraan ${vehicle.nomor_polisi} berstatus operasional "${statusLabel}" dan tidak dapat diajukan SPK perbaikan baru.`
      });
    }

    if (!hasNonEmptyDamageList(daftarKerusakan)) {
      await t.rollback();
      return res.status(400).json({ error: 'Daftar keluhan/kerusakan wajib diisi minimal 1 item.' });
    }

    const cleanedKerusakan = daftarKerusakan
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter((item) => item.length > 0);
    if (cleanedKerusakan.length > 30) {
      await t.rollback();
      return res.status(400).json({ error: 'Daftar kerusakan maksimal 30 item.' });
    }

    const resolvedTanggalLaporan = (typeof tanggalLaporan === 'string' && tanggalLaporan.trim() !== '')
      ? tanggalLaporan.trim()
      : todayISO();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(resolvedTanggalLaporan)) {
      await t.rollback();
      return res.status(400).json({ error: 'Format Tanggal Laporan harus YYYY-MM-DD.' });
    }

    const resolvedTanggalPengecekan = (typeof tanggalPengecekan === 'string' && tanggalPengecekan.trim() !== '')
      ? tanggalPengecekan.trim()
      : null;
    if (resolvedTanggalPengecekan && !/^\d{4}-\d{2}-\d{2}$/.test(resolvedTanggalPengecekan)) {
      await t.rollback();
      return res.status(400).json({ error: 'Format Tanggal Pemeriksaan harus YYYY-MM-DD.' });
    }

    const VALID_FILL_TYPES = new Set(['Otomatis', 'Manual']);
    const safePenerimaType = penerimaType || 'Otomatis';
    const safePelaporType = pelaporType || 'Otomatis';
    const safeTabelPekerjaanType = tabelPekerjaanType || 'Otomatis';
    if (
      !VALID_FILL_TYPES.has(safePenerimaType) ||
      !VALID_FILL_TYPES.has(safePelaporType) ||
      !VALID_FILL_TYPES.has(safeTabelPekerjaanType)
    ) {
      await t.rollback();
      return res.status(400).json({ error: 'Mode pengisian harus bernilai Otomatis atau Manual.' });
    }

    const trimmedInitialPhoto = typeof foto_kondisi_awal === 'string' && foto_kondisi_awal.trim() !== ''
      ? foto_kondisi_awal.trim()
      : null;
    if (trimmedInitialPhoto) {
      let validPhotoUrl = false;
      if (trimmedInitialPhoto.startsWith('/') && !trimmedInitialPhoto.startsWith('//')) {
        validPhotoUrl = true;
      } else {
        try {
          const parsedUrl = new URL(trimmedInitialPhoto);
          validPhotoUrl = parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:';
        } catch {
          validPhotoUrl = false;
        }
      }
      if (!validPhotoUrl) {
        await t.rollback();
        return res.status(400).json({ error: 'URL foto kondisi awal tidak valid.' });
      }
    }

    const cleanedPengecekan = Array.isArray(tabelPengecekan)
      ? tabelPengecekan
          .filter((row) => row && typeof row === 'object')
          .map((row) => ({
            komponenRusak: typeof row.komponenRusak === 'string' ? row.komponenRusak.trim() : '',
            rekomendasi: typeof row.rekomendasi === 'string' ? row.rekomendasi.trim() : '',
            keterangan: typeof row.keterangan === 'string' ? row.keterangan.trim() : ''
          }))
          .filter((row) => row.komponenRusak || row.rekomendasi || row.keterangan)
      : (tabelPengecekan === undefined
          ? cleanedKerusakan.map((item) => ({ komponenRusak: item, rekomendasi: '', keterangan: '' }))
          : []);

    const cleanedPekerjaan = Array.isArray(tabelPekerjaan)
      ? tabelPekerjaan
          .filter((row) => row && typeof row === 'object')
          .map((row) => ({
            jenisPekerjaan: typeof row.jenisPekerjaan === 'string' ? row.jenisPekerjaan.trim() : '',
            satuan: row.satuan !== undefined && row.satuan !== null ? String(row.satuan).trim() : '',
            kuantitas: row.kuantitas !== undefined && row.kuantitas !== null ? String(row.kuantitas).trim() : ''
          }))
          .filter((row) => row.jenisPekerjaan || row.satuan || row.kuantitas)
      : (tabelPekerjaan === undefined && safeTabelPekerjaanType === 'Otomatis'
          ? cleanedKerusakan.map((item) => ({ jenisPekerjaan: item, satuan: '', kuantitas: '' }))
          : []);

    const parsedYear = parseInt(resolvedTanggalLaporan.slice(0, 4), 10);
    const resolvedTahun = Number.isInteger(parsedYear) ? parsedYear : new Date().getFullYear();

    const newSPK = await SPK.create({
      tanggalLaporan: resolvedTanggalLaporan,
      daftarKerusakan: cleanedKerusakan,
      tabelPengecekan: cleanedPengecekan,
      tanggalPengecekan: resolvedTanggalPengecekan,
      tabelPekerjaan: cleanedPekerjaan,
      penerimaType: safePenerimaType,
      pelaporType: safePelaporType,
      tabelPekerjaanType: safeTabelPekerjaanType,
      vehicleId,
      vendorId: null,
      nomorSPK: null,
      nomorUrut: null,
      tahun: resolvedTahun,
      status: 'PENGAJUAN',
      foto_kondisi_awal: trimmedInitialPhoto,
      created_by: req.user.id,
      updated_by: req.user.id
    }, { transaction: t });

    await logAudit({
      userId: req.user.id,
      aksi: 'CREATE_SPK',
      entitas: 'SPK',
      entitasId: newSPK.id,
      detailPerubahan: {
        status: 'PENGAJUAN',
        vehicleId,
        nomor_polisi: vehicle.nomor_polisi || null,
        jumlah_kerusakan: cleanedKerusakan.length
      },
      ipAddress: getClientIp(req),
      transaction: t
    });

    await t.commit();
    const spkPayload = {
      ...toPlainSpk(newSPK),
      vehicle: toPlainSpk(vehicle),
      vendor: null
    };
    broadcastSpkEvent({
      type: 'CREATED',
      spk: spkPayload,
      actorName: req.user.nama_lengkap,
      actorRole: req.user.role
    });
    return res.status(201).json(newSPK);
  } catch (error) {
    await t.rollback();
    return res.status(400).json({ error: error.message });
  }
});

// POST - import SPK (Eksklusif ADMIN — mode aman anti-overwrite agar data SPK lama tidak pernah tertimpa)
router.post('/import', authorizeRoles('ADMIN'), async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const rawDataArray = req.body;
    if (!Array.isArray(rawDataArray) || rawDataArray.length === 0) {
      await transaction.rollback();
      return res.status(400).json({ error: 'Format data tidak valid, harus berupa array minimal 1 baris.' });
    }

    // Normalisasi alias header agar kompatibel dengan Template CSV (underscore) maupun Export CSV (spasi)
    const normalizedInput = rawDataArray.map((item) => {
      if (!item || typeof item !== 'object') return {};
      return {
        ...item,
        Nomor_SPK: item.Nomor_SPK ?? item['Nomor SPK'] ?? item.nomorSPK,
        Tanggal_Laporan: item.Tanggal_Laporan ?? item['Tanggal Laporan'] ?? item.tanggalLaporan,
        Nomor_Polisi: item.Nomor_Polisi ?? item['No. Polisi'] ?? item.nomorPolisi,
        Nama_Bengkel: item.Nama_Bengkel ?? item['Bengkel'] ?? item.namaBengkel,
        Daftar_Kerusakan: item.Daftar_Kerusakan ?? item['Daftar Kerusakan'],
        Status: item.Status ?? item.status,
        tanggalPersetujuan: item.tanggalPersetujuan ?? item['Tanggal Persetujuan'],
        tanggalMasukBengkel: item.tanggalMasukBengkel ?? item['Tanggal Masuk Bengkel'],
        masaGaransi: item.masaGaransi ?? item['Masa Garansi']
      };
    });

    const importSchema = z.array(z.object({
      Nomor_SPK: z.string().trim().min(1).optional(),
      nomorSPK: z.string().trim().min(1).optional(),
      Tanggal_Laporan: z.string().trim().min(1).optional(),
      tanggalLaporan: z.string().trim().min(1).optional(),
      Nomor_Polisi: z.string().trim().min(1).optional(),
      Nama_Bengkel: z.string().trim().min(1).optional(),
      Daftar_Kerusakan: z.string().optional(),
      Rekomendasi: z.string().optional(),
      vehicleId: z.string().uuid().optional(),
      vendorId: z.string().uuid().optional()
    }).passthrough()
      .refine(data => data.Nomor_SPK || data.nomorSPK, { message: 'Nomor SPK wajib diisi' })
      .refine(data => data.Tanggal_Laporan || data.tanggalLaporan, { message: 'Tanggal Laporan wajib diisi' })
      .refine(data => data.Nomor_Polisi || data.vehicleId, { message: 'Nomor Polisi / Vehicle ID wajib diisi' })
      .refine(data => data.Nama_Bengkel || data.vendorId, { message: 'Nama Bengkel / Vendor ID wajib diisi' }));

    importSchema.parse(normalizedInput);

    // Kumpulkan nomor SPK yang sudah ada (termasuk yang di-soft-delete) agar TIDAK PERNAH menimpa data lama
    const candidateNomorSpks = [...new Set(
      normalizedInput.map((item) => String(item.Nomor_SPK || item.nomorSPK || '').trim()).filter(Boolean)
    )];
    const existingRows = candidateNomorSpks.length > 0
      ? await SPK.findAll({
          attributes: ['id', 'nomorSPK', 'nomorUrut', 'tahun'],
          where: { nomorSPK: { [Op.in]: candidateNomorSpks } },
          paranoid: false,
          transaction
        })
      : [];

    const existingNomorSet = new Set(
      (Array.isArray(existingRows) ? existingRows : [])
        .map((r) => String(r.nomorSPK || '').trim().toUpperCase())
        .filter(Boolean)
    );
    const existingUrutYearSet = new Set(
      (Array.isArray(existingRows) ? existingRows : [])
        .filter((r) => r.nomorUrut && r.tahun)
        .map((r) => `${r.tahun}:${r.nomorUrut}`)
    );

    const processedDataArray = [];
    const skippedRows = [];
    const duplicateRows = [];
    const seenInBatch = new Set();

    for (let i = 0; i < normalizedInput.length; i++) {
      const item = normalizedInput[i];
      const rowNumber = i + 1;

      try {
        const nomorSPK = String(item.Nomor_SPK || item.nomorSPK || '').trim();
        const tanggalLaporan = String(item.Tanggal_Laporan || item.tanggalLaporan || '').trim();

        if (!nomorSPK) throw new Error('Nomor SPK wajib diisi.');
        if (!tanggalLaporan) throw new Error('Tanggal Laporan wajib diisi.');

        const parsedParts = parseNomorSpkParts({
          nomorSPK,
          nomorUrut: item.nomorUrut,
          tahun: item.tahun,
          tanggalLaporan
        });
        const normalizedNomorKey = nomorSPK.toUpperCase();
        const urutYearKey = parsedParts.nomorUrut && parsedParts.tahun
          ? `${parsedParts.tahun}:${parsedParts.nomorUrut}`
          : null;

        if (existingNomorSet.has(normalizedNomorKey) || (urutYearKey && existingUrutYearSet.has(urutYearKey))) {
          duplicateRows.push(`Baris ${rowNumber} (${nomorSPK}): sudah ada di database — dilewati agar data lama tidak tertimpa.`);
          continue;
        }
        if (seenInBatch.has(normalizedNomorKey) || (urutYearKey && seenInBatch.has(urutYearKey))) {
          duplicateRows.push(`Baris ${rowNumber} (${nomorSPK}): duplikat di dalam file impor — dilewati.`);
          continue;
        }

        let vehicleId = item.vehicleId;
        if (item.Nomor_Polisi) {
          const rawPlate = normalizeOcrHomoglyphs(item.Nomor_Polisi).trim().replace(/\s+/g, ' ').toUpperCase();
          let vehicle = await Vehicle.findOne({ where: { nomor_polisi: rawPlate } });
          if (!vehicle) {
            const compactPlate = rawPlate.replace(/\s+/g, '');
            try {
              vehicle = await Vehicle.findOne({
                where: sequelize.where(
                  sequelize.fn('REPLACE', sequelize.fn('UPPER', sequelize.col('nomor_polisi')), ' ', ''),
                  compactPlate
                )
              });
            } catch {
              // ignore dialect/mock fallback
            }
          }
          if (!vehicle) throw new Error(`Nomor Polisi '${item.Nomor_Polisi}' tidak terdaftar.`);
          vehicleId = vehicle.id;
        }

        let vendorId = item.vendorId;
        if (item.Nama_Bengkel) {
          const vendor = await VendorMaster.findOne({ where: { nama_bengkel: String(item.Nama_Bengkel).trim() } });
          if (!vendor) throw new Error(`Nama Bengkel '${item.Nama_Bengkel}' tidak terdaftar.`);
          vendorId = vendor.id;
        }

        if (!vehicleId) throw new Error('Nomor Polisi wajib diisi.');
        if (!vendorId) throw new Error('Nama Bengkel wajib diisi.');

        let daftarKerusakan = item.daftarKerusakan || [];
        let tabelPekerjaan = item.tabelPekerjaan || [];
        let tabelPengecekan = item.tabelPengecekan || [];

        if (item.Daftar_Kerusakan && typeof item.Daftar_Kerusakan === 'string') {
          const kerusakanArrayStr = item.Daftar_Kerusakan
            .split(/[\n,;]+/)
            .map(k => k.trim().replace(/^[0-9]+\.\s*/, ''))
            .filter(Boolean);

          daftarKerusakan = kerusakanArrayStr;
          tabelPekerjaan = kerusakanArrayStr.map(k => ({ jenisPekerjaan: k, satuan: '', kuantitas: '' }));
          tabelPengecekan = kerusakanArrayStr.map(k => ({
            komponenRusak: k,
            rekomendasi: item.Rekomendasi || 'Perbaikan',
            keterangan: ''
          }));
        }

        const rawStatus = String(item.Status || '').trim().toUpperCase();
        const safeStatus = ['SPK_TERBIT', 'DALAM_PERBAIKAN', 'SELESAI', 'ARSIP'].includes(rawStatus)
          ? rawStatus
          : 'SPK_TERBIT';

        seenInBatch.add(normalizedNomorKey);
        if (urutYearKey) seenInBatch.add(urutYearKey);

        processedDataArray.push({
          ...item,
          nomorSPK,
          nomorUrut: parsedParts.nomorUrut,
          tahun: parsedParts.tahun || new Date().getFullYear(),
          tanggalLaporan,
          vehicleId,
          vendorId,
          status: safeStatus,
          created_by: req.user.id,
          updated_by: req.user.id,
          daftarKerusakan,
          tabelPekerjaan,
          tabelPengecekan
        });
      } catch (err) {
        skippedRows.push(`Baris ${rowNumber}: ${err.message}`);
      }
    }

    if (processedDataArray.length === 0) {
      if (duplicateRows.length > 0 && skippedRows.length === 0) {
        await transaction.rollback();
        return res.status(200).json({
          message: `Tidak ada data baru yang diimpor. ${duplicateRows.length} baris dilewati karena Nomor SPK sudah ada di database (data lama tetap aman).`,
          importedCount: 0,
          duplicateCount: duplicateRows.length,
          duplicates: duplicateRows,
          skipped: []
        });
      }
      throw new Error(`Semua baris gagal divalidasi. Tidak ada data yang diimpor.\n\nDetail:\n${[...skippedRows, ...duplicateRows].slice(0, 5).join('\n')}${skippedRows.length + duplicateRows.length > 5 ? '\n...' : ''}`);
    }

    // Mode aman: ignoreDuplicates (tanpa updateOnDuplicate) agar data SPK lama tidak pernah tertimpa
    await SPK.bulkCreate(processedDataArray, {
      ignoreDuplicates: true,
      transaction
    });

    await logAudit({
      userId: req.user.id,
      aksi: 'IMPORT_SPK',
      entitas: 'SPK',
      entitasId: 'BULK',
      detailPerubahan: {
        imported_count: processedDataArray.length,
        duplicate_skipped_count: duplicateRows.length,
        skipped_count: skippedRows.length
      },
      ipAddress: getClientIp(req),
      transaction
    });

    await transaction.commit();

    broadcastSpkEvent({
      type: 'IMPORTED',
      actorName: req.user.nama_lengkap,
      actorRole: req.user.role
    });

    const notes = [];
    if (duplicateRows.length > 0) {
      notes.push(`${duplicateRows.length} duplikat dilewati (data lama tetap utuh)`);
    }
    if (skippedRows.length > 0) {
      notes.push(`${skippedRows.length} baris gagal validasi diabaikan`);
    }
    const finalMessage = `Berhasil mengimpor ${processedDataArray.length} data SPK baru.${notes.length > 0 ? ` (${notes.join('; ')}).` : ''}`;

    res.status(200).json({
      message: finalMessage,
      importedCount: processedDataArray.length,
      duplicateCount: duplicateRows.length,
      duplicates: duplicateRows,
      skipped: skippedRows
    });
  } catch (error) {
    if (transaction) await transaction.rollback();
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validasi gagal: Kolom wajib tidak boleh kosong.', details: error.errors });
    }
    res.status(400).json({ error: error.message });
  }
});

const CLIENT_RESTRICTED_PUT_FIELDS = new Set([
  'vehicleId',
  'vendorId',
  'tanggalPersetujuan',
  'tanggalMasukBengkel',
  'tanggalSelesaiBengkel',
  'is_rekap_historis',
  'masaGaransi',
  'garansiNilai',
  'garansiSatuan',
  'tanggalBerakhirGaransi',
  'foto_hasil_perbaikan',
  'nota_url',
  'nomor_nota',
  'tanggal_nota',
  'rincian_biaya'
]);

const isValidSafeUrl = (value) => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsedUrl = new URL(trimmed);
    return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:';
  } catch {
    return false;
  }
};

// PUT — update data SPK (dilarang mengubah status atau menyentuh SPK berstatus ARSIP)
router.put('/:id', authorizeRoles('ADMIN', 'CLIENT'), async (req, res) => {
  try {
    const result = await sequelize.transaction(async (transaction) => {
      const data = await SPK.findByPk(req.params.id, {
        include: SPK_INCLUDES,
        transaction
      });
      if (!data) return { status: 404, body: { error: 'SPK tidak ditemukan' } };

      if (data.status === 'ARSIP') {
        return {
          status: 403,
          body: { message: 'Data SPK sudah berstatus ARSIP dan terkunci permanen.', error: 'Data SPK sudah berstatus ARSIP dan terkunci permanen.' }
        };
      }

      if (req.user.role === 'CLIENT') {
        if (data.created_by !== req.user.id || data.status !== 'PENGAJUAN') {
          return {
            status: 403,
            body: { message: 'Akses ditolak: CLIENT hanya dapat mengedit pengajuan miliknya saat status masih PENGAJUAN.', error: 'Akses ditolak: CLIENT hanya dapat mengedit pengajuan miliknya saat status masih PENGAJUAN.' }
          };
        }
        if (
          Object.hasOwn(req.body || {}, 'vehicleId') &&
          req.body.vehicleId &&
          String(req.body.vehicleId) !== String(data.vehicleId)
        ) {
          return {
            status: 403,
            body: { message: 'Akses ditolak: Pengemudi tidak dapat mengganti kendaraan pada pengajuan SPK.', error: 'Akses ditolak: Pengemudi tidak dapat mengganti kendaraan pada pengajuan SPK.' }
          };
        }
      }

      if (Object.hasOwn(req.body || {}, 'status')) {
        return {
          status: 403,
          body: { message: 'Perubahan status wajib melalui endpoint transisi resmi.', error: 'Perubahan status wajib melalui endpoint transisi resmi.' }
        };
      }

      const VALID_FILL_TYPES = new Set(['Otomatis', 'Manual']);
      const sanitizedUpdates = {};
      for (const field of EDITABLE_FIELDS) {
        if (!Object.hasOwn(req.body || {}, field)) continue;
        if (req.user.role === 'CLIENT' && CLIENT_RESTRICTED_PUT_FIELDS.has(field)) {
          continue;
        }
        sanitizedUpdates[field] = req.body[field];
      }

      if (Object.hasOwn(sanitizedUpdates, 'daftarKerusakan')) {
        if (!Array.isArray(sanitizedUpdates.daftarKerusakan)) {
          return { status: 400, body: { error: 'Daftar keluhan/kerusakan harus berupa daftar teks.' } };
        }
        const cleanedKerusakan = sanitizedUpdates.daftarKerusakan
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter((item) => item.length > 0);
        if (cleanedKerusakan.length === 0) {
          return { status: 400, body: { error: 'Daftar keluhan/kerusakan wajib diisi minimal 1 item.' } };
        }
        if (cleanedKerusakan.length > 30) {
          return { status: 400, body: { error: 'Daftar kerusakan maksimal 30 item.' } };
        }
        sanitizedUpdates.daftarKerusakan = cleanedKerusakan;
      }

      if (Object.hasOwn(sanitizedUpdates, 'tanggalLaporan')) {
        const tgl = typeof sanitizedUpdates.tanggalLaporan === 'string' ? sanitizedUpdates.tanggalLaporan.trim() : '';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) {
          return { status: 400, body: { error: 'Format Tanggal Laporan harus YYYY-MM-DD.' } };
        }
        sanitizedUpdates.tanggalLaporan = tgl;
        if (!data.nomorSPK) {
          const parsedYear = Number(tgl.slice(0, 4));
          if (Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100) {
            sanitizedUpdates.tahun = parsedYear;
          }
        }
      }

      if (Object.hasOwn(sanitizedUpdates, 'tanggalPengecekan')) {
        const tglCek = typeof sanitizedUpdates.tanggalPengecekan === 'string' ? sanitizedUpdates.tanggalPengecekan.trim() : '';
        if (tglCek && !/^\d{4}-\d{2}-\d{2}$/.test(tglCek)) {
          return { status: 400, body: { error: 'Format Tanggal Pemeriksaan harus YYYY-MM-DD.' } };
        }
        sanitizedUpdates.tanggalPengecekan = tglCek || null;
      }

      for (const modeField of ['penerimaType', 'pelaporType', 'tabelPekerjaanType']) {
        if (Object.hasOwn(sanitizedUpdates, modeField) && sanitizedUpdates[modeField] && !VALID_FILL_TYPES.has(sanitizedUpdates[modeField])) {
          return { status: 400, body: { error: 'Mode pengisian harus bernilai Otomatis atau Manual.' } };
        }
      }

      if (Object.hasOwn(sanitizedUpdates, 'foto_kondisi_awal')) {
        const rawPhoto = typeof sanitizedUpdates.foto_kondisi_awal === 'string' ? sanitizedUpdates.foto_kondisi_awal.trim() : '';
        if (rawPhoto && !isValidSafeUrl(rawPhoto)) {
          return { status: 400, body: { error: 'URL foto kondisi awal tidak valid.' } };
        }
        sanitizedUpdates.foto_kondisi_awal = rawPhoto || null;
      }

      if (Object.hasOwn(sanitizedUpdates, 'tabelPengecekan') && Array.isArray(sanitizedUpdates.tabelPengecekan)) {
        sanitizedUpdates.tabelPengecekan = sanitizedUpdates.tabelPengecekan
          .filter((row) => row && typeof row === 'object')
          .map((row) => ({
            komponenRusak: typeof row.komponenRusak === 'string' ? row.komponenRusak.trim() : '',
            rekomendasi: typeof row.rekomendasi === 'string' ? row.rekomendasi.trim() : '',
            keterangan: typeof row.keterangan === 'string' ? row.keterangan.trim() : ''
          }))
          .filter((row) => row.komponenRusak || row.rekomendasi || row.keterangan);
      }

      if (Object.hasOwn(sanitizedUpdates, 'tabelPekerjaan') && Array.isArray(sanitizedUpdates.tabelPekerjaan)) {
        sanitizedUpdates.tabelPekerjaan = sanitizedUpdates.tabelPekerjaan
          .filter((row) => row && typeof row === 'object')
          .map((row) => ({
            jenisPekerjaan: typeof row.jenisPekerjaan === 'string' ? row.jenisPekerjaan.trim() : '',
            satuan: row.satuan !== undefined && row.satuan !== null ? String(row.satuan).trim() : '',
            kuantitas: row.kuantitas !== undefined && row.kuantitas !== null ? String(row.kuantitas).trim() : ''
          }))
          .filter((row) => row.jenisPekerjaan || row.satuan || row.kuantitas);
      }

      sanitizedUpdates.updated_by = req.user.id;

      await data.update(sanitizedUpdates, { transaction });

      await logAudit({
        userId: req.user.id,
        aksi: 'UPDATE_SPK',
        entitas: 'SPK',
        entitasId: data.id,
        detailPerubahan: { updated_fields: Object.keys(sanitizedUpdates) },
        ipAddress: getClientIp(req),
        transaction
      });

      const reloaded = await data.reload({ transaction });
      return { status: 200, body: reloaded };
    });

    if (result.status === 200) {
      broadcastSpkEvent({
        type: 'UPDATED',
        spk: toPlainSpk(result.body),
        actorName: req.user.nama_lengkap,
        actorRole: req.user.role
      });
    }
    return res.status(result.status).json(result.body);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/** Shared transactional transition executor used by single and bulk status updates. */
const applySpkTransition = async ({
  spk,
  user,
  payload = {},
  transaction,
  ipAddress = null,
  extraAuditDetail = null
}) => {
  const {
    targetStatus,
    adminOverride,
    vendorId,
    alasan_penolakan,
    catatan_admin,
    tanggalPersetujuan,
    tanggalMasukBengkel,
    tanggalSelesaiBengkel,
    is_rekap_historis,
    rincian_biaya,
    ringkasan_biaya,
    nota_url,
    nomor_nota,
    tanggal_nota,
    confirmDuplicateNota,
    foto_hasil_perbaikan,
    tabelPekerjaan,
    masaGaransi,
    garansiNilai,
    garansiSatuan,
    konfirmasi_serah_terima,
    isManualEdit,
    nomorUrutInput
  } = payload;

  const isAdmin = user.role === 'ADMIN';
  const allowAdminFullOverride = isAdmin && adminOverride === true;

  if (spk.status === 'ARSIP' && !allowAdminFullOverride) {
    return {
      status: 403,
      body: { message: 'Data SPK sudah berstatus ARSIP dan terkunci permanen.', error: 'Data SPK sudah berstatus ARSIP dan terkunci permanen.' }
    };
  }

  if (targetStatus === spk.status) {
    return {
      status: 400,
      body: { message: `Status SPK sudah berada pada ${spk.status}.`, error: `Status SPK sudah berada pada ${spk.status}.` }
    };
  }

  const key = `${spk.status}->${targetStatus}`;
  const rule = TRANSITION_RULES[key];

  if (!rule && !allowAdminFullOverride) {
    return {
      status: 400,
      body: { message: `Transisi status dari ${spk.status} ke ${targetStatus} tidak valid.`, error: `Transisi status dari ${spk.status} ke ${targetStatus} tidak valid.` }
    };
  }

  if (rule && !rule.roles.includes(user.role) && !allowAdminFullOverride) {
    return {
      status: 403,
      body: { message: `Akses ditolak: Role ${user.role} tidak diizinkan mengubah status ke ${targetStatus}.`, error: `Akses ditolak: Role ${user.role} tidak diizinkan mengubah status ke ${targetStatus}.` }
    };
  }

  const trimmedAdminNote = (isAdmin && catatan_admin) ? String(catatan_admin).trim() : '';
  const isNonLinearOverride = allowAdminFullOverride && (!rule || spk.status === 'ARSIP');
  if (isNonLinearOverride && !trimmedAdminNote && !(targetStatus === 'DITOLAK' && alasan_penolakan && String(alasan_penolakan).trim())) {
    return {
      status: 400,
      body: { error: 'Catatan Admin wajib diisi untuk perubahan status override atau membuka kembali arsip.' }
    };
  }

  const oldStatus = spk.status;
  const oldVendorId = spk.vendorId || null;
  const updates = {
    status: targetStatus,
    updated_by: user.id
  };

  if (STATUS_REQUIRES_ISSUED_SPK.has(targetStatus) && (key === 'PENGAJUAN->SPK_TERBIT' || allowAdminFullOverride)) {
    const chosenVendorId = vendorId || spk.vendorId;
    if (!chosenVendorId) {
      return { status: 400, body: { error: 'Penetapan bengkel (vendorId) wajib diisi sebelum menetapkan status ini.' } };
    }
    if (chosenVendorId !== spk.vendorId || !spk.nomorSPK) {
      const vendor = await VendorMaster.findByPk(chosenVendorId, { transaction });
      if (!vendor) {
        return { status: 404, body: { error: 'Bengkel tidak ditemukan di Master Bengkel.' } };
      }
      updates.vendorId = chosenVendorId;
    }
    if (!spk.nomorSPK) {
      const numberInfo = await allocateSPKNumber(transaction, {
        tanggalLaporan: spk.tanggalLaporan,
        tahun: spk.tahun,
        isManualEdit,
        nomorUrutInput
      });
      updates.nomorSPK = numberInfo.nomorSPK;
      updates.nomorUrut = numberInfo.nomorUrut;
      updates.tahun = numberInfo.tahun;
      updates.approved_by = spk.approved_by || user.id;
    }
    if (tanggalPersetujuan || !spk.tanggalPersetujuan) {
      updates.tanggalPersetujuan = tanggalPersetujuan || spk.tanggalPersetujuan || todayISO();
    }
  }

  if (targetStatus === 'PENGAJUAN') {
    updates.alasan_penolakan = null;
  } else if (targetStatus === 'DITOLAK') {
    const finalReason = (alasan_penolakan && String(alasan_penolakan).trim()) || trimmedAdminNote;
    if (!finalReason) {
      return { status: 400, body: { error: 'Alasan penolakan wajib diisi.' } };
    }
    updates.alasan_penolakan = finalReason;
  } else if (targetStatus === 'DALAM_PERBAIKAN') {
    if (user.role === 'VENDOR' && spk.vendorId !== user.bengkel_id) {
      return { status: 403, body: { message: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.', error: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.' } };
    }
    if (tanggalMasukBengkel && !/^\d{4}-\d{2}-\d{2}$/.test(String(tanggalMasukBengkel).trim())) {
      return { status: 400, body: { error: 'Format Tanggal Masuk Bengkel harus YYYY-MM-DD.' } };
    }
    updates.tanggalMasukBengkel = (tanggalMasukBengkel && String(tanggalMasukBengkel).trim()) || spk.tanggalMasukBengkel || todayISO();
    updates.tahap_perbaikan = 'DIKERJAKAN';
    updates.status_antrean = null;
    updates.catatan_antrean = null;
    updates.tanggal_rencana_masuk = null;
  } else if (targetStatus === 'SELESAI') {
    if (user.role === 'VENDOR' && spk.vendorId !== user.bengkel_id) {
      return { status: 403, body: { message: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.', error: 'Akses ditolak: Anda bukan bengkel yang ditugaskan pada SPK ini.' } };
    }
    if (tanggalMasukBengkel && !ISO_DATE_RE.test(String(tanggalMasukBengkel).trim())) {
      return { status: 400, body: { error: 'Format Tanggal Masuk Bengkel harus YYYY-MM-DD.' } };
    }
    const effectiveMasuk = (tanggalMasukBengkel && String(tanggalMasukBengkel).trim()) || spk.tanggalMasukBengkel || todayISO();

    let resolvedSelesai = spk.tanggalSelesaiBengkel || null;
    if (tanggalSelesaiBengkel !== undefined && tanggalSelesaiBengkel !== null && String(tanggalSelesaiBengkel).trim() !== '') {
      const trimmedSelesai = String(tanggalSelesaiBengkel).trim();
      if (!ISO_DATE_RE.test(trimmedSelesai)) {
        return { status: 400, body: { error: 'Format Tanggal Selesai Perbaikan harus YYYY-MM-DD.' } };
      }
      if (trimmedSelesai < effectiveMasuk) {
        return {
          status: 400,
          body: { error: `Tanggal Selesai Perbaikan (${trimmedSelesai}) tidak boleh lebih awal dari Tanggal Masuk Bengkel (${effectiveMasuk}).` }
        };
      }
      resolvedSelesai = trimmedSelesai;
    } else if (!resolvedSelesai) {
      const today = todayISO();
      resolvedSelesai = effectiveMasuk > today ? effectiveMasuk : today;
    }

    if (foto_hasil_perbaikan !== undefined && foto_hasil_perbaikan !== null && String(foto_hasil_perbaikan).trim() !== '') {
      if (!isValidSafeUrl(String(foto_hasil_perbaikan))) {
        return { status: 400, body: { error: 'URL foto hasil perbaikan tidak valid.' } };
      }
    }
    if (nota_url !== undefined && nota_url !== null && String(nota_url).trim() !== '') {
      if (!isValidSafeUrl(String(nota_url))) {
        return { status: 400, body: { error: 'URL dokumen nota perbaikan tidak valid.' } };
      }
    }

    const trimmedNomorNota = typeof nomor_nota === 'string' ? nomor_nota.trim().slice(0, 100) : '';
    const trimmedTanggalNota = typeof tanggal_nota === 'string' ? tanggal_nota.trim() : '';
    if (trimmedTanggalNota && !ISO_DATE_RE.test(trimmedTanggalNota)) {
      return { status: 400, body: { error: 'Format Tanggal Nota harus YYYY-MM-DD.' } };
    }

    const effectiveVendorId = updates.vendorId || spk.vendorId;
    if (trimmedNomorNota && effectiveVendorId) {
      const dupNota = await checkDuplicateNomorNota({
        nomorNota: trimmedNomorNota,
        vendorId: effectiveVendorId,
        excludeSpkId: spk.id,
        transaction
      });
      if (dupNota) {
        if (!isAdmin || confirmDuplicateNota !== true) {
          return {
            status: 409,
            body: {
              error: `Nomor Nota "${trimmedNomorNota}" sudah pernah digunakan pada SPK ${dupNota.nomorSPK} (${dupNota.nomorPolisi}) untuk bengkel yang sama. Periksa kembali untuk mencegah penagihan ganda (double billing).`,
              duplicateSpk: dupNota,
              requiresConfirmation: isAdmin
            }
          };
        }
        updates._duplicateNotaConfirmed = true;
      }
    }

    if (rincian_biaya !== undefined && rincian_biaya !== null) {
      if (Array.isArray(rincian_biaya)) {
        for (const item of rincian_biaya) {
          if (item && typeof item === 'object' && item.biaya !== undefined && item.biaya !== null && item.biaya !== '') {
            const numericBiaya = Number(item.biaya);
            if (!Number.isFinite(numericBiaya) || numericBiaya < 0) {
              return { status: 400, body: { error: 'Nilai biaya perbaikan harus berupa angka >= 0.' } };
            }
          }
        }
      }
    }

    // Resolve vendor tariff (snapshot rate into rincian_biaya)
    let activeVendor = spk.vendor || null;
    if (updates.vendorId && (!activeVendor || String(activeVendor.id) !== String(updates.vendorId))) {
      activeVendor = await VendorMaster.findByPk(updates.vendorId, { transaction });
    }
    const tarifJasaPersen = resolveVendorTarifJasa(activeVendor);

    let computedFromTabel = null;
    if (tabelPekerjaan !== undefined) {
      const { error: pekError, rows: normalizedRows } = normalizeTabelPekerjaan(tabelPekerjaan, {
        tarifJasaPersen,
        maxRows: 100
      });
      if (pekError) {
        return { status: 400, body: { error: pekError } };
      }
      const prevRows = parseJSONArray(spk.tabelPekerjaan);
      if (JSON.stringify(prevRows) !== JSON.stringify(normalizedRows)) {
        updates._pekerjaanChangedPayload = { sebelum: prevRows, sesudah: normalizedRows };
      }
      updates.tabelPekerjaan = normalizedRows;
      updates.tabelPekerjaanType = 'Otomatis';

      const prevBilling = extractBillingTotals(spk.rincian_biaya, prevRows);
      const calc = computeBillingSummary(normalizedRows, {
        tarifJasaPersen,
        ringkasan: ringkasan_biaya !== undefined ? ringkasan_biaya : prevBilling.ringkasan,
        existingPajak: prevBilling.pajak
      });
      if (calc.hasCostData) {
        computedFromTabel = calc.summary;
      }
    }

    const finalFotoHasil = foto_hasil_perbaikan || spk.foto_hasil_perbaikan;
    const finalNota = nota_url || spk.nota_url;
    const finalBiaya = computedFromTabel !== null
      ? computedFromTabel
      : (rincian_biaya !== undefined ? rincian_biaya : spk.rincian_biaya);
    const hasBiaya = Boolean(
      finalBiaya && (
        Array.isArray(finalBiaya)
          ? finalBiaya.some((it) => Number(it?.biaya) > 0)
          : (typeof finalBiaya === 'object' && Number(finalBiaya.grandTotal) > 0)
      )
    );
    const hasAdminOverrideNote = isAdmin && trimmedAdminNote !== '';
    const isWarrantyClaim = Boolean(spk.is_warranty_claim);

    if (!hasAdminOverrideNote && !isWarrantyClaim) {
      if ((!finalNota || String(finalNota).trim() === '') && !hasBiaya) {
        return {
          status: 400,
          body: {
            error: isAdmin
              ? 'Untuk menyimpan tanpa biaya (Rp 0) dan tanpa nota, silakan isi Catatan Penyelesaian Admin di bagian bawah.'
              : 'Rincian biaya perbaikan (> Rp 0) atau dokumen nota perbaikan wajib diisi.'
          }
        };
      }
    }

    if (finalFotoHasil && String(finalFotoHasil).trim() !== '') {
      updates.foto_hasil_perbaikan = String(finalFotoHasil).trim();
    }
    if (finalNota && String(finalNota).trim() !== '') {
      updates.nota_url = String(finalNota).trim();
    }
    const effectiveNomorNota = trimmedNomorNota || (spk.nomor_nota && String(spk.nomor_nota).trim()) || '';
    if (trimmedNomorNota) updates.nomor_nota = trimmedNomorNota;

    // Pengaman aging utang: tanggal_nota wajib NULL bila belum ada dokumen nota maupun nomor nota
    if (!finalNota && !effectiveNomorNota) {
      updates.tanggal_nota = null;
    } else if (trimmedTanggalNota) {
      updates.tanggal_nota = trimmedTanggalNota;
    }
    if (finalBiaya !== undefined) updates.rincian_biaya = finalBiaya;

    const warrantyResult = computeWarranty({
      garansiNilai,
      garansiSatuan,
      masaGaransi,
      tanggalSelesaiBengkel: resolvedSelesai
    });
    if (warrantyResult.error) {
      return { status: 400, body: { error: warrantyResult.error } };
    }
    if (warrantyResult.masaGaransi !== undefined) updates.masaGaransi = warrantyResult.masaGaransi;
    if (warrantyResult.garansiNilai !== undefined) updates.garansiNilai = warrantyResult.garansiNilai;
    if (warrantyResult.garansiSatuan !== undefined) updates.garansiSatuan = warrantyResult.garansiSatuan;
    if (warrantyResult.tanggalBerakhirGaransi !== undefined) updates.tanggalBerakhirGaransi = warrantyResult.tanggalBerakhirGaransi;

    if (!spk.tanggalMasukBengkel || tanggalMasukBengkel) {
      updates.tanggalMasukBengkel = effectiveMasuk;
    }
    updates.tanggalSelesaiBengkel = resolvedSelesai;
    if (is_rekap_historis !== undefined) {
      updates.is_rekap_historis = Boolean(is_rekap_historis);
    }
    // Tutup otomatis jeda inden sparepart yang mungkin masih terbuka agar SLA akurat
    const closedIndent = closeOpenIndentLogs(spk.riwayat_tahap_perbaikan, resolvedSelesai, user.nama_lengkap || user.email);
    if (closedIndent.modified) {
      updates.riwayat_tahap_perbaikan = closedIndent.logs;
    }
    updates.indent_info = null;
    updates.tahap_perbaikan = 'DIKERJAKAN';
  } else if (targetStatus === 'ARSIP') {
    if (konfirmasi_serah_terima !== true && !allowAdminFullOverride) {
      return { status: 400, body: { error: 'Konfirmasi serah terima sopir/pengguna wajib dicentang sebelum mengarsipkan SPK.' } };
    }
    const finalNotaForArchive = (nota_url && String(nota_url).trim()) || (spk.nota_url && String(spk.nota_url).trim()) || '';
    if (spk.is_warranty_claim) {
      updates.override_tanpa_nota = false;
      updates.status_pembayaran = 'KLAIM_GARANSI';
    } else if (!finalNotaForArchive) {
      if (!allowAdminFullOverride) {
        return {
          status: 400,
          body: {
            error: 'Dokumen Nota Perbaikan wajib diunggah terlebih dahulu sebelum SPK dapat masuk ke Arsip (siap bayar). Unggah nota susulan terlebih dahulu atau gunakan jalur Admin Full Override dengan alasan audit.'
          }
        };
      }
      if (!trimmedAdminNote) {
        return {
          status: 400,
          body: { error: 'Alasan audit wajib diisi pada Catatan Admin untuk mengarsipkan SPK tanpa dokumen nota.' }
        };
      }
      updates.override_tanpa_nota = true;
      updates.override_reason = trimmedAdminNote;
      updates.override_by = user.id;
      updates.override_at = new Date();
    } else {
      updates.override_tanpa_nota = false;
    }
    if (!spk.tanggalMasukBengkel) {
      updates.tanggalMasukBengkel = tanggalMasukBengkel || todayISO();
    }
    if (!spk.tanggalSelesaiBengkel) {
      updates.tanggalSelesaiBengkel = tanggalSelesaiBengkel || spk.tanggalMasukBengkel || todayISO();
    }
  }

  const pekerjaanChangedPayload = updates._pekerjaanChangedPayload || null;
  const duplicateNotaConfirmed = Boolean(updates._duplicateNotaConfirmed);
  delete updates._pekerjaanChangedPayload;
  delete updates._duplicateNotaConfirmed;

  await spk.update(updates, { transaction });

  if (pekerjaanChangedPayload) {
    await logAudit({
      userId: user.id,
      aksi: 'UPDATE_TABEL_PEKERJAAN',
      entitas: 'SPK',
      entitasId: spk.id,
      detailPerubahan: {
        status: targetStatus,
        sebelum: pekerjaanChangedPayload.sebelum,
        sesudah: pekerjaanChangedPayload.sesudah,
        alasan_perubahan: trimmedAdminNote || 'Penyesuaian pekerjaan saat penyelesaian SPK',
        actor_name: user.nama_lengkap || user.email,
        actor_role: user.role
      },
      ipAddress,
      transaction
    });
  }

  const auditAction = isNonLinearOverride
    ? 'ADMIN_STATUS_OVERRIDE'
    : (rule?.aksi || 'ADMIN_STATUS_OVERRIDE');

  await logAudit({
    userId: user.id,
    aksi: auditAction,
    entitas: 'SPK',
    entitasId: spk.id,
    detailPerubahan: {
      status_sebelum: oldStatus,
      status_sesudah: targetStatus,
      nomorSPK: updates.nomorSPK || spk.nomorSPK || null,
      vendorId: updates.vendorId || spk.vendorId || null,
      alasan_penolakan: updates.alasan_penolakan || null,
      executed_by_admin: isAdmin && (isNonLinearOverride || ['START_REPAIR', 'FINISH_REPAIR'].includes(auditAction)),
      admin_full_override: Boolean(allowAdminFullOverride),
      override_tanpa_nota: Boolean(updates.override_tanpa_nota),
      duplicate_nota_confirmed: duplicateNotaConfirmed,
      catatan_admin: trimmedAdminNote || null,
      ...(extraAuditDetail || {})
    },
    ipAddress,
    transaction
  });

  const reloaded = await spk.reload({ transaction });
  return { status: 200, body: reloaded, oldStatus, oldVendorId };
};

// PATCH /api/v1/spk/:id/transition — State Machine Alur Status SPK (+ Admin Full Status Override & Concurrency Retry)
router.patch('/:id/transition', authorizeRoles('ADMIN', 'VENDOR', 'CLIENT'), async (req, res) => {
  const maxAttempts = req.body?.isManualEdit ? 1 : 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const { targetStatus } = req.body || {};

      if (!targetStatus || !VALID_SPK_STATUSES.includes(targetStatus)) {
        return res.status(400).json({ message: 'targetStatus tidak valid atau wajib diisi.', error: 'targetStatus tidak valid atau wajib diisi.' });
      }

      const result = await sequelize.transaction(async (transaction) => {
        const spk = await SPK.findByPk(req.params.id, {
          include: SPK_INCLUDES,
          transaction
        });
        if (!spk) {
          return { status: 404, body: { error: 'SPK tidak ditemukan' } };
        }

        return applySpkTransition({
          spk,
          user: req.user,
          payload: req.body || {},
          transaction,
          ipAddress: getClientIp(req)
        });
      });

      if (result.status === 200) {
        broadcastSpkEvent({
          type: 'TRANSITIONED',
          spk: toPlainSpk(result.body),
          oldStatus: result.oldStatus,
          oldVendorId: result.oldVendorId,
          actorName: req.user.nama_lengkap,
          actorRole: req.user.role
        });
      }
      return res.status(result.status).json(result.body);
    } catch (error) {
      if (error.name === 'SequelizeUniqueConstraintError') {
        if (attempt < maxAttempts) {
          continue;
        }
        const currentMax = await SPK.max('nomorUrut', { where: { tahun: getWitaYear() }, paranoid: false });
        const rekomendasi_nomor = (currentMax || 0) + 1;
        return res.status(409).json({
          error: 'Nomor SPK sudah digunakan oleh dokumen lain.',
          rekomendasi_nomor
        });
      }
      return res.status(400).json({ error: error.message });
    }
  }
});

// POST /api/v1/spk/bulk-transition — Kelola Status Massal + Real-Time RBAC SSE Sync (eksklusif ADMIN)
router.post('/bulk-transition', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const {
      ids,
      targetStatus,
      vendorId = null,
      replaceVendor = false,
      alasan_penolakan = null,
      catatan_admin = null,
      tanggalPersetujuan = null,
      tanggalMasukBengkel = null,
      konfirmasi_serah_terima = true
    } = req.body || {};

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Pilih minimal 1 SPK untuk diubah statusnya secara massal.' });
    }

    const uniqueIds = [...new Set(ids.filter(Boolean).map(String))];
    if (uniqueIds.length === 0) {
      return res.status(400).json({ error: 'Daftar ID SPK tidak valid.' });
    }
    if (uniqueIds.length > 200) {
      return res.status(400).json({ error: 'Maksimal 200 SPK dapat diproses dalam satu kali perubahan massal.' });
    }

    if (!targetStatus || !VALID_SPK_STATUSES.includes(targetStatus)) {
      return res.status(400).json({ error: 'targetStatus tidak valid atau wajib diisi.' });
    }

    const batchId = randomUUID();
    const { transitions, updatedSpks, skippedCount } = await sequelize.transaction(async (transaction) => {
      const batchTransitions = [];
      const batchUpdated = [];
      let skipped = 0;

      for (const spkId of uniqueIds) {
        const spk = await SPK.findByPk(spkId, {
          include: SPK_INCLUDES,
          transaction
        });
        if (!spk) {
          const err = new Error(`SPK dengan ID ${spkId} tidak ditemukan.`);
          err.statusCode = 404;
          throw err;
        }

        if (spk.status === targetStatus) {
          skipped += 1;
          continue;
        }

        const effectiveVendorId = replaceVendor && vendorId
          ? vendorId
          : (spk.vendorId || vendorId || undefined);

        const resItem = await applySpkTransition({
          spk,
          user: req.user,
          payload: {
            targetStatus,
            adminOverride: true,
            vendorId: effectiveVendorId,
            alasan_penolakan,
            catatan_admin,
            tanggalPersetujuan,
            tanggalMasukBengkel,
            konfirmasi_serah_terima
          },
          transaction,
          ipAddress: getClientIp(req),
          extraAuditDetail: {
            bulk_transition: true,
            batch_id: batchId
          }
        });

        if (resItem.status !== 200) {
          const spkLabel = spk.nomorSPK || spk.vehicle?.nomor_polisi || spk.id;
          const err = new Error(`${spkLabel}: ${resItem.body?.error || resItem.body?.message || 'Gagal mengubah status.'}`);
          err.statusCode = resItem.status;
          throw err;
        }

        const plainSpk = toPlainSpk(resItem.body);
        batchTransitions.push({
          spk: plainSpk,
          oldStatus: resItem.oldStatus,
          oldVendorId: resItem.oldVendorId
        });
        batchUpdated.push(plainSpk);
      }

      if (batchUpdated.length === 0) {
        const err = new Error(`Semua SPK yang dipilih sudah berstatus ${targetStatus}.`);
        err.statusCode = 400;
        throw err;
      }

      await logAudit({
        userId: req.user.id,
        aksi: 'BULK_TRANSITION_SPK',
        entitas: 'SPK',
        entitasId: 'BULK',
        detailPerubahan: {
          batch_id: batchId,
          targetStatus,
          updated_count: batchUpdated.length,
          skipped_count: skipped,
          ids: batchUpdated.map((s) => s.id),
          catatan_admin: catatan_admin ? String(catatan_admin).trim() : null
        },
        ipAddress: getClientIp(req),
        transaction
      });

      return { transitions: batchTransitions, updatedSpks: batchUpdated, skippedCount: skipped };
    });

    broadcastBulkSpkTransitions({
      transitions,
      actorName: req.user.nama_lengkap,
      actorRole: req.user.role
    });

    return res.status(200).json({
      message: `${updatedSpks.length} SPK berhasil diubah menjadi ${targetStatus}${skippedCount > 0 ? ` (${skippedCount} dilewati karena sudah berstatus ${targetStatus})` : ''}.`,
      batchId,
      targetStatus,
      updatedCount: updatedSpks.length,
      skippedCount,
      updatedSpks
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'Konflik nomor urut SPK saat memproses batch. Silakan coba lagi.' });
    }
    return res.status(error.statusCode || 400).json({ error: error.message });
  }
});

// POST /api/v1/spk/bulk-archive — Arsipkan Massal Aman Audit (Eksklusif ADMIN; wajib seluruh SPK SELESAI & memiliki file nota)
router.post('/bulk-archive', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const { ids, konfirmasi_serah_terima } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Pilih minimal 1 SPK untuk diarsipkan secara massal.' });
    }
    if (konfirmasi_serah_terima !== true) {
      return res.status(400).json({ error: 'Konfirmasi serah terima wajib dicentang sebelum mengarsipkan massal.' });
    }
    const uniqueIds = [...new Set(ids.filter(Boolean).map(String))];
    if (uniqueIds.length === 0 || uniqueIds.length > 200) {
      return res.status(400).json({ error: 'Jumlah SPK terpilih harus antara 1 hingga 200 dokumen.' });
    }

    const batchId = randomUUID();
    const { transitions, updatedSpks } = await sequelize.transaction(async (transaction) => {
      const spkRecords = [];
      const blockedReasons = [];

      for (const spkId of uniqueIds) {
        const spk = await SPK.findByPk(spkId, { include: SPK_INCLUDES, transaction });
        if (!spk) {
          const err = new Error(`SPK dengan ID ${spkId} tidak ditemukan.`);
          err.statusCode = 404;
          throw err;
        }
        const label = spk.nomorSPK || spk.vehicle?.nomor_polisi || spk.id;
        if (spk.status !== 'SELESAI') {
          blockedReasons.push(`${label} (status saat ini: ${spk.status}, wajib SELESAI)`);
        } else if (!spk.nota_url || !String(spk.nota_url).trim()) {
          blockedReasons.push(`${label} (belum mengunggah dokumen/foto nota perbaikan)`);
        } else {
          spkRecords.push(spk);
        }
      }

      if (blockedReasons.length > 0) {
        const err = new Error(`Arsip massal dibatalkan demi keamanan audit keuangan. Semua SPK terpilih wajib berstatus SELESAI dan sudah memiliki file nota:\n- ${blockedReasons.slice(0, 5).join('\n- ')}${blockedReasons.length > 5 ? `\n(+${blockedReasons.length - 5} lainnya)` : ''}`);
        err.statusCode = 400;
        throw err;
      }

      const batchTransitions = [];
      const batchUpdated = [];
      for (const spk of spkRecords) {
        const resItem = await applySpkTransition({
          spk,
          user: req.user,
          payload: {
            targetStatus: 'ARSIP',
            adminOverride: false,
            konfirmasi_serah_terima: true
          },
          transaction,
          ipAddress: getClientIp(req),
          extraAuditDetail: {
            bulk_archive: true,
            batch_id: batchId
          }
        });
        if (resItem.status !== 200) {
          const err = new Error(resItem.body?.error || 'Gagal mengarsipkan SPK.');
          err.statusCode = resItem.status;
          throw err;
        }
        const plainSpk = toPlainSpk(resItem.body);
        batchTransitions.push({
          spk: plainSpk,
          oldStatus: resItem.oldStatus,
          oldVendorId: resItem.oldVendorId
        });
        batchUpdated.push(plainSpk);
      }

      await logAudit({
        userId: req.user.id,
        aksi: 'BULK_ARCHIVE_SPK',
        entitas: 'SPK',
        entitasId: 'BULK',
        detailPerubahan: {
          batch_id: batchId,
          archived_count: batchUpdated.length,
          ids: batchUpdated.map((s) => s.id)
        },
        ipAddress: getClientIp(req),
        transaction
      });

      return { transitions: batchTransitions, updatedSpks: batchUpdated };
    });

    broadcastBulkSpkTransitions({
      transitions,
      actorName: req.user.nama_lengkap,
      actorRole: req.user.role
    });

    return res.status(200).json({
      message: `${updatedSpks.length} SPK yang sudah bernota lengkap berhasil diarsipkan secara massal.`,
      batchId,
      archivedCount: updatedSpks.length,
      updatedSpks
    });
  } catch (error) {
    return res.status(error.statusCode || 400).json({ error: error.message });
  }
});

// DELETE - hapus massal SPK (Soft Delete, eksklusif ADMIN)
router.post('/bulk-delete', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Tidak ada SPK yang dipilih untuk dihapus' });
    }

    await sequelize.transaction(async (transaction) => {
      const records = await SPK.findAll({
        where: { id: { [Op.in]: ids } },
        transaction
      });

      if (records.some(r => r.status === 'ARSIP')) {
        const err = new Error('SPK berstatus ARSIP terkunci permanen dan tidak dapat dihapus.');
        err.statusCode = 403;
        throw err;
      }

      await SPK.destroy({
        where: { id: { [Op.in]: ids } },
        transaction
      });

      await logAudit({
        userId: req.user.id,
        aksi: 'BULK_DELETE_SPK',
        entitas: 'SPK',
        entitasId: 'BULK',
        detailPerubahan: { ids },
        ipAddress: getClientIp(req),
        transaction
      });
    });

    broadcastSpkEvent({
      type: 'BULK_DELETED',
      ids,
      actorName: req.user.nama_lengkap,
      actorRole: req.user.role
    });

    res.json({ message: `${ids.length} SPK berhasil diarsip-hapus (soft delete).` });
  } catch (error) {
    res.status(error.statusCode || 500).json({ error: error.message });
  }
});

// DELETE — Soft delete SPK (ADMIN atau CLIENT hanya saat PENGAJUAN miliknya)
router.delete('/:id', authorizeRoles('ADMIN', 'CLIENT'), async (req, res) => {
  try {
    const result = await sequelize.transaction(async (transaction) => {
      const data = await SPK.findByPk(req.params.id, { transaction });
      if (!data) return { status: 404, body: { error: 'SPK tidak ditemukan' } };

      if (data.status === 'ARSIP') {
        return {
          status: 403,
          body: { message: 'Data SPK sudah berstatus ARSIP dan terkunci permanen.', error: 'Data SPK sudah berstatus ARSIP dan terkunci permanen.' }
        };
      }

      if (req.user.role === 'CLIENT') {
        if (data.created_by !== req.user.id || data.status !== 'PENGAJUAN') {
          return {
            status: 403,
            body: { message: 'Akses ditolak: CLIENT hanya dapat membatalkan pengajuan miliknya saat status masih PENGAJUAN.', error: 'Akses ditolak: CLIENT hanya dapat membatalkan pengajuan miliknya saat status masih PENGAJUAN.' }
          };
        }
      }

      await data.destroy({ transaction }); // Soft delete (paranoid: true)

      await logAudit({
        userId: req.user.id,
        aksi: 'DELETE_SPK',
        entitas: 'SPK',
        entitasId: data.id,
        detailPerubahan: { status: data.status, nomorSPK: data.nomorSPK || null },
        ipAddress: getClientIp(req),
        transaction
      });

      return { status: 204, body: null, deletedSpk: toPlainSpk(data) };
    });

    if (result.status === 204) {
      broadcastSpkEvent({
        type: 'DELETED',
        spk: result.deletedSpk,
        actorName: req.user.nama_lengkap,
        actorRole: req.user.role
      });
      return res.status(204).send();
    }
    return res.status(result.status).json(result.body);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Endpoint hard-delete via GET dinonaktifkan demi keamanan data Riwayat SPK (gunakan fitur Pulihkan / Soft Delete)
router.get('/force-cleanup/now', authorizeRoles('ADMIN'), (req, res) => {
  return res.status(405).json({
    error: 'Penghapusan permanen via GET dinonaktifkan untuk melindungi data Riwayat SPK. Gunakan fitur SPK Terhapus untuk memulihkan data.'
  });
});

module.exports = router;
