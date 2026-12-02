const express = require('express');
const router = express.Router();
const { DataTypes } = require('sequelize');
const { Vehicle, RiwayatLegalitas, Signatory, SystemSetting } = require('../../models');
const { generateSamsatLetterPDF } = require('../../services/samsatPdfGenerator');
const { generateLegalitasExcel } = require('../../services/legalitasExcelGenerator');
const sequelize = require('../../config/database');
const moment = require('moment');
const { authenticate, authorizeRoles } = require('../../middleware/auth');
const { getClientIp, logAuditSafe } = require('../../services/auditLogger');

router.use(authenticate, authorizeRoles('ADMIN'));

let legalitasColumnsReady = false;
async function ensureLegalitasDetailColumns() {
  if (legalitasColumnsReady) return;
  try {
    if (!sequelize || typeof sequelize.getQueryInterface !== 'function') {
      legalitasColumnsReady = true;
      return;
    }
    const qi = sequelize.getQueryInterface();
    if (!qi || typeof qi.describeTable !== 'function') {
      legalitasColumnsReady = true;
      return;
    }
    const cols = await qi.describeTable('riwayat_legalitas');
    if (cols) {
      if (!Object.hasOwn(cols, 'rincian_biaya')) {
        await qi.addColumn('riwayat_legalitas', 'rincian_biaya', { type: DataTypes.JSON, allowNull: true });
      }
      if (!Object.hasOwn(cols, 'nomor_dokumen_biaya')) {
        await qi.addColumn('riwayat_legalitas', 'nomor_dokumen_biaya', { type: DataTypes.STRING(100), allowNull: true });
      }
      if (!Object.hasOwn(cols, 'digunakan_pada')) {
        await qi.addColumn('riwayat_legalitas', 'digunakan_pada', { type: DataTypes.STRING(150), allowNull: true });
      }
    }
    legalitasColumnsReady = true;
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('Skip/warn ensureLegalitasDetailColumns:', err.message);
    }
    legalitasColumnsReady = true;
  }
}

function normalizeRincianBiaya(rincianBiaya) {
  if (!Array.isArray(rincianBiaya)) return null;
  const cleaned = rincianBiaya
    .map((item) => ({
      uraian: String(item?.uraian || '').trim(),
      nominal: Math.max(0, Math.round(Number(item?.nominal) || 0))
    }))
    .filter((item) => item.uraian.length > 0);
  return cleaned.length > 0 ? cleaned : null;
}

async function fetchKopSettingsAndLogo() {
  const defaultKop = {
    KOP_KIRI_1: 'KEMENTERIAN PENDIDIKAN TINGGI, SAINS,',
    KOP_KIRI_2: 'DAN TEKNOLOGI',
    KOP_KIRI_3: 'UNIVERSITAS HASANUDDIN',
    KOP_KIRI_4: '',
    KOP_KANAN_1: 'Jalan Perintis Kemerdekaan Km. 10',
    KOP_KANAN_2: 'Tamalanrea, Makassar 90245',
    KOP_KANAN_3: '',
    KOP_KANAN_4: 'e-mail: office@unhas.ac.id',
    KOP_KANAN_5: 'Laman: www.unhas.ac.id'
  };

  const settings = await SystemSetting.findAll();
  const kopSettings = { ...defaultKop };
  let logoUrl = null;

  settings.forEach((s) => {
    if (s.setting_key === 'LOGO_KOP_SURAT') {
      logoUrl = s.setting_value;
    } else {
      kopSettings[s.setting_key] = s.setting_value;
    }
  });

  return { kopSettings, logoUrl };
}

