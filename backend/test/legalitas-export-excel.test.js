const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const ExcelJS = require('exceljs');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-rbac-jwt-secret-key-2026';

const models = require('../models');
const sequelize = require('../config/database');
const { signAccessToken } = require('../middleware/auth');
const { terbilangRupiah } = require('../utils/terbilangRupiah');
const { generateLegalitasExcel } = require('../services/legalitasExcelGenerator');

test('terbilangRupiah converts amounts into standard Indonesian sentence format', () => {
  assert.equal(terbilangRupiah(0), 'Nol rupiah.');
  assert.equal(terbilangRupiah(4610633), 'Empat juta enam ratus sepuluh ribu enam ratus tiga puluh tiga rupiah.');
  assert.equal(terbilangRupiah(3313706), 'Tiga juta tiga ratus tiga belas ribu tujuh ratus enam rupiah.');
  assert.equal(terbilangRupiah(1000), 'Seribu rupiah.');
  assert.equal(terbilangRupiah(1100500), 'Satu juta seratus ribu lima ratus rupiah.');
});

test('generateLegalitasExcel builds formatted 1-page A4 workbook with Kop Surat, live SUM, and Terbilang', async () => {
  const buffer = await generateLegalitasExcel({
    record: {
      id: 'leg-001',
      jenis_pengurusan: 'PAJAK_1_TAHUN',
      tanggal_pembayaran: '2026-10-16',
      biaya_pengurusan: 4610633,
      nomor_dokumen_biaya: '043/Kend-UH/2026',
      digunakan_pada: 'Kantor Pusat',
      rincian_biaya: [
        { uraian: 'Pembayaran Biaya Pajak Kendaraan Tahun 2025', nominal: 0 },
        { uraian: 'Pembayaran Biaya Pajak Kendaraan Tahun 2026', nominal: 4535633 },
        { uraian: 'Pembayaran Biaya Transport Lokal', nominal: 75000 }
      ]
    },
    vehicle: {
      nomor_polisi: 'DD 1422 XAA',
      merek_type: 'Toyota Inova 2.0 G CVT',
      jenis_kendaraan: 'Minibus',
      model: 'Minibus'
    },
    pejabatMengetahui: {
      nama_lengkap: 'Baharuddin, SS., M.Si',
      jabatan: 'Kepala Subdirektorat Kerumahtanggaan dan Keprotokolan',
      nip_nik: '197512172014091003'
    },
    pejabatKeuangan: {
      nama_lengkap: 'Syaripuddin, S.E.',
      jabatan: 'Yang Menggunakan Keuangan',
      nip_nik: '198508272026013001'
    },
    kopSettings: {
      KOP_KIRI_1: 'KEMENTERIAN PENDIDIKAN TINGGI, SAINS,',
      KOP_KIRI_2: 'DAN TEKNOLOGI',
      KOP_KIRI_3: 'UNIVERSITAS HASANUDDIN',
      KOP_KANAN_1: 'Jalan Perintis Kemerdekaan Km. 10',
      KOP_KANAN_2: 'Tamalanrea, Makassar 90245',
      KOP_KANAN_4: 'e-mail: office@unhas.ac.id',
      KOP_KANAN_5: 'Laman: www.unhas.ac.id'
    },
    options: { hideZeroRows: false }
  });

  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 2000);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.getWorksheet('Perincian Biaya');
  assert.ok(ws);

  assert.equal(ws.pageSetup.paperSize, 9);
  assert.equal(ws.pageSetup.orientation, 'portrait');
  assert.equal(ws.pageSetup.fitToPage, true);
  assert.equal(ws.pageSetup.fitToWidth, 1);
  assert.equal(ws.pageSetup.fitToHeight, 1);

  assert.equal(ws.getCell('C3').value, 'UNIVERSITAS HASANUDDIN');
  assert.equal(ws.getCell('A7').value, 'DAFTAR PERINCIAN PENGGUNAAN BIAYA');
  assert.equal(ws.getCell('C11').value, ':  043/Kend-UH/2026');
  assert.equal(ws.getCell('C15').value, ':  DD 1422 XAA');

  const cellValues = [];
  let sumFormulaCell = null;
  let terbilangValue = '';
  ws.eachRow((row) => {
    row.eachCell((cell) => {
      if (cell.value && typeof cell.value === 'object' && cell.value.formula) {
        sumFormulaCell = cell.value;
      }
      if (typeof cell.value === 'string') {
        cellValues.push(cell.value);
        if (cell.value.startsWith('Terbilang :')) {
          terbilangValue = cell.value;
        }
      }
    });
  });

  assert.ok(cellValues.includes('Pembayaran Biaya Pajak Kendaraan Tahun 2025'));
  assert.ok(cellValues.includes('Pembayaran Biaya Transport Lokal'));
  assert.ok(sumFormulaCell);
  assert.match(sumFormulaCell.formula, /^SUM\(E\d+:E\d+\)$/);
  assert.equal(sumFormulaCell.result, 4610633);
  assert.equal(
    terbilangValue,
    'Terbilang : Empat juta enam ratus sepuluh ribu enam ratus tiga puluh tiga rupiah.'
  );
  assert.ok(cellValues.includes('Baharuddin, SS., M.Si'));
  assert.ok(cellValues.includes('Syaripuddin, S.E.'));
});

