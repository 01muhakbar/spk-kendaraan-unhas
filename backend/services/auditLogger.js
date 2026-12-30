const { AsyncLocalStorage } = require('node:async_hooks');
const AuditLog = require('../models/AuditLog');
const { broadcastAuditEvent } = require('./auditEventsHub');

const auditContextStorage = new AsyncLocalStorage();

const runWithAuditContext = (context, fn) => {
  return auditContextStorage.run(context || {}, fn);
};

const getAuditContext = () => auditContextStorage.getStore() || {};

const getClientIp = (req) => {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || null;
};

/** Parses a User-Agent header into a compact human-readable device/browser label. */
const parseDeviceInfo = (userAgent) => {
  if (!userAgent || typeof userAgent !== 'string') {
    return 'Perangkat Tidak Diketahui';
  }
  const ua = userAgent.trim();
  if (!ua) return 'Perangkat Tidak Diketahui';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome|Chromium/i.test(ua)) browser = 'Safari';
  else if (/curl|PostmanRuntime|node|undici/i.test(ua)) browser = 'API Client';

  let os = 'Unknown OS';
  let formFactor = 'Desktop';
  if (/iPhone/i.test(ua)) {
    os = 'iPhone';
    formFactor = 'Mobile';
  } else if (/iPad/i.test(ua)) {
    os = 'iPad';
    formFactor = 'Tablet';
  } else if (/Android/i.test(ua)) {
    os = 'Android';
    formFactor = /Mobile/i.test(ua) ? 'Mobile' : 'Tablet';
  } else if (/Windows NT/i.test(ua)) {
    os = 'Windows';
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    os = 'macOS';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  } else if (browser === 'API Client') {
    os = 'CLI/Script';
    formFactor = 'API';
  }

  return `${browser} • ${os} (${formFactor})`;
};

const logAudit = async ({
  userId,
  aksi,
  entitas,
  entitasId,
  detailPerubahan = null,
  ipAddress = null,
  sessionId = null,
  deviceInfo = null,
  transaction = null
}) => {
  if (!userId || !aksi || !entitas || !entitasId) return null;

  const ctx = getAuditContext();
  const resolvedSessionId = sessionId || ctx.sessionId || null;
  const resolvedDeviceInfo = deviceInfo || ctx.deviceInfo || null;

  const baseDetail =
    detailPerubahan && typeof detailPerubahan === 'object' && !Array.isArray(detailPerubahan)
      ? { ...detailPerubahan }
      : detailPerubahan !== null && detailPerubahan !== undefined
      ? { value: detailPerubahan }
      : {};

  if (resolvedSessionId && !baseDetail.session_id) {
    baseDetail.session_id = resolvedSessionId;
  }
  if (resolvedDeviceInfo && !baseDetail.device_info) {
    baseDetail.device_info = resolvedDeviceInfo;
  }

  const finalDetail = Object.keys(baseDetail).length > 0 ? baseDetail : null;

  const created = await AuditLog.create(
    {
      user_id: userId,
      aksi,
      entitas,
      entitas_id: String(entitasId),
      detail_perubahan: finalDetail,
      ip_address: ipAddress
    },
    transaction ? { transaction } : {}
  );

  const notify = () => {
    broadcastAuditEvent({
      type: 'AUDIT_CREATED',
      id: created?.id || null,
      aksi,
      entitas
    });
  };

  if (transaction && typeof transaction.afterCommit === 'function') {
    transaction.afterCommit(notify);
  } else {
    notify();
  }

  return created;
};

/** Best-effort wrapper for secondary telemetry logs so transient errors do not abort the primary response. */
const logAuditSafe = async (params) => {
  try {
    return await logAudit(params);
  } catch (err) {
    console.warn('Best-effort audit log skipped:', err?.message || err);
    return null;
  }
};

module.exports = {
  runWithAuditContext,
  getAuditContext,
  getClientIp,
  parseDeviceInfo,
  logAudit,
  logAuditSafe
};
