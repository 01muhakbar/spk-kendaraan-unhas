const express = require('express');
const router = express.Router();
const vehicleController = require('../../controllers/vehicleController');
const { authenticate, authorizeRoles } = require('../../middleware/auth');

router.use(authenticate);

// GET all vehicles with search filter (CLIENT terikat hanya melihat kendaraannya)
router.get('/', authorizeRoles('ADMIN', 'CLIENT'), vehicleController.getVehicles);

// POST bulk import vehicles (ADMIN only)
router.post('/bulk', authorizeRoles('ADMIN'), vehicleController.bulkImportVehicles);

// POST new vehicle (ADMIN only)
router.post('/', authorizeRoles('ADMIN'), vehicleController.createVehicle);

// PUT update vehicle (ADMIN only)
router.put('/:id', authorizeRoles('ADMIN'), vehicleController.updateVehicle);

// DELETE vehicle (ADMIN only)
router.delete('/:id', authorizeRoles('ADMIN'), vehicleController.deleteVehicle);

module.exports = router;
