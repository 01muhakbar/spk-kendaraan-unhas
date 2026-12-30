const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const router = express.Router();

const User = require('../../models/User');
const Vehicle = require('../../models/Vehicle');
const VendorMaster = require('../../models/VendorMaster');
const sequelize = require('../../config/database');
const {
  COOKIE_NAME,
  getCookieOptions,
  generateSessionId,
  signAccessToken,
  tryVerifyRequestToken,
  authenticate
} = require('../../middleware/auth');
const { getClientIp, parseDeviceInfo, logAudit, logAuditSafe } = require('../../services/auditLogger');
const { createRateLimiter } = require('../../services/rateLimiter');

const BCRYPT_ROUNDS = 10;

const loginAccountRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const ip = getClientIp(req) || 'unknown';
    const email = String(req.body?.email || '').trim().toLowerCase();
    return `login:acct:${ip}:${email}`;
  },
  message: 'Terlalu banyak percobaan login gagal untuk akun ini. Silakan coba lagi dalam 15 menit.'
});

const loginIpRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 40,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `login:ip:${getClientIp(req) || 'unknown'}`,
  message: 'Terlalu banyak percobaan login gagal dari perangkat ini. Silakan coba lagi dalam 15 menit.'
});

const registerRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => `register:ip:${getClientIp(req) || 'unknown'}`,
  message: 'Terlalu banyak permintaan pendaftaran dari perangkat ini. Silakan coba lagi dalam 1 jam.'
});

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
  kendaraan: user.kendaraan || undefined
});

const optionalNipNikSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z.string().trim().min(5, 'NIP/NIK minimal 5 karakter jika diisi').max(30).optional().nullable()
);

const registerSchema = z.object({
  nama_lengkap: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(100),
  email: z.string().trim().email('Format email tidak valid').max(100),
  no_hp: z.string().trim().min(8, 'Nomor WhatsApp/HP minimal 8 digit').max(20),
  nip_nik: optionalNipNikSchema,
  nomor_polisi: z.string().trim().min(3, 'Nomor Polisi kendaraan wajib diisi').max(30),
  password: z.string().min(8, 'Password minimal 8 karakter').max(100)
});

const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi')
});

// POST /api/v1/auth/register — Khusus Sopir (CLIENT), status PENDING
router.post('/register', registerRateLimiter, async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Data pendaftaran tidak valid.';
      return res.status(400).json({ message: firstError, error: firstError, details: parsed.error.issues });
    }

    const emailNormalized = parsed.data.email.toLowerCase();
    const nomorPolisiNormalized = parsed.data.nomor_polisi.toUpperCase();

    const existing = await User.findOne({ where: { email: emailNormalized } });
    if (existing) {
      return res.status(409).json({ message: 'Email sudah terdaftar.', error: 'Email sudah terdaftar.' });
    }

    const matchedVehicle = await Vehicle.findOne({ where: { nomor_polisi: nomorPolisiNormalized } });
    const passwordHash = await bcrypt.hash(parsed.data.password, BCRYPT_ROUNDS);

    const createdUser = await sequelize.transaction(async (transaction) => {
      // Abaikan input role/status dari req.body; paksa role = CLIENT & status_akun = PENDING
      const user = await User.create({
        nama_lengkap: parsed.data.nama_lengkap,
        email: emailNormalized,
        no_hp: parsed.data.no_hp,
        nip_nik: parsed.data.nip_nik || null,
        nomor_polisi_daftar: nomorPolisiNormalized,
        password_hash: passwordHash,
        role: 'CLIENT',
        status_akun: 'PENDING',
        bengkel_id: null,
        kendaraan_id: matchedVehicle ? matchedVehicle.id : null
      }, { transaction });

      await logAudit({
        userId: user.id,
        aksi: 'REGISTER_CLIENT',
        entitas: 'USER',
        entitasId: user.id,
        detailPerubahan: {
          role: 'CLIENT',
          status_akun: 'PENDING',
          nomor_polisi_daftar: nomorPolisiNormalized
        },
        ipAddress: getClientIp(req),
        deviceInfo: parseDeviceInfo(req.headers['user-agent']),
        transaction
      });

      return user;
    });

    return res.status(201).json({
      message: 'Pendaftaran berhasil. Akun Anda sedang menunggu verifikasi Admin.',
      user: sanitizeUser(createdUser)
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ message: 'Email sudah terdaftar.', error: 'Email sudah terdaftar.' });
    }
    console.error('Register error:', error.message);
    return res.status(500).json({ message: 'Gagal memproses pendaftaran.', error: 'Gagal memproses pendaftaran.' });
  }
});

