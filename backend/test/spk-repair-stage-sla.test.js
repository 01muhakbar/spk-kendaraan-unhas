const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Sequelize, Op } = require('sequelize');

const sequelize = new Sequelize('test', 'test', 'test', { dialect: 'mysql', logging: false });
const databasePath = require.resolve('../config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: sequelize };

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'test-repair-stage-sla-jwt-secret-2026';

const models = require('../models');
const { signAccessToken } = require('../middleware/auth');
const { computeSlaMetrics } = require('../services/spkBillingService');
const app = require('../index');

let server;
let base;
let adminCookie;
let vendorCookie;
let otherVendorCookie;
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
  const text = await res.text();
  let parsed = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // raw text (CSV)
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
    id: 'admin-p1',
    nama_lengkap: 'Admin Rektorat',
    email: 'admin.p1@unhas.ac.id',
    role: 'ADMIN',
    status_akun: 'ACTIVE'
  };
  const vendorUser = {
    id: 'vendor-p1',
    nama_lengkap: 'Teknisi IBM',
    email: 'vendor.p1@ibm.co.id',
    role: 'VENDOR',
    status_akun: 'ACTIVE',
    bengkel_id: 'bengkel-ibm-1'
  };
  const otherVendorUser = {
    id: 'vendor-other',
    nama_lengkap: 'Bengkel Lain',
    email: 'vendor.lain@example.com',
    role: 'VENDOR',
    status_akun: 'ACTIVE',
    bengkel_id: 'bengkel-lain-2'
  };
  const clientUser = {
    id: 'client-p1',
    nama_lengkap: 'Sopir Uji',
    email: 'sopir.p1@unhas.ac.id',
    role: 'CLIENT',
    status_akun: 'ACTIVE',
    kendaraan_id: 'veh-1'
  };

  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  vendorCookie = `access_token=${signAccessToken(vendorUser)}`;
  otherVendorCookie = `access_token=${signAccessToken(otherVendorUser)}`;
  clientCookie = `access_token=${signAccessToken(clientUser)}`;

  const users = new Map([
    [adminUser.id, adminUser],
    [vendorUser.id, vendorUser],
    [otherVendorUser.id, otherVendorUser],
    [clientUser.id, clientUser]
  ]);

  const vehicleA = {
    id: 'veh-1',
    nomor_polisi: 'DD 1254 XBB',
    merek_type: 'Hyundai Staria',
    jenis_kendaraan: 'Mobil Penumpang',
    unit_kerja: 'Rektorat',
    nama_sopir: 'Sopir Uji',
    status_operasional: 'AKTIF'
  };

  const vendorIBM = makeRow({
    id: 'bengkel-ibm-1',
    nama_bengkel: 'PT Inovasi Benua Maritim',
    alamat_kontak: 'Makassar',
    tarif_jasa_persen: 10.00
  });
  vendorStore = new Map([[vendorIBM.id, vendorIBM]]);

  spkStore = new Map([
    ['spk-repair', makeRow({
      id: 'spk-repair',
      nomorSPK: '425/RT/P-Kend/2026',
      nomorUrut: 425,
      tahun: 2026,
      status: 'DALAM_PERBAIKAN',
      tahap_perbaikan: 'DIKERJAKAN',
      indent_info: null,
      riwayat_tahap_perbaikan: [],
      status_antrean: null,
      catatan_antrean: null,
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Modul pintu geser kiri', 'Motor kipas'],
      tabelPekerjaan: [{ jenisPekerjaan: 'Modul pintu geser kiri', satuan: 'pcs', kuantitas: '1' }],
      tanggalLaporan: '2026-11-30',
      tanggalPersetujuan: '2026-11-30',
      tanggalMasukBengkel: '2026-12-01',
      tanggalSelesaiBengkel: null,
      is_rekap_historis: false,
      nota_url: null,
      nomor_nota: null,
      tanggal_nota: null,
      rincian_biaya: null,
      override_tanpa_nota: false,
      created_by: clientUser.id
    })],
    ['spk-terbit', makeRow({
      id: 'spk-terbit',
      nomorSPK: '426/RT/P-Kend/2026',
      nomorUrut: 426,
      tahun: 2026,
      status: 'SPK_TERBIT',
      tahap_perbaikan: 'DIKERJAKAN',
      indent_info: null,
      riwayat_tahap_perbaikan: [],
      status_antrean: null,
      catatan_antrean: null,
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Service rutin'],
      tabelPekerjaan: [{ jenisPekerjaan: 'Service rutin', satuan: 'paket', kuantitas: '1' }],
      tanggalLaporan: '2026-12-10',
      tanggalPersetujuan: '2026-12-10',
      tanggalMasukBengkel: null,
      tanggalSelesaiBengkel: null,
      is_rekap_historis: false,
      nota_url: null,
      nomor_nota: null,
      tanggal_nota: null,
      rincian_biaya: null,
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
  mock.method(models.VendorMaster, 'findByPk', async (id) => vendorStore.get(id) || null);
  mock.method(models.SPK, 'findByPk', async (id) => spkStore.get(id) || null);
  mock.method(models.SPK, 'findAll', async ({ where } = {}) => {
    const list = [];
    for (const s of spkStore.values()) {
      if (where?.vendorId !== undefined && s.vendorId !== where.vendorId) continue;
      if (where?.tahap_perbaikan !== undefined && s.tahap_perbaikan !== where.tahap_perbaikan) continue;
      if (where?.status) {
        if (typeof where.status === 'string' && s.status !== where.status) continue;
        if (where.status[Op.in] && !where.status[Op.in].includes(s.status)) continue;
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

test('repair-stage rejects CLIENT, wrong VENDOR, non-DALAM_PERBAIKAN, and invalid indent payloads', async () => {
  const clientRes = await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: clientCookie,
    body: { tahap_perbaikan: 'SIAP_DIAMBIL' }
  });
  assert.equal(clientRes.status, 403);

  const wrongVendorRes = await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: otherVendorCookie,
    body: { tahap_perbaikan: 'SIAP_DIAMBIL' }
  });
  assert.equal(wrongVendorRes.status, 403);

  const wrongStatusRes = await api('/spk/spk-terbit/repair-stage', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: { tahap_perbaikan: 'SIAP_DIAMBIL' }
  });
  assert.equal(wrongStatusRes.status, 400);

  // Missing items
  const noItems = await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      tahap_perbaikan: 'MENUNGGU_SPAREPART',
      items: [],
      alasan_inden: 'INDEN_PUSAT',
      eta_part: '2026-12-10',
      revised_eta_selesai: '2026-12-12',
      status_fisik_kendaraan: 'MENGINAP_BENGKEL'
    }
  });
  assert.equal(noItems.status, 400);

  // Revised ETA earlier than ETA Part
  const badEta = await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      tahap_perbaikan: 'MENUNGGU_SPAREPART',
      items: ['Modul pintu geser kiri'],
      alasan_inden: 'INDEN_PUSAT',
      eta_part: '2026-12-10',
      revised_eta_selesai: '2026-12-08',
      status_fisik_kendaraan: 'MENGINAP_BENGKEL'
    }
  });
  assert.equal(badEta.status, 400);
});

