const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const sequelize = require('../../config/database');
const InvoiceBatch = require('../../models/InvoiceBatch');
const SPK = require('../../models/SPK');
const Vehicle = require('../../models/Vehicle');
const VendorMaster = require('../../models/VendorMaster');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAudit } = require('../../services/auditLogger');
const { sanitizeCsvCell } = require('../../utils/csvSafe');
const { broadcastSpkEvent } = require('../../services/spkEventsHub');
const {
  ISO_DATE_RE,
  ensureBillingAuditColumns,
  extractBillingTotals
} = require('../../services/spkBillingService');

const toPlain = (record) => (record && typeof record.toJSON === 'function' ? record.toJSON() : { ...record });
const todayISO = () => new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);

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

const VALID_INVOICE_TRANSITIONS = {
  DIAJUKAN: new Set(['VERIFIKASI_KEUANGAN', 'LUNAS', 'DITOLAK']),
  VERIFIKASI_KEUANGAN: new Set(['LUNAS', 'DITOLAK'])
};

router.use(authenticate);
router.use(async (_req, _res, next) => {
  await ensureBillingAuditColumns();
  next();
});

// GET /api/v1/invoices — Daftar rekap tagihan + daftar SPK ARSIP siap ditagih + ringkasan keuangan
router.get('/', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    if (req.user.role === 'VENDOR' && !req.user.bengkel_id) {
      return res.status(403).json({ error: 'Akun bengkel belum terhubung dengan Master Bengkel.' });
    }

    const vendorFilter = req.user.role === 'VENDOR' ? { vendorId: req.user.bengkel_id } : {};
    const statusFilter = req.query.status ? String(req.query.status).trim().toUpperCase() : '';

    const [allBatchesRaw, arsipSpksRaw] = await Promise.all([
      InvoiceBatch.findAll({
        where: vendorFilter,
        include: [{ model: VendorMaster, as: 'vendor' }],
        order: [['createdAt', 'DESC']]
      }),
      SPK.findAll({
        where: { ...vendorFilter, status: 'ARSIP' },
        include: [
          { model: Vehicle, as: 'vehicle' },
          { model: VendorMaster, as: 'vendor' }
        ],
        order: [['tahun', 'DESC'], ['nomorUrut', 'DESC']]
      })
    ]);

    const spksByBatch = new Map();
    const eligibleSpks = [];

    for (const row of (arsipSpksRaw || [])) {
      const plain = toPlain(row);
      const billing = extractBillingTotals(plain.rincian_biaya, plain.tabelPekerjaan);
      const enriched = {
        ...plain,
        billing_summary: billing
      };
      if (plain.invoice_batch_id) {
        const key = String(plain.invoice_batch_id);
        if (!spksByBatch.has(key)) spksByBatch.set(key, []);
        spksByBatch.get(key).push(enriched);
      } else if (!plain.is_warranty_claim && billing.grandTotal > 0) {
        eligibleSpks.push(enriched);
      }
    }

    const allBatches = (allBatchesRaw || []).map((b) => {
      const plain = toPlain(b);
      return {
        ...plain,
        subtotal_sparepart: Number(plain.subtotal_sparepart || 0),
        subtotal_jasa: Number(plain.subtotal_jasa || 0),
        total_tagihan: Number(plain.total_tagihan || 0),
        spks: spksByBatch.get(String(plain.id)) || []
      };
    });

    const summary = {
      siapDitagihCount: eligibleSpks.length,
      siapDitagihTotal: eligibleSpks.reduce((s, x) => s + (x.billing_summary?.grandTotal || 0), 0),
      diajukanCount: 0,
      diajukanTotal: 0,
      verifikasiCount: 0,
      verifikasiTotal: 0,
      lunasCount: 0,
      lunasTotal: 0
    };

    for (const b of allBatches) {
      if (b.status === 'DIAJUKAN') {
        summary.diajukanCount += 1;
        summary.diajukanTotal += b.total_tagihan;
      } else if (b.status === 'VERIFIKASI_KEUANGAN') {
        summary.verifikasiCount += 1;
        summary.verifikasiTotal += b.total_tagihan;
      } else if (b.status === 'LUNAS') {
        summary.lunasCount += 1;
        summary.lunasTotal += b.total_tagihan;
      }
    }

    const batches = statusFilter
      ? allBatches.filter((b) => b.status === statusFilter)
      : allBatches;

    return res.json({ batches, eligibleSpks, summary });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/invoices — Buat Rekap Tagihan Gabungan (Invoice Batching dari 1..200 SPK ARSIP)
router.post('/', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    if (req.user.role === 'VENDOR' && !req.user.bengkel_id) {
      return res.status(403).json({ error: 'Akun bengkel belum terhubung dengan Master Bengkel.' });
    }

    const {
      spkIds,
      nomor_rekap,
      periode,
      tanggal_pengajuan,
      lampiran_url,
      catatan_vendor
    } = req.body || {};

    if (!Array.isArray(spkIds) || spkIds.length === 0) {
      return res.status(400).json({ error: 'Pilih minimal 1 SPK berstatus Arsip untuk dibuatkan rekap tagihan.' });
    }
    const uniqueIds = [...new Set(spkIds.filter(Boolean).map(String))];
    if (uniqueIds.length === 0 || uniqueIds.length > 200) {
      return res.status(400).json({ error: 'Jumlah SPK dalam satu rekap tagihan harus antara 1 hingga 200.' });
    }

    const cleanNomorRekap = typeof nomor_rekap === 'string' ? nomor_rekap.trim().slice(0, 100) : '';
    if (cleanNomorRekap.length < 3) {
      return res.status(400).json({ error: 'Nomor Rekap / Invoice Gabungan wajib diisi (minimal 3 karakter).' });
    }

    const cleanPeriode = typeof periode === 'string' ? periode.trim().slice(0, 30) : todayISO().slice(0, 7);
    const cleanTgl = typeof tanggal_pengajuan === 'string' && ISO_DATE_RE.test(tanggal_pengajuan.trim())
      ? tanggal_pengajuan.trim()
      : todayISO();
    const cleanLampiran = typeof lampiran_url === 'string' ? lampiran_url.trim() : '';
    if (cleanLampiran && !isValidSafeUrl(cleanLampiran)) {
      return res.status(400).json({ error: 'URL lampiran dokumen rekap tagihan tidak valid.' });
    }
    const cleanCatatan = typeof catatan_vendor === 'string' ? catatan_vendor.trim().slice(0, 1000) : '';

    const result = await sequelize.transaction(async (transaction) => {
      const existingDup = await InvoiceBatch.findOne({
        where: { nomor_rekap: cleanNomorRekap },
        transaction
      });
      if (existingDup) {
        return {
          status: 409,
          body: { error: `Nomor Rekap / Invoice "${cleanNomorRekap}" sudah pernah digunakan. Gunakan nomor invoice baru.` }
        };
      }

      const spkRows = [];
      let batchVendorId = null;
      let subtotalSparepart = 0;
      let subtotalJasa = 0;
      let totalTagihan = 0;

      for (const id of uniqueIds) {
        const spk = await SPK.findByPk(id, {
          include: [
            { model: Vehicle, as: 'vehicle' },
            { model: VendorMaster, as: 'vendor' }
          ],
          transaction
        });
        if (!spk) {
          return { status: 404, body: { error: `SPK dengan ID ${id} tidak ditemukan.` } };
        }
        const label = spk.nomorSPK || spk.vehicle?.nomor_polisi || spk.id;
        if (req.user.role === 'VENDOR' && spk.vendorId !== req.user.bengkel_id) {
          return { status: 403, body: { error: `Akses ditolak: SPK ${label} bukan milik bengkel Anda.` } };
        }
        if (spk.status !== 'ARSIP') {
          return { status: 400, body: { error: `SPK ${label} berstatus ${spk.status}. Hanya SPK berstatus ARSIP (siap bayar) yang dapat ditagihkan.` } };
        }
        if (spk.invoice_batch_id) {
          return { status: 409, body: { error: `SPK ${label} sudah tergabung dalam rekap tagihan lain (mencegah penagihan ganda).` } };
        }
        if (spk.is_warranty_claim) {
          return { status: 400, body: { error: `SPK ${label} merupakan Klaim Garansi (Rp 0) dan tidak boleh ditagihkan ulang.` } };
        }
        if (!spk.vendorId) {
          return { status: 400, body: { error: `SPK ${label} belum memiliki bengkel rekanan.` } };
        }
        if (!batchVendorId) {
          batchVendorId = spk.vendorId;
        } else if (String(batchVendorId) !== String(spk.vendorId)) {
          return { status: 400, body: { error: 'Semua SPK dalam satu rekap tagihan wajib berasal dari bengkel rekanan yang sama.' } };
        }

        const b = extractBillingTotals(spk.rincian_biaya, spk.tabelPekerjaan);
        if (b.grandTotal <= 0) {
          return { status: 400, body: { error: `SPK ${label} memiliki total biaya Rp 0 sehingga tidak dapat dimasukkan ke tagihan.` } };
        }
        subtotalSparepart += b.subtotalSparepart;
        subtotalJasa += b.subtotalJasa;
        totalTagihan += b.grandTotal;
        spkRows.push(spk);
      }

      const createdBatch = await InvoiceBatch.create({
        nomor_rekap: cleanNomorRekap,
        vendorId: batchVendorId,
        periode: cleanPeriode || null,
        tanggal_pengajuan: cleanTgl,
        status: 'DIAJUKAN',
        jumlah_spk: spkRows.length,
        subtotal_sparepart: subtotalSparepart,
        subtotal_jasa: subtotalJasa,
        total_tagihan: totalTagihan,
        lampiran_url: cleanLampiran || null,
        catatan_vendor: cleanCatatan || null,
        submitted_by: req.user.id
      }, { transaction });

      const updatedSpks = [];
      for (const spk of spkRows) {
        await spk.update({
          invoice_batch_id: createdBatch.id,
          status_pembayaran: 'DIAJUKAN',
          updated_by: req.user.id
        }, { transaction });
        updatedSpks.push(toPlain(spk));
      }

      await logAudit({
        userId: req.user.id,
        aksi: 'CREATE_INVOICE_BATCH',
        entitas: 'INVOICE_BATCH',
        entitasId: createdBatch.id,
        detailPerubahan: {
          nomor_rekap: cleanNomorRekap,
          vendorId: batchVendorId,
          periode: cleanPeriode,
          jumlah_spk: spkRows.length,
          total_tagihan: totalTagihan,
          spk_ids: uniqueIds
        },
        ipAddress: getClientIp(req),
        transaction
      });

      const vendorObj = spkRows[0]?.vendor ? toPlain(spkRows[0].vendor) : null;
      return {
        status: 201,
        body: {
          ...toPlain(createdBatch),
          vendor: vendorObj,
          spks: updatedSpks
        },
        updatedSpks
      };
    });

    if (result.status === 201 && Array.isArray(result.updatedSpks)) {
      for (const spkPlain of result.updatedSpks) {
        broadcastSpkEvent({
          type: 'UPDATED',
          spk: spkPlain,
          actorName: req.user.nama_lengkap,
          actorRole: req.user.role
        });
      }
    }

    return res.status(result.status).json(result.body);
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'Nomor Rekap / Invoice sudah digunakan.' });
    }
    return res.status(500).json({ error: error.message });
  }
});

