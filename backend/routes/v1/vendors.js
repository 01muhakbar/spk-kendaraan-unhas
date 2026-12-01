const express = require('express');
const router = express.Router();
const VendorMaster = require('../../models/VendorMaster');
const { authenticate, authorizeRoles } = require('../../middleware/auth');

router.use(authenticate);

// GET all vendors (VENDOR hanya melihat datanya sendiri)
router.get('/', authorizeRoles('ADMIN', 'VENDOR'), async (req, res) => {
  try {
    const where = req.user.role === 'VENDOR' ? { id: req.user.bengkel_id } : {};
    const vendors = await VendorMaster.findAll({ where });
    res.json(vendors);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST new vendor
router.post('/', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const newVendor = await VendorMaster.create(req.body);
    res.status(201).json(newVendor);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT update vendor
router.put('/:id', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const [updated] = await VendorMaster.update(req.body, { where: { id: req.params.id } });
    if (updated) {
      const updatedVendor = await VendorMaster.findByPk(req.params.id);
      return res.json(updatedVendor);
    }
    throw new Error('Vendor not found');
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE vendor
router.delete('/:id', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const deleted = await VendorMaster.destroy({ where: { id: req.params.id } });
    if (deleted) {
      return res.status(204).send();
    }
    throw new Error('Vendor not found');
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
