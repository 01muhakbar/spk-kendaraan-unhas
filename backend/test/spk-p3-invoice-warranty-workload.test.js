const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Sequelize, Op } = require('sequelize');

const sequelize = new Sequelize('test', 'test', 'test', { dialect: 'mysql', logging: false });
const databasePath = require.resolve('../config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: sequelize };

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'test-p3-invoice-warranty-workload-jwt-2026';

const models = require('../models');
const { signAccessToken } = require('../middleware/auth');
const app = require('../index');

let server;
let base;
let adminCookie;
let vendorCookie;
let otherVendorCookie;
let spkStore;
let vendorStore;
let batchStore;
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
    // raw CSV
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
  batchStore = new Map();

  const adminUser = {
    id: 'admin-p3',
    nama_lengkap: 'Admin Rektorat',
    email: 'admin.p3@unhas.ac.id',
    role: 'ADMIN',
    status_akun: 'ACTIVE'
  };
  const vendorUser = {
    id: 'vendor-p3',
    nama_lengkap: 'Staff IBM',
    email: 'vendor.p3@ibm.co.id',
    role: 'VENDOR',
    status_akun: 'ACTIVE',
    bengkel_id: 'bengkel-ibm-1'
  };
  const otherVendorUser = {
    id: 'vendor-other-p3',
    nama_lengkap: 'Bengkel Lain',
    email: 'other.p3@example.com',
    role: 'VENDOR',
    status_akun: 'ACTIVE',
    bengkel_id: 'bengkel-lain-2'
  };

  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  vendorCookie = `access_token=${signAccessToken(vendorUser)}`;
  otherVendorCookie = `access_token=${signAccessToken(otherVendorUser)}`;

  const users = new Map([
    [adminUser.id, adminUser],
    [vendorUser.id, vendorUser],
    [otherVendorUser.id, otherVendorUser]
  ]);

  const vehicleA = {
    id: 'veh-p3',
    nomor_polisi: 'DD 1746 XBB',
    merek_type: 'BYD ME-60',
    jenis_kendaraan: 'Mobil Penumpang',
    unit_kerja: 'DSTI',
    nama_sopir: 'Prof Niswar',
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
    ['spk-arsip-1', makeRow({
      id: 'spk-arsip-1',
      nomorSPK: '440/RT/P-Kend/2026',
      nomorUrut: 440,
      tahun: 2026,
      status: 'ARSIP',
      tahap_perbaikan: 'DIKERJAKAN',
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Kompresor AC'],
      tabelPekerjaan: [{ jenisPekerjaan: 'Ganti Kompresor AC', satuan: 'unit', kuantitas: '1', biayaSparepart: 2000000, jasaService: 200000, jumlah: 2200000 }],
      tanggalLaporan: '2026-12-01',
      tanggalPersetujuan: '2026-12-01',
      tanggalMasukBengkel: '2026-12-02',
      tanggalSelesaiBengkel: '2026-12-05',
      masaGaransi: '3 Bulan (s.d. 5 Mar 2027)',
      tanggalBerakhirGaransi: '2099-03-05',
      nota_url: 'https://res.cloudinary.com/demo/image/upload/nota-440.jpg',
      nomor_nota: 'INV-440',
      rincian_biaya: { subtotalSparepart: 2000000, subtotalJasa: 200000, grandTotal: 2200000 },
      invoice_batch_id: null,
      status_pembayaran: null,
      parent_spk_id: null,
      is_warranty_claim: false,
      deletedAt: null
    })],
    ['spk-arsip-2', makeRow({
      id: 'spk-arsip-2',
      nomorSPK: '441/RT/P-Kend/2026',
      nomorUrut: 441,
      tahun: 2026,
      status: 'ARSIP',
      tahap_perbaikan: 'DIKERJAKAN',
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Kampas Rem'],
      tabelPekerjaan: [{ jenisPekerjaan: 'Kampas Rem', satuan: 'set', kuantitas: '1', biayaSparepart: 500000, jasaService: 50000, jumlah: 550000 }],
      tanggalLaporan: '2026-12-10',
      tanggalPersetujuan: '2026-12-10',
      tanggalMasukBengkel: '2026-12-11',
      tanggalSelesaiBengkel: '2026-12-12',
      masaGaransi: 'Tanpa Garansi',
      tanggalBerakhirGaransi: '2020-01-01', // expired warranty
      nota_url: 'https://res.cloudinary.com/demo/image/upload/nota-441.jpg',
      nomor_nota: 'INV-441',
      rincian_biaya: { subtotalSparepart: 500000, subtotalJasa: 50000, grandTotal: 550000 },
      invoice_batch_id: null,
      status_pembayaran: null,
      parent_spk_id: null,
      is_warranty_claim: false,
      deletedAt: null
    })],
    ['spk-active-indent', makeRow({
      id: 'spk-active-indent',
      nomorSPK: '442/RT/P-Kend/2026',
      nomorUrut: 442,
      tahun: 2026,
      status: 'DALAM_PERBAIKAN',
      tahap_perbaikan: 'MENUNGGU_SPAREPART',
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Motor kipas'],
      tabelPekerjaan: [],
      tanggalLaporan: '2026-12-20',
      tanggalPersetujuan: '2026-12-20',
      tanggalMasukBengkel: '2026-12-21',
      is_warranty_claim: false,
      deletedAt: null
    })],
    ['spk-ready-pickup', makeRow({
      id: 'spk-ready-pickup',
      nomorSPK: '443/RT/P-Kend/2026',
      nomorUrut: 443,
      tahun: 2026,
      status: 'DALAM_PERBAIKAN',
      tahap_perbaikan: 'SIAP_DIAMBIL',
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Service AC'],
      tabelPekerjaan: [],
      tanggalLaporan: '2026-12-22',
      tanggalPersetujuan: '2026-12-22',
      tanggalMasukBengkel: '2026-12-23',
      is_warranty_claim: false,
      deletedAt: null
    })],
    ['spk-terbit-wait', makeRow({
      id: 'spk-terbit-wait',
      nomorSPK: '444/RT/P-Kend/2026',
      nomorUrut: 444,
      tahun: 2026,
      status: 'SPK_TERBIT',
      tahap_perbaikan: 'DIKERJAKAN',
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Ganti Oli'],
      tabelPekerjaan: [],
      tanggalLaporan: '2026-12-25',
      tanggalPersetujuan: '2026-12-25',
      is_warranty_claim: false,
      deletedAt: null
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
  mock.method(models.SystemSetting, 'findAll', async () => []);
  mock.method(models.SPK, 'findByPk', async (id) => spkStore.get(id) || null);
  mock.method(models.SPK, 'max', async () => 444);
  mock.method(models.SPK, 'create', async (data) => {
    const created = makeRow({
      id: `spk-new-${spkStore.size + 1}`,
      vehicle: vehicleA,
      vendor: vendorIBM,
      deletedAt: null,
      ...data
    });
    spkStore.set(created.id, created);
    return created;
  });
  mock.method(models.SPK, 'findAll', async ({ where } = {}) => {
    const list = [];
    for (const s of spkStore.values()) {
      if (where?.vendorId) {
        if (typeof where.vendorId === 'string' && s.vendorId !== where.vendorId) continue;
        if (where.vendorId[Op.in] && !where.vendorId[Op.in].includes(s.vendorId)) continue;
      }
      if (where?.invoice_batch_id !== undefined && s.invoice_batch_id !== where.invoice_batch_id) continue;
      if (where?.is_warranty_claim !== undefined && Boolean(s.is_warranty_claim) !== Boolean(where.is_warranty_claim)) continue;
      if (where?.tanggalBerakhirGaransi && where.tanggalBerakhirGaransi[Op.gte]) {
        if (!s.tanggalBerakhirGaransi || s.tanggalBerakhirGaransi < where.tanggalBerakhirGaransi[Op.gte]) continue;
      }
      if (where?.status) {
        if (typeof where.status === 'string' && s.status !== where.status) continue;
        if (where.status[Op.in] && !where.status[Op.in].includes(s.status)) continue;
      }
      list.push(s);
    }
    return list;
  });
  mock.method(models.InvoiceBatch, 'findOne', async ({ where } = {}) => {
    for (const b of batchStore.values()) {
      if (where?.nomor_rekap && b.nomor_rekap === where.nomor_rekap) return b;
    }
    return null;
  });
  mock.method(models.InvoiceBatch, 'findByPk', async (id) => batchStore.get(id) || null);
  mock.method(models.InvoiceBatch, 'findAll', async ({ where } = {}) => {
    const list = [];
    for (const b of batchStore.values()) {
      if (where?.vendorId && b.vendorId !== where.vendorId) continue;
      list.push(b);
    }
    return list;
  });
  mock.method(models.InvoiceBatch, 'create', async (data) => {
    const created = makeRow({
      id: `batch-${batchStore.size + 1}`,
      vendor: vendorIBM,
      createdAt: new Date(),
      ...data
    });
    batchStore.set(created.id, created);
    return created;
  });
  mock.method(models.AuditLog, 'create', async (entry) => {
    auditLogs.push(entry);
    return entry;
  });
});

test('Invoice Batching workflow: create batch, prevent double-billing, verify, pay (LUNAS), reject-release, and CSV export', async () => {
  // Initial GET shows 2 eligible ARSIP SPKs totaling Rp 2.750.000
  const initRes = await api('/invoices', { cookie: vendorCookie });
  assert.equal(initRes.status, 200);
  assert.equal(initRes.body.eligibleSpks.length, 2);
  assert.equal(initRes.body.summary.siapDitagihTotal, 2750000);

  // Wrong vendor blocked (403)
  const wrongVendor = await api('/invoices', {
    method: 'POST',
    cookie: otherVendorCookie,
    body: { spkIds: ['spk-arsip-1'], nomor_rekap: 'INV-OTHER-001' }
  });
  assert.equal(wrongVendor.status, 403);

  // Non-ARSIP SPK blocked (400)
  const nonArsip = await api('/invoices', {
    method: 'POST',
    cookie: vendorCookie,
    body: { spkIds: ['spk-active-indent'], nomor_rekap: 'INV-BAD-001' }
  });
  assert.equal(nonArsip.status, 400);

  // VENDOR creates batch with 2 ARSIP SPKs
  const createRes = await api('/invoices', {
    method: 'POST',
    cookie: vendorCookie,
    body: {
      spkIds: ['spk-arsip-1', 'spk-arsip-2'],
      nomor_rekap: 'REKAP/IBM/2026-12/001',
      periode: '2026-12',
      tanggal_pengajuan: '2026-12-30',
      catatan_vendor: 'Rekap bulanan Desember'
    }
  });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.total_tagihan, 2750000);
  assert.equal(createRes.body.subtotal_sparepart, 2500000);
  assert.equal(createRes.body.subtotal_jasa, 250000);
  assert.equal(spkStore.get('spk-arsip-1').status_pembayaran, 'DIAJUKAN');
  const batchId = createRes.body.id;

  // Double-batching the same SPK is blocked (409)
  const dupSpk = await api('/invoices', {
    method: 'POST',
    cookie: vendorCookie,
    body: { spkIds: ['spk-arsip-1'], nomor_rekap: 'REKAP/IBM/2026-12/002' }
  });
  assert.equal(dupSpk.status, 409);

  // VENDOR cannot mark VERIFIKASI_KEUANGAN / LUNAS (403)
  assert.equal((await api(`/invoices/${batchId}/status`, {
    method: 'PATCH',
    cookie: vendorCookie,
    body: { status: 'VERIFIKASI_KEUANGAN' }
  })).status, 403);

  // ADMIN moves to VERIFIKASI_KEUANGAN
  const verRes = await api(`/invoices/${batchId}/status`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { status: 'VERIFIKASI_KEUANGAN', catatan_keuangan: 'Berkas lengkap, kirim ke PPK' }
  });
  assert.equal(verRes.status, 200);
  assert.equal(verRes.body.status, 'VERIFIKASI_KEUANGAN');
  assert.equal(spkStore.get('spk-arsip-1').status_pembayaran, 'VERIFIKASI_KEUANGAN');

  // LUNAS requires nomor_referensi_bayar & tanggal_bayar (400 if missing)
  assert.equal((await api(`/invoices/${batchId}/status`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { status: 'LUNAS' }
  })).status, 400);

  // ADMIN marks LUNAS with SP2D ref & transfer date
  const paidRes = await api(`/invoices/${batchId}/status`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      status: 'LUNAS',
      nomor_referensi_bayar: 'SP2D-UH-2026-9910',
      tanggal_bayar: '2026-12-30'
    }
  });
  assert.equal(paidRes.status, 200);
  assert.equal(paidRes.body.status, 'LUNAS');
  assert.equal(spkStore.get('spk-arsip-1').status_pembayaran, 'LUNAS');
  assert.equal(spkStore.get('spk-arsip-2').status_pembayaran, 'LUNAS');

  // Once LUNAS, batch is locked (400)
  assert.equal((await api(`/invoices/${batchId}/status`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { status: 'DITOLAK', catatan_keuangan: 'Coba ubah' }
  })).status, 400);

  // Export CSV includes batch ref & SPK items
  const csvRes = await api(`/invoices/${batchId}/export/csv`, { cookie: vendorCookie });
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.text, /REKAP\/IBM\/2026-12\/001/);
  assert.match(csvRes.text, /SP2D-UH-2026-9910/);
  assert.match(csvRes.text, /440\/RT\/P-Kend\/2026/);
});

