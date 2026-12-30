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

const models = require('../models');
const { signAccessToken } = require('../middleware/auth');
const { closeAllClients } = require('../services/spkEventsHub');
const app = require('../index');

let server;
let base;
let users;
let vehicles;
let vendors;
let spks;
let adminUser, clientA, clientB, vendorIBM, vendorOther;
let adminCookie, clientACookie, clientBCookie, vendorIBMCookie, vendorOtherCookie;
let vehAId, vendorIBMId;

const wrapSpk = (raw) => {
  const row = { ...raw };
  return Object.assign(row, {
    async update(values) {
      Object.assign(row, values, { updatedAt: new Date() });
      spks.set(row.id, row);
      return row;
    },
    async reload() {
      const latest = spks.get(row.id) || row;
      return {
        ...latest,
        vehicle: vehicles.get(latest.vehicleId) || null,
        vendor: latest.vendorId ? (vendors.get(latest.vendorId) || null) : null
      };
    }
  });
};

const openSseStream = async (cookie) => {
  const controller = new AbortController();
  const res = await fetch(`${base}/spk/events`, {
    headers: { Cookie: cookie },
    signal: controller.signal
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);

  const reader = res.body.getReader();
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
      // stream aborted on cleanup
    }
  })();

  // Tunggu sampai event "connected" diterima
  for (let i = 0; i < 40; i++) {
    if (events.some((e) => e.event === 'connected')) break;
    await new Promise((r) => setTimeout(r, 15));
  }
  assert.ok(events.some((e) => e.event === 'connected'));

  return {
    events,
    close: () => {
      controller.abort();
      return pump;
    }
  };
};

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  closeAllClients();
  mock.restoreAll();
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

beforeEach(() => {
  closeAllClients();
  mock.restoreAll();
  users = new Map();
  vehicles = new Map();
  vendors = new Map();
  spks = new Map();

  vehAId = randomUUID();
  vehicles.set(vehAId, { id: vehAId, nomor_polisi: 'DD 8258 SA', merek_type: 'Toyota Innova' });

  vendorIBMId = randomUUID();
  const vendorOtherId = randomUUID();
  vendors.set(vendorIBMId, { id: vendorIBMId, nama_bengkel: 'PT Inovasi Benua Maritim' });
  vendors.set(vendorOtherId, { id: vendorOtherId, nama_bengkel: 'Bengkel Lain' });

  adminUser = { id: randomUUID(), nama_lengkap: 'Admin Rektorat', role: 'ADMIN', status_akun: 'ACTIVE' };
  clientA = { id: randomUUID(), nama_lengkap: 'Sopir A', role: 'CLIENT', status_akun: 'ACTIVE', kendaraan_id: vehAId };
  clientB = { id: randomUUID(), nama_lengkap: 'Sopir B', role: 'CLIENT', status_akun: 'ACTIVE' };
  vendorIBM = { id: randomUUID(), nama_lengkap: 'Vendor IBM', role: 'VENDOR', status_akun: 'ACTIVE', bengkel_id: vendorIBMId };
  vendorOther = { id: randomUUID(), nama_lengkap: 'Vendor Lain', role: 'VENDOR', status_akun: 'ACTIVE', bengkel_id: vendorOtherId };

  for (const u of [adminUser, clientA, clientB, vendorIBM, vendorOther]) users.set(u.id, u);

  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  clientACookie = `access_token=${signAccessToken(clientA)}`;
  clientBCookie = `access_token=${signAccessToken(clientB)}`;
  vendorIBMCookie = `access_token=${signAccessToken(vendorIBM)}`;
  vendorOtherCookie = `access_token=${signAccessToken(vendorOther)}`;

  mock.method(sequelize, 'transaction', async (cb) => {
    const tx = { id: 'tx-sse', LOCK: { UPDATE: 'UPDATE' }, commit: async () => {}, rollback: async () => {} };
    return typeof cb === 'function' ? cb(tx) : tx;
  });
  mock.method(models.User, 'findByPk', async (id) => users.get(id) || null);
  mock.method(models.Vehicle, 'findByPk', async (id) => vehicles.get(id) || null);
  mock.method(models.VendorMaster, 'findByPk', async (id) => vendors.get(id) || null);
  mock.method(models.AuditLog, 'create', async (p) => p);
  mock.method(models.SPK, 'findOne', async () => {
    let maxNomor = 10;
    for (const s of spks.values()) {
      if (s.nomorUrut && s.nomorUrut > maxNomor) maxNomor = s.nomorUrut;
    }
    return { max_nomor: maxNomor, getDataValue: () => maxNomor };
  });
  mock.method(models.SPK, 'create', async (payload) => {
    const id = randomUUID();
    const rec = { id, ...payload };
    spks.set(id, rec);
    return wrapSpk(rec);
  });
  mock.method(models.SPK, 'findByPk', async (id) => {
    const s = spks.get(id);
    return s ? wrapSpk(s) : null;
  });
});

