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
let clientCookie;
let spkStore;
let settingsStore;
let auditLogs;
let simulateUniqueConflictOnce;

const wrapSpk = (raw) => {
  const row = { ...raw };
  return Object.assign(row, {
    async update(values) {
      if (simulateUniqueConflictOnce && values.nomorSPK) {
        simulateUniqueConflictOnce = false;
        // Simulasikan Admin lain yang baru saja mengklaim nomorSPK tersebut di milidetik yang sama
        const racingId = randomUUID();
        spkStore.set(racingId, {
          id: racingId,
          nomorSPK: values.nomorSPK,
          nomorUrut: values.nomorUrut,
          tahun: values.tahun,
          tanggalLaporan: row.tanggalLaporan,
          status: 'SPK_TERBIT',
          deletedAt: null
        });
        const conflictErr = new Error('Duplicate entry for key nomorSPK');
        conflictErr.name = 'SequelizeUniqueConstraintError';
        throw conflictErr;
      }
      Object.assign(row, values);
      spkStore.set(row.id, row);
      return row;
    },
    async reload() {
      return {
        ...row,
        vehicle: { id: row.vehicleId, nomor_polisi: 'DD 1746 XBB', merek_type: 'Toyota Innova' },
        vendor: row.vendorId ? { id: row.vendorId, nama_bengkel: 'PT Inovasi Benua Maritim' } : null
      };
    },
    toJSON() {
      const { update, reload, toJSON, ...plain } = row;
      return plain;
    }
  });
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
  spkStore = new Map();
  settingsStore = new Map();
  auditLogs = [];
  simulateUniqueConflictOnce = false;

  const adminUser = {
    id: 'adm-num-1',
    nama_lengkap: 'Administrator Rektorat',
    email: 'admin@unhas.ac.id',
    role: 'ADMIN',
    status_akun: 'ACTIVE'
  };
  const clientUser = {
    id: 'cli-num-1',
    nama_lengkap: 'Sopir Test',
    email: 'sopir@unhas.ac.id',
    role: 'CLIENT',
    status_akun: 'ACTIVE',
    kendaraan_id: 'veh-num-1'
  };
  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  clientCookie = `access_token=${signAccessToken(clientUser)}`;

  // Seed data akhir tahun 2026: 417 aktif, 418 sudah di-soft-delete (void)
  spkStore.set('spk-2026-417', {
    id: 'spk-2026-417',
    nomorSPK: '417/RT/P-Kend/2026',
    nomorUrut: 417,
    tahun: 2026,
    tanggalLaporan: '2026-12-29',
    status: 'SPK_TERBIT',
    vehicleId: 'veh-num-1',
    vendorId: 'ven-ibm-1',
    deletedAt: null
  });
  spkStore.set('spk-2026-418-void', {
    id: 'spk-2026-418-void',
    nomorSPK: '418/RT/P-Kend/2026',
    nomorUrut: 418,
    tahun: 2026,
    tanggalLaporan: '2026-12-30',
    status: 'SPK_TERBIT',
    vehicleId: 'veh-num-1',
    vendorId: 'ven-ibm-1',
    deletedAt: new Date('2026-12-30T10:00:00Z') // Soft-deleted (void)
  });

  // Dua pengajuan baru: 1 backdate akhir 2026, 1 awal tahun 2027
  spkStore.set('pengajuan-backdate-2026', {
    id: 'pengajuan-backdate-2026',
    nomorSPK: null,
    nomorUrut: null,
    tahun: 2026,
    tanggalLaporan: '2026-12-31',
    status: 'PENGAJUAN',
    vehicleId: 'veh-num-1',
    vendorId: null,
    daftarKerusakan: ['Servis berkala akhir tahun'],
    deletedAt: null
  });
  spkStore.set('pengajuan-jan-2027', {
    id: 'pengajuan-jan-2027',
    nomorSPK: null,
    nomorUrut: null,
    tahun: 2027,
    tanggalLaporan: '2027-01-02',
    status: 'PENGAJUAN',
    vehicleId: 'veh-num-1',
    vendorId: null,
    daftarKerusakan: ['Ganti oli awal tahun'],
    deletedAt: null
  });
  spkStore.set('pengajuan-jan-2027-b', {
    id: 'pengajuan-jan-2027-b',
    nomorSPK: null,
    nomorUrut: null,
    tahun: 2027,
    tanggalLaporan: '2027-01-03',
    status: 'PENGAJUAN',
    vehicleId: 'veh-num-1',
    vendorId: null,
    daftarKerusakan: ['Perbaikan rem'],
    deletedAt: null
  });

  mock.method(sequelize, 'transaction', async (callback) => {
    const tx = {
      LOCK: { UPDATE: 'UPDATE' },
      commit: async () => {},
      rollback: async () => {}
    };
    if (typeof callback === 'function') return callback(tx);
    return tx;
  });

  mock.method(models.User, 'findByPk', async (id) => {
    if (id === adminUser.id) return adminUser;
    if (id === clientUser.id) return clientUser;
    return null;
  });
  mock.method(models.VendorMaster, 'findByPk', async (id) => (
    id === 'ven-ibm-1' ? { id: 'ven-ibm-1', nama_bengkel: 'PT Inovasi Benua Maritim' } : null
  ));
  mock.method(models.SystemSetting, 'findAll', async ({ where } = {}) => {
    const keys = Array.isArray(where?.setting_key) ? where.setting_key : null;
    const rows = [];
    for (const [setting_key, setting_value] of settingsStore.entries()) {
      if (!keys || keys.includes(setting_key)) {
        rows.push({ setting_key, setting_value });
      }
    }
    return rows;
  });
  mock.method(models.SystemSetting, 'findOne', async ({ where } = {}) => {
    const key = where?.setting_key;
    if (!key || !settingsStore.has(key)) return null;
    return { setting_key: key, setting_value: settingsStore.get(key) };
  });
  mock.method(models.SystemSetting, 'upsert', async ({ setting_key, setting_value }) => {
    settingsStore.set(setting_key, String(setting_value));
    return [{ setting_key, setting_value }, true];
  });

  mock.method(models.SPK, 'findByPk', async (id) => {
    const row = spkStore.get(id);
    if (!row || row.deletedAt) return null;
    return wrapSpk(row);
  });

  mock.method(models.SPK, 'findOne', async ({ where = {}, paranoid = true } = {}) => {
    let maxNomor = 0;
    for (const s of spkStore.values()) {
      if (paranoid !== false && s.deletedAt) continue;
      if (where.tahun !== undefined && s.tahun !== where.tahun) continue;
      if (s.nomorUrut && s.nomorUrut > maxNomor) {
        maxNomor = s.nomorUrut;
      }
    }
    return {
      max_nomor: maxNomor,
      getDataValue: (field) => (field === 'max_nomor' ? maxNomor : null)
    };
  });

  mock.method(models.AuditLog, 'create', async (entry) => {
    auditLogs.push(entry);
    return entry;
  });
});

