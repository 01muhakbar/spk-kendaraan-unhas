const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Sequelize, Op } = require('sequelize');

const sequelize = new Sequelize('test', 'test', 'test', { dialect: 'mysql', logging: false });
const databasePath = require.resolve('../config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: sequelize };

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'test-p2-change-order-chat-bulk-jwt-2026';

const models = require('../models');
const { signAccessToken } = require('../middleware/auth');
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
    // raw text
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
    id: 'admin-p2',
    nama_lengkap: 'Admin Rektorat',
    email: 'admin.p2@unhas.ac.id',
    role: 'ADMIN',
    status_akun: 'ACTIVE'
  };
  const vendorUser = {
    id: 'vendor-p2',
    nama_lengkap: 'Staff IBM',
    email: 'vendor.p2@ibm.co.id',
    role: 'VENDOR',
    status_akun: 'ACTIVE',
    bengkel_id: 'bengkel-ibm-1'
  };
  const otherVendorUser = {
    id: 'vendor-other-p2',
    nama_lengkap: 'Bengkel Lain',
    email: 'other.p2@example.com',
    role: 'VENDOR',
    status_akun: 'ACTIVE',
    bengkel_id: 'bengkel-lain-2'
  };
  const clientUser = {
    id: 'client-p2',
    nama_lengkap: 'Sopir Uji',
    email: 'sopir.p2@unhas.ac.id',
    role: 'CLIENT',
    status_akun: 'ACTIVE',
    kendaraan_id: 'veh-p2'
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
    id: 'veh-p2',
    nomor_polisi: 'DD 1750 KQ',
    merek_type: 'Toyota Innova G',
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
    ['spk-co', makeRow({
      id: 'spk-co',
      nomorSPK: '430/RT/P-Kend/2026',
      nomorUrut: 430,
      tahun: 2026,
      status: 'DALAM_PERBAIKAN',
      tahap_perbaikan: 'DIKERJAKAN',
      change_orders: null,
      chat_meta: null,
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Ganti Oli'],
      tabelPekerjaan: [{ jenisPekerjaan: 'Ganti Oli', satuan: 'liter', kuantitas: '4', biayaSparepart: 400000, jasaService: 40000, jumlah: 440000 }],
      tanggalLaporan: '2026-12-20',
      tanggalPersetujuan: '2026-12-20',
      tanggalMasukBengkel: '2026-12-21',
      tanggalSelesaiBengkel: null,
      nota_url: null,
      rincian_biaya: null,
      override_tanpa_nota: false,
      created_by: clientUser.id
    })],
    ['spk-ready-1', makeRow({
      id: 'spk-ready-1',
      nomorSPK: '431/RT/P-Kend/2026',
      nomorUrut: 431,
      tahun: 2026,
      status: 'SELESAI',
      tahap_perbaikan: 'DIKERJAKAN',
      change_orders: null,
      chat_meta: null,
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Kampas rem'],
      tabelPekerjaan: [],
      tanggalLaporan: '2026-12-18',
      tanggalPersetujuan: '2026-12-18',
      tanggalMasukBengkel: '2026-12-19',
      tanggalSelesaiBengkel: '2026-12-20',
      nota_url: 'https://res.cloudinary.com/demo/image/upload/nota-431.jpg',
      nomor_nota: 'INV-431',
      rincian_biaya: { grandTotal: 550000, subtotalSparepart: 500000, subtotalJasa: 50000 },
      override_tanpa_nota: false,
      created_by: clientUser.id
    })],
    ['spk-ready-2', makeRow({
      id: 'spk-ready-2',
      nomorSPK: '432/RT/P-Kend/2026',
      nomorUrut: 432,
      tahun: 2026,
      status: 'SELESAI',
      tahap_perbaikan: 'DIKERJAKAN',
      change_orders: null,
      chat_meta: null,
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Aki'],
      tabelPekerjaan: [],
      tanggalLaporan: '2026-12-19',
      tanggalPersetujuan: '2026-12-19',
      tanggalMasukBengkel: '2026-12-19',
      tanggalSelesaiBengkel: '2026-12-20',
      nota_url: 'https://res.cloudinary.com/demo/image/upload/nota-432.jpg',
      nomor_nota: 'INV-432',
      rincian_biaya: { grandTotal: 1100000, subtotalSparepart: 1000000, subtotalJasa: 100000 },
      override_tanpa_nota: false,
      created_by: clientUser.id
    })],
    ['spk-no-nota', makeRow({
      id: 'spk-no-nota',
      nomorSPK: '433/RT/P-Kend/2026',
      nomorUrut: 433,
      tahun: 2026,
      status: 'SELESAI',
      tahap_perbaikan: 'DIKERJAKAN',
      change_orders: null,
      chat_meta: null,
      vehicleId: vehicleA.id,
      vendorId: vendorIBM.id,
      vehicle: vehicleA,
      vendor: vendorIBM,
      daftarKerusakan: ['Busi'],
      tabelPekerjaan: [],
      tanggalLaporan: '2026-12-19',
      tanggalPersetujuan: '2026-12-19',
      tanggalMasukBengkel: '2026-12-19',
      tanggalSelesaiBengkel: '2026-12-20',
      nota_url: null,
      rincian_biaya: { grandTotal: 220000 },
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
      if (where?.id && where.id[Op.in] && !where.id[Op.in].includes(s.id)) continue;
      if (where?.vendorId !== undefined && s.vendorId !== where.vendorId) continue;
      if (where?.tahap_perbaikan !== undefined && s.tahap_perbaikan !== where.tahap_perbaikan) continue;
      if (where?.status) {
        if (typeof where.status === 'string' && s.status !== where.status) continue;
        if (where.status[Op.in] && !where.status[Op.in].includes(s.status)) continue;
        if (where.status[Op.notIn] && where.status[Op.notIn].includes(s.status)) continue;
      }
      list.push(s);
    }
    return list;
  });
  mock.method(models.AuditLog, 'create', async (entry) => {
    const created = { id: `log-${auditLogs.length + 1}`, created_at: new Date(), ...entry };
    auditLogs.push(created);
    return created;
  });
  mock.method(models.AuditLog, 'findAll', async ({ where } = {}) => (
    auditLogs.filter((a) => {
      if (where?.entitas && a.entitas !== where.entitas) return false;
      if (where?.entitas_id && a.entitas_id !== where.entitas_id) return false;
      if (where?.aksi && a.aksi !== where.aksi) return false;
      return true;
    })
  ));
});

