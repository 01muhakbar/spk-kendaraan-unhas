const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const express = require('express');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-rbac-jwt-secret-key-2026';

const models = require('../models');
const sequelize = require('../config/database');
const { signAccessToken } = require('../middleware/auth');
const { parseNomorSpkParts, sortSpkRecords } = require('../utils/spkOrder');

test('parseNomorSpkParts and sortSpkRecords sort by PENGAJUAN first, Year DESC, then numeric No. SPK DESC', async () => {
  assert.deepEqual(parseNomorSpkParts({ nomorSPK: '266/RT/P-Kend/2026', tahun: 2027, nomorUrut: 999 }), {
    tahun: 2026,
    nomorUrut: 266
  });
  assert.deepEqual(parseNomorSpkParts({ nomorSPK: '1000/RT/P-Kend/2025' }), {
    tahun: 2025,
    nomorUrut: 1000
  });

  const unsorted = [
    { id: '2025-1000', nomorSPK: '1000/RT/P-Kend/2025', tahun: 2025, nomorUrut: 1000, status: 'ARSIP', tanggalLaporan: '2025-12-30' },
    { id: '2026-266', nomorSPK: '266/RT/P-Kend/2026', tahun: 2027, nomorUrut: 999, status: 'SPK_TERBIT', tanggalLaporan: '2026-09-10' },
    { id: '2026-386', nomorSPK: '386/RT/P-Kend/2026', tahun: 2026, nomorUrut: 386, status: 'SPK_TERBIT', tanggalLaporan: '2026-11-30' },
    { id: '2026-388', nomorSPK: '388/RT/P-Kend/2026', tahun: 2026, nomorUrut: 388, status: 'SPK_TERBIT', tanggalLaporan: '2026-12-03' },
    { id: '2026-387', nomorSPK: '387/RT/P-Kend/2026', tahun: 2026, nomorUrut: 387, status: 'SPK_TERBIT', tanggalLaporan: '2026-11-30' },
    { id: 'pengajuan-new', nomorSPK: null, tahun: 2026, nomorUrut: null, status: 'PENGAJUAN', tanggalLaporan: '2026-12-03', createdAt: '2026-12-03T10:00:00Z' }
  ];

  const sortedDesc = sortSpkRecords(unsorted, 'nomor_desc');
  assert.deepEqual(
    sortedDesc.map((s) => s.id),
    ['pengajuan-new', '2026-388', '2026-387', '2026-386', '2026-266', '2025-1000']
  );

  // Verify frontend ESM utility matches exact sorting rules across all modes
  const { sortSpks } = await import('../../frontend/src/utils/spkSort.js');
  assert.deepEqual(
    sortSpks(unsorted, 'nomor_desc').map((s) => s.id),
    ['pengajuan-new', '2026-388', '2026-387', '2026-386', '2026-266', '2025-1000']
  );
  assert.deepEqual(
    sortSpks(unsorted, 'nomor_asc').map((s) => s.id),
    ['2025-1000', '2026-266', '2026-386', '2026-387', '2026-388', 'pengajuan-new']
  );
});

