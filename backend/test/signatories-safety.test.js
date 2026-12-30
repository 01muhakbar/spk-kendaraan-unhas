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

const Signatory = require('../models/Signatory');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { signAccessToken } = require('../middleware/auth');
const { closeAllSignatoryEventsClients } = require('../services/signatoryEventsHub');
const app = require('../index');

let server;
let base;
let adminCookie;
let clientCookie;
let store;
let auditLogs;

const wrapRow = (raw) => {
  const row = { ...raw };
  return Object.assign(row, {
    async update(values) {
      Object.assign(row, values, { updatedAt: new Date() });
      store.set(row.id, row);
      return row;
    },
    async destroy() {
      store.delete(row.id);
    }
  });
};

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  closeAllSignatoryEventsClients();
  mock.restoreAll();
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

beforeEach(() => {
  closeAllSignatoryEventsClients();
  mock.restoreAll();
  store = new Map();
  auditLogs = [];

  const adminUser = { id: 'admin-sig-1', nama_lengkap: 'Admin Rektorat', role: 'ADMIN', status_akun: 'ACTIVE' };
  const clientUser = { id: 'client-sig-1', nama_lengkap: 'Sopir', role: 'CLIENT', status_akun: 'ACTIVE' };
  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  clientCookie = `access_token=${signAccessToken(clientUser)}`;

  const seed = [
    { id: 's-tek-1', nama_lengkap: 'Syaripuddin, S.E', nip_nik: '198508272026013001', jabatan: 'Tim Teknisi Otomotif', kategori_peran: 'TEKNISI', createdAt: new Date('2026-01-01T00:00:00Z') },
    { id: 's-tek-2', nama_lengkap: 'Arifuddin, ST', nip_nik: '7371123008640002', jabatan: 'Tim Teknisi Otomotif', kategori_peran: 'TEKNISI', createdAt: new Date('2026-01-02T00:00:00Z') },
    { id: 's-dir-1', nama_lengkap: 'Dr. Sawedi Muhammad, S.Sos., M.Sc', nip_nik: '197109082022043001', jabatan: 'Direktur Komunikasi / Sekretariat Rektor', kategori_peran: 'DIREKTUR', createdAt: new Date('2026-01-03T00:00:00Z') },
    { id: 's-kasi-1', nama_lengkap: 'Jayadi Arifin, SE', nip_nik: '197209162014091001', jabatan: 'Kepala Seksi Tata Usaha dan Kerumahtanggaan', kategori_peran: 'KASI_TU', createdAt: new Date('2026-01-04T00:00:00Z') },
    { id: 's-kasub-1', nama_lengkap: 'Baharuddin, S.S., M. Si.', nip_nik: '197512172014091003', jabatan: 'Kepala Subdit. Kerumahtanggaan dan Keprotokolan', kategori_peran: 'KASUBDIT', createdAt: new Date('2026-01-05T00:00:00Z') }
  ];
  for (const row of seed) store.set(row.id, row);

  mock.method(User, 'findByPk', async (id) => {
    if (id === adminUser.id) return adminUser;
    if (id === clientUser.id) return clientUser;
    return null;
  });
  mock.method(AuditLog, 'create', async (entry) => {
    auditLogs.push(entry);
    return entry;
  });
  mock.method(Signatory, 'findAll', async ({ where } = {}) => {
    const all = [...store.values()];
    if (where?.kategori_peran) {
      return all.filter((s) => s.kategori_peran === where.kategori_peran);
    }
    return all;
  });
  mock.method(Signatory, 'findByPk', async (id) => {
    const row = store.get(id);
    return row ? wrapRow(row) : null;
  });
  mock.method(Signatory, 'count', async ({ where } = {}) => {
    const all = [...store.values()];
    if (where?.kategori_peran) {
      return all.filter((s) => s.kategori_peran === where.kategori_peran).length;
    }
    return all.length;
  });
  mock.method(Signatory, 'create', async (payload) => {
    const id = randomUUID();
    const row = { id, ...payload, createdAt: new Date(), updatedAt: new Date() };
    store.set(id, row);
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

test('GET /signatories sorts deterministically by role hierarchy and validates ?role= query', async () => {
  const res = await api('/signatories');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.map((s) => s.kategori_peran), ['DIREKTUR', 'KASUBDIT', 'KASI_TU', 'TEKNISI', 'TEKNISI']);

  const badRole = await api('/signatories?role=INVALID');
  assert.equal(badRole.status, 400);
});

test('POST & PUT /signatories validate fields, block duplicate NIP/NIK, and allow unchanged PUT without false 400', async () => {
  const badPayload = await api('/signatories', {
    method: 'POST',
    body: { nama_lengkap: 'A', nip_nik: '123', jabatan: 'X', kategori_peran: 'TEKNISI' }
  });
  assert.equal(badPayload.status, 400);

  const dupNip = await api('/signatories', {
    method: 'POST',
    body: {
      nama_lengkap: 'Duplikat Teknisi',
      nip_nik: '19850827 202601 3001',
      jabatan: 'Tim Teknisi Otomotif',
      kategori_peran: 'TEKNISI'
    }
  });
  assert.equal(dupNip.status, 409);

  // Unchanged PUT returns 200 cleanly
  const samePut = await api('/signatories/s-kasub-1', {
    method: 'PUT',
    body: {
      nama_lengkap: 'Baharuddin, S.S., M. Si.',
      nip_nik: '197512172014091003',
      jabatan: 'Kepala Subdit. Kerumahtanggaan dan Keprotokolan',
      kategori_peran: 'KASUBDIT'
    }
  });
  assert.equal(samePut.status, 200);

  // Cannot move the sole KASUBDIT to another role (409)
  const moveSoleKasubdit = await api('/signatories/s-kasub-1', {
    method: 'PUT',
    body: {
      nama_lengkap: 'Baharuddin, S.S., M. Si.',
      nip_nik: '197512172014091003',
      jabatan: 'Kepala Subdit. Kerumahtanggaan dan Keprotokolan',
      kategori_peran: 'DIREKTUR'
    }
  });
  assert.equal(moveSoleKasubdit.status, 409);
});

test('DELETE /signatories/:id protects last required signatory (KASUBDIT/KASI_TU) and streams SSE updates to ADMIN', async () => {
  // Non-admin blocked from SSE
  const clientSse = await fetch(`${base}/signatories/events`, { headers: { Cookie: clientCookie } });
  assert.equal(clientSse.status, 403);

  // Deleting sole KASUBDIT or sole KASI_TU is blocked (409)
  const delSoleKasub = await api('/signatories/s-kasub-1', { method: 'DELETE' });
  assert.equal(delSoleKasub.status, 409);
  assert.ok(store.has('s-kasub-1'));

  const delSoleKasi = await api('/signatories/s-kasi-1', { method: 'DELETE' });
  assert.equal(delSoleKasi.status, 409);
  assert.ok(store.has('s-kasi-1'));

  // Open SSE stream as ADMIN
  const controller = new AbortController();
  const sseRes = await fetch(`${base}/signatories/events`, {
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

    // Deleting 1 of 2 TEKNISI is allowed (1 TEKNISI remains)
    const delOneTek = await api('/signatories/s-tek-2', { method: 'DELETE' });
    assert.equal(delOneTek.status, 204);
    assert.equal(store.has('s-tek-2'), false);
    assert.equal(auditLogs.at(-1).detail_perubahan.nama_lengkap, 'Arifuddin, ST');

    // Deleting the LAST remaining TEKNISI is now blocked (409)
    const delLastTek = await api('/signatories/s-tek-1', { method: 'DELETE' });
    assert.equal(delLastTek.status, 409);
    assert.ok(store.has('s-tek-1'));

    for (let i = 0; i < 40; i++) {
      if (events.some((e) => e.event === 'signatory_update')) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    const delEvt = events.find((e) => e.event === 'signatory_update');
    assert.equal(delEvt.data.type, 'SIGNATORY_DELETED');
    assert.equal(delEvt.data.signatoryId, 's-tek-2');
  } finally {
    controller.abort();
    await pump;
  }
});
