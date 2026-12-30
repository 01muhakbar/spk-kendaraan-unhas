const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { Sequelize } = require('sequelize');

const sequelize = new Sequelize('test', 'test', 'test', { dialect: 'mysql', logging: false });
const databasePath = require.resolve('../config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: sequelize };

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'test-rbac-jwt-secret-key-2026';

const VendorMaster = require('../models/VendorMaster');
const SPK = require('../models/SPK');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { signAccessToken } = require('../middleware/auth');
const { closeAllVendorEventsClients } = require('../services/vendorEventsHub');
const app = require('../index');

let server;
let base;
let adminCookie;
let vendorCookie;
let clientCookie;
let vendorStore;
let spkStore;
let userStore;
let auditLogs;

const wrapRow = (raw) => {
  const row = { ...raw };
  return Object.assign(row, {
    async update(values) {
      Object.assign(row, values, { updatedAt: new Date() });
      vendorStore.set(row.id, row);
      return row;
    },
    async destroy() {
      vendorStore.delete(row.id);
    }
  });
};

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  closeAllVendorEventsClients();
  mock.restoreAll();
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

beforeEach(() => {
  closeAllVendorEventsClients();
  mock.restoreAll();
  vendorStore = new Map();
  spkStore = [];
  userStore = [];
  auditLogs = [];

  const adminUser = { id: 'admin-v-1', nama_lengkap: 'Admin Rektorat', role: 'ADMIN', status_akun: 'ACTIVE', bengkel_id: null };
  const vendorUser = { id: 'vendor-v-1', nama_lengkap: 'Akun Bengkel Utama', role: 'VENDOR', status_akun: 'ACTIVE', bengkel_id: 'v-ibm' };
  const clientUser = { id: 'client-v-1', nama_lengkap: 'Sopir', role: 'CLIENT', status_akun: 'ACTIVE', bengkel_id: null };

  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  vendorCookie = `access_token=${signAccessToken(vendorUser)}`;
  clientCookie = `access_token=${signAccessToken(clientUser)}`;

  userStore.push(adminUser, vendorUser, clientUser);

  const seedVendors = [
    {
      id: 'v-zebra',
      nama_bengkel: 'Bengkel Zebra Mandiri',
      alamat_kontak: 'Jl. Pettarani No. 5, Makassar | 0812-0000-1111',
      createdAt: new Date('2026-01-01T00:00:00Z')
    },
    {
      id: 'v-ibm',
      nama_bengkel: 'PT Inovasi Benua Maritim',
      alamat_kontak: 'Jl. Perintis Kemerdekaan No.Km 10, Kota Makassar | 0821-9749-6867',
      createdAt: new Date('2026-01-02T00:00:00Z')
    }
  ];
  for (const row of seedVendors) vendorStore.set(row.id, row);

  spkStore.push(
    { id: 'spk-1', vendorId: 'v-ibm', deletedAt: null },
    { id: 'spk-2', vendorId: 'v-ibm', deletedAt: new Date() }
  );

  mock.method(User, 'findByPk', async (id) => userStore.find((u) => u.id === id) || null);
  mock.method(User, 'findAll', async () => userStore);
  mock.method(User, 'count', async ({ where } = {}) => {
    if (where?.bengkel_id) return userStore.filter((u) => u.bengkel_id === where.bengkel_id).length;
    return userStore.length;
  });
  mock.method(SPK, 'findAll', async () => spkStore);
  mock.method(SPK, 'count', async ({ where } = {}) => {
    if (where?.vendorId) return spkStore.filter((s) => s.vendorId === where.vendorId).length;
    return spkStore.length;
  });
  mock.method(AuditLog, 'create', async (entry) => {
    auditLogs.push(entry);
    return entry;
  });
  mock.method(VendorMaster, 'findAll', async ({ where } = {}) => {
    const all = [...vendorStore.values()];
    if (where?.id) return all.filter((v) => v.id === where.id);
    return all;
  });
  mock.method(VendorMaster, 'findByPk', async (id) => {
    const row = vendorStore.get(id);
    return row ? wrapRow(row) : null;
  });
  mock.method(VendorMaster, 'create', async (payload) => {
    const id = randomUUID();
    const row = { id, ...payload, createdAt: new Date(), updatedAt: new Date() };
    vendorStore.set(id, row);
    return wrapRow(row);
  });
});

async function api(path, { method = 'GET', body, cookie = adminCookie } = {}) {
  const headers = { Cookie: cookie };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = res.status === 204 ? null : await res.json();
  return { status: res.status, body: data };
}

test('GET /vendors sorts alphabetically, enriches spk_count/user_count, and scopes VENDOR role', async () => {
  const adminRes = await api('/vendors');
  assert.equal(adminRes.status, 200);
  assert.deepEqual(adminRes.body.map((v) => v.nama_bengkel), [
    'Bengkel Zebra Mandiri',
    'PT Inovasi Benua Maritim'
  ]);
  const ibm = adminRes.body.find((v) => v.id === 'v-ibm');
  assert.equal(ibm.spk_count, 2);
  assert.equal(ibm.user_count, 1);

  const vendorRes = await api('/vendors', { cookie: vendorCookie });
  assert.equal(vendorRes.status, 200);
  assert.equal(vendorRes.body.length, 1);
  assert.equal(vendorRes.body[0].id, 'v-ibm');

  const clientRes = await api('/vendors', { cookie: clientCookie });
  assert.equal(clientRes.status, 403);
});

test('POST & PUT /vendors validate fields, block duplicate names, and allow unchanged PUT with 200 OK', async () => {
  const badPayload = await api('/vendors', {
    method: 'POST',
    body: { nama_bengkel: ' ', alamat_kontak: 'abc' }
  });
  assert.equal(badPayload.status, 400);

  const dupName = await api('/vendors', {
    method: 'POST',
    body: {
      nama_bengkel: '  pt   inovasi benua maritim ',
      alamat_kontak: 'Jl. Contoh Alamat No. 1 Makassar'
    }
  });
  assert.equal(dupName.status, 409);

  // Unchanged PUT returns 200 cleanly (fixes previous false 400 Vendor not found)
  const samePut = await api('/vendors/v-ibm', {
    method: 'PUT',
    body: {
      nama_bengkel: 'PT Inovasi Benua Maritim',
      alamat_kontak: 'Jl. Perintis Kemerdekaan No.Km 10, Kota Makassar | 0821-9749-6867'
    }
  });
  assert.equal(samePut.status, 200);
  assert.equal(samePut.body.spk_count, 2);
  assert.equal(samePut.body.user_count, 1);
  assert.ok(auditLogs.at(-1).detail_perubahan.sebelum);
  assert.ok(auditLogs.at(-1).detail_perubahan.sesudah);

  // Duplicate name on PUT is blocked (409)
  const dupPut = await api('/vendors/v-zebra', {
    method: 'PUT',
    body: {
      nama_bengkel: 'PT INOVASI BENUA MARITIM',
      alamat_kontak: 'Jl. Pettarani No. 5, Makassar'
    }
  });
  assert.equal(dupPut.status, 409);

  // Non-existent vendor returns 404
  const missingPut = await api('/vendors/not-found-id', {
    method: 'PUT',
    body: {
      nama_bengkel: 'Bengkel Baru',
      alamat_kontak: 'Jl. Alamat Baru No. 99'
    }
  });
  assert.equal(missingPut.status, 404);
});

test('DELETE /vendors/:id blocks deletion when linked to SPK or VENDOR user, allows unlinked deletion, and streams SSE to ADMIN', async () => {
  // Non-admin blocked from SSE
  const vendorSse = await fetch(`${base}/vendors/events`, { headers: { Cookie: vendorCookie } });
  assert.equal(vendorSse.status, 403);

  // Deleting linked vendor PT Inovasi Benua Maritim is blocked (409)
  const delLinked = await api('/vendors/v-ibm', { method: 'DELETE' });
  assert.equal(delLinked.status, 409);
  assert.equal(delLinked.body.spk_count, 2);
  assert.equal(delLinked.body.user_count, 1);
  assert.ok(vendorStore.has('v-ibm'));

  // Open SSE stream as ADMIN
  const controller = new AbortController();
  const sseRes = await fetch(`${base}/vendors/events`, {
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
      // stream aborted
    }
  })();

  try {
    for (let i = 0; i < 40; i++) {
      if (events.some((e) => e.event === 'connected')) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    assert.ok(events.some((e) => e.event === 'connected'));

    // Deleting unlinked vendor succeeds (204) and records full snapshot in audit log
    const delUnlinked = await api('/vendors/v-zebra', { method: 'DELETE' });
    assert.equal(delUnlinked.status, 204);
    assert.equal(vendorStore.has('v-zebra'), false);
    assert.equal(auditLogs.at(-1).aksi, 'DELETE_VENDOR');
    assert.equal(auditLogs.at(-1).detail_perubahan.nama_bengkel, 'Bengkel Zebra Mandiri');

    for (let i = 0; i < 40; i++) {
      if (events.some((e) => e.event === 'vendor_update')) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    const delEvt = events.find((e) => e.event === 'vendor_update');
    assert.equal(delEvt.data.type, 'VENDOR_DELETED');
    assert.equal(delEvt.data.vendorId, 'v-zebra');
  } finally {
    controller.abort();
    await pump;
  }
});
