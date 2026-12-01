const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const router = express.Router();

const User = require('../../models/User');
const VendorMaster = require('../../models/VendorMaster');
const Vehicle = require('../../models/Vehicle');
const sequelize = require('../../config/database');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAudit } = require('../../services/auditLogger');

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

const adminCreateUserSchema = z.object({
  nama_lengkap: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(100),
  email: z.string().trim().email('Format email tidak valid').max(100),
  no_hp: z.string().trim().min(8, 'Nomor HP minimal 8 digit').max(20),
  nip_nik: z.string().trim().max(30).optional().nullable(),
  password: z.string().min(8, 'Password minimal 8 karakter').max(100),
  role: z.enum(['ADMIN', 'VENDOR', 'CLIENT']),
  bengkel_id: z.string().uuid('bengkel_id harus berupa UUID valid').optional().nullable(),
  kendaraan_id: z.string().uuid('kendaraan_id harus berupa UUID valid').optional().nullable()
});

const updateStatusSchema = z.object({
  status_akun: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED']),
  kendaraan_id: z.string().uuid('kendaraan_id harus berupa UUID valid').optional().nullable(),
  bengkel_id: z.string().uuid('bengkel_id harus berupa UUID valid').optional().nullable()
});

const resetPasswordSchema = z.object({
  password: z.string().min(8, 'Password baru minimal 8 karakter').max(100)
});

// Semua endpoint di bawah ini eksklusif untuk ADMIN
router.use(authenticate, authorizeRoles('ADMIN'));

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

    const { nama_lengkap, no_hp, nip_nik, password, role, bengkel_id, kendaraan_id } = parsed.data;
    const emailNormalized = parsed.data.email.toLowerCase();

    if (role === 'VENDOR' && !bengkel_id) {
      return res.status(400).json({ message: 'Akun VENDOR wajib memilih bengkel_id.', error: 'Akun VENDOR wajib memilih bengkel_id.' });
    }

    if (bengkel_id) {
      const vendor = await VendorMaster.findByPk(bengkel_id);
      if (!vendor) {
        return res.status(404).json({ message: 'Bengkel tidak ditemukan di Master Bengkel.', error: 'Bengkel tidak ditemukan di Master Bengkel.' });
      }
    }

    if (kendaraan_id) {
      const vehicle = await Vehicle.findByPk(kendaraan_id);
      if (!vehicle) {
        return res.status(404).json({ message: 'Kendaraan tidak ditemukan di Master Kendaraan.', error: 'Kendaraan tidak ditemukan di Master Kendaraan.' });
      }
    }

    const existing = await User.findOne({ where: { email: emailNormalized } });
    if (existing) {
      return res.status(409).json({ message: 'Email sudah terdaftar.', error: 'Email sudah terdaftar.' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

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

      await logAudit({
        userId: req.user.id,
        aksi: 'ADMIN_CREATE_USER',
        entitas: 'USER',
        entitasId: user.id,
        detailPerubahan: {
          role: user.role,
          status_akun: user.status_akun,
          bengkel_id: user.bengkel_id,
          kendaraan_id: user.kendaraan_id
        },
        ipAddress: getClientIp(req),
        transaction
      });

      return user;
    });

    return res.status(201).json({
      message: `Akun ${role} berhasil dibuat dan langsung aktif.`,
      user: sanitizeUser(createdUser)
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ message: 'Email sudah terdaftar.', error: 'Email sudah terdaftar.' });
    }
    return res.status(500).json({ message: 'Gagal membuat akun pengguna.', error: error.message });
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

    await sequelize.transaction(async (transaction) => {
      const updates = { status_akun: parsed.data.status_akun };
      if (Object.hasOwn(parsed.data, 'kendaraan_id')) updates.kendaraan_id = parsed.data.kendaraan_id;
      if (Object.hasOwn(parsed.data, 'bengkel_id')) updates.bengkel_id = parsed.data.bengkel_id;

      await targetUser.update(updates, { transaction });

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

    return res.json({
      message: `Status akun berhasil diubah menjadi ${parsed.data.status_akun}.`,
      user: sanitizeUser(targetUser)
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

module.exports = router;
