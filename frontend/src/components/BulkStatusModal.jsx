import { useState } from 'react';
import axios from 'axios';
import { API } from '../context/AuthContext';
import {
  ALL_SPK_STATUS_OPTIONS,
  STATUS_REQUIRES_VENDOR,
  SEQUENTIAL_TRANSITIONS
} from '../constants/spkStatuses';

/** Modal for ADMIN to batch-update SPK statuses atomically with real-time RBAC-scoped SSE sync. */
const BulkStatusModal = ({ selectedSpks = [], vendors = [], onClose, onSuccess }) => {
  const [targetStatus, setTargetStatus] = useState('SPK_TERBIT');
  const [vendorId, setVendorId] = useState('');
  const [replaceVendor, setReplaceVendor] = useState(false);
  const [tanggalPersetujuan, setTanggalPersetujuan] = useState(new Date().toISOString().slice(0, 10));
  const [tanggalMasukBengkel, setTanggalMasukBengkel] = useState(new Date().toISOString().slice(0, 10));
  const [alasanPenolakan, setAlasanPenolakan] = useState('');
  const [catatanAdmin, setCatatanAdmin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!selectedSpks || selectedSpks.length === 0) return null;

  const statusBreakdown = selectedSpks.reduce((acc, item) => {
    const key = item.status || 'UNKNOWN';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const toChange = selectedSpks.filter((item) => item.status !== targetStatus);
  const skippedCount = selectedSpks.length - toChange.length;
  const needsVendor = STATUS_REQUIRES_VENDOR.has(targetStatus);
  const missingVendorCount = toChange.filter((item) => !item.vendorId).length;
  const hasNonLinear = toChange.some(
    (item) => item.status === 'ARSIP' || !SEQUENTIAL_TRANSITIONS.has(`${item.status}->${targetStatus}`)
  );
  const needsAdminNote =
    (hasNonLinear && targetStatus !== 'DITOLAK') ||
    (targetStatus === 'SELESAI' && toChange.some((item) => !item.nota_url && !(Array.isArray(item.rincian_biaya) && item.rincian_biaya.length > 0)));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (toChange.length === 0) {
      setError(`Semua SPK yang dipilih sudah berstatus ${targetStatus}.`);
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const payload = {
        ids: selectedSpks.map((item) => item.id),
        targetStatus,
        konfirmasi_serah_terima: true
      };

      if (needsVendor) {
        if (vendorId) payload.vendorId = vendorId;
        payload.replaceVendor = replaceVendor;
        if (tanggalPersetujuan) payload.tanggalPersetujuan = tanggalPersetujuan;
      }
      if (targetStatus === 'DALAM_PERBAIKAN' && tanggalMasukBengkel) {
        payload.tanggalMasukBengkel = tanggalMasukBengkel;
      }
      if (targetStatus === 'DITOLAK') {
        payload.alasan_penolakan = alasanPenolakan;
      }
      if (catatanAdmin.trim()) {
        payload.catatan_admin = catatanAdmin.trim();
      }

      const { data } = await axios.post(`${API}/spk/bulk-transition`, payload);
      onSuccess?.(data);
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.message || 'Gagal memproses perubahan status massal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center pb-3 border-b mb-4">
          <h3 className="text-lg font-bold text-gray-800">
            Kelola Status SPK Massal ({selectedSpks.length} Terpilih)
          </h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-700 font-bold text-lg">✕</button>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 mb-4 text-xs text-slate-700 space-y-1.5">
          <div className="flex flex-wrap gap-1.5 items-center">
            <span className="font-semibold">Status Saat Ini:</span>
            {Object.entries(statusBreakdown).map(([statusKey, count]) => (
              <span key={statusKey} className="px-2 py-0.5 rounded-full bg-white border border-slate-300 font-semibold">
                {statusKey}: {count}
              </span>
            ))}
          </div>
          <p className="text-slate-600">
            Perubahan diproses dalam satu transaksi aman dan langsung tersinkronisasi real-time ke Admin, Bengkel, dan Sopir terkait sesuai hak akses masing-masing.
          </p>
        </div>

        {skippedCount > 0 && toChange.length > 0 && (
          <div className="bg-blue-50 border-l-4 border-blue-500 text-blue-800 p-2.5 rounded text-xs mb-4">
            {skippedCount} SPK sudah berstatus <strong>{targetStatus}</strong> dan akan dilewati otomatis ({toChange.length} SPK akan diubah).
          </div>
        )}

        {error && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Target Status Tujuan *</label>
            <select
              required
              value={targetStatus}
              onChange={(e) => {
                setTargetStatus(e.target.value);
                setError('');
              }}
              className="w-full p-2.5 border border-gray-300 rounded-lg text-sm font-medium bg-white"
            >
              {ALL_SPK_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {needsVendor && (
            <div className="space-y-3 bg-gray-50 p-3 rounded-lg border border-gray-200">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Bengkel Rekanan {missingVendorCount > 0 ? `* (${missingVendorCount} SPK belum memiliki bengkel)` : '(Opsional — pertahankan bengkel masing-masing SPK)'}
                </label>
                <select
                  required={missingVendorCount > 0}
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="">
                    {missingVendorCount > 0 ? '-- Pilih Bengkel Rekanan --' : '-- Pertahankan Bengkel Bawaan SPK --'}
                  </option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>{v.nama_bengkel}</option>
                  ))}
                </select>
              </div>
              {vendorId && missingVendorCount < toChange.length && (
                <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceVendor}
                    onChange={(e) => setReplaceVendor(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <span>Timpa bengkel tujuan untuk semua SPK terpilih (termasuk yang sudah memiliki bengkel)</span>
                </label>
              )}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Tanggal Persetujuan (untuk SPK yang belum bernomor)</label>
                <input
                  type="date"
                  value={tanggalPersetujuan}
                  onChange={(e) => setTanggalPersetujuan(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                />
              </div>
            </div>
          )}

          {targetStatus === 'DALAM_PERBAIKAN' && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Tanggal Masuk Bengkel (Default jika kosong)</label>
              <input
                type="date"
                value={tanggalMasukBengkel}
                onChange={(e) => setTanggalMasukBengkel(e.target.value)}
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>
          )}

          {targetStatus === 'DITOLAK' && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Alasan Penolakan Massal *</label>
              <textarea
                required
                rows={3}
                value={alasanPenolakan}
                onChange={(e) => setAlasanPenolakan(e.target.value)}
                placeholder="Jelaskan alasan penolakan untuk SPK terpilih..."
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Catatan / Alasan Admin {needsAdminNote ? '*' : '(Opsional)'}
            </label>
            <input
              type="text"
              required={needsAdminNote}
              value={catatanAdmin}
              onChange={(e) => setCatatanAdmin(e.target.value)}
              placeholder={
                needsAdminNote
                  ? 'Contoh: Sinkronisasi status massal SPK terimpor / penyelesaian administratif'
                  : 'Contoh: Persetujuan batch mingguan Rektorat'
              }
              className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
            <button type="button" onClick={onClose} className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || toChange.length === 0}
              className="w-full sm:w-auto px-5 py-2.5 sm:py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold disabled:opacity-60"
            >
              {submitting ? 'Memproses Batch...' : `Terapkan ke ${toChange.length} SPK`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default BulkStatusModal;
