const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Sequelize, UniqueConstraintError, ValidationErrorItem } = require('sequelize');

const sequelize = new Sequelize('test', 'test', 'test', { dialect: 'mysql', logging: false });
const databasePath = require.resolve('../config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: sequelize };
process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'test-rbac-jwt-secret-key-2026';

const Vehicle = require('../models/Vehicle');
const SPK = require('../models/SPK');
const RiwayatLegalitas = require('../models/RiwayatLegalitas');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { signAccessToken } = require('../middleware/auth');
const { closeAllVehicleEventsClients } = require('../services/vehicleEventsHub');
const app = require('../index');

let server, base, adminCookie;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  closeAllVehicleEventsClients();
  mock.restoreAll();
  await new Promise(resolve => server.close(resolve));
  await sequelize.close();
});

beforeEach(() => {
  closeAllVehicleEventsClients();
  mock.restoreAll();
  const adminUser = {
    id: 'admin-vehicles-id',
    nama_lengkap: 'Admin Kendaraan',
    email: 'admin.veh@test.local',
    role: 'ADMIN',
    status_akun: 'ACTIVE'
  };
  adminCookie = `access_token=${signAccessToken(adminUser)}`;
  mock.method(User, 'findByPk', async (id) => (id === adminUser.id ? adminUser : null));
  mock.method(AuditLog, 'create', async (entry) => entry);
  mock.method(Vehicle, 'findAll', async () => []);
});

async function json(path, options = {}) {
  const headers = { ...(options.headers || {}), Cookie: adminCookie };
  const response = await fetch(`${base}${path}`, { ...options, headers });
  const data = response.status === 204 ? null : await response.json();
  return { status: response.status, body: data };
}

function postJSON(body, method = 'POST') {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  };
}

test('POST /vehicles creates vehicle with all STNK fields and rejects invalid isi_silinder or duplicate plate', async () => {
  const createdRecord = {
    id: 'veh-1',
    nomor_polisi: 'DD 1234 AH',
    merek_type: 'Toyota Innova Reborn',
    jenis_kendaraan: 'Minibus',
    nama_sopir: 'Budi Santoso',
    model: 'Minibus',
    warna: 'Hitam Metalik',
    isi_silinder: 1998,
    no_rangka: 'MHKW123456789',
    no_mesin: '1TR1234567',
    status_legalitas: 'AKTIF'
  };

  mock.method(Vehicle, 'create', async (payload) => {
    assert.equal(payload.nomor_polisi, 'DD 1234 AH');
    assert.equal(payload.model, 'Minibus');
    assert.equal(payload.warna, 'Hitam Metalik');
    assert.equal(payload.isi_silinder, 1998);
    assert.equal(payload.no_rangka, 'MHKW123456789');
    assert.equal(payload.no_mesin, '1TR1234567');
    return createdRecord;
  });

  // Invalid isi_silinder rejected with 400
  const badCc = await json('/vehicles', postJSON({
    nomor_polisi: 'DD 1234 AH',
    merek_type: 'Toyota Innova Reborn',
    jenis_kendaraan: 'Minibus',
    isi_silinder: 'bukan-angka'
  }));
  assert.equal(badCc.status, 400);

  const res = await json('/vehicles', postJSON({
    nomor_polisi: 'dd  1234  ah',
    merek_type: 'Toyota Innova Reborn',
    jenis_kendaraan: 'Minibus',
    nama_sopir: 'Budi Santoso',
    model: 'Minibus',
    warna: 'Hitam Metalik',
    isi_silinder: '1998',
    no_rangka: 'mhkw123456789',
    no_mesin: '1tr1234567'
  }));

  assert.equal(res.status, 201);
  assert.equal(res.body.model, 'Minibus');
  assert.equal(res.body.no_rangka, 'MHKW123456789');

  // Whitespace-tolerant duplicate plate check returns 409
  mock.method(Vehicle, 'findAll', async () => [{ id: 'veh-1', nomor_polisi: 'DD 1234 AH' }]);
  const dupPlateRes = await json('/vehicles', postJSON({
    nomor_polisi: 'DD1234AH',
    merek_type: 'Honda HRV',
    jenis_kendaraan: 'SUV'
  }));
  assert.equal(dupPlateRes.status, 409);
  assert.match(dupPlateRes.body.error, /sudah terdaftar/i);
});

test('POST /vehicles returns specific 409 Conflict when No. Rangka is duplicate', async () => {
  mock.method(Vehicle, 'create', async () => {
    const errorItem = new ValidationErrorItem('no_rangka must be unique', 'unique violation', 'no_rangka', 'MHKW123456789');
    throw new UniqueConstraintError({ errors: [errorItem] });
  });

  const res = await json('/vehicles', postJSON({
    nomor_polisi: 'DD 5555 ZZ',
    merek_type: 'Toyota Fortuner',
    jenis_kendaraan: 'SUV',
    no_rangka: 'MHKW123456789'
  }));

  assert.equal(res.status, 409);
  assert.equal(res.body.error, 'Gagal menyimpan: Nomor Rangka sudah terdaftar pada kendaraan lain.');
});