// PATCH /api/v1/invoices/:id/status — Verifikasi Keuangan, Pelunasan (LUNAS), atau Pengembalian (DITOLAK) [Khusus ADMIN]
router.patch('/:id/status', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const {
      status: requestedStatus,
      catatan_keuangan,
      nomor_referensi_bayar,
      tanggal_bayar
    } = req.body || {};

    const nextStatus = typeof requestedStatus === 'string' ? requestedStatus.trim().toUpperCase() : '';
    if (!['VERIFIKASI_KEUANGAN', 'LUNAS', 'DITOLAK'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Status pembayaran tidak valid (gunakan VERIFIKASI_KEUANGAN, LUNAS, atau DITOLAK).' });
    }

    const cleanNote = typeof catatan_keuangan === 'string' ? catatan_keuangan.trim().slice(0, 1000) : '';
    const cleanRef = typeof nomor_referensi_bayar === 'string' ? nomor_referensi_bayar.trim().slice(0, 120) : '';
    const cleanTglBayar = typeof tanggal_bayar === 'string' ? tanggal_bayar.trim() : '';

    if (nextStatus === 'DITOLAK' && cleanNote.length < 3) {
      return res.status(400).json({ error: 'Alasan pengembalian/penolakan rekap tagihan wajib diisi (minimal 3 karakter).' });
    }
    if (nextStatus === 'LUNAS') {
      if (cleanRef.length < 3) {
        return res.status(400).json({ error: 'Nomor Referensi Bayar / SP2D / Bukti Transfer wajib diisi saat menandai Lunas.' });
      }
      if (!ISO_DATE_RE.test(cleanTglBayar)) {
        return res.status(400).json({ error: 'Tanggal Transfer / Pembayaran wajib diisi dengan format YYYY-MM-DD.' });
      }
    }

    const result = await sequelize.transaction(async (transaction) => {
      const batch = await InvoiceBatch.findByPk(req.params.id, {
        include: [{ model: VendorMaster, as: 'vendor' }],
        transaction
      });
      if (!batch) {
        return { status: 404, body: { error: 'Rekap tagihan tidak ditemukan.' } };
      }

      if (batch.status === 'LUNAS') {
        return { status: 400, body: { error: 'Rekap tagihan yang sudah LUNAS terkunci dan tidak dapat diubah.' } };
      }
      const allowed = VALID_INVOICE_TRANSITIONS[batch.status];
      if (!allowed || !allowed.has(nextStatus)) {
        return { status: 400, body: { error: `Transisi status dari ${batch.status} ke ${nextStatus} tidak diizinkan.` } };
      }

      const oldStatus = batch.status;
      const now = new Date();
      const batchUpdates = {
        status: nextStatus,
        catatan_keuangan: cleanNote || batch.catatan_keuangan || null
      };
      if (nextStatus === 'VERIFIKASI_KEUANGAN') {
        batchUpdates.verified_by = req.user.id;
        batchUpdates.verified_at = now;
      } else if (nextStatus === 'LUNAS') {
        batchUpdates.verified_by = batch.verified_by || req.user.id;
        batchUpdates.verified_at = batch.verified_at || now;
        batchUpdates.paid_by = req.user.id;
        batchUpdates.paid_at = now;
        batchUpdates.nomor_referensi_bayar = cleanRef;
        batchUpdates.tanggal_bayar = cleanTglBayar;
      }

      await batch.update(batchUpdates, { transaction });

      const linkedSpks = await SPK.findAll({
        where: { invoice_batch_id: batch.id },
        include: [
          { model: Vehicle, as: 'vehicle' },
          { model: VendorMaster, as: 'vendor' }
        ],
        transaction
      });

      const updatedSpks = [];
      for (const spk of (linkedSpks || [])) {
        if (nextStatus === 'DITOLAK') {
          await spk.update({
            invoice_batch_id: null,
            status_pembayaran: null,
            updated_by: req.user.id
          }, { transaction });
        } else {
          await spk.update({
            status_pembayaran: nextStatus,
            updated_by: req.user.id
          }, { transaction });
        }
        updatedSpks.push(toPlain(spk));
      }

      await logAudit({
        userId: req.user.id,
        aksi: 'UPDATE_INVOICE_BATCH_STATUS',
        entitas: 'INVOICE_BATCH',
        entitasId: batch.id,
        detailPerubahan: {
          nomor_rekap: batch.nomor_rekap,
          status_sebelum: oldStatus,
          status_sesudah: nextStatus,
          nomor_referensi_bayar: cleanRef || null,
          tanggal_bayar: cleanTglBayar || null,
          catatan_keuangan: cleanNote || null,
          affected_spk_count: updatedSpks.length
        },
        ipAddress: getClientIp(req),
        transaction
      });

      const reloaded = await batch.reload({
        include: [{ model: VendorMaster, as: 'vendor' }],
        transaction
      });

      return {
        status: 200,
        body: {
          ...toPlain(reloaded),
          spks: nextStatus === 'DITOLAK' ? [] : updatedSpks
        },
        updatedSpks
      };
    });

    if (result.status === 200 && Array.isArray(result.updatedSpks)) {
      for (const spkPlain of result.updatedSpks) {
        broadcastSpkEvent({
          type: 'UPDATED',
          spk: spkPlain,
          actorName: req.user.nama_lengkap,
          actorRole: req.user.role
        });
      }
    }

    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// GET /api/v1/invoices/:id/export/csv — Export rincian SPK dalam 1 Rekap Tagihan ke CSV
router.get('/:id/export/csv', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    const batch = await InvoiceBatch.findByPk(req.params.id, {
      include: [{ model: VendorMaster, as: 'vendor' }]
    });
    if (!batch) return res.status(404).json({ error: 'Rekap tagihan tidak ditemukan.' });
    if (req.user.role === 'VENDOR' && String(batch.vendorId) !== String(req.user.bengkel_id)) {
      return res.status(403).json({ error: 'Akses ditolak: Rekap tagihan ini bukan milik bengkel Anda.' });
    }

    const spks = await SPK.findAll({
      where: { invoice_batch_id: batch.id },
      include: [{ model: Vehicle, as: 'vehicle' }],
      order: [['tahun', 'ASC'], ['nomorUrut', 'ASC']]
    });

    const headers = [
      'Nomor Rekap', 'Periode', 'Status Pembayaran', 'Tanggal Pengajuan', 'Nomor Ref Bayar', 'Tanggal Bayar',
      'Bengkel', 'Nomor SPK', 'No. Polisi', 'Merek/Type', 'Tanggal Selesai', 'Nomor Nota',
      'Subtotal Sparepart (Rp)', 'Subtotal Jasa (Rp)', 'Grand Total (Rp)'
    ];
    const lines = [
      headers.map(sanitizeCsvCell).join(','),
      ...(spks || []).map((s) => {
        const b = extractBillingTotals(s.rincian_biaya, s.tabelPekerjaan);
        return [
          batch.nomor_rekap, batch.periode || '', batch.status, batch.tanggal_pengajuan || '',
          batch.nomor_referensi_bayar || '', batch.tanggal_bayar || '',
          batch.vendor?.nama_bengkel || '', s.nomorSPK || '-', s.vehicle?.nomor_polisi || '-',
          s.vehicle?.merek_type || '-', s.tanggalSelesaiBengkel || '', s.nomor_nota || '',
          b.subtotalSparepart, b.subtotalJasa, b.grandTotal
        ].map(sanitizeCsvCell).join(',');
      })
    ];

    const safeFile = String(batch.nomor_rekap || batch.id).replace(/[^a-zA-Z0-9_-]/g, '-');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="rekap-tagihan-${safeFile}.csv"`);
    return res.status(200).send('\uFEFF' + lines.join('\r\n'));
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

module.exports = router;
