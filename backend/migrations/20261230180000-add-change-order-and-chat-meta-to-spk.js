'use strict';

/**
 * Non-destructive migration for Paket P2:
 * - Adds `change_orders` (JSON) for structured supplement/additional cost requests & approvals (> Rp 2.000.000 flag)
 * - Adds `chat_meta` (JSON) for O(1) 2-way unread chat badges & read timestamps per role
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tableInfo = await queryInterface.describeTable('spk_perbaikan');
    const addIfMissing = async (column, definition) => {
      if (!Object.hasOwn(tableInfo, column)) {
        await queryInterface.addColumn('spk_perbaikan', column, definition);
      }
    };

    await addIfMissing('change_orders', {
      type: Sequelize.JSON,
      allowNull: true
    });

    await addIfMissing('chat_meta', {
      type: Sequelize.JSON,
      allowNull: true
    });
  },

  async down(queryInterface) {
    const tableInfo = await queryInterface.describeTable('spk_perbaikan');
    const removeIfPresent = async (column) => {
      if (Object.hasOwn(tableInfo, column)) {
        await queryInterface.removeColumn('spk_perbaikan', column);
      }
    };

    await removeIfPresent('chat_meta');
    await removeIfPresent('change_orders');
  }
};
