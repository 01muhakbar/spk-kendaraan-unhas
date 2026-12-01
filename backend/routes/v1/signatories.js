const express = require('express');
const router = express.Router();
const Signatory = require('../../models/Signatory');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAuditSafe } = require('../../services/auditLogger');

router.use(authenticate);

// GET all signatories, optionally filtered by ?role=
router.get('/', authorizeRoles('ADMIN', 'VENDOR', 'CLIENT'), async (req, res) => {
  try {
    const whereClause = req.query.role ? { kategori_peran: req.query.role.toUpperCase() } : {};
    const signatories = await Signatory.findAll({ where: whereClause });
    res.json(signatories);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST new signatory
router.post('/', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const newSignatory = await Signatory.create(req.body);
    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'CREATE_SIGNATORY',
      entitas: 'SIGNATORY',
      entitasId: newSignatory.id,
      detailPerubahan: { nama_lengkap: newSignatory.nama_lengkap, kategori_peran: newSignatory.kategori_peran },
      ipAddress: getClientIp(req)
    });
    res.status(201).json(newSignatory);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT update signatory
router.put('/:id', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const [updated] = await Signatory.update(req.body, { where: { id: req.params.id } });
    if (updated) {
      const updatedSignatory = await Signatory.findByPk(req.params.id);
      await logAuditSafe({
        userId: req.user?.id,
        aksi: 'UPDATE_SIGNATORY',
        entitas: 'SIGNATORY',
        entitasId: req.params.id,
        detailPerubahan: { nama_lengkap: updatedSignatory?.nama_lengkap || null, kategori_peran: updatedSignatory?.kategori_peran || null },
        ipAddress: getClientIp(req)
      });
      return res.json(updatedSignatory);
    }
    throw new Error('Signatory not found');
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE signatory
router.delete('/:id', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const deleted = await Signatory.destroy({ where: { id: req.params.id } });
    if (deleted) {
      await logAuditSafe({
        userId: req.user?.id,
        aksi: 'DELETE_SIGNATORY',
        entitas: 'SIGNATORY',
        entitasId: req.params.id,
        detailPerubahan: null,
        ipAddress: getClientIp(req)
      });
      return res.status(204).send();
    }
    throw new Error('Signatory not found');
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
