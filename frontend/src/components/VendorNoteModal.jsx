import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';
import { formatSpkStatus } from '../constants/spkStatuses';

/**
 * Native <dialog> modal for 2-way structured communication (ADMIN <-> VENDOR, read-only for CLIENT)
 * with audit timestamps, role badges, and automatic mark-as-read on open (Paket P2).
 */
const VendorNoteModal = ({ spk, refreshKey = 0, onClose, onNoteAdded, onMarkedRead }) => {
  const { user } = useAuth();
  const isVendor = user?.role === 'VENDOR';
  const isAdmin = user?.role === 'ADMIN';
  const canVendorPost = isVendor && ['SPK_TERBIT', 'DALAM_PERBAIKAN'].includes(spk?.status);
  const canAdminPost = isAdmin && spk?.status !== 'ARSIP';
  const canPost = canVendorPost || canAdminPost;
  const dialogRef = useRef(null);

  const [notes, setNotes] = useState([]);
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [catatanKendala, setCatatanKendala] = useState('');
  const [estimasiBiayaTambahan, setEstimasiBiayaTambahan] = useState('');
  const [estimasiSelesai, setEstimasiSelesai] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (spk && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [spk]);

  useEffect(() => {
    if (!spk?.id) return undefined;
    let active = true;

    const loadNotesAndMarkRead = async () => {
      if (refreshKey === 0) setLoadingNotes(true);
      try {
        const { data } = await axios.get(`${API}/spk/${spk.id}/vendor-notes`);
        if (active) {
          setNotes(Array.isArray(data) ? data : []);
          setError('');
        }
        // Tandai pesan sudah dibaca oleh role aktif agar unread badge merah segera bersih
        try {
          const readRes = await axios.post(`${API}/spk/${spk.id}/vendor-notes/read`);
          if (active && readRes?.data?.chat_meta) {
            onMarkedRead?.(spk.id, readRes.data.chat_meta);
          }
        } catch {
          // Non-blocking
        }
      } catch (err) {
        if (active) {
          setError(err?.response?.data?.error || 'Gagal memuat catatan komunikasi SPK.');
        }
      } finally {
        if (active) {
          setLoadingNotes(false);
        }
      }
    };

    loadNotesAndMarkRead();
    return () => {
      active = false;
    };
  }, [spk?.id, refreshKey, onMarkedRead]);

  if (!spk) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !canPost) return;
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const endpoint = isAdmin
        ? `${API}/spk/${spk.id}/admin-note`
        : `${API}/spk/${spk.id}/vendor-note`;
      const payload = isAdmin
        ? { catatan_kendala: catatanKendala }
        : {
            catatan_kendala: catatanKendala,
            estimasi_biaya_tambahan: estimasiBiayaTambahan !== '' ? Number(estimasiBiayaTambahan) : null,
            estimasi_selesai: estimasiSelesai || null
          };
      const { data } = await axios.post(endpoint, payload);
      setNotes((prev) => [data, ...prev]);
      setCatatanKendala('');
      setEstimasiBiayaTambahan('');
      setEstimasiSelesai('');
      setSuccess(
        isAdmin
          ? 'Balasan Admin Rektorat berhasil dikirim ke Bengkel & tercatat di Audit Log.'
          : 'Catatan bengkel berhasil dikirim ke Admin Rektorat.'
      );
      onNoteAdded?.(data, spk.id);
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.message || 'Gagal mengirim catatan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="vendor-note-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!submitting) onClose?.();
      }}
      className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-lg shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
    >
      <div className="p-5 sm:p-6">
        <div className="flex justify-between items-start gap-2 pb-3 border-b mb-4">
          <div>
            <h1 id="vendor-note-modal-title" className="text-lg font-bold text-gray-800">
              💬 Log Komunikasi &amp; Catatan SPK (2-Arah)
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Seluruh pesan tercatat lengkap dengan nama pengirim, peran, dan waktu (Audit Trail).
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup catatan komunikasi"
            className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <p className="text-xs text-gray-500 mb-4 leading-relaxed">
          No. SPK: <strong className="text-gray-800">{spk.nomorSPK || 'Menunggu Terbit'}</strong> • No. Polisi:{' '}
          <strong className="text-gray-800">{spk.vehicle?.nomor_polisi || '-'}</strong> • Status:{' '}
          <strong className="text-gray-800">{formatSpkStatus(spk.status)}</strong>
        </p>

        {isVendor && canVendorPost && (
          <div className="bg-amber-50 border-l-4 border-amber-500 text-amber-900 p-3 rounded text-xs mb-4 leading-relaxed">
            Gunakan kolom ini untuk koordinasi teknis harian dengan Admin Rektorat. Untuk pengajuan biaya tambahan di luar keluhan awal, gunakan tombol <strong>+ Biaya Tambahan (Change Order)</strong>.
          </div>
        )}
        {isAdmin && canAdminPost && (
          <div className="bg-blue-50 border-l-4 border-blue-600 text-blue-900 p-3 rounded text-xs mb-4 leading-relaxed">
            Balasan Anda akan memunculkan notifikasi <strong>Pesan Baru (Unread)</strong> di Portal Bengkel Rekanan secara real-time.
          </div>
        )}
        {!canPost && (isVendor || isAdmin) && (
          <div className="bg-slate-50 border border-slate-200 text-slate-700 p-3 rounded text-xs mb-4 leading-relaxed">
            SPK ini berstatus <strong>{formatSpkStatus(spk.status)}</strong>. Pengiriman pesan baru ditutup (mode baca riwayat).
          </div>
        )}

        {error && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm mb-4">
            {error}
          </div>
        )}
        {success && (
          <div role="status" className="bg-emerald-50 border-l-4 border-emerald-500 text-emerald-800 p-3 rounded text-sm mb-4">
            {success}
          </div>
        )}

        {canPost && (
          <form onSubmit={handleSubmit} className="space-y-3 mb-5 pb-5 border-b">
            <div>
              <label htmlFor="vendor-note-text" className="block text-xs font-semibold text-gray-700 mb-1">
                {isAdmin ? 'Pesan / Instruksi Admin Rektorat *' : 'Catatan Kendala / Progres Bengkel *'}
              </label>
              <textarea
                id="vendor-note-text"
                autoFocus
                required
                rows={3}
                maxLength={1000}
                value={catatanKendala}
                onChange={(e) => setCatatanKendala(e.target.value)}
                placeholder={
                  isAdmin
                    ? 'Contoh: Mohon segera konfirmasi ketersediaan part & jadwalkan unit masuk besok pagi.'
                    : 'Contoh: Ditemukan kebocoran selang radiator, mohon arahan apakah sekalian diganti...'
                }
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            {canVendorPost && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="vendor-note-cost" className="block text-xs font-semibold text-gray-700 mb-1">
                    Estimasi Biaya Tambahan (Rp, Opsional)
                  </label>
                  <input
                    id="vendor-note-cost"
                    type="number"
                    min="0"
                    value={estimasiBiayaTambahan}
                    onChange={(e) => setEstimasiBiayaTambahan(e.target.value)}
                    placeholder="Contoh: 450000"
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label htmlFor="vendor-note-est-date" className="block text-xs font-semibold text-gray-700 mb-1">
                    Estimasi Selesai (Opsional)
                  </label>
                  <input
                    id="vendor-note-est-date"
                    type="date"
                    value={estimasiSelesai}
                    onChange={(e) => setEstimasiSelesai(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className={`cursor-pointer disabled:cursor-not-allowed text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-60 ${
                  isAdmin ? 'bg-blue-700 hover:bg-blue-800' : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {submitting ? 'Mengirim...' : isAdmin ? 'Kirim Balasan Admin' : 'Kirim Catatan Bengkel'}
              </button>
            </div>
          </form>
        )}

        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
            Riwayat Komunikasi ({notes.length})
          </h2>
          {loadingNotes ? (
            <p className="text-sm text-gray-500 animate-pulse">Memuat riwayat komunikasi...</p>
          ) : notes.length === 0 ? (
            <p className="text-sm text-gray-500 bg-gray-50 p-3 rounded-lg border border-gray-200">
              Belum ada pesan komunikasi antara Admin Rektorat dan Bengkel Rekanan untuk SPK ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {notes.map((n, idx) => {
                const isFromAdmin = n.penulis_role === 'ADMIN' || n.aksi === 'ADMIN_NOTE';
                return (
                  <div
                    key={n.id || idx}
                    className={`border rounded-lg p-3 text-sm ${
                      isFromAdmin
                        ? 'bg-blue-50/70 border-blue-200'
                        : 'bg-amber-50/60 border-amber-200'
                    }`}
                  >
                    <div className="flex flex-wrap justify-between items-center gap-1.5 text-xs mb-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          isFromAdmin
                            ? 'bg-blue-600 text-white'
                            : 'bg-amber-600 text-white'
                        }`}>
                          {isFromAdmin ? 'ADMIN REKTORAT' : 'BENGKEL REKANAN'}
                        </span>
                        <span className="font-semibold text-gray-800">{n.penulis}</span>
                        <span className="text-gray-400">({formatSpkStatus(n.status)})</span>
                      </div>
                      <span className="text-[11px] text-gray-500">
                        {n.created_at ? new Date(n.created_at).toLocaleString('id-ID') : '-'}
                      </span>
                    </div>
                    <p className="text-gray-800 whitespace-pre-line">{n.catatan_kendala}</p>
                    {(n.estimasi_biaya_tambahan != null || n.estimasi_selesai) && (
                      <div className="flex flex-wrap gap-3 mt-2 text-xs text-blue-800 font-medium">
                        {n.estimasi_biaya_tambahan != null && (isAdmin || isVendor) && (
                          <span>Estimasi Tambahan: Rp {Number(n.estimasi_biaya_tambahan).toLocaleString('id-ID')}</span>
                        )}
                        {n.estimasi_selesai && (
                          <span>Estimasi Selesai: {n.estimasi_selesai}</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end mt-5 pt-3 border-t">
          <button
            type="button"
            autoFocus={!canPost}
            disabled={submitting}
            onClick={onClose}
            className="cursor-pointer px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
          >
            Tutup
          </button>
        </div>
      </div>
    </dialog>
  );
};

export default VendorNoteModal;
