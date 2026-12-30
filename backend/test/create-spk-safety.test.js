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
const app = require('../index');

let server;
let base;
let adminCookie;
let createdSpks;
let auditLogs;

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
  createdSpks = [];
  auditLogs = [];

  const adminUser = {
    id: 'adm-create-1',
    nama_lengkap: 'Admin Rektorat',
    email: 'admin@unhas.ac.id',
    role: 'ADMIN',
    status_akun: 'ACTIVE'
  };
  adminCookie = `access_token=${signAccessToken(adminUser)}`;

  mock.method(sequelize, 'transaction', async () => ({
    commit: async () => {},
    rollback: async () => {}
  }));
  mock.method(models.User, 'findByPk', async (id) => (id === adminUser.id ? adminUser : null));
  mock.method(models.Vehicle, 'findByPk', async (id) => (
    id === 'veh-create-1'
      ? { id: 'veh-create-1', nomor_polisi: 'DD 1750 KQ', merek_type: 'Toyota Innova', nama_sopir: 'Ketua LPPM' }
      : null
  ));
  mock.method(models.SPK, 'create', async (payload) => {
    const row = { id: randomUUID(), ...payload };
    createdSpks.push(row);
    return row;
  });
  mock.method(models.AuditLog, 'create', async (entry) => {
    auditLogs.push(entry);
    return entry;
  });
});

test('POST /spk strips empty rows, validates date/photo/enums, syncs tahun from tanggalLaporan, and logs nomor_polisi', async () => {
  // Reject invalid photo URL (XSS)
  const badPhoto = await fetch(`${base}/spk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      vehicleId: 'veh-create-1',
      tanggalLaporan: '2026-12-30',
      daftarKerusakan: ['Rem berbunyi'],
      foto_kondisi_awal: 'javascript:alert(1)'
    })
  });
  assert.equal(badPhoto.status, 400);

  // Reject invalid date format
  const badDate = await fetch(`${base}/spk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      vehicleId: 'veh-create-1',
      tanggalLaporan: '30/12/2026',
      daftarKerusakan: ['Rem berbunyi']
    })
  });
  assert.equal(badDate.status, 400);

  // Valid request with empty blank rows stripped cleanly
  const okRes = await fetch(`${base}/spk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      vehicleId: 'veh-create-1',
      tanggalLaporan: '2025-11-15',
      daftarKerusakan: ['  Ganti kanvas rem  ', '   '],
      tabelPengecekan: [
        { komponenRusak: '  Kanvas rem depan ', rekomendasi: 'Penggantian', keterangan: '' },
        { komponenRusak: '', rekomendasi: '', keterangan: '' }
      ],
      tabelPekerjaan: [
        { jenisPekerjaan: '', satuan: '', kuantitas: '' }
      ],
      foto_kondisi_awal: 'https://res.cloudinary.com/demo/image/upload/sample.jpg'
    })
  });
  assert.equal(okRes.status, 201);
  const saved = createdSpks.at(-1);
  assert.deepEqual(saved.daftarKerusakan, ['Ganti kanvas rem']);
  assert.equal(saved.tabelPengecekan.length, 1);
  assert.equal(saved.tabelPengecekan[0].komponenRusak, 'Kanvas rem depan');
  assert.equal(saved.tabelPekerjaan.length, 0);
  assert.equal(saved.tahun, 2025);

  const audit = auditLogs.at(-1);
  assert.equal(audit.aksi, 'CREATE_SPK');
  assert.equal(audit.detail_perubahan.nomor_polisi, 'DD 1750 KQ');
  assert.equal(audit.detail_perubahan.jumlah_kerusakan, 1);
});
