const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Sequelize, Op } = require('sequelize');

const sequelize = new Sequelize('test', 'test', 'test', { dialect: 'mysql', logging: false });
const databasePath = require.resolve('../config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: sequelize };

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'test-billing-audit-jwt-secret-2026';

const models = require('../models');
const { signAccessToken } = require('../middleware/auth');
const app = require('../index');

let server;
let base;
let adminCookie;
let vendorCookie;
let clientCookie;
let spkStore;
let vendorStore;
let auditLogs;

const makeRow = (initial) => {
  const row = { ...initial };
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

const api = async (path, { method = 'GET', cookie, body } = {}) => {
  const headers = { ...(cookie ? { Cookie: cookie } : {}) };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/pdf')) {
    return { status: res.status, buffer: Buffer.from(await res.arrayBuffer()), headers: res.headers };
  }
  const text = await res.text();
  let parsed = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // keep raw text
  }
  return { status: res.status, body: parsed, text, headers: res.headers };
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
  auditLogs = [];

  const adminUser = {
    id: 'admin-billing-1',
    nama_lengkap: 'Admin Rektorat',
    email: 'admin.billing@unhas.ac.id',
    role: 'ADMIN',
    status_akun: 'ACTIVE'
  };
  const vendorUser = {
    id: 'vendor-billing-1',
    nama_lengkap: 'Staff IBM',
    email: 'vendor.billing@ibm.co.id',
    role: 'VENDOR',
    status_akun: 'ACTIVE',
    bengkel_id: 'bengkel-ibm-1'
  };
  const clientUser = {
    id: 'client-billing-1',
    nama_lengkap: 'Sopir Uji',
    email: 'sopir.billing@unhas.ac.id',
    role: 'CLIENT',
    status_akun: 'ACTIVE',
    kendaraan_id: 'veh-1910'
  };

  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  vendorCookie = `access_token=${signAccessToken(vendorUser)}`;
  clientCookie = `access_token=${signAccessToken(clientUser)}`;

  const users = new Map([
    [adminUser.id, adminUser],
    [vendorUser.id, vendorUser],
    [clientUser.id, clientUser]
  ]);

  const vehicleA = {
    id: 'veh-1910',
    nomor_polisi: 'DD 1910 XAT',
    merek_type: 'Toyota Innova Reborn',
    jenis_kendaraan: 'Mobil Penumpang',
    unit_kerja: 'Rektorat',
    nama_sopir: 'Sopir Uji',
    status_operasional: 'AKTIF'
  };

  const vendorIBM = makeRow({
    id: 'bengkel-ibm-1',
    nama_bengkel: 'PT Inovasi Benua Maritim',
    alamat_kontak: 'Jl. Perintis Kemerdekaan Makassar',
    tarif_jasa_persen: 10.00
  });
  vendorStore = new Map([[vendorIBM.id, vendorIBM]]);

  spkStore = new Map([
    ['spk-1', makeRow({
      id: 'spk-1',
      nomorSPK: '420/RT/P-Kend/2026',
      nomorUrut: 420,
      tahun: 2026,
      status: 'DALAM_PERBAIKAN',
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Paket Sparepart Besar', 'Spooring & Balancing'],
      tabelPekerjaan: [],
      tanggalLaporan: '2026-08-10',
      tanggalPersetujuan: '2026-08-11',
      tanggalMasukBengkel: '2026-08-12',
      tanggalSelesaiBengkel: null,
      foto_hasil_perbaikan: null,
      nota_url: null,
      nomor_nota: null,
      tanggal_nota: null,
      rincian_biaya: null,
      masaGaransi: '',
      garansiNilai: null,
      garansiSatuan: null,
      tanggalBerakhirGaransi: null,
      override_tanpa_nota: false,
      override_reason: null,
      override_by: null,
      override_at: null,
      created_by: clientUser.id
    })],
    ['spk-2', makeRow({
      id: 'spk-2',
      nomorSPK: '421/RT/P-Kend/2026',
      nomorUrut: 421,
      tahun: 2026,
      status: 'DALAM_PERBAIKAN',
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Cek AC'],
      tabelPekerjaan: [],
      tanggalLaporan: '2026-09-01',
      tanggalPersetujuan: '2026-09-01',
      tanggalMasukBengkel: '2026-09-02',
      tanggalSelesaiBengkel: null,
      foto_hasil_perbaikan: null,
      nota_url: null,
      nomor_nota: null,
      tanggal_nota: null,
      rincian_biaya: null,
      masaGaransi: '',
      override_tanpa_nota: false,
      created_by: clientUser.id
    })]
  ]);

  mock.method(sequelize, 'transaction', async (callback) => {
    const tx = { commit: async () => {}, rollback: async () => {} };
    if (typeof callback === 'function') return callback(tx);
    return tx;
  });
  mock.method(models.User, 'findByPk', async (id) => users.get(id) || null);
  mock.method(models.User, 'findAll', async () => []);
  mock.method(models.VendorMaster, 'findByPk', async (id) => vendorStore.get(id) || null);
  mock.method(models.VendorMaster, 'findAll', async () => [...vendorStore.values()]);
  mock.method(models.VendorMaster, 'create', async (data) => {
    const created = makeRow({ id: `vendor-${vendorStore.size + 1}`, ...data });
    vendorStore.set(created.id, created);
    return created;
  });
  mock.method(models.Signatory, 'findAll', async () => [
    { nama_lengkap: 'Jayadi Arifin, SE', nip_nik: '197209162014091001', jabatan: 'Kasi TU', kategori_peran: 'KASI_TU' },
    { nama_lengkap: 'Baharuddin, S.S., M.Si.', nip_nik: '197512172014091003', jabatan: 'Kasubdit', kategori_peran: 'KASUBDIT' },
    { nama_lengkap: 'Arifuddin, ST', nip_nik: '7371123008640002', jabatan: 'Teknisi 1', kategori_peran: 'TEKNISI' }
  ]);
  mock.method(models.SystemSetting, 'findAll', async () => [
    { setting_key: 'KOP_KIRI_3', setting_value: 'UNIVERSITAS HASANUDDIN' }
  ]);
  mock.method(models.SPK, 'findByPk', async (id) => spkStore.get(id) || null);
  mock.method(models.SPK, 'findAll', async ({ where } = {}) => {
    const list = [];
    for (const s of spkStore.values()) {
      if (where?.vendorId !== undefined && s.vendorId !== where.vendorId) continue;
      if (where?.vehicleId !== undefined && s.vehicleId !== where.vehicleId) continue;
      if (where?.override_tanpa_nota !== undefined && Boolean(s.override_tanpa_nota) !== Boolean(where.override_tanpa_nota)) continue;
      if (where?.nomor_nota && where.nomor_nota[Op.ne] === null && !s.nomor_nota) continue;
      if (where?.tanggalBerakhirGaransi && where.tanggalBerakhirGaransi[Op.gte]) {
        if (!s.tanggalBerakhirGaransi || s.tanggalBerakhirGaransi < where.tanggalBerakhirGaransi[Op.gte]) continue;
      }
      if (where?.status) {
        if (typeof where.status === 'string' && s.status !== where.status) continue;
        if (where.status[Op.in] && !where.status[Op.in].includes(s.status)) continue;
        if (where.status[Op.notIn] && where.status[Op.notIn].includes(s.status)) continue;
      }
      if (where?.[Op.or]) {
        const matchesOr = where[Op.or].some((cond) => (
          (cond.nota_url === null && s.nota_url === null) ||
          (cond.nota_url === '' && s.nota_url === '')
        ));
        if (!matchesOr) continue;
      }
      list.push(s);
    }
    return list;
  });
  mock.method(models.AuditLog, 'create', async (entry) => {
    auditLogs.push(entry);
    return entry;
  });
});

