// Initialize PDFKit font resolver early for Vercel Serverless
require('./services/pdfkitFontResolver');

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const fs = require('fs');
const path = require('path');
// (Hapus import awal syncDatabase yang rusak di Vercel)

// Import rute v1
const authRoutes = require('./routes/v1/auth');
const adminUsersRoutes = require('./routes/v1/adminUsers');
const adminAuditLogsRoutes = require('./routes/v1/adminAuditLogs');
const vehicleRoutes = require('./routes/v1/vehicles');
const signatoryRoutes = require('./routes/v1/signatories');
const vendorRoutes = require('./routes/v1/vendors');
const spkRoutes = require('./routes/v1/spk');
const invoiceRoutes = require('./routes/v1/invoices');
const settingsRoutes = require('./routes/v1/settings');
const legalitasRoutes = require('./routes/v1/legalitas');
const { authenticate, authorizeRoles } = require('./middleware/auth');

// Setup Cron Jobs
require('./cron/legalitasCron');

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

app.use(cors((req, callback) => {
  const origin = req.headers.origin;
  if (!origin || allowedOrigins.includes(origin)) {
    return callback(null, { origin: true, credentials: true });
  }
  const forwardedHost = req.headers['x-forwarded-host'] || req.headers.host;
  if (forwardedHost) {
    const cleanHost = String(forwardedHost).split(',')[0].trim();
    if (origin === `https://${cleanHost}` || origin === `http://${cleanHost}`) {
      return callback(null, { origin: true, credentials: true });
    }
  }
  return callback(null, { origin: false });
}));
app.use(cookieParser());
app.use(express.json());

// API Routes v1
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/admin/users', adminUsersRoutes);
app.use('/api/v1/admin/audit-logs', adminAuditLogsRoutes);
app.use('/api/v1/vehicles', vehicleRoutes);
app.use('/api/v1/signatories', signatoryRoutes);
app.use('/api/v1/vendors', vendorRoutes);
app.use('/api/v1/spk', spkRoutes);
app.use('/api/v1/invoices', invoiceRoutes);
app.use('/api/v1/settings', settingsRoutes);
app.use('/api/v1/legalitas', legalitasRoutes);
app.use('/api/v1/analytics', require('./routes/v1/analytics'));

// Endpoint khusus untuk Sinkronisasi Database di Production (Eksklusif ADMIN)
app.get('/api/v1/force-sync', authenticate, authorizeRoles('ADMIN'), async (req, res) => {
  try {
    // Muat langsung tanpa melalui models/index.js (Vercel workaround)
    require('./models/SystemSetting');
    require('./models/Vehicle');
    require('./models/VendorMaster');
    require('./models/Signatory');
    require('./models/User');
    require('./models/AuditLog');
    require('./models/SPK');
    require('./models/RiwayatLegalitas');
    const sequelize = require('./config/database');
    
    try {
      const [indexes] = await sequelize.query("SHOW INDEX FROM master_vehicles WHERE Column_name = 'nomor_polisi' AND Non_unique = 0");
      for (const idx of indexes) {
        if (idx.Key_name !== 'PRIMARY') {
          await sequelize.query(`ALTER TABLE master_vehicles DROP INDEX ${idx.Key_name}`);
        }
      }
    } catch (e) {
      console.log('Error dropping index dynamically:', e.message);
    }
    
    await sequelize.sync({ alter: true });
    res.json({ message: 'Database tables synchronized successfully! Unique constraints on vehicles removed.' });
  } catch (err) {
    res.status(500).json({ error: 'Database sync failed: ' + err.message, stack: err.stack });
  }
});

app.get('/api/v1/db-indexes', authenticate, authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const sequelize = require('./config/database');
    const [results] = await sequelize.query('SHOW INDEX FROM master_vehicles');
    res.json({ indexes: results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/v1/debug', authenticate, authorizeRoles('ADMIN'), (req, res) => {
  try {
    const SystemSetting = require('./models/SystemSetting');
    res.json({
      SystemSettingLoaded: !!SystemSetting,
      env: {
        DB_HOST: !!process.env.DB_HOST,
        DB_DIALECT: process.env.DB_DIALECT,
        CLOUDINARY: !!process.env.CLOUDINARY_URL
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});
const PORT = process.env.PORT || 5000;

// Sajikan build frontend (dist) untuk deployment Node.js tunggal (seperti Hostinger / VPS)
const frontendDistPath = path.resolve(__dirname, '../frontend/dist');
if (!process.env.VERCEL && fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
  app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
}

if (!process.env.VERCEL && (require.main === module || typeof PhusionPassenger !== 'undefined')) {
  app.listen(PORT, async (err) => {
    if (err) {
      console.error(`Gagal memulai server di port ${PORT}:`, err.message);
      process.exit(1);
    }
    console.log(`Server is running on port ${PORT}`);
  });
}

// Export the Express API for Vercel Serverless
module.exports = app;
