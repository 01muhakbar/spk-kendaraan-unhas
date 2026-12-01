const AuditLog = require('../models/AuditLog');

const getClientIp = (req) => {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || null;
};

const logAudit = async ({
  userId,
  aksi,
  entitas,
  entitasId,
  detailPerubahan = null,
  ipAddress = null,
  transaction = null
}) => {
  if (!userId || !aksi || !entitas || !entitasId) return null;
  return AuditLog.create(
    {
      user_id: userId,
      aksi,
      entitas,
      entitas_id: String(entitasId),
      detail_perubahan: detailPerubahan,
      ip_address: ipAddress
    },
    transaction ? { transaction } : {}
  );
};

module.exports = {
  getClientIp,
  logAudit
};