test('Master Bengkel supports dynamic tarif_jasa_persen and validates range 0..100', async () => {
  const created = await api('/vendors', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      nama_bengkel: 'Bengkel Khusus 12.5%',
      alamat_kontak: 'Jl. Urip Sumoharjo Makassar',
      tarif_jasa_persen: 12.5
    }
  });
  assert.equal(created.status, 201);
  assert.equal(Number(created.body.tarif_jasa_persen), 12.5);

  const invalid = await api('/vendors', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      nama_bengkel: 'Bengkel Invalid',
      alamat_kontak: 'Jl. Invalid Makassar',
      tarif_jasa_persen: 150
    }
  });
  assert.equal(invalid.status, 400);
});

test('SELESAI enforces chronology, recalculates Sparepart + Jasa 10% server-side, tracks manual jasa, structured warranty, Nota Gate, and generates PDF 5 & 5B', async () => {
  // 1. Chronology check: tanggalSelesaiBengkel < tanggalMasukBengkel -> 400
  const badDate = await api('/spk/spk-1/transition', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      targetStatus: 'SELESAI',
      tanggalSelesaiBengkel: '2026-08-10',
      tabelPekerjaan: [{ jenisPekerjaan: 'Busi Vios', kuantitas: '4', biayaSparepart: 196000 }]
    }
  });
  assert.equal(badDate.status, 400);
  assert.match(badDate.body.error, /tidak boleh lebih awal/i);

  // 2. Real PT IBM rounding + backdated tanggalBeli + 1 manual jasa + structured warranty (no nota yet -> Menunggu Nota)
  const completed = await api('/spk/spk-1/transition', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      targetStatus: 'SELESAI',
      tanggalSelesaiBengkel: '2027-01-15',
      tanggal_nota: '2026-12-30', // must be forced to null because nota_url & nomor_nota are both absent!
      garansiNilai: 6,
      garansiSatuan: 'BULAN',
      ringkasan_biaya: 'Rekap PT IBM dengan 1 jasa manual',
      tabelPekerjaan: [
        {
          tanggalBeli: '2026-05-10',
          jenisPekerjaan: 'Paket Sparepart Besar',
          kuantitas: '1',
          satuan: 'paket',
          biayaSparepart: 251407416,
          jasaService: 999999, // tampered auto value -> server MUST recalculate to Math.round(251407416 * 0.1) = 25140742
          jasaManual: false
        },
        {
          tanggalBeli: '2026-08-14',
          jenisPekerjaan: 'Spooring & Balancing',
          kuantitas: '1',
          satuan: 'paket',
          biayaSparepart: 0,
          jasaService: 250000,
          jasaManual: true,
          catatanJasaManual: 'Tarif jasa spooring khusus'
        }
      ]
    }
  });
  assert.equal(completed.status, 200);
  assert.equal(completed.body.status, 'SELESAI');
  assert.equal(completed.body.tanggal_nota, null);
  assert.equal(completed.body.tanggalSelesaiBengkel, '2027-01-15');
  assert.equal(completed.body.garansiNilai, 6);
  assert.equal(completed.body.garansiSatuan, 'BULAN');
  assert.equal(completed.body.tanggalBerakhirGaransi, '2027-07-15');
  assert.match(completed.body.masaGaransi, /6 Bulan.*15 Jul 2027/);

  const rb = completed.body.rincian_biaya;
  assert.equal(rb.tarifJasaPersen, 10);
  assert.equal(rb.subtotalSparepart, 251407416);
  assert.equal(rb.subtotalJasa, 25140742 + 250000);
  assert.equal(rb.grandTotal, 251407416 + 25140742 + 250000);
  assert.equal(rb.jumlahItemJasaManual, 1);

  // 3. Rate snapshotting: changing vendor tariff to 15% does NOT mutate saved SPK
  await api('/vendors/bengkel-ibm-1', {
    method: 'PUT',
    cookie: adminCookie,
    body: { nama_bengkel: 'PT Inovasi Benua Maritim', alamat_kontak: 'Jl. Perintis Kemerdekaan Makassar', tarif_jasa_persen: 15 }
  });
  const reloaded = await api('/spk/spk-1', { cookie: adminCookie });
  assert.equal(reloaded.body.rincian_biaya.tarifJasaPersen, 10);
  assert.equal(reloaded.body.rincian_biaya.subtotalJasa, 25140742 + 250000);

  // 4. Active warranty reminder returns SPK & previous items
  const warrantyRes = await api('/spk/active-warranty/veh-1910', { cookie: clientCookie });
  assert.equal(warrantyRes.status, 200);
  assert.equal(warrantyRes.body.length, 1);
  assert.equal(warrantyRes.body[0].nomorSPK, '420/RT/P-Kend/2026');
  assert.ok(warrantyRes.body[0].items.includes('Paket Sparepart Besar'));

  // 5. Export CSV ?status=MENUNGGU_NOTA contains this SPK
  const csvWait = await api('/spk/export/csv?status=MENUNGGU_NOTA', { cookie: vendorCookie });
  assert.equal(csvWait.status, 200);
  assert.match(csvWait.text, /Menunggu Nota/);
  assert.match(csvWait.text, /251407416/);

  // 6. Hard Audit Gate blocks normal SELESAI -> ARSIP before nota_url uploaded
  const blockedArchive = await api('/spk/spk-1/transition', {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'ARSIP', konfirmasi_serah_terima: true }
  });
  assert.equal(blockedArchive.status, 400);
  assert.match(blockedArchive.body.error, /Nota Perbaikan wajib diunggah/i);

  // 7. Follow-up Nota upload unlocks archiving
  const uploadNota = await api('/spk/spk-1/nota', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      nota_url: 'https://cdn.test/nota-ibm-001.pdf',
      nomor_nota: 'INV/IBM/2026/001',
      tanggal_nota: '2026-08-20'
    }
  });
  assert.equal(uploadNota.status, 200);
  assert.equal(uploadNota.body.nomor_nota, 'INV/IBM/2026/001');

  const archived = await api('/spk/spk-1/transition', {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'ARSIP', konfirmasi_serah_terima: true }
  });
  assert.equal(archived.status, 200);
  assert.equal(archived.body.override_tanpa_nota, false);

  // 8. Both Official 5-Page PDF and Separate Lampiran Biaya 5B PDF generate valid PDF binaries
  const pdf5 = await api('/spk/spk-1/download-pdf', { cookie: vendorCookie });
  assert.equal(pdf5.status, 200);
  assert.equal(pdf5.buffer.subarray(0, 5).toString('utf8'), '%PDF-');

  const pdf5B = await api('/spk/spk-1/download-rincian-pdf', { cookie: vendorCookie });
  assert.equal(pdf5B.status, 200);
  assert.equal(pdf5B.buffer.subarray(0, 5).toString('utf8'), '%PDF-');

  // CLIENT (Pengemudi) is blocked (403) from downloading financial Lampiran 5B PDF
  const pdf5BClientBlocked = await api('/spk/spk-1/download-rincian-pdf', { cookie: clientCookie });
  assert.equal(pdf5BClientBlocked.status, 403);
});

