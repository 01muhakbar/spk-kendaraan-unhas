const express = require('express');
const { Op } = require('sequelize');
const { z } = require('zod');
const router = express.Router();
const VendorMaster = require('../../models/VendorMaster');
const SPK = require('../../models/SPK');
const User = require('../../models/User');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAuditSafe } = require('../../services/auditLogger');
const { ensureBillingAuditColumns } = require('../../services/spkBillingService');
const {
  addVendorEventsClient,
  removeVendorEventsClient,
  broadcastVendorEvent
} = require('../../services/vendorEventsHub');

const toPlain = (record) => (record && typeof record.toJSON === 'function' ? record.toJSON() : { ...record });
const normalizeVendorName = (val) => String(val || '').trim().replace(/\s+/g, ' ').toUpperCase();

const vendorSchema = z.object({
  nama_bengkel: z
    .string()
    .trim()
    .min(2, 'Nama bengkel/vendor minimal 2 karakter')
    .max(150, 'Nama bengkel/vendor maksimal 150 karakter'),
  alamat_kontak: z
    .string()
    .trim()
    .min(5, 'Alamat & kontak minimal 5 karakter')
    .max(500, 'Alamat & kontak maksimal 500 karakter'),
  tarif_jasa_persen: z
    .preprocess(
      (v) => (v === undefined || v === null || v === '' ? 10 : Number(v)),
      z.number({ invalid_type_error: 'Tarif jasa bengkel harus berupa angka.' })
        .min(0, 'Tarif jasa bengkel minimal 0%')
        .max(100, 'Tarif jasa bengkel maksimal 100%')
    )
    .optional()
    .default(10)
});

const sortVendors = (list) => [...list].sort((a, b) => {
  const nameDiff = String(a.nama_bengkel || '').localeCompare(String(b.nama_bengkel || ''), 'id', { sensitivity: 'base' });
  if (nameDiff !== 0) return nameDiff;
  const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
  const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
  return timeA - timeB;
});

const findDuplicateVendorName = async (rawName, excludeId = null) => {
  const target = normalizeVendorName(rawName);
  if (!target) return null;
  const rows = await VendorMaster.findAll({ attributes: ['id', 'nama_bengkel'] });
  if (!Array.isArray(rows)) return null;
  return rows.find((row) => {
    if (excludeId && String(row.id) === String(excludeId)) return false;
    return normalizeVendorName(row.nama_bengkel) === target;
  }) || null;
};

const todayWitaIso = () => new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);

