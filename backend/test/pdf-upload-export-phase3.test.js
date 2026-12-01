const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { Writable } = require('node:stream');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { Sequelize, Op } = require('sequelize');

const sequelize = new Sequelize('test', 'test', 'test', { dialect: 'mysql', logging: false });
const databasePath = require.resolve('../config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: sequelize };

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'test-rbac-jwt-secret-key-2026';

const models = require('../models');
const cloudinary = require('cloudinary').v2;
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
let adminCookie, clientACookie, vendorIBMCookie;
let vehAId, vehBId, vendorIBMId, vendorOtherId;
let spkPengajuanAId, spkTerbitAId, spkTerbitBId, spkOtherVendorId;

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
  vehicles.set(vehAId, { id: vehAId, nomor_polisi: 'DD 1111 AA', merek_type: 'Toyota Innova', jenis_kendaraan: 'Minibus', nama_sopir: 'Budi' });
  vehicles.set(vehBId, { id: vehBId, nomor_polisi: 'DD 2222 BB', merek_type: 'Honda CR-V', jenis_kendaraan: 'SUV', nama_sopir: 'Andi' });

  vendorIBMId = randomUUID();
  vendorOtherId = randomUUID();
  vendors.set(vendorIBMId, { id: vendorIBMId, nama_bengkel: 'PT Inovasi Benua Maritim', alamat_kontak: 'Jl. Pettarani Makassar' });
  vendors.set(vendorOtherId, { id: vendorOtherId, nama_bengkel: 'Bengkel Lain', alamat_kontak: 'Makassar' });

  adminUser = { id: randomUUID(), nama_lengkap: 'Admin', email: 'admin@unhas.ac.id', role: 'ADMIN', status_akun: 'ACTIVE' };
  clientA = { id: randomUUID(), nama_lengkap: 'Sopir A', email: 'a@unhas.ac.id', role: 'CLIENT', status_akun: 'ACTIVE', kendaraan_id: vehAId };
  clientB = { id: randomUUID(), nama_lengkap: 'Sopir B', email: 'b@unhas.ac.id', role: 'CLIENT', status_akun: 'ACTIVE', kendaraan_id: vehBId };
  vendorIBM = { id: randomUUID(), nama_lengkap: 'Vendor IBM', email: 'ibm@vendor.id', role: 'VENDOR', status_akun: 'ACTIVE', bengkel_id: vendorIBMId };
  vendorOther = { id: randomUUID(), nama_lengkap: 'Vendor Other', email: 'other@vendor.id', role: 'VENDOR', status_akun: 'ACTIVE', bengkel_id: vendorOtherId };

  for (const u of [adminUser, clientA, clientB, vendorIBM, vendorOther]) {
    users.set(u.id, u);
  }

  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  clientACookie = `access_token=${signAccessToken(clientA)}`;
  vendorIBMCookie = `access_token=${signAccessToken(vendorIBM)}`;

  spkPengajuanAId = randomUUID();
  spkTerbitAId = randomUUID();
  spkTerbitBId = randomUUID();
  spkOtherVendorId = randomUUID();

  spks.set(spkPengajuanAId, {
    id: spkPengajuanAId,
    status: 'PENGAJUAN',
    created_by: clientA.id,
    vehicleId: vehAId,
    vendorId: null,
    nomorSPK: null,
    tanggalLaporan: '2026-11-18',
    daftarKerusakan: ['=SUM(A1:A2) Ganti Oli'],
    deletedAt: null
  });

  spks.set(spkTerbitAId, {
    id: spkTerbitAId,
    status: 'SPK_TERBIT',
    created_by: clientA.id,
    vehicleId: vehAId,
    vendorId: vendorIBMId,
    nomorSPK: '001/RT/P-Kend/2026',
    nomorUrut: 1,
    tahun: 2026,
    tanggalLaporan: '2026-11-18',
    tanggalPengecekan: '2026-11-18',
    tanggalPersetujuan: '2026-11-18',
    tanggalMasukBengkel: '2026-11-19',
    daftarKerusakan: ['Servis AC', 'Ganti Oli'],
    tabelPengecekan: [{ komponenRusak: 'AC', rekomendasi: 'Perbaikan', keterangan: 'Kurang dingin' }],
    tabelPekerjaan: [{ jenisPekerjaan: 'Servis AC', satuan: 'Paket', kuantitas: 1 }],
    masaGaransi: '3 Bulan',
    deletedAt: null
  });

  spks.set(spkTerbitBId, {
    id: spkTerbitBId,
    status: 'SPK_TERBIT',
    created_by: clientB.id,
    vehicleId: vehBId,
    vendorId: vendorIBMId,
    nomorSPK: '002/RT/P-Kend/2026',
    nomorUrut: 2,
    tahun: 2026,
    tanggalLaporan: '2026-11-19',
    daftarKerusakan: ['Cek Rem'],
    deletedAt: null
  });

  spks.set(spkOtherVendorId, {
    id: spkOtherVendorId,
    status: 'SPK_TERBIT',
    created_by: clientB.id,
    vehicleId: vehBId,
    vendorId: vendorOtherId,
    nomorSPK: '003/RT/P-Kend/2026',
    nomorUrut: 3,
    tahun: 2026,
    tanggalLaporan: '2026-11-20',
    daftarKerusakan: ['Ban bocor'],
    deletedAt: null
  });

  mock.method(models.User, 'findByPk', async (id) => users.get(id) || null);
  mock.method(models.Signatory, 'findAll', async () => []);
  mock.method(models.SystemSetting, 'findAll', async () => []);

  mock.method(models.SPK, 'findByPk', async (id) => {
    const s = spks.get(id);
    if (!s || s.deletedAt) return null;
    return {
      ...s,
      vehicle: vehicles.get(s.vehicleId) || null,
      vendor: s.vendorId ? (vendors.get(s.vendorId) || null) : null
    };
  });

  mock.method(models.SPK, 'findAll', async ({ where } = {}) => {
    const list = [];
    for (const s of spks.values()) {
      if (s.deletedAt) continue;
      if (where?.vendorId !== undefined && s.vendorId !== where.vendorId) continue;
      if (where?.status && where.status[Op.notIn] && where.status[Op.notIn].includes(s.status)) continue;
      if (typeof where?.status === 'string' && s.status !== where.status) continue;
      list.push({
        ...s,
        vehicle: vehicles.get(s.vehicleId) || null,
        vendor: s.vendorId ? (vendors.get(s.vendorId) || null) : null
      });
    }
    return list;
  });

  mock.method(models.AuditLog, 'create', async (payload) => {
    const entry = { id: auditLogs.length + 1, ...payload };
    auditLogs.push(entry);
    return entry;
  });

  mock.method(cloudinary.uploader, 'upload_stream', (options, callback) => {
    return new Writable({
      write(chunk, encoding, done) { done(); },
      final(done) {
        callback(null, { secure_url: 'https://res.cloudinary.com/test/image/upload/evidence.png', public_id: 'spk_unhas/evidence/ev-1' });
        done();
      }
    });
  });

  mock.method(cloudinary.uploader, 'destroy', async (id, options, callback) => {
    callback?.(null, { result: 'ok' });
    return { result: 'ok' };
  });
});