test('Anti double billing blocks duplicate nomor_nota for VENDOR, supports ADMIN confirmation, tracks ARSIP Override Tanpa Nota, and supports up to 100 rows', async () => {
  // Seed spk-1 with INV/IBM/2026/001
  spkStore.get('spk-1').nomor_nota = 'INV/IBM/2026/001';
  spkStore.get('spk-1').nota_url = 'https://cdn.test/nota-ibm-001.pdf';
  spkStore.get('spk-1').status = 'ARSIP';

  // VENDOR tries reusing 'inv/ibm/2026/001' -> 409 Conflict
  const dupVendor = await api('/spk/spk-2/transition', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      targetStatus: 'SELESAI',
      tanggalSelesaiBengkel: '2026-09-03',
      nota_url: 'https://cdn.test/nota-dup.pdf',
      nomor_nota: '  inv/ibm/2026/001 ',
      tabelPekerjaan: [{ jenisPekerjaan: 'Cek AC', biayaSparepart: 100000 }]
    }
  });
  assert.equal(dupVendor.status, 409);
  assert.match(dupVendor.body.error, /double billing/i);

  // 101 rows rejected, 45 rows accepted
  const rows101 = Array.from({ length: 101 }, (_, idx) => ({ jenisPekerjaan: `Item ${idx + 1}`, biayaSparepart: 10000 }));
  const tooMany = await api('/spk/spk-2/transition', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: { targetStatus: 'SELESAI', tanggalSelesaiBengkel: '2026-09-03', tabelPekerjaan: rows101 }
  });
  assert.equal(tooMany.status, 400);
  assert.match(tooMany.body.error, /maksimal 100 baris/i);

  const rows45 = Array.from({ length: 45 }, (_, idx) => ({ jenisPekerjaan: `Item Historis ${idx + 1}`, biayaSparepart: 10000 }));
  const ok45 = await api('/spk/spk-2/transition', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: { targetStatus: 'SELESAI', tanggalSelesaiBengkel: '2026-09-03', tabelPekerjaan: rows45 }
  });
  assert.equal(ok45.status, 200);
  assert.equal(ok45.body.rincian_biaya.jumlahItem, 45);
  assert.equal(ok45.body.rincian_biaya.subtotalSparepart, 450000);
  assert.equal(ok45.body.rincian_biaya.subtotalJasa, 45000);

  // ADMIN Full Override without nota requires catatan_admin and stamps override audit columns
  const overrideMissingReason = await api('/spk/spk-2/transition', {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'ARSIP', adminOverride: true }
  });
  assert.equal(overrideMissingReason.status, 400);

  const overrideOk = await api('/spk/spk-2/transition', {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      targetStatus: 'ARSIP',
      adminOverride: true,
      catatan_admin: 'Nota fisik disimpan manual di arsip Bendahara'
    }
  });
  assert.equal(overrideOk.status, 200);
  assert.equal(overrideOk.body.override_tanpa_nota, true);
  assert.equal(overrideOk.body.override_reason, 'Nota fisik disimpan manual di arsip Bendahara');
  assert.equal(overrideOk.body.override_by, 'admin-billing-1');
  assert.ok(overrideOk.body.override_at);

  const csvOverride = await api('/spk/export/csv?status=OVERRIDE_TANPA_NOTA', { cookie: adminCookie });
  assert.equal(csvOverride.status, 200);
  assert.match(csvOverride.text, /ARSIP — Override Tanpa Nota/);
  assert.match(csvOverride.text, /Nota fisik disimpan manual/);
  assert.ok(auditLogs.some((l) => l.detail_perubahan?.override_tanpa_nota === true));
});

