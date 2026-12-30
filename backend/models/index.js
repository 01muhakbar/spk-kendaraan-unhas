const sequelize = require('../config/database');
const Vehicle = require('./Vehicle');
const Signatory = require('./Signatory');
const VendorMaster = require('./VendorMaster');
const SPK = require('./SPK');
const SystemSetting = require('./SystemSetting');
const RiwayatLegalitas = require('./RiwayatLegalitas');
const User = require('./User');
const AuditLog = require('./AuditLog');
const InvoiceBatch = require('./InvoiceBatch');

// Register every model before schema preparation or request handling.
const syncDatabase = async () => {
  await sequelize.sync({ alter: true });
};

module.exports.sequelize = sequelize;
module.exports.syncDatabase = syncDatabase;
module.exports.Vehicle = Vehicle;
module.exports.Signatory = Signatory;
module.exports.VendorMaster = VendorMaster;
module.exports.SPK = SPK;
module.exports.SystemSetting = SystemSetting;
module.exports.RiwayatLegalitas = RiwayatLegalitas;
module.exports.User = User;
module.exports.AuditLog = AuditLog;
module.exports.InvoiceBatch = InvoiceBatch;