test('POST /spk/upload-evidence enforces role-specific evidence types and size/format limits', async () => {
  const makeForm = (type = 'image/png', size = 64, filename = 'foto.png') => {
    const form = new FormData();
    form.append('file', new Blob([Buffer.alloc(size)], { type }), filename);
    return form;
  };

  // CLIENT allowed for kondisi_awal
  const okClient = await fetch(`${base}/spk/upload-evidence?type=kondisi_awal`, {
    method: 'POST',
    headers: { Cookie: clientACookie },
    body: makeForm()
  });
  assert.equal(okClient.status, 201);
  const okBody = await okClient.json();
  assert.equal(okBody.url, 'https://res.cloudinary.com/test/image/upload/evidence.png');
  assert.equal(auditLogs.at(-1).aksi, 'UPLOAD_EVIDENCE');

  // CLIENT forbidden for nota / hasil_perbaikan
  const forbiddenClient = await fetch(`${base}/spk/upload-evidence?type=nota`, {
    method: 'POST',
    headers: { Cookie: clientACookie },
    body: makeForm('application/pdf', 64, 'nota.pdf')
  });
  assert.equal(forbiddenClient.status, 403);

  // VENDOR forbidden for kondisi_awal, allowed for nota PDF
  const forbiddenVendor = await fetch(`${base}/spk/upload-evidence?type=kondisi_awal`, {
    method: 'POST',
    headers: { Cookie: vendorIBMCookie },
    body: makeForm()
  });
  assert.equal(forbiddenVendor.status, 403);

  const okVendorNota = await fetch(`${base}/spk/upload-evidence?type=nota`, {
    method: 'POST',
    headers: { Cookie: vendorIBMCookie },
    body: makeForm('application/pdf', 64, 'nota.pdf')
  });
  assert.equal(okVendorNota.status, 201);

  // Oversized file > 4MB -> 413
  const oversized = await fetch(`${base}/spk/upload-evidence?type=kondisi_awal`, {
    method: 'POST',
    headers: { Cookie: clientACookie },
    body: makeForm('image/png', 4 * 1024 * 1024 + 1)
  });
  assert.equal(oversized.status, 413);
});

