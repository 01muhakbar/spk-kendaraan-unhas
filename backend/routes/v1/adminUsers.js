const express = require('express');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { z } = require('zod');
const router = express.Router();

const User = require('../../models/User');
const VendorMaster = require('../../models/VendorMaster');
const Vehicle = require('../../models/Vehicle');
const SPK = require('../../models/SPK');
const sequelize = require('../../config/database');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAudit } = require('../../services/auditLogger');
const {
  addUserEventsClient,
  removeUserEventsClient,
  broadcastUserEvent
} = require('../../services/userEventsHub');
const { broadcastVehicleEvent } = require('../../services/vehicleEventsHub');

const BCRYPT_ROUNDS = 10;

const sanitizeUser = (user) => ({
  id: user.id,
  nama_lengkap: user.nama_lengkap,
  email: user.email,
  no_hp: user.no_hp,
  nip_nik: user.nip_nik,
  nomor_polisi_daftar: user.nomor_polisi_daftar || null,
  role: user.role,
  status_akun: user.status_akun,
  bengkel_id: user.bengkel_id || null,
  kendaraan_id: user.kendaraan_id || null,
  bengkel: user.bengkel || undefined,
  kendaraan: user.kendaraan || undefined,
  created_at: user.created_at,
  updated_at: user.updated_at
});

const optionalNipNikSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z.string().trim().min(5, 'NIP/NIK minimal 5 karakter jika diisi').max(30).optional().nullable()
);

const optionalUuidSchema = (fieldLabel) => z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z.string().uuid(`${fieldLabel} harus berupa UUID valid`).optional().nullable()
);

const baseUserFields = {
  nama_lengkap: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(100),
  email: z.string().trim().email('Format email tidak valid').max(100),
  no_hp: z.string().trim().min(8, 'Nomor HP minimal 8 digit').max(20),
  nip_nik: optionalNipNikSchema,
  role: z.enum(['ADMIN', 'VENDOR', 'CLIENT']),
  bengkel_id: optionalUuidSchema('bengkel_id'),
  kendaraan_id: optionalUuidSchema('kendaraan_id'),
  sync_vehicle_driver: z.boolean().optional()
};

const adminCreateUserSchema = z.object({
  ...baseUserFields,
  password: z.string().min(8, 'Password minimal 8 karakter').max(100)
});

const updateUserSchema = z.object(baseUserFields);

const updateStatusSchema = z.object({
  status_akun: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED']),
  kendaraan_id: optionalUuidSchema('kendaraan_id'),
  bengkel_id: optionalUuidSchema('bengkel_id'),
  sync_vehicle_driver: z.boolean().optional()
});

const resetPasswordSchema = z.object({
  password: z.string().min(8, 'Password baru minimal 8 karakter').max(100)
});

async function resolveLinkedEntities({ role, bengkel_id, kendaraan_id }) {
  if (role === 'VENDOR' && !bengkel_id) {
    return { status: 400, message: 'Akun VENDOR wajib memilih bengkel_id.' };
  }

  let vendor = null;
  if (bengkel_id) {
    vendor = await VendorMaster.findByPk(bengkel_id);
    if (!vendor) {
      return { status: 404, message: 'Bengkel tidak ditemukan di Master Bengkel.' };
    }
  }

  let vehicle = null;
  if (kendaraan_id) {
    vehicle = await Vehicle.findByPk(kendaraan_id);
    if (!vehicle) {
      return { status: 404, message: 'Kendaraan tidak ditemukan di Master Kendaraan.' };
    }
  }

  return { vendor, vehicle };
}

async function syncVehicleDriverIfRequested({ syncDriver, role, vehicle, driverName, transaction }) {
  if (
    syncDriver === true &&
    role === 'CLIENT' &&
    vehicle &&
    driverName &&
    typeof vehicle.update === 'function'
  ) {
    await vehicle.update({ nama_sopir: driverName }, { transaction });
    return typeof vehicle.toJSON === 'function'
      ? vehicle.toJSON()
      : { ...vehicle, nama_sopir: driverName };
  }
  return null;
}

