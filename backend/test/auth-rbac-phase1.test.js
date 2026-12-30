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
const { resetAllRateLimiters } = require('../services/rateLimiter');
const { closeAllUserEventsClients } = require('../services/userEventsHub');
const app = require('../index');

let server;
let base;
let usersStore;
let auditLogsStore;
let vehiclesStore;
let vendorsStore;

const makeUserRecord = (raw) => {
  const record = { ...raw };
  return Object.assign(record, {
    async update(values) {
      Object.assign(record, values, { updated_at: new Date() });
      usersStore.set(record.id, record);
      return record;
    },
    async destroy() {
      usersStore.delete(record.id);
    }
  });
};

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  closeAllUserEventsClients();
  mock.restoreAll();
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

beforeEach(async () => {
  closeAllUserEventsClients();
  mock.restoreAll();
  resetAllRateLimiters();
  usersStore = new Map();
  auditLogsStore = [];
  vehiclesStore = new Map();
  vendorsStore = new Map();

  const vehicleId = randomUUID();
  const vehicleRecord = {
    id: vehicleId,
    nomor_polisi: 'DD 1234 AH',
    merek_type: 'Toyota Innova',
    nama_sopir: 'Sopir Awal',
    async update(values) {
      Object.assign(vehicleRecord, values);
      vehiclesStore.set(vehicleId, vehicleRecord);
      return vehicleRecord;
    }
  };
  vehiclesStore.set(vehicleId, vehicleRecord);

  const vendorId = randomUUID();
  vendorsStore.set(vendorId, { id: vendorId, nama_bengkel: 'PT Inovasi Benua Maritim' });

  const adminId = randomUUID();
  const adminHash = await bcrypt.hash('AdminPass123!', 10);
  usersStore.set(adminId, {
    id: adminId,
    nama_lengkap: 'Admin Rektorat',
    email: 'admin@unhas.ac.id',
    no_hp: '081111111111',
    nip_nik: '197001012000011001',
    password_hash: adminHash,
    role: 'ADMIN',
    status_akun: 'ACTIVE',
    bengkel_id: null,
    kendaraan_id: null,
    created_at: new Date(),
    updated_at: new Date()
  });

  mock.method(sequelize, 'transaction', async (callback) => callback({ id: 'tx-1' }));

  mock.method(models.Vehicle, 'findOne', async ({ where }) => {
    if (where?.nomor_polisi) {
      for (const v of vehiclesStore.values()) {
        if (v.nomor_polisi === where.nomor_polisi) return v;
      }
      return null;
    }
    if (where?.logic && typeof where.logic === 'string') {
      const targetCompact = where.logic.replace(/\s+/g, '').toUpperCase();
      for (const v of vehiclesStore.values()) {
        if (String(v.nomor_polisi || '').replace(/\s+/g, '').toUpperCase() === targetCompact) return v;
      }
    }
    return null;
  });

  mock.method(models.Vehicle, 'findByPk', async (id) => vehiclesStore.get(id) || null);
  mock.method(models.VendorMaster, 'findByPk', async (id) => vendorsStore.get(id) || null);

  mock.method(models.User, 'findOne', async ({ where }) => {
    for (const u of usersStore.values()) {
      if (u.email === where?.email) {
        return makeUserRecord({
          ...u,
          bengkel: u.bengkel_id ? vendorsStore.get(u.bengkel_id) : null,
          kendaraan: u.kendaraan_id ? vehiclesStore.get(u.kendaraan_id) : null
        });
      }
    }
    return null;
  });

  mock.method(models.User, 'findByPk', async (id) => {
    const u = usersStore.get(id);
    if (!u) return null;
    return makeUserRecord({
      ...u,
      bengkel: u.bengkel_id ? vendorsStore.get(u.bengkel_id) : null,
      kendaraan: u.kendaraan_id ? vehiclesStore.get(u.kendaraan_id) : null
    });
  });

  mock.method(models.User, 'findAll', async ({ where } = {}) => {
    const list = [];
    for (const u of usersStore.values()) {
      if (where?.status_akun && u.status_akun !== where.status_akun) continue;
      if (where?.role && u.role !== where.role) continue;
      list.push({
        ...u,
        bengkel: u.bengkel_id ? vendorsStore.get(u.bengkel_id) : null,
        kendaraan: u.kendaraan_id ? vehiclesStore.get(u.kendaraan_id) : null
      });
    }
    return list;
  });

  mock.method(models.User, 'create', async (payload) => {
    const id = randomUUID();
    const row = {
      id,
      ...payload,
      created_at: new Date(),
      updated_at: new Date()
    };
    usersStore.set(id, row);
    return makeUserRecord(row);
  });

  mock.method(models.SPK, 'count', async () => 0);

  mock.method(models.AuditLog, 'create', async (payload) => {
    const entry = { id: auditLogsStore.length + 1, ...payload, created_at: new Date() };
    auditLogsStore.push(entry);
    return entry;
  });
});