test('SPK numbering resets per Tanggal Laporan year (2027 -> 001), preserves backdate (2026 -> 419), and never reuses soft-deleted void numbers', async () => {
  // 1. Preview next-number berbasis Tanggal Laporan
  const prev2026 = await (await fetch(`${base}/spk/next-number?tanggalLaporan=2026-12-31`, {
    headers: { Cookie: adminCookie }
  })).json();
  assert.equal(prev2026.nomorSPK, '419/RT/P-Kend/2026'); // 418 sudah void (soft-deleted), wajib lompat ke 419!
  assert.equal(prev2026.tahun, 2026);

  const prev2027 = await (await fetch(`${base}/spk/next-number?tanggalLaporan=2027-01-02`, {
    headers: { Cookie: adminCookie }
  })).json();
  assert.equal(prev2027.nomorSPK, '001/RT/P-Kend/2027');
  assert.equal(prev2027.tahun, 2027);

  // 2. Terbitkan SPK awal tahun 2027 -> otomatis mulai 001/RT/P-Kend/2027
  const approve2027 = await fetch(`${base}/spk/pengajuan-jan-2027/transition`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ targetStatus: 'SPK_TERBIT', vendorId: 'ven-ibm-1' })
  });
  assert.equal(approve2027.status, 200);
  const spk2027 = await approve2027.json();
  assert.equal(spk2027.nomorSPK, '001/RT/P-Kend/2027');
  assert.equal(spk2027.tahun, 2027);

  // 3. Setelah 2027 sudah terbit, Admin menerbitkan SPK susulan (backdate 2026-12-31) -> tetap lanjut 419/RT/P-Kend/2026
  const approveBackdate = await fetch(`${base}/spk/pengajuan-backdate-2026/transition`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ targetStatus: 'SPK_TERBIT', vendorId: 'ven-ibm-1' })
  });
  assert.equal(approveBackdate.status, 200);
  const spk2026 = await approveBackdate.json();
  assert.equal(spk2026.nomorSPK, '419/RT/P-Kend/2026');
  assert.equal(spk2026.tahun, 2026);

  // 4. Soft-delete 001/RT/P-Kend/2027 (void), lalu terbitkan SPK 2027 berikutnya -> wajib 002/RT/P-Kend/2027 (tidak reuse 001)
  spkStore.get('pengajuan-jan-2027').deletedAt = new Date('2027-01-02T12:00:00Z');
  const approve2027B = await fetch(`${base}/spk/pengajuan-jan-2027-b/transition`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ targetStatus: 'SPK_TERBIT', vendorId: 'ven-ibm-1' })
  });
  assert.equal(approve2027B.status, 200);
  const spk2027B = await approve2027B.json();
  assert.equal(spk2027B.nomorSPK, '002/RT/P-Kend/2027');
});

