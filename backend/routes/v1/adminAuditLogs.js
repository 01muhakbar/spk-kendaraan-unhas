const express = require('express');
const { Op } = require('sequelize');
const router = express.Router();

const AuditLog = require('../../models/AuditLog');
const User = require('../../models/User');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAuditSafe } = require('../../services/auditLogger');
const { sanitizeCsvCell } = require('../../utils/csvSafe');
const {
  addAuditEventsClient,
  removeAuditEventsClient
} = require('../../services/auditEventsHub');

const VALID_ROLES = new Set(['ADMIN', 'VENDOR', 'CLIENT']);
const MAX_QUERY_ROWS = 5000;
const WITA_OFFSET_MS = 8 * 60 * 60 * 1000;

const toWitaDateString = (input) => {
  if (!input) return '';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() + WITA_OFFSET_MS).toISOString().slice(0, 10);
};

const toPlainLog = (row) => {
  const plain = row && typeof row.toJSON === 'function' ? row.toJSON() : { ...row };
  let detail = plain.detail_perubahan ?? null;
  if (typeof detail === 'string') {
    try {
      detail = JSON.parse(detail);
    } catch {
      // keep raw string if not valid JSON
    }
  }
  return {
    id: plain.id,
    user_id: plain.user_id,
    aksi: plain.aksi,
    entitas: plain.entitas,
    entitas_id: plain.entitas_id,
    detail_perubahan: detail,
    session_id: (detail && typeof detail === 'object' ? detail.session_id : null) || null,
    device_info: (detail && typeof detail === 'object' ? detail.device_info : null) || null,
    ip_address: plain.ip_address || null,
    created_at: plain.created_at || plain.createdAt || null,
    actor: plain.actor
      ? {
          id: plain.actor.id,
          nama_lengkap: plain.actor.nama_lengkap,
          email: plain.actor.email,
          role: plain.actor.role
        }
      : null
  };
};

const queryFilteredAuditLogs = async (query = {}) => {
  const where = {};
  const entitasFilter = query.entitas ? String(query.entitas).trim().toUpperCase() : '';
  const aksiFilter = query.aksi ? String(query.aksi).trim().toUpperCase() : '';
  const roleFilter = query.role ? String(query.role).trim().toUpperCase() : '';
  const searchKeyword = query.search ? String(query.search).trim().toLowerCase() : '';
  const startDate = query.startDate ? String(query.startDate).trim() : '';
  const endDate = query.endDate ? String(query.endDate).trim() : '';

  const hasValidStart = /^\d{4}-\d{2}-\d{2}$/.test(startDate);
  const hasValidEnd = /^\d{4}-\d{2}-\d{2}$/.test(endDate);

  if (hasValidStart && hasValidEnd && startDate > endDate) {
    const err = new Error('Tanggal mulai tidak boleh lebih besar dari tanggal akhir.');
    err.status = 400;
    throw err;
  }

  if (hasValidStart || hasValidEnd) {
    const range = {};
    if (hasValidStart) {
      range[Op.gte] = new Date(`${startDate}T00:00:00.000+08:00`);
    }
    if (hasValidEnd) {
      range[Op.lte] = new Date(`${endDate}T23:59:59.999+08:00`);
    }
    where.created_at = range;
  }

  const rawRows = await AuditLog.findAll({
    where,
    include: [
      {
        model: User,
        as: 'actor',
        attributes: ['id', 'nama_lengkap', 'email', 'role']
      }
    ],
    order: [['created_at', 'DESC'], ['id', 'DESC']],
    limit: MAX_QUERY_ROWS
  });

  const normalized = rawRows.map(toPlainLog);
  const actionsSet = new Set();
  const entitiesSet = new Set();

  for (const item of normalized) {
    if (item.aksi) actionsSet.add(item.aksi);
    if (item.entitas) entitiesSet.add(item.entitas);
  }

  // Filter selain role terlebih dahulu agar ringkasan per-role tetap informatif saat satu role dipilih
  const filteredWithoutRole = normalized.filter((item) => {
    if (entitasFilter && String(item.entitas || '').toUpperCase() !== entitasFilter) return false;
    if (aksiFilter && String(item.aksi || '').toUpperCase() !== aksiFilter) return false;
    if (hasValidStart || hasValidEnd) {
      const itemDateWita = toWitaDateString(item.created_at);
      if (hasValidStart && itemDateWita && itemDateWita < startDate) return false;
      if (hasValidEnd && itemDateWita && itemDateWita > endDate) return false;
    }
    if (!searchKeyword) return true;
    const haystack = [
      item.aksi,
      item.entitas,
      item.entitas_id,
      item.ip_address,
      item.actor?.nama_lengkap,
      item.actor?.email,
      item.actor?.role,
      item.detail_perubahan ? JSON.stringify(item.detail_perubahan) : ''
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(searchKeyword);
  });

  const filtered = filteredWithoutRole.filter((item) => {
    if (roleFilter && VALID_ROLES.has(roleFilter)) {
      return (item.actor?.role || '').toUpperCase() === roleFilter;
    }
    return true;
  });

  return {
    filtered,
    filteredWithoutRole,
    availableActions: [...actionsSet].sort(),
    availableEntities: [...entitiesSet].sort()
  };
};

router.use(authenticate, authorizeRoles('ADMIN'));

// GET /api/v1/admin/audit-logs/events — SSE realtime Log Aktivitas (khusus ADMIN)
router.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const clientId = addAuditEventsClient(res, req.user);
  res.write(`event: connected\ndata: ${JSON.stringify({ clientId, timestamp: new Date().toISOString() })}\n\n`);

  req.on('close', () => {
    removeAuditEventsClient(clientId);
  });
});