test('multi-pause MENUNGGU_SPAREPART + auto-close on SELESAI computes exact 3-metric SLA separation', async () => {
  // Pause 1: 2026-12-02 .. 2026-12-06 (4 hari)
  const pause1 = await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      tahap_perbaikan: 'MENUNGGU_SPAREPART',
      items: ['Modul pintu geser kiri', 'Motor kipas'],
      alasan_inden: 'INDEN_PUSAT',
      eta_part: '2026-12-05',
      revised_eta_selesai: '2026-12-07',
      status_fisik_kendaraan: 'MENGINAP_BENGKEL',
      tanggal_mulai: '2026-12-02',
      catatan: 'Order ke distributor Jakarta'
    }
  });
  assert.equal(pause1.status, 200);
  assert.equal(pause1.body.tahap_perbaikan, 'MENUNGGU_SPAREPART');
  assert.equal(pause1.body.indent_info.status_fisik_kendaraan, 'MENGINAP_BENGKEL');
  assert.equal(pause1.body.riwayat_tahap_perbaikan.length, 1);

  // Resume 1: 2026-12-06
  const resume1 = await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      tahap_perbaikan: 'DIKERJAKAN',
      tanggal_tiba: '2026-12-06',
      catatan: 'Modul pintu tiba, lanjut pemasangan'
    }
  });
  assert.equal(resume1.status, 200);
  assert.equal(resume1.body.tahap_perbaikan, 'DIKERJAKAN');
  assert.equal(resume1.body.indent_info, null);
  assert.equal(resume1.body.riwayat_tahap_perbaikan[0].durasi_hari, 4);

  // Pause 2: 2026-12-08 (dibiarkan terbuka lalu ditutup otomatis saat SELESAI pada 2026-12-12 => 4 hari)
  const pause2 = await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      tahap_perbaikan: 'MENUNGGU_SPAREPART',
      items: ['Sensor pintu'],
      alasan_inden: 'STOK_KOSONG_LOKAL',
      eta_part: '2026-12-11',
      revised_eta_selesai: '2026-12-12',
      status_fisik_kendaraan: 'DIPAKAI_SEMENTARA',
      tanggal_mulai: '2026-12-08'
    }
  });
  assert.equal(pause2.status, 200);

  // Finish repair on 2026-12-12 (Masuk 2026-12-01 -> Total Downtime = 11 hari, Tunggu Part = 4 + 4 = 8 hari, Active Repair = 3 hari)
  const finishRes = await api('/spk/spk-repair/transition', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      targetStatus: 'SELESAI',
      tanggalMasukBengkel: '2026-12-01',
      tanggalSelesaiBengkel: '2026-12-12',
      garansiNilai: 3,
      garansiSatuan: 'BULAN',
      tabelPekerjaan: [
        { jenisPekerjaan: 'Modul pintu geser kiri', satuan: 'pcs', kuantitas: '1', biayaSparepart: 1000000, biayaJasa: 100000 }
      ]
    }
  });
  assert.equal(finishRes.status, 200);
  assert.equal(finishRes.body.status, 'SELESAI');
  assert.equal(finishRes.body.indent_info, null);

  const sla = computeSlaMetrics(finishRes.body);
  assert.equal(sla.totalDowntimeDays, 11);
  assert.equal(sla.partsWaitingDays, 8);
  assert.equal(sla.activeRepairDays, 3);
  assert.equal(auditLogs.some((l) => l.aksi === 'UPDATE_REPAIR_STAGE'), true);
});

