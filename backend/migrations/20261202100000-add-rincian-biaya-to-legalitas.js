'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const cols = await queryInterface.describeTable('riwayat_legalitas');
    const addIfMissing = async (colName, definition) => {
      if (!Object.hasOwn(cols, colName)) {
        await queryInterface.addColumn('riwayat_legalitas', colName, definition);
      }
    };

    await addIfMissing('rincian_biaya', {
      type: Sequelize.JSON,
      allowNull: true
    });

    await addIfMissing('nomor_dokumen_biaya', {
      type: Sequelize.STRING(100),
      allowNull: true
    });

    await addIfMissing('digunakan_pada', {
      type: Sequelize.STRING(150),
      allowNull: true
    });
  },

  async down(queryInterface) {
    const cols = await queryInterface.describeTable('riwayat_legalitas');
    for (const col of ['digunakan_pada', 'nomor_dokumen_biaya', 'rincian_biaya']) {
      if (Object.hasOwn(cols, col)) {
        await queryInterface.removeColumn('riwayat_legalitas', col);
      }
    }
  }
};
