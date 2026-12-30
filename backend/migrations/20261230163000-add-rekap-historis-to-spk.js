'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const spkCols = await queryInterface.describeTable('spk_perbaikan');
    if (!Object.hasOwn(spkCols, 'is_rekap_historis')) {
      await queryInterface.addColumn('spk_perbaikan', 'is_rekap_historis', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false
      });
    }
  },

  async down(queryInterface) {
    const spkCols = await queryInterface.describeTable('spk_perbaikan');
    if (Object.hasOwn(spkCols, 'is_rekap_historis')) {
      await queryInterface.removeColumn('spk_perbaikan', 'is_rekap_historis');
    }
  }
};
