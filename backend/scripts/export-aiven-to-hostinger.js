const fs = require('fs');
const path = require('path');
const {
  formatSqlValue,
  openAivenConnectionFromVercelEnv,
  buildDropLegacyNopolIndexStatements
} = require('./lib/sqlExportHelpers');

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

const exportFromAiven = async () => {
  const outputPath = path.resolve(__dirname, '../../aiven_to_hostinger.sql');
  const conn = await openAivenConnectionFromVercelEnv();
  const escapeFn = (v) => conn.escape(v);

  try {
    const [tableRows] = await conn.query('SHOW TABLES');
    const existingTables = new Set(tableRows.map((row) => Object.values(row)[0]));

    const lines = [
      '-- Ekspor Data Aiven -> Hostinger (Kompatibel Skema RBAC)',
      `-- Dibuat pada: ${new Date().toISOString()}`,
      'SET NAMES utf8mb4;',
      'SET FOREIGN_KEY_CHECKS = 0;',
      '',
      ...buildDropLegacyNopolIndexStatements(),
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
            return formatSqlValue(escapeFn, col, val);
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
