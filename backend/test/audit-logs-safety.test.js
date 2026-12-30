const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Sequelize } = require('sequelize');

const sequelize = new Sequelize('test', 'test', 'test', { dialect: 'mysql', logging: false });
const databasePath = require.resolve('../config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: sequelize };

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'test-rbac-jwt-secret-key-2026';

const models = require('../models');
const { signAccessToken } = require('../middleware/auth');
const { logAuditSafe } = require('../services/auditLogger');
const { closeAllAuditEventsClients } = require('../services/auditEventsHub');
const app = require('../index');

let server;
let base;
let adminCookie;
let clientCookie;
let auditStore;
let adminUser;
let vendorUser;
let clientUser;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  closeAllAuditEventsClients();
  mock.restoreAll();
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

beforeEach(() => {
  closeAllAuditEventsClients();
  mock.restoreAll();

  adminUser = { id: 'adm-audit-1', nama_lengkap: 'Admin', email: 'admin@unhas.ac.id', role: 'ADMIN', status_akun: 'ACTIVE' };
  vendorUser = { id: 'ven-audit-1', nama_lengkap: 'Vendor', email: 'vendor@bengkel.id', role: 'VENDOR', status_akun: 'ACTIVE' };
  clientUser = { id: 'cli-audit-1', nama_lengkap: 'Sopir', email: 'sopir@unhas.ac.id', role: 'CLIENT', status_akun: 'ACTIVE' };
  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  clientCookie = `access_token=${signAccessToken(clientUser)}`;

  auditStore = [
    {
      id: 1,
      user_id: adminUser.id,
      aksi: 'APPROVE_SPK',
      entitas: 'SPK',
      entitas_id: 'spk-1',
      detail_perubahan: { status_sebelum: 'PENGAJUAN', status_sesudah: 'SPK_TERBIT' },
      ip_address: '103.1.2.3',
      created_at: new Date('2026-12-30T01:00:00+08:00'),
      actor: adminUser
    },
    {
      id: 2,
      user_id: vendorUser.id,
      aksi: 'FINISH_REPAIR',
      entitas: 'SPK',
      entitas_id: 'spk-1',
      detail_perubahan: { status_sebelum: 'DALAM_PERBAIKAN', status_sesudah: 'SELESAI' },
      ip_address: '103.1.2.4',
      created_at: new Date('2026-12-30T02:00:00+08:00'),
      actor: vendorUser
    },
    {
      id: 3,
      user_id: adminUser.id,
      aksi: 'BAYAR_LEGALITAS',
      entitas: 'LEGALITAS',
      entitas_id: 'leg-1',
      detail_perubahan: { nomor_polisi: 'DD 1029 QJ', biaya_pengurusan: 1200000 },
      ip_address: '103.1.2.5',
      created_at: new Date('2026-12-29T18:00:00+08:00'),
      actor: adminUser
    }
  ];

  mock.method(models.User, 'findByPk', async (id) => {
    if (id === adminUser.id) return adminUser;
    if (id === vendorUser.id) return vendorUser;
    if (id === clientUser.id) return clientUser;
    return null;
  });
  mock.method(models.AuditLog, 'findAll', async () => [...auditStore].reverse());
  mock.method(models.AuditLog, 'create', async (entry) => {
    const created = { id: auditStore.length + 1, ...entry, created_at: new Date(), actor: adminUser };
    auditStore.push(created);
    return created;
  });
});

test('GET /admin/audit-logs preserves filter dropdowns, keeps per-role summary counts when filtering role, and validates date range in WITA', async () => {
  // Filtering entitas=SPK still returns LEGALITAS in filters.entities
  const entRes = await fetch(`${base}/admin/audit-logs?entitas=SPK&role=ADMIN`, { headers: { Cookie: adminCookie } });
  assert.equal(entRes.status, 200);
  const entJson = await entRes.json();
  assert.equal(entJson.items.length, 1);
  assert.ok(entJson.filters.entities.includes('LEGALITAS'));
  assert.ok(entJson.filters.entities.includes('SPK'));
  // Per-role summary still reports VENDOR: 1 even though role=ADMIN is selected
  assert.equal(entJson.summary.ADMIN, 1);
  assert.equal(entJson.summary.VENDOR, 1);

  // WITA early morning (2026-12-30 01:00 WITA = 2026-12-29 17:00 UTC) matches startDate=2026-12-30
  const witaRes = await fetch(`${base}/admin/audit-logs?startDate=2026-12-30&endDate=2026-12-30`, { headers: { Cookie: adminCookie } });
  assert.equal(witaRes.status, 200);
  const witaJson = await witaRes.json();
  assert.equal(witaJson.items.length, 2);

  // Reversed date range returns 400
  const badRange = await fetch(`${base}/admin/audit-logs?startDate=2026-12-31&endDate=2026-12-01`, { headers: { Cookie: adminCookie } });
  assert.equal(badRange.status, 400);
});

test('GET /admin/audit-logs/events enforces ADMIN RBAC and streams realtime audit_update when logAuditSafe writes', async () => {
  const forbidden = await fetch(`${base}/admin/audit-logs/events`, { headers: { Cookie: clientCookie } });
  assert.equal(forbidden.status, 403);

  const controller = new AbortController();
  const sseRes = await fetch(`${base}/admin/audit-logs/events`, {
    headers: { Cookie: adminCookie },
    signal: controller.signal
  });
  assert.equal(sseRes.status, 200);

  const reader = sseRes.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const events = [];

  const pump = (async () => {
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';
        for (const chunk of chunks) {
          if (!chunk.trim() || chunk.startsWith(':')) continue;
          const eventMatch = chunk.match(/^event:\s*(.+)$/m);
          const dataMatch = chunk.match(/^data:\s*(.+)$/m);
          if (eventMatch && dataMatch) {
            events.push({ event: eventMatch[1].trim(), data: JSON.parse(dataMatch[1]) });
          }
        }
      }
    } catch {
      // closed
    }
  })();

  try {
    for (let i = 0; i < 40; i++) {
      if (events.some((e) => e.event === 'connected')) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    assert.ok(events.some((e) => e.event === 'connected'));

    await logAuditSafe({
      userId: adminUser.id,
      aksi: 'RESTORE_SPK',
      entitas: 'SPK',
      entitasId: 'spk-99'
    });

    for (let i = 0; i < 40; i++) {
      if (events.some((e) => e.event === 'audit_update')) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    const evt = events.find((e) => e.event === 'audit_update');
    assert.equal(evt.data.aksi, 'RESTORE_SPK');
    assert.equal(evt.data.entitas, 'SPK');
  } finally {
    controller.abort();
    await pump;
  }
});
