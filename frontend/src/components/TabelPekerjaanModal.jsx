import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';
import { buildEditableTabelPekerjaan } from '../utils/tabelPekerjaan';
import { formatSpkStatus } from '../constants/spkStatuses';

/** Native <dialog> modal for VENDOR field adjustments and ADMIN monitoring/correction of Lembar 5 Tabel Pekerjaan. */
const TabelPekerjaanModal = ({ spk, initialTab = 'editor', onClose, onSaved }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isVendor = user?.role === 'VENDOR';
  const canEdit =
    (isAdmin && spk?.status !== 'ARSIP') ||
    (isVendor && ['SPK_TERBIT', 'DALAM_PERBAIKAN'].includes(spk?.status));
  const dialogRef = useRef(null);

  const [activeTab, setActiveTab] = useState(canEdit ? initialTab : 'history');
  const [rows, setRows] = useState(() => buildEditableTabelPekerjaan(spk));
  const [alasanPerubahan, setAlasanPerubahan] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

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
    const loadHistory = async () => {
      try {
        const { data } = await axios.get(`${API}/spk/${spk.id}/pekerjaan-history`);
        if (active) setHistory(Array.isArray(data) ? data : []);
      } catch {
        // ignore secondary load error if user only opens editor
      } finally {
        if (active) setLoadingHistory(false);
      }
    };
    loadHistory();
    return () => {
      active = false;
    };
  }, [spk?.id, spk?.updatedAt]);

  if (!spk) return null;

  const effectiveTab = canEdit ? activeTab : 'history';

  const handleRowChange = (idx, field, value) => {
    setRows((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  };

  const addRow = () => {
    if (rows.length >= 30) return;
    setRows((prev) => [...prev, { jenisPekerjaan: '', satuan: '', kuantitas: '' }]);
  };

  const removeRow = (idx) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const { data } = await axios.patch(`${API}/spk/${spk.id}/tabel-pekerjaan`, {
        tabelPekerjaan: rows,
        alasan_perubahan: alasanPerubahan
      });
      setSuccess('Tabel Pekerjaan (Lembar 5) berhasil disimpan dan disinkronkan.');
      setAlasanPerubahan('');
      onSaved?.(data);
      const histRes = await axios.get(`${API}/spk/${spk.id}/pekerjaan-history`);
      setHistory(Array.isArray(histRes.data) ? histRes.data : []);
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.message || 'Gagal menyimpan Tabel Pekerjaan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="tabel-pekerjaan-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onClose?.();
      }}
      className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-3xl shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs print:hidden"
    >
      <div className="p-5 sm:p-6">
        <div className="flex justify-between items-start gap-2 pb-3 border-b mb-4">
          <div>
            <h1 id="tabel-pekerjaan-modal-title" className="text-lg font-bold text-gray-800">
              Tabel Pekerjaan Lapangan — Lembar 5
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              No. SPK: <strong className="text-gray-800">{spk.nomorSPK || '-'}</strong> • No. Polisi:{' '}
              <strong className="text-gray-800">{spk.vehicle?.nomor_polisi || '-'}</strong> • Status:{' '}
              <strong className="text-gray-800">{formatSpkStatus(spk.status)}</strong>
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Tutup modal tabel pekerjaan"
            className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <div className="flex border-b mb-4 gap-1 sm:gap-2 overflow-x-auto">
          {canEdit && (
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`cursor-pointer px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                effectiveTab === 'editor'
                  ? 'border-blue-600 text-blue-700 bg-blue-50/50'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              ✏️ {isAdmin ? 'Koreksi / Sesuaikan Pekerjaan' : 'Sesuaikan Pekerjaan Lapangan'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`cursor-pointer px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
              effectiveTab === 'history'
                ? 'border-blue-600 text-blue-700 bg-blue-50/50'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            📋 Riwayat Penyesuaian ({history.length})
          </button>
        </div>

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

        {effectiveTab === 'editor' && canEdit && (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="bg-blue-50 border-l-4 border-blue-600 text-blue-900 p-3 rounded text-xs leading-relaxed">
              {isVendor
                ? 'Sesuaikan item pekerjaan, satuan, dan kuantitas sesuai kondisi aktual yang dikerjakan bengkel. Daftar dugaan kerusakan awal Sopir (Lembar 1 & 4) tetap terjaga, dan perubahan Anda langsung terlihat oleh Rektorat.'
                : 'Mode Admin: Anda dapat mengoreksi atau menyesuaikan daftar pekerjaan pada Lembar 5 SPK ini. Semua revisi terekam di Riwayat Monitoring.'}
            </div>

            <div className="overflow-x-auto border border-gray-200 rounded-lg">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead className="bg-gray-50 border-b text-xs text-gray-700">
                  <tr>
                    <th className="p-2.5 text-center w-10">No.</th>
                    <th className="p-2.5">Jenis Pekerjaan &amp; Spesifikasi *</th>
                    <th className="p-2.5 w-28">Satuan</th>
                    <th className="p-2.5 w-24">Kuantitas</th>
                    <th className="p-2.5 text-center w-16">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={idx} className="border-b last:border-b-0">
                      <td className="p-2 text-center text-xs text-gray-500 font-semibold">{idx + 1}</td>
                      <td className="p-2">
                        <input
                          type="text"
                          maxLength={250}
                          aria-label={`Jenis pekerjaan baris ${idx + 1}`}
                          value={row.jenisPekerjaan}
                          onChange={(e) => handleRowChange(idx, 'jenisPekerjaan', e.target.value)}
                          placeholder="Contoh: Penggantian Aki GS 12V 60Ah"
                          className="w-full p-2 border border-gray-300 rounded text-sm"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          maxLength={50}
                          aria-label={`Satuan baris ${idx + 1}`}
                          value={row.satuan}
                          onChange={(e) => handleRowChange(idx, 'satuan', e.target.value)}
                          placeholder="Pcs / Set / Liter"
                          className="w-full p-2 border border-gray-300 rounded text-sm"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          maxLength={30}
                          aria-label={`Kuantitas baris ${idx + 1}`}
                          value={row.kuantitas}
                          onChange={(e) => handleRowChange(idx, 'kuantitas', e.target.value)}
                          placeholder="1"
                          className="w-full p-2 border border-gray-300 rounded text-sm text-center"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          disabled={rows.length <= 1}
                          className="cursor-pointer text-red-500 hover:text-red-700 text-xs font-semibold disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {rows.length < 30 && (
              <button type="button" onClick={addRow} className="cursor-pointer text-sm text-blue-600 font-semibold hover:underline">
                + Tambah Baris Pekerjaan ({rows.length}/30)
              </button>
            )}

            <div>
              <label htmlFor="pekerjaan-alasan-perubahan" className="block text-xs font-semibold text-gray-700 mb-1">
                Alasan / Catatan Penyesuaian Pekerjaan {isVendor ? '*' : '(Opsional)'}
              </label>
              <textarea
                id="pekerjaan-alasan-perubahan"
                required={isVendor}
                rows={2}
                maxLength={1000}
                value={alasanPerubahan}
                onChange={(e) => setAlasanPerubahan(e.target.value)}
                placeholder={
                  isVendor
                    ? 'Contoh: Setelah pengecekan bengkel, hanya 2 ban yang perlu diganti + penambahan spooring'
                    : 'Contoh: Koreksi satuan dan kuantitas sesuai nota final bengkel'
                }
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="cursor-pointer w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={saving}
                className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2.5 sm:py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan Tabel Pekerjaan'}
              </button>
            </div>
          </form>
        )}

        {effectiveTab === 'history' && (
          <div className="space-y-3">
            {!canEdit && isVendor && (
              <div className="bg-slate-50 border border-slate-200 text-slate-700 rounded-lg p-3 text-xs">
                SPK ini sudah berstatus <strong>{formatSpkStatus(spk.status)}</strong>. Penyesuaian Tabel Pekerjaan oleh bengkel telah terkunci (mode baca riwayat).
              </div>
            )}
            {loadingHistory ? (
              <p className="text-sm text-gray-500 animate-pulse">Memuat riwayat perubahan...</p>
            ) : history.length === 0 ? (
              <p className="text-sm text-gray-500 bg-gray-50 p-4 rounded-lg border border-gray-200">
                Belum ada penyesuaian Tabel Pekerjaan yang tercatat. Saat ini masih menggunakan daftar awal pengajuan.
              </p>
            ) : (
              history.map((entry, idx) => (
                <div key={entry.id || idx} className="border border-gray-200 rounded-lg p-4 bg-gray-50 text-xs space-y-2.5">
                  <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-2">
                    <span className="font-bold text-gray-800">
                      {entry.actor_name}{' '}
                      <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[10px]">
                        {entry.actor_role || '-'}
                      </span>{' '}
                      <span className="text-gray-500 font-normal">({formatSpkStatus(entry.status)})</span>
                    </span>
                    <span className="text-gray-500">
                      {entry.created_at ? new Date(entry.created_at).toLocaleString('id-ID') : '-'}
                    </span>
                  </div>
                  {entry.alasan_perubahan && (
                    <p className="text-gray-700 bg-white border border-gray-200 rounded p-2">
                      <strong>Catatan:</strong> {entry.alasan_perubahan}
                    </p>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="bg-white border border-red-200 rounded p-2.5">
                      <p className="font-bold text-red-700 mb-1">Sebelum ({entry.sebelum.length} item)</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-gray-600">
                        {entry.sebelum.map((r, i) => (
                          <li key={i}>
                            {r.jenisPekerjaan} {(r.satuan || r.kuantitas) ? `(${r.kuantitas || '-'} ${r.satuan || ''})` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="bg-white border border-emerald-200 rounded p-2.5">
                      <p className="font-bold text-emerald-700 mb-1">Sesudah ({entry.sesudah.length} item)</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-gray-800 font-medium">
                        {entry.sesudah.map((r, i) => (
                          <li key={i}>
                            {r.jenisPekerjaan} {(r.satuan || r.kuantitas) ? `(${r.kuantitas || '-'} ${r.satuan || ''})` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ))
            )}
            <div className="flex justify-end pt-3 border-t">
              <button
                type="button"
                autoFocus
                onClick={onClose}
                className="cursor-pointer px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
};

export default TabelPekerjaanModal;