async function requestJson(path, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const setCookie = response.headers.get('set-cookie');
  return {
    status: response.status,
    body: await response.json(),
    setCookie
  };
}

function extractAccessCookie(setCookieHeader) {
  assert.ok(setCookieHeader, 'Expected Set-Cookie header');
  return setCookieHeader.split(';')[0];
}

test('POST /auth/register enforces CLIENT + PENDING even when privilege escalation payload is sent', async () => {
  const res = await requestJson('/auth/register', {
    method: 'POST',
    body: {
      nama_lengkap: 'Budi Sopir',
      email: 'Budi@Unhas.ac.id',
      no_hp: '081234567890',
      nip_nik: '199001012020011001',
      nomor_polisi: 'dd 1234 ah',
      password: 'Password123!',
      role: 'ADMIN',
      status_akun: 'ACTIVE'
    }
  });

  assert.equal(res.status, 201);
  assert.match(res.body.message, /menunggu verifikasi Admin/i);
  assert.equal(res.body.user.role, 'CLIENT');
  assert.equal(res.body.user.status_akun, 'PENDING');
  assert.equal(res.body.user.email, 'budi@unhas.ac.id');
  assert.ok(res.body.user.kendaraan_id);
  assert.equal(res.body.user.password_hash, undefined);

  const stored = [...usersStore.values()].find((u) => u.email === 'budi@unhas.ac.id');
  assert.ok(stored.password_hash.startsWith('$2'));
  assert.equal(auditLogsStore[0].aksi, 'REGISTER_CLIENT');
});

test('POST /auth/login rejects PENDING and SUSPENDED accounts with 403', async () => {
  await requestJson('/auth/register', {
    method: 'POST',
    body: {
      nama_lengkap: 'Sopir Pending',
      email: 'pending@unhas.ac.id',
      no_hp: '081234567891',
      nip_nik: '199001012020011002',
      nomor_polisi: 'DD 1234 AH',
      password: 'Password123!'
    }
  });

  const pendingLogin = await requestJson('/auth/login', {
    method: 'POST',
    body: { email: 'pending@unhas.ac.id', password: 'Password123!' }
  });
  assert.equal(pendingLogin.status, 403);
  assert.match(pendingLogin.body.message, /belum diverifikasi Admin/i);

  const pendingUser = [...usersStore.values()].find((u) => u.email === 'pending@unhas.ac.id');
  pendingUser.status_akun = 'SUSPENDED';

  const suspendedLogin = await requestJson('/auth/login', {
    method: 'POST',
    body: { email: 'pending@unhas.ac.id', password: 'Password123!' }
  });
  assert.equal(suspendedLogin.status, 403);
  assert.match(suspendedLogin.body.message, /dinonaktifkan/i);
});

