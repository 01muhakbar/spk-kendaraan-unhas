const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const VendorMaster = require('./VendorMaster');
const Vehicle = require('./Vehicle');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  nama_lengkap: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  email: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true
  },
  no_hp: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  nip_nik: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  nomor_polisi_daftar: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  password_hash: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  role: {
    type: DataTypes.ENUM('ADMIN', 'VENDOR', 'CLIENT'),
    allowNull: false,
    defaultValue: 'CLIENT'
  },
  status_akun: {
    type: DataTypes.ENUM('PENDING', 'ACTIVE', 'SUSPENDED'),
    allowNull: false,
    defaultValue: 'PENDING'
  },
  bengkel_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'master_vendors',
      key: 'id'
    }
  },
  kendaraan_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'master_vehicles',
      key: 'id'
    }
  }
}, {
  tableName: 'users',
  timestamps: true,
  underscored: true
});

User.belongsTo(VendorMaster, { as: 'bengkel', foreignKey: 'bengkel_id' });
User.belongsTo(Vehicle, { as: 'kendaraan', foreignKey: 'kendaraan_id' });

module.exports = User;
