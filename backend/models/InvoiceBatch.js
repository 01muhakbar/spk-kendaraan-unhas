const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const VendorMaster = require('./VendorMaster');
const User = require('./User');

const InvoiceBatch = sequelize.define('InvoiceBatch', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  nomor_rekap: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true
  },
  vendorId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'master_vendors',
      key: 'id'
    }
  },
  periode: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  tanggal_pengajuan: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  status: {
    type: DataTypes.STRING(30),
    allowNull: false,
    defaultValue: 'DIAJUKAN'
  },
  jumlah_spk: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  subtotal_sparepart: {
    type: DataTypes.BIGINT,
    allowNull: false,
    defaultValue: 0
  },
  subtotal_jasa: {
    type: DataTypes.BIGINT,
    allowNull: false,
    defaultValue: 0
  },
  total_tagihan: {
    type: DataTypes.BIGINT,
    allowNull: false,
    defaultValue: 0
  },
  lampiran_url: {
    type: DataTypes.STRING,
    allowNull: true
  },
  catatan_vendor: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  catatan_keuangan: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  nomor_referensi_bayar: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  tanggal_bayar: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  submitted_by: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' }
  },
  verified_by: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' }
  },
  verified_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  paid_by: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' }
  },
  paid_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'invoice_batches',
  timestamps: true
});

InvoiceBatch.belongsTo(VendorMaster, { as: 'vendor', foreignKey: 'vendorId' });
InvoiceBatch.belongsTo(User, { as: 'submitter', foreignKey: 'submitted_by' });

module.exports = InvoiceBatch;
