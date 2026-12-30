const express = require('express');
const { z } = require('zod');
const router = express.Router();
const Signatory = require('../../models/Signatory');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAuditSafe } = require('../../services/auditLogger');
const {
  addSignatoryEventsClient,
  removeSignatoryEventsClient,
  broadcastSignatoryEvent
} = require('../../services/signatoryEventsHub');

const VALID_ROLES = ['DIREKTUR', 'KASUBDIT', 'KASI_TU', 'TEKNISI'];
const ROLE_ORDER = { DIREKTUR: 1, KASUBDIT: 2, KASI_TU: 3, TEKNISI: 4 };
const ROLE_LABELS = {
  DIREKTUR: 'Direktur',
  KASUBDIT: 'Kepala Subdit',
  KASI_TU: 'Kepala Seksi TU',
  TEKNISI: 'Teknisi Otomotif'
};
const REQUIRED_PRINT_ROLES = new Set(['KASUBDIT', 'KASI_TU', 'TEKNISI']);

const normalizeNipCompact = (val) => String(val || '').replace(/\s+/g, '').toUpperCase();
const toPlain = (record) => (record && typeof record.toJSON === 'function' ? record.toJSON() : record);

const signatorySchema = z.object({
  nama_lengkap: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(120, 'Nama lengkap maksimal 120 karakter'),
  nip_nik: z.string().trim().min(5, 'NIP/NIK minimal 5 karakter').max(40, 'NIP/NIK maksimal 40 karakter'),
  jabatan: z.string().trim().min(2, 'Jabatan cetak minimal 2 karakter').max(150, 'Jabatan cetak maksimal 150 karakter'),
  kategori_peran: z.enum(VALID_ROLES, { message: 'Kategori peran tidak valid.' })
});

const sortSignatories = (list) => [...list].sort((a, b) => {
  const rankDiff = (ROLE_ORDER[a.kategori_peran] || 99) - (ROLE_ORDER[b.kategori_peran] || 99);
  if (rankDiff !== 0) return rankDiff;
  const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
  const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
  if (timeA !== timeB) return timeA - timeB;
  return String(a.nama_lengkap || '').localeCompare(String(b.nama_lengkap || ''), 'id');
});

const findDuplicateNipSignatory = async (rawNip, excludeId = null) => {
  const target = normalizeNipCompact(rawNip);
  if (!target) return null;
  const rows = await Signatory.findAll({ attributes: ['id', 'nama_lengkap', 'nip_nik'] });
  if (!Array.isArray(rows)) return null;
  return rows.find((row) => {
    if (excludeId && String(row.id) === String(excludeId)) return false;
    return normalizeNipCompact(row.nip_nik) === target;
  }) || null;
};

router.use(authenticate);

// GET /api/v1/signatories/events — SSE realtime Pejabat & Teknisi (khusus ADMIN)
router.get('/events', authorizeRoles('ADMIN'), (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const clientId = addSignatoryEventsClient(res, req.user);
  res.write(`event: connected\ndata: ${JSON.stringify({ clientId, timestamp: new Date().toISOString() })}\n\n`);

  req.on('close', () => {
    removeSignatoryEventsClient(clientId);
  });
});

