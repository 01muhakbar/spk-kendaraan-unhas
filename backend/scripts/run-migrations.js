const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const fs = require('fs');
const { DataTypes, Sequelize } = require('sequelize');
const sequelize = require('../config/database');

const migrationsDir = path.join(__dirname, '../migrations');

const ensureMetaTable = async (queryInterface) => {
  const tables = await queryInterface.showAllTables();
  const tableNames = tables.map((t) => (typeof t === 'object' ? Object.values(t)[0] : t));
  if (!tableNames.includes('SequelizeMeta')) {
    await queryInterface.createTable('SequelizeMeta', {
      name: {
        type: DataTypes.STRING(255),
        allowNull: false,
        primaryKey: true
      }
    });
  }
};

const isAlreadyAppliedByLegacySync = async (queryInterface, fileName) => {
  if (fileName === '20261015120000-add-stnk-fields-to-vehicles.js') {
    const cols = await queryInterface.describeTable('master_vehicles');
    return ['model', 'warna', 'isi_silinder', 'no_rangka', 'no_mesin'].every((c) => Object.hasOwn(cols, c));
  }
  return false;
};

const runMigrations = async () => {
  const queryInterface = sequelize.getQueryInterface();
  await ensureMetaTable(queryInterface);

  const [appliedRows] = await sequelize.query('SELECT name FROM SequelizeMeta');
  const appliedSet = new Set(appliedRows.map((r) => r.name));

  const files = fs.readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.js'))
    .sort();

  for (const file of files) {
    if (appliedSet.has(file)) {
      console.log(`[SKIP] ${file} (sudah tercatat di SequelizeMeta)`);
      continue;
    }

    if (await isAlreadyAppliedByLegacySync(queryInterface, file)) {
      await sequelize.query('INSERT INTO SequelizeMeta (name) VALUES (?)', { replacements: [file] });
      console.log(`[MARK] ${file} (kolom sudah ada dari sync sebelumnya, ditandai selesai)`);
      continue;
    }

    const migration = require(path.join(migrationsDir, file));
    console.log(`[RUN]  ${file}...`);
    await migration.up(queryInterface, Sequelize);
    await sequelize.query('INSERT INTO SequelizeMeta (name) VALUES (?)', { replacements: [file] });
    console.log(`[OK]   ${file}`);
  }

  console.log('Semua migrasi database selesai dijalankan.');
};

if (require.main === module) {
  runMigrations()
    .catch((err) => {
      console.error('Migrasi database gagal:', err.message);
      process.exitCode = 1;
    })
    .finally(() => sequelize.close());
}

module.exports = { runMigrations };
