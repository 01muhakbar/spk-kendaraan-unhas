const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const resolveSqlFilePath = (targetArg) => {
  const candidates = targetArg
    ? [path.resolve(process.cwd(), targetArg), path.resolve(__dirname, '../..', targetArg)]
    : [path.resolve(__dirname, '../../legalitas_aiven_to_hostinger.sql'), path.resolve(process.cwd(), 'legalitas_aiven_to_hostinger.sql')];
  return candidates.find((candidate) => fs.existsSync(candidate)) || candidates[0];
};

const importLegalitasSql = async () => {
  const sqlPath = resolveSqlFilePath(process.argv[2]);

  if (!fs.existsSync(sqlPath)) {
    throw new Error(`File SQL tidak ditemukan: ${sqlPath}`);
  }

  if (!process.env.DB_HOST || !process.env.DB_NAME || !process.env.DB_USER) {
    throw new Error('Variabel environment DB_HOST, DB_NAME, dan DB_USER wajib tersedia sebelum menjalankan impor.');
  }

  const sql = fs.readFileSync(sqlPath, 'utf8');
  if (!sql.trim()) {
    throw new Error(`File SQL kosong: ${sqlPath}`);
  }

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    multipleStatements: true,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined
  });

  try {
    const [[beforeVeh]] = await conn.query('SELECT COUNT(*) AS total FROM `master_vehicles`');
    const [[beforeRiw]] = await conn.query('SELECT COUNT(*) AS total FROM `riwayat_legalitas`');
    const [[beforeSpk]] = await conn.query('SELECT COUNT(*) AS total FROM `spk_perbaikan`');

    await conn.query(sql);

    const [[afterVeh]] = await conn.query('SELECT COUNT(*) AS total FROM `master_vehicles`');
    const [[afterRiw]] = await conn.query('SELECT COUNT(*) AS total FROM `riwayat_legalitas`');
    const [[afterSpk]] = await conn.query('SELECT COUNT(*) AS total FROM `spk_perbaikan`');

    console.log('Impor legalitas selesai dari:', sqlPath);
    console.log('Sebelum:', JSON.stringify({
      master_vehicles: beforeVeh.total,
      riwayat_legalitas: beforeRiw.total,
      spk_perbaikan: beforeSpk.total
    }));
    console.log('Sesudah:', JSON.stringify({
      master_vehicles: afterVeh.total,
      riwayat_legalitas: afterRiw.total,
      spk_perbaikan: afterSpk.total
    }));
  } finally {
    await conn.end();
  }
};

importLegalitasSql().catch((err) => {
  console.error('Gagal mengimpor SQL legalitas:', err.message);
  process.exitCode = 1;
});
