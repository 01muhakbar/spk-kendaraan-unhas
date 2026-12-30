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
const { closeAllLegalitasEventsClients } = require('../services/legalitasEventsHub');
const app = require('../index');

let server;
let base;
let adminCookie;
let clientCookie;
let vehicleStore;
let riwayatStore;
let spkStore;
let auditLogs;

const wrapVehicle = (raw) => {
  const row = { ...raw };
  return Object.assign(row, {
    async update(values) {
      Object.assign(row, values);
      vehicleStore.set(row.id, row);
      return row;
    }
  });
};

const wrapRiwayat = (raw) => {
  const row = { ...raw };
  return Object.assign(row, {
    async update(values) {
      Object.assign(row, values);
      riwayatStore.set(row.id, row);
      return row;
    },
    async destroy() {
      riwayatStore.delete(row.id);
    }
  });
};

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  closeAllLegalitasEventsClients();
  mock.restoreAll();
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

beforeEach(() => {
  closeAllLegalitasEventsClients();
  mock.restoreAll();
  vehicleStore = new Map();
  riwayatStore = new Map();
  spkStore = [];
  auditLogs = [];

  const adminUser = { id: 'admin-leg-1', nama_lengkap: 'Admin Rektorat', role: 'ADMIN', status_akun: 'ACTIVE' };
  const clientUser = { id: 'client-leg-1', nama_lengkap: 'Sopir', role: 'CLIENT', status_akun: 'ACTIVE' };
  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  clientCookie = `access_token=${signAccessToken(clientUser)}`;

  vehicleStore.set('v-1', {
    id: 'v-1',
    nomor_polisi: 'DD 1029 QJ',
    merek_type: 'Toyota Nav1 2.0 G A/T',
    jenis_kendaraan: 'Mb.Penumpang',
    nama_sopir: 'Kasmuddin',
    tgl_jatuh_tempo_pajak: '2026-10-15',
    tgl_jatuh_tempo_stnk: '2025-10-15', // already expired
    status_legalitas: 'EXPIRED'
  });
  vehicleStore.set('v-2', {
    id: 'v-2',
    nomor_polisi: 'DD 1041 UH',
    merek_type: 'Toyota Camry',
    jenis_kendaraan: 'Sedan',
    nama_sopir: 'Azlan',
    tgl_jatuh_tempo_pajak: '2026-10-15',
    tgl_jatuh_tempo_stnk: null,
    status_legalitas: 'EXPIRED'
  });

  riwayatStore.set('r-1', {
    id: 'r-1',
    vehicleId: 'v-1',
    jenis_pengurusan: 'PAJAK_1_TAHUN',
    tanggal_pembayaran: '2026-06-10',
    biaya_pengurusan: 1500000,
    bukti_dokumen_url: null,
    rincian_biaya: null,
    nomor_dokumen_biaya: null,
    digunakan_pada: null
  });

  spkStore.push(
    {
      id: 'spk-done-1',
      vehicleId: 'v-1',
      status: 'SELESAI',
      tanggalPersetujuan: '2026-05-12',
      rincian_biaya: [{ keterangan: 'Servis berkala', biaya: 2250000 }]
    },
    {
      id: 'spk-draft-1',
      vehicleId: 'v-1',
      status: 'PENGAJUAN',
      tanggalLaporan: '2026-05-15',
      rincian_biaya: [{ keterangan: 'Belum selesai', biaya: 9999999 }]
    }
  );

  mock.method(sequelize, 'transaction', async () => ({
    commit: async () => {},
    rollback: async () => {}
  }));
  mock.method(models.User, 'findByPk', async (id) => {
    if (id === adminUser.id) return adminUser;
    if (id === clientUser.id) return clientUser;
    return null;
  });
  mock.method(models.AuditLog, 'create', async (entry) => {
    auditLogs.push(entry);
    return entry;
  });
  mock.method(models.Vehicle, 'findAll', async () => [...vehicleStore.values()]);
  mock.method(models.Vehicle, 'findByPk', async (id) => {
    const row = vehicleStore.get(id);
    return row ? wrapVehicle(row) : null;
  });
  mock.method(models.RiwayatLegalitas, 'findAll', async () =>
    [...riwayatStore.values()].map((r) => ({ ...r, vehicle: vehicleStore.get(r.vehicleId) || null }))
  );
  mock.method(models.RiwayatLegalitas, 'findByPk', async (id) => {
    const row = riwayatStore.get(id);
    return row ? wrapRiwayat({ ...row, vehicle: vehicleStore.get(row.vehicleId) || null }) : null;
  });
  mock.method(models.RiwayatLegalitas, 'create', async (payload) => {
    const id = randomUUID();
    const row = { id, ...payload };
    riwayatStore.set(id, row);
    return wrapRiwayat(row);
  });
  mock.method(models.SPK, 'findAll', async () => spkStore);
});

async function api(path, { method = 'GET', body, cookie = adminCookie } = {}) {
  const headers = { Cookie: cookie };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { status: res.status, body: data };
}