test('GET /spk/events rejects unauthenticated client and isolates real-time updates by RBAC', async () => {
  const unauth = await fetch(`${base}/spk/events`);
  assert.equal(unauth.status, 401);

  const sAdmin = await openSseStream(adminCookie);
  const sClientA = await openSseStream(clientACookie);
  const sClientB = await openSseStream(clientBCookie);
  const sVendorIBM = await openSseStream(vendorIBMCookie);
  const sVendorOther = await openSseStream(vendorOtherCookie);

  try {
    // 1. CLIENT A creates PENGAJUAN -> only ADMIN & CLIENT A receive CREATED
    const createRes = await fetch(`${base}/spk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: clientACookie },
      body: JSON.stringify({ daftarKerusakan: ['Cek AC'], foto_kondisi_awal: 'https://img.test/ac.jpg' })
    });
    assert.equal(createRes.status, 201);
    const createdSpk = await createRes.json();

    await new Promise((r) => setTimeout(r, 60));

    assert.equal(sAdmin.events.filter((e) => e.event === 'spk_update').length, 1);
    assert.equal(sClientA.events.filter((e) => e.event === 'spk_update').length, 1);
    assert.equal(sClientB.events.filter((e) => e.event === 'spk_update').length, 0);
    assert.equal(sVendorIBM.events.filter((e) => e.event === 'spk_update').length, 0);
    assert.equal(sVendorOther.events.filter((e) => e.event === 'spk_update').length, 0);

    // 2. ADMIN publishes SPK_TERBIT for VENDOR IBM -> ADMIN, CLIENT A & VENDOR IBM receive TRANSITIONED
    const pubRes = await fetch(`${base}/spk/${createdSpk.id}/transition`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ targetStatus: 'SPK_TERBIT', vendorId: vendorIBMId })
    });
    assert.equal(pubRes.status, 200);

    await new Promise((r) => setTimeout(r, 60));

    assert.equal(sAdmin.events.filter((e) => e.event === 'spk_update').length, 2);
    assert.equal(sClientA.events.filter((e) => e.event === 'spk_update').length, 2);
    assert.equal(sVendorIBM.events.filter((e) => e.event === 'spk_update').length, 1);
    assert.equal(sVendorIBM.events.at(-1).data.spk.status, 'SPK_TERBIT');
    assert.equal(sClientB.events.filter((e) => e.event === 'spk_update').length, 0);
    assert.equal(sVendorOther.events.filter((e) => e.event === 'spk_update').length, 0);
  } finally {
    await Promise.all([
      sAdmin.close(),
      sClientA.close(),
      sClientB.close(),
      sVendorIBM.close(),
      sVendorOther.close()
    ]);
  }
});

test('POST /spk/bulk-transition broadcasts RBAC-scoped BULK_TRANSITIONED and SCOPE_REVOKED via SSE', async () => {
  const vehBId = randomUUID();
  vehicles.set(vehBId, { id: vehBId, nomor_polisi: 'DD 9999 BB', merek_type: 'Suzuki Ertiga' });
  clientB.kendaraan_id = vehBId;

  const cA1 = await (await fetch(`${base}/spk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: clientACookie },
    body: JSON.stringify({ daftarKerusakan: ['Item A1'] })
  })).json();
  const cA2 = await (await fetch(`${base}/spk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: clientACookie },
    body: JSON.stringify({ daftarKerusakan: ['Item A2'] })
  })).json();
  const cB1 = await (await fetch(`${base}/spk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: clientBCookie },
    body: JSON.stringify({ vehicleId: vehBId, daftarKerusakan: ['Item B1'] })
  })).json();

  const sAdmin = await openSseStream(adminCookie);
  const sClientA = await openSseStream(clientACookie);
  const sClientB = await openSseStream(clientBCookie);
  const sVendorIBM = await openSseStream(vendorIBMCookie);
  const sVendorOther = await openSseStream(vendorOtherCookie);

  try {
    const bulkRes = await fetch(`${base}/spk/bulk-transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        ids: [cA1.id, cA2.id, cB1.id],
        targetStatus: 'SPK_TERBIT',
        vendorId: vendorIBMId
      })
    });
    assert.equal(bulkRes.status, 200);

    await new Promise((r) => setTimeout(r, 60));

    const adminBulkEvt = sAdmin.events.filter((e) => e.event === 'spk_update').at(-1);
    assert.equal(adminBulkEvt.data.type, 'BULK_TRANSITIONED');
    assert.equal(adminBulkEvt.data.spks.length, 3);

    const clientABulkEvt = sClientA.events.filter((e) => e.event === 'spk_update').at(-1);
    assert.equal(clientABulkEvt.data.type, 'BULK_TRANSITIONED');
    assert.deepEqual(clientABulkEvt.data.spks.map((s) => s.id), [cA1.id, cA2.id]);

    const clientBBulkEvt = sClientB.events.filter((e) => e.event === 'spk_update').at(-1);
    assert.equal(clientBBulkEvt.data.type, 'BULK_TRANSITIONED');
    assert.deepEqual(clientBBulkEvt.data.spks.map((s) => s.id), [cB1.id]);

    const vendorIBMBulkEvt = sVendorIBM.events.filter((e) => e.event === 'spk_update').at(-1);
    assert.equal(vendorIBMBulkEvt.data.type, 'BULK_TRANSITIONED');
    assert.equal(vendorIBMBulkEvt.data.spks.length, 3);

    assert.equal(sVendorOther.events.filter((e) => e.event === 'spk_update').length, 0);

    // Rollback cA1 to PENGAJUAN -> VENDOR IBM receives revokedIds: [cA1.id], Client A gets updated status
    const rollbackRes = await fetch(`${base}/spk/bulk-transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        ids: [cA1.id],
        targetStatus: 'PENGAJUAN',
        catatan_admin: 'Dikembalikan ke pengajuan untuk revisi'
      })
    });
    assert.equal(rollbackRes.status, 200);

    await new Promise((r) => setTimeout(r, 60));

    const vendorRevokeEvt = sVendorIBM.events.filter((e) => e.event === 'spk_update').at(-1);
    assert.equal(vendorRevokeEvt.data.type, 'BULK_TRANSITIONED');
    assert.deepEqual(vendorRevokeEvt.data.spks, []);
    assert.deepEqual(vendorRevokeEvt.data.revokedIds, [cA1.id]);

    const clientARevokeEvt = sClientA.events.filter((e) => e.event === 'spk_update').at(-1);
    assert.equal(clientARevokeEvt.data.spks[0].status, 'PENGAJUAN');
  } finally {
    await Promise.all([
      sAdmin.close(),
      sClientA.close(),
      sClientB.close(),
      sVendorIBM.close(),
      sVendorOther.close()
    ]);
  }
});

