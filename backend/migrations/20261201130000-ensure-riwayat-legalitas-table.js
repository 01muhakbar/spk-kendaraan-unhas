'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map((t) => (typeof t === 'object' ? Object.values(t)[0] : t));

    if (!tableNames.includes('riwayat_legalitas')) {
      await queryInterface.createTable('riwayat_legalitas', {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
          allowNull: false
        },
        vehicleId: {
          type: Sequelize.UUID,
          allowNull: false,
          references: {
            model: 'master_vehicles',
            key: 'id'
          },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE'
        },
        jenis_pengurusan: {
          type: Sequelize.STRING,
          allowNull: false
        },
        tanggal_pembayaran: {
          type: Sequelize.DATEONLY,
          allowNull: false
        },
        biaya_pengurusan: {
          type: Sequelize.INTEGER,
          allowNull: false
        },
        bukti_dokumen_url: {
          type: Sequelize.STRING,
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
  },

  async down(queryInterface) {
    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map((t) => (typeof t === 'object' ? Object.values(t)[0] : t));
    if (tableNames.includes('riwayat_legalitas')) {
      await queryInterface.dropTable('riwayat_legalitas');
    }
  }
};
