const express = require('express');
const { Op } = require('sequelize');
const router = express.Router();

const AuditLog = require('../../models/AuditLog');
const User = require('../../models/User');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAuditSafe } = require('../../services/auditLogger');
const { sanitizeCsvCell } = require('../../utils/csvSafe');

const VALID_ROLES = new Set(['ADMIN', 'VENDOR', 'CLIENT']);
const MAX_QUERY_ROWS = 5000;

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

  if (entitasFilter) where.entitas = entitasFilter;
  if (aksiFilter) where.aksi = aksiFilter;

  if (startDate || endDate) {
    const range = {};
    if (/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      range[Op.gte] = new Date(`${startDate}T00:00:00.000Z`);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      range[Op.lte] = new Date(`${endDate}T23:59:59.999Z`);
    }
    if (Object.keys(range).length > 0 || Object.getOwnPropertySymbols(range).length > 0) {
      where.created_at = range;
    }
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

  const filtered = normalized.filter((item) => {
    if (roleFilter && VALID_ROLES.has(roleFilter)) {
      if ((item.actor?.role || '').toUpperCase() !== roleFilter) return false;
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

  return {
    filtered,
    availableActions: [...actionsSet].sort(),
    availableEntities: [...entitiesSet].sort()
  };
};

router.use(authenticate, authorizeRoles('ADMIN'));

// GET /api/v1/admin/audit-logs — Daftar log aktivitas terpaginasi + ringkasan per role
router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

    const { filtered, availableActions, availableEntities } = await queryFilteredAuditLogs(req.query);

    const todayPrefix = new Date().toISOString().slice(0, 10);
    const summary = { total: filtered.length, ADMIN: 0, VENDOR: 0, CLIENT: 0, today: 0 };
    for (const item of filtered) {
      const r = item.actor?.role;
      if (r && Object.hasOwn(summary, r)) summary[r] += 1;
      const dateStr = item.created_at ? new Date(item.created_at).toISOString().slice(0, 10) : '';
      if (dateStr === todayPrefix) summary.today += 1;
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
    return res.status(500).json({ error: error.message || 'Gagal memuat log aktivitas.' });
  }
});

// GET /api/v1/admin/audit-logs/export?format=csv|json — Ekspor log aktivitas (ADMIN only)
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

    const dateTag = new Date().toISOString().slice(0, 10);
    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="audit-logs-${dateTag}.json"`);
      return res.status(200).json(filtered);
    }

    const headers = ['ID', 'Waktu', 'Nama Aktor', 'Email', 'Role', 'Aksi', 'Entitas', 'ID Entitas', 'ID Sesi', 'Perangkat', 'IP Address', 'Detail Perubahan'];
    const csvLines = [
      headers.map(sanitizeCsvCell).join(','),
      ...filtered.map((item) => [
        item.id,
        item.created_at ? new Date(item.created_at).toISOString() : '',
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
    return res.status(200).send(csvLines.join('\r\n'));
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Gagal mengekspor log aktivitas.' });
  }
});

module.exports = router;