test('Active Warranty list & Warranty Claim SPK (Rp 0 Non-Tagih) lifecycle without re-billing', async () => {
  // Active warranties returns spk-arsip-1 (2099) and excludes spk-arsip-2 (2020 expired)
  const activeRes = await api('/spk/active-warranties', { cookie: adminCookie });
  assert.equal(activeRes.status, 200);
  assert.equal(activeRes.body.length, 1);
  assert.equal(activeRes.body[0].id, 'spk-arsip-1');

  // Claim on expired warranty blocked (400)
  const expiredClaim = await api('/spk/spk-arsip-2/warranty-claim', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      daftarKerusakan: ['Kampas rem bunyi'],
      warranty_claim_reason: 'Sudah aus lagi'
    }
  });
  assert.equal(expiredClaim.status, 400);

  // VENDOR cannot issue warranty claim SPK (403)
  assert.equal((await api('/spk/spk-arsip-1/warranty-claim', {
    method: 'POST',
    cookie: vendorCookie,
    body: {
      daftarKerusakan: ['Kompresor AC bunyi'],
      warranty_claim_reason: 'Masih garansi'
    }
  })).status, 403);

  // ADMIN issues warranty claim SPK linked to spk-arsip-1
  const claimRes = await api('/spk/spk-arsip-1/warranty-claim', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      daftarKerusakan: ['Kompresor AC tidak dingin kembali'],
      warranty_claim_reason: 'AC tidak dingin 2 minggu setelah penggantian kompresor'
    }
  });
  assert.equal(claimRes.status, 201);
  assert.equal(claimRes.body.status, 'SPK_TERBIT');
  assert.equal(claimRes.body.is_warranty_claim, true);
  assert.equal(claimRes.body.parent_spk_id, 'spk-arsip-1');
  assert.equal(claimRes.body.status_pembayaran, 'KLAIM_GARANSI');
  const claimSpkId = claimRes.body.id;

  // Transition warranty claim SPK: SPK_TERBIT -> DALAM_PERBAIKAN -> SELESAI (Rp 0, no nota) -> ARSIP (no nota allowed!)
  assert.equal((await api(`/spk/${claimSpkId}/transition`, {
    method: 'PATCH',
    cookie: vendorCookie,
    body: { targetStatus: 'DALAM_PERBAIKAN', tanggalMasukBengkel: '2026-12-30' }
  })).status, 200);

  const finishClaim = await api(`/spk/${claimSpkId}/transition`, {
    method: 'PATCH',
    cookie: vendorCookie,
    body: {
      targetStatus: 'SELESAI',
      tanggalMasukBengkel: '2026-12-30',
      tanggalSelesaiBengkel: '2026-12-30',
      garansiSatuan: 'TANPA_GARANSI'
    }
  });
  assert.equal(finishClaim.status, 200);

  const archiveClaim = await api(`/spk/${claimSpkId}/transition`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { targetStatus: 'ARSIP', konfirmasi_serah_terima: true }
  });
  assert.equal(archiveClaim.status, 200);
  assert.equal(archiveClaim.body.status, 'ARSIP');
  assert.equal(archiveClaim.body.override_tanpa_nota, false);

  // Warranty claim SPK CANNOT be added into an Invoice Batch (400)
  const billClaim = await api('/invoices', {
    method: 'POST',
    cookie: vendorCookie,
    body: { spkIds: [claimSpkId], nomor_rekap: 'INV-CLAIM-NOPE' }
  });
  assert.equal(billClaim.status, 400);
  assert.match(billClaim.body.error, /Klaim Garansi/);
});

test('GET /api/v1/vendors enriches real-time workload capacity breakdown per vendor', async () => {
  const res = await api('/vendors', { cookie: adminCookie });
  assert.equal(res.status, 200);
  assert.equal(res.body.length, 1);
  const w = res.body[0].workload;
  assert.ok(w);
  assert.equal(w.waiting_entry, 1);       // spk-terbit-wait
  assert.equal(w.waiting_parts, 1);       // spk-active-indent
  assert.equal(w.ready_pickup, 1);        // spk-ready-pickup
  assert.equal(w.active_total, 2);        // indent + ready_pickup
  assert.equal(w.active_warranty_count, 1); // spk-arsip-1
});
