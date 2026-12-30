const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { Sequelize, Op } = require('sequelize');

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
let vehicles;
let vendors;
let spks;
let auditLogs;

let adminUser, clientA, clientB, vendorIBM, vendorOther;
let adminCookie, clientACookie, clientBCookie, vendorIBMCookie, vendorOtherCookie;
let vehAId, vehBId, vendorIBMId, vendorOtherId;

const wrapSpkRecord = (raw) => {
  const row = { ...raw };
  return Object.assign(row, {
    async update(values) {
      Object.assign(row, values, { updatedAt: new Date() });
      spks.set(row.id, row);
      return row;
    },
    async destroy(options = {}) {
      if (options.force) {
        spks.delete(row.id);
      } else {
        row.deletedAt = new Date();
        spks.set(row.id, row);
      }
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

const matchesWhere = (row, where = {}) => {
  if (row.deletedAt) return false;
  if (where.vendorId !== undefined && row.vendorId !== where.vendorId) return false;
  if (where.created_by !== undefined && row.created_by !== where.created_by) return false;
  if (where.status && where.status[Op.notIn] && where.status[Op.notIn].includes(row.status)) return false;
  return true;
};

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
  vehicles = new Map();
  vendors = new Map();
  spks = new Map();
  auditLogs = [];

  vehAId = randomUUID();
  vehBId = randomUUID();
  vehicles.set(vehAId, { id: vehAId, nomor_polisi: 'DD 1111 AA', merek_type: 'Toyota Innova' });
  vehicles.set(vehBId, { id: vehBId, nomor_polisi: 'DD 2222 BB', merek_type: 'Honda CR-V' });

  vendorIBMId = randomUUID();
  vendorOtherId = randomUUID();
  vendors.set(vendorIBMId, { id: vendorIBMId, nama_bengkel: 'PT Inovasi Benua Maritim' });
  vendors.set(vendorOtherId, { id: vendorOtherId, nama_bengkel: 'Bengkel Kompetitor' });

  adminUser = { id: randomUUID(), nama_lengkap: 'Admin', email: 'admin@unhas.ac.id', role: 'ADMIN', status_akun: 'ACTIVE' };
  clientA = { id: randomUUID(), nama_lengkap: 'Sopir A', email: 'a@unhas.ac.id', role: 'CLIENT', status_akun: 'ACTIVE', kendaraan_id: vehAId };
  clientB = { id: randomUUID(), nama_lengkap: 'Sopir B', email: 'b@unhas.ac.id', role: 'CLIENT', status_akun: 'ACTIVE', kendaraan_id: vehBId };
  vendorIBM = { id: randomUUID(), nama_lengkap: 'Vendor IBM', email: 'ibm@vendor.id', role: 'VENDOR', status_akun: 'ACTIVE', bengkel_id: vendorIBMId };
  vendorOther = { id: randomUUID(), nama_lengkap: 'Vendor Lain', email: 'other@vendor.id', role: 'VENDOR', status_akun: 'ACTIVE', bengkel_id: vendorOtherId };

  for (const u of [adminUser, clientA, clientB, vendorIBM, vendorOther]) {
    users.set(u.id, u);
  }

  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  clientACookie = `access_token=${signAccessToken(clientA)}`;
  clientBCookie = `access_token=${signAccessToken(clientB)}`;
  vendorIBMCookie = `access_token=${signAccessToken(vendorIBM)}`;
  vendorOtherCookie = `access_token=${signAccessToken(vendorOther)}`;

  mock.method(sequelize, 'transaction', async (callback) => {
    const spksSnapshot = new Map([...spks.entries()].map(([k, v]) => [k, { ...v }]));
    const auditSnapshotLength = auditLogs.length;
    const tx = {
      id: 'tx-phase2',
      LOCK: { UPDATE: 'UPDATE' },
      commit: async () => {},
      rollback: async () => {
        spks = spksSnapshot;
        auditLogs.length = auditSnapshotLength;
      }
    };
    if (typeof callback === 'function') {
      try {
        return await callback(tx);
      } catch (err) {
        spks = spksSnapshot;
        auditLogs.length = auditSnapshotLength;
        throw err;
      }
    }
    return tx;
  });

  mock.method(models.User, 'findByPk', async (id) => users.get(id) || null);
  mock.method(models.Vehicle, 'findByPk', async (id) => vehicles.get(id) || null);
  mock.method(models.Vehicle, 'findAll', async ({ where } = {}) => {
    const all = [...vehicles.values()];
    if (where?.id) return all.filter((v) => v.id === where.id);
    return all;
  });
  mock.method(models.VendorMaster, 'findByPk', async (id) => vendors.get(id) || null);
  mock.method(models.VendorMaster, 'findAll', async ({ where } = {}) => {
    const all = [...vendors.values()];
    if (where?.id) return all.filter((v) => v.id === where.id);
    return all;
  });

  mock.method(models.SPK, 'findOne', async ({ where } = {}) => {
    let maxNomor = 0;
    for (const s of spks.values()) {
      if (where?.tahun && s.tahun === where.tahun && s.nomorUrut && s.nomorUrut > maxNomor) {
        maxNomor = s.nomorUrut;
      }
    }
    return {
      max_nomor: maxNomor,
      getDataValue: (field) => (field === 'max_nomor' ? maxNomor : null)
    };
  });

  mock.method(models.SPK, 'findAll', async ({ where } = {}) => {
    const result = [];
    for (const s of spks.values()) {
      if (matchesWhere(s, where)) {
        result.push({
          ...s,
          vehicle: vehicles.get(s.vehicleId) || null,
          vendor: s.vendorId ? (vendors.get(s.vendorId) || null) : null
        });
      }
    }
    return result;
  });

  mock.method(models.SPK, 'findByPk', async (id) => {
    const s = spks.get(id);
    if (!s || s.deletedAt) return null;
    return wrapSpkRecord({
      ...s,
      vehicle: vehicles.get(s.vehicleId) || null,
      vendor: s.vendorId ? (vendors.get(s.vendorId) || null) : null
    });
  });

  mock.method(models.SPK, 'create', async (payload) => {
    const id = randomUUID();
    const record = { id, ...payload, deletedAt: null, createdAt: new Date(), updatedAt: new Date() };
    spks.set(id, record);
    return wrapSpkRecord(record);
  });

  mock.method(models.SPK, 'destroy', async ({ where, force } = {}) => {
    const ids = where?.id?.[Op.in] || (where?.id ? [where.id] : []);
    for (const id of ids) {
      const s = spks.get(id);
      if (!s) continue;
      if (force) spks.delete(id);
      else {
        s.deletedAt = new Date();
        spks.set(id, s);
      }
    }
    return ids.length;
  });

  mock.method(models.AuditLog, 'create', async (payload) => {
    const entry = { id: auditLogs.length + 1, created_at: new Date(), ...payload };
    auditLogs.push(entry);
    return entry;
  });

  mock.method(models.AuditLog, 'findAll', async ({ where } = {}) => {
    return auditLogs
      .filter((a) => {
        if (where?.entitas && a.entitas !== where.entitas) return false;
        if (where?.entitas_id && a.entitas_id !== where.entitas_id) return false;
        if (where?.aksi && a.aksi !== where.aksi) return false;
        return true;
      })
      .reverse();
  });
});

async function api(path, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

test('Unauthenticated requests to protected APIs return 401', async () => {
  for (const path of ['/spk', '/vehicles', '/vendors', '/signatories', '/legalitas/riwayat', '/analytics/budget-proyeksi', '/force-sync', '/debug']) {
    const res = await api(path);
    assert.equal(res.status, 401, `Expected 401 for ${path}`);
  }
});

test('Data scoping isolates SPK visibility across CLIENT and VENDOR roles', async () => {
  const spkAId = randomUUID();
  const spkBId = randomUUID();
  const spkOtherVendorId = randomUUID();
  const spkRejectedIBMId = randomUUID();

  spks.set(spkAId, {
    id: spkAId,
    status: 'PENGAJUAN',
    created_by: clientA.id,
    vehicleId: vehAId,
    vendorId: null,
    nomorSPK: null,
    nomorUrut: null,
    tahun: 2026,
    deletedAt: null
  });
  spks.set(spkBId, {
    id: spkBId,
    status: 'SPK_TERBIT',
    created_by: clientB.id,
    vehicleId: vehBId,
    vendorId: vendorIBMId,
    nomorSPK: '001/RT/P-Kend/2026',
    nomorUrut: 1,
    tahun: 2026,
    deletedAt: null
  });
  spks.set(spkOtherVendorId, {
    id: spkOtherVendorId,
    status: 'SPK_TERBIT',
    created_by: clientB.id,
    vehicleId: vehBId,
    vendorId: vendorOtherId,
    nomorSPK: '002/RT/P-Kend/2026',
    nomorUrut: 2,
    tahun: 2026,
    deletedAt: null
  });
  spks.set(spkRejectedIBMId, {
    id: spkRejectedIBMId,
    status: 'DITOLAK',
    created_by: clientA.id,
    vehicleId: vehAId,
    vendorId: vendorIBMId,
    nomorSPK: null,
    nomorUrut: null,
    tahun: 2026,
    deletedAt: null
  });

  // CLIENT A sees only spkAId and spkRejectedIBMId (created_by === clientA.id)
  const listA = await api('/spk', { cookie: clientACookie });
  assert.equal(listA.status, 200);
  assert.deepEqual(listA.body.map(s => s.id).sort(), [spkAId, spkRejectedIBMId].sort());

  // CLIENT A cannot read CLIENT B's SPK detail (Anti-IDOR 403)
  const idorClient = await api(`/spk/${spkBId}`, { cookie: clientACookie });
  assert.equal(idorClient.status, 403);

  // VENDOR IBM only sees spkBId (not PENGAJUAN, not DITOLAK, not competitor vendorOtherId)
  const listIBM = await api('/spk', { cookie: vendorIBMCookie });
  assert.equal(listIBM.status, 200);
  assert.deepEqual(listIBM.body.map(s => s.id), [spkBId]);

  // VENDOR IBM cannot view competitor or DITOLAK detail (403)
  assert.equal((await api(`/spk/${spkOtherVendorId}`, { cookie: vendorIBMCookie })).status, 403);
  assert.equal((await api(`/spk/${spkRejectedIBMId}`, { cookie: vendorIBMCookie })).status, 403);

  // CLIENT scoped vehicles list only returns assigned vehicle
  const vehListA = await api('/vehicles', { cookie: clientACookie });
  assert.equal(vehListA.status, 200);
  assert.deepEqual(vehListA.body.map(v => v.id), [vehAId]);

  // Non-admin blocked from master/legalitas/maintenance routes
  assert.equal((await api('/legalitas/riwayat', { cookie: clientACookie })).status, 403);
  assert.equal((await api('/analytics/budget-proyeksi', { cookie: vendorIBMCookie })).status, 403);
  assert.equal((await api('/force-sync', { cookie: clientACookie })).status, 403);
});

test('Full SPK State Machine enforces role rules, mandatory validations, immutability, and audit logs', async () => {
  // 1. CLIENT submits PENGAJUAN (missing damage list -> 400; missing photo -> allowed/201; trying other vehicle -> 403)
  const wrongVeh = await api('/spk', {
    method: 'POST',
    cookie: clientACookie,
    body: { vehicleId: vehBId, daftarKerusakan: ['Rem blong'], foto_kondisi_awal: 'https://img.test/a.jpg' }
  });
  assert.equal(wrongVeh.status, 403);

  const missingDamage = await api('/spk', {
    method: 'POST',
    cookie: clientACookie,
    body: { daftarKerusakan: ['   '] }
  });
  assert.equal(missingDamage.status, 400);

  const withoutPhoto = await api('/spk', {
    method: 'POST',
    cookie: clientACookie,
    body: { daftarKerusakan: ['Rem berdecit'] }
  });
  assert.equal(withoutPhoto.status, 201);
  assert.equal(withoutPhoto.body.status, 'PENGAJUAN');
  assert.equal(withoutPhoto.body.foto_kondisi_awal, null);

  const created = await api('/spk', {
    method: 'POST',
    cookie: clientACookie,
    body: {
      daftarKerusakan: ['Ganti Oli', 'Cek Rem'],
      foto_kondisi_awal: 'https://img.test/awal.jpg',
      status: 'SPK_TERBIT', // ignored!
      vendorId: vendorIBMId // ignored!
    }
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.status, 'PENGAJUAN');
  assert.equal(created.body.vendorId, null);
  assert.equal(created.body.nomorSPK, null);
  const spkId = created.body.id;

  // 2. CLIENT & VENDOR cannot bypass status to SPK_TERBIT (403)
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: clientACookie,
    body: { targetStatus: 'SPK_TERBIT', vendorId: vendorIBMId }
  })).status, 403);

  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: { targetStatus: 'SPK_TERBIT', vendorId: vendorIBMId }
  })).status, 403);

  // 3. ADMIN approves PENGAJUAN -> SPK_TERBIT (must assign vendorId, generates nomorSPK)
  const approveMissingVendor = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'SPK_TERBIT' }
  });
  assert.equal(approveMissingVendor.status, 400);

  const approved = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'SPK_TERBIT', vendorId: vendorIBMId }
  });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.status, 'SPK_TERBIT');
  assert.equal(approved.body.nomorSPK, `001/RT/P-Kend/${new Date().getFullYear()}`);
  assert.equal(approved.body.approved_by, adminUser.id);

  // CLIENT can no longer edit or delete SPK once SPK_TERBIT (403)
  assert.equal((await api(`/spk/${spkId}`, {
    method: 'PUT',
    cookie: clientACookie,
    body: { daftarKerusakan: ['Diubah'] }
  })).status, 403);
  assert.equal((await api(`/spk/${spkId}`, {
    method: 'DELETE',
    cookie: clientACookie
  })).status, 403);

  // 4. Competitor VENDOR cannot start repair (403); assigned VENDOR IBM can
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorOtherCookie,
    body: { targetStatus: 'DALAM_PERBAIKAN' }
  })).status, 403);

  const started = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: { targetStatus: 'DALAM_PERBAIKAN' }
  });
  assert.equal(started.status, 200);
  assert.equal(started.body.status, 'DALAM_PERBAIKAN');

  // 5. VENDOR IBM finishes repair -> SELESAI (nota/rincian_biaya required; foto_hasil_perbaikan is optional)
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: { targetStatus: 'SELESAI' }
  })).status, 400);

  const finished = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: {
      targetStatus: 'SELESAI',
      nota_url: 'https://img.test/nota.jpg',
      rincian_biaya: [{ item: 'Oli', biaya: 350000 }]
    }
  });
  assert.equal(finished.status, 200);
  assert.equal(finished.body.status, 'SELESAI');
  assert.equal(finished.body.foto_hasil_perbaikan ?? null, null);

  // 6. ADMIN archives SELESAI -> ARSIP (requires konfirmasi_serah_terima === true)
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'ARSIP', konfirmasi_serah_terima: false }
  })).status, 400);

  const archived = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'ARSIP', konfirmasi_serah_terima: true }
  });
  assert.equal(archived.status, 200);
  assert.equal(archived.body.status, 'ARSIP');

  // ARSIP is permanently immutable for ALL roles including ADMIN
  assert.equal((await api(`/spk/${spkId}`, {
    method: 'PUT',
    cookie: adminCookie,
    body: { masaGaransi: '1 Tahun' }
  })).status, 403);
  assert.equal((await api(`/spk/${spkId}`, {
    method: 'DELETE',
    cookie: adminCookie
  })).status, 403);

  // Verify audit trail recorded full lifecycle (including optional-photo submission)
  const actions = auditLogs.map(a => a.aksi);
  assert.deepEqual(actions, ['CREATE_SPK', 'CREATE_SPK', 'APPROVE_SPK', 'START_REPAIR', 'FINISH_REPAIR', 'ARCHIVE_SPK']);
});

