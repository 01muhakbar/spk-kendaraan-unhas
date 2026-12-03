const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const express = require('express');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-rbac-jwt-secret-key-2026';

const models = require('../models');
const { signAccessToken } = require('../middleware/auth');

test('GET /api/v1/spk and SPK exports order PENGAJUAN (unnumbered) ahead of issued SPKs', async (t) => {
  const originals = {
    userFindByPk: models.User.findByPk,
    spkFindAll: models.SPK.findAll,
    auditCreate: models.AuditLog.create
  };

  t.after(() => {
    models.User.findByPk = originals.userFindByPk;
    models.SPK.findAll = originals.spkFindAll;
    models.AuditLog.create = originals.auditCreate;
  });

  models.User.findByPk = async (id) => ({
    id,
    role: 'ADMIN',
    is_active: true,
    email: 'admin@unhas.ac.id'
  });
  models.AuditLog.create = async (entry) => entry;

  const capturedOrders = [];
  models.SPK.findAll = async (options = {}) => {
    capturedOrders.push(options.order || []);
    return [];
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

  for (const endpoint of ['/', '/export/csv', '/export/json']) {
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