test('Admin login sets HttpOnly Secure SameSite=Strict cookie and enables admin onboarding & verification', async () => {
  const loginRes = await requestJson('/auth/login', {
    method: 'POST',
    body: { email: 'admin@unhas.ac.id', password: 'AdminPass123!' }
  });
  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.setCookie.includes('HttpOnly'));
  assert.ok(loginRes.setCookie.includes('Secure'));
  assert.ok(/SameSite=Strict/i.test(loginRes.setCookie));

  const adminCookie = extractAccessCookie(loginRes.setCookie);
  const vendorId = [...vendorsStore.keys()][0];

  // Unauthenticated access to admin/users is rejected with 401
  const unauthRes = await requestJson('/admin/users');
  assert.equal(unauthRes.status, 401);

  // Admin creates an ACTIVE VENDOR account
  const createVendorRes = await requestJson('/admin/users', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      nama_lengkap: 'Operator Bengkel IBM',
      email: 'bengkel@ibm.co.id',
      no_hp: '081299998888',
      password: 'VendorPass123!',
      role: 'VENDOR',
      bengkel_id: vendorId
    }
  });
  assert.equal(createVendorRes.status, 201);
  assert.equal(createVendorRes.body.user.role, 'VENDOR');
  assert.equal(createVendorRes.body.user.status_akun, 'ACTIVE');

  // VENDOR cannot access /admin/users (403)
  const vendorLogin = await requestJson('/auth/login', {
    method: 'POST',
    body: { email: 'bengkel@ibm.co.id', password: 'VendorPass123!' }
  });
  assert.equal(vendorLogin.status, 200);
  const vendorCookie = extractAccessCookie(vendorLogin.setCookie);

  const forbiddenAdminRes = await requestJson('/admin/users', { cookie: vendorCookie });
  assert.equal(forbiddenAdminRes.status, 403);

  // Driver registers -> Admin activates -> Driver logs in -> Admin suspends -> Driver blocked
  const regRes = await requestJson('/auth/register', {
    method: 'POST',
    body: {
      nama_lengkap: 'Sopir Uji',
      email: 'sopir.uji@unhas.ac.id',
      no_hp: '081344445555',
      nip_nik: '198801012015011001',
      nomor_polisi: 'DD 1234 AH',
      password: 'SopirPass123!'
    }
  });
  const driverId = regRes.body.user.id;

  const activateRes = await requestJson(`/admin/users/${driverId}/status`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { status_akun: 'ACTIVE' }
  });
  assert.equal(activateRes.status, 200);

  const driverLogin = await requestJson('/auth/login', {
    method: 'POST',
    body: { email: 'sopir.uji@unhas.ac.id', password: 'SopirPass123!' }
  });
  assert.equal(driverLogin.status, 200);
  const driverCookie = extractAccessCookie(driverLogin.setCookie);

  const meRes = await requestJson('/auth/me', { cookie: driverCookie });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.user.role, 'CLIENT');

  // Admin resets password & suspends user
  const resetRes = await requestJson(`/admin/users/${driverId}/reset-password`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { password: 'NewSopirPass123!' }
  });
  assert.equal(resetRes.status, 200);

  const suspendRes = await requestJson(`/admin/users/${driverId}/status`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { status_akun: 'SUSPENDED' }
  });
  assert.equal(suspendRes.status, 200);

  // Existing token is immediately rejected once user is SUSPENDED
  const meAfterSuspend = await requestJson('/auth/me', { cookie: driverCookie });
  assert.equal(meAfterSuspend.status, 403);
});

test('POST /auth/register treats NIP/NIK as optional and validates length only when provided', async () => {
  const emptyNipRes = await requestJson('/auth/register', {
    method: 'POST',
    body: {
      nama_lengkap: 'Sopir Tanpa NIP',
      email: 'tanpa.nip@unhas.ac.id',
      no_hp: '081234567890',
      nip_nik: '',
      nomor_polisi: 'DD 1234 AH',
      password: 'DriverPass123!'
    }
  });
  assert.equal(emptyNipRes.status, 201);
  assert.equal(emptyNipRes.body.user.nip_nik, null);
  assert.equal(emptyNipRes.body.user.role, 'CLIENT');
  assert.equal(emptyNipRes.body.user.status_akun, 'PENDING');

  const shortNipRes = await requestJson('/auth/register', {
    method: 'POST',
    body: {
      nama_lengkap: 'Sopir NIP Pendek',
      email: 'pendek.nip@unhas.ac.id',
      no_hp: '081234567891',
      nip_nik: '123',
      nomor_polisi: 'DD 1234 AH',
      password: 'DriverPass123!'
    }
  });
  assert.equal(shortNipRes.status, 400);
});