test('is_rekap_historis excludes SPK from SLA metrics, 20-item PDF (Rp37.994.600 + Manual Jasa) renders multi-page cleanly, and OCR homoglyph normalizes Greek XAA', async () => {
  const { normalizeOcrHomoglyphs } = require('../services/spkBillingService');
  assert.equal(normalizeOcrHomoglyphs('DD 1321 \u03A7\u0391\u0391'), 'DD 1321 XAA');
  assert.equal(normalizeOcrHomoglyphs('DD 1513 \u03A7\u0391\u0391'), 'DD 1513 XAA');

  const items20 = [
    {
      tanggalBeli: '2026-01-06',
      jenisPekerjaan: 'REPAIR SLIDING DOOR KIRI',
      kuantitas: '1',
      satuan: 'paket',
      biayaSparepart: 37994600,
      jasaManual: false
    },
    {
      tanggalBeli: '2026-03-10',
      jenisPekerjaan: 'Ganti Ban Luar',
      kuantitas: '4',
      satuan: 'pcs',
      biayaSparepart: 14420000,
      jasaManual: false
    },
    {
      tanggalBeli: '2026-05-12',
      jenisPekerjaan: 'Spooring & Balancing Khusus',
      kuantitas: '1',
      satuan: 'paket',
      biayaSparepart: 0,
      jasaService: 350000,
      jasaManual: true,
      catatanJasaManual: 'Borongan spooring + balancing 4 roda'
    },
    ...Array.from({ length: 17 }, (_, i) => ({
      tanggalBeli: '2026-06-20',
      jenisPekerjaan: `Komponen Historis #${i + 4}`,
      kuantitas: '2',
      satuan: 'pcs',
      biayaSparepart: 250000,
      jasaManual: false
    }))
  ];

  const completedHist = await api('/spk/spk-1/transition', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      targetStatus: 'SELESAI',
      tanggalMasukBengkel: '2026-01-06',
      tanggalSelesaiBengkel: '2026-06-24',
      is_rekap_historis: true,
      garansiSatuan: 'TANPA_GARANSI',
      nota_url: 'https://cdn.test/nota-20-items.pdf',
      nomor_nota: 'INV/IBM/HIST/2026/01',
      tanggal_nota: '2026-06-25',
      tabelPekerjaan: items20
    }
  });
  assert.equal(completedHist.status, 200);
  assert.equal(completedHist.body.is_rekap_historis, true);
  assert.equal(completedHist.body.masaGaransi, 'Tanpa Garansi');
  assert.equal(completedHist.body.rincian_biaya.jumlahItem, 20);
  assert.equal(completedHist.body.rincian_biaya.jumlahItemJasaManual, 1);
  // 37994600 + 14420000 + (17 * 250000 = 4250000) = 56664600
  assert.equal(completedHist.body.rincian_biaya.subtotalSparepart, 56664600);
  // 3799460 + 1442000 + 350000 + (17 * 25000 = 425000) = 6016460
  assert.equal(completedHist.body.rincian_biaya.subtotalJasa, 6016460);
  assert.equal(completedHist.body.rincian_biaya.grandTotal, 62681060);

  // CSV export marks Rekap Historis as Non-SLA so average SLA is not distorted
  const csvRes = await api('/spk/export/csv', { cookie: adminCookie });
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.text, /Rekap Historis \(Non-SLA\)/);
  assert.match(csvRes.text, /Non-SLA/);

  // Both 20-item Lembar 5 PDF and 20-item Lampiran 5B PDF render cleanly
  const pdf5 = await api('/spk/spk-1/download-pdf', { cookie: adminCookie });
  assert.equal(pdf5.status, 200);
  assert.equal(pdf5.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
  assert.ok(pdf5.buffer.length > 4000);

  const pdf5B = await api('/spk/spk-1/download-rincian-pdf', { cookie: adminCookie });
  assert.equal(pdf5B.status, 200);
  assert.equal(pdf5B.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
  assert.ok(pdf5B.buffer.length > 3000);
});

