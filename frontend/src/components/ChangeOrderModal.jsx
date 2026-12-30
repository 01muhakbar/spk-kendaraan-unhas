import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';
import {
  CHANGE_ORDER_PEJABAT_THRESHOLD,
  parseChangeOrders
} from '../constants/repairStages';
import { resolveVendorRate } from '../utils/tabelPekerjaan';

const MAX_FOTO_BYTES = 4 * 1024 * 1024;
const ALLOWED_FOTO_MIME = ['image/jpeg', 'image/png', 'image/webp'];

const formatRupiahInput = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '';
  return Math.round(num).toLocaleString('id-ID');
};

const parseRupiahDigits = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 11);
  return digits ? Number(digits) : 0;
};

const makeBlankItem = () => ({
  jenisPekerjaan: '',
  kuantitas: '1',
  satuan: 'pcs',
  biayaSparepart: 0,
  biayaJasa: 0,
  jasaManual: false
});

const CO_STATUS_BADGE = {
  PENDING: 'bg-orange-100 text-orange-900 border-orange-300',
  APPROVED: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  REJECTED: 'bg-red-100 text-red-900 border-red-300'
};

const CO_STATUS_LABEL = {
  PENDING: 'Menunggu Persetujuan',
  APPROVED: 'Disetujui',
  REJECTED: 'Ditolak'
};

/**
 * Native <dialog> modal for Ajukan Tambahan Pekerjaan & Biaya (di luar keluhan awal SPK):
 * - User-friendly 2-tier row layout with per-row Jumlah (Rp), Manual badge & reset ↺ %
 * - Optional/recommended Foto Temuan Kerusakan upload for faster Admin verification
 * - Automatically flags estimates > Rp 2.000.000 for official verification
 * - Auto-merges approved items into Lembar 5 tabelPekerjaan to avoid double entry
 */