test('SIAP_DIAMBIL sub-status & queue-status confirmation + auto-clear on START_REPAIR', async () => {
  // SIAP_DIAMBIL on spk-repair
  const readyRes = await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      tahap_perbaikan: 'SIAP_DIAMBIL',
      catatan: 'Unit sudah selesai uji jalan, siap diambil sopir'
    }
  });
  assert.equal(readyRes.status, 200);
  assert.equal(readyRes.body.tahap_perbaikan, 'SIAP_DIAMBIL');

  // Queue status rejected on DALAM_PERBAIKAN
  const badQueueState = await api('/spk/spk-repair/queue-status', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: { status_antrean: 'UNIT_BELUM_DIANTAR' }
  });
  assert.equal(badQueueState.status, 400);

  // Queue status allowed on SPK_TERBIT
  const queueOk = await api('/spk/spk-terbit/queue-status', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      status_antrean: 'UNIT_BELUM_DIANTAR',
      catatan_antrean: 'Sopir menjadwalkan antar mobil besok pagi'
    }
  });
  assert.equal(queueOk.status, 200);
  assert.equal(queueOk.body.status_antrean, 'UNIT_BELUM_DIANTAR');
  assert.equal(auditLogs.some((l) => l.aksi === 'UPDATE_QUEUE_STATUS'), true);

  // Start repair clears queue status automatically
  const startRes = await api('/spk/spk-terbit/transition', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      targetStatus: 'DALAM_PERBAIKAN',
      tanggalMasukBengkel: '2026-12-15'
    }
  });
  assert.equal(startRes.status, 200);
  assert.equal(startRes.body.status, 'DALAM_PERBAIKAN');
  assert.equal(startRes.body.status_antrean, null);
  assert.equal(startRes.body.catatan_antrean, null);
  assert.equal(startRes.body.tahap_perbaikan, 'DIKERJAKAN');
});

test('CSV export includes separated SLA columns, tahap perbaikan, status fisik, ETA part, and sub-status filters', async () => {
  // Set spk-repair to MENUNGGU_SPAREPART
  await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      tahap_perbaikan: 'MENUNGGU_SPAREPART',
      items: ['Modul pintu'],
      alasan_inden: 'PENGIRIMAN_LUAR_KOTA',
      eta_part: '2026-12-18',
      revised_eta_selesai: '2026-12-20',
      status_fisik_kendaraan: 'MENGINAP_BENGKEL',
      tanggal_mulai: '2026-12-03'
    }
  });

  const csvAll = await api('/spk/export/csv?status=MENUNGGU_SPAREPART', { cookie: adminCookie });
  assert.equal(csvAll.status, 200);
  assert.match(csvAll.text, /Tahap Perbaikan/);
  assert.match(csvAll.text, /Total Downtime \(Hari\)/);
  assert.match(csvAll.text, /Durasi Tunggu Part \(Hari\)/);
  assert.match(csvAll.text, /Durasi Tunggu Jemput \(Hari\)/);
  assert.match(csvAll.text, /Active Repair Time \(Hari\)/);
  assert.match(csvAll.text, /Status Fisik Kendaraan/);
  assert.match(csvAll.text, /ETA Part/);
  assert.match(csvAll.text, /MENUNGGU_SPAREPART/);
  assert.match(csvAll.text, /MENGINAP_BENGKEL/);
  assert.match(csvAll.text, /2026-12-18/);
  assert.doesNotMatch(csvAll.text, /426\/RT\/P-Kend\/2026/);
});

