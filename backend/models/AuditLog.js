const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const AuditLog = sequelize.define('AuditLog', {
  id: {
    type: DataTypes.BIGINT,
    autoIncrement: true,
    primaryKey: true
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  aksi: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  entitas: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  entitas_id: {
    type: DataTypes.STRING(36),
    allowNull: false
  },
  detail_perubahan: {
    type: DataTypes.JSON,
    allowNull: true
  },
  ip_address: {
    type: DataTypes.STRING(45),
    allowNull: true
  }
}, {
  tableName: 'audit_logs',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false
});

AuditLog.belongsTo(User, { as: 'actor', foreignKey: 'user_id' });

module.exports = AuditLog;
