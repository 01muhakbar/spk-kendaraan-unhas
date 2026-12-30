import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { API } from '../context/AuthContext';
import { QUEUE_STATUS_OPTIONS, computeSpkQueueAgingDays, getLocalTodayISO } from '../constants/repairStages';

/**
 * Native <dialog> modal for lightweight queue status confirmation on SPK_TERBIT aging alerts.
 * Includes conditional Tanggal Rencana Masuk date picker when "Sudah Dijadwalkan Masuk" is selected,
 * plus an explicit note that SLA repair counting only begins when "Mulai Perbaikan" is clicked.
 */
const QueueStatusModal = ({ spk, onClose, onSuccess }) => {
  const dialogRef = useRef(null);
  const todayLocal = getLocalTodayISO();
  const [statusAntrean, setStatusAntrean] = useState(spk?.status_antrean || 'UNIT_BELUM_DIANTAR');
  const [tanggalRencanaMasuk, setTanggalRencanaMasuk] = useState(spk?.tanggal_rencana_masuk || todayLocal);
  const [catatanAntrean, setCatatanAntrean] = useState(spk?.catatan_antrean || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (spk && !dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [spk]);

  if (!spk) return null;

  const agingDays = computeSpkQueueAgingDays(spk);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (statusAntrean === 'DIJADWALKAN' && !tanggalRencanaMasuk) {
      setError('Tanggal Rencana Masuk wajib diisi saat memilih Sudah Dijadwalkan Masuk.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const { data } = await axios.patch(`${API}/spk/${spk.id}/queue-status`, {
        status_antrean: statusAntrean || null,
        tanggal_rencana_masuk: statusAntrean === 'DIJADWALKAN' ? tanggalRencanaMasuk : null,
        catatan_antrean: catatanAntrean.trim()
      });
      onSuccess?.(data);
    } catch (err) {
      setError(err?.response?.data?.error || 'Gagal menyimpan konfirmasi status antrean.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="queue-status-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!submitting) onClose?.();
      }}
      className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-md shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
    >
      <div className="p-5 sm:p-6">
        <div className="flex justify-between items-start gap-2 pb-3 border-b mb-4">
          <div>
            <h1 id="queue-status-modal-title" className="text-lg font-bold text-gray-800">
              Konfirmasi Antrean Masuk Bengkel
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              No. SPK: <strong className="text-gray-800">{spk.nomorSPK || '-'}</strong> • Plat:{' '}
              <strong className="text-gray-800">{spk.vehicle?.nomor_polisi || '-'}</strong>
              {agingDays !== null ? ` • Umur antrean: ${agingDays} hari` : ''}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup modal konfirmasi antrean"
            className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
          >
            ✕
          </button>
        </div>

        <div className="bg-blue-50 border-l-4 border-blue-500 text-blue-900 p-2.5 rounded text-xs mb-4 leading-relaxed">
          <strong>Info SLA:</strong> Menyimpan konfirmasi antrean <strong>belum memulai hitungan waktu perbaikan (SLA)</strong>. Hitungan SLA bengkel baru dimulai ketika kendaraan masuk dan tombol <strong>Mulai Perbaikan</strong> diklik.
        </div>

        {error && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-gray-700 mb-1.5">
              Pilih Keterangan Antrean Saat Ini:
            </legend>
            {QUEUE_STATUS_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                  statusAntrean === opt.value
                    ? 'border-blue-500 bg-blue-50/60 font-semibold text-blue-950'
                    : 'border-gray-200 hover:bg-gray-50 text-gray-700'
                }`}
              >
                <input
                  type="radio"
                  name="status_antrean"
                  value={opt.value}
                  checked={statusAntrean === opt.value}
                  onChange={() => setStatusAntrean(opt.value)}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </fieldset>

          {statusAntrean === 'DIJADWALKAN' && (
            <div className="bg-sky-50 border border-sky-200 rounded-lg p-3">
              <label htmlFor="queue-plan-date" className="block text-xs font-semibold text-sky-950 mb-1">
                Tanggal Rencana Masuk Bengkel <span className="text-red-500">*</span>
              </label>
              <input
                id="queue-plan-date"
                type="date"
                required
                value={tanggalRencanaMasuk}
                onChange={(e) => setTanggalRencanaMasuk(e.target.value)}
                className="w-full p-2 border border-sky-300 rounded-lg text-sm bg-white"
              />
              <p className="text-[11px] text-sky-800 mt-1">
                Tanggal ini akan tampil langsung ke Admin Rektorat &amp; Pengemudi sebagai jadwal serah masuk unit.
              </p>
            </div>
          )}

          <div>
            <label htmlFor="queue-catatan" className="block text-xs font-semibold text-gray-700 mb-1">
              Catatan Singkat (Opsional)
            </label>
            <input
              id="queue-catatan"
              type="text"
              maxLength={250}
              value={catatanAntrean}
              onChange={(e) => setCatatanAntrean(e.target.value)}
              placeholder="Contoh: Sopir mengonfirmasi unit masuk pukul 09.00 WITA"
              className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold disabled:opacity-60"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Konfirmasi'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
};

export default QueueStatusModal;