// POST /api/v1/auth/login
router.post('/login', loginIpRateLimiter, loginAccountRateLimiter, async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Email dan password wajib diisi.';
      return res.status(400).json({ message: firstError, error: firstError });
    }

    const emailNormalized = parsed.data.email.toLowerCase();
    const user = await User.findOne({
      where: { email: emailNormalized },
      include: [
        { model: VendorMaster, as: 'bengkel', attributes: ['id', 'nama_bengkel'] },
        { model: Vehicle, as: 'kendaraan', attributes: ['id', 'nomor_polisi', 'merek_type'] }
      ]
    });

    const deviceInfo = parseDeviceInfo(req.headers['user-agent']);
    const clientIp = getClientIp(req);

    if (!user) {
      return res.status(401).json({ message: 'Email atau password salah.', error: 'Email atau password salah.' });
    }

    const passwordValid = user.password_hash
      ? await bcrypt.compare(parsed.data.password, String(user.password_hash).trim())
      : false;
    if (!passwordValid) {
      await logAuditSafe({
        userId: user.id,
        aksi: 'LOGIN_FAILED',
        entitas: 'USER',
        entitasId: user.id,
        detailPerubahan: { role: user.role, reason: 'INVALID_PASSWORD' },
        ipAddress: clientIp,
        deviceInfo
      });
      return res.status(401).json({ message: 'Email atau password salah.', error: 'Email atau password salah.' });
    }

    if (user.status_akun === 'PENDING') {
      return res.status(403).json({ message: 'Akun belum diverifikasi Admin', error: 'Akun belum diverifikasi Admin' });
    }

    if (user.status_akun === 'SUSPENDED') {
      return res.status(403).json({ message: 'Akun dinonaktifkan', error: 'Akun dinonaktifkan' });
    }

    const sessionId = generateSessionId();
    const token = signAccessToken(user, { sessionId, deviceInfo });
    res.cookie(COOKIE_NAME, token, getCookieOptions());

    await logAuditSafe({
      userId: user.id,
      aksi: 'LOGIN',
      entitas: 'USER',
      entitasId: user.id,
      detailPerubahan: { role: user.role },
      ipAddress: clientIp,
      sessionId,
      deviceInfo
    });

    return res.json({
      message: 'Login berhasil.',
      user: {
        ...sanitizeUser(user),
        session_id: sessionId,
        device_info: deviceInfo
      }
    });
  } catch (error) {
    console.error('Login error:', error.message);
    return res.status(500).json({ message: 'Gagal memproses login.', error: 'Gagal memproses login.' });
  }
});

// POST /api/v1/auth/logout
router.post('/logout', async (req, res) => {
  const tokenPayload = tryVerifyRequestToken(req);
  if (tokenPayload?.sub) {
    await logAuditSafe({
      userId: tokenPayload.sub,
      aksi: 'LOGOUT',
      entitas: 'USER',
      entitasId: tokenPayload.sub,
      detailPerubahan: { role: tokenPayload.role || null },
      ipAddress: getClientIp(req),
      sessionId: tokenPayload.sid || null,
      deviceInfo: tokenPayload.dev || parseDeviceInfo(req.headers['user-agent'])
    });
  }
  const cookieOpts = getCookieOptions();
  delete cookieOpts.maxAge;
  res.clearCookie(COOKIE_NAME, cookieOpts);
  return res.json({ message: 'Logout berhasil.' });
});

// GET /api/v1/auth/session — Cek status sesi tanpa menghasilkan error 401 di console browser saat guest membuka /login
router.get('/session', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const tokenPayload = tryVerifyRequestToken(req);
    if (!tokenPayload?.sub) {
      return res.json({ authenticated: false, user: null });
    }

    const user = await User.findByPk(tokenPayload.sub, {
      include: [
        { model: VendorMaster, as: 'bengkel', attributes: ['id', 'nama_bengkel'] },
        { model: Vehicle, as: 'kendaraan', attributes: ['id', 'nomor_polisi', 'merek_type'] }
      ]
    });

    if (!user || user.status_akun !== 'ACTIVE') {
      return res.json({ authenticated: false, user: null });
    }

    return res.json({
      authenticated: true,
      user: {
        ...sanitizeUser(user),
        session_id: tokenPayload.sid || null,
        device_info: tokenPayload.dev || parseDeviceInfo(req.headers['user-agent'])
      }
    });
  } catch (error) {
    console.error('Session check error:', error.message);
    return res.json({ authenticated: false, user: null });
  }
});

// GET /api/v1/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      include: [
        { model: VendorMaster, as: 'bengkel', attributes: ['id', 'nama_bengkel'] },
        { model: Vehicle, as: 'kendaraan', attributes: ['id', 'nomor_polisi', 'merek_type'] }
      ]
    });
    if (!user) {
      return res.status(404).json({ message: 'Akun tidak ditemukan.', error: 'Akun tidak ditemukan.' });
    }
    return res.json({
      user: {
        ...sanitizeUser(user),
        session_id: req.authSession?.sessionId || null,
        device_info: req.authSession?.deviceInfo || null
      }
    });
  } catch (error) {
    return res.status(500).json({ message: 'Gagal memuat profil pengguna.', error: 'Gagal memuat profil pengguna.' });
  }
});

module.exports = router;
