const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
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
let vendorCookie;
let spkStore;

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

  const vendorUser = {
    id: 'vendor-portal-1',
    nama_lengkap: 'Affan',
    email: 'aaajompa@gmail.com',
    role: 'VENDOR',
    status_akun: 'ACTIVE',
    bengkel_id: 'bengkel-ibm-1'
  };
  vendorCookie = `access_token=${signAccessToken(vendorUser)}`;

  const makeSpk = (overrides) => {
    const row = {
      vendorId: 'bengkel-ibm-1',
      vehicleId: 'veh-1',
      vehicle: { id: 'veh-1', nomor_polisi: 'DD 1746 XBB', merek_type: 'Toyota Innova', nama_sopir: 'Pak Budi' },
      vendor: { id: 'bengkel-ibm-1', nama_bengkel: 'PT Inovasi Benua Maritim' },
      daftarKerusakan: ['Ganti oli'],
      tanggalLaporan: '2026-12-30',
      tanggalPersetujuan: '2026-12-30',
      tanggalMasukBengkel: '2026-12-30',
      foto_hasil_perbaikan: null,
      nota_url: null,
      rincian_biaya: null,
      masaGaransi: '',
      ...overrides
    };
    row.update = async (values) => {
      Object.assign(row, values);
      return row;
    };
    row.reload = async () => row;
    row.toJSON = () => {
      const { update, reload, toJSON, ...plain } = row;
      return plain;
    };
    return row;
  };

  spkStore = new Map([
    ['spk-v-terbit', makeSpk({ id: 'spk-v-terbit', nomorSPK: '418/RT/P-Kend/2026', nomorUrut: 418, tahun: 2026, status: 'SPK_TERBIT' })],
    ['spk-v-proses', makeSpk({ id: 'spk-v-proses', nomorSPK: '417/RT/P-Kend/2026', nomorUrut: 417, tahun: 2026, status: 'DALAM_PERBAIKAN' })],
    ['spk-v-selesai', makeSpk({ id: 'spk-v-selesai', nomorSPK: '416/RT/P-Kend/2026', nomorUrut: 416, tahun: 2026, status: 'SELESAI' })],
    ['spk-v-pengajuan', makeSpk({ id: 'spk-v-pengajuan', nomorSPK: null, nomorUrut: null, tahun: 2026, status: 'PENGAJUAN' })]
  ]);

  mock.method(sequelize, 'transaction', async (callback) => {
    const tx = { commit: async () => {}, rollback: async () => {} };
    if (typeof callback === 'function') return callback(tx);
    return tx;
  });
  mock.method(models.User, 'findByPk', async (id) => (id === vendorUser.id ? vendorUser : null));
  mock.method(models.SPK, 'findByPk', async (id) => spkStore.get(id) || null);
  mock.method(models.SPK, 'findAll', async ({ where } = {}) => {
    const list = [];
    for (const s of spkStore.values()) {
      if (where?.vendorId !== undefined && s.vendorId !== where.vendorId) continue;
      if (where?.status && where.status[Op.notIn] && where.status[Op.notIn].includes(s.status)) continue;
      if (typeof where?.status === 'string' && s.status !== where.status) continue;
      list.push(s);
    }
    return list;
  });
  mock.method(models.AuditLog, 'create', async (entry) => entry);
});

test('VENDOR export respects ?status= filter, blocks PENGAJUAN/DITOLAK, and emits UTF-8 BOM CSV', async () => {
  // 1. Export JSON filtered by SELESAI returns only 1 SPK
  const selesaiJsonRes = await fetch(`${base}/spk/export/json?status=SELESAI`, {
    headers: { Cookie: vendorCookie }
  });
  assert.equal(selesaiJsonRes.status, 200);
  const selesaiRows = await selesaiJsonRes.json();
  assert.equal(selesaiRows.length, 1);
  assert.equal(selesaiRows[0].nomorSPK, '416/RT/P-Kend/2026');

  // 2. Requesting forbidden status PENGAJUAN returns 0 records (never leaks PENGAJUAN)
  const forbiddenJsonRes = await fetch(`${base}/spk/export/json?status=PENGAJUAN`, {
    headers: { Cookie: vendorCookie }
  });
  assert.equal(forbiddenJsonRes.status, 200);
  const forbiddenRows = await forbiddenJsonRes.json();
  assert.equal(forbiddenRows.length, 0);

  // 3. Export CSV starts with UTF-8 BOM (EF BB BF) and respects ?status=DALAM_PERBAIKAN
  const csvRes = await fetch(`${base}/spk/export/csv?status=DALAM_PERBAIKAN`, {
    headers: { Cookie: vendorCookie }
  });
  assert.equal(csvRes.status, 200);
  const csvBuf = Buffer.from(await csvRes.arrayBuffer());
  assert.deepEqual([...csvBuf.subarray(0, 3)], [0xEF, 0xBB, 0xBF]);
  const csvText = csvBuf.toString('utf8');
  assert.match(csvText, /417\/RT\/P-Kend\/2026/);
  assert.doesNotMatch(csvText, /418\/RT\/P-Kend\/2026/);
});

test('PATCH /spk/:id/transition validates VENDOR date, evidence URLs, and non-negative cost', async () => {
  // 1. Invalid tanggalMasukBengkel format on DALAM_PERBAIKAN -> 400
  const badDate = await fetch(`${base}/spk/spk-v-terbit/transition`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
    body: JSON.stringify({ targetStatus: 'DALAM_PERBAIKAN', tanggalMasukBengkel: '30/12/2026' })
  });
  assert.equal(badDate.status, 400);

  // 2. XSS URL on foto_hasil_perbaikan -> 400
  const badPhoto = await fetch(`${base}/spk/spk-v-proses/transition`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
    body: JSON.stringify({
      targetStatus: 'SELESAI',
      foto_hasil_perbaikan: 'javascript:alert(1)',
      rincian_biaya: [{ keterangan: 'Servis', biaya: 250000 }]
    })
  });
  assert.equal(badPhoto.status, 400);

  // 3. XSS URL on nota_url -> 400
  const badNota = await fetch(`${base}/spk/spk-v-proses/transition`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
    body: JSON.stringify({
      targetStatus: 'SELESAI',
      nota_url: 'javascript:alert(1)'
    })
  });
  assert.equal(badNota.status, 400);

  // 4. Negative cost on rincian_biaya -> 400
  const negCost = await fetch(`${base}/spk/spk-v-proses/transition`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
    body: JSON.stringify({
      targetStatus: 'SELESAI',
      rincian_biaya: [{ keterangan: 'Servis', biaya: -50000 }]
    })
  });
  assert.equal(negCost.status, 400);

  // 5. Valid SELESAI transition succeeds cleanly
  const okFinish = await fetch(`${base}/spk/spk-v-proses/transition`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
    body: JSON.stringify({
      targetStatus: 'SELESAI',
      foto_hasil_perbaikan: 'https://res.cloudinary.com/demo/image/upload/hasil.jpg',
      nota_url: 'https://res.cloudinary.com/demo/image/upload/nota.pdf',
      rincian_biaya: [{ keterangan: 'Ganti oli & filter', biaya: 450000 }],
      masaGaransi: '  3 Bulan  '
    })
  });
  assert.equal(okFinish.status, 200);
  const updated = spkStore.get('spk-v-proses');
  assert.equal(updated.status, 'SELESAI');
  assert.equal(updated.masaGaransi, '3 Bulan');
});