const attachVendorUsageCounts = async (vendors) => {
  const plainList = vendors.map((v) => toPlain(v));
  if (plainList.length === 0) return [];

  const vendorIds = plainList.map((v) => v.id).filter(Boolean);
  const spkCountMap = new Map();
  const userCountMap = new Map();
  const workloadMap = new Map();
  const todayIso = todayWitaIso();

  const ensureWorkload = (key) => {
    if (!workloadMap.has(key)) {
      workloadMap.set(key, {
        waiting_entry: 0,
        in_progress: 0,
        waiting_parts: 0,
        waiting_approval: 0,
        ready_pickup: 0,
        active_total: 0,
        active_warranty_count: 0
      });
    }
    return workloadMap.get(key);
  };

  try {
    const [spkRows, userRows] = await Promise.all([
      SPK.findAll({
        attributes: ['vendorId', 'status', 'tahap_perbaikan', 'tanggalBerakhirGaransi', 'deletedAt'],
        where: { vendorId: { [Op.in]: vendorIds } },
        paranoid: false
      }),
      User.findAll({
        attributes: ['bengkel_id'],
        where: { bengkel_id: { [Op.in]: vendorIds } }
      })
    ]);

    if (Array.isArray(spkRows)) {
      for (const row of spkRows) {
        if (!row?.vendorId) continue;
        const key = String(row.vendorId);
        spkCountMap.set(key, (spkCountMap.get(key) || 0) + 1);

        if (row.deletedAt) continue;
        const w = ensureWorkload(key);
        if (row.status === 'SPK_TERBIT') {
          w.waiting_entry += 1;
        } else if (row.status === 'DALAM_PERBAIKAN') {
          w.active_total += 1;
          const stage = row.tahap_perbaikan || 'DIKERJAKAN';
          if (stage === 'MENUNGGU_SPAREPART') w.waiting_parts += 1;
          else if (stage === 'MENUNGGU_PERSETUJUAN') w.waiting_approval += 1;
          else if (stage === 'SIAP_DIAMBIL') w.ready_pickup += 1;
          else w.in_progress += 1;
        }
        if (
          ['SELESAI', 'ARSIP'].includes(row.status) &&
          row.tanggalBerakhirGaransi &&
          String(row.tanggalBerakhirGaransi).slice(0, 10) >= todayIso
        ) {
          w.active_warranty_count += 1;
        }
      }
    }

    if (Array.isArray(userRows)) {
      for (const row of userRows) {
        if (!row?.bengkel_id) continue;
        const key = String(row.bengkel_id);
        userCountMap.set(key, (userCountMap.get(key) || 0) + 1);
      }
    }
  } catch {
    // Graceful fallback if relation count query unavailable
  }

  return plainList.map((v) => ({
    ...v,
    spk_count: spkCountMap.get(String(v.id)) || 0,
    user_count: userCountMap.get(String(v.id)) || 0,
    workload: ensureWorkload(String(v.id))
  }));
};

router.use(authenticate);
router.use(async (_req, _res, next) => {
  await ensureBillingAuditColumns();
  next();
});

// GET /api/v1/vendors/events — SSE realtime Master Bengkel (khusus ADMIN)
router.get('/events', authorizeRoles('ADMIN'), (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const clientId = addVendorEventsClient(res, req.user);
  res.write(`event: connected\ndata: ${JSON.stringify({ clientId, timestamp: new Date().toISOString() })}\n\n`);

  req.on('close', () => {
    removeVendorEventsClient(clientId);
  });
});

// GET all vendors (VENDOR hanya melihat datanya sendiri)
router.get('/', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    const where = req.user.role === 'VENDOR' ? { id: req.user.bengkel_id } : {};
    const vendors = await VendorMaster.findAll({ where });
    const enriched = await attachVendorUsageCounts(vendors);
    res.json(sortVendors(enriched));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST new vendor (ADMIN only, validasi ketat + anti-duplikat nama bengkel)
router.post('/', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const parsed = vendorSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Data bengkel/vendor tidak valid.';
      return res.status(400).json({ error: firstError, details: parsed.error.issues });
    }

    const dupVendor = await findDuplicateVendorName(parsed.data.nama_bengkel);
    if (dupVendor) {
      return res.status(409).json({
        error: `Bengkel/vendor "${parsed.data.nama_bengkel}" sudah terdaftar di Master Bengkel.`
      });
    }

    const newVendor = await VendorMaster.create(parsed.data);
    const responsePayload = {
      ...toPlain(newVendor),
      spk_count: 0,
      user_count: 0
    };

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'CREATE_VENDOR',
      entitas: 'VENDOR',
      entitasId: newVendor.id,
      detailPerubahan: {
        nama_bengkel: newVendor.nama_bengkel,
        alamat_kontak: newVendor.alamat_kontak,
        tarif_jasa_persen: Number(newVendor.tarif_jasa_persen ?? 10)
      },
      ipAddress: getClientIp(req)
    });

    broadcastVendorEvent({
      type: 'VENDOR_CREATED',
      vendor: responsePayload,
      actorName: req.user?.nama_lengkap || null
    });

    res.status(201).json(responsePayload);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT update vendor (ADMIN only, validasi ketat + dukung simpan tanpa perubahan)
