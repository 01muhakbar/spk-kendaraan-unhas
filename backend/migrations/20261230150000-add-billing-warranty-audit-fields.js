'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const vendorCols = await queryInterface.describeTable('master_vendors');
    if (!Object.hasOwn(vendorCols, 'tarif_jasa_persen')) {
      await queryInterface.addColumn('master_vendors', 'tarif_jasa_persen', {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
        defaultValue: 10.00
      });
    }

    const spkCols = await queryInterface.describeTable('spk_perbaikan');
    const addSpkCol = async (colName, definition) => {
      if (!Object.hasOwn(spkCols, colName)) {
        await queryInterface.addColumn('spk_perbaikan', colName, definition);
      }
    };

    await addSpkCol('tanggalSelesaiBengkel', {
      type: Sequelize.DATEONLY,
      allowNull: true
    });

    await addSpkCol('garansiNilai', {
      type: Sequelize.INTEGER,
      allowNull: true
    });

    await addSpkCol('garansiSatuan', {
      type: Sequelize.STRING(20),
      allowNull: true
    });

    await addSpkCol('tanggalBerakhirGaransi', {
      type: Sequelize.DATEONLY,
      allowNull: true
    });

    await addSpkCol('nomor_nota', {
      type: Sequelize.STRING(100),
      allowNull: true
    });

    await addSpkCol('tanggal_nota', {
      type: Sequelize.DATEONLY,
      allowNull: true
    });

    await addSpkCol('override_tanpa_nota', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });

    await addSpkCol('override_reason', {
      type: Sequelize.TEXT,
      allowNull: true
    });

    await addSpkCol('override_by', {
      type: Sequelize.UUID,
      allowNull: true
    });

    await addSpkCol('override_at', {
      type: Sequelize.DATE,
      allowNull: true
    });
  },

  async down(queryInterface) {
    const spkCols = await queryInterface.describeTable('spk_perbaikan');
    for (const col of [
      'override_at',
      'override_by',
      'override_reason',
      'override_tanpa_nota',
      'tanggal_nota',
      'nomor_nota',
      'tanggalBerakhirGaransi',
      'garansiSatuan',
      'garansiNilai',
      'tanggalSelesaiBengkel'
    ]) {
      if (Object.hasOwn(spkCols, col)) {
        await queryInterface.removeColumn('spk_perbaikan', col);
      }
    }

    const vendorCols = await queryInterface.describeTable('master_vendors');
    if (Object.hasOwn(vendorCols, 'tarif_jasa_persen')) {
      await queryInterface.removeColumn('master_vendors', 'tarif_jasa_persen');
    }
  }
};