test('Manual jasa deviating >2x standard tariff requires catatanJasaManual and persists justification', async () => {
  const missingReason = await api('/spk/spk-2/transition', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      targetStatus: 'SELESAI',
      tanggalSelesaiBengkel: '2026-09-03',
      tabelPekerjaan: [{
        jenisPekerjaan: 'Sarung tirai jaring pelindung panas',
        kuantitas: '6',
        satuan: 'buah',
        biayaSparepart: 10000,
        jasaService: 5000,
        jasaManual: true
      }]
    }
  });
  assert.equal(missingReason.status, 400);
  assert.match(missingReason.body.error, /Alasan Jasa Manual wajib diisi/i);

  const withReason = await api('/spk/spk-2/transition', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      targetStatus: 'SELESAI',
      tanggalSelesaiBengkel: '2026-09-03',
      tanggal_nota: '2026-09-03', // still forced to null without nota_url / nomor_nota
      tabelPekerjaan: [{
        jenisPekerjaan: 'Sarung tirai jaring pelindung panas',
        kuantitas: '6',
        satuan: 'buah',
        biayaSparepart: 10000,
        jasaService: 5000,
        jasaManual: true,
        catatanJasaManual: 'Ongkos pemasangan khusus 6 jendela'
      }]
    }
  });
  assert.equal(withReason.status, 200);
  assert.equal(withReason.body.tanggal_nota, null);
  assert.equal(withReason.body.tabelPekerjaan[0].catatanJasaManual, 'Ongkos pemasangan khusus 6 jendela');

  // VENDOR cannot close SPK with Rp 0 & no nota_url
  spkStore.get('spk-2').status = 'DALAM_PERBAIKAN';
  const vendorZeroBlocked = await api('/spk/spk-2/transition', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      targetStatus: 'SELESAI',
      tanggalSelesaiBengkel: '2026-09-03',
      tabelPekerjaan: [{ jenisPekerjaan: 'Cek AC', biayaSparepart: 0, jasaService: 0 }]
    }
  });
  assert.equal(vendorZeroBlocked.status, 400);

  // ADMIN CAN save SELESAI with Rp 0 (resetting dummy cost) by providing catatan_admin
  const adminZeroAllowed = await api('/spk/spk-2/transition', {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      targetStatus: 'SELESAI',
      tanggalSelesaiBengkel: '2026-09-03',
      catatan_admin: 'Reset biaya uji coba ke Rp 0',
      tabelPekerjaan: [{ jenisPekerjaan: 'Cek AC', biayaSparepart: 0, jasaService: 0 }]
    }
  });
  assert.equal(adminZeroAllowed.status, 200);
  assert.equal(adminZeroAllowed.body.rincian_biaya.grandTotal, 0);
});