test('PUT /vehicles/:id updates STNK fields and returns specific 409 when No. Mesin is duplicate', async () => {
  const dummyVehicle = {
    id: 'veh-2',
    nomor_polisi: 'DD 8888 BB',
    merek_type: 'Honda CR-V',
    jenis_kendaraan: 'SUV',
    async update() {
      const errorItem = new ValidationErrorItem('no_mesin must be unique', 'unique violation', 'no_mesin', 'DUPLICATE_ENGINE');
      throw new UniqueConstraintError({ errors: [errorItem] });
    }
  };

  mock.method(Vehicle, 'findByPk', async (id) => (id === 'veh-2' ? dummyVehicle : null));

  const res = await json('/vehicles/veh-2', postJSON({
    nomor_polisi: 'DD 8888 BB',
    merek_type: 'Honda CR-V',
    jenis_kendaraan: 'SUV',
    no_mesin: 'DUPLICATE_ENGINE'
  }, 'PUT'));

  assert.equal(res.status, 409);
  assert.equal(res.body.error, 'Gagal menyimpan: Nomor Mesin sudah terdaftar pada kendaraan lain.');
});

test('DELETE /vehicles/:id blocks deletion (409) when vehicle has SPK, Legalitas, or User relations, and allows deletion when unlinked', async () => {
  let destroyed = false;
  const targetVehicle = {
    id: 'veh-del-1',
    nomor_polisi: 'DD 1029 QJ',
    merek_type: 'Toyota Nav1',
    async destroy() {
      destroyed = true;
    }
  };
  mock.method(Vehicle, 'findByPk', async (id) => (id === 'veh-del-1' ? targetVehicle : null));
  mock.method(SPK, 'count', async () => 2);
  mock.method(RiwayatLegalitas, 'count', async () => 1);
  mock.method(User, 'count', async () => 1);

  const blocked = await json('/vehicles/veh-del-1', { method: 'DELETE' });
  assert.equal(blocked.status, 409);
  assert.match(blocked.body.error, /2 Riwayat SPK/);
  assert.match(blocked.body.error, /1 Riwayat Legalitas/);
  assert.match(blocked.body.error, /1 Akun Sopir/);
  assert.equal(destroyed, false);

  mock.method(SPK, 'count', async () => 0);
  mock.method(RiwayatLegalitas, 'count', async () => 0);
  mock.method(User, 'count', async () => 0);

  const allowed = await json('/vehicles/veh-del-1', { method: 'DELETE' });
  assert.equal(allowed.status, 204);
  assert.equal(destroyed, true);
});

test('GET /vehicles performs global search and deterministic numeric+alpha sorting', async () => {
  mock.method(Vehicle, 'findAll', async (options) => {
    assert.ok(options.where);
    return [
      { id: '1', nomor_polisi: 'DD 1084 XAA', no_rangka: 'MHK123', merek_type: 'Toyota' },
      { id: '2', nomor_polisi: 'DD 1084 MA', no_rangka: 'OTHER', merek_type: 'Honda' }
    ];
  });

  const res = await json('/vehicles?search=MHK123');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.map((v) => v.nomor_polisi), ['DD 1084 MA', 'DD 1084 XAA']);
});

test('POST /vehicles/bulk skips existing plates/rangka/mesin (anti-overwrite) and streams realtime SSE to ADMIN', async () => {
  mock.method(Vehicle, 'findAll', async () => [
    { id: 'old-1', nomor_polisi: 'DD 1029 QJ', no_rangka: 'EXISTING_RANGKA', no_mesin: 'EXISTING_MESIN' }
  ]);

  let insertedBatch = null;
  mock.method(Vehicle, 'bulkCreate', async (rows, options) => {
    assert.equal(options.ignoreDuplicates, true);
    assert.equal(options.updateOnDuplicate, undefined);
    insertedBatch = rows;
    return rows;
  });

  // Open SSE stream as ADMIN
  const controller = new AbortController();
  const sseRes = await fetch(`${base}/vehicles/events`, {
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

    const res = await json('/vehicles/bulk', postJSON([
      {
        Nomor_Polisi: 'dd1029qj',
        Merek_Type: 'Upaya Timpa Data Lama',
        Jenis_Kendaraan: 'Minibus'
      },
      {
        Nomor_Polisi: 'DD 9999 XX',
        Merek_Type: 'Mitsubishi Xpander',
        Jenis_Kendaraan: 'Minibus',
        Pengguna_Sopir: 'Rahmat',
        Model: 'MPV',
        Warna: 'Putih',
        Isi_Silinder: '1500 cc',
        No_Rangka: 'rangka9999',
        No_Mesin: 'mesin9999'
      }
    ]));

    assert.equal(res.status, 200);
    assert.equal(res.body.importedCount, 1);
    assert.equal(res.body.duplicateCount, 1);
    assert.equal(insertedBatch.length, 1);
    assert.equal(insertedBatch[0].nomor_polisi, 'DD 9999 XX');
    assert.equal(insertedBatch[0].isi_silinder, 1500);
    assert.equal(insertedBatch[0].no_rangka, 'RANGKA9999');

    for (let i = 0; i < 40; i++) {
      if (events.some((e) => e.event === 'vehicle_update')) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    assert.equal(events.find((e) => e.event === 'vehicle_update')?.data?.type, 'VEHICLES_IMPORTED');
  } finally {
    controller.abort();
    await pump;
  }
});