test('CLIENT can soft-delete own PENGAJUAN and ADMIN can reject PENGAJUAN with alasan_penolakan', async () => {
  const c1 = await api('/spk', {
    method: 'POST',
    cookie: clientACookie,
    body: { daftarKerusakan: ['AC mati'], foto_kondisi_awal: 'https://img.test/ac.jpg' }
  });
  assert.equal(c1.status, 201);

  const delRes = await api(`/spk/${c1.body.id}`, { method: 'DELETE', cookie: clientACookie });
  assert.equal(delRes.status, 204);
  // Soft deleted: still exists in map with deletedAt timestamp, not purged!
  assert.ok(spks.get(c1.body.id).deletedAt instanceof Date);

  const c2 = await api('/spk', {
    method: 'POST',
    cookie: clientACookie,
    body: { daftarKerusakan: ['Bodi baret'], foto_kondisi_awal: 'https://img.test/bodi.jpg' }
  });

  // Reject without reason -> 400
  assert.equal((await api(`/spk/${c2.body.id}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'DITOLAK' }
  })).status, 400);

  const rejected = await api(`/spk/${c2.body.id}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'DITOLAK', alasan_penolakan: 'Kerusakan minor belum perlu bengkel rekanan.' }
  });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.status, 'DITOLAK');
  assert.equal(rejected.body.alasan_penolakan, 'Kerusakan minor belum perlu bengkel rekanan.');
});