test('PATCH /spk/:id/tabel-pekerjaan broadcasts RBAC-scoped PEKERJAAN_UPDATED via SSE', async () => {
  const cA = await (await fetch(`${base}/spk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: clientACookie },
    body: JSON.stringify({ daftarKerusakan: ['Aki lemah'] })
  })).json();

  await fetch(`${base}/spk/${cA.id}/transition`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ targetStatus: 'SPK_TERBIT', vendorId: vendorIBMId })
  });

  const sAdmin = await openSseStream(adminCookie);
  const sClientA = await openSseStream(clientACookie);
  const sClientB = await openSseStream(clientBCookie);
  const sVendorIBM = await openSseStream(vendorIBMCookie);
  const sVendorOther = await openSseStream(vendorOtherCookie);

  try {
    const patchRes = await fetch(`${base}/spk/${cA.id}/tabel-pekerjaan`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: vendorIBMCookie },
      body: JSON.stringify({
        tabelPekerjaan: [{ jenisPekerjaan: 'Ganti Aki GS 60Ah', satuan: 'Unit', kuantitas: '1' }],
        alasan_perubahan: 'Ditambahkan spesifikasi aki di bengkel'
      })
    });
    assert.equal(patchRes.status, 200);

    await new Promise((r) => setTimeout(r, 60));

    assert.equal(sAdmin.events.filter((e) => e.event === 'spk_update').at(-1).data.type, 'PEKERJAAN_UPDATED');
    assert.equal(sClientA.events.filter((e) => e.event === 'spk_update').at(-1).data.type, 'PEKERJAAN_UPDATED');
    assert.equal(sVendorIBM.events.filter((e) => e.event === 'spk_update').at(-1).data.type, 'PEKERJAAN_UPDATED');
    assert.equal(sClientB.events.filter((e) => e.event === 'spk_update').length, 0);
    assert.equal(sVendorOther.events.filter((e) => e.event === 'spk_update').length, 0);
  } finally {
    await Promise.all([
      sAdmin.close(),
      sClientA.close(),
      sClientB.close(),
      sVendorIBM.close(),
      sVendorOther.close()
    ]);
  }
});
