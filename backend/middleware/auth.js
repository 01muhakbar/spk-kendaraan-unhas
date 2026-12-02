const { randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { parseDeviceInfo, runWithAuditContext } = require('../services/auditLogger');

const COOKIE_NAME = 'access_token';

const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable is required in production.');
  }
  return 'dev-only-insecure-jwt-secret-change-me';
};

const getCookieOptions = () => {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    maxAge: 60 * 60 * 1000, // 60 menit
    path: '/'
  };
};

const generateSessionId = () => randomUUID().replace(/-/g, '').slice(0, 12);

const signAccessToken = (user, sessionMeta = {}) => {
  const sessionId = sessionMeta.sessionId || generateSessionId();
  const deviceInfo = sessionMeta.deviceInfo || null;
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      bengkel_id: user.bengkel_id || null,
      kendaraan_id: user.kendaraan_id || null,
      sid: sessionId,
      ...(deviceInfo ? { dev: deviceInfo } : {})
    },
    getJwtSecret(),
    { expiresIn: '60m' }
  );
};

const extractToken = (req) => {
  if (req.cookies && req.cookies[COOKIE_NAME]) {
    return req.cookies[COOKIE_NAME];
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
};

const authenticate = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ message: 'Autentikasi diperlukan. Silakan login.', error: 'Autentikasi diperlukan. Silakan login.' });
    }

    let payload;
    try {
      payload = jwt.verify(token, getJwtSecret());
    } catch (err) {
      return res.status(401).json({ message: 'Sesi tidak valid atau telah kedaluwarsa.', error: 'Sesi tidak valid atau telah kedaluwarsa.' });
    }

    const user = await User.findByPk(payload.sub, {
      attributes: ['id', 'nama_lengkap', 'email', 'no_hp', 'nip_nik', 'role', 'status_akun', 'bengkel_id', 'kendaraan_id']
    });

    if (!user) {
      return res.status(401).json({ message: 'Akun tidak ditemukan.', error: 'Akun tidak ditemukan.' });
    }

    if (user.status_akun === 'PENDING') {
      return res.status(403).json({ message: 'Akun belum diverifikasi Admin.', error: 'Akun belum diverifikasi Admin.' });
    }

    if (user.status_akun === 'SUSPENDED') {
      return res.status(403).json({ message: 'Akun dinonaktifkan.', error: 'Akun dinonaktifkan.' });
    }

    const sessionId = payload.sid || null;
    const deviceInfo = payload.dev || parseDeviceInfo(req.headers?.['user-agent']);

    req.user = user;
    req.authSession = { sessionId, deviceInfo };
    return runWithAuditContext({ sessionId, deviceInfo }, () => next());
  } catch (err) {
    console.error('Auth middleware error:', err.message);
    return res.status(500).json({ message: 'Gagal memverifikasi sesi autentikasi.', error: 'Gagal memverifikasi sesi autentikasi.' });
  }
};

const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: 'Akses ditolak: Role tidak memiliki izin.',
        error: 'Akses ditolak: Role tidak memiliki izin.'
      });
    }
    next();
  };
};

/** Best-effort token verification without throwing (for optional telemetry like logout). */
const tryVerifyRequestToken = (req) => {
  try {
    const token = extractToken(req);
    if (!token) return null;
    return jwt.verify(token, getJwtSecret());
  } catch {
    return null;
  }
};

module.exports = {
  COOKIE_NAME,
  getCookieOptions,
  generateSessionId,
  signAccessToken,
  tryVerifyRequestToken,
  authenticate,
  authorizeRoles
};
