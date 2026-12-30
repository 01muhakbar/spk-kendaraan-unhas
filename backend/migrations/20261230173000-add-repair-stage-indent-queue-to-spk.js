'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const spkCols = await queryInterface.describeTable('spk_perbaikan');
    const addIfMissing = async (colName, definition) => {
      if (!Object.hasOwn(spkCols, colName)) {
        await queryInterface.addColumn('spk_perbaikan', colName, definition);
      }
    };

    await addIfMissing('tahap_perbaikan', {
      type: Sequelize.STRING(30),
      allowNull: true,
      defaultValue: 'DIKERJAKAN'
    });

    await addIfMissing('indent_info', {
      type: Sequelize.JSON,
      allowNull: true
    });

    await addIfMissing('riwayat_tahap_perbaikan', {
      type: Sequelize.JSON,
      allowNull: true
    });

    await addIfMissing('status_antrean', {
      type: Sequelize.STRING(30),
      allowNull: true
    });

    await addIfMissing('catatan_antrean', {
      type: Sequelize.STRING(250),
      allowNull: true
    });
  },

  async down(queryInterface) {
    const spkCols = await queryInterface.describeTable('spk_perbaikan');
    for (const col of [
      'catatan_antrean',
      'status_antrean',
      'riwayat_tahap_perbaikan',
      'indent_info',
      'tahap_perbaikan'
    ]) {
      if (Object.hasOwn(spkCols, col)) {
        await queryInterface.removeColumn('spk_perbaikan', col);
      }
    }
  }
};