test('Admin can create, edit, sync vehicle driver, and delete CLIENT (Sopir) accounts safely', async () => {
  const loginRes = await requestJson('/auth/login', {
    method: 'POST',
    body: { email: 'admin@unhas.ac.id', password: 'AdminPass123!' }
  });
  assert.equal(loginRes.status, 200);
  const adminCookie = extractAccessCookie(loginRes.setCookie);
  const vehicleId = [...vehiclesStore.keys()][0];

  // Create ACTIVE CLIENT directly without NIP/NIK and sync Master Kendaraan nama_sopir
  const createClientRes = await requestJson('/admin/users', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      nama_lengkap: 'Hasriyadi',
      email: 'hasriyadi@unhas.ac.id',
      no_hp: '081355556666',
      nip_nik: '',
      password: 'SopirBaru123!',
      role: 'CLIENT',
      kendaraan_id: vehicleId,
      sync_vehicle_driver: true
    }
  });
  assert.equal(createClientRes.status, 201);
  assert.equal(createClientRes.body.user.role, 'CLIENT');
  assert.equal(createClientRes.body.user.status_akun, 'ACTIVE');
  assert.equal(createClientRes.body.user.nip_nik, null);
  assert.equal(createClientRes.body.user.kendaraan_id, vehicleId);
  assert.equal(vehiclesStore.get(vehicleId).nama_sopir, 'Hasriyadi');

  const clientId = createClientRes.body.user.id;

  // Edit CLIENT profile and unbind vehicle
  const editRes = await requestJson(`/admin/users/${clientId}`, {
    method: 'PUT',
    cookie: adminCookie,
    body: {
      nama_lengkap: 'Hasriyadi Baru',
      email: 'hasriyadi.baru@unhas.ac.id',
      no_hp: '081377778888',
      nip_nik: '198802022015011001',
      role: 'CLIENT',
      kendaraan_id: null
    }
  });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.body.user.nama_lengkap, 'Hasriyadi Baru');
  assert.equal(editRes.body.user.nip_nik, '198802022015011001');
  assert.equal(editRes.body.user.kendaraan_id, null);
  assert.ok(auditLogsStore.some((log) => log.aksi === 'ADMIN_UPDATE_USER' && log.entitas_id === clientId));

  // Prevent delete when user already has SPK history
  mock.method(models.SPK, 'count', async () => 2);
  const blockedDeleteRes = await requestJson(`/admin/users/${clientId}`, {
    method: 'DELETE',
    cookie: adminCookie
  });
  assert.equal(blockedDeleteRes.status, 409);

  // Allow delete when user has 0 SPKs
  mock.method(models.SPK, 'count', async () => 0);
  const deleteRes = await requestJson(`/admin/users/${clientId}`, {
    method: 'DELETE',
    cookie: adminCookie
  });
  assert.equal(deleteRes.status, 200);
  assert.equal(usersStore.has(clientId), false);
  assert.ok(auditLogsStore.some((log) => log.aksi === 'ADMIN_DELETE_USER' && log.entitas_id === clientId));
});

test('GET /auth/session returns 200 without 401 console error for guests and returns user when authenticated', async () => {
  const guestRes = await requestJson('/auth/session');
  assert.equal(guestRes.status, 200);
  assert.equal(guestRes.body.authenticated, false);
  assert.equal(guestRes.body.user, null);

  const loginRes = await requestJson('/auth/login', {
    method: 'POST',
    body: { email: 'admin@unhas.ac.id', password: 'AdminPass123!' }
  });
  assert.equal(loginRes.status, 200);
  const adminCookie = extractAccessCookie(loginRes.setCookie);

  const authRes = await requestJson('/auth/session', { cookie: adminCookie });
  assert.equal(authRes.status, 200);
  assert.equal(authRes.body.authenticated, true);
  assert.equal(authRes.body.user.email, 'admin@unhas.ac.id');
});

