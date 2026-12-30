const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Vehicle = sequelize.define('Vehicle', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  nomor_polisi: {
    type: DataTypes.STRING,
    allowNull: false
  },
  merek_type: {
    type: DataTypes.STRING,
    allowNull: false
  },
  jenis_kendaraan: {
    type: DataTypes.STRING,
    allowNull: false
  },
  nama_sopir: {
    type: DataTypes.STRING,
    allowNull: true
  },
  unit_kerja: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  kode_aset: {
    type: DataTypes.STRING(60),
    allowNull: true
  },
  tahun_pembuatan: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  jenis_bbm: {
    type: DataTypes.ENUM('BENSIN', 'SOLAR', 'HYBRID', 'LISTRIK_EV'),
    allowNull: true
  },
  status_operasional: {
    type: DataTypes.ENUM('AKTIF', 'RUSAK_BERAT', 'USUL_PENGHAPUSAN', 'NONAKTIF'),
    allowNull: false,
    defaultValue: 'AKTIF'
  },
  model: {
    type: DataTypes.STRING,
    allowNull: true
  },
  warna: {
    type: DataTypes.STRING,
    allowNull: true
  },
  isi_silinder: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  jumlah_roda: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 4
  },
  no_rangka: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true
  },
  no_mesin: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true
  },
  tgl_jatuh_tempo_pajak: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  tgl_jatuh_tempo_stnk: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  status_legalitas: {
    type: DataTypes.ENUM('AKTIF', 'WARNING', 'EXPIRED'),
    defaultValue: 'AKTIF'
  }
}, {
  tableName: 'master_vehicles',
  timestamps: true
});

module.exports = Vehicle;
