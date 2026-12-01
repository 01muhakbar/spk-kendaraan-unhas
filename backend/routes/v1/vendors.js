const express = require('express');
const router = express.Router();
const VendorMaster = require('../../models/VendorMaster');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAuditSafe } = require('../../services/auditLogger');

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
    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'CREATE_VENDOR',
      entitas: 'VENDOR',
      entitasId: newVendor.id,
      detailPerubahan: { nama_bengkel: newVendor.nama_bengkel },
      ipAddress: getClientIp(req)
    });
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
      await logAuditSafe({
        userId: req.user?.id,
        aksi: 'UPDATE_VENDOR',
        entitas: 'VENDOR',
        entitasId: req.params.id,
        detailPerubahan: { nama_bengkel: updatedVendor?.nama_bengkel || req.body?.nama_bengkel || null },
        ipAddress: getClientIp(req)
      });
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
      await logAuditSafe({
        userId: req.user?.id,
        aksi: 'DELETE_VENDOR',
        entitas: 'VENDOR',
        entitasId: req.params.id,
        detailPerubahan: null,
        ipAddress: getClientIp(req)
      });
      return res.status(204).send();
    }
    throw new Error('Vendor not found');
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