test('ADMIN Operational Override can drive SPK_TERBIT -> DALAM_PERBAIKAN -> SELESAI with audit trail', async () => {
  const c = await api('/spk', {
    method: 'POST',
    cookie: clientACookie,
    body: { daftarKerusakan: ['Tune up'], foto_kondisi_awal: 'https://img.test/tune.jpg' }
  });
  const spkId = c.body.id;

  const issued = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'SPK_TERBIT', vendorId: vendorIBMId }
  });
  assert.equal(issued.status, 200);

  // ADMIN starts repair on behalf of vendor
  const adminStart = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'DALAM_PERBAIKAN', catatan_admin: 'Konfirmasi telepon bengkel' }
  });
  assert.equal(adminStart.status, 200);
  assert.equal(adminStart.body.status, 'DALAM_PERBAIKAN');

  // CLIENT still blocked from finishing repair (403)
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: clientACookie,
    body: { targetStatus: 'SELESAI', catatan_admin: 'Coba bypass' }
  })).status, 403);

  // ADMIN finishing without photo/nota AND without catatan_admin -> 400
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'SELESAI' }
  })).status, 400);

  // ADMIN finishing with catatan_admin -> 200 + executed_by_admin logged
  const adminFinish = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'SELESAI', catatan_admin: 'Nota fisik diterima bagian RT' }
  });
  assert.equal(adminFinish.status, 200);
  assert.equal(adminFinish.body.status, 'SELESAI');
  const lastLog = auditLogs.at(-1);
  assert.equal(lastLog.aksi, 'FINISH_REPAIR');
  assert.equal(lastLog.detail_perubahan.executed_by_admin, true);
  assert.equal(lastLog.detail_perubahan.catatan_admin, 'Nota fisik diterima bagian RT');
});

