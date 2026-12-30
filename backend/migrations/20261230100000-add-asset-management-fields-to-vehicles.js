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

    await addIfMissing('unit_kerja', {
      type: Sequelize.STRING(120),
      allowNull: true
    });

    await addIfMissing('kode_aset', {
      type: Sequelize.STRING(60),
      allowNull: true
    });

    await addIfMissing('tahun_pembuatan', {
      type: Sequelize.INTEGER,
      allowNull: true
    });

    await addIfMissing('jenis_bbm', {
      type: Sequelize.ENUM('BENSIN', 'SOLAR', 'HYBRID', 'LISTRIK_EV'),
      allowNull: true
    });

    await addIfMissing('status_operasional', {
      type: Sequelize.ENUM('AKTIF', 'RUSAK_BERAT', 'USUL_PENGHAPUSAN', 'NONAKTIF'),
      allowNull: false,
      defaultValue: 'AKTIF'
    });
  },

  async down(queryInterface) {
    const cols = await queryInterface.describeTable('master_vehicles');
    for (const col of ['status_operasional', 'jenis_bbm', 'tahun_pembuatan', 'kode_aset', 'unit_kerja']) {
      if (Object.hasOwn(cols, col)) {
        await queryInterface.removeColumn('master_vehicles', col);
      }
    }
  }
};