// POST /api/v1/legalitas - Proses transaksi pembayaran pajak
router.post('/', async (req, res) => {
  await ensureLegalitasDetailColumns();
  const t = await sequelize.transaction();

  try {
    const {
      vehicleId,
      jenisPengurusan,
      tanggalPembayaran,
      biayaPengurusan,
      dokumenBuktiUrl,
      nomorPolisiBaru,
      rincianBiaya,
      nomorDokumenBiaya,
      digunakanPada
    } = req.body;

    const normalizedRincian = normalizeRincianBiaya(rincianBiaya);
    const effectiveBiaya = normalizedRincian
      ? normalizedRincian.reduce((sum, item) => sum + item.nominal, 0)
      : biayaPengurusan;

    if (!vehicleId || !jenisPengurusan || !tanggalPembayaran || effectiveBiaya == null || Number.isNaN(Number(effectiveBiaya))) {
      throw new Error("Lengkapi data yang diwajibkan");
    }

    if (['PLAT_5_TAHUN', 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN'].includes(jenisPengurusan)) {
      if (!nomorPolisiBaru || nomorPolisiBaru.trim() === '') {
        throw new Error("Nomor Polisi baru wajib diisi untuk pergantian plat");
      }
    }

    // 1. Ambil data kendaraan saat ini
    const vehicle = await Vehicle.findByPk(vehicleId, { transaction: t });
    if (!vehicle) {
      throw new Error("Kendaraan tidak ditemukan");
    }

    // 2. Catat histori pembayaran ke tabel Riwayat_Legalitas
    const riwayatBaru = await RiwayatLegalitas.create({
      vehicleId,
      jenis_pengurusan: jenisPengurusan,
      tanggal_pembayaran: tanggalPembayaran,
      biaya_pengurusan: effectiveBiaya,
      bukti_dokumen_url: dokumenBuktiUrl || null,
      rincian_biaya: normalizedRincian,
      nomor_dokumen_biaya: nomorDokumenBiaya ? String(nomorDokumenBiaya).trim() : null,
      digunakan_pada: digunakanPada ? String(digunakanPada).trim() : null
    }, { transaction: t });

    // 3. Kalkulasi perpanjangan tanggal jatuh tempo
    let perpanjanganPajak = moment(vehicle.tgl_jatuh_tempo_pajak || new Date());
    let perpanjanganStnk = moment(vehicle.tgl_jatuh_tempo_stnk || new Date());

    if (jenisPengurusan === 'PAJAK_1_TAHUN') {
      perpanjanganPajak.add(1, 'years');
    } else if (jenisPengurusan === 'PLAT_5_TAHUN') {
      perpanjanganStnk.add(5, 'years');
    } else if (jenisPengurusan === 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN') {
      perpanjanganPajak.add(1, 'years');
      perpanjanganStnk.add(5, 'years');
    }

    // 4. Update tabel Master Kendaraan (Reset status menjadi AKTIF dan update nomor polisi jika ada)
    const updateData = {
      tgl_jatuh_tempo_pajak: perpanjanganPajak.format('YYYY-MM-DD'),
      tgl_jatuh_tempo_stnk: perpanjanganStnk.format('YYYY-MM-DD'),
      status_legalitas: 'AKTIF'
    };

    if (['PLAT_5_TAHUN', 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN'].includes(jenisPengurusan) && nomorPolisiBaru) {
      updateData.nomor_polisi = nomorPolisiBaru.toUpperCase();
    }

    await vehicle.update(updateData, { transaction: t });

    // 5. Commit transaksi jika semua langkah berhasil
    await t.commit();

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'BAYAR_LEGALITAS',
      entitas: 'LEGALITAS',
      entitasId: riwayatBaru.id,
      detailPerubahan: {
        vehicleId,
        nomor_polisi: updateData.nomor_polisi || vehicle.nomor_polisi,
        jenis_pengurusan: jenisPengurusan,
        biaya_pengurusan: effectiveBiaya,
        tanggal_pembayaran: tanggalPembayaran
      },
      ipAddress: getClientIp(req)
    });

    res.status(201).json({
      message: "Pembayaran pajak berhasil dicatat. Status legalitas kendaraan telah kembali AKTIF.",
      data: riwayatBaru
    });

  } catch (error) {
    // 6. Rollback (batalkan) jika terjadi kegagalan di tengah jalan
    await t.rollback();
    console.error("Gagal mencatat legalitas:", error);
    res.status(500).json({ error: error.message || "Terjadi kesalahan server" });
  }
});