test('ADMIN Full Status Control supports stage jumping, rollback, reopen DITOLAK/ARSIP while blocking non-admins', async () => {
  const c = await api('/spk', {
    method: 'POST',
    cookie: clientACookie,
    body: { daftarKerusakan: ['Cek kelistrikan'] }
  });
  assert.equal(c.status, 201);
  const spkId = c.body.id;

  // Non-admin attempting adminOverride: true is blocked
  const clientAttempt = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: clientACookie,
    body: { targetStatus: 'SELESAI', adminOverride: true, vendorId: vendorIBMId, catatan_admin: 'Bypass' }
  });
  assert.equal(clientAttempt.status, 400);

  // ADMIN jumping PENGAJUAN -> SELESAI requires catatan_admin and vendorId
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'SELESAI', adminOverride: true, vendorId: vendorIBMId }
  })).status, 400);

  const jumpComplete = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      targetStatus: 'SELESAI',
      adminOverride: true,
      vendorId: vendorIBMId,
      catatan_admin: 'Data susulan perbaikan darurat'
    }
  });
  assert.equal(jumpComplete.status, 200);
  assert.equal(jumpComplete.body.status, 'SELESAI');
  assert.ok(jumpComplete.body.nomorSPK);
  assert.equal(jumpComplete.body.vendorId, vendorIBMId);
  assert.equal(auditLogs.at(-1).aksi, 'ADMIN_STATUS_OVERRIDE');
  assert.equal(auditLogs.at(-1).detail_perubahan.admin_full_override, true);

  // ADMIN cannot archive normally without nota_url (Hard Audit Gate), must use adminOverride with reason
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'ARSIP', konfirmasi_serah_terima: true }
  })).status, 400);

  const archived = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      targetStatus: 'ARSIP',
      adminOverride: true,
      catatan_admin: 'Arsip darurat override audit tanpa nota fisik'
    }
  });
  assert.equal(archived.status, 200);
  assert.equal(archived.body.override_tanpa_nota, true);

  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'SELESAI', catatan_admin: 'Tanpa flag override' }
  })).status, 403);

  // ADMIN reopens ARSIP -> DALAM_PERBAIKAN with adminOverride: true
  const reopened = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      targetStatus: 'DALAM_PERBAIKAN',
      adminOverride: true,
      catatan_admin: 'Perbaikan garansi ulang'
    }
  });
  assert.equal(reopened.status, 200);
  assert.equal(reopened.body.status, 'DALAM_PERBAIKAN');

  // ADMIN rejects then reopens DITOLAK -> PENGAJUAN (clears alasan_penolakan)
  const rejected = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      targetStatus: 'DITOLAK',
      adminOverride: true,
      alasan_penolakan: 'Pengajuan duplikat',
      catatan_admin: 'Koreksi status ke ditolak'
    }
  });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.alasan_penolakan, 'Pengajuan duplikat');

  const backToPending = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      targetStatus: 'PENGAJUAN',
      adminOverride: true,
      catatan_admin: 'Dibuka kembali setelah klarifikasi'
    }
  });
  assert.equal(backToPending.status, 200);
  assert.equal(backToPending.body.status, 'PENGAJUAN');
  assert.equal(backToPending.body.alasan_penolakan, null);
});