test('GET /api/v1/spk, exports, and POST /spk/import enforce deterministic SPK number & year ordering', async (t) => {
  const originals = {
    userFindByPk: models.User.findByPk,
    spkFindAll: models.SPK.findAll,
    spkBulkCreate: models.SPK.bulkCreate,
    vehicleFindOne: models.Vehicle.findOne,
    vendorFindOne: models.VendorMaster.findOne,
    auditCreate: models.AuditLog.create,
    transaction: sequelize.transaction
  };

  t.after(() => {
    models.User.findByPk = originals.userFindByPk;
    models.SPK.findAll = originals.spkFindAll;
    models.SPK.bulkCreate = originals.spkBulkCreate;
    models.Vehicle.findOne = originals.vehicleFindOne;
    models.VendorMaster.findOne = originals.vendorFindOne;
    models.AuditLog.create = originals.auditCreate;
    sequelize.transaction = originals.transaction;
  });

  models.User.findByPk = async (id) => ({
    id,
    role: 'ADMIN',
    is_active: true,
    email: 'admin@unhas.ac.id',
    nama_lengkap: 'Admin Rektorat'
  });
  models.AuditLog.create = async (entry) => entry;
  sequelize.transaction = async () => ({ commit: async () => {}, rollback: async () => {} });
  models.Vehicle.findOne = async () => ({ id: 'veh-1', nomor_polisi: 'DD 1926 XAN' });
  models.VendorMaster.findOne = async () => ({ id: 'ven-1', nama_bengkel: 'PT Inovasi Benua Maritim' });

  const importedRows = [];
  models.SPK.bulkCreate = async (rows) => {
    importedRows.push(...rows);
    return rows;
  };

  const capturedOrders = [];
  models.SPK.findAll = async (options = {}) => {
    if (options.paranoid === false) {
      return [];
    }
    capturedOrders.push(options.order || []);
    return [
      { id: 'r-266', nomorSPK: '266/RT/P-Kend/2026', tahun: 2027, nomorUrut: 999, status: 'SPK_TERBIT', tanggalLaporan: '2026-09-10' },
      { id: 'r-387', nomorSPK: '387/RT/P-Kend/2026', tahun: 2026, nomorUrut: 387, status: 'SPK_TERBIT', tanggalLaporan: '2026-11-30' },
      { id: 'r-388', nomorSPK: '388/RT/P-Kend/2026', tahun: 2026, nomorUrut: 388, status: 'SPK_TERBIT', tanggalLaporan: '2026-12-03' }
    ];
  };

  const spkRouter = require('../routes/v1/spk');
  const app = express();
  app.use(express.json());
  app.use('/api/v1/spk', spkRouter);

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1/spk`;
  const adminToken = signAccessToken({ id: 'admin-1', role: 'ADMIN' });

  const listRes = await fetch(`${baseUrl}/`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(listRes.status, 200);
  const listData = await listRes.json();
  assert.deepEqual(listData.map((r) => r.nomorSPK), [
    '388/RT/P-Kend/2026',
    '387/RT/P-Kend/2026',
    '266/RT/P-Kend/2026'
  ]);

  for (const endpoint of ['/export/csv', '/export/json']) {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(res.status, 200);
  }

  assert.equal(capturedOrders.length, 3);
  for (const order of capturedOrders) {
    assert.ok(Array.isArray(order) && order.length === 4);
    assert.match(String(order[0][0].val), /CASE WHEN status = 'PENGAJUAN' THEN 0 ELSE 1 END/i);
    assert.equal(order[0][1], 'ASC');
    assert.deepEqual(order.slice(1), [
      ['tahun', 'DESC'],
      ['nomorUrut', 'DESC'],
      ['createdAt', 'DESC']
    ]);
  }

  const importRes = await fetch(`${baseUrl}/import`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify([
      {
        Nomor_SPK: '266/RT/P-Kend/2026',
        Tanggal_Laporan: '2026-09-10',
        Nomor_Polisi: 'DD 1926 XAN',
        Nama_Bengkel: 'PT Inovasi Benua Maritim'
      }
    ])
  });
  assert.equal(importRes.status, 200);
  assert.equal(importedRows[0].nomorUrut, 266);
  assert.equal(importedRows[0].tahun, 2026);
});

test('SQL ordering places newly submitted PENGAJUAN (nomorUrut NULL) at the top of Riwayat SPK', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE spks (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      tahun INTEGER NOT NULL,
      nomorUrut INTEGER NULL,
      createdAt TEXT NOT NULL
    );
  `);

  const insert = db.prepare(
    'INSERT INTO spks (id, status, tahun, nomorUrut, createdAt) VALUES (?, ?, ?, ?, ?)'
  );
  insert.run('issued-2025', 'SELESAI', 2025, 450, '2025-12-20T08:00:00Z');
  insert.run('issued-2026-001', 'SPK_TERBIT', 2026, 1, '2026-01-05T08:00:00Z');
  insert.run('issued-2026-387', 'SPK_TERBIT', 2026, 387, '2026-12-01T08:00:00Z');
  insert.run('rejected-2026', 'DITOLAK', 2026, null, '2026-12-02T09:00:00Z');
  insert.run('pengajuan-older', 'PENGAJUAN', 2026, null, '2026-12-03T09:00:00Z');
  insert.run('pengajuan-newest', 'PENGAJUAN', 2026, null, '2026-12-03T09:45:00Z');

  const rows = db.prepare(`
    SELECT id, status, tahun, nomorUrut
    FROM spks
    ORDER BY
      CASE WHEN status = 'PENGAJUAN' THEN 0 ELSE 1 END ASC,
      tahun DESC,
      nomorUrut DESC,
      createdAt DESC
  `).all();

  assert.deepEqual(
    rows.map((r) => r.id),
    [
      'pengajuan-newest',
      'pengajuan-older',
      'issued-2026-387',
      'issued-2026-001',
      'rejected-2026',
      'issued-2025'
    ]
  );
});