test('Change Order workflow enforces > Rp 2.000.000 pejabat verification, auto-merges Lembar 5, and tracks audit logs', async () => {
  // CLIENT & wrong VENDOR rejected
  const clientRes = await api('/spk/spk-co/change-orders', {
    method: 'POST',
    cookie: clientCookie,
    body: { alasan_tambahan: 'Test', items: [{ jenisPekerjaan: 'Part', biayaSparepart: 100000 }] }
  });
  assert.equal(clientRes.status, 403);

  const otherVendorRes = await api('/spk/spk-co/change-orders', {
    method: 'POST',
    cookie: otherVendorCookie,
    body: { alasan_tambahan: 'Test', items: [{ jenisPekerjaan: 'Part', biayaSparepart: 100000 }] }
  });
  assert.equal(otherVendorRes.status, 403);

  // VENDOR submits high-value Change Order (> Rp 2.000.000: 2.500.000 + 10% jasa 250.000 = 2.750.000)
  const createRes = await api('/spk/spk-co/change-orders', {
    method: 'POST',
    cookie: vendorCookie,
    body: {
      alasan_tambahan: 'Kompresor AC rusak berat saat pembongkaran',
      items: [
        { jenisPekerjaan: 'Kompresor AC Innova', kuantitas: '1', satuan: 'unit', biayaSparepart: 2500000 }
      ]
    }
  });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.tahap_perbaikan, 'MENUNGGU_PERSETUJUAN');
  assert.equal(createRes.body.change_orders.length, 1);
  const co = createRes.body.change_orders[0];
  assert.equal(co.totalEstimasi, 2750000);
  assert.equal(co.butuhVerifikasiPejabat, true);
  assert.equal(co.status, 'PENDING');

  // VENDOR cannot approve own CO (403)
  const vendorApprove = await api(`/spk/spk-co/change-orders/${co.id}`, {
    method: 'PATCH',
    cookie: vendorCookie,
    body: { decision: 'APPROVED', pejabat_verified: true }
  });
  assert.equal(vendorApprove.status, 403);

  // ADMIN approve without pejabat_verified fails with 400
  const unverifiedApprove = await api(`/spk/spk-co/change-orders/${co.id}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { decision: 'APPROVED', pejabat_verified: false }
  });
  assert.equal(unverifiedApprove.status, 400);
  assert.match(unverifiedApprove.body.error, /Rp 2\.000\.000/);

  // ADMIN approve WITH pejabat_verified succeeds, merges into tabelPekerjaan, restores tahap_perbaikan
  const approved = await api(`/spk/spk-co/change-orders/${co.id}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      decision: 'APPROVED',
      pejabat_verified: true,
      merge_to_tabel: true,
      decision_note: 'Disetujui Kasubdit Sarana Prasarana'
    }
  });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.tahap_perbaikan, 'DIKERJAKAN');
  assert.equal(approved.body.change_orders[0].status, 'APPROVED');
  assert.equal(approved.body.change_orders[0].pejabat_verified, true);
  assert.equal(approved.body.tabelPekerjaan.length, 2);
  assert.equal(approved.body.tabelPekerjaan[1].jenisPekerjaan, 'Kompresor AC Innova');
  assert.equal(approved.body.rincian_biaya.grandTotal, 3190000); // 440.000 + 2.750.000
  assert.equal(auditLogs.some((l) => l.aksi === 'CHANGE_ORDER_REQUEST'), true);
  assert.equal(auditLogs.some((l) => l.aksi === 'CHANGE_ORDER_APPROVE'), true);

  // Second CO rejected requires decision_note
  const create2 = await api('/spk/spk-co/change-orders', {
    method: 'POST',
    cookie: vendorCookie,
    body: {
      alasan_tambahan: 'Tambahan karpet dasar',
      items: [{ jenisPekerjaan: 'Karpet Dasar', kuantitas: '1', satuan: 'set', biayaSparepart: 500000 }]
    }
  });
  assert.equal(create2.status, 201);
  const co2 = create2.body.change_orders[1];
  assert.equal(co2.butuhVerifikasiPejabat, false);

  const rejectNoReason = await api(`/spk/spk-co/change-orders/${co2.id}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { decision: 'REJECTED', decision_note: '' }
  });
  assert.equal(rejectNoReason.status, 400);

  const rejectOk = await api(`/spk/spk-co/change-orders/${co2.id}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { decision: 'REJECTED', decision_note: 'Tidak mendesak, ditunda bulan depan' }
  });
  assert.equal(rejectOk.status, 200);
  assert.equal(rejectOk.body.change_orders[1].status, 'REJECTED');
  assert.equal(rejectOk.body.tahap_perbaikan, 'DIKERJAKAN');
});