test('generateLegalitasExcel respects hideZeroRows option', async () => {
  const buffer = await generateLegalitasExcel({
    record: {
      id: 'leg-002',
      jenis_pengurusan: 'PAJAK_1_TAHUN',
      tanggal_pembayaran: '2026-10-16',
      biaya_pengurusan: 75000,
      rincian_biaya: [
        { uraian: 'Baris Nol Rupiah', nominal: 0 },
        { uraian: 'Pembayaran Biaya Transport Lokal', nominal: 75000 }
      ]
    },
    vehicle: { nomor_polisi: 'DD 9999 XX', merek_type: 'Toyota Avanza', jenis_kendaraan: 'Minibus' },
    options: { hideZeroRows: true }
  });

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.getWorksheet('Perincian Biaya');
  const texts = [];
  ws.eachRow((row) => {
    row.eachCell((cell) => {
      if (typeof cell.value === 'string') texts.push(cell.value);
    });
  });

  assert.equal(texts.includes('Baris Nol Rupiah'), false);
  assert.equal(texts.includes('Pembayaran Biaya Transport Lokal'), true);
});

test('Legalitas export-excel endpoints enforce ADMIN RBAC, return xlsx download, and record audit log', async (t) => {
  const originals = {
    userFindByPk: models.User.findByPk,
    riwayatFindByPk: models.RiwayatLegalitas.findByPk,
    signatoryFindAll: models.Signatory.findAll,
    settingFindAll: models.SystemSetting.findAll,
    auditCreate: models.AuditLog.create
  };

  t.after(() => {
    models.User.findByPk = originals.userFindByPk;
    models.RiwayatLegalitas.findByPk = originals.riwayatFindByPk;
    models.Signatory.findAll = originals.signatoryFindAll;
    models.SystemSetting.findAll = originals.settingFindAll;
    models.AuditLog.create = originals.auditCreate;
  });

  const auditLogs = [];
  models.User.findByPk = async (id) => ({
    id,
    role: id === 'admin-1' ? 'ADMIN' : 'PEMOHON',
    is_active: true,
    email: `${id}@unhas.ac.id`
  });

  const fakeRecord = {
    id: 'leg-exp-1',
    vehicleId: 'veh-1',
    jenis_pengurusan: 'PAJAK_1_TAHUN',
    tanggal_pembayaran: '2026-10-16',
    biaya_pengurusan: 4610633,
    nomor_dokumen_biaya: '043/Kend-UH/2026',
    digunakan_pada: 'Kantor Pusat',
    rincian_biaya: [
      { uraian: 'Pembayaran Biaya Pajak Kendaraan Tahun 2026', nominal: 4535633 },
      { uraian: 'Pembayaran Biaya Transport Lokal', nominal: 75000 }
    ],
    vehicle: {
      id: 'veh-1',
      nomor_polisi: 'DD 1422 XAA',
      merek_type: 'Toyota Innova',
      jenis_kendaraan: 'Minibus'
    },
    async update(payload) {
      Object.assign(this, payload);
      return this;
    }
  };

  models.RiwayatLegalitas.findByPk = async (id) => (id === 'leg-exp-1' ? fakeRecord : null);
  models.Signatory.findAll = async () => ([
    { id: 'sig-1', kategori_peran: 'KASUBDIT', nama_lengkap: 'Baharuddin', jabatan: 'Kasubdit', nip_nik: '1975' },
    { id: 'sig-2', kategori_peran: 'TEKNISI', nama_lengkap: 'Syaripuddin', jabatan: 'Staf Keuangan', nip_nik: '1985' }
  ]);
  models.SystemSetting.findAll = async () => [];
  models.AuditLog.create = async (entry) => {
    auditLogs.push(entry);
    return entry;
  };

  const legalitasRouter = require('../routes/v1/legalitas');
  const app = express();
  app.use(express.json());
  app.use('/api/v1/legalitas', legalitasRouter);

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1/legalitas`;

  const adminToken = signAccessToken({ id: 'admin-1', role: 'ADMIN' });
  const pemohonToken = signAccessToken({ id: 'user-1', role: 'PEMOHON' });

  const unauthRes = await fetch(`${baseUrl}/leg-exp-1/export-excel`);
  assert.equal(unauthRes.status, 401);

  const forbiddenRes = await fetch(`${baseUrl}/leg-exp-1/export-excel`, {
    headers: { Authorization: `Bearer ${pemohonToken}` }
  });
  assert.equal(forbiddenRes.status, 403);

  const notFoundRes = await fetch(`${baseUrl}/does-not-exist/export-excel`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(notFoundRes.status, 404);

  const postRes = await fetch(`${baseUrl}/leg-exp-1/export-excel`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      nomorDokumen: '044/Kend-UH/2026',
      hideZeroRows: true,
      saveRincian: true,
      rincianBiaya: [
        { uraian: 'Pembayaran Biaya Pajak Kendaraan Tahun 2026', nominal: 4500000 },
        { uraian: 'Pembayaran Biaya Transport Lokal', nominal: 75000 }
      ]
    })
  });

  assert.equal(postRes.status, 200);
  assert.match(
    postRes.headers.get('content-type'),
    /application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet/
  );
  assert.match(
    postRes.headers.get('content-disposition'),
    /Perincian_Biaya_DD_1422_XAA_044-Kend-UH-2026\.xlsx/
  );

  const downloadedBuf = Buffer.from(await postRes.arrayBuffer());
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(downloadedBuf);
  const ws = wb.getWorksheet('Perincian Biaya');
  assert.ok(ws);
  assert.equal(fakeRecord.biaya_pengurusan, 4575000);
  assert.equal(fakeRecord.nomor_dokumen_biaya, '044/Kend-UH/2026');

  assert.equal(auditLogs.length, 1);
  assert.equal(auditLogs[0].aksi, 'EXPORT_EXCEL_LEGALITAS');
  assert.equal(auditLogs[0].entitas_id, 'leg-exp-1');

  const getRes = await fetch(`${baseUrl}/leg-exp-1/export-excel?hideZeroRows=false`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(getRes.status, 200);
  assert.equal(auditLogs.length, 2);
});

test('POST /api/v1/legalitas syncs total biaya_pengurusan from itemized rincianBiaya', async (t) => {
  const originals = {
    userFindByPk: models.User.findByPk,
    vehicleFindByPk: models.Vehicle.findByPk,
    riwayatCreate: models.RiwayatLegalitas.create,
    auditCreate: models.AuditLog.create,
    transaction: sequelize.transaction
  };

  t.after(() => {
    models.User.findByPk = originals.userFindByPk;
    models.Vehicle.findByPk = originals.vehicleFindByPk;
    models.RiwayatLegalitas.create = originals.riwayatCreate;
    models.AuditLog.create = originals.auditCreate;
    sequelize.transaction = originals.transaction;
  });

  models.User.findByPk = async (id) => ({ id, role: 'ADMIN', is_active: true });
  sequelize.transaction = async () => ({ commit: async () => {}, rollback: async () => {} });
  models.AuditLog.create = async (entry) => entry;

  let updatedVehicle = null;
  models.Vehicle.findByPk = async (id) => ({
    id,
    nomor_polisi: 'DD 1422 XAA',
    tgl_jatuh_tempo_pajak: '2026-10-16',
    tgl_jatuh_tempo_stnk: '2029-10-16',
    async update(data) {
      updatedVehicle = data;
      return this;
    }
  });

  let createdPayload = null;
  models.RiwayatLegalitas.create = async (data) => {
    createdPayload = { id: 'new-leg-1', ...data };
    return createdPayload;
  };

  const legalitasRouter = require('../routes/v1/legalitas');
  const app = express();
  app.use(express.json());
  app.use('/api/v1/legalitas', legalitasRouter);

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const { port } = server.address();
  const adminToken = signAccessToken({ id: 'admin-1', role: 'ADMIN' });

  const res = await fetch(`http://127.0.0.1:${port}/api/v1/legalitas`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      vehicleId: 'veh-1',
      jenisPengurusan: 'PAJAK_1_TAHUN',
      tanggalPembayaran: '2026-10-16',
      biayaPengurusan: 0,
      nomorDokumenBiaya: '045/Kend-UH/2026',
      digunakanPada: 'Kantor Pusat',
      rincianBiaya: [
        { uraian: 'Pajak 2026', nominal: 2000000 },
        { uraian: 'Transport Lokal', nominal: 75000 }
      ]
    })
  });

  assert.equal(res.status, 201);
  assert.equal(createdPayload.biaya_pengurusan, 2075000);
  assert.equal(createdPayload.nomor_dokumen_biaya, '045/Kend-UH/2026');
  assert.equal(createdPayload.digunakan_pada, 'Kantor Pusat');
  assert.equal(createdPayload.rincian_biaya.length, 2);
  assert.equal(updatedVehicle.status_legalitas, 'AKTIF');
});