test('UPDATE_ETA preserves started_at & logs eta_history, and SIAP_DIAMBIL pickup wait excludes from Active Repair Time', async () => {
  // Start indent on 2026-12-02 (initial ETA 2026-12-04)
  const p1 = await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      tahap_perbaikan: 'MENUNGGU_SPAREPART',
      items: ['Sensor ABS'],
      alasan_inden: 'INDEN_PUSAT',
      eta_part: '2026-12-04',
      revised_eta_selesai: '2026-12-05',
      status_fisik_kendaraan: 'MENGINAP_BENGKEL',
      tanggal_mulai: '2026-12-02'
    }
  });
  assert.equal(p1.status, 200);

  // Update ETA to 2026-12-06 (reason recorded, started_at preserved!)
  const upd = await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      tahap_perbaikan: 'UPDATE_ETA',
      eta_part: '2026-12-06',
      revised_eta_selesai: '2026-12-07',
      catatan: 'Pengiriman tertunda kurir'
    }
  });
  assert.equal(upd.status, 200);
  assert.equal(upd.body.indent_info.started_at, '2026-12-02');
  assert.equal(upd.body.indent_info.eta_part, '2026-12-06');
  assert.equal(upd.body.indent_info.eta_history.length, 1);
  assert.equal(upd.body.indent_info.eta_history[0].prev_eta_part, '2026-12-04');
  assert.equal(auditLogs.some((l) => l.aksi === 'UPDATE_INDENT_ETA'), true);

  // Resume on 2026-12-05 (3 days parts waiting)
  await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: { tahap_perbaikan: 'DIKERJAKAN', tanggal_tiba: '2026-12-05' }
  });

  // Mark SIAP_DIAMBIL on 2026-12-09 (2 days waiting driver pickup until SELESAI on 2026-12-11)
  await api('/spk/spk-repair/repair-stage', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: { tahap_perbaikan: 'SIAP_DIAMBIL', tanggal_tiba: '2026-12-09', catatan: 'Siap diambil di bengkel' }
  });

  // Finish on 2026-12-11 (Masuk 2026-12-01 -> Total = 10d, Tunggu Part = 3d, Tunggu Jemput = 2d => Active Repair = 5d!)
  const fin = await api('/spk/spk-repair/transition', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      targetStatus: 'SELESAI',
      tanggalMasukBengkel: '2026-12-01',
      tanggalSelesaiBengkel: '2026-12-11',
      garansiSatuan: 'TANPA_GARANSI',
      nomor_nota: 'INV-NOMOR-ONLY-001',
      tanggal_nota: '2026-12-11',
      tabelPekerjaan: [{ jenisPekerjaan: 'Sensor ABS', satuan: 'pcs', kuantitas: '1', biayaSparepart: 500000 }]
    }
  });
  assert.equal(fin.status, 200);
  const sla = computeSlaMetrics(fin.body);
  assert.equal(sla.totalDowntimeDays, 10);
  assert.equal(sla.partsWaitingDays, 3);
  assert.equal(sla.pickupWaitingDays, 2);
  assert.equal(sla.activeRepairDays, 5);

  // Explicit Audit Gate check: nomor_nota filled WITHOUT nota_url still blocks ARSIP (400)
  const blockedArchive = await api('/spk/spk-repair/transition', {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'ARSIP', konfirmasi_serah_terima: true }
  });
  assert.equal(blockedArchive.status, 400);
  assert.match(blockedArchive.body.error, /Nota Perbaikan wajib diunggah/);
});

test('DIJADWALKAN queue status requires tanggal_rencana_masuk and Change Order persists foto_temuan_url', async () => {
  const missingDate = await api('/spk/spk-terbit/queue-status', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: { status_antrean: 'DIJADWALKAN' }
  });
  assert.equal(missingDate.status, 400);

  const okQueue = await api('/spk/spk-terbit/queue-status', {
    method: 'PATCH',
    cookie: vendorCookie,
    body: { status_antrean: 'DIJADWALKAN', tanggal_rencana_masuk: '2026-12-31', catatan_antrean: 'Pukul 09.00' }
  });
  assert.equal(okQueue.status, 200);
  assert.equal(okQueue.body.tanggal_rencana_masuk, '2026-12-31');

  // Change order with foto_temuan_url
  const coRes = await api('/spk/spk-repair/change-orders', {
    method: 'POST',
    cookie: vendorCookie,
    body: {
      alasan_tambahan: 'Seal transmisi bocor parah',
      foto_temuan_url: 'https://res.cloudinary.com/demo/image/upload/seal-bocor.jpg',
      items: [{ jenisPekerjaan: 'Seal transmisi', satuan: 'pcs', kuantitas: '1', biayaSparepart: 300000 }]
    }
  });
  assert.equal(coRes.status, 201);
  assert.equal(coRes.body.change_orders[0].foto_temuan_url, 'https://res.cloudinary.com/demo/image/upload/seal-bocor.jpg');
});
