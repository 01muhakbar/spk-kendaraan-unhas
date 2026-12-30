const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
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
let clientCookie;
let unlinkedClientCookie;
let storedSpk;
let createdSpks;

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

  const clientUser = {
    id: 'client-portal-1',
    nama_lengkap: 'Muh Hakim Al Banjari',
    email: 'hakim@unhas.ac.id',
    role: 'CLIENT',
    status_akun: 'ACTIVE',
    kendaraan_id: 'veh-hakim-1'
  };
  const unlinkedClientUser = {
    id: 'client-unlinked-1',
    nama_lengkap: 'Sopir Belum Terikat',
    email: 'unlinked@unhas.ac.id',
    role: 'CLIENT',
    status_akun: 'ACTIVE',
    kendaraan_id: null
  };
  clientCookie = `access_token=${signAccessToken(clientUser)}`;
  unlinkedClientCookie = `access_token=${signAccessToken(unlinkedClientUser)}`;

  storedSpk = {
    id: 'spk-client-pengajuan-1',
    nomorSPK: null,
    status: 'PENGAJUAN',
    vehicleId: 'veh-hakim-1',
    vendorId: null,
    tanggalLaporan: '2026-12-28',
    tahun: 2026,
    daftarKerusakan: ['Rem berbunyi'],
    foto_kondisi_awal: null,
    foto_hasil_perbaikan: null,
    nota_url: null,
    rincian_biaya: null,
    masaGaransi: null,
    tanggalPersetujuan: null,
    tanggalMasukBengkel: null,
    created_by: clientUser.id,
    async update(values) {
      Object.assign(storedSpk, values);
      return storedSpk;
    },
    async reload() {
      return storedSpk;
    },
    toJSON() {
      const { update, reload, toJSON, ...plain } = storedSpk;
      return plain;
    }
  };

  mock.method(sequelize, 'transaction', async (callback) => {
    const tx = { commit: async () => {}, rollback: async () => {} };
    if (typeof callback === 'function') return callback(tx);
    return tx;
  });
  mock.method(models.User, 'findByPk', async (id) => {
    if (id === clientUser.id) return clientUser;
    if (id === unlinkedClientUser.id) return unlinkedClientUser;
    return null;
  });
  mock.method(models.Vehicle, 'findAll', async () => [
    { id: 'veh-hakim-1', nomor_polisi: 'DD 1890 MM', merek_type: 'TOYOTA/ KIJANG' },
    { id: 'veh-rektor-1', nomor_polisi: 'DD 1 UH', merek_type: 'TOYOTA ALPHARD' }
  ]);
  mock.method(models.Vehicle, 'findByPk', async (id) => (
    id === 'veh-hakim-1'
      ? { id: 'veh-hakim-1', nomor_polisi: 'DD 1890 MM', merek_type: 'TOYOTA/ KIJANG', nama_sopir: 'Hakim / Rumah Tangga' }
      : null
  ));
  mock.method(models.SPK, 'create', async (payload) => {
    const row = { id: 'spk-created-client-1', ...payload };
    createdSpks.push(row);
    return row;
  });
  mock.method(models.SPK, 'findByPk', async (id) => (id === storedSpk.id ? storedSpk : null));
  mock.method(models.AuditLog, 'create', async (entry) => entry);
});