test('2-way communication updates unread counters per role and clears on /vendor-notes/read', async () => {
  // VENDOR sends note -> unread_admin becomes 1, unread_vendor stays 0
  const vNote = await api('/spk/spk-co/vendor-note', {
    method: 'POST',
    cookie: vendorCookie,
    body: { catatan_kendala: 'Mohon konfirmasi pengantaran kunci cadangan' }
  });
  assert.equal(vNote.status, 201);
  assert.equal(vNote.body.penulis_role, 'VENDOR');
  assert.equal(vNote.body.chat_meta.unread_admin, 1);
  assert.equal(vNote.body.chat_meta.unread_vendor, 0);

  // ADMIN marks read -> unread_admin becomes 0
  const adminRead = await api('/spk/spk-co/vendor-notes/read', {
    method: 'POST',
    cookie: adminCookie
  });
  assert.equal(adminRead.status, 200);
  assert.equal(adminRead.body.chat_meta.unread_admin, 0);

  // ADMIN replies via /admin-note -> unread_vendor becomes 1, unread_admin stays 0
  const aNote = await api('/spk/spk-co/admin-note', {
    method: 'POST',
    cookie: adminCookie,
    body: { catatan_kendala: 'Kunci cadangan sedang diantar sopir pukul 14.00 WITA' }
  });
  assert.equal(aNote.status, 201);
  assert.equal(aNote.body.penulis_role, 'ADMIN');
  assert.equal(aNote.body.chat_meta.unread_vendor, 1);
  assert.equal(aNote.body.chat_meta.unread_admin, 0);

  // GET /vendor-notes merges both ADMIN & VENDOR notes with role metadata
  const listRes = await api('/spk/spk-co/vendor-notes', { cookie: vendorCookie });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.length, 2);
  assert.equal(listRes.body.some((n) => n.penulis_role === 'ADMIN'), true);
  assert.equal(listRes.body.some((n) => n.penulis_role === 'VENDOR'), true);

  // VENDOR marks read -> unread_vendor becomes 0
  const vendorRead = await api('/spk/spk-co/vendor-notes/read', {
    method: 'POST',
    cookie: vendorCookie
  });
  assert.equal(vendorRead.status, 200);
  assert.equal(vendorRead.body.chat_meta.unread_vendor, 0);
});

