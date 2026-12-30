'use strict';

/**
 * Non-destructive migration for Vendor UX Polish:
 * Adds nullable `tanggal_rencana_masuk` (DATEONLY) on `spk_perbaikan`
 * for structured "Sudah Dijadwalkan Masuk" queue confirmations.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tableInfo = await queryInterface.describeTable('spk_perbaikan');
    if (!Object.hasOwn(tableInfo, 'tanggal_rencana_masuk')) {
      await queryInterface.addColumn('spk_perbaikan', 'tanggal_rencana_masuk', {
        type: Sequelize.DATEONLY,
        allowNull: true
      });
    }
  },

  async down(queryInterface) {
    const tableInfo = await queryInterface.describeTable('spk_perbaikan');
    if (Object.hasOwn(tableInfo, 'tanggal_rencana_masuk')) {
      await queryInterface.removeColumn('spk_perbaikan', 'tanggal_rencana_masuk');
    }
  }
};