async function isLastActiveAdmin(targetUser) {
  if (!targetUser || targetUser.role !== 'ADMIN' || targetUser.status_akun !== 'ACTIVE') {
    return false;
  }
  const activeAdmins = await User.findAll({
    where: { role: 'ADMIN', status_akun: 'ACTIVE' },
    attributes: ['id']
  });
  if (!Array.isArray(activeAdmins)) return false;
  return activeAdmins.length <= 1;
}

// Semua endpoint di bawah ini eksklusif untuk ADMIN
router.use(authenticate, authorizeRoles('ADMIN'));

// GET /api/v1/admin/users/events — SSE realtime untuk daftar akun & pendaftar sopir baru (khusus ADMIN)
router.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const clientId = addUserEventsClient(res, req.user);
  res.write(`event: connected\ndata: ${JSON.stringify({ clientId, timestamp: new Date().toISOString() })}\n\n`);

  req.on('close', () => {
    removeUserEventsClient(clientId);
  });
});

// GET /api/v1/admin/users
router.get('/', async (req, res) => {
  try {
    const where = {};
    if (req.query.status && ['PENDING', 'ACTIVE', 'SUSPENDED'].includes(String(req.query.status).toUpperCase())) {
      where.status_akun = String(req.query.status).toUpperCase();
    }
    if (req.query.role && ['ADMIN', 'VENDOR', 'CLIENT'].includes(String(req.query.role).toUpperCase())) {
      where.role = String(req.query.role).toUpperCase();
    }

    const users = await User.findAll({
      where,
      attributes: { exclude: ['password_hash'] },
      include: [
        { model: VendorMaster, as: 'bengkel', attributes: ['id', 'nama_bengkel'] },
        { model: Vehicle, as: 'kendaraan', attributes: ['id', 'nomor_polisi', 'merek_type'] }
      ],
      order: [['created_at', 'DESC']]
    });

    return res.json(users.map(sanitizeUser));
  } catch (error) {
    return res.status(500).json({ message: 'Gagal memuat daftar akun.', error: error.message });
  }
});

