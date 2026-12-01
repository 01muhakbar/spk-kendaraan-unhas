import { useState, useEffect } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';

/** Modal for viewing vendor progress/issue notes and (for VENDOR) submitting new notes without mutating SPK status. */
const VendorNoteModal = ({ spk, onClose, onNoteAdded }) => {
  const { user } = useAuth();
  const isVendor = user?.role === 'VENDOR';
  const canAddNote = isVendor && ['SPK_TERBIT', 'DALAM_PERBAIKAN'].includes(spk?.status);

  const [notes, setNotes] = useState([]);
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [catatanKendala, setCatatanKendala] = useState('');
  const [estimasiBiayaTambahan, setEstimasiBiayaTambahan] = useState('');
  const [estimasiSelesai, setEstimasiSelesai] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!spk?.id) return undefined;
    let active = true;

    const loadNotes = async () => {
      try {
        const { data } = await axios.get(`${API}/spk/${spk.id}/vendor-notes`);
        if (active) {
          setNotes(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (active) {
          setError(err?.response?.data?.error || 'Gagal memuat catatan kendala bengkel.');
        }
      } finally {
        if (active) {
          setLoadingNotes(false);
        }
      }
    };

    loadNotes();
    return () => {
      active = false;
    };
  }, [spk?.id]);

  if (!spk) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const { data } = await axios.post(`${API}/spk/${spk.id}/vendor-note`, {
        catatan_kendala: catatanKendala,
        estimasi_biaya_tambahan: estimasiBiayaTambahan !== '' ? Number(estimasiBiayaTambahan) : null,
        estimasi_selesai: estimasiSelesai || null
      });
      setNotes((prev) => [data, ...prev]);
      setCatatanKendala('');
      setEstimasiBiayaTambahan('');
      setEstimasiSelesai('');
      setSuccess('Catatan kendala / estimasi bengkel berhasil dicatat dan dikirim ke Rektorat.');
      onNoteAdded?.(data);
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.message || 'Gagal menyimpan catatan bengkel.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center pb-3 border-b mb-4">
          <h3 className="text-lg font-bold text-gray-800">
            Catatan Kendala & Estimasi Bengkel
          </h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-700 font-bold text-lg">✕</button>
        </div>

        <p className="text-xs text-gray-500 mb-4">
          No. SPK: <strong>{spk.nomorSPK || '-'}</strong> • No. Polisi: <strong>{spk.vehicle?.nomor_polisi || '-'}</strong> • Status: <strong>{spk.status}</strong>
        </p>

        {isVendor && (
          <div className="bg-amber-50 border-l-4 border-amber-500 text-amber-900 p-3 rounded text-xs mb-4">
            Catat temuan kerusakan tambahan, kendala suku cadang, atau perubahan estimasi di sini tanpa mengubah mundur status SPK. Jika ada kesalahan status atau pembatalan, hubungi Admin Rektorat.
          </div>
        )}

        {error && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm mb-4">
            {error}
          </div>
        )}
        {success && (
          <div className="bg-emerald-50 border-l-4 border-emerald-500 text-emerald-800 p-3 rounded text-sm mb-4">
            {success}
          </div>
        )}

        {canAddNote && (
          <form onSubmit={handleSubmit} className="space-y-3 mb-5 pb-5 border-b">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Catatan Kendala / Progres Bengkel *</label>
              <textarea
                required
                rows={3}
                maxLength={1000}
                value={catatanKendala}
                onChange={(e) => setCatatanKendala(e.target.value)}
                placeholder="Contoh: Ditemukan kebocoran selang radiator, menunggu suku cadang 2 hari kerja..."
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Estimasi Biaya Tambahan (Rp, Opsional)</label>
                <input
                  type="number"
                  min="0"
                  value={estimasiBiayaTambahan}
                  onChange={(e) => setEstimasiBiayaTambahan(e.target.value)}
                  placeholder="Contoh: 450000"
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Estimasi Selesai (Opsional)</label>
                <input
                  type="date"
                  value={estimasiSelesai}
                  onChange={(e) => setEstimasiSelesai(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-60"
              >
                {submitting ? 'Mengirim...' : 'Kirim Catatan'}
              </button>
            </div>
          </form>
        )}

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
            Riwayat Catatan Bengkel ({notes.length})
          </h4>
          {loadingNotes ? (
            <p className="text-sm text-gray-500 animate-pulse">Memuat catatan...</p>
          ) : notes.length === 0 ? (
            <p className="text-sm text-gray-500 bg-gray-50 p-3 rounded-lg">
              Belum ada catatan kendala atau estimasi tambahan untuk SPK ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {notes.map((n, idx) => (
                <div key={n.id || idx} className="border border-gray-200 rounded-lg p-3 bg-gray-50 text-sm">
                  <div className="flex justify-between items-center text-xs text-gray-500 mb-1">
                    <span className="font-semibold text-gray-700">{n.penulis} ({n.status})</span>
                    <span>{n.created_at ? new Date(n.created_at).toLocaleString('id-ID') : '-'}</span>
                  </div>
                  <p className="text-gray-800 whitespace-pre-line">{n.catatan_kendala}</p>
                  {(n.estimasi_biaya_tambahan != null || n.estimasi_selesai) && (
                    <div className="flex flex-wrap gap-3 mt-2 text-xs text-blue-700 font-medium">
                      {n.estimasi_biaya_tambahan != null && (
                        <span>Estimasi Tambahan: Rp {Number(n.estimasi_biaya_tambahan).toLocaleString('id-ID')}</span>
                      )}
                      {n.estimasi_selesai && (
                        <span>Estimasi Selesai: {n.estimasi_selesai}</span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end mt-5 pt-3 border-t">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium">
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

export default VendorNoteModal;
