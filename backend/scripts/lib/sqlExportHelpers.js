const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');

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

/** Formats Date or ISO-like value to YYYY-MM-DD. */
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

/** Formats Date to MySQL DATETIME string YYYY-MM-DD HH:mm:ss. */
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

/** Escapes a column value for MySQL INSERT/UPSERT statements. */
const formatSqlValue = (escapeFn, col, val) => {
  if (val === null || val === undefined) return 'NULL';
  if (JSON_COLUMNS.has(col)) {
    const jsonStr = typeof val === 'string' ? val : JSON.stringify(val);
    return escapeFn(jsonStr);
  }
  if (DATE_ONLY_COLUMNS.has(col)) {
    return escapeFn(formatDateOnly(val));
  }
  if (val instanceof Date) {
    return escapeFn(formatDateTime(val));
  }
  return escapeFn(val);
};

/** Opens a MySQL connection to Aiven using root vercel.env credentials. */
const openAivenConnectionFromVercelEnv = async () => {
  const envPath = path.resolve(__dirname, '../../../vercel.env');
  if (!fs.existsSync(envPath)) {
    throw new Error('File vercel.env tidak ditemukan di root proyek.');
  }

  const env = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
  return mysql.createConnection({
    host: env.DB_HOST,
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    ssl: env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined
  });
};

/** Builds SQL statements that safely drop legacy unique index on master_vehicles.nomor_polisi. */
const buildDropLegacyNopolIndexStatements = () => [
  '-- Pastikan tidak ada unique constraint lama pada master_vehicles.nomor_polisi',
  "SET @drops_nopol = (SELECT GROUP_CONCAT(CONCAT('DROP INDEX `', INDEX_NAME, '`') SEPARATOR ', ') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'master_vehicles' AND COLUMN_NAME = 'nomor_polisi' AND NON_UNIQUE = 0 AND INDEX_NAME != 'PRIMARY');",
  "SET @sql_drop_nopol = IF(@drops_nopol IS NOT NULL, CONCAT('ALTER TABLE `master_vehicles` ', @drops_nopol), 'SELECT 1');",
  'PREPARE stmt_nopol FROM @sql_drop_nopol;',
  'EXECUTE stmt_nopol;',
  'DEALLOCATE PREPARE stmt_nopol;'
];

/** Builds a single INSERT ... ON DUPLICATE KEY UPDATE statement for idempotent non-destructive sync. */
const buildUpsertStatement = ({ table, colNames, row, updateCols, escapeFn }) => {
  const quotedCols = colNames.map((c) => `\`${c}\``).join(', ');
  const values = colNames.map((col) => formatSqlValue(escapeFn, col, row[col])).join(', ');
  const availableUpdates = updateCols.filter((c) => colNames.includes(c));
  if (availableUpdates.length === 0) {
    return `INSERT IGNORE INTO \`${table}\` (${quotedCols}) VALUES (${values});`;
  }
  const updateClause = availableUpdates
    .map((c) => `\`${c}\` = VALUES(\`${c}\`)`)
    .join(', ');
  return `INSERT INTO \`${table}\` (${quotedCols}) VALUES (${values}) ON DUPLICATE KEY UPDATE ${updateClause};`;
};

module.exports = {
  DATE_ONLY_COLUMNS,
  JSON_COLUMNS,
  formatDateOnly,
  formatDateTime,
  formatSqlValue,
  openAivenConnectionFromVercelEnv,
  buildDropLegacyNopolIndexStatements,
  buildUpsertStatement
};