test('POST /legalitas validates inputs with 400/409, recomputes accurate status_legalitas, and does not overwrite null STNK date', async () => {
  // Reject unsafe javascript: URL
  const xssUrl = await api('/legalitas', {
    method: 'POST',
    body: {
      vehicleId: 'v-1',
      jenisPengurusan: 'PAJAK_1_TAHUN',
      tanggalPembayaran: '2026-12-30',
      biayaPengurusan: 1000000,
      dokumenBuktiUrl: 'javascript:alert(1)'
    }
  });
  assert.equal(xssUrl.status, 400);

  // Reject duplicate new plate on PLAT_5_TAHUN (409)
  const dupPlate = await api('/legalitas', {
    method: 'POST',
    body: {
      vehicleId: 'v-1',
      jenisPengurusan: 'PLAT_5_TAHUN',
      nomorPolisiBaru: 'DD1041UH',
      tanggalPembayaran: '2026-12-30',
      biayaPengurusan: 2500000
    }
  });
  assert.equal(dupPlate.status, 409);

  // Paying PAJAK_1_TAHUN on v-1 where STNK is still expired (2025-10-15) keeps status EXPIRED instead of blindly forcing AKTIF
  const payPajakOnly = await api('/legalitas', {
    method: 'POST',
    body: {
      vehicleId: 'v-1',
      jenisPengurusan: 'PAJAK_1_TAHUN',
      tanggalPembayaran: '2026-12-30',
      biayaPengurusan: 1200000
    }
  });
  assert.equal(payPajakOnly.status, 201);
  assert.equal(payPajakOnly.body.vehicle.tgl_jatuh_tempo_pajak, '2027-10-15');
  assert.equal(payPajakOnly.body.vehicle.tgl_jatuh_tempo_stnk, '2025-10-15');
  assert.equal(payPajakOnly.body.vehicle.status_legalitas, 'EXPIRED');

  // Paying PAJAK_1_TAHUN on v-2 where STNK is null keeps STNK null (not overwritten with today!) and becomes AKTIF
  const payNullStnk = await api('/legalitas', {
    method: 'POST',
    body: {
      vehicleId: 'v-2',
      jenisPengurusan: 'PAJAK_1_TAHUN',
      tanggalPembayaran: '2026-12-30',
      biayaPengurusan: 1500000
    }
  });
  assert.equal(payNullStnk.status, 201);
  assert.equal(payNullStnk.body.vehicle.tgl_jatuh_tempo_pajak, '2027-10-15');
  assert.equal(payNullStnk.body.vehicle.tgl_jatuh_tempo_stnk, null);
  assert.equal(payNullStnk.body.vehicle.status_legalitas, 'AKTIF');
});

test('GET /legalitas/tco computes real SPK + Legalitas costs per year and filters by year', async () => {
  const tco2026 = await api('/legalitas/tco?year=2026');
  assert.equal(tco2026.status, 200);
  assert.equal(tco2026.body.summary.totalSpk, 2250000);
  assert.equal(tco2026.body.summary.totalLegalitas, 1500000);
  assert.equal(tco2026.body.summary.grandTotal, 3750000);
  assert.equal(tco2026.body.items.length, 1);
  assert.equal(tco2026.body.items[0].vehicle.nomor_polisi, 'DD 1029 QJ');

  const badYear = await api('/legalitas/tco?year=abc');
  assert.equal(badYear.status, 400);
});

test('PUT/DELETE /legalitas/:id record complete audit snapshots and stream SSE updates to ADMIN', async () => {
  const clientSse = await fetch(`${base}/legalitas/events`, { headers: { Cookie: clientCookie } });
  assert.equal(clientSse.status, 403);

  const controller = new AbortController();
  const sseRes = await fetch(`${base}/legalitas/events`, {
    headers: { Cookie: adminCookie },
    signal: controller.signal
  });
  assert.equal(sseRes.status, 200);

  const reader = sseRes.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const events = [];

  const pump = (async () => {
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';
        for (const chunk of chunks) {
          if (!chunk.trim() || chunk.startsWith(':')) continue;
          const eventMatch = chunk.match(/^event:\s*(.+)$/m);
          const dataMatch = chunk.match(/^data:\s*(.+)$/m);
          if (eventMatch && dataMatch) {
            events.push({ event: eventMatch[1].trim(), data: JSON.parse(dataMatch[1]) });
          }
        }
      }
    } catch {
      // closed
    }
  })();

  try {
    for (let i = 0; i < 40; i++) {
      if (events.some((e) => e.event === 'connected')) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    assert.ok(events.some((e) => e.event === 'connected'));

    const putRes = await api('/legalitas/r-1', {
      method: 'PUT',
      body: {
        jenisPengurusan: 'PAJAK_1_TAHUN',
        tanggalPembayaran: '2026-06-11',
        biayaPengurusan: 1750000
      }
    });
    assert.equal(putRes.status, 200);
    assert.equal(auditLogs.at(-1).detail_perubahan.sebelum.biaya_pengurusan, 1500000);
    assert.equal(auditLogs.at(-1).detail_perubahan.sesudah.biaya_pengurusan, 1750000);

    const delRes = await api('/legalitas/r-1', { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    assert.equal(auditLogs.at(-1).aksi, 'DELETE_LEGALITAS');
    assert.equal(auditLogs.at(-1).detail_perubahan.nomor_polisi, 'DD 1029 QJ');
    assert.equal(auditLogs.at(-1).detail_perubahan.biaya_pengurusan, 1750000);

    for (let i = 0; i < 40; i++) {
      if (events.some((e) => e.event === 'legalitas_update' && e.data.type === 'LEGALITAS_DELETED')) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    assert.ok(events.some((e) => e.event === 'legalitas_update' && e.data.type === 'LEGALITAS_DELETED'));
  } finally {
    controller.abort();
    await pump;
  }
});
