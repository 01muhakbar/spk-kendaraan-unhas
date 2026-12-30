const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const Vehicle = require('./Vehicle');
const VendorMaster = require('./VendorMaster');
const User = require('./User');

const SPK = sequelize.define('SPK', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  nomorUrut: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: null
  },
  tahun: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: () => new Date().getFullYear()
  },
  nomorSPK: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true
  },
  tanggalLaporan: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  daftarKerusakan: {
    type: DataTypes.JSON,
    allowNull: false,
    defaultValue: []
  },
  tabelPengecekan: {
    type: DataTypes.JSON,
    allowNull: true,
    defaultValue: []
  },
  tanggalPengecekan: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  tanggalPersetujuan: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  tabelPekerjaan: {
    type: DataTypes.JSON,
    allowNull: true,
    defaultValue: []
  },
  masaGaransi: {
    type: DataTypes.STRING,
    allowNull: true
  },
  garansiNilai: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  garansiSatuan: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  tanggalBerakhirGaransi: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  tanggalMasukBengkel: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  tanggalSelesaiBengkel: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  is_rekap_historis: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  tahap_perbaikan: {
    type: DataTypes.STRING(30),
    allowNull: true,
    defaultValue: 'DIKERJAKAN'
  },
  indent_info: {
    type: DataTypes.JSON,
    allowNull: true
  },
  riwayat_tahap_perbaikan: {
    type: DataTypes.JSON,
    allowNull: true
  },
  status_antrean: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  catatan_antrean: {
    type: DataTypes.STRING(250),
    allowNull: true
  },
  tanggal_rencana_masuk: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  change_orders: {
    type: DataTypes.JSON,
    allowNull: true
  },
  chat_meta: {
    type: DataTypes.JSON,
    allowNull: true
  },
  invoice_batch_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  status_pembayaran: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  parent_spk_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  is_warranty_claim: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  warranty_claim_reason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('PENGAJUAN', 'SPK_TERBIT', 'DALAM_PERBAIKAN', 'SELESAI', 'ARSIP', 'DITOLAK'),
    allowNull: false,
    defaultValue: 'PENGAJUAN'
  },
  penerimaType: {
    type: DataTypes.ENUM('Otomatis', 'Manual'),
    defaultValue: 'Otomatis'
  },
  pelaporType: {
    type: DataTypes.ENUM('Otomatis', 'Manual'),
    defaultValue: 'Otomatis'
  },
  tabelPekerjaanType: {
    type: DataTypes.ENUM('Otomatis', 'Manual'),
    defaultValue: 'Otomatis'
  },
  // Foreign Keys
  vehicleId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'master_vehicles',
      key: 'id'
    }
  },
  vendorId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'master_vendors',
      key: 'id'
    }
  },
  // RBAC Ownership, Workflow & Evidence Columns
  created_by: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  approved_by: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  updated_by: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  alasan_penolakan: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  foto_kondisi_awal: {
    type: DataTypes.STRING,
    allowNull: true
  },
  foto_hasil_perbaikan: {
    type: DataTypes.STRING,
    allowNull: true
  },
  nota_url: {
    type: DataTypes.STRING,
    allowNull: true
  },
  nomor_nota: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  tanggal_nota: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  rincian_biaya: {
    type: DataTypes.JSON,
    allowNull: true
  },
  override_tanpa_nota: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  override_reason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  override_by: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  override_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'spk_perbaikan',
  timestamps: true,
  paranoid: true,
  indexes: [
    {
      unique: true,
      fields: ['nomorUrut', 'tahun'],
      name: 'unique_nomor_spk_per_tahun'
    }
  ]
});

// Relationships
SPK.belongsTo(Vehicle, { as: 'vehicle', foreignKey: 'vehicleId' });
SPK.belongsTo(VendorMaster, { as: 'vendor', foreignKey: 'vendorId' });
SPK.belongsTo(User, { as: 'creator', foreignKey: 'created_by' });
SPK.belongsTo(User, { as: 'approver', foreignKey: 'approved_by' });
SPK.belongsTo(User, { as: 'updater', foreignKey: 'updated_by' });

module.exports = SPK;