// GET all signatories, optionally filtered by ?role=
router.get('/', authorizeRoles('ADMIN', 'VENDOR', 'CLIENT'), async (req, res) => {
  try {
    const whereClause = {};
    if (req.query.role) {
      const normalizedRole = String(req.query.role).trim().toUpperCase();
      if (!VALID_ROLES.includes(normalizedRole)) {
        return res.status(400).json({ error: 'Parameter role tidak valid.' });
      }
      whereClause.kategori_peran = normalizedRole;
    }
    const signatories = await Signatory.findAll({ where: whereClause });
    res.json(sortSignatories(signatories));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST new signatory (ADMIN only, validasi ketat + anti-duplikat NIP/NIK)
router.post('/', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const parsed = signatorySchema.safeParse(req.body || {});
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Data pejabat/teknisi tidak valid.';
      return res.status(400).json({ error: firstError, details: parsed.error.issues });
    }

    const dupNip = await findDuplicateNipSignatory(parsed.data.nip_nik);
    if (dupNip) {
      return res.status(409).json({
        error: `NIP/NIK "${parsed.data.nip_nik}" sudah terdaftar atas nama ${dupNip.nama_lengkap}.`
      });
    }

    const newSignatory = await Signatory.create(parsed.data);
    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'CREATE_SIGNATORY',
      entitas: 'SIGNATORY',
      entitasId: newSignatory.id,
      detailPerubahan: {
        nama_lengkap: newSignatory.nama_lengkap,
        nip_nik: newSignatory.nip_nik,
        jabatan: newSignatory.jabatan,
        kategori_peran: newSignatory.kategori_peran
      },
      ipAddress: getClientIp(req)
    });

    broadcastSignatoryEvent({
      type: 'SIGNATORY_CREATED',
      signatory: toPlain(newSignatory),
      actorName: req.user?.nama_lengkap || null
    });

    res.status(201).json(newSignatory);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT update signatory (ADMIN only, validasi ketat + proteksi peran wajib cetak SPK/SAMSAT)
router.put('/:id', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const signatory = await Signatory.findByPk(req.params.id);
    if (!signatory) {
      return res.status(404).json({ error: 'Data pejabat/teknisi tidak ditemukan.' });
    }

    const parsed = signatorySchema.safeParse(req.body || {});
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Data pejabat/teknisi tidak valid.';
      return res.status(400).json({ error: firstError, details: parsed.error.issues });
    }

    // Jika mengganti peran dari peran wajib cetak SPK/SAMSAT, pastikan masih ada pejabat lain pada peran tersebut
    if (
      REQUIRED_PRINT_ROLES.has(signatory.kategori_peran) &&
      parsed.data.kategori_peran !== signatory.kategori_peran
    ) {
      const sameRoleCount = await Signatory.count({ where: { kategori_peran: signatory.kategori_peran } });
      if (sameRoleCount <= 1) {
        const roleLabel = ROLE_LABELS[signatory.kategori_peran] || signatory.kategori_peran;
        return res.status(409).json({
          error: `Peran ${signatory.nama_lengkap} tidak dapat dipindahkan karena merupakan satu-satunya pejabat dengan peran ${roleLabel} yang dibutuhkan untuk cetak SPK & Surat SAMSAT. Tambahkan pengganti terlebih dahulu.`
        });
      }
    }

    const dupNip = await findDuplicateNipSignatory(parsed.data.nip_nik, req.params.id);
    if (dupNip) {
      return res.status(409).json({
        error: `NIP/NIK "${parsed.data.nip_nik}" sudah digunakan oleh ${dupNip.nama_lengkap}.`
      });
    }

    await signatory.update(parsed.data);
    const updatedSignatory = await Signatory.findByPk(req.params.id);

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'UPDATE_SIGNATORY',
      entitas: 'SIGNATORY',
      entitasId: req.params.id,
      detailPerubahan: {
        nama_lengkap: updatedSignatory?.nama_lengkap || parsed.data.nama_lengkap,
        nip_nik: updatedSignatory?.nip_nik || parsed.data.nip_nik,
        jabatan: updatedSignatory?.jabatan || parsed.data.jabatan,
        kategori_peran: updatedSignatory?.kategori_peran || parsed.data.kategori_peran
      },
      ipAddress: getClientIp(req)
    });

    broadcastSignatoryEvent({
      type: 'SIGNATORY_UPDATED',
      signatory: toPlain(updatedSignatory || signatory),
      actorName: req.user?.nama_lengkap || null
    });

    return res.json(updatedSignatory || signatory);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE signatory — Dilindungi agar penandatangan wajib cetak SPK & SAMSAT terakhir tidak bisa terhapus
router.delete('/:id', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const signatory = await Signatory.findByPk(req.params.id);
    if (!signatory) {
      return res.status(404).json({ error: 'Data pejabat/teknisi tidak ditemukan.' });
    }

    if (REQUIRED_PRINT_ROLES.has(signatory.kategori_peran)) {
      const sameRoleCount = await Signatory.count({ where: { kategori_peran: signatory.kategori_peran } });
      if (sameRoleCount <= 1) {
        const roleLabel = ROLE_LABELS[signatory.kategori_peran] || signatory.kategori_peran;
        return res.status(409).json({
          error: `Tidak dapat menghapus ${signatory.nama_lengkap} karena merupakan satu-satunya pejabat dengan peran ${roleLabel} yang dibutuhkan untuk cetak SPK & Surat SAMSAT. Tambahkan pengganti terlebih dahulu atau gunakan tombol Edit.`
        });
      }
    }

    const deletedSnapshot = {
      id: signatory.id,
      nama_lengkap: signatory.nama_lengkap,
      nip_nik: signatory.nip_nik,
      jabatan: signatory.jabatan,
      kategori_peran: signatory.kategori_peran
    };

    if (typeof signatory.destroy === 'function') {
      await signatory.destroy();
    } else {
      await Signatory.destroy({ where: { id: signatory.id } });
    }

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'DELETE_SIGNATORY',
      entitas: 'SIGNATORY',
      entitasId: deletedSnapshot.id,
      detailPerubahan: {
        nama_lengkap: deletedSnapshot.nama_lengkap,
        nip_nik: deletedSnapshot.nip_nik,
        jabatan: deletedSnapshot.jabatan,
        kategori_peran: deletedSnapshot.kategori_peran
      },
      ipAddress: getClientIp(req)
    });

    broadcastSignatoryEvent({
      type: 'SIGNATORY_DELETED',
      signatoryId: deletedSnapshot.id,
      actorName: req.user?.nama_lengkap || null
    });

    return res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
