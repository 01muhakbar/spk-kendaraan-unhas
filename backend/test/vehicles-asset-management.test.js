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
let vehiclesStore;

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
  vehiclesStore = new Map();

  const adminUser = {
    id: 'adm-asset-1',
    nama_lengkap: 'Admin Aset',
    email: 'admin@unhas.ac.id',
    role: 'ADMIN',
    status_akun: 'ACTIVE'
  };
  adminCookie = `access_token=${signAccessToken(adminUser)}`;

  mock.method(sequelize, 'transaction', async (cb) => {
    const tx = { commit: async () => {}, rollback: async () => {} };
    return typeof cb === 'function' ? cb(tx) : tx;
  });

  mock.method(models.User, 'findByPk', async (id) => (id === adminUser.id ? adminUser : null));
  mock.method(models.AuditLog, 'create', async (entry) => entry);

  mock.method(models.Vehicle, 'findAll', async () => [...vehiclesStore.values()]);
  mock.method(models.Vehicle, 'findByPk', async (id) => {
    const v = vehiclesStore.get(id);
    if (!v) return null;
    return {
      ...v,
      async update(values) {
        Object.assign(v, values);
        vehiclesStore.set(id, v);
        return v;
      }
    };
  });
  mock.method(models.Vehicle, 'create', async (payload) => {
    const row = { id: randomUUID(), ...payload };
    vehiclesStore.set(row.id, row);
    return row;
  });
  mock.method(models.Vehicle, 'bulkCreate', async (rows) => {
    const created = [];
    for (const payload of rows) {
      const row = { id: randomUUID(), ...payload };
      vehiclesStore.set(row.id, row);
      created.push(row);
    }
    return created;
  });
});

test('POST /vehicles persists BMN asset fields, computes status_legalitas from STNK dates, and validates constraints', async () => {
  // Invalid tahun_pembuatan -> 400
  const badYear = await fetch(`${base}/vehicles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      nomor_polisi: 'DD 1010 UH',
      merek_type: 'Toyota Innova',
      jenis_kendaraan: 'Mobil Penumpang',
      tahun_pembuatan: 1890
    })
  });
  assert.equal(badYear.status, 400);

  // Invalid jenis_bbm -> 400
  const badBbm = await fetch(`${base}/vehicles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      nomor_polisi: 'DD 1010 UH',
      merek_type: 'Toyota Innova',
      jenis_kendaraan: 'Mobil Penumpang',
      jenis_bbm: 'BATU_BARA'
    })
  });
  assert.equal(badBbm.status, 400);

  // Create valid vehicle with past tax due date -> status_legalitas auto-computed EXPIRED
  const createRes = await fetch(`${base}/vehicles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      nomor_polisi: 'dd 1010  uh',
      merek_type: 'Toyota Innova Zenix',
      jenis_kendaraan: 'Mobil Penumpang',
      model: 'Minibus',
      tahun_pembuatan: 2023,
      jenis_bbm: 'HYBRID',
      kode_aset: 'bmn-uh-2023-01',
      unit_kerja: 'Fakultas Teknik',
      nama_sopir: 'Pak Arman',
      status_operasional: 'AKTIF',
      isi_silinder: 1987,
      tgl_jatuh_tempo_pajak: '2025-01-10',
      tgl_jatuh_tempo_stnk: '2028-01-10'
    })
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.nomor_polisi, 'DD 1010 UH');
  assert.equal(created.kode_aset, 'BMN-UH-2023-01');
  assert.equal(created.unit_kerja, 'Fakultas Teknik');
  assert.equal(created.tahun_pembuatan, 2023);
  assert.equal(created.jenis_bbm, 'HYBRID');
  assert.equal(created.status_operasional, 'AKTIF');
  assert.equal(created.status_legalitas, 'EXPIRED');

  // Duplicate kode_aset -> 409 Conflict
  const dupKode = await fetch(`${base}/vehicles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      nomor_polisi: 'DD 2020 UH',
      merek_type: 'Honda HR-V',
      jenis_kendaraan: 'Mobil Penumpang',
      kode_aset: 'BMN-UH-2023-01'
    })
  });
  assert.equal(dupKode.status, 409);
});

test('GET /vehicles?operationalOnly=true filters out non-operational units and POST /spk blocks them', async () => {
  const activeRes = await fetch(`${base}/vehicles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      nomor_polisi: 'DD 3001 UH',
      merek_type: 'Toyota Avanza',
      jenis_kendaraan: 'Mobil Penumpang',
      status_operasional: 'AKTIF'
    })
  });
  const activeVeh = await activeRes.json();

  const brokenRes = await fetch(`${base}/vehicles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      nomor_polisi: 'DD 3002 UH',
      merek_type: 'Isuzu Panther',
      jenis_kendaraan: 'Mobil Penumpang',
      status_operasional: 'RUSAK_BERAT'
    })
  });
  const brokenVeh = await brokenRes.json();

  // operationalOnly=true only returns activeVeh
  const opListRes = await fetch(`${base}/vehicles?operationalOnly=true`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(opListRes.status, 200);
  const opList = await opListRes.json();
  assert.equal(opList.length, 1);
  assert.equal(opList[0].id, activeVeh.id);

  // POST /spk rejects brokenVeh with 400
  const blockedSpk = await fetch(`${base}/spk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      vehicleId: brokenVeh.id,
      tanggalLaporan: '2026-12-30',
      daftarKerusakan: ['Mesin mati total']
    })
  });
  assert.equal(blockedSpk.status, 400);
  const blockedBody = await blockedSpk.json();
  assert.match(blockedBody.error, /Rusak Berat/i);
});