// GET /api/v1/legalitas/riwayat - Mendapatkan riwayat pembayaran
router.get('/riwayat', async (req, res) => {
  try {
    await ensureLegalitasDetailColumns();
    const riwayat = await RiwayatLegalitas.findAll({
      include: [{ model: Vehicle, as: 'vehicle' }],
      order: [['tanggal_pembayaran', 'DESC']]
    });
    res.json(riwayat);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/v1/legalitas/:id - Update riwayat pembayaran
router.put('/:id', async (req, res) => {
  try {
    await ensureLegalitasDetailColumns();
    const record = await RiwayatLegalitas.findByPk(req.params.id);
    if (!record) return res.status(404).json({ error: "Data tidak ditemukan" });

    const {
      jenisPengurusan,
      tanggalPembayaran,
      biayaPengurusan,
      dokumenBuktiUrl,
      nomorPolisiBaru,
      rincianBiaya,
      nomorDokumenBiaya,
      digunakanPada
    } = req.body;

    const normalizedRincian = rincianBiaya !== undefined ? normalizeRincianBiaya(rincianBiaya) : undefined;
    const effectiveBiaya = normalizedRincian
      ? normalizedRincian.reduce((sum, item) => sum + item.nominal, 0)
      : biayaPengurusan;

    const updatePayload = {
      jenis_pengurusan: jenisPengurusan,
      tanggal_pembayaran: tanggalPembayaran,
      biaya_pengurusan: effectiveBiaya,
      bukti_dokumen_url: dokumenBuktiUrl || null
    };

    if (rincianBiaya !== undefined) {
      updatePayload.rincian_biaya = normalizedRincian;
    }
    if (nomorDokumenBiaya !== undefined) {
      updatePayload.nomor_dokumen_biaya = nomorDokumenBiaya ? String(nomorDokumenBiaya).trim() : null;
    }
    if (digunakanPada !== undefined) {
      updatePayload.digunakan_pada = digunakanPada ? String(digunakanPada).trim() : null;
    }

    await record.update(updatePayload);

    // Update vehicle's nomor polisi if applicable
    if (['PLAT_5_TAHUN', 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN'].includes(jenisPengurusan) && nomorPolisiBaru) {
      const vehicle = await Vehicle.findByPk(record.vehicleId);
      if (vehicle) {
        await vehicle.update({ nomor_polisi: nomorPolisiBaru.toUpperCase() });
      }
    }

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'UPDATE_LEGALITAS',
      entitas: 'LEGALITAS',
      entitasId: record.id,
      detailPerubahan: { jenis_pengurusan: jenisPengurusan, biaya_pengurusan: biayaPengurusan, tanggal_pembayaran: tanggalPembayaran },
      ipAddress: getClientIp(req)
    });

    res.json({ message: "Riwayat pembayaran berhasil diperbarui", data: record });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/v1/legalitas/:id - Hapus riwayat pembayaran
router.delete('/:id', async (req, res) => {
  try {
    const record = await RiwayatLegalitas.findByPk(req.params.id);
    if (!record) return res.status(404).json({ error: "Data tidak ditemukan" });
    await record.destroy();
    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'DELETE_LEGALITAS',
      entitas: 'LEGALITAS',
      entitasId: req.params.id,
      detailPerubahan: { vehicleId: record.vehicleId, jenis_pengurusan: record.jenis_pengurusan },
      ipAddress: getClientIp(req)
    });
    res.json({ message: "Riwayat pembayaran berhasil dihapus" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/legalitas/cetak-surat - Generate Surat Rekomendasi & Kuasa SAMSAT PDF
router.post('/cetak-surat', async (req, res) => {
  try {
    const { vehicleId, nomorSurat, perihalSurat, pemberiKuasaId, penerimaKuasaId, jumlahRoda } = req.body;

    if (!vehicleId || !pemberiKuasaId || !penerimaKuasaId) {
      return res.status(400).json({ error: "Parameter tidak lengkap: vehicleId, pemberiKuasaId, dan penerimaKuasaId wajib diisi." });
    }

    // Pembaruan Kueri Sequelize dengan atribut spesifikasi STNK eksplisit
    const vehicleData = await Vehicle.findOne({
      where: { id: vehicleId },
      attributes: [
        'id',
        'nomor_polisi',
        'merek_type',
        'jenis_kendaraan',
        'model',
        'no_rangka',
        'no_mesin',
        'warna',
        'isi_silinder',
        'jumlah_roda'
      ]
    });

    if (!vehicleData) {
      return res.status(404).json({ error: "Data kendaraan tidak ditemukan." });
    }

    const pemberiKuasa = await Signatory.findByPk(pemberiKuasaId);
    if (!pemberiKuasa) {
      return res.status(404).json({ error: "Data pejabat pemberi kuasa tidak ditemukan." });
    }

    const penerimaKuasa = await Signatory.findByPk(penerimaKuasaId);
    if (!penerimaKuasa) {
      return res.status(404).json({ error: "Data staf penerima kuasa tidak ditemukan." });
    }

    // Penanganan Nilai Null (Fallback Data)
    const sanitizedVehicle = {
      id: vehicleData.id,
      nomor_polisi: vehicleData.nomor_polisi ? vehicleData.nomor_polisi.trim() : '-',
      merek_type: vehicleData.merek_type ? vehicleData.merek_type.trim() : '-',
      merek: vehicleData.merek_type ? vehicleData.merek_type.trim() : '-',
      jenis_kendaraan: vehicleData.jenis_kendaraan ? vehicleData.jenis_kendaraan.trim() : '-',
      jenis: vehicleData.jenis_kendaraan ? vehicleData.jenis_kendaraan.trim() : '-',
      model: vehicleData.model && vehicleData.model.trim() ? vehicleData.model.trim() : '-',
      no_rangka: vehicleData.no_rangka && vehicleData.no_rangka.trim() ? vehicleData.no_rangka.trim() : '-',
      no_mesin: vehicleData.no_mesin && vehicleData.no_mesin.trim() ? vehicleData.no_mesin.trim() : '-',
      warna: vehicleData.warna && vehicleData.warna.trim() ? vehicleData.warna.trim() : '-',
      isi_silinder: vehicleData.isi_silinder != null ? `${vehicleData.isi_silinder} cc` : '-',
      jumlah_roda: (jumlahRoda !== undefined && jumlahRoda !== null && String(jumlahRoda).trim() !== '')
        ? parseInt(jumlahRoda, 10)
        : (vehicleData.jumlah_roda || null)
    };

    const sanitizedPemberi = {
      nama: pemberiKuasa.nama_lengkap || '-',
      nama_lengkap: pemberiKuasa.nama_lengkap || '-',
      nip: pemberiKuasa.nip_nik || '-',
      nip_nik: pemberiKuasa.nip_nik || '-',
      jabatan: pemberiKuasa.jabatan || 'Kepala Subdirektorat Kerumahtanggaan dan Keprotokolan',
      alamat: 'Jl. P. Kemerdekaan Km. 10 Makassar'
    };

    const sanitizedPenerima = {
      nama: penerimaKuasa.nama_lengkap || '-',
      nama_lengkap: penerimaKuasa.nama_lengkap || '-',
      nip: penerimaKuasa.nip_nik || '-',
      nip_nik: penerimaKuasa.nip_nik || '-',
      jabatan: penerimaKuasa.jabatan || 'Staf Operasional',
      alamat: 'Jl. P. Kemerdekaan Km. 10 Makassar'
    };

    // Ambil Pengaturan Kop & Logo identik dengan Pratinjau Dokumen SPK
    const { kopSettings, logoUrl } = await fetchKopSettingsAndLogo();

    const pdfBuffer = await generateSamsatLetterPDF({
      vehicle: sanitizedVehicle,
      pemberiKuasa: sanitizedPemberi,
      penerimaKuasa: sanitizedPenerima,
      nomorSurat: nomorSurat || '65969/UN4.1.6.1.3/PL.10.04/2026',
      perihalSurat: perihalSurat || 'Pembayaran Pajak Tahunan dan Pergantian STNK',
      kopSettings,
      logoUrl
    });

    const cleanPlat = (sanitizedVehicle.nomor_polisi || 'KENDARAAN').replace(/\s+/g, '_');
    const filename = `Surat_Kuasa_SAMSAT_${cleanPlat}_${new Date().getFullYear()}.pdf`;

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'CETAK_SURAT_SAMSAT',
      entitas: 'LEGALITAS',
      entitasId: vehicleId,
      detailPerubahan: { nomor_polisi: sanitizedVehicle.nomor_polisi, nomor_surat: nomorSurat || null },
      ipAddress: getClientIp(req)
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.status(200).send(pdfBuffer);
  } catch (error) {
    console.error("Gagal membuat PDF Surat SAMSAT:", error);
    res.status(500).json({ error: "Gagal membuat PDF: " + error.message });
  }
});

async function handleExportExcel(req, res) {
  try {
    await ensureLegalitasDetailColumns();
    const record = await RiwayatLegalitas.findByPk(req.params.id, {
      include: [{ model: Vehicle, as: 'vehicle' }]
    });
    if (!record) {
      return res.status(404).json({ error: 'Data riwayat legalitas tidak ditemukan' });
    }

    const params = { ...req.query, ...(req.body && typeof req.body === 'object' ? req.body : {}) };
    const hideZeroRows = params.hideZeroRows === true || params.hideZeroRows === 'true' || params.hideZeroRows === '1';
    const nomorDokumen = typeof params.nomorDokumen === 'string' ? params.nomorDokumen.trim() : '';
    const pengurusanText = typeof params.pengurusanText === 'string' ? params.pengurusanText.trim() : '';
    const digunakanPada = typeof params.digunakanPada === 'string' ? params.digunakanPada.trim() : '';
    const tanggalDokumen = typeof params.tanggalDokumen === 'string' ? params.tanggalDokumen.trim() : '';
    const saveRincian = params.saveRincian === true || params.saveRincian === 'true';

    const hasRincianPayload = Array.isArray(params.rincianBiaya);
    const normalizedRincian = hasRincianPayload ? normalizeRincianBiaya(params.rincianBiaya) : null;

    if (saveRincian) {
      const updatePayload = {};
      if (hasRincianPayload) {
        updatePayload.rincian_biaya = normalizedRincian;
        if (normalizedRincian) {
          updatePayload.biaya_pengurusan = normalizedRincian.reduce((sum, item) => sum + item.nominal, 0);
        }
      }
      if (typeof params.nomorDokumen === 'string') {
        updatePayload.nomor_dokumen_biaya = nomorDokumen || null;
      }
      if (typeof params.digunakanPada === 'string') {
        updatePayload.digunakan_pada = digunakanPada || null;
      }
      if (Object.keys(updatePayload).length > 0 && typeof record.update === 'function') {
        await record.update(updatePayload);
      }
    }

    const signatories = await Signatory.findAll();
    const resolveSignatory = (id, fallbackFn) => {
      if (id !== undefined && id !== null && id !== '') {
        const found = signatories.find((s) => String(s.id) === String(id));
        if (found) return found;
      }
      return fallbackFn(signatories) || null;
    };

    const pejabatMengetahui = resolveSignatory(
      params.pejabatMengetahuiId,
      (list) => list.find((s) => s.kategori_peran === 'KASUBDIT') || list[0]
    );
    const pejabatKeuangan = resolveSignatory(
      params.pejabatKeuanganId,
      (list) => list.find((s) => s.kategori_peran === 'TEKNISI')
        || list.find((s) => !pejabatMengetahui || s.id !== pejabatMengetahui.id)
    );

    const { kopSettings, logoUrl } = await fetchKopSettingsAndLogo();

    const excelBuffer = await generateLegalitasExcel({
      record,
      vehicle: record.vehicle || {},
      pejabatMengetahui,
      pejabatKeuangan,
      kopSettings,
      logoUrl,
      options: {
        hideZeroRows,
        nomorDokumen: nomorDokumen || undefined,
        pengurusanText: pengurusanText || undefined,
        digunakanPada: digunakanPada || undefined,
        tanggalDokumen: tanggalDokumen || undefined,
        rincianBiaya: normalizedRincian || undefined
      }
    });

    const noPolisiRaw = record.vehicle?.nomor_polisi || 'KENDARAAN';
    const cleanPlat = String(noPolisiRaw).trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]/g, '') || 'KENDARAAN';
    const yearFallback = record.tanggal_pembayaran ? new Date(record.tanggal_pembayaran).getFullYear() : new Date().getFullYear();
    const docNomorRaw = nomorDokumen || record.nomor_dokumen_biaya || `${String(record.id || '').slice(0, 6)}_Kend-UH_${yearFallback}`;
    const cleanNomor = String(docNomorRaw).trim().replace(/[\\/]+/g, '-').replace(/[^A-Za-z0-9._-]/g, '_') || 'DOKUMEN';
    const filename = `Perincian_Biaya_${cleanPlat}_${cleanNomor}.xlsx`;

    await logAuditSafe({
      userId: req.user?.id,
      aksi: 'EXPORT_EXCEL_LEGALITAS',
      entitas: 'LEGALITAS',
      entitasId: record.id,
      detailPerubahan: {
        nomor_polisi: record.vehicle?.nomor_polisi || null,
        jenis_pengurusan: record.jenis_pengurusan,
        nomor_dokumen: docNomorRaw,
        hide_zero_rows: hideZeroRows,
        saved_rincian: saveRincian
      },
      ipAddress: getClientIp(req)
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', excelBuffer.length);
    return res.status(200).send(excelBuffer);
  } catch (error) {
    console.error('Gagal mengekspor Excel Perincian Biaya Legalitas:', error);
    return res.status(500).json({ error: 'Gagal membuat Excel: ' + error.message });
  }
}

router.get('/:id/export-excel', handleExportExcel);
router.post('/:id/export-excel', handleExportExcel);

module.exports = router;