// POST /api/v1/admin/users — Onboarding internal (ADMIN, VENDOR, atau CLIENT terverifikasi langsung ACTIVE)
router.post('/', async (req, res) => {
  try {
    const parsed = adminCreateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Data pengguna tidak valid.';
      return res.status(400).json({ message: firstError, error: firstError, details: parsed.error.issues });
    }

    const { nama_lengkap, no_hp, nip_nik, password, role, bengkel_id, kendaraan_id, sync_vehicle_driver } = parsed.data;
    const emailNormalized = parsed.data.email.toLowerCase();

    const entityResult = await resolveLinkedEntities({ role, bengkel_id, kendaraan_id });
    if (entityResult.status) {
      return res.status(entityResult.status).json({ message: entityResult.message, error: entityResult.message });
    }

    const existing = await User.findOne({ where: { email: emailNormalized } });
    if (existing) {
      return res.status(409).json({ message: 'Email sudah terdaftar.', error: 'Email sudah terdaftar.' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    let syncedVehicle = null;
    const createdUser = await sequelize.transaction(async (transaction) => {
      const user = await User.create({
        nama_lengkap,
        email: emailNormalized,
        no_hp,
        nip_nik: nip_nik || null,
        password_hash: passwordHash,
        role,
        status_akun: 'ACTIVE',
        bengkel_id: role === 'VENDOR' ? bengkel_id : null,
        kendaraan_id: role === 'CLIENT' ? (kendaraan_id || null) : null
      }, { transaction });

      syncedVehicle = await syncVehicleDriverIfRequested({
        syncDriver: sync_vehicle_driver,
        role,
        vehicle: entityResult.vehicle,
        driverName: nama_lengkap,
        transaction
      });

      await logAudit({
        userId: req.user.id,
        aksi: 'ADMIN_CREATE_USER',
        entitas: 'USER',
        entitasId: user.id,
        detailPerubahan: {
          role: user.role,
          status_akun: user.status_akun,
          bengkel_id: user.bengkel_id,
          kendaraan_id: user.kendaraan_id,
          sync_vehicle_driver: Boolean(sync_vehicle_driver)
        },
        ipAddress: getClientIp(req),
        transaction
      });

      return user;
    });

    const sanitized = sanitizeUser(createdUser);
    broadcastUserEvent({ type: 'USER_CREATED', user: sanitized });
    if (syncedVehicle) {
      broadcastVehicleEvent({ type: 'VEHICLE_UPDATED', vehicle: syncedVehicle, actorName: req.user?.nama_lengkap || null });
    }

    return res.status(201).json({
      message: `Akun ${role} berhasil dibuat dan langsung aktif.`,
      user: sanitized
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ message: 'Email sudah terdaftar.', error: 'Email sudah terdaftar.' });
    }
    return res.status(500).json({ message: 'Gagal membuat akun pengguna.', error: error.message });
  }
});

// PUT /api/v1/admin/users/:id — Perbarui profil, role, & pengikatan kendaraan/bengkel pengguna
router.put('/:id', async (req, res) => {
  try {
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Data pengguna tidak valid.';
      return res.status(400).json({ message: firstError, error: firstError, details: parsed.error.issues });
    }

    const targetUser = await User.findByPk(req.params.id);
    if (!targetUser) {
      return res.status(404).json({ message: 'Pengguna tidak ditemukan.', error: 'Pengguna tidak ditemukan.' });
    }

    const { nama_lengkap, no_hp, nip_nik, role, bengkel_id, kendaraan_id, sync_vehicle_driver } = parsed.data;
    const emailNormalized = parsed.data.email.toLowerCase();

    if (targetUser.id === req.user.id && role !== 'ADMIN') {
      return res.status(400).json({ message: 'Admin tidak dapat mengubah role akunnya sendiri.', error: 'Admin tidak dapat mengubah role akunnya sendiri.' });
    }

    if (targetUser.role === 'ADMIN' && role !== 'ADMIN' && await isLastActiveAdmin(targetUser)) {
      return res.status(409).json({
        message: 'Tidak dapat mengubah role karena ini adalah satu-satunya akun Admin aktif.',
        error: 'Tidak dapat mengubah role karena ini adalah satu-satunya akun Admin aktif.'
      });
    }

    const entityResult = await resolveLinkedEntities({ role, bengkel_id, kendaraan_id });
    if (entityResult.status) {
      return res.status(entityResult.status).json({ message: entityResult.message, error: entityResult.message });
    }

    const existing = await User.findOne({ where: { email: emailNormalized } });
    if (existing && existing.id !== targetUser.id) {
      return res.status(409).json({ message: 'Email sudah digunakan oleh akun lain.', error: 'Email sudah digunakan oleh akun lain.' });
    }

    const beforeSnapshot = {
      nama_lengkap: targetUser.nama_lengkap,
      email: targetUser.email,
      role: targetUser.role,
      bengkel_id: targetUser.bengkel_id,
      kendaraan_id: targetUser.kendaraan_id
    };

    let syncedVehicle = null;
    await sequelize.transaction(async (transaction) => {
      await targetUser.update({
        nama_lengkap,
        email: emailNormalized,
        no_hp,
        nip_nik: nip_nik || null,
        role,
        bengkel_id: role === 'VENDOR' ? (bengkel_id || null) : null,
        kendaraan_id: role === 'CLIENT' ? (kendaraan_id || null) : null
      }, { transaction });

      syncedVehicle = await syncVehicleDriverIfRequested({
        syncDriver: sync_vehicle_driver,
        role,
        vehicle: entityResult.vehicle,
        driverName: nama_lengkap,
        transaction
      });

      await logAudit({
        userId: req.user.id,
        aksi: 'ADMIN_UPDATE_USER',
        entitas: 'USER',
        entitasId: targetUser.id,
        detailPerubahan: {
          sebelum: beforeSnapshot,
          sesudah: {
            nama_lengkap: targetUser.nama_lengkap,
            email: targetUser.email,
            role: targetUser.role,
            bengkel_id: targetUser.bengkel_id,
            kendaraan_id: targetUser.kendaraan_id,
            sync_vehicle_driver: Boolean(sync_vehicle_driver)
          }
        },
        ipAddress: getClientIp(req),
        transaction
      });
    });

    const sanitized = sanitizeUser(targetUser);
    broadcastUserEvent({ type: 'USER_UPDATED', user: sanitized });
    if (syncedVehicle) {
      broadcastVehicleEvent({ type: 'VEHICLE_UPDATED', vehicle: syncedVehicle, actorName: req.user?.nama_lengkap || null });
    }

    return res.json({
      message: 'Data akun pengguna berhasil diperbarui.',
      user: sanitized
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ message: 'Email sudah digunakan oleh akun lain.', error: 'Email sudah digunakan oleh akun lain.' });
    }
    return res.status(500).json({ message: 'Gagal memperbarui data pengguna.', error: error.message });
  }
});

