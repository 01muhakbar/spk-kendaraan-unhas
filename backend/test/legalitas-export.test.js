const test = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2');
const {
  buildLegalitasSyncSql
} = require('../scripts/export-legalitas-to-hostinger');

test('buildLegalitasSyncSql emits non-destructive upserts for vehicles and riwayat_legalitas only', () => {
  const sql = buildLegalitasSyncSql({
    vehicleColumns: [
      'id',
      'nomor_polisi',
      'merek_type',
      'jenis_kendaraan',
      'tgl_jatuh_tempo_pajak',
      'tgl_jatuh_tempo_stnk',
      'status_legalitas',
      'createdAt',
      'updatedAt'
    ],
    vehicles: [
      {
        id: 'veh-1',
        nomor_polisi: 'DD 7023 UA',
        merek_type: 'Toyota Innova',
        jenis_kendaraan: 'Roda 4',
        tgl_jatuh_tempo_pajak: new Date(2027, 11, 30),
        tgl_jatuh_tempo_stnk: '2030-12-30',
        status_legalitas: 'AKTIF',
        createdAt: new Date(2026, 0, 1, 8, 30, 0),
        updatedAt: new Date(2026, 11, 1, 9, 15, 0)
      }
    ],
    riwayatColumns: [
      'id',
      'vehicleId',
      'jenis_pengurusan',
      'tanggal_pembayaran',
      'biaya_pengurusan',
      'bukti_dokumen_url',
      'createdAt',
      'updatedAt'
    ],
    riwayatRows: [
      {
        id: 'riw-1',
        vehicleId: 'veh-1',
        jenis_pengurusan: 'PLAT_5_TAHUN',
        tanggal_pembayaran: '2026-12-30',
        biaya_pengurusan: 1779350,
        bukti_dokumen_url: null,
        createdAt: '2026-12-01 04:00:00',
        updatedAt: '2026-12-01 04:00:00'
      }
    ],
    escapeFn: (v) => mysql.escape(v),
    generatedAt: '2026-12-01T05:30:00.000Z'
  });

  // Must NEVER delete or touch spk_perbaikan, users, vendors, signatories, or audit_logs
  assert.equal(/DELETE\s+FROM/i.test(sql), false);
  assert.equal(/TRUNCATE/i.test(sql), false);
  assert.equal(/INTO\s+`?spk_perbaikan`?/i.test(sql), false);
  assert.equal(/INTO\s+`?users`?/i.test(sql), false);

  // Must upsert master_vehicles legalitas columns and riwayat_legalitas
  assert.match(sql, /INSERT INTO `master_vehicles`/);
  assert.match(sql, /ON DUPLICATE KEY UPDATE `nomor_polisi` = VALUES\(`nomor_polisi`\), `tgl_jatuh_tempo_pajak` = VALUES\(`tgl_jatuh_tempo_pajak`\), `tgl_jatuh_tempo_stnk` = VALUES\(`tgl_jatuh_tempo_stnk`\), `status_legalitas` = VALUES\(`status_legalitas`\), `updatedAt` = VALUES\(`updatedAt`\);/);
  assert.match(sql, /'2027-12-30'/);
  assert.match(sql, /INSERT INTO `riwayat_legalitas`/);
  assert.match(sql, /ON DUPLICATE KEY UPDATE `vehicleId` = VALUES\(`vehicleId`\), `jenis_pengurusan` = VALUES\(`jenis_pengurusan`\), `tanggal_pembayaran` = VALUES\(`tanggal_pembayaran`\), `biaya_pengurusan` = VALUES\(`biaya_pengurusan`\), `bukti_dokumen_url` = VALUES\(`bukti_dokumen_url`\), `updatedAt` = VALUES\(`updatedAt`\);/);
  assert.match(sql, /1779350, NULL/);
});