test('POST /spk/bulk-archive enforces strict nota audit gate and GET /export/csv?ids= exports selected rows only', async () => {
  // Rejects batch containing SPK without nota (zero partial mutation)
  const blockedRes = await api('/spk/bulk-archive', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      ids: ['spk-ready-1', 'spk-no-nota'],
      konfirmasi_serah_terima: true
    }
  });
  assert.equal(blockedRes.status, 400);
  assert.match(blockedRes.body.error, /433\/RT\/P-Kend\/2026/);
  assert.equal(spkStore.get('spk-ready-1').status, 'SELESAI'); // atomic: not mutated!

  // Rejects without konfirmasi_serah_terima
  const noConfirm = await api('/spk/bulk-archive', {
    method: 'POST',
    cookie: adminCookie,
    body: { ids: ['spk-ready-1', 'spk-ready-2'], konfirmasi_serah_terima: false }
  });
  assert.equal(noConfirm.status, 400);

  // Succeeds when ALL selected SPKs are SELESAI + have nota_url
  const okRes = await api('/spk/bulk-archive', {
    method: 'POST',
    cookie: adminCookie,
    body: { ids: ['spk-ready-1', 'spk-ready-2'], konfirmasi_serah_terima: true }
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.archivedCount, 2);
  assert.equal(spkStore.get('spk-ready-1').status, 'ARSIP');
  assert.equal(spkStore.get('spk-ready-2').status, 'ARSIP');
  assert.equal(auditLogs.some((l) => l.aksi === 'BULK_ARCHIVE_SPK'), true);

  // Selected IDs CSV export includes only requested ID and CO columns
  const csvSelected = await api('/spk/export/csv?ids=spk-ready-1', { cookie: vendorCookie });
  assert.equal(csvSelected.status, 200);
  assert.match(csvSelected.text, /Pengajuan Tambahan Pending/);
  assert.match(csvSelected.text, /Biaya Tambahan Disetujui \(Rp\)/);
  assert.match(csvSelected.text, /431\/RT\/P-Kend\/2026/);
  assert.doesNotMatch(csvSelected.text, /432\/RT\/P-Kend\/2026/);
});
