import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';

const MAX_NOTA_BYTES = 10 * 1024 * 1024;
const ALLOWED_NOTA_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const isPdfUrl = (url) => Boolean(url && /\.pdf(\?|$)/i.test(url));

const getLocalTodayISO = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

/** Native <dialog> modal for uploading follow-up invoice/nota with anti-double-billing duplicate check. */
const UploadNotaModal = ({ spk, onClose, onSuccess }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const dialogRef = useRef(null);

  const [notaUrl, setNotaUrl] = useState(spk?.nota_url || '');
  const [nomorNota, setNomorNota] = useState(spk?.nomor_nota || '');
  const [tanggalNota, setTanggalNota] = useState(spk?.tanggal_nota || spk?.tanggalSelesaiBengkel || getLocalTodayISO());
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [duplicateInfo, setDuplicateInfo] = useState(null);
  const [confirmDuplicateNota, setConfirmDuplicateNota] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (spk && !dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [spk]);

  if (!spk) return null;

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    if (!ALLOWED_NOTA_MIME.includes(file.type)) {
      setError('Format dokumen nota harus JPG, PNG, WEBP, atau PDF.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_NOTA_BYTES) {
      setError('Ukuran dokumen nota maksimal 10 MB.');
      event.target.value = '';
      return;
    }
    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const { data } = await axios.post(`${API}/spk/upload-evidence?type=nota`, formData);
      setNotaUrl(data.url);
    } catch (err) {
      setError(err?.response?.data?.error || 'Gagal mengunggah dokumen nota.');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || uploading) return;
    if (!notaUrl.trim()) {
      setError('Silakan unggah foto/dokumen PDF nota perbaikan terlebih dahulu.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const { data } = await axios.patch(`${API}/spk/${spk.id}/nota`, {
        nota_url: notaUrl.trim(),
        nomor_nota: nomorNota.trim(),
        tanggal_nota: tanggalNota || null,
        confirmDuplicateNota: isAdmin && confirmDuplicateNota
      });
      onSuccess?.(data);
    } catch (err) {
      const resData = err?.response?.data || {};
      if (err?.response?.status === 409 && resData.duplicateSpk) {
        setDuplicateInfo(resData);
      }
      setError(resData.error || resData.message || 'Gagal menyimpan dokumen nota.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="upload-nota-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!submitting && !uploading) onClose?.();
      }}
      className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-lg shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
    >
      <div className="p-5 sm:p-6">
        <div className="flex justify-between items-start gap-2 pb-3 border-b mb-4">
          <div>
            <h1 id="upload-nota-modal-title" className="text-lg font-bold text-gray-800">
              Unggah Nota / Invoice Perbaikan
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              No. SPK: <strong className="text-gray-800">{spk.nomorSPK || '-'}</strong> • Plat:{' '}
              <strong className="text-gray-800">{spk.vehicle?.nomor_polisi || '-'}</strong>
            </p>
          </div>
          <button
            type="button"
            disabled={submitting || uploading}
            onClick={onClose}
            aria-label="Tutup modal unggah nota"
            className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
          >
            ✕
          </button>
        </div>

        <div className="bg-amber-50 border-l-4 border-amber-500 text-amber-900 p-3 rounded text-xs mb-4 leading-relaxed">
          Dokumen Nota / Kwitansi resmi bengkel beserta <strong>Nomor Nota</strong> wajib dilengkapi agar SPK dapat diverifikasi menuju status <strong>Arsip (Siap Bayar)</strong> dan mencegah penagihan ganda (<em>double billing</em>).
        </div>

        {error && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4 space-y-2">
            <p>{error}</p>
            {isAdmin && duplicateInfo?.requiresConfirmation && (
              <label className="flex items-start gap-2 pt-1 text-red-900 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmDuplicateNota}
                  onChange={(e) => setConfirmDuplicateNota(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Konfirmasi Admin: Ini adalah <strong>Nota / Invoice Kolektif Lintas Kendaraan</strong> yang sah (catat di Audit Log).
                </span>
              </label>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="nota-susulan-nomor" className="block text-xs font-semibold text-gray-700 mb-1">
                Nomor Nota / Invoice Bengkel *
              </label>
              <input
                id="nota-susulan-nomor"
                type="text"
                required
                maxLength={100}
                value={nomorNota}
                onChange={(e) => {
                  setNomorNota(e.target.value);
                  setDuplicateInfo(null);
                  setConfirmDuplicateNota(false);
                }}
                placeholder="Contoh: INV/IBM/2026/0145"
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label htmlFor="nota-susulan-tanggal" className="block text-xs font-semibold text-gray-700 mb-1">
                Tanggal Nota *
              </label>
              <input
                id="nota-susulan-tanggal"
                type="date"
                required
                value={tanggalNota}
                onChange={(e) => setTanggalNota(e.target.value)}
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="nota-susulan-file" className="block text-xs font-semibold text-gray-700 mb-1">
              File / Foto Nota Perbaikan (JPG/PNG/WEBP/PDF, maks 10 MB) *
            </label>
            <p className="text-[11px] text-gray-500 mb-1.5">
              Untuk kuitansi lebih dari 1 lembar, gabungkan menjadi 1 file PDF.
            </p>
            <input
              id="nota-susulan-file"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              disabled={uploading || submitting}
              onChange={handleUpload}
              className="block w-full text-xs text-gray-600 file:cursor-pointer file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
            {uploading && <p className="text-xs text-blue-600 mt-1 animate-pulse">Mengunggah nota ke cloud...</p>}
            {notaUrl && (
              <div className="mt-2 flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-lg p-2">
                {isPdfUrl(notaUrl) ? (
                  <div className="w-12 h-12 rounded border border-gray-300 bg-white flex items-center justify-center text-xl shrink-0">📄</div>
                ) : (
                  <img src={notaUrl} alt="Pratinjau nota" className="w-12 h-12 object-cover rounded border border-gray-300 shrink-0" />
                )}
                <div className="text-xs flex-1 min-w-0">
                  <p className="font-semibold text-emerald-700">✓ Dokumen nota siap disimpan</p>
                  <a href={notaUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline">
                    Lihat Dokumen ↗
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
            <button
              type="button"
              disabled={submitting || uploading}
              onClick={onClose}
              className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || uploading || !notaUrl}
              className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2 text-sm rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-60"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Dokumen Nota'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
};

export default UploadNotaModal;
