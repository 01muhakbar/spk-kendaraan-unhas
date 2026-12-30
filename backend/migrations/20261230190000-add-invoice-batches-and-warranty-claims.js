'use strict';

/**
 * Non-destructive migration for Paket P3:
 * 1. Creates `invoice_batches` table for monthly/periodic vendor invoice batching & payment tracking
 * 2. Adds `invoice_batch_id`, `status_pembayaran`, `parent_spk_id`, `is_warranty_claim`, and
 *    `warranty_claim_reason` to `spk_perbaikan` without touching existing rows or ENUMs
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const rawTables = await queryInterface.showAllTables();
    const existingTables = new Set(
      (Array.isArray(rawTables) ? rawTables : []).map((t) => (typeof t === 'string' ? t : t.tableName || t.name || String(t)))
    );

    if (!existingTables.has('invoice_batches')) {
      await queryInterface.createTable('invoice_batches', {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
          allowNull: false
        },
        nomor_rekap: {
          type: Sequelize.STRING(100),
          allowNull: false,
          unique: true
        },
        vendorId: {
          type: Sequelize.UUID,
          allowNull: false
        },
        periode: {
          type: Sequelize.STRING(30),
          allowNull: true
        },
        tanggal_pengajuan: {
          type: Sequelize.DATEONLY,
          allowNull: false
        },
        status: {
          type: Sequelize.STRING(30),
          allowNull: false,
          defaultValue: 'DIAJUKAN'
        },
        jumlah_spk: {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 0
        },
        subtotal_sparepart: {
          type: Sequelize.BIGINT,
          allowNull: false,
          defaultValue: 0
        },
        subtotal_jasa: {
          type: Sequelize.BIGINT,
          allowNull: false,
          defaultValue: 0
        },
        total_tagihan: {
          type: Sequelize.BIGINT,
          allowNull: false,
          defaultValue: 0
        },
        lampiran_url: {
          type: Sequelize.STRING,
          allowNull: true
        },
        catatan_vendor: {
          type: Sequelize.TEXT,
          allowNull: true
        },
        catatan_keuangan: {
          type: Sequelize.TEXT,
          allowNull: true
        },
        nomor_referensi_bayar: {
          type: Sequelize.STRING(120),
          allowNull: true
        },
        tanggal_bayar: {
          type: Sequelize.DATEONLY,
          allowNull: true
        },
        submitted_by: {
          type: Sequelize.UUID,
          allowNull: true
        },
        verified_by: {
          type: Sequelize.UUID,
          allowNull: true
        },
        verified_at: {
          type: Sequelize.DATE,
          allowNull: true
        },
        paid_by: {
          type: Sequelize.UUID,
          allowNull: true
        },
        paid_at: {
          type: Sequelize.DATE,
          allowNull: true
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        }
      });
    }

    const spkInfo = await queryInterface.describeTable('spk_perbaikan');
    const addIfMissing = async (column, definition) => {
      if (!Object.hasOwn(spkInfo, column)) {
        await queryInterface.addColumn('spk_perbaikan', column, definition);
      }
    };

    await addIfMissing('invoice_batch_id', {
      type: Sequelize.UUID,
      allowNull: true
    });
    await addIfMissing('status_pembayaran', {
      type: Sequelize.STRING(30),
      allowNull: true
    });
    await addIfMissing('parent_spk_id', {
      type: Sequelize.UUID,
      allowNull: true
    });
    await addIfMissing('is_warranty_claim', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });
    await addIfMissing('warranty_claim_reason', {
      type: Sequelize.TEXT,
      allowNull: true
    });
  },

  async down(queryInterface) {
    const spkInfo = await queryInterface.describeTable('spk_perbaikan');
    for (const col of ['warranty_claim_reason', 'is_warranty_claim', 'parent_spk_id', 'status_pembayaran', 'invoice_batch_id']) {
      if (Object.hasOwn(spkInfo, col)) {
        await queryInterface.removeColumn('spk_perbaikan', col);
      }
    }
    const rawTables = await queryInterface.showAllTables();
    const existingTables = new Set(
      (Array.isArray(rawTables) ? rawTables : []).map((t) => (typeof t === 'string' ? t : t.tableName || t.name || String(t)))
    );
    if (existingTables.has('invoice_batches')) {
      await queryInterface.dropTable('invoice_batches');
    }
  }
};
