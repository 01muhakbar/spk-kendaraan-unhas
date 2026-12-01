const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');

const TARGET_TABLES = [
  'system_settings',
  'master_vendors',
  'master_signatories',
  'master_vehicles',
  'riwayat_legalitas',
  'spk_perbaikan'
];

const STATUS_MAP = {
  DRAFT: 'PENGAJUAN',
  CHECKED: 'SPK_TERBIT',
  APPROVED: 'SPK_TERBIT',
  COMPLETED: 'SELESAI'
};

const DATE_ONLY_COLUMNS = new Set([
  'tgl_jatuh_tempo_pajak',
  'tgl_jatuh_tempo_stnk',
  'tanggal_pembayaran',
  'tanggalLaporan',
  'tanggalPengecekan',
  'tanggalPersetujuan',
  'tanggalMasukBengkel'
]);

const JSON_COLUMNS = new Set([
  'daftarKerusakan',
  'tabelPengecekan',
  'tabelPekerjaan',
  'rincian_biaya'
]);

const formatDateOnly = (val) => {
  if (!val) return null;
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
};

const formatDateTime = (val) => {
  if (!val) return null;
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    const hh = String(val.getHours()).padStart(2, '0');
    const mm = String(val.getMinutes()).padStart(2, '0');
    const ss = String(val.getSeconds()).padStart(2, '0');
    return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
  }
  return val;
};

const exportFromAiven = async () => {
  const envPath = path.resolve(__dirname, '../../vercel.env');
  if (!fs.existsSync(envPath)) {
    throw new Error('File vercel.env tidak ditemukan di root proyek.');
  }

  const env = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
  const outputPath = path.resolve(__dirname, '../../aiven_to_hostinger.sql');

  const conn = await mysql.createConnection({
    host: env.DB_HOST,
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    ssl: env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined
  });

  try {
    const [tableRows] = await conn.query('SHOW TABLES');
    const existingTables = new Set(tableRows.map((row) => Object.values(row)[0]));

    const lines = [
      '-- Ekspor Data Aiven -> Hostinger (Kompatibel Skema RBAC)',
      `-- Dibuat pada: ${new Date().toISOString()}`,
      'SET NAMES utf8mb4;',
      'SET FOREIGN_KEY_CHECKS = 0;',
      '',
      '-- Pastikan tidak ada unique constraint lama pada master_vehicles.nomor_polisi',
      "SET @drops_nopol = (SELECT GROUP_CONCAT(CONCAT('DROP INDEX `', INDEX_NAME, '`') SEPARATOR ', ') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'master_vehicles' AND COLUMN_NAME = 'nomor_polisi' AND NON_UNIQUE = 0 AND INDEX_NAME != 'PRIMARY');",
      "SET @sql_drop_nopol = IF(@drops_nopol IS NOT NULL, CONCAT('ALTER TABLE `master_vehicles` ', @drops_nopol), 'SELECT 1');",
      'PREPARE stmt_nopol FROM @sql_drop_nopol;',
      'EXECUTE stmt_nopol;',
      'DEALLOCATE PREPARE stmt_nopol;',
      ''
    ];

    const summary = {};

    for (const table of TARGET_TABLES) {
      if (!existingTables.has(table)) {
        summary[table] = 0;
        continue;
      }

      const [columnsMeta] = await conn.query(`SHOW COLUMNS FROM \`${table}\``);
      const colNames = columnsMeta.map((c) => c.Field);
      const [rows] = await conn.query(`SELECT * FROM \`${table}\``);

      summary[table] = rows.length;
      lines.push(`-- Tabel: ${table} (${rows.length} baris)`);
      lines.push(`DELETE FROM \`${table}\`;`);

      if (rows.length > 0) {
        const quotedCols = colNames.map((c) => `\`${c}\``).join(', ');
        for (const row of rows) {
          const values = colNames.map((col) => {
            let val = row[col];
            if (table === 'spk_perbaikan' && col === 'status' && val && STATUS_MAP[val]) {
              val = STATUS_MAP[val];
            }
            if (val === null || val === undefined) return 'NULL';
            if (JSON_COLUMNS.has(col)) {
              const jsonStr = typeof val === 'string' ? val : JSON.stringify(val);
              return conn.escape(jsonStr);
            }
            if (DATE_ONLY_COLUMNS.has(col)) {
              return conn.escape(formatDateOnly(val));
            }
            if (val instanceof Date) {
              return conn.escape(formatDateTime(val));
            }
            return conn.escape(val);
          });
          lines.push(`INSERT INTO \`${table}\` (${quotedCols}) VALUES (${values.join(', ')});`);
        }
      }
      lines.push('');
    }

    lines.push('SET FOREIGN_KEY_CHECKS = 1;');
    lines.push('');

    fs.writeFileSync(outputPath, lines.join('\n'), 'utf8');
    console.log('Ekspor selesai:', outputPath);
    console.log('Ringkasan baris:', JSON.stringify(summary));
  } finally {
    await conn.end();
  }
};

exportFromAiven().catch((err) => {
  console.error('Gagal mengekspor database Aiven:', err.message);
  process.exitCode = 1;
});
