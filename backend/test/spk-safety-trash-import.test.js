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
let adminCookie;
let clientCookie;
let spks;
let auditLogs;

const wrapSpk = (raw) => {
  const row = { ...raw };
  return Object.assign(row, {
    async destroy() {
      row.deletedAt = new Date().toISOString();
      spks.set(row.id, row);
    },
    async restore() {
      row.deletedAt = null;
      spks.set(row.id, row);
    },
    async reload() {
      return spks.get(row.id) || row;
    }
  });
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
  spks = new Map();
  auditLogs = [];

  const adminUser = { id: randomUUID(), nama_lengkap: 'Admin Rektorat', role: 'ADMIN', status_akun: 'ACTIVE' };
  const clientUser = { id: randomUUID(), nama_lengkap: 'Sopir Uji', role: 'CLIENT', status_akun: 'ACTIVE' };
  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  clientCookie = `access_token=${signAccessToken(clientUser)}`;

  const existingId = randomUUID();
  spks.set(existingId, {
    id: existingId,
    nomorSPK: '417/RT/P-Kend/2026',
    nomorUrut: 417,
    tahun: 2026,
    tanggalLaporan: '2026-12-30',
    status: 'SPK_TERBIT',
    daftarKerusakan: ['Data Lama Asli'],
    vehicleId: 'veh-1',
    vendorId: 'ven-1',
    vehicle: { id: 'veh-1', nomor_polisi: 'DD 1750 KQ', merek_type: 'Toyota Innova' },
    vendor: { id: 'ven-1', nama_bengkel: 'PT Inovasi Benua Maritim' },
    deletedAt: null
  });

  mock.method(sequelize, 'transaction', async (cb) => {
    const tx = { id: 'tx-safety', commit: async () => {}, rollback: async () => {} };
    return typeof cb === 'function' ? cb(tx) : tx;
  });
  mock.method(models.User, 'findByPk', async (id) => {
    if (id === adminUser.id) return adminUser;
    if (id === clientUser.id) return clientUser;
    return null;
  });
  mock.method(models.Vehicle, 'findOne', async () => ({ id: 'veh-1', nomor_polisi: 'DD 1750 KQ', merek_type: 'Toyota Innova' }));
  mock.method(models.VendorMaster, 'findOne', async () => ({ id: 'ven-1', nama_bengkel: 'PT Inovasi Benua Maritim' }));
  mock.method(models.AuditLog, 'create', async (entry) => {
    auditLogs.push(entry);
    return entry;
  });

  mock.method(models.SPK, 'findAll', async (options = {}) => {
    const all = [...spks.values()];
    if (options.paranoid === false && options.where?.deletedAt) {
      return all.filter((s) => Boolean(s.deletedAt));
    }
    if (options.paranoid === false) {
      return all;
    }
    return all.filter((s) => !s.deletedAt);
  });

  mock.method(models.SPK, 'findByPk', async (id, options = {}) => {
    const s = spks.get(id);
    if (!s) return null;
    if (options.paranoid !== false && s.deletedAt) return null;
    return wrapSpk(s);
  });

  mock.method(models.SPK, 'bulkCreate', async (rows) => {
    for (const r of rows) {
      const id = randomUUID();
      spks.set(id, { id, ...r, deletedAt: null });
    }
    return rows;
  });
});

test('POST /spk/import skips duplicate Nomor_SPK so existing Riwayat SPK records are never overwritten', async () => {
  const res = await fetch(`${base}/spk/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify([
      {
        'Nomor SPK': '417/RT/P-Kend/2026',
        'Tanggal Laporan': '2026-01-01',
        'No. Polisi': 'DD 1750 KQ',
        'Bengkel': 'PT Inovasi Benua Maritim',
        'Daftar Kerusakan': 'Upaya Timpa Data Lama'
      },
      {
        'Nomor SPK': '418/RT/P-Kend/2026',
        'Tanggal Laporan': '2026-12-30',
        'No. Polisi': 'DD 1750 KQ',
        'Bengkel': 'PT Inovasi Benua Maritim',
        'Daftar Kerusakan': 'Ganti Oli Mesin'
      }
    ])
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.importedCount, 1);
  assert.equal(body.duplicateCount, 1);

  const original = [...spks.values()].find((s) => s.nomorSPK === '417/RT/P-Kend/2026');
  assert.deepEqual(original.daftarKerusakan, ['Data Lama Asli']);
  assert.equal(original.tanggalLaporan, '2026-12-30');

  const inserted = [...spks.values()].find((s) => s.nomorSPK === '418/RT/P-Kend/2026');
  assert.ok(inserted);
  assert.equal(inserted.nomorUrut, 418);
});

test('Soft-deleted SPK appears in /spk/trash, can be restored by ADMIN, and GET /force-cleanup/now is blocked', async () => {
  const target = [...spks.values()][0];

  // Non-admin blocked from trash and restore
  const clientTrash = await fetch(`${base}/spk/trash`, { headers: { Cookie: clientCookie } });
  assert.equal(clientTrash.status, 403);

  // Soft delete by ADMIN
  const delRes = await fetch(`${base}/spk/${target.id}`, {
    method: 'DELETE',
    headers: { Cookie: adminCookie }
  });
  assert.equal(delRes.status, 204);

  // Appears in trash
  const trashRes = await fetch(`${base}/spk/trash`, { headers: { Cookie: adminCookie } });
  assert.equal(trashRes.status, 200);
  const trashList = await trashRes.json();
  assert.equal(trashList.length, 1);
  assert.equal(trashList[0].id, target.id);

  // GET /force-cleanup/now is safely disabled (405)
  const cleanupRes = await fetch(`${base}/spk/force-cleanup/now`, { headers: { Cookie: adminCookie } });
  assert.equal(cleanupRes.status, 405);

  // Restore by ADMIN
  const restoreRes = await fetch(`${base}/spk/${target.id}/restore`, {
    method: 'POST',
    headers: { Cookie: adminCookie }
  });
  assert.equal(restoreRes.status, 200);
  const restored = await restoreRes.json();
  assert.equal(restored.id, target.id);
  assert.equal(restored.deletedAt, null);
  assert.ok(auditLogs.some((l) => l.aksi === 'RESTORE_SPK' && l.entitas_id === target.id));

  // Trash is empty again
  const trashAfter = await (await fetch(`${base}/spk/trash`, { headers: { Cookie: adminCookie } })).json();
  assert.equal(trashAfter.length, 0);
});