test('Settings /spk-numbering supports 4-digit padding, startingNumber, autoReset toggle, validation, RBAC, and Audit Log', async () => {
  // CLIENT ditolak 403
  const forbidden = await fetch(`${base}/settings/spk-numbering`, {
    headers: { Cookie: clientCookie }
  });
  assert.equal(forbidden.status, 403);

  // Validasi payload salah ditolak 400
  const invalidPad = await fetch(`${base}/settings/spk-numbering`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      autoResetTahunan: true,
      paddingDigits: 6,
      startingNumber: 1,
      kodeFormat: 'RT/P-Kend'
    })
  });
  assert.equal(invalidPad.status, 400);

  // Simpan konfigurasi: 4 digit padding + startingNumber 50 + autoReset aktif
  const saveRes = await fetch(`${base}/settings/spk-numbering`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      autoResetTahunan: true,
      paddingDigits: 4,
      startingNumber: 50,
      kodeFormat: 'RT/P-Kend'
    })
  });
  assert.equal(saveRes.status, 200);
  const saveBody = await saveRes.json();
  assert.equal(saveBody.config.paddingDigits, 4);
  assert.equal(saveBody.config.startingNumber, 50);

  // Audit Log tercatat dengan sebelum & sesudah
  const numAudit = auditLogs.find((a) => a.aksi === 'UPDATE_SPK_NUMBERING_SETTINGS');
  assert.ok(numAudit);
  assert.equal(numAudit.detail_perubahan.sebelum.paddingDigits, 3);
  assert.equal(numAudit.detail_perubahan.sesudah.paddingDigits, 4);

  // Tahun 2027 kosong mulai dari 0050, sementara 2026 tetap 0419 (tidak mundur ke 0050!)
  const p2027 = await (await fetch(`${base}/spk/next-number?tanggalLaporan=2027-01-10`, {
    headers: { Cookie: adminCookie }
  })).json();
  assert.equal(p2027.nomorSPK, '0050/RT/P-Kend/2027');

  const p2026 = await (await fetch(`${base}/spk/next-number?tanggalLaporan=2026-12-31`, {
    headers: { Cookie: adminCookie }
  })).json();
  assert.equal(p2026.nomorSPK, '0419/RT/P-Kend/2026');

  // Nonaktifkan Auto-Reset Tahunan -> 2027 melanjutkan MAX global (419)
  const disableResetRes = await fetch(`${base}/settings/spk-numbering`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      autoResetTahunan: false,
      paddingDigits: 3,
      startingNumber: 1,
      kodeFormat: 'RT/P-Kend'
    })
  });
  assert.equal(disableResetRes.status, 200);

  const continuous2027 = await (await fetch(`${base}/spk/next-number?tanggalLaporan=2027-01-10`, {
    headers: { Cookie: adminCookie }
  })).json();
  assert.equal(continuous2027.nomorSPK, '419/RT/P-Kend/2027');
});

test('PATCH /spk/:id/transition automatically retries on concurrent SequelizeUniqueConstraintError', async () => {
  simulateUniqueConflictOnce = true;
  const res = await fetch(`${base}/spk/pengajuan-jan-2027/transition`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ targetStatus: 'SPK_TERBIT', vendorId: 'ven-ibm-1' })
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  // Attempt #1 kena conflict karena Admin lain klaim 001; retry otomatis mengambil 002 tanpa gagal!
  assert.equal(body.nomorSPK, '002/RT/P-Kend/2027');
});
