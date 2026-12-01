'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map((t) => (typeof t === 'object' ? Object.values(t)[0] : t));

    if (!tableNames.includes('users')) {
      await queryInterface.createTable('users', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      nama_lengkap: {
        type: Sequelize.STRING(100),
        allowNull: false
      },
      email: {
        type: Sequelize.STRING(100),
        allowNull: false,
        unique: true
      },
      no_hp: {
        type: Sequelize.STRING(20),
        allowNull: false
      },
      nip_nik: {
        type: Sequelize.STRING(30),
        allowNull: true
      },
      nomor_polisi_daftar: {
        type: Sequelize.STRING(30),
        allowNull: true
      },
      password_hash: {
        type: Sequelize.STRING(255),
        allowNull: false
      },
      role: {
        type: Sequelize.ENUM('ADMIN', 'VENDOR', 'CLIENT'),
        allowNull: false,
        defaultValue: 'CLIENT'
      },
      status_akun: {
        type: Sequelize.ENUM('PENDING', 'ACTIVE', 'SUSPENDED'),
        allowNull: false,
        defaultValue: 'PENDING'
      },
      bengkel_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: 'master_vendors',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      kendaraan_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: 'master_vehicles',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });
    }

    if (!tableNames.includes('audit_logs')) {
      await queryInterface.createTable('audit_logs', {
      id: {
        type: Sequelize.BIGINT,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      aksi: {
        type: Sequelize.STRING(50),
        allowNull: false
      },
      entitas: {
        type: Sequelize.STRING(50),
        allowNull: false
      },
      entitas_id: {
        type: Sequelize.STRING(36),
        allowNull: false
      },
      detail_perubahan: {
        type: Sequelize.JSON,
        allowNull: true
      },
      ip_address: {
        type: Sequelize.STRING(45),
        allowNull: true
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });
    }

    const spkTable = await queryInterface.describeTable('spk_perbaikan');
    const addIfMissing = async (colName, definition) => {
      if (!Object.hasOwn(spkTable, colName)) {
        await queryInterface.addColumn('spk_perbaikan', colName, definition);
      }
    };

    await addIfMissing('created_by', {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL'
    });
    await addIfMissing('approved_by', {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL'
    });
    await addIfMissing('updated_by', {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL'
    });
    await addIfMissing('alasan_penolakan', { type: Sequelize.TEXT, allowNull: true });
    await addIfMissing('foto_kondisi_awal', { type: Sequelize.STRING, allowNull: true });
    await addIfMissing('foto_hasil_perbaikan', { type: Sequelize.STRING, allowNull: true });
    await addIfMissing('nota_url', { type: Sequelize.STRING, allowNull: true });
    await addIfMissing('rincian_biaya', { type: Sequelize.JSON, allowNull: true });
  },

  async down(queryInterface) {
    const columns = [
      'rincian_biaya',
      'nota_url',
      'foto_hasil_perbaikan',
      'foto_kondisi_awal',
      'alasan_penolakan',
      'updated_by',
      'approved_by',
      'created_by'
    ];
    for (const col of columns) {
      await queryInterface.removeColumn('spk_perbaikan', col);
    }
    await queryInterface.dropTable('audit_logs');
    await queryInterface.dropTable('users');
  }
};
