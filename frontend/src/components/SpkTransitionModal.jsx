import { useState } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';

const SpkTransitionModal = ({ spk, targetStatus, vendors = [], onClose, onSuccess }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [vendorId, setVendorId] = useState(spk?.vendorId || '');
  const [tanggalPersetujuan, setTanggalPersetujuan] = useState(new Date().toISOString().slice(0, 10));
  const [alasanPenolakan, setAlasanPenolakan] = useState('');
  const [catatanAdmin, setCatatanAdmin] = useState('');
  const [tanggalMasukBengkel, setTanggalMasukBengkel] = useState(new Date().toISOString().slice(0, 10));
  const [masaGaransi, setMasaGaransi] = useState(spk?.masaGaransi || '');
  const [fotoHasil, setFotoHasil] = useState(spk?.foto_hasil_perbaikan || '');
  const [notaUrl, setNotaUrl] = useState(spk?.nota_url || '');
  const [totalBiaya, setTotalBiaya] = useState('');
  const [keteranganBiaya, setKeteranganBiaya] = useState('');
  const [konfirmasiSerahTerima, setKonfirmasiSerahTerima] = useState(false);

  const [uploadingField, setUploadingField] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!spk || !targetStatus) return null;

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
    setError('');
    setSubmitting(true);
    try {
      const payload = { targetStatus };

      if (targetStatus === 'SPK_TERBIT') {
        payload.vendorId = vendorId;
        payload.tanggalPersetujuan = tanggalPersetujuan;
      } else if (targetStatus === 'DITOLAK') {
        payload.alasan_penolakan = alasanPenolakan;
      } else if (targetStatus === 'DALAM_PERBAIKAN') {
        payload.tanggalMasukBengkel = tanggalMasukBengkel;
        if (isAdmin && catatanAdmin.trim()) payload.catatan_admin = catatanAdmin.trim();
      } else if (targetStatus === 'SELESAI') {
        payload.foto_hasil_perbaikan = fotoHasil;
        payload.nota_url = notaUrl;
        payload.masaGaransi = masaGaransi;
        if (isAdmin && catatanAdmin.trim()) payload.catatan_admin = catatanAdmin.trim();
        if (totalBiaya) {
          payload.rincian_biaya = [{ keterangan: keteranganBiaya || 'Total Perbaikan', biaya: Number(totalBiaya) }];
        }
      } else if (targetStatus === 'ARSIP') {
        payload.konfirmasi_serah_terima = konfirmasiSerahTerima;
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
            Ubah Status SPK → <span className="text-blue-700">{targetStatus}</span>
          </h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-700 font-bold text-lg">✕</button>
        </div>

        <p className="text-xs text-gray-500 mb-4">
          Kendaraan: <strong>{spk.vehicle?.nomor_polisi || '-'}</strong> • Status saat ini: <strong>{spk.status}</strong>
        </p>

        {isAdmin && ['DALAM_PERBAIKAN', 'SELESAI'].includes(targetStatus) && (
          <div className="bg-blue-50 border-l-4 border-blue-600 text-blue-800 p-3 rounded text-xs mb-4">
            <strong>Mode Admin Operational Override:</strong> Anda mengelola status perbaikan mewakili bengkel rekanan. Aktivitas ini dicatat ke Audit Log.
          </div>
        )}

        {error && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {targetStatus === 'SPK_TERBIT' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Tetapkan Bengkel Rekanan *</label>
                <select
                  required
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
              <p className="text-xs text-blue-700 bg-blue-50 p-2.5 rounded">
                Nomor SPK resmi akan digenerate otomatis oleh server saat disetujui.
              </p>
            </>
          )}

          {targetStatus === 'DITOLAK' && (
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

          {targetStatus === 'DALAM_PERBAIKAN' && (
            <>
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
              {isAdmin && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Catatan Admin (Opsional)</label>
                  <input
                    type="text"
                    value={catatanAdmin}
                    onChange={(e) => setCatatanAdmin(e.target.value)}
                    placeholder="Contoh: Dikonfirmasi via telepon dengan bengkel"
                    className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              )}
            </>
          )}

          {targetStatus === 'SELESAI' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Foto Hasil Perbaikan (JPG/PNG/WEBP) {isAdmin ? '(Opsional jika ada Catatan Admin)' : '*'}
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
                  Dokumen / Foto Nota Perbaikan (JPG/PNG/PDF) {isAdmin ? '(Opsional jika ada Catatan Admin)' : '*'}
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

              {isAdmin && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Catatan Penyelesaian Admin (Wajib jika foto/nota belum diunggah)
                  </label>
                  <input
                    type="text"
                    value={catatanAdmin}
                    onChange={(e) => setCatatanAdmin(e.target.value)}
                    placeholder="Contoh: Nota fisik telah diterima bagian RT"
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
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
              </div>
            </>
          )}

          {targetStatus === 'ARSIP' && (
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

          <div className="flex justify-end gap-2 pt-3 border-t">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || Boolean(uploadingField)}
              className="px-5 py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold disabled:opacity-60"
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