test('VENDOR ideal governance enforces strict separation of duties and supports vendor-note without status rollback', async () => {
  const c = await api('/spk', {
    method: 'POST',
    cookie: clientACookie,
    body: { daftarKerusakan: ['Radiator bocor'] }
  });
  assert.equal(c.status, 201);
  const spkId = c.body.id;

  // VENDOR cannot approve, reject, or post vendor notes before SPK_TERBIT
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: { targetStatus: 'SPK_TERBIT', vendorId: vendorIBMId }
  })).status, 403);
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: { targetStatus: 'DITOLAK', alasan_penolakan: 'Tolak' }
  })).status, 403);
  assert.equal((await api(`/spk/${spkId}/vendor-note`, {
    method: 'POST',
    cookie: vendorIBMCookie,
    body: { catatan_kendala: 'Cek awal' }
  })).status, 403);

  // ADMIN approves -> SPK_TERBIT assigned to VENDOR IBM
  const issued = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'SPK_TERBIT', vendorId: vendorIBMId }
  });
  assert.equal(issued.status, 200);

  // Assigned VENDOR adds kendala/estimasi note on SPK_TERBIT without altering status
  const note1 = await api(`/spk/${spkId}/vendor-note`, {
    method: 'POST',
    cookie: vendorIBMCookie,
    body: {
      catatan_kendala: 'Selang radiator atas retak, butuh part tambahan',
      estimasi_biaya_tambahan: 450000,
      estimasi_selesai: '2026-12-05'
    }
  });
  assert.equal(note1.status, 201);
  assert.equal(note1.body.status, 'SPK_TERBIT');
  assert.equal(note1.body.estimasi_biaya_tambahan, 450000);

  // VENDOR cannot tamper with SPK fields or upload kondisi_awal
  assert.equal((await api(`/spk/${spkId}`, {
    method: 'PUT',
    cookie: vendorIBMCookie,
    body: { masaGaransi: '1 Tahun' }
  })).status, 403);
  assert.equal((await api(`/spk/${spkId}`, {
    method: 'DELETE',
    cookie: vendorIBMCookie
  })).status, 403);

  // Competitor VENDOR and CLIENT/ADMIN cannot post vendor-note (403)
  assert.equal((await api(`/spk/${spkId}/vendor-note`, {
    method: 'POST',
    cookie: vendorOtherCookie,
    body: { catatan_kendala: 'Intervensi' }
  })).status, 403);
  assert.equal((await api(`/spk/${spkId}/vendor-note`, {
    method: 'POST',
    cookie: adminCookie,
    body: { catatan_kendala: 'Admin coba kirim sebagai vendor' }
  })).status, 403);

  // Assigned VENDOR starts repair, cannot rollback to SPK_TERBIT
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: { targetStatus: 'DALAM_PERBAIKAN' }
  })).status, 200);

  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: { targetStatus: 'SPK_TERBIT' }
  })).status, 400);

  // Assigned VENDOR finishes with rincian_biaya only (no nota file & no photo)
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: {
      targetStatus: 'SELESAI',
      rincian_biaya: [{ keterangan: 'Total Perbaikan', biaya: 450000 }]
    }
  })).status, 200);

  // VENDOR cannot rollback SELESAI -> DALAM_PERBAIKAN and cannot archive SELESAI -> ARSIP
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: { targetStatus: 'DALAM_PERBAIKAN' }
  })).status, 400);
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: { targetStatus: 'ARSIP', konfirmasi_serah_terima: true }
  })).status, 403);

  // VENDOR can no longer post vendor-note once SELESAI
  assert.equal((await api(`/spk/${spkId}/vendor-note`, {
    method: 'POST',
    cookie: vendorIBMCookie,
    body: { catatan_kendala: 'Catatan terlambat' }
  })).status, 400);

  // ADMIN & assigned VENDOR & owner CLIENT can read vendor notes; competitor VENDOR & other CLIENT get 403
  const adminNotes = await api(`/spk/${spkId}/vendor-notes`, { cookie: adminCookie });
  assert.equal(adminNotes.status, 200);
  assert.equal(adminNotes.body.length, 1);
  assert.equal(adminNotes.body[0].catatan_kendala, 'Selang radiator atas retak, butuh part tambahan');

  assert.equal((await api(`/spk/${spkId}/vendor-notes`, { cookie: clientACookie })).status, 200);
  assert.equal((await api(`/spk/${spkId}/vendor-notes`, { cookie: vendorIBMCookie })).status, 200);
  assert.equal((await api(`/spk/${spkId}/vendor-notes`, { cookie: vendorOtherCookie })).status, 403);
  assert.equal((await api(`/spk/${spkId}/vendor-notes`, { cookie: clientBCookie })).status, 403);
});

