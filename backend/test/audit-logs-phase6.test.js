const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { Sequelize } = require('sequelize');

const sequelize = new Sequelize('test', 'test', 'test', { dialect: 'mysql', logging: false });
const databasePath = require.resolve('../config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: sequelize };

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'test-rbac-jwt-secret-key-2026';

const models = require('../models');
const { signAccessToken } = require('../middleware/auth');
const app = require('../index');

let server;
let base;
let users;
let auditLogs;
let adminUser, vendorUser, clientUser;
let adminCookie, vendorCookie, clientCookie;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  mock.restoreAll();
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

beforeEach(() => {
  mock.restoreAll();
  users = new Map();
  auditLogs = [];

  adminUser = { id: randomUUID(), nama_lengkap: 'Admin Rektorat', email: 'admin@unhas.ac.id', role: 'ADMIN', status_akun: 'ACTIVE' };
  vendorUser = { id: randomUUID(), nama_lengkap: 'Rahmatullah', email: 'vendor@bengkel.id', role: 'VENDOR', status_akun: 'ACTIVE', bengkel_id: randomUUID() };
  clientUser = { id: randomUUID(), nama_lengkap: 'Sopir A', email: 'sopir@unhas.ac.id', role: 'CLIENT', status_akun: 'ACTIVE' };

  for (const u of [adminUser, vendorUser, clientUser]) users.set(u.id, u);

  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  vendorCookie = `access_token=${signAccessToken(vendorUser)}`;
  clientCookie = `access_token=${signAccessToken(clientUser)}`;

  mock.method(models.User, 'findByPk', async (id) => users.get(id) || null);
  mock.method(models.Vehicle, 'findAll', async () => []);
  mock.method(models.AuditLog, 'create', async (payload) => {
    const entry = {
      id: auditLogs.length + 1,
      ...payload,
      created_at: new Date(),
      actor: users.get(payload.user_id) || null
    };
    auditLogs.push(entry);
    return entry;
  });
  mock.method(models.AuditLog, 'findAll', async ({ where = {} } = {}) => {
    return auditLogs
      .filter((row) => {
        if (where.entitas && row.entitas !== where.entitas) return false;
        if (where.aksi && row.aksi !== where.aksi) return false;
        return true;
      })
      .map((row) => ({ ...row, actor: users.get(row.user_id) || row.actor || null }))
      .reverse();
  });
});

test('GET /admin/audit-logs & /export enforce ADMIN-only RBAC', async () => {
  assert.equal((await fetch(`${base}/admin/audit-logs`)).status, 401);
  assert.equal((await fetch(`${base}/admin/audit-logs`, { headers: { Cookie: vendorCookie } })).status, 403);
  assert.equal((await fetch(`${base}/admin/audit-logs`, { headers: { Cookie: clientCookie } })).status, 403);
  assert.equal((await fetch(`${base}/admin/audit-logs/export`, { headers: { Cookie: vendorCookie } })).status, 403);
});

test('GET /admin/audit-logs supports role/entity/search filtering, pagination, and safe CSV export', async () => {
  auditLogs.push(
    {
      id: 1,
      user_id: adminUser.id,
      aksi: 'APPROVE_SPK',
      entitas: 'SPK',
      entitas_id: 'spk-1',
      detail_perubahan: { status_sebelum: 'PENGAJUAN', status_sesudah: 'SPK_TERBIT', nomorSPK: '001/RT/P-Kend/2026' },
      ip_address: '10.0.0.1',
      created_at: new Date(),
      actor: adminUser
    },
    {
      id: 2,
      user_id: vendorUser.id,
      aksi: 'UPDATE_TABEL_PEKERJAAN',
      entitas: 'SPK',
      entitas_id: 'spk-1',
      detail_perubahan: { alasan_perubahan: '=CMD("calc")' },
      ip_address: '10.0.0.2',
      created_at: new Date(),
      actor: vendorUser
    },
    {
      id: 3,
      user_id: clientUser.id,
      aksi: 'CREATE_SPK',
      entitas: 'SPK',
      entitas_id: 'spk-2',
      detail_perubahan: { status: 'PENGAJUAN' },
      ip_address: '10.0.0.3',
      created_at: new Date(),
      actor: clientUser
    },
    {
      id: 4,
      user_id: adminUser.id,
      aksi: 'BAYAR_LEGALITAS',
      entitas: 'LEGALITAS',
      entitas_id: 'leg-1',
      detail_perubahan: { nomor_polisi: 'DD 7023 UA', biaya_pengurusan: 1779350 },
      ip_address: '10.0.0.1',
      created_at: new Date(),
      actor: adminUser
    }
  );

  // Full fetch
  const allRes = await fetch(`${base}/admin/audit-logs?limit=2&page=1`, { headers: { Cookie: adminCookie } });
  assert.equal(allRes.status, 200);
  const allJson = await allRes.json();
  assert.equal(allJson.items.length, 2);
  assert.equal(allJson.pagination.totalItems, 4);
  assert.equal(allJson.pagination.totalPages, 2);
  assert.deepEqual(
    { total: allJson.summary.total, ADMIN: allJson.summary.ADMIN, VENDOR: allJson.summary.VENDOR, CLIENT: allJson.summary.CLIENT },
    { total: 4, ADMIN: 2, VENDOR: 1, CLIENT: 1 }
  );

  // Filter by role=VENDOR & search inside JSON detail
  const vendorRes = await fetch(`${base}/admin/audit-logs?role=VENDOR&search=CMD`, { headers: { Cookie: adminCookie } });
  const vendorJson = await vendorRes.json();
  assert.equal(vendorJson.items.length, 1);
  assert.equal(vendorJson.items[0].aksi, 'UPDATE_TABEL_PEKERJAAN');

  // Filter by entitas=LEGALITAS
  const legRes = await fetch(`${base}/admin/audit-logs?entitas=LEGALITAS`, { headers: { Cookie: adminCookie } });
  const legJson = await legRes.json();
  assert.equal(legJson.items.length, 1);
  assert.equal(legJson.items[0].aksi, 'BAYAR_LEGALITAS');

  // Export CSV neutralizes formula injection
  const csvRes = await fetch(`${base}/admin/audit-logs/export?role=VENDOR`, { headers: { Cookie: adminCookie } });
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.headers.get('content-type'), /text\/csv/);
  const csvText = await csvRes.text();
  assert.match(csvText, /UPDATE_TABEL_PEKERJAAN/);
  assert.match(csvText, /""alasan_perubahan"":""=CMD|'=CMD/);
});

test('POST /auth/logout and POST /vehicles record best-effort audit logs when user token is present', async () => {
  mock.method(models.Vehicle, 'create', async (payload) => ({ id: randomUUID(), ...payload }));

  const createVeh = await fetch(`${base}/vehicles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ nomor_polisi: 'DD 1234 XX', merek_type: 'Toyota Avanza', jenis_kendaraan: 'MB.PENUMPANG' })
  });
  assert.equal(createVeh.status, 201);
  assert.equal(auditLogs.at(-1).aksi, 'CREATE_VEHICLE');

  const logoutRes = await fetch(`${base}/auth/logout`, {
    method: 'POST',
    headers: { Cookie: vendorCookie }
  });
  assert.equal(logoutRes.status, 200);
  assert.equal(auditLogs.at(-1).aksi, 'LOGOUT');
  assert.equal(auditLogs.at(-1).user_id, vendorUser.id);
});

test('ADMIN multi-device login keeps both sessions active and records distinct session_id and device_info in audit logs', async () => {
  const adminHash = await bcrypt.hash('AdminPass123!', 10);
  adminUser.password_hash = adminHash;

  mock.method(models.User, 'findOne', async ({ where }) => {
    for (const u of users.values()) {
      if (u.email === where?.email) return u;
    }
    return null;
  });
  mock.method(models.Vehicle, 'create', async (payload) => ({ id: randomUUID(), ...payload }));

  const desktopUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
  const mobileUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1';

  // Device 1 (Desktop) login
  const login1 = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': desktopUA },
    body: JSON.stringify({ email: 'admin@unhas.ac.id', password: 'AdminPass123!' })
  });
  assert.equal(login1.status, 200);
  const body1 = await login1.json();
  const cookie1 = login1.headers.get('set-cookie').split(';')[0];
  assert.ok(body1.user.session_id);
  assert.equal(body1.user.device_info, 'Chrome • Windows (Desktop)');

  // Device 2 (iPhone) login with the exact same Admin account
  const login2 = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': mobileUA },
    body: JSON.stringify({ email: 'admin@unhas.ac.id', password: 'AdminPass123!' })
  });
  assert.equal(login2.status, 200);
  const body2 = await login2.json();
  const cookie2 = login2.headers.get('set-cookie').split(';')[0];
  assert.ok(body2.user.session_id);
  assert.notEqual(body2.user.session_id, body1.user.session_id);
  assert.equal(body2.user.device_info, 'Safari • iPhone (Mobile)');

  // Both sessions remain simultaneously active
  const me1 = await (await fetch(`${base}/auth/me`, { headers: { Cookie: cookie1 } })).json();
  const me2 = await (await fetch(`${base}/auth/me`, { headers: { Cookie: cookie2 } })).json();
  assert.equal(me1.user.session_id, body1.user.session_id);
  assert.equal(me2.user.session_id, body2.user.session_id);

  // Actions from each device record their respective session_id and device_info
  const veh1 = await fetch(`${base}/vehicles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
    body: JSON.stringify({ nomor_polisi: 'DD 1111 AA', merek_type: 'Toyota Fortuner', jenis_kendaraan: 'SUV' })
  });
  assert.equal(veh1.status, 201);

  const veh2 = await fetch(`${base}/vehicles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
    body: JSON.stringify({ nomor_polisi: 'DD 2222 BB', merek_type: 'Toyota Innova', jenis_kendaraan: 'Minibus' })
  });
  assert.equal(veh2.status, 201);

  // Failed password attempt logs LOGIN_FAILED with device_info
  const failedLogin = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': mobileUA },
    body: JSON.stringify({ email: 'admin@unhas.ac.id', password: 'WrongPassword!' })
  });
  assert.equal(failedLogin.status, 401);

  const logsRes = await fetch(`${base}/admin/audit-logs?limit=20`, { headers: { Cookie: cookie1 } });
  assert.equal(logsRes.status, 200);
  const logsJson = await logsRes.json();

  const desktopCreateLog = logsJson.items.find((l) => l.aksi === 'CREATE_VEHICLE' && l.detail_perubahan?.nomor_polisi === 'DD 1111 AA');
  const mobileCreateLog = logsJson.items.find((l) => l.aksi === 'CREATE_VEHICLE' && l.detail_perubahan?.nomor_polisi === 'DD 2222 BB');
  const failedLog = logsJson.items.find((l) => l.aksi === 'LOGIN_FAILED');

  assert.equal(desktopCreateLog.session_id, body1.user.session_id);
  assert.equal(desktopCreateLog.device_info, 'Chrome • Windows (Desktop)');
  assert.equal(mobileCreateLog.session_id, body2.user.session_id);
  assert.equal(mobileCreateLog.device_info, 'Safari • iPhone (Mobile)');
  assert.equal(failedLog.device_info, 'Safari • iPhone (Mobile)');
});
