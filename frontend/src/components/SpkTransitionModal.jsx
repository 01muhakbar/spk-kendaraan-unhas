import { useState } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';
import { buildEditableTabelPekerjaan } from '../utils/tabelPekerjaan';
import {
  ALL_SPK_STATUS_OPTIONS as ALL_STATUS_OPTIONS,
  STATUS_REQUIRES_VENDOR,
  SEQUENTIAL_TRANSITIONS as SEQUENTIAL_NEXT
} from '../constants/spkStatuses';

/** Modal handling standard role transitions as well as Admin Full Status Override. */
const SpkTransitionModal = ({ spk, targetStatus, adminFullMode = false, vendors = [], onClose, onSuccess }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isFullControl = isAdmin && adminFullMode;

  const [selectedStatus, setSelectedStatus] = useState(targetStatus || spk?.status || 'PENGAJUAN');
  const [vendorId, setVendorId] = useState(spk?.vendorId || '');
  const [tanggalPersetujuan, setTanggalPersetujuan] = useState(spk?.tanggalPersetujuan || new Date().toISOString().slice(0, 10));
  const [alasanPenolakan, setAlasanPenolakan] = useState(spk?.alasan_penolakan || '');
  const [catatanAdmin, setCatatanAdmin] = useState('');
  const [tanggalMasukBengkel, setTanggalMasukBengkel] = useState(spk?.tanggalMasukBengkel || new Date().toISOString().slice(0, 10));
  const [masaGaransi, setMasaGaransi] = useState(spk?.masaGaransi || '');
  const [fotoHasil, setFotoHasil] = useState(spk?.foto_hasil_perbaikan || '');
  const [notaUrl, setNotaUrl] = useState(spk?.nota_url || '');
  const [totalBiaya, setTotalBiaya] = useState('');
  const [keteranganBiaya, setKeteranganBiaya] = useState('');
  const [konfirmasiSerahTerima, setKonfirmasiSerahTerima] = useState(false);
  const [pekerjaanRows, setPekerjaanRows] = useState(() => buildEditableTabelPekerjaan(spk));
  const [editPekerjaanOpen, setEditPekerjaanOpen] = useState(false);

  const [uploadingField, setUploadingField] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!spk || !targetStatus) return null;

  const effectiveTarget = isFullControl ? selectedStatus : targetStatus;
  const isNonLinear = isFullControl && (
    spk.status === 'ARSIP' ||
    !SEQUENTIAL_NEXT.has(`${spk.status}->${effectiveTarget}`)
  );
  const needsVendorSelection =
    effectiveTarget === 'SPK_TERBIT' ||
    (isFullControl && STATUS_REQUIRES_VENDOR.has(effectiveTarget));

  const uploadEvidence = async (file, type, setter) => {
    if (!file) return;
    setUploadingField(type);
    setError('');
    const formData = new FormData();
    formData.append('file', file);
    try {
      const { data } = await axios.post(`${API}/spk/upload-evidence?type=${type}`, formData);
      setter(data.url);
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.message || 'Gagal mengunggah file bukti.');
    } finally {
      setUploadingField('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (effectiveTarget === spk.status) {
      setError(`Status SPK sudah berada pada ${spk.status}. Pilih status tujuan yang berbeda.`);
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        targetStatus: effectiveTarget,
        ...(isFullControl ? { adminOverride: true } : {})
      };

      if (needsVendorSelection) {
        if (vendorId) payload.vendorId = vendorId;
        if (tanggalPersetujuan) payload.tanggalPersetujuan = tanggalPersetujuan;
      }

      if (effectiveTarget === 'DITOLAK') {
        payload.alasan_penolakan = alasanPenolakan;
      } else if (effectiveTarget === 'DALAM_PERBAIKAN') {
        payload.tanggalMasukBengkel = tanggalMasukBengkel;
      } else if (effectiveTarget === 'SELESAI') {
        if (fotoHasil && fotoHasil.trim()) payload.foto_hasil_perbaikan = fotoHasil.trim();
        if (notaUrl && notaUrl.trim()) payload.nota_url = notaUrl.trim();
        payload.masaGaransi = masaGaransi;
        if (totalBiaya) {
          payload.rincian_biaya = [{ keterangan: keteranganBiaya || 'Total Perbaikan', biaya: Number(totalBiaya) }];
        }
        if (editPekerjaanOpen) {
          payload.tabelPekerjaan = pekerjaanRows;
        }
      } else if (effectiveTarget === 'ARSIP') {
        payload.konfirmasi_serah_terima = isFullControl ? true : konfirmasiSerahTerima;
      }

      if (isAdmin && catatanAdmin.trim()) {
        payload.catatan_admin = catatanAdmin.trim();
      }

      const { data } = await axios.patch(`${API}/spk/${spk.id}/transition`, payload);
      onSuccess?.(data);
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.message || 'Transisi status gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center pb-3 border-b mb-4">
          <h3 className="text-lg font-bold text-gray-800">
            {isFullControl ? (
              <>Kelola Status SPK (Full Control)</>
            ) : (
              <>Ubah Status SPK → <span className="text-blue-700">{effectiveTarget}</span></>
            )}
          </h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-700 font-bold text-lg">✕</button>
        </div>

        <p className="text-xs text-gray-500 mb-4">
          Kendaraan: <strong>{spk.vehicle?.nomor_polisi || '-'}</strong> • Status saat ini: <strong>{spk.status}</strong>
        </p>

        {isFullControl ? (
          <div className="bg-slate-50 border-l-4 border-slate-700 text-slate-800 p-3 rounded text-xs mb-4">
            <strong>Mode Admin Full Status Control:</strong> Admin dapat mengubah ke status mana pun (maju, loncat tahap, revisi mundur, atau buka kembali arsip/ditolak). Semua perubahan dicatat ke Audit Log dan tersinkron real-time.
          </div>
        ) : (
          isAdmin && ['DALAM_PERBAIKAN', 'SELESAI'].includes(effectiveTarget) && (
            <div className="bg-blue-50 border-l-4 border-blue-600 text-blue-800 p-3 rounded text-xs mb-4">
              <strong>Mode Admin Operational Override:</strong> Anda mengelola status perbaikan mewakili bengkel rekanan. Aktivitas ini dicatat ke Audit Log.
            </div>
          )
        )}

        {error && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isFullControl && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Pilih Target Status SPK *</label>
              <select
                required
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setError('');
                }}
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm font-medium bg-white"
              >
                {ALL_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          )}

          {needsVendorSelection && (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Bengkel Rekanan {(!spk.vendorId || effectiveTarget === 'SPK_TERBIT') ? '*' : '(Opsional ubah bengkel)'}
                </label>
                <select
                  required={!spk.vendorId || effectiveTarget === 'SPK_TERBIT'}
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
                >
                  <option value="">-- Pilih Bengkel --</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>{v.nama_bengkel}</option>
                  ))}
                </select>
              </div>
              {(!spk.nomorSPK || effectiveTarget === 'SPK_TERBIT') && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Tanggal Persetujuan *</label>
                  <input
                    type="date"
                    required
                    value={tanggalPersetujuan}
                    onChange={(e) => setTanggalPersetujuan(e.target.value)}
                    className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              )}
              {!spk.nomorSPK && (
                <p className="text-xs text-blue-700 bg-blue-50 p-2.5 rounded">
                  Nomor SPK resmi akan digenerate otomatis oleh server saat status diaktifkan.
                </p>
              )}
            </>
          )}

          {effectiveTarget === 'DITOLAK' && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Alasan Penolakan *</label>
              <textarea
                required
                rows={3}
                value={alasanPenolakan}
                onChange={(e) => setAlasanPenolakan(e.target.value)}
                placeholder="Jelaskan alasan pengajuan ditolak..."
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>
          )}

          {effectiveTarget === 'DALAM_PERBAIKAN' && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Tanggal Kendaraan Masuk Bengkel *</label>
              <input
                type="date"
                required
                value={tanggalMasukBengkel}
                onChange={(e) => setTanggalMasukBengkel(e.target.value)}
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>
          )}

          {effectiveTarget === 'SELESAI' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Foto Hasil Perbaikan (JPG/PNG/WEBP) <span className="font-normal text-gray-500">(Opsional)</span>
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => uploadEvidence(e.target.files?.[0], 'hasil_perbaikan', setFotoHasil)}
                  className="block w-full text-xs text-gray-600"
                />
                {uploadingField === 'hasil_perbaikan' && <p className="text-xs text-blue-600 mt-1">Mengunggah foto...</p>}
                {fotoHasil && <p className="text-xs text-green-700 mt-1 break-all">Foto tersimpan: {fotoHasil}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Dokumen / Foto Nota Perbaikan (JPG/PNG/PDF) {isAdmin ? '(Opsional jika ada Total Biaya atau Catatan Admin)' : '(Wajib jika Total Biaya kosong)'}
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => uploadEvidence(e.target.files?.[0], 'nota', setNotaUrl)}
                  className="block w-full text-xs text-gray-600"
                />
                {uploadingField === 'nota' && <p className="text-xs text-blue-600 mt-1">Mengunggah nota...</p>}
                {notaUrl && <p className="text-xs text-green-700 mt-1 break-all">Nota tersimpan: {notaUrl}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Total Biaya (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    value={totalBiaya}
                    onChange={(e) => setTotalBiaya(e.target.value)}
                    placeholder="Contoh: 500000"
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Masa Garansi</label>
                  <input
                    type="text"
                    value={masaGaransi}
                    onChange={(e) => setMasaGaransi(e.target.value)}
                    placeholder="Contoh: 3 Bulan"
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Ringkasan Pekerjaan / Biaya</label>
                <input
                  type="text"
                  value={keteranganBiaya}
                  onChange={(e) => setKeteranganBiaya(e.target.value)}
                  placeholder="Contoh: Penggantian oli dan kampas rem"
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                />
                {!isAdmin && (
                  <p className="text-[11px] text-gray-500 mt-1">
                    Tips: Mengisi Total Biaya (Rp) tetap valid menyelesaikan SPK meskipun nota belum diunggah.
                  </p>
                )}
              </div>

              <div className="border border-gray-200 rounded-lg p-3 bg-gray-50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-gray-700">
                    Tabel Pekerjaan Realisasi — Lembar 5 ({pekerjaanRows.length} item)
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditPekerjaanOpen((prev) => !prev)}
                    className="text-xs font-semibold text-blue-700 hover:underline"
                  >
                    {editPekerjaanOpen ? 'Tutup Editor' : '✏️ Sesuaikan Daftar Pekerjaan'}
                  </button>
                </div>
                {editPekerjaanOpen && (
                  <div className="mt-3 space-y-2">
                    {pekerjaanRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                        <input
                          type="text"
                          value={row.jenisPekerjaan}
                          onChange={(e) => setPekerjaanRows((prev) => prev.map((r, i) => (i === idx ? { ...r, jenisPekerjaan: e.target.value } : r)))}
                          placeholder="Jenis Pekerjaan *"
                          className="col-span-6 p-1.5 border border-gray-300 rounded text-xs bg-white"
                        />
                        <input
                          type="text"
                          value={row.satuan}
                          onChange={(e) => setPekerjaanRows((prev) => prev.map((r, i) => (i === idx ? { ...r, satuan: e.target.value } : r)))}
                          placeholder="Satuan"
                          className="col-span-3 p-1.5 border border-gray-300 rounded text-xs bg-white"
                        />
                        <input
                          type="text"
                          value={row.kuantitas}
                          onChange={(e) => setPekerjaanRows((prev) => prev.map((r, i) => (i === idx ? { ...r, kuantitas: e.target.value } : r)))}
                          placeholder="Qty"
                          className="col-span-2 p-1.5 border border-gray-300 rounded text-xs bg-white text-center"
                        />
                        <button
                          type="button"
                          onClick={() => pekerjaanRows.length > 1 && setPekerjaanRows((prev) => prev.filter((_, i) => i !== idx))}
                          disabled={pekerjaanRows.length <= 1}
                          className="col-span-1 text-red-500 text-xs font-bold disabled:opacity-30"
                          title="Hapus baris"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                    {pekerjaanRows.length < 30 && (
                      <button
                        type="button"
                        onClick={() => setPekerjaanRows((prev) => [...prev, { jenisPekerjaan: '', satuan: '', kuantitas: '' }])}
                        className="text-xs text-blue-600 font-semibold hover:underline"
                      >
                        + Tambah Pekerjaan
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {effectiveTarget === 'ARSIP' && !isFullControl && (
            <label className="flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900 cursor-pointer">
              <input
                type="checkbox"
                checked={konfirmasiSerahTerima}
                onChange={(e) => setKonfirmasiSerahTerima(e.target.checked)}
                className="mt-1 w-4 h-4"
              />
              <span>
                Saya mengonfirmasi bahwa kendaraan telah diserahterimakan ke sopir/pengguna dan data SPK ini siap dikunci permanen sebagai <strong>ARSIP</strong>.
              </span>
            </label>
          )}

          {isAdmin && (isFullControl || ['DALAM_PERBAIKAN', 'SELESAI'].includes(effectiveTarget)) && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {isNonLinear && effectiveTarget !== 'DITOLAK'
                  ? 'Catatan / Alasan Override Admin *'
                  : effectiveTarget === 'SELESAI'
                  ? 'Catatan Penyelesaian Admin (Wajib jika nota dan total biaya belum diisi)'
                  : 'Catatan Admin (Opsional)'}
              </label>
              <input
                type="text"
                required={Boolean(isNonLinear && effectiveTarget !== 'DITOLAK')}
                value={catatanAdmin}
                onChange={(e) => setCatatanAdmin(e.target.value)}
                placeholder={
                  isNonLinear
                    ? 'Contoh: Koreksi status atau penyesuaian alur administrasi'
                    : 'Contoh: Dikonfirmasi / diterima bagian RT'
                }
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
            <button type="button" onClick={onClose} className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || Boolean(uploadingField) || effectiveTarget === spk.status}
              className="w-full sm:w-auto px-5 py-2.5 sm:py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold disabled:opacity-60"
            >
              {submitting ? 'Memproses...' : 'Simpan Status'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SpkTransitionModal;
