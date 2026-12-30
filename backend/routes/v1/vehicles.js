const express = require('express');
const router = express.Router();
const vehicleController = require('../../controllers/vehicleController');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { addVehicleEventsClient, removeVehicleEventsClient } = require('../../services/vehicleEventsHub');

router.use(authenticate);

// GET /api/v1/vehicles/events — SSE realtime Master Kendaraan (khusus ADMIN)
router.get('/events', authorizeRoles('ADMIN'), (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const clientId = addVehicleEventsClient(res, req.user);
  res.write(`event: connected\ndata: ${JSON.stringify({ clientId, timestamp: new Date().toISOString() })}\n\n`);

  req.on('close', () => {
    removeVehicleEventsClient(clientId);
  });
});

// GET all vehicles with search filter (CLIENT terikat hanya melihat kendaraannya)
router.get('/', authorizeRoles('ADMIN', 'CLIENT'), vehicleController.getVehicles);

// POST bulk import vehicles (ADMIN only, mode aman anti-overwrite & anti-duplikat)
router.post('/bulk', authorizeRoles('ADMIN'), vehicleController.bulkImportVehicles);

// POST new vehicle (ADMIN only)
router.post('/', authorizeRoles('ADMIN'), vehicleController.createVehicle);

// PUT update vehicle (ADMIN only)
router.put('/:id', authorizeRoles('ADMIN'), vehicleController.updateVehicle);

// DELETE vehicle (ADMIN only, dicek relasi SPK/Legalitas/User sebelum menghapus)
router.delete('/:id', authorizeRoles('ADMIN'), vehicleController.deleteVehicle);

module.exports = router;
