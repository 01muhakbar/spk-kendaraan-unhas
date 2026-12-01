'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const cols = await queryInterface.describeTable('master_vehicles');
    const addIfMissing = async (colName, definition) => {
      if (!Object.hasOwn(cols, colName)) {
        await queryInterface.addColumn('master_vehicles', colName, definition);
      }
    };

    await addIfMissing('jumlah_roda', {
      type: Sequelize.INTEGER,
      allowNull: true,
      defaultValue: 4
    });

    await addIfMissing('tgl_jatuh_tempo_pajak', {
      type: Sequelize.DATEONLY,
      allowNull: true
    });

    await addIfMissing('tgl_jatuh_tempo_stnk', {
      type: Sequelize.DATEONLY,
      allowNull: true
    });

    await addIfMissing('status_legalitas', {
      type: Sequelize.ENUM('AKTIF', 'WARNING', 'EXPIRED'),
      defaultValue: 'AKTIF'
    });
  },

  async down(queryInterface) {
    const cols = await queryInterface.describeTable('master_vehicles');
    for (const col of ['status_legalitas', 'tgl_jatuh_tempo_stnk', 'tgl_jatuh_tempo_pajak', 'jumlah_roda']) {
      if (Object.hasOwn(cols, col)) {
        await queryInterface.removeColumn('master_vehicles', col);
      }
    }
  }
};