// PATCH /api/v1/admin/users/:id/status — Verifikasi akun PENDING -> ACTIVE / SUSPENDED
router.patch('/:id/status', async (req, res) => {
  try {
    const parsed = updateStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Payload status tidak valid.';
      return res.status(400).json({ message: firstError, error: firstError });
    }

    const targetUser = await User.findByPk(req.params.id);
    if (!targetUser) {
      return res.status(404).json({ message: 'Pengguna tidak ditemukan.', error: 'Pengguna tidak ditemukan.' });
    }

    if (targetUser.id === req.user.id && parsed.data.status_akun === 'SUSPENDED') {
      return res.status(400).json({ message: 'Admin tidak dapat menonaktifkan akunnya sendiri.', error: 'Admin tidak dapat menonaktifkan akunnya sendiri.' });
    }

    if (targetUser.role === 'ADMIN' && parsed.data.status_akun !== 'ACTIVE' && await isLastActiveAdmin(targetUser)) {
      return res.status(409).json({
        message: 'Tidak dapat menonaktifkan satu-satunya akun Admin aktif.',
        error: 'Tidak dapat menonaktifkan satu-satunya akun Admin aktif.'
      });
    }

    if (parsed.data.kendaraan_id) {
      const vehicle = await Vehicle.findByPk(parsed.data.kendaraan_id);
      if (!vehicle) {
        return res.status(404).json({ message: 'Kendaraan tidak ditemukan.', error: 'Kendaraan tidak ditemukan.' });
      }
    }

    if (parsed.data.bengkel_id) {
      const vendor = await VendorMaster.findByPk(parsed.data.bengkel_id);
      if (!vendor) {
        return res.status(404).json({ message: 'Bengkel tidak ditemukan.', error: 'Bengkel tidak ditemukan.' });
      }
    }

    const oldStatus = targetUser.status_akun;
    const oldVehicleId = targetUser.kendaraan_id;

    let syncedVehicle = null;
    await sequelize.transaction(async (transaction) => {
      const updates = { status_akun: parsed.data.status_akun };
      if (Object.hasOwn(parsed.data, 'kendaraan_id')) updates.kendaraan_id = parsed.data.kendaraan_id;
      if (Object.hasOwn(parsed.data, 'bengkel_id')) updates.bengkel_id = parsed.data.bengkel_id;

      await targetUser.update(updates, { transaction });

      const effectiveVehicleId = updates.kendaraan_id !== undefined ? updates.kendaraan_id : targetUser.kendaraan_id;
      const vehicleForSync = parsed.data.sync_vehicle_driver && effectiveVehicleId
        ? await Vehicle.findByPk(effectiveVehicleId, { transaction })
        : null;
      syncedVehicle = await syncVehicleDriverIfRequested({
        syncDriver: parsed.data.sync_vehicle_driver,
        role: targetUser.role,
        vehicle: vehicleForSync,
        driverName: targetUser.nama_lengkap,
        transaction
      });

      await logAudit({
        userId: req.user.id,
        aksi: 'UPDATE_USER_STATUS',
        entitas: 'USER',
        entitasId: targetUser.id,
        detailPerubahan: {
          status_sebelum: oldStatus,
          status_sesudah: parsed.data.status_akun,
          kendaraan_sebelum: oldVehicleId,
          kendaraan_sesudah: targetUser.kendaraan_id
        },
        ipAddress: getClientIp(req),
        transaction
      });
    });

    const sanitized = sanitizeUser(targetUser);
    broadcastUserEvent({ type: 'USER_STATUS_UPDATED', user: sanitized });
    if (syncedVehicle) {
      broadcastVehicleEvent({ type: 'VEHICLE_UPDATED', vehicle: syncedVehicle, actorName: req.user?.nama_lengkap || null });
    }

    return res.json({
      message: `Status akun berhasil diubah menjadi ${parsed.data.status_akun}.`,
      user: sanitized
    });
  } catch (error) {
    return res.status(500).json({ message: 'Gagal memperbarui status akun.', error: error.message });
  }
});

