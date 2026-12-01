'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Longgarkan nomorUrut, tahun, nomorSPK, dan vendorId untuk draf PENGAJUAN
    await queryInterface.changeColumn('spk_perbaikan', 'nomorUrut', {
      type: Sequelize.INTEGER,
      allowNull: true,
      defaultValue: null
    });

    await queryInterface.changeColumn('spk_perbaikan', 'tahun', {
      type: Sequelize.INTEGER,
      allowNull: true
    });

    await queryInterface.changeColumn('spk_perbaikan', 'nomorSPK', {
      type: Sequelize.STRING,
      allowNull: true
    });

    await queryInterface.changeColumn('spk_perbaikan', 'vendorId', {
      type: Sequelize.UUID,
      allowNull: true
    });

    // 2. Perluas ENUM sementara agar nilai status lama bisa dimigrasikan tanpa error truncating
    await queryInterface.changeColumn('spk_perbaikan', 'status', {
      type: Sequelize.ENUM(
        'DRAFT',
        'CHECKED',
        'APPROVED',
        'COMPLETED',
        'PENGAJUAN',
        'SPK_TERBIT',
        'DALAM_PERBAIKAN',
        'SELESAI',
        'ARSIP',
        'DITOLAK'
      ),
      allowNull: false,
      defaultValue: 'PENGAJUAN'
    });

    // 3. Petakan status lama ke siklus hidup SPK baru
    await queryInterface.sequelize.query("UPDATE spk_perbaikan SET status = 'PENGAJUAN' WHERE status = 'DRAFT'");
    await queryInterface.sequelize.query("UPDATE spk_perbaikan SET status = 'SPK_TERBIT' WHERE status IN ('CHECKED', 'APPROVED')");
    await queryInterface.sequelize.query("UPDATE spk_perbaikan SET status = 'SELESAI' WHERE status = 'COMPLETED'");

    // 4. Kunci ENUM ke daftar status baru
    await queryInterface.changeColumn('spk_perbaikan', 'status', {
      type: Sequelize.ENUM('PENGAJUAN', 'SPK_TERBIT', 'DALAM_PERBAIKAN', 'SELESAI', 'ARSIP', 'DITOLAK'),
      allowNull: false,
      defaultValue: 'PENGAJUAN'
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn('spk_perbaikan', 'status', {
      type: Sequelize.ENUM(
        'DRAFT',
        'CHECKED',
        'APPROVED',
        'COMPLETED',
        'PENGAJUAN',
        'SPK_TERBIT',
        'DALAM_PERBAIKAN',
        'SELESAI',
        'ARSIP',
        'DITOLAK'
      ),
      allowNull: false,
      defaultValue: 'DRAFT'
    });

    await queryInterface.sequelize.query("UPDATE spk_perbaikan SET status = 'DRAFT' WHERE status IN ('PENGAJUAN', 'DITOLAK')");
    await queryInterface.sequelize.query("UPDATE spk_perbaikan SET status = 'APPROVED' WHERE status IN ('SPK_TERBIT', 'DALAM_PERBAIKAN')");
    await queryInterface.sequelize.query("UPDATE spk_perbaikan SET status = 'COMPLETED' WHERE status IN ('SELESAI', 'ARSIP')");

    await queryInterface.changeColumn('spk_perbaikan', 'status', {
      type: Sequelize.ENUM('DRAFT', 'CHECKED', 'APPROVED', 'COMPLETED'),
      allowNull: false,
      defaultValue: 'DRAFT'
    });
  }
};