test('PUT /spk/:id blocks CLIENT vehicleId switch, strips vendor-only fields, and sanitizes damage/photo/date', async () => {
  // 1. Block changing vehicleId to another vehicle
  const switchVeh = await fetch(`${base}/spk/${storedSpk.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: clientCookie },
    body: JSON.stringify({
      vehicleId: 'veh-other-999',
      daftarKerusakan: ['Ganti oli']
    })
  });
  assert.equal(switchVeh.status, 403);
  assert.equal(storedSpk.vehicleId, 'veh-hakim-1');

  // 2. Reject empty daftarKerusakan
  const emptyDamage = await fetch(`${base}/spk/${storedSpk.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: clientCookie },
    body: JSON.stringify({
      daftarKerusakan: ['   ', '']
    })
  });
  assert.equal(emptyDamage.status, 400);

  // 3. Reject XSS photo URL
  const badPhoto = await fetch(`${base}/spk/${storedSpk.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: clientCookie },
    body: JSON.stringify({
      foto_kondisi_awal: 'javascript:alert(1)'
    })
  });
  assert.equal(badPhoto.status, 400);

  // 4. Valid update strips blank damage rows, syncs tahun, and ignores restricted vendor/admin fields
  const validRes = await fetch(`${base}/spk/${storedSpk.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: clientCookie },
    body: JSON.stringify({
      vehicleId: 'veh-hakim-1',
      tanggalLaporan: '2027-01-05',
      daftarKerusakan: ['  Ganti kampas rem  ', '  '],
      foto_kondisi_awal: 'https://res.cloudinary.com/demo/image/upload/awal.jpg',
      vendorId: 'vendor-spoof-1',
      tanggalPersetujuan: '2027-01-05',
      tanggalMasukBengkel: '2027-01-05',
      masaGaransi: '10 Tahun',
      foto_hasil_perbaikan: 'https://evil.example/hasil.jpg',
      nota_url: 'https://evil.example/nota.pdf',
      rincian_biaya: [{ keterangan: 'Palsu', biaya: 99999999 }]
    })
  });
  assert.equal(validRes.status, 200);
  assert.deepEqual(storedSpk.daftarKerusakan, ['Ganti kampas rem']);
  assert.equal(storedSpk.tahun, 2027);
  assert.equal(storedSpk.foto_kondisi_awal, 'https://res.cloudinary.com/demo/image/upload/awal.jpg');
  assert.equal(storedSpk.vendorId, null);
  assert.equal(storedSpk.tanggalPersetujuan, null);
  assert.equal(storedSpk.tanggalMasukBengkel, null);
  assert.equal(storedSpk.masaGaransi, null);
  assert.equal(storedSpk.foto_hasil_perbaikan, null);
  assert.equal(storedSpk.nota_url, null);
  assert.equal(storedSpk.rincian_biaya, null);
});

test('Unlinked CLIENT cannot list vehicles or create SPK, while linked CLIENT auto-populates Lembar 3 & 5', async () => {
  // 1. Unlinked CLIENT gets empty vehicle list (never leaks other vehicles)
  const vehRes = await fetch(`${base}/vehicles`, {
    headers: { Cookie: unlinkedClientCookie }
  });
  assert.equal(vehRes.status, 200);
  const vehList = await vehRes.json();
  assert.deepEqual(vehList, []);

  // 2. Unlinked CLIENT cannot submit SPK even if passing another vehicleId
  const blockedPost = await fetch(`${base}/spk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: unlinkedClientCookie },
    body: JSON.stringify({
      vehicleId: 'veh-hakim-1',
      tanggalLaporan: '2026-12-30',
      daftarKerusakan: ['Ganti oli mesin']
    })
  });
  assert.equal(blockedPost.status, 403);

  // 3. Linked CLIENT submitting only daftarKerusakan auto-populates tabelPengecekan & tabelPekerjaan
  const okPost = await fetch(`${base}/spk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: clientCookie },
    body: JSON.stringify({
      vehicleId: 'veh-hakim-1',
      tanggalLaporan: '2026-12-30',
      daftarKerusakan: ['  Kanvas rem bunyi ', 'AC kurang dingin']
    })
  });
  assert.equal(okPost.status, 201);
  const created = createdSpks.at(-1);
  assert.deepEqual(created.daftarKerusakan, ['Kanvas rem bunyi', 'AC kurang dingin']);
  assert.deepEqual(created.tabelPengecekan, [
    { komponenRusak: 'Kanvas rem bunyi', rekomendasi: '', keterangan: '' },
    { komponenRusak: 'AC kurang dingin', rekomendasi: '', keterangan: '' }
  ]);
  assert.deepEqual(created.tabelPekerjaan, [
    { jenisPekerjaan: 'Kanvas rem bunyi', satuan: '', kuantitas: '' },
    { jenisPekerjaan: 'AC kurang dingin', satuan: '', kuantitas: '' }
  ]);
});