router.put('/:id', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const vendor = await VendorMaster.findByPk(req.params.id);
    if (!vendor) {
      return res.status(404).json({ error: 'Data bengkel/vendor tidak ditemukan.' });
    }

    const parsed = vendorSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Data bengkel/vendor tidak valid.';
      return res.status(400).json({ error: firstError, details: parsed.error.issues });
    }

    const dupVendor = await findDuplicateVendorName(parsed.data.nama_bengkel, req.params.id);
    if (dupVendor) {
      return res.status(409).json({
        error: `Nama bengkel "${parsed.data.nama_bengkel}" sudah digunakan oleh bengkel lain.`
      });
    }

    const beforeSnapshot = {
      nama_bengkel: vendor.nama_bengkel,
      alamat_kontak: vendor.alamat_kontak || '',
      tarif_jasa_persen: Number(vendor.tarif_jasa_persen ?? 10)
    };

    await vendor.update(parsed.data);
    const updatedVendor = await VendorMaster.findByPk(req.params.id);
    const [responsePayload] = await attachVendorUsageCounts([updatedVendor || vendor]);

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'UPDATE_VENDOR',
      entitas: 'VENDOR',
      entitasId: req.params.id,
      detailPerubahan: {
        nama_bengkel: responsePayload.nama_bengkel,
        alamat_kontak: responsePayload.alamat_kontak,
        tarif_jasa_persen: Number(responsePayload.tarif_jasa_persen ?? 10),
        sebelum: beforeSnapshot,
        sesudah: {
          nama_bengkel: responsePayload.nama_bengkel,
          alamat_kontak: responsePayload.alamat_kontak || '',
          tarif_jasa_persen: Number(responsePayload.tarif_jasa_persen ?? 10)
        }
      },
      ipAddress: getClientIp(req)
    });

    broadcastVendorEvent({
      type: 'VENDOR_UPDATED',
      vendor: responsePayload,
      actorName: req.user?.nama_lengkap || null
    });

    return res.json(responsePayload);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE vendor — Dilindungi agar bengkel yang terikat ke SPK atau Akun VENDOR tidak bisa terhapus
router.delete('/:id', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const vendor = await VendorMaster.findByPk(req.params.id);
    if (!vendor) {
      return res.status(404).json({ error: 'Data bengkel/vendor tidak ditemukan.' });
    }

    const [spkCount, userCount] = await Promise.all([
      SPK.count({ where: { vendorId: vendor.id }, paranoid: false }),
      User.count({ where: { bengkel_id: vendor.id } })
    ]);

    if (spkCount > 0 || userCount > 0) {
      const reasons = [];
      if (spkCount > 0) reasons.push(`${spkCount} riwayat SPK`);
      if (userCount > 0) reasons.push(`${userCount} akun bengkel (VENDOR)`);
      return res.status(409).json({
        error: `Bengkel "${vendor.nama_bengkel}" tidak dapat dihapus karena masih terikat dengan ${reasons.join(' dan ')}. Gunakan tombol Edit jika hanya ingin memperbarui nama atau alamat/kontak.`,
        spk_count: spkCount,
        user_count: userCount
      });
    }

    const deletedSnapshot = {
      id: vendor.id,
      nama_bengkel: vendor.nama_bengkel,
      alamat_kontak: vendor.alamat_kontak || ''
    };

    if (typeof vendor.destroy === 'function') {
      await vendor.destroy();
    } else {
      await VendorMaster.destroy({ where: { id: vendor.id } });
    }

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'DELETE_VENDOR',
      entitas: 'VENDOR',
      entitasId: deletedSnapshot.id,
      detailPerubahan: {
        nama_bengkel: deletedSnapshot.nama_bengkel,
        alamat_kontak: deletedSnapshot.alamat_kontak
      },
      ipAddress: getClientIp(req)
    });

    broadcastVendorEvent({
      type: 'VENDOR_DELETED',
      vendorId: deletedSnapshot.id,
      actorName: req.user?.nama_lengkap || null
    });

    return res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
