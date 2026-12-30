const { test, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { Sequelize } = require('sequelize');

const sequelize = new Sequelize('test', 'test', 'test', { dialect: 'mysql', logging: false });
const databasePath = require.resolve('../config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: sequelize };

const { runMigrations } = require('../scripts/run-migrations');

beforeEach(() => {
  mock.restoreAll();
});

afterEach(() => {
  mock.restoreAll();
});

test('runMigrations marks legacy vehicle STNK migration and runs RBAC + workflow migrations in order', async () => {
  const tables = new Set(['master_vehicles', 'master_vendors', 'spk_perbaikan']);
  const applied = [];
  const executedQueries = [];
  const createdTables = [];
  const addedSpkCols = [];
  const changedSpkCols = [];

  const queryInterface = {
    sequelize,
    async showAllTables() {
      return [...tables];
    },
    async createTable(name) {
      tables.add(name);
      createdTables.push(name);
    },
    async describeTable(name) {
      if (name === 'master_vehicles') {
        return { id: {}, nomor_polisi: {}, model: {}, warna: {}, isi_silinder: {}, no_rangka: {}, no_mesin: {} };
      }
      if (name === 'spk_perbaikan') {
        return { id: {}, status: {}, nomorSPK: {} };
      }
      return {};
    },
    async addColumn(table, col) {
      if (table === 'spk_perbaikan') addedSpkCols.push(col);
    },
    async changeColumn(table, col, def) {
      if (table === 'spk_perbaikan') changedSpkCols.push({ col, allowNull: def.allowNull, type: String(def.type) });
    }
  };

  mock.method(sequelize, 'getQueryInterface', () => queryInterface);
  mock.method(sequelize, 'query', async (sql, opts = {}) => {
    executedQueries.push({ sql, replacements: opts.replacements || [] });
    if (sql.startsWith('SELECT name FROM SequelizeMeta')) {
      return [applied.map((name) => ({ name }))];
    }
    if (sql.startsWith('INSERT INTO SequelizeMeta')) {
      applied.push(opts.replacements[0]);
    }
    return [[]];
  });

  await runMigrations();

  assert.deepEqual(createdTables, ['SequelizeMeta', 'users', 'audit_logs', 'riwayat_legalitas', 'invoice_batches']);
  assert.deepEqual(applied, [
    '20261015120000-add-stnk-fields-to-vehicles.js',
    '20261201100000-add-rbac-audit-columns.js',
    '20261201110000-spk-workflow-status-migration.js',
    '20261201120000-ensure-vehicle-legalitas-columns.js',
    '20261201130000-ensure-riwayat-legalitas-table.js',
    '20261202100000-add-rincian-biaya-to-legalitas.js',
    '20261230100000-add-asset-management-fields-to-vehicles.js',
    '20261230150000-add-billing-warranty-audit-fields.js',
    '20261230163000-add-rekap-historis-to-spk.js',
    '20261230173000-add-repair-stage-indent-queue-to-spk.js',
    '20261230180000-add-change-order-and-chat-meta-to-spk.js',
    '20261230190000-add-invoice-batches-and-warranty-claims.js',
    '20261230200000-add-tanggal-rencana-masuk-to-spk.js'
  ]);
  assert.ok(addedSpkCols.includes('created_by'));
  assert.ok(addedSpkCols.includes('foto_kondisi_awal'));
  assert.ok(addedSpkCols.includes('rincian_biaya'));
  assert.ok(addedSpkCols.includes('tanggalSelesaiBengkel'));
  assert.ok(addedSpkCols.includes('nomor_nota'));
  assert.ok(addedSpkCols.includes('override_tanpa_nota'));
  assert.ok(addedSpkCols.includes('is_rekap_historis'));
  assert.ok(addedSpkCols.includes('tahap_perbaikan'));
  assert.ok(addedSpkCols.includes('status_antrean'));
  assert.ok(addedSpkCols.includes('tanggal_rencana_masuk'));
  assert.ok(addedSpkCols.includes('change_orders'));
  assert.ok(addedSpkCols.includes('chat_meta'));
  assert.ok(addedSpkCols.includes('invoice_batch_id'));
  assert.ok(addedSpkCols.includes('is_warranty_claim'));
  assert.ok(executedQueries.some((q) => q.sql.includes("SET status = 'PENGAJUAN' WHERE status = 'DRAFT'")));
  assert.ok(executedQueries.some((q) => q.sql.includes("SET status = 'SPK_TERBIT' WHERE status IN ('CHECKED', 'APPROVED')")));
  assert.ok(executedQueries.some((q) => q.sql.includes("SET status = 'SELESAI' WHERE status = 'COMPLETED'")));
  assert.ok(changedSpkCols.some((c) => c.col === 'vendorId' && c.allowNull === true));
  assert.ok(changedSpkCols.some((c) => c.col === 'nomorSPK' && c.allowNull === true));

  // Second run skips everything idempotently
  createdTables.length = 0;
  addedSpkCols.length = 0;
  await runMigrations();
  assert.deepEqual(createdTables, []);
  assert.deepEqual(addedSpkCols, []);
});