test('POST /spk/bulk-transition enforces ADMIN-only access, atomic rollback, unique nomorSPK, and audit trail', async () => {
  const s1 = await api('/spk', { method: 'POST', cookie: clientACookie, body: { daftarKerusakan: ['Rem bunyi'] } });
  const s2 = await api('/spk', { method: 'POST', cookie: clientACookie, body: { daftarKerusakan: ['Lampu mati'] } });
  const s3 = await api('/spk', { method: 'POST', cookie: clientACookie, body: { daftarKerusakan: ['Spooring'] } });
  assert.equal(s1.status, 201);
  assert.equal(s2.status, 201);
  assert.equal(s3.status, 201);

  // Non-admin blocked (403)
  assert.equal((await api('/spk/bulk-transition', {
    method: 'POST',
    cookie: vendorIBMCookie,
    body: { ids: [s1.body.id], targetStatus: 'SPK_TERBIT', vendorId: vendorIBMId }
  })).status, 403);

  // Atomic rollback: s3 already has status PENGAJUAN with no vendorId -> calling without vendorId rolls back whole batch
  const issueS1 = await api(`/spk/${s1.body.id}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'SPK_TERBIT', vendorId: vendorIBMId }
  });
  assert.equal(issueS1.status, 200);

  const missingVendorBatch = await api('/spk/bulk-transition', {
    method: 'POST',
    cookie: adminCookie,
    body: { ids: [s1.body.id, s2.body.id, s3.body.id], targetStatus: 'DALAM_PERBAIKAN', catatan_admin: 'Batch gagal' }
  });
  assert.equal(missingVendorBatch.status, 400);
  // s1 must still be SPK_TERBIT (not partially changed!)
  assert.equal(spks.get(s1.body.id).status, 'SPK_TERBIT');
  assert.equal(spks.get(s2.body.id).status, 'PENGAJUAN');

  // Batch SPK_TERBIT preserving s1 (skipped since already SPK_TERBIT) + issuing s2 & s3 with sequential nomorSPK
  const bulkIssue = await api('/spk/bulk-transition', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      ids: [s1.body.id, s2.body.id, s3.body.id],
      targetStatus: 'SPK_TERBIT',
      vendorId: vendorIBMId,
      catatan_admin: 'Persetujuan batch mingguan'
    }
  });
  assert.equal(bulkIssue.status, 200);
  assert.equal(bulkIssue.body.updatedCount, 2);
  assert.equal(bulkIssue.body.skippedCount, 1);
  assert.notEqual(spks.get(s2.body.id).nomorSPK, spks.get(s3.body.id).nomorSPK);
  assert.equal(spks.get(s2.body.id).status, 'SPK_TERBIT');
  assert.equal(spks.get(s3.body.id).status, 'SPK_TERBIT');
  assert.equal(auditLogs.at(-1).aksi, 'BULK_TRANSITION_SPK');
  assert.equal(auditLogs.at(-1).detail_perubahan.updated_count, 2);
});

test('VENDOR can adjust Lembar 5 tabelPekerjaan with reason while keeping daftarKerusakan intact, and ADMIN monitors history', async () => {
  const c = await api('/spk', {
    method: 'POST',
    cookie: clientACookie,
    body: {
      daftarKerusakan: ['Ban 4 buah', 'Kampas rem'],
      tabelPekerjaan: [
        { jenisPekerjaan: 'Ban 4 buah', satuan: '', kuantitas: '' },
        { jenisPekerjaan: 'Kampas rem', satuan: '', kuantitas: '' }
      ]
    }
  });
  assert.equal(c.status, 201);
  const spkId = c.body.id;

  const issued = await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'SPK_TERBIT', vendorId: vendorIBMId }
  });
  assert.equal(issued.status, 200);

  // VENDOR requires alasan_perubahan
  assert.equal((await api(`/spk/${spkId}/tabel-pekerjaan`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: {
      tabelPekerjaan: [{ jenisPekerjaan: 'Ban Dunlop 195/65 R15', satuan: 'Buah', kuantitas: '2' }]
    }
  })).status, 400);

  // Competitor VENDOR and CLIENT blocked (403)
  assert.equal((await api(`/spk/${spkId}/tabel-pekerjaan`, {
    method: 'PATCH',
    cookie: vendorOtherCookie,
    body: {
      tabelPekerjaan: [{ jenisPekerjaan: 'Hack', satuan: 'Pcs', kuantitas: '1' }],
      alasan_perubahan: 'Intervensi'
    }
  })).status, 403);
  assert.equal((await api(`/spk/${spkId}/tabel-pekerjaan`, {
    method: 'PATCH',
    cookie: clientACookie,
    body: {
      tabelPekerjaan: [{ jenisPekerjaan: 'Hack', satuan: 'Pcs', kuantitas: '1' }],
      alasan_perubahan: 'Sopir coba edit'
    }
  })).status, 403);

  // Assigned VENDOR adjusts Tabel Pekerjaan with alasan_perubahan -> 200 + daftarKerusakan unchanged
  const vendorAdjust = await api(`/spk/${spkId}/tabel-pekerjaan`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: {
      tabelPekerjaan: [
        { jenisPekerjaan: 'Ban Dunlop 195/65 R15', satuan: 'Buah', kuantitas: '2' },
        { jenisPekerjaan: 'Kampas Rem Depan', satuan: 'Set', kuantitas: '1' },
        { jenisPekerjaan: 'Spooring & Balancing', satuan: 'Jasa', kuantitas: '1' }
      ],
      alasan_perubahan: 'Hasil cek lapangan: ban belakang masih layak, hanya ganti 2 ban depan + spooring'
    }
  });
  assert.equal(vendorAdjust.status, 200);
  assert.equal(vendorAdjust.body.tabelPekerjaan.length, 3);
  assert.equal(vendorAdjust.body.tabelPekerjaanType, 'Otomatis');
  assert.deepEqual(vendorAdjust.body.daftarKerusakan, ['Ban 4 buah', 'Kampas rem']);

  // ADMIN & owner CLIENT & assigned VENDOR can read before-vs-after history; competitor VENDOR gets 403
  const historyRes = await api(`/spk/${spkId}/pekerjaan-history`, { cookie: adminCookie });
  assert.equal(historyRes.status, 200);
  assert.equal(historyRes.body.length, 1);
  assert.equal(historyRes.body[0].sebelum.length, 2);
  assert.equal(historyRes.body[0].sesudah.length, 3);
  assert.equal(historyRes.body[0].actor_role, 'VENDOR');
  assert.equal((await api(`/spk/${spkId}/pekerjaan-history`, { cookie: vendorOtherCookie })).status, 403);

  // Vendor finishes repair -> once SELESAI, vendor cannot adjust tabel-pekerjaan anymore (400), ADMIN still can
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: { targetStatus: 'DALAM_PERBAIKAN' }
  })).status, 200);
  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: { targetStatus: 'SELESAI', rincian_biaya: [{ keterangan: 'Total', biaya: 2500000 }] }
  })).status, 200);

  assert.equal((await api(`/spk/${spkId}/tabel-pekerjaan`, {
    method: 'PATCH',
    cookie: vendorIBMCookie,
    body: {
      tabelPekerjaan: [{ jenisPekerjaan: 'Diubah setelah selesai', satuan: 'Set', kuantitas: '1' }],
      alasan_perubahan: 'Terlambat'
    }
  })).status, 400);

  const adminCorrection = await api(`/spk/${spkId}/tabel-pekerjaan`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      tabelPekerjaan: [
        { jenisPekerjaan: 'Ban Dunlop 195/65 R15', satuan: 'Buah', kuantitas: '2' },
        { jenisPekerjaan: 'Kampas Rem Depan Toyota', satuan: 'Set', kuantitas: '1' }
      ],
      alasan_perubahan: 'Penyesuaian akhir oleh Admin sesuai nota fisik'
    }
  });
  assert.equal(adminCorrection.status, 200);
  assert.equal((await api(`/spk/${spkId}/pekerjaan-history`, { cookie: adminCookie })).body.length, 2);

  // Upload nota susulan before archiving, then once ARSIP, locked for ADMIN too (403)
  assert.equal((await api(`/spk/${spkId}/nota`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { nota_url: 'https://img.test/nota-tabel-pekerjaan.pdf', nomor_nota: 'INV-TP-001', tanggal_nota: '2026-12-30' }
  })).status, 200);

  assert.equal((await api(`/spk/${spkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'ARSIP', konfirmasi_serah_terima: true }
  })).status, 200);

  assert.equal((await api(`/spk/${spkId}/tabel-pekerjaan`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { tabelPekerjaan: [{ jenisPekerjaan: 'Terkunci', satuan: 'Unit', kuantitas: '1' }] }
  })).status, 403);
});
