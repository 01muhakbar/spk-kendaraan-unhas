const fs = require('fs');
const path = require('path');
const {
  openAivenConnectionFromVercelEnv,
  buildDropLegacyNopolIndexStatements,
  buildUpsertStatement
} = require('./lib/sqlExportHelpers');

const VEHICLE_LEGALITAS_UPDATE_COLS = [
  'nomor_polisi',
  'tgl_jatuh_tempo_pajak',
  'tgl_jatuh_tempo_stnk',
  'status_legalitas',
  'updatedAt'
];

const RIWAYAT_UPDATE_COLS = [
  'vehicleId',
  'jenis_pengurusan',
  'tanggal_pembayaran',
  'biaya_pengurusan',
  'bukti_dokumen_url',
  'updatedAt'
];

/** Builds non-destructive SQL statements syncing master_vehicles legalitas & riwayat_legalitas without touching spk_perbaikan or users. */
const buildLegalitasSyncSql = ({
  vehicleColumns,
  vehicles,
  riwayatColumns,
  riwayatRows,
  escapeFn,
  generatedAt = new Date().toISOString()
}) => {
  const lines = [
    '-- Sinkronisasi Non-Destruktif Data Legalitas Aiven (Vercel) -> Hostinger',
    `-- Dibuat pada: ${generatedAt}`,
    '-- Aman: tidak menghapus/menimpa tabel spk_perbaikan, users, vendor, atau audit_logs',
    'SET NAMES utf8mb4;',
    'SET FOREIGN_KEY_CHECKS = 0;',
    '',
    ...buildDropLegacyNopolIndexStatements(),
    '',
    `-- 1. Sinkronisasi master_vehicles (insert jika belum ada + update kolom legalitas: ${vehicles.length} baris)`
  ];

  for (const row of vehicles) {
    lines.push(
      buildUpsertStatement({
        table: 'master_vehicles',
        colNames: vehicleColumns,
        row,
        updateCols: VEHICLE_LEGALITAS_UPDATE_COLS,
        escapeFn
      })
    );
  }

  lines.push('');
  lines.push(`-- 2. Sinkronisasi riwayat_legalitas (upsert tanpa hapus data lokal: ${riwayatRows.length} baris)`);

  for (const row of riwayatRows) {
    lines.push(
      buildUpsertStatement({
        table: 'riwayat_legalitas',
        colNames: riwayatColumns,
        row,
        updateCols: RIWAYAT_UPDATE_COLS,
        escapeFn
      })
    );
  }

  lines.push('');
  lines.push('SET FOREIGN_KEY_CHECKS = 1;');
  lines.push('');
  return lines.join('\n');
};

const exportLegalitasFromAiven = async () => {
  const outputPath = path.resolve(__dirname, '../../legalitas_aiven_to_hostinger.sql');
  const conn = await openAivenConnectionFromVercelEnv();
  const escapeFn = (v) => conn.escape(v);

  try {
    const [vehColsMeta] = await conn.query('SHOW COLUMNS FROM `master_vehicles`');
    const vehicleColumns = vehColsMeta.map((c) => c.Field);
    const [vehicles] = await conn.query('SELECT * FROM `master_vehicles`');

    const [riwayatColsMeta] = await conn.query('SHOW COLUMNS FROM `riwayat_legalitas`');
    const riwayatColumns = riwayatColsMeta.map((c) => c.Field);
    const [riwayatRows] = await conn.query('SELECT * FROM `riwayat_legalitas` ORDER BY `tanggal_pembayaran` DESC');

    const sqlContent = buildLegalitasSyncSql({
      vehicleColumns,
      vehicles,
      riwayatColumns,
      riwayatRows,
      escapeFn
    });

    fs.writeFileSync(outputPath, sqlContent, 'utf8');
    console.log('Ekspor legalitas non-destruktif selesai:', outputPath);
    console.log('Ringkasan baris:', JSON.stringify({
      master_vehicles: vehicles.length,
      riwayat_legalitas: riwayatRows.length
    }));
  } finally {
    await conn.end();
  }
};

if (require.main === module) {
  exportLegalitasFromAiven().catch((err) => {
    console.error('Gagal mengekspor data legalitas Aiven:', err.message);
    process.exitCode = 1;
  });
}

module.exports = {
  buildLegalitasSyncSql,
  VEHICLE_LEGALITAS_UPDATE_COLS,
  RIWAYAT_UPDATE_COLS
};