test('POST /auth/login and POST /auth/register enforce rate limits and CORS blocks untrusted origins', async () => {
  // 10 failed login attempts allowed -> 11th returns 429
  for (let i = 0; i < 10; i++) {
    const failRes = await requestJson('/auth/login', {
      method: 'POST',
      body: { email: 'admin@unhas.ac.id', password: 'WrongPassword!' }
    });
    assert.equal(failRes.status, 401);
  }
  const blockedLogin = await requestJson('/auth/login', {
    method: 'POST',
    body: { email: 'admin@unhas.ac.id', password: 'WrongPassword!' }
  });
  assert.equal(blockedLogin.status, 429);
  assert.match(blockedLogin.body.message, /Terlalu banyak percobaan login/i);

  // 5 register requests allowed -> 6th returns 429
  for (let i = 0; i < 5; i++) {
    const regRes = await requestJson('/auth/register', {
      method: 'POST',
      body: {
        nama_lengkap: `Sopir ${i}`,
        email: `sopir${i}@unhas.ac.id`,
        no_hp: `08123456780${i}`,
        nomor_polisi: 'DD 1234 AH',
        password: 'Password123!'
      }
    });
    assert.equal(regRes.status, 201);
  }
  const blockedReg = await requestJson('/auth/register', {
    method: 'POST',
    body: {
      nama_lengkap: 'Sopir 6',
      email: 'sopir6@unhas.ac.id',
      no_hp: '081234567806',
      nomor_polisi: 'DD 1234 AH',
      password: 'Password123!'
    }
  });
  assert.equal(blockedReg.status, 429);

  // Untrusted origin does not get Access-Control-Allow-Origin
  const foreignRes = await fetch(`${base}/auth/session`, {
    headers: { Origin: 'https://evil-attacker.example' }
  });
  assert.equal(foreignRes.headers.get('access-control-allow-origin'), null);

  // Same-origin is allowed with credentials
  const sameOrigin = new URL(base).origin;
  const sameOriginRes = await fetch(`${base}/auth/session`, {
    headers: { Origin: sameOrigin }
  });
  assert.equal(sameOriginRes.headers.get('access-control-allow-origin'), sameOrigin);
  assert.equal(sameOriginRes.headers.get('access-control-allow-credentials'), 'true');
});

test('POST /auth/register validates phone, matches plates ignoring whitespace, preserves quota on 400, and streams realtime to ADMIN SSE', async () => {
  // Invalid non-numeric phone rejected with 400 and does not consume success registration quota
  for (let i = 0; i < 3; i++) {
    const badPhoneRes = await requestJson('/auth/register', {
      method: 'POST',
      body: {
        nama_lengkap: 'Sopir Salah HP',
        email: `badhp${i}@unhas.ac.id`,
        no_hp: 'abcdefghij',
        nomor_polisi: 'DD 1234 AH',
        password: 'Password123!'
      }
    });
    assert.equal(badPhoneRes.status, 400);
    assert.match(badPhoneRes.body.message, /nomor WhatsApp\/HP tidak valid/i);
  }

  // Unauthenticated access to admin user events SSE rejected with 401
  const unauthSse = await fetch(`${base}/admin/users/events`);
  assert.equal(unauthSse.status, 401);

  // Admin opens SSE stream
  const adminLogin = await requestJson('/auth/login', {
    method: 'POST',
    body: { email: 'admin@unhas.ac.id', password: 'AdminPass123!' }
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = extractAccessCookie(adminLogin.setCookie);

  const controller = new AbortController();
  const sseRes = await fetch(`${base}/admin/users/events`, {
    headers: { Cookie: adminCookie },
    signal: controller.signal
  });
  assert.equal(sseRes.status, 200);
  assert.match(sseRes.headers.get('content-type'), /text\/event-stream/);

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
      // stream closed
    }
  })();

  try {
    for (let i = 0; i < 40; i++) {
      if (events.some((e) => e.event === 'connected')) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    assert.ok(events.some((e) => e.event === 'connected'));

    // Register using compact plate without spaces ("dd1234ah") -> matches "DD 1234 AH"
    const regRes = await requestJson('/auth/register', {
      method: 'POST',
      body: {
        nama_lengkap: 'Sopir Pelat Rapat',
        email: 'pelat.rapat@unhas.ac.id',
        no_hp: '+62 812-3456-7890',
        nomor_polisi: 'dd1234ah',
        password: 'Password123!'
      }
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.vehicle_matched, true);
    assert.ok(regRes.body.user.kendaraan_id);
    assert.equal(regRes.body.user.nomor_polisi_daftar, 'DD 1234 AH');

    for (let i = 0; i < 40; i++) {
      if (events.some((e) => e.event === 'user_update')) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    const regEvt = events.find((e) => e.event === 'user_update');
    assert.ok(regEvt);
    assert.equal(regEvt.data.type, 'USER_REGISTERED');
    assert.equal(regEvt.data.user.email, 'pelat.rapat@unhas.ac.id');
  } finally {
    controller.abort();
    await pump;
  }
});