// PATCH /api/v1/admin/users/:id/reset-password
router.patch('/:id/reset-password', async (req, res) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Password baru tidak valid.';
      return res.status(400).json({ message: firstError, error: firstError });
    }

    const targetUser = await User.findByPk(req.params.id);
    if (!targetUser) {
      return res.status(404).json({ message: 'Pengguna tidak ditemukan.', error: 'Pengguna tidak ditemukan.' });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, BCRYPT_ROUNDS);

    await sequelize.transaction(async (transaction) => {
      await targetUser.update({ password_hash: passwordHash }, { transaction });
      await logAudit({
        userId: req.user.id,
        aksi: 'ADMIN_RESET_PASSWORD',
        entitas: 'USER',
        entitasId: targetUser.id,
        detailPerubahan: { target_email: targetUser.email },
        ipAddress: getClientIp(req),
        transaction
      });
    });

    return res.json({ message: 'Password pengguna berhasil direset.' });
  } catch (error) {
    return res.status(500).json({ message: 'Gagal mereset password pengguna.', error: error.message });
  }
});

// DELETE /api/v1/admin/users/:id — Hapus akun yang belum memiliki riwayat SPK
router.delete('/:id', async (req, res) => {
  try {
    const targetUser = await User.findByPk(req.params.id);
    if (!targetUser) {
      return res.status(404).json({ message: 'Pengguna tidak ditemukan.', error: 'Pengguna tidak ditemukan.' });
    }

    if (targetUser.id === req.user.id) {
      return res.status(400).json({ message: 'Admin tidak dapat menghapus akunnya sendiri.', error: 'Admin tidak dapat menghapus akunnya sendiri.' });
    }

    if (await isLastActiveAdmin(targetUser)) {
      return res.status(409).json({
        message: 'Tidak dapat menghapus satu-satunya akun Admin aktif.',
        error: 'Tidak dapat menghapus satu-satunya akun Admin aktif.'
      });
    }

    const spkCount = typeof SPK.count === 'function'
      ? await SPK.count({
          where: {
            [Op.or]: [
              { created_by: targetUser.id },
              { approved_by: targetUser.id },
              { updated_by: targetUser.id }
            ]
          },
          paranoid: false
        })
      : 0;
    if (spkCount > 0) {
      return res.status(409).json({
        message: 'Akun sudah memiliki keterkaitan dengan riwayat SPK dan tidak dapat dihapus. Gunakan tombol Nonaktifkan (SUSPENDED).',
        error: 'Akun sudah memiliki keterkaitan dengan riwayat SPK.'
      });
    }

    await sequelize.transaction(async (transaction) => {
      await targetUser.destroy({ transaction });
      await logAudit({
        userId: req.user.id,
        aksi: 'ADMIN_DELETE_USER',
        entitas: 'USER',
        entitasId: targetUser.id,
        detailPerubahan: {
          nama_lengkap: targetUser.nama_lengkap,
          email: targetUser.email,
          role: targetUser.role
        },
        ipAddress: getClientIp(req),
        transaction
      });
    });

    broadcastUserEvent({ type: 'USER_DELETED', userId: targetUser.id });

    return res.json({ message: 'Akun pengguna berhasil dihapus.' });
  } catch (error) {
    return res.status(500).json({ message: 'Gagal menghapus akun pengguna.', error: error.message });
  }
});

module.exports = router;
