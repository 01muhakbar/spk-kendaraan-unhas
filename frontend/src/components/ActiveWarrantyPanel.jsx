import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';
import { formatDateShortId } from '../utils/tabelPekerjaan';
import { formatSpkStatus } from '../constants/spkStatuses';

/**
 * Tab Pemantauan Garansi Aktif & Klaim Garansi (terhubung ke SPK induk tanpa tagih ulang) — Paket P3.
 */
const ActiveWarrantyPanel = ({ onWarrantyClaimCreated }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [loading, setLoading] = useState(true);
  const [warranties, setWarranties] = useState([]);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('ALL');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Claim Warranty Modal
  const claimDialogRef = useRef(null);
  const [claimParent, setClaimParent] = useState(null);
  const [selectedItems, setSelectedItems] = useState([]);
  const [customItem, setCustomItem] = useState('');
  const [claimReason, setClaimReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchWarranties = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await axios.get(`${API}/spk/active-warranties`);
      setWarranties(Array.isArray(data) ? data : []);
      setError('');
    } catch (err) {
      setError(err?.response?.data?.error || 'Gagal memuat data garansi aktif.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWarranties();
  }, [fetchWarranties]);

  useEffect(() => {
    const d = claimDialogRef.current;
    if (!d) return;
    if (claimParent && !d.open) d.showModal();
    if (!claimParent && d.open) d.close();
  }, [claimParent]);

  const openClaimModal = (parent) => {
    setClaimParent(parent);
    setSelectedItems((parent.items || []).slice(0, 1));
    setCustomItem('');
    setClaimReason('');
    setError('');
  };

  const handleSubmitClaim = async (e) => {
    e.preventDefault();
    if (!claimParent || submitting) return;
    const damageList = [
      ...selectedItems,
      ...(customItem.trim() ? [customItem.trim()] : [])
    ].filter(Boolean);

    if (damageList.length === 0) {
      setError('Pilih minimal 1 item pekerjaan bergaransi atau ketik keluhan berulang.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const { data } = await axios.post(`${API}/spk/${claimParent.id}/warranty-claim`, {
        daftarKerusakan: damageList,
        warranty_claim_reason: claimReason.trim()
      });
      setClaimParent(null);
      setSuccess(`SPK Klaim Garansi ${data.nomorSPK || ''} (Rp 0 — Non-Tagih) berhasil diterbitkan dan ditautkan ke SPK induk ${claimParent.nomorSPK}.`);
      await fetchWarranties();
      onWarrantyClaimCreated?.(data);
    } catch (err) {
      setError(err?.response?.data?.error || 'Gagal membuat SPK Klaim Garansi.');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = warranties.filter((w) => {
    const q = search.trim().toLowerCase();
    const matchText = !q || [
      w.nomorSPK,
      w.vehicle?.nomor_polisi,
      w.vehicle?.merek_type,
      w.vendor?.nama_bengkel,
      ...(w.items || [])
    ].some((v) => v && String(v).toLowerCase().includes(q));

    const matchMode = filterMode === 'ALL'
      ? true
      : filterMode === 'EXPIRING'
      ? Number(w.daysRemaining) <= 14
      : Number(w.claimCount) > 0;

    return matchText && matchMode;
  });

  const expiringCount = warranties.filter((w) => Number(w.daysRemaining) <= 14).length;
  const claimedCount = warranties.filter((w) => Number(w.claimCount) > 0).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-gray-800">🛡 Pemantauan Garansi Aktif &amp; Klaim Garansi</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Daftar pekerjaan yang masih dalam masa garansi bengkel (cost avoidance). SPK Klaim Garansi otomatis bertanda <strong>Rp 0 / Non-Tagih</strong> dan tertaut ke SPK induknya.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchWarranties}
          className="cursor-pointer self-start sm:self-auto px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300"
        >
          ↻ Muat Ulang
        </button>
      </div>

      {error && (
        <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs sm:text-sm">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="bg-emerald-50 border-l-4 border-emerald-500 text-emerald-800 p-3 rounded text-xs sm:text-sm flex justify-between items-center gap-2">
          <span>✅ {success}</span>
          <button type="button" onClick={() => setSuccess('')} className="cursor-pointer font-bold text-lg leading-none">×</button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between bg-gray-50 p-3 rounded-xl border border-gray-200">
        <div className="flex flex-wrap gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setFilterMode('ALL')}
            className={`cursor-pointer px-2.5 py-1 rounded-full border font-semibold ${filterMode === 'ALL' ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-gray-700 border-gray-200'}`}
          >
            Semua Aktif ({warranties.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('EXPIRING')}
            className={`cursor-pointer px-2.5 py-1 rounded-full border font-semibold ${filterMode === 'EXPIRING' ? 'bg-amber-600 text-white border-amber-700' : 'bg-amber-50 text-amber-900 border-amber-300'}`}
          >
            Berakhir ≤ 14 Hari ({expiringCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('CLAIMED')}
            className={`cursor-pointer px-2.5 py-1 rounded-full border font-semibold ${filterMode === 'CLAIMED' ? 'bg-indigo-700 text-white border-indigo-800' : 'bg-indigo-50 text-indigo-800 border-indigo-200'}`}
          >
            Pernah Diklaim ({claimedCount})
          </button>
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari No. SPK, Plat, Bengkel, atau Item..."
          className="w-full sm:w-72 px-3 py-1.5 text-xs sm:text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {loading ? (
        <p className="text-sm text-gray-500 py-8 text-center animate-pulse">Memuat daftar garansi aktif...</p>
      ) : filtered.length === 0 ? (
        <div className="p-8 text-center text-xs sm:text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
          Belum ada SPK dengan masa garansi aktif yang sesuai filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((w) => {
            const soonExpiring = Number(w.daysRemaining) <= 14;
            return (
              <div key={w.id} className="border border-gray-200 rounded-xl bg-white p-4 shadow-2xs space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm sm:text-base text-gray-900">{w.nomorSPK}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-xs font-bold uppercase">
                        {w.vehicle?.nomor_polisi || '-'}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                        soonExpiring
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                      }`}>
                        🛡 Sisa {w.daysRemaining} hari (s.d. {formatDateShortId(w.tanggalBerakhirGaransi)})
                      </span>
                      {w.claimCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                          {w.claimCount}× Klaim Garansi
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-600">
                      Unit: <strong>{w.vehicle?.merek_type || '-'}</strong> •{' '}
                      Bengkel: <strong>{w.vendor?.nama_bengkel || '-'}</strong> •{' '}
                      Selesai: <strong>{formatDateShortId(w.tanggalSelesaiBengkel)}</strong> ({w.masaGaransi || '-'})
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openClaimModal(w)}
                      className="cursor-pointer shrink-0 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
                    >
                      🛡 Ajukan Klaim Garansi
                    </button>
                  )}
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-xs">
                  <span className="font-semibold text-gray-600">Pekerjaan / Komponen Bergaransi: </span>
                  <span className="text-gray-800">{(w.items || []).join(', ') || '—'}</span>
                </div>

                {w.claims && w.claims.length > 0 && (
                  <div className="bg-indigo-50/60 border border-indigo-200 rounded-lg p-2.5 text-xs space-y-1">
                    <span className="font-bold text-indigo-900 block">Riwayat SPK Klaim Garansi Terkait:</span>
                    {w.claims.map((c) => (
                      <div key={c.id} className="flex flex-wrap justify-between gap-1 text-indigo-950">
                        <span>
                          <strong>{c.nomorSPK}</strong> ({formatSpkStatus(c.status)}) — {c.warranty_claim_reason}
                        </span>
                        <span className="text-indigo-700">{formatDateShortId(c.tanggalLaporan)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Ajukan Klaim Garansi (Admin) */}
      <dialog
        ref={claimDialogRef}
        aria-labelledby="warranty-claim-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!submitting) setClaimParent(null);
        }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-lg shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {claimParent && (
          <form onSubmit={handleSubmitClaim} className="p-5 sm:p-6 space-y-4">
            <div className="flex justify-between items-start gap-2 pb-3 border-b">
              <div>
                <h1 id="warranty-claim-title" className="text-lg font-bold text-indigo-900">
                  🛡 Terbitkan SPK Klaim Garansi (Rp 0)
                </h1>
                <p className="text-xs text-gray-500 mt-0.5">
                  SPK Induk: <strong className="text-gray-800">{claimParent.nomorSPK}</strong> •{' '}
                  {claimParent.vehicle?.nomor_polisi} • {claimParent.vendor?.nama_bengkel}
                </p>
              </div>
              <button type="button" onClick={() => setClaimParent(null)} className="cursor-pointer text-gray-400 hover:text-gray-700 font-bold text-lg">✕</button>
            </div>

            <div className="bg-indigo-50 border-l-4 border-indigo-600 p-3 rounded text-xs text-indigo-950 leading-relaxed">
              SPK baru akan otomatis diterbitkan (status <strong>SPK Terbit</strong>) ke bengkel pelaksana dengan penanda <strong>Klaim Garansi (Rp 0 — Non-Tagih)</strong> sehingga tidak masuk tagihan ulang.
            </div>

            <div>
              <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                Pilih Komponen / Pekerjaan yang Bermasalah Kembali:
              </span>
              <div className="space-y-1.5 max-h-36 overflow-y-auto border border-gray-200 rounded-lg p-2.5 bg-gray-50">
                {(claimParent.items || []).map((it, idx) => {
                  const checked = selectedItems.includes(it);
                  return (
                    <label key={idx} className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedItems((prev) => [...prev, it]);
                          else setSelectedItems((prev) => prev.filter((x) => x !== it));
                        }}
                        className="w-4 h-4 rounded border-gray-300 text-indigo-600"
                      />
                      <span>{it}</span>
                    </label>
                  );
                })}
              </div>
              <input
                type="text"
                value={customItem}
                onChange={(e) => setCustomItem(e.target.value)}
                placeholder="Atau tulis item keluhan garansi spesifik lainnya (opsional)..."
                className="w-full mt-2 p-2 border border-gray-300 rounded-lg text-xs"
              />
            </div>

            <div>
              <label htmlFor="claim-reason" className="block text-xs font-semibold text-gray-700 mb-1">
                Kronologi / Alasan Klaim Garansi <span className="text-red-500">*</span>
              </label>
              <textarea
                id="claim-reason"
                required
                minLength={3}
                maxLength={1000}
                rows={3}
                value={claimReason}
                onChange={(e) => setClaimReason(e.target.value)}
                placeholder="Contoh: AC kembali tidak dingin 2 minggu setelah penggantian kompresor pada SPK induk."
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
              <button type="button" disabled={submitting} onClick={() => setClaimParent(null)} className="cursor-pointer px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700">
                Batal
              </button>
              <button type="submit" disabled={submitting} className="cursor-pointer disabled:opacity-50 px-5 py-2 text-sm rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">
                {submitting ? 'Menerbitkan...' : 'Terbitkan SPK Klaim Garansi'}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
};

export default ActiveWarrantyPanel;