// GET /api/v1/admin/audit-logs — Daftar log aktivitas terpaginasi + ringkasan per role (zona waktu WITA)
router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

    const { filtered, filteredWithoutRole, availableActions, availableEntities } = await queryFilteredAuditLogs(req.query);

    const todayWita = toWitaDateString(new Date());
    const summary = {
      total: filtered.length,
      ADMIN: 0,
      VENDOR: 0,
      CLIENT: 0,
      today: 0,
      todayDate: todayWita
    };

    for (const item of filteredWithoutRole) {
      const r = item.actor?.role;
      if (r && Object.hasOwn(summary, r)) summary[r] += 1;
    }
    for (const item of filtered) {
      const dateStr = toWitaDateString(item.created_at);
      if (dateStr === todayWita) summary.today += 1;
    }

    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const safePage = Math.min(page, totalPages);
    const startIndex = (safePage - 1) * limit;
    const items = filtered.slice(startIndex, startIndex + limit);

    return res.json({
      items,
      pagination: {
        page: safePage,
        limit,
        totalItems,
        totalPages
      },
      summary,
      filters: {
        actions: availableActions,
        entities: availableEntities
      }
    });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || 'Gagal memuat log aktivitas.' });
  }
});

// GET /api/v1/admin/audit-logs/export?format=csv|json — Ekspor log aktivitas (ADMIN only, UTF-8 BOM untuk Excel)
router.get('/export', async (req, res) => {
  try {
    const format = String(req.query.format || 'csv').toLowerCase();
    const { filtered } = await queryFilteredAuditLogs(req.query);

    await logAuditSafe({
      userId: req.user.id,
      aksi: format === 'json' ? 'EXPORT_AUDIT_JSON' : 'EXPORT_AUDIT_CSV',
      entitas: 'AUDIT_LOG',
      entitasId: 'BULK',
      detailPerubahan: { count: filtered.length, role_filter: req.query.role || null },
      ipAddress: getClientIp(req)
    });

    const dateTag = toWitaDateString(new Date());
    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="audit-logs-${dateTag}.json"`);
      return res.status(200).json(filtered);
    }

    const headers = ['ID', 'Waktu (WITA)', 'Nama Aktor', 'Email', 'Role', 'Aksi', 'Entitas', 'ID Entitas', 'ID Sesi', 'Perangkat', 'IP Address', 'Detail Perubahan'];
    const csvLines = [
      headers.map(sanitizeCsvCell).join(','),
      ...filtered.map((item) => [
        item.id,
        item.created_at ? new Date(item.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }) : '',
        item.actor?.nama_lengkap || '-',
        item.actor?.email || '-',
        item.actor?.role || '-',
        item.aksi,
        item.entitas,
        item.entitas_id,
        item.session_id || '-',
        item.device_info || '-',
        item.ip_address || '-',
        item.detail_perubahan ? JSON.stringify(item.detail_perubahan) : ''
      ].map(sanitizeCsvCell).join(','))
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="audit-logs-${dateTag}.csv"`);
    return res.status(200).send(`\uFEFF${csvLines.join('\r\n')}`);
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || 'Gagal mengekspor log aktivitas.' });
  }
});

module.exports = router;