const ChangeOrderModal = ({ spk, onClose, onSuccess }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isVendor = user?.role === 'VENDOR';
  const canSeeCosts = isAdmin || isVendor;
  const canRequest = (isVendor || isAdmin) && spk?.status === 'DALAM_PERBAIKAN';
  const tarifPersen = resolveVendorRate(spk?.vendor);
  const dialogRef = useRef(null);

  const changeOrders = parseChangeOrders(spk);
  const pendingOrders = changeOrders.filter((c) => c.status === 'PENDING');

  const [showRequestForm, setShowRequestForm] = useState(
    () => Boolean(isVendor || pendingOrders.length === 0)
  );
  const [alasanTambahan, setAlasanTambahan] = useState('');
  const [fotoTemuanUrl, setFotoTemuanUrl] = useState('');
  const [uploadingFoto, setUploadingFoto] = useState(false);
  const [items, setItems] = useState([makeBlankItem()]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Per-CO decision state for Admin
  const [decisionNotes, setDecisionNotes] = useState({});
  const [pejabatChecked, setPejabatChecked] = useState({});
  const [mergeChecked, setMergeChecked] = useState({});
  const [decidingId, setDecidingId] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (spk && !dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [spk]);

  if (!spk) return null;

  const updateItem = (idx, patch) => {
    setItems((prev) => prev.map((row, i) => {
      if (i !== idx) return row;
      const next = { ...row, ...patch };
      if (Object.hasOwn(patch, 'biayaSparepart') && !next.jasaManual) {
        next.biayaJasa = Math.round((Number(next.biayaSparepart) || 0) * (tarifPersen / 100));
      }
      return next;
    }));
  };

  const resetRowJasaAuto = (idx) => {
    setItems((prev) => prev.map((row, i) => {
      if (i !== idx) return row;
      return {
        ...row,
        biayaJasa: Math.round((Number(row.biayaSparepart) || 0) * (tarifPersen / 100)),
        jasaManual: false
      };
    }));
  };

  const handleUploadFotoTemuan = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    if (!ALLOWED_FOTO_MIME.includes(file.type)) {
      setError('Foto temuan kerusakan harus berformat JPG, PNG, atau WEBP.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_FOTO_BYTES) {
      setError('Ukuran foto temuan kerusakan maksimal 4 MB.');
      event.target.value = '';
      return;
    }
    setUploadingFoto(true);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const { data } = await axios.post(`${API}/spk/upload-evidence?type=bukti_inden`, fd);
      setFotoTemuanUrl(data.url);
    } catch (err) {
      setError(err?.response?.data?.error || 'Gagal mengunggah foto temuan kerusakan.');
    } finally {
      setUploadingFoto(false);
      event.target.value = '';
    }
  };

  const subtotalSparepart = items.reduce((s, r) => s + (Number(r.biayaSparepart) || 0), 0);
  const subtotalJasa = items.reduce((s, r) => s + (Number(r.biayaJasa) || 0), 0);
  const totalEstimasi = subtotalSparepart + subtotalJasa;
  const exceedsPejabatLimit = totalEstimasi > CHANGE_ORDER_PEJABAT_THRESHOLD;

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    if (submitting || uploadingFoto) return;
    setError('');
    const validItems = items.filter((r) => r.jenisPekerjaan.trim() !== '');
    if (validItems.length === 0) {
      setError('Minimal 1 baris pekerjaan tambahan wajib diisi.');
      return;
    }
    if (totalEstimasi <= 0) {
      setError('Total estimasi biaya tambahan harus lebih dari Rp 0.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await axios.post(`${API}/spk/${spk.id}/change-orders`, {
        alasan_tambahan: alasanTambahan.trim(),
        foto_temuan_url: fotoTemuanUrl || null,
        items: validItems.map((r) => ({
          jenisPekerjaan: r.jenisPekerjaan.trim(),
          kuantitas: String(r.kuantitas || '1').trim(),
          satuan: String(r.satuan || 'pcs').trim(),
          biayaSparepart: Number(r.biayaSparepart) || 0,
          jasaService: Number(r.biayaJasa) || 0,
          jasaManual: Boolean(r.jasaManual)
        }))
      });
      setAlasanTambahan('');
      setFotoTemuanUrl('');
      setItems([makeBlankItem()]);
      setShowRequestForm(false);
      onSuccess?.(data, 'Pengajuan tambahan pekerjaan/biaya berhasil dikirim ke Admin Rektorat.');
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.message || 'Gagal mengajukan tambahan biaya.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecide = async (co, decision) => {
    if (decidingId) return;
    setError('');
    const note = (decisionNotes[co.id] || '').trim();
    const isPejabatOk = Boolean(pejabatChecked[co.id]);
    const shouldMerge = mergeChecked[co.id] !== undefined ? Boolean(mergeChecked[co.id]) : true;

    if (decision === 'REJECTED' && note.length < 3) {
      setError('Alasan penolakan wajib diisi minimal 3 karakter sebelum menolak pengajuan.');
      return;
    }
    if (decision === 'APPROVED' && co.butuhVerifikasiPejabat && !isPejabatOk) {
      setError('Estimasi melebihi Rp 2.000.000 — centang konfirmasi verifikasi pejabat berwenang terlebih dahulu.');
      return;
    }

    setDecidingId(co.id);
    try {
      const { data } = await axios.patch(`${API}/spk/${spk.id}/change-orders/${co.id}`, {
        decision,
        decision_note: note,
        pejabat_verified: isPejabatOk,
        merge_to_tabel: shouldMerge
      });
      onSuccess?.(
        data,
        decision === 'APPROVED'
          ? `Pengajuan tambahan biaya Rp ${Number(co.totalEstimasi).toLocaleString('id-ID')} disetujui${shouldMerge ? ' & disinkronkan ke Tabel Pekerjaan' : ''}.`
          : 'Pengajuan tambahan biaya telah ditolak.'
      );
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.message || 'Gagal memproses keputusan pengajuan.');
    } finally {
      setDecidingId('');
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="co-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!submitting && !decidingId && !uploadingFoto) onClose?.();
      }}
      className="m-auto p-0 rounded-xl w-[calc(100%-1.5rem)] max-w-4xl shadow-2xl border border-gray-200 bg-white max-h-[92vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
    >
      <div className="p-5 sm:p-6">
        <div className="flex justify-between items-start gap-3 pb-3 border-b mb-4">
          <div>
            <h1 id="co-modal-title" className="text-lg font-bold text-gray-900">
              📝 Ajukan Tambahan Pekerjaan &amp; Biaya
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Di luar keluhan awal SPK • No. SPK: <strong className="text-gray-800">{spk.nomorSPK || 'Menunggu Terbit'}</strong> •{' '}
              Plat: <strong className="text-gray-800">{spk.vehicle?.nomor_polisi || '-'}</strong> •{' '}
              Bengkel: <strong className="text-gray-800">{spk.vendor?.nama_bengkel || '-'}</strong>
            </p>
          </div>
          <button
            type="button"
            disabled={submitting || Boolean(decidingId) || uploadingFoto}
            onClick={onClose}
            aria-label="Tutup modal tambahan biaya"
            className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
          >
            ✕
          </button>
        </div>

        {error && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs sm:text-sm mb-4">
            {error}
          </div>
        )}

        {/* Daftar Pengajuan Tambahan yang Ada */}
        {changeOrders.length > 0 && (
          <div className="space-y-3 mb-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600">
                Riwayat Pengajuan Tambahan ({changeOrders.length})
              </h2>
              {canRequest && !showRequestForm && (
                <button
                  type="button"
                  onClick={() => setShowRequestForm(true)}
                  className="cursor-pointer text-xs font-semibold px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white"
                >
                  + Ajukan Tambahan Baru
                </button>
              )}
            </div>

            {[...changeOrders].reverse().map((co) => {
              const isPending = co.status === 'PENDING';
              const highValue = Boolean(co.butuhVerifikasiPejabat) || Number(co.totalEstimasi || 0) > CHANGE_ORDER_PEJABAT_THRESHOLD;
              const isDecidingThis = decidingId === co.id;

              return (
                <div
                  key={co.id}
                  className={`rounded-xl border p-4 ${
                    isPending
                      ? highValue
                        ? 'bg-red-50/40 border-red-300'
                        : 'bg-orange-50/40 border-orange-300'
                      : 'bg-gray-50 border-gray-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${CO_STATUS_BADGE[co.status] || 'bg-gray-100 text-gray-700 border-gray-300'}`}>
                        {CO_STATUS_LABEL[co.status] || co.status}
                      </span>
                      {canSeeCosts && highValue && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white">
                          ⚠ Perlu Verifikasi Pejabat (&gt; Rp 2 Juta)
                        </span>
                      )}
                      {co.pejabat_verified && co.status === 'APPROVED' && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-100 text-indigo-800 border border-indigo-200">
                          ✓ Terverifikasi Pejabat
                        </span>
                      )}
                      {co.merged_to_tabel && co.status === 'APPROVED' && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          Otomatis masuk Modal Selesai
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-gray-500">
                      Diajukan oleh <strong>{co.requested_by_name}</strong> •{' '}
                      {co.requested_at ? new Date(co.requested_at).toLocaleString('id-ID') : '-'}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-gray-800 mb-3 whitespace-pre-line">
                    <strong className="text-gray-600">Temuan / Alasan:</strong> {co.alasan_tambahan}
                  </p>

                  {co.foto_temuan_url && (
                    <div className="mb-3 flex items-center gap-3 bg-white border border-gray-200 rounded-lg p-2 text-xs">
                      <img src={co.foto_temuan_url} alt="Foto temuan kerusakan tambahan" className="w-14 h-14 object-cover rounded border border-gray-300 shrink-0" />
                      <div className="space-y-0.5">
                        <p className="font-semibold text-gray-800">📷 Bukti Foto Temuan Kerusakan</p>
                        <a href={co.foto_temuan_url} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline font-medium">
                          Lihat Foto Ukuran Penuh ↗
                        </a>
                      </div>
                    </div>
                  )}

                  {/* Tabel Rincian Item */}
                  <div className="overflow-x-auto bg-white rounded-lg border border-gray-200 mb-3">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 text-gray-600 border-b">
                        <tr>
                          <th className="p-2">Pekerjaan / Sparepart Tambahan</th>
                          <th className="p-2 text-center w-20">Qty</th>
                          {canSeeCosts && <th className="p-2 text-right">Sparepart (Rp)</th>}
                          {canSeeCosts && <th className="p-2 text-right">Jasa ({co.tarifJasaPersen ?? tarifPersen}%)</th>}
                          {canSeeCosts && <th className="p-2 text-right">Jumlah</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {(co.items || []).map((it, idx) => {
                          const part = Number(it.biayaSparepart) || 0;
                          const jasa = Number(it.jasaService ?? it.biayaJasa) || 0;
                          return (
                            <tr key={idx}>
                              <td className="p-2 font-medium text-gray-800">{it.jenisPekerjaan}</td>
                              <td className="p-2 text-center text-gray-600">{it.kuantitas || 1} {it.satuan || ''}</td>
                              {canSeeCosts && <td className="p-2 text-right font-mono">{part.toLocaleString('id-ID')}</td>}
                              {canSeeCosts && (
                                <td className="p-2 text-right font-mono">
                                  {jasa.toLocaleString('id-ID')}
                                  {it.jasaManual && <span className="ml-1 px-1 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">Manual</span>}
                                </td>
                              )}
                              {canSeeCosts && <td className="p-2 text-right font-mono font-bold">{(part + jasa).toLocaleString('id-ID')}</td>}
                            </tr>
                          );
                        })}
                      </tbody>
                      {canSeeCosts && (
                        <tfoot className="bg-slate-50 border-t font-bold text-gray-900">
                          <tr>
                            <td colSpan={2} className="p-2 text-right">Total Estimasi Tambahan</td>
                            <td className="p-2 text-right font-mono">Rp {Number(co.subtotalSparepart || 0).toLocaleString('id-ID')}</td>
                            <td className="p-2 text-right font-mono">Rp {Number(co.subtotalJasa || 0).toLocaleString('id-ID')}</td>
                            <td className="p-2 text-right font-mono text-blue-800">Rp {Number(co.totalEstimasi || 0).toLocaleString('id-ID')}</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>

                  {/* Keputusan yang Sudah Tercatat */}
                  {!isPending && (
                    <div className="text-xs text-gray-600 bg-white border border-gray-200 rounded-lg p-2.5">
                      <strong>Keputusan Admin ({co.decided_by_name || '-'}):</strong>{' '}
                      {co.decision_note || (co.status === 'APPROVED' ? 'Disetujui sesuai estimasi.' : '-')}
                      {co.decided_at && (
                        <span className="text-gray-400 ml-2">({new Date(co.decided_at).toLocaleString('id-ID')})</span>
                      )}
                    </div>
                  )}

                  {/* Panel Keputusan Khusus ADMIN untuk CO PENDING */}
                  {isPending && isAdmin && (
                    <div className="bg-white border border-orange-200 rounded-lg p-3 space-y-2.5">
                      {highValue && (
                        <label className="flex items-start gap-2 text-xs text-red-900 bg-red-50 border border-red-200 rounded-lg p-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(pejabatChecked[co.id])}
                            onChange={(e) => setPejabatChecked((prev) => ({ ...prev, [co.id]: e.target.checked }))}
                            className="mt-0.5 w-4 h-4 text-red-600 rounded border-red-300"
                          />
                          <span>
                            <strong>Verifikasi Pejabat Berwenang (Wajib untuk &gt; Rp 2.000.000):</strong> Saya mengonfirmasi tambahan biaya sebesar{' '}
                            <strong>Rp {Number(co.totalEstimasi || 0).toLocaleString('id-ID')}</strong> telah dikoordinasikan &amp; diverifikasi pejabat berwenang UNHAS.
                          </span>
                        </label>
                      )}

                      <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={mergeChecked[co.id] !== undefined ? Boolean(mergeChecked[co.id]) : true}
                          onChange={(e) => setMergeChecked((prev) => ({ ...prev, [co.id]: e.target.checked }))}
                          className="w-4 h-4 text-emerald-600 rounded border-gray-300"
                        />
                        <span>Tambahkan otomatis rincian item ini ke <strong>Tabel Pekerjaan Lembar 5</strong> (agar bengkel tidak input ulang di modal Selesai)</span>
                      </label>

                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                          Catatan Keputusan Admin (Opsional untuk Setujui, Wajib untuk Tolak)
                        </label>
                        <input
                          type="text"
                          value={decisionNotes[co.id] || ''}
                          onChange={(e) => setDecisionNotes((prev) => ({ ...prev, [co.id]: e.target.value }))}
                          placeholder="Contoh: Disetujui Kasubdit / Ditolak karena di luar lingkup perbaikan..."
                          className="w-full p-2 border border-gray-300 rounded-lg text-xs sm:text-sm"
                        />
                      </div>

                      <div className="flex flex-wrap justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={Boolean(decidingId)}
                          onClick={() => handleDecide(co, 'REJECTED')}
                          className="cursor-pointer disabled:opacity-50 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-300"
                        >
                          {isDecidingThis ? 'Memproses...' : '✕ Tolak Tambahan'}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(decidingId)}
                          onClick={() => handleDecide(co, 'APPROVED')}
                          className="cursor-pointer disabled:opacity-50 px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          {isDecidingThis ? 'Memproses...' : '✓ Setujui Tambahan'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Form Pengajuan Tambahan Pekerjaan/Biaya Baru (Layout 2-Tingkat Lega + Foto Temuan) */}
        {canRequest && (showRequestForm || changeOrders.length === 0) && (
          <form onSubmit={handleRequestSubmit} className="border border-orange-200 bg-orange-50/30 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-gray-900">
                  Formulir Pengajuan Tambahan Pekerjaan &amp; Biaya
                </h2>
                <p className="text-[11px] text-gray-500">
                  Item yang disetujui Admin akan otomatis masuk ke Tabel Pekerjaan saat Anda klik Selesaikan.
                </p>
              </div>
              {changeOrders.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowRequestForm(false)}
                  className="cursor-pointer text-xs text-gray-500 hover:text-gray-800"
                >
                  Sembunyikan Form
                </button>
              )}
            </div>

            <div>
              <label htmlFor="co-reason" className="block text-xs font-semibold text-gray-700 mb-1">
                Temuan Kerusakan Tambahan / Alasan Pengajuan <span className="text-red-500">*</span>
              </label>
              <textarea
                id="co-reason"
                required
                minLength={3}
                maxLength={1000}
                rows={2}
                value={alasanTambahan}
                onChange={(e) => setAlasanTambahan(e.target.value)}
                placeholder="Contoh: Setelah pembongkaran ditemukan kebocoran seal transmisi & kampas rem belakang habis."
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm bg-white"
              />
            </div>

            <div>
              <label htmlFor="co-foto-temuan" className="block text-xs font-semibold text-gray-700 mb-1">
                Foto Temuan Kerusakan <span className="font-normal text-gray-500">(Opsional / Disarankan — JPG, PNG, WEBP maks 4 MB)</span>
              </label>
              <input
                id="co-foto-temuan"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingFoto || submitting}
                onChange={handleUploadFotoTemuan}
                className="block w-full text-xs text-gray-600 file:cursor-pointer file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-orange-100 file:text-orange-900 hover:file:bg-orange-200"
              />
              {uploadingFoto && <p className="text-xs text-blue-600 mt-1 animate-pulse">Mengunggah foto temuan kerusakan...</p>}
              {fotoTemuanUrl && (
                <div className="mt-2 flex items-center gap-3 bg-white border border-gray-200 rounded-lg p-2 text-xs">
                  <img src={fotoTemuanUrl} alt="Pratinjau foto temuan kerusakan" className="w-12 h-12 object-cover rounded border" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-emerald-700">✓ Foto temuan tersimpan</p>
                    <div className="flex gap-3">
                      <a href={fotoTemuanUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline">Buka ↗</a>
                      <button type="button" onClick={() => setFotoTemuanUrl('')} className="cursor-pointer text-red-600 hover:underline">Hapus</button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-gray-700">
                  Rincian Item Tambahan (Jasa Service Otomatis {tarifPersen}%) <span className="text-red-500">*</span>
                </span>
                <button
                  type="button"
                  onClick={() => setItems((prev) => (prev.length < 30 ? [...prev, makeBlankItem()] : prev))}
                  className="cursor-pointer text-xs font-semibold text-blue-700 hover:underline"
                >
                  + Tambah Baris ({items.length}/30)
                </button>
              </div>
              <div className="space-y-2.5">
                {items.map((row, idx) => {
                  const rowJumlah = (Number(row.biayaSparepart) || 0) + (Number(row.biayaJasa) || 0);
                  return (
                    <div key={idx} className="bg-white p-3 rounded-lg border border-gray-200 space-y-2">
                      {/* Tingkat 1: Nama Pekerjaan, Qty, Satuan, Hapus */}
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <div className="col-span-12 sm:col-span-7">
                          <label className="block text-[10px] font-semibold text-gray-500 mb-0.5">
                            Nama Sparepart / Pekerjaan #{idx + 1} *
                          </label>
                          <input
                            type="text"
                            required
                            value={row.jenisPekerjaan}
                            onChange={(e) => updateItem(idx, { jenisPekerjaan: e.target.value })}
                            placeholder="Contoh: Seal transmisi depan / Kampas rem belakang"
                            className="w-full p-2 border border-gray-300 rounded text-xs"
                          />
                        </div>
                        <div className="col-span-5 sm:col-span-2">
                          <label className="block text-[10px] font-semibold text-gray-500 mb-0.5">Qty</label>
                          <input
                            type="text"
                            value={row.kuantitas}
                            onChange={(e) => updateItem(idx, { kuantitas: e.target.value })}
                            placeholder="1"
                            className="w-full p-2 border border-gray-300 rounded text-xs text-center"
                          />
                        </div>
                        <div className="col-span-5 sm:col-span-2">
                          <label className="block text-[10px] font-semibold text-gray-500 mb-0.5">Satuan</label>
                          <input
                            type="text"
                            value={row.satuan}
                            onChange={(e) => updateItem(idx, { satuan: e.target.value })}
                            placeholder="pcs"
                            className="w-full p-2 border border-gray-300 rounded text-xs text-center"
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-1 flex justify-end pt-4">
                          <button
                            type="button"
                            onClick={() => setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : [makeBlankItem()]))}
                            className="cursor-pointer p-1.5 text-red-500 hover:bg-red-50 rounded text-xs font-bold"
                            title={items.length > 1 ? 'Hapus baris' : 'Kosongkan baris'}
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      {/* Tingkat 2: Sparepart (Rp), Jasa Service (% + Manual/Reset), Jumlah (Rp) */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1.5 border-t border-gray-100 items-start">
                        <div>
                          <label className="block text-[10px] font-semibold text-gray-500 mb-0.5">
                            Biaya Sparepart (Rp)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={formatRupiahInput(row.biayaSparepart)}
                            onChange={(e) => updateItem(idx, { biayaSparepart: parseRupiahDigits(e.target.value) })}
                            placeholder="Contoh: 1.500.000"
                            className="w-full p-2 border border-gray-300 rounded text-xs text-right font-mono"
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-0.5">
                            <label className="text-[10px] font-semibold text-gray-500">
                              Jasa Service ({tarifPersen}%)
                            </label>
                            {row.jasaManual && (
                              <div className="flex items-center gap-1">
                                <span className="px-1 py-0.2 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">Manual</span>
                                <button
                                  type="button"
                                  onClick={() => resetRowJasaAuto(idx)}
                                  className="cursor-pointer text-[10px] font-semibold text-blue-700 hover:underline"
                                  title={`Kembalikan ke tarif standar ${tarifPersen}%`}
                                >
                                  ↺ {tarifPersen}%
                                </button>
                              </div>
                            )}
                          </div>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={formatRupiahInput(row.biayaJasa)}
                            onChange={(e) => updateItem(idx, { biayaJasa: parseRupiahDigits(e.target.value), jasaManual: true })}
                            placeholder="Otomatis"
                            className={`w-full p-2 border rounded text-xs text-right font-mono ${row.jasaManual ? 'border-amber-400 bg-amber-50' : 'border-gray-300'}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-gray-500 mb-0.5">
                            Jumlah Baris (Rp)
                          </label>
                          <div className="w-full p-2 bg-slate-50 border border-slate-200 rounded text-xs text-right font-mono font-bold text-gray-900">
                            Rp {rowJumlah.toLocaleString('id-ID')}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className={`rounded-lg p-3 border text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
              exceedsPejabatLimit ? 'bg-red-50 border-red-300 text-red-900' : 'bg-white border-gray-200 text-gray-800'
            }`}>
              <div className="space-y-0.5">
                <div>
                  Subtotal Sparepart: <strong className="font-mono">Rp {subtotalSparepart.toLocaleString('id-ID')}</strong> •{' '}
                  Jasa Service: <strong className="font-mono">Rp {subtotalJasa.toLocaleString('id-ID')}</strong>
                </div>
                {exceedsPejabatLimit && (
                  <p className="text-[11px] font-semibold text-red-700">
                    ⚠ Total estimasi melebihi Rp 2.000.000 — sistem otomatis menandai perlu verifikasi pejabat berwenang saat persetujuan Admin.
                  </p>
                )}
              </div>
              <div className="text-right shrink-0">
                <span className="text-[11px] text-gray-500 block">Total Estimasi Tambahan</span>
                <strong className={`text-base font-mono ${exceedsPejabatLimit ? 'text-red-700' : 'text-blue-800'}`}>
                  Rp {totalEstimasi.toLocaleString('id-ID')}
                </strong>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t border-orange-200">
              <button
                type="button"
                disabled={submitting || uploadingFoto}
                onClick={onClose}
                className="cursor-pointer px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting || uploadingFoto}
                className="cursor-pointer disabled:opacity-60 px-5 py-2 text-sm rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-semibold"
              >
                {submitting ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan ke Admin'}
              </button>
            </div>
          </form>
        )}

        {!canRequest && changeOrders.length === 0 && (
          <p className="text-sm text-gray-500 bg-gray-50 border border-gray-200 rounded-lg p-4 text-center">
            Belum ada pengajuan tambahan pekerjaan/biaya untuk SPK ini.
          </p>
        )}

        {(!canRequest || (!showRequestForm && changeOrders.length > 0)) && (
          <div className="flex justify-end mt-5 pt-3 border-t">
            <button
              type="button"
              disabled={Boolean(decidingId)}
              onClick={onClose}
              className="cursor-pointer px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
            >
              Tutup
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
};

export default ChangeOrderModal;