test('GET /spk/:id/download-pdf enforces Anti-IDOR, status >= SPK_TERBIT, returns valid PDF and logs audit', async () => {
  // IDOR: CLIENT A cannot download CLIENT B's SPK
  const idorClient = await fetch(`${base}/spk/${spkTerbitBId}/download-pdf`, {
    headers: { Cookie: clientACookie }
  });
  assert.equal(idorClient.status, 403);

  // IDOR: VENDOR IBM cannot download competitor vendor's SPK
  const idorVendor = await fetch(`${base}/spk/${spkOtherVendorId}/download-pdf`, {
    headers: { Cookie: vendorIBMCookie }
  });
  assert.equal(idorVendor.status, 403);

  // Status gate: CLIENT A cannot download PDF while status is still PENGAJUAN
  const pengajuanDownload = await fetch(`${base}/spk/${spkPengajuanAId}/download-pdf`, {
    headers: { Cookie: clientACookie }
  });
  assert.equal(pengajuanDownload.status, 403);

  // Valid SPK_TERBIT download by owner CLIENT A
  const okDownload = await fetch(`${base}/spk/${spkTerbitAId}/download-pdf`, {
    headers: { Cookie: clientACookie }
  });
  assert.equal(okDownload.status, 200);
  assert.equal(okDownload.headers.get('content-type'), 'application/pdf');
  assert.match(okDownload.headers.get('content-disposition'), /attachment; filename="SPK_/);

  const pdfBytes = Buffer.from(await okDownload.arrayBuffer());
  assert.equal(pdfBytes.subarray(0, 4).toString('ascii'), '%PDF');
  assert.ok(pdfBytes.length > 2000);
  assert.equal(auditLogs.at(-1).aksi, 'DOWNLOAD_PDF');
  assert.equal(auditLogs.at(-1).entitas_id, spkTerbitAId);

  // Valid SPK_TERBIT download by assigned VENDOR IBM
  const vendorOk = await fetch(`${base}/spk/${spkTerbitAId}/download-pdf`, {
    headers: { Cookie: vendorIBMCookie }
  });
  assert.equal(vendorOk.status, 200);
});

test('GET /spk/export/csv & /json enforce RBAC scoping, CSV formula neutralization, and audit logs', async () => {
  // CLIENT forbidden from exporting
  assert.equal((await fetch(`${base}/spk/export/csv`, { headers: { Cookie: clientACookie } })).status, 403);
  assert.equal((await fetch(`${base}/spk/export/json`, { headers: { Cookie: clientACookie } })).status, 403);

  // VENDOR IBM only exports own SPK_TERBIT+ (2 records: spkTerbitAId & spkTerbitBId)
  const vendorCsvRes = await fetch(`${base}/spk/export/csv`, { headers: { Cookie: vendorIBMCookie } });
  assert.equal(vendorCsvRes.status, 200);
  assert.match(vendorCsvRes.headers.get('content-type'), /text\/csv/);
  const vendorCsv = await vendorCsvRes.text();
  assert.match(vendorCsv, /001\/RT\/P-Kend\/2026/);
  assert.match(vendorCsv, /002\/RT\/P-Kend\/2026/);
  assert.doesNotMatch(vendorCsv, /003\/RT\/P-Kend\/2026/);
  assert.equal(auditLogs.at(-1).aksi, 'EXPORT_CSV');

  const vendorJsonRes = await fetch(`${base}/spk/export/json`, { headers: { Cookie: vendorIBMCookie } });
  assert.equal(vendorJsonRes.status, 200);
  const vendorJson = await vendorJsonRes.json();
  assert.equal(vendorJson.length, 2);
  assert.equal(auditLogs.at(-1).aksi, 'EXPORT_JSON');

  // ADMIN exports all 4 and CSV formula injection (=SUM...) is neutralized
  const adminCsvRes = await fetch(`${base}/spk/export/csv`, { headers: { Cookie: adminCookie } });
  assert.equal(adminCsvRes.status, 200);
  const adminCsv = await adminCsvRes.text();
  assert.match(adminCsv, /'=SUM\(A1:A2\) Ganti Oli/);
  assert.match(adminCsv, /003\/RT\/P-Kend\/2026/);
});
