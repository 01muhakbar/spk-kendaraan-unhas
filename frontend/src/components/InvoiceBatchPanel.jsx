import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';
import { getLocalTodayISO } from '../constants/repairStages';
import { formatDateShortId } from '../utils/tabelPekerjaan';

const INVOICE_STATUS_META = {
  DIAJUKAN: {
    label: 'Diajukan Rekap/Invoice',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-300'
  },
  VERIFIKASI_KEUANGAN: {
    label: 'Verifikasi Keuangan',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300'
  },
  LUNAS: {
    label: 'Lunas / Dibayar',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300'
  },
  DITOLAK: {
    label: 'Dikembalikan / Revisi',
    badgeClass: 'bg-red-100 text-red-800 border-red-300'
  }
};

/**
 * Tab Tagihan & Status Pembayaran (Invoice Batching) — Paket P3.
 * Tersinkronisasi antara Portal Bengkel Rekanan (VENDOR) dan Dashboard Rektorat (ADMIN).
 */
const InvoiceBatchPanel = ({ preselectedSpkIds = [], onConsumePreselected, onSpksMutated }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const todayIso = getLocalTodayISO();

  const [loading, setLoading] = useState(true);
  const [batches, setBatches] = useState([]);
  const [eligibleSpks, setEligibleSpks] = useState([]);
  const [summary, setSummary] = useState({
    siapDitagihCount: 0, siapDitagihTotal: 0,
    diajukanCount: 0, diajukanTotal: 0,
    verifikasiCount: 0, verifikasiTotal: 0,
    lunasCount: 0, lunasTotal: 0
  });
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedEligibleIds, setSelectedEligibleIds] = useState([]);
  const [expandedBatchId, setExpandedBatchId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Create Batch Modal state
  const createDialogRef = useRef(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [nomorRekap, setNomorRekap] = useState('');
  const [periode, setPeriode] = useState(todayIso.slice(0, 7));
  const [tanggalPengajuan, setTanggalPengajuan] = useState(todayIso);
  const [catatanVendor, setCatatanVendor] = useState('');
  const [lampiranUrl, setLampiranUrl] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [submittingBatch, setSubmittingBatch] = useState(false);

  // Admin Status Update Modal state
  const statusDialogRef = useRef(null);
  const [statusModal, setStatusModal] = useState({ batch: null, targetStatus: '' });
  const [catatanKeuangan, setCatatanKeuangan] = useState('');
  const [nomorRefBayar, setNomorRefBayar] = useState('');
  const [tanggalBayar, setTanggalBayar] = useState(todayIso);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await axios.get(`${API}/invoices`);
      setBatches(Array.isArray(data?.batches) ? data.batches : []);
      setEligibleSpks(Array.isArray(data?.eligibleSpks) ? data.eligibleSpks : []);
      if (data?.summary) setSummary(data.summary);
      setError('');
    } catch (err) {
      setError(err?.response?.data?.error || 'Gagal memuat data tagihan & pembayaran.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  // Pre-select SPK IDs passed from Riwayat SPK bulk action bar
  useEffect(() => {
    if (!Array.isArray(preselectedSpkIds) || preselectedSpkIds.length === 0 || loading) return;
    const eligibleSet = new Set(eligibleSpks.map((s) => s.id));
    const matched = preselectedSpkIds.filter((id) => eligibleSet.has(id));
    if (matched.length > 0) {
      setSelectedEligibleIds(matched);
      setShowCreateModal(true);
    } else if (preselectedSpkIds.length > 0) {
      setError('SPK yang dipilih dari Riwayat SPK belum berstatus Arsip siap ditagih atau sudah masuk rekap lain.');
    }
    onConsumePreselected?.();
  }, [preselectedSpkIds, eligibleSpks, loading, onConsumePreselected]);

  useEffect(() => {
    const d = createDialogRef.current;
    if (!d) return;
    if (showCreateModal && !d.open) d.showModal();
    if (!showCreateModal && d.open) d.close();
  }, [showCreateModal]);

  useEffect(() => {
    const d = statusDialogRef.current;
    if (!d) return;
    if (statusModal.batch && !d.open) d.showModal();
    if (!statusModal.batch && d.open) d.close();
  }, [statusModal.batch]);

  const selectedEligibleSpks = eligibleSpks.filter((s) => selectedEligibleIds.includes(s.id));
  const selectedTotal = selectedEligibleSpks.reduce((sum, s) => sum + (s.billing_summary?.grandTotal || 0), 0);
  const selectedVendors = [...new Set(selectedEligibleSpks.map((s) => s.vendorId).filter(Boolean))];
  const mixedVendorError = selectedVendors.length > 1;

  const handleUploadLampiran = async (file) => {
    if (!file) return;
    setUploadingFile(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await axios.post(`${API}/spk/upload-evidence?type=nota`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setLampiranUrl(data.url);
    } catch (err) {
      setError(err?.response?.data?.error || 'Gagal mengunggah lampiran rekap tagihan.');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    if (submittingBatch || mixedVendorError || selectedEligibleIds.length === 0) return;
    setError('');
    setSuccess('');
    setSubmittingBatch(true);
    try {
      const { data } = await axios.post(`${API}/invoices`, {
        spkIds: selectedEligibleIds,
        nomor_rekap: nomorRekap.trim(),
        periode: periode.trim(),
        tanggal_pengajuan: tanggalPengajuan,
        lampiran_url: lampiranUrl || null,
        catatan_vendor: catatanVendor.trim() || null
      });
      setShowCreateModal(false);
      setSelectedEligibleIds([]);
      setNomorRekap('');
      setCatatanVendor('');
      setLampiranUrl('');
      setSuccess(`Rekap Tagihan "${data.nomor_rekap}" (${data.jumlah_spk} SPK — Rp ${Number(data.total_tagihan || 0).toLocaleString('id-ID')}) berhasil diajukan.`);
      await fetchInvoices();
      onSpksMutated?.();
    } catch (err) {
      setError(err?.response?.data?.error || 'Gagal membuat rekap tagihan.');
    } finally {
      setSubmittingBatch(false);
    }
  };

  const openStatusModal = (batch, targetStatus) => {
    setCatatanKeuangan(batch.catatan_keuangan || '');
    setNomorRefBayar(batch.nomor_referensi_bayar || '');
    setTanggalBayar(batch.tanggal_bayar || todayIso);
    setStatusModal({ batch, targetStatus });
    setError('');
  };

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!statusModal.batch || updatingStatus) return;
    setError('');
    setSuccess('');
    setUpdatingStatus(true);
    try {
      const { data } = await axios.patch(`${API}/invoices/${statusModal.batch.id}/status`, {
        status: statusModal.targetStatus,
        catatan_keuangan: catatanKeuangan.trim() || null,
        nomor_referensi_bayar: statusModal.targetStatus === 'LUNAS' ? nomorRefBayar.trim() : null,
        tanggal_bayar: statusModal.targetStatus === 'LUNAS' ? tanggalBayar : null
      });
      setStatusModal({ batch: null, targetStatus: '' });
      const lbl = INVOICE_STATUS_META[data.status]?.label || data.status;
      setSuccess(`Status Rekap "${data.nomor_rekap}" diperbarui menjadi "${lbl}".`);
      await fetchInvoices();
      onSpksMutated?.();
    } catch (err) {
      setError(err?.response?.data?.error || 'Gagal memperbarui status pembayaran rekap.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleExportBatchCsv = async (batch) => {
    try {
      const res = await axios.get(`${API}/invoices/${batch.id}/export/csv`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = `rekap-tagihan-${String(batch.nomor_rekap || batch.id).replace(/[^a-zA-Z0-9_-]/g, '-')}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setError('Gagal mengunduh CSV rincian rekap tagihan.');
    }
  };

  const visibleBatches = statusFilter
    ? batches.filter((b) => b.status === statusFilter)
    : batches;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-gray-800">🧾 Tagihan &amp; Status Pembayaran (Invoice Batching)</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Alur Keuangan: <strong>Siap Ditagih (Arsip)</strong> → <strong>Diajukan Rekap/Invoice</strong> → <strong>Verifikasi Keuangan</strong> → <strong>Lunas / Dibayar</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchInvoices}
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

      {/* 4 Kartu Ringkasan Alur Pembayaran */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-xl p-3.5 border bg-purple-50/70 border-purple-200 text-purple-950">
          <span className="text-[11px] font-semibold text-purple-800 block">Siap Ditagih (Arsip)</span>
          <span className="text-lg font-extrabold block mt-0.5">{summary.siapDitagihCount} SPK</span>
          <span className="text-xs font-mono font-bold text-purple-700">Rp {Number(summary.siapDitagihTotal || 0).toLocaleString('id-ID')}</span>
        </div>
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'DIAJUKAN' ? '' : 'DIAJUKAN')}
          className={`cursor-pointer text-left rounded-xl p-3.5 border transition-all ${
            statusFilter === 'DIAJUKAN'
              ? 'bg-blue-700 text-white border-blue-800 shadow-sm'
              : 'bg-blue-50/70 hover:bg-blue-100 border-blue-200 text-blue-950'
          }`}
        >
          <span className={`text-[11px] font-semibold block ${statusFilter === 'DIAJUKAN' ? 'text-blue-100' : 'text-blue-800'}`}>Diajukan Rekap/Invoice</span>
          <span className="text-lg font-extrabold block mt-0.5">{summary.diajukanCount} Rekap</span>
          <span className={`text-xs font-mono font-bold ${statusFilter === 'DIAJUKAN' ? 'text-blue-100' : 'text-blue-700'}`}>
            Rp {Number(summary.diajukanTotal || 0).toLocaleString('id-ID')}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'VERIFIKASI_KEUANGAN' ? '' : 'VERIFIKASI_KEUANGAN')}
          className={`cursor-pointer text-left rounded-xl p-3.5 border transition-all ${
            statusFilter === 'VERIFIKASI_KEUANGAN'
              ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
              : 'bg-amber-50/70 hover:bg-amber-100 border-amber-200 text-amber-950'
          }`}
        >
          <span className={`text-[11px] font-semibold block ${statusFilter === 'VERIFIKASI_KEUANGAN' ? 'text-amber-100' : 'text-amber-800'}`}>Verifikasi Keuangan</span>
          <span className="text-lg font-extrabold block mt-0.5">{summary.verifikasiCount} Rekap</span>
          <span className={`text-xs font-mono font-bold ${statusFilter === 'VERIFIKASI_KEUANGAN' ? 'text-amber-100' : 'text-amber-800'}`}>
            Rp {Number(summary.verifikasiTotal || 0).toLocaleString('id-ID')}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'LUNAS' ? '' : 'LUNAS')}
          className={`cursor-pointer text-left rounded-xl p-3.5 border transition-all ${
            statusFilter === 'LUNAS'
              ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm'
              : 'bg-emerald-50/70 hover:bg-emerald-100 border-emerald-200 text-emerald-950'
          }`}
        >
          <span className={`text-[11px] font-semibold block ${statusFilter === 'LUNAS' ? 'text-emerald-100' : 'text-emerald-800'}`}>Lunas / Dibayar</span>
          <span className="text-lg font-extrabold block mt-0.5">{summary.lunasCount} Rekap</span>
          <span className={`text-xs font-mono font-bold ${statusFilter === 'LUNAS' ? 'text-emerald-100' : 'text-emerald-700'}`}>
            Rp {Number(summary.lunasTotal || 0).toLocaleString('id-ID')}
          </span>
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500 py-8 text-center animate-pulse">Memuat data rekap tagihan...</p>
      ) : (
        <>
          {/* Bagian 1: SPK Arsip Siap Ditagih (Bulk Checkbox Builder) */}
          <div className="border border-purple-200 rounded-xl overflow-hidden bg-white">
            <div className="bg-purple-50/80 px-4 py-3 border-b border-purple-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-purple-950">
                  1. SPK Arsip Siap Ditagih ({eligibleSpks.length})
                </h3>
                <p className="text-[11px] text-purple-800">
                  Centang SPK berstatus <strong>Arsip</strong> yang ingin digabungkan ke dalam satu Rekap Tagihan / Invoice bulanan.
                </p>
              </div>
              {selectedEligibleIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono font-bold text-purple-900 bg-white px-2.5 py-1 rounded-lg border border-purple-200">
                    {selectedEligibleIds.length} SPK • Rp {selectedTotal.toLocaleString('id-ID')}
                  </span>
                  <button
                    type="button"
                    disabled={mixedVendorError}
                    onClick={() => {
                      setNomorRekap(`REKAP/${todayIso.slice(0, 7).replace('-', '')}/${String(batches.length + 1).padStart(3, '0')}`);
                      setShowCreateModal(true);
                    }}
                    title={mixedVendorError ? 'Pilih SPK dari satu bengkel yang sama untuk satu rekap tagihan' : 'Buat Rekap Tagihan Gabungan'}
                    className="cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed px-3.5 py-1.5 rounded-lg text-xs font-bold bg-purple-700 hover:bg-purple-800 text-white"
                  >
                    🧾 Ajukan Rekap Tagihan ({selectedEligibleIds.length})
                  </button>
                </div>
              )}
            </div>

            {mixedVendorError && (
              <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900">
                ⚠ Anda memilih SPK dari <strong>{selectedVendors.length} bengkel berbeda</strong>. Satu Rekap Tagihan hanya boleh berisi SPK dari 1 bengkel rekanan yang sama.
              </div>
            )}

            {eligibleSpks.length === 0 ? (
              <p className="p-4 text-xs text-gray-500 text-center">
                Belum ada SPK berstatus <strong>Arsip</strong> bernilai tagihan yang menunggu direkap.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 text-gray-600 border-b">
                    <tr>
                      <th className="p-2.5 text-center w-10">
                        <input
                          type="checkbox"
                          aria-label="Pilih semua SPK siap ditagih"
                          checked={eligibleSpks.length > 0 && selectedEligibleIds.length === eligibleSpks.length}
                          onChange={(e) => setSelectedEligibleIds(e.target.checked ? eligibleSpks.map((s) => s.id) : [])}
                          className="w-4 h-4 rounded border-gray-300 text-purple-600"
                        />
                      </th>
                      <th className="p-2.5">No. SPK</th>
                      <th className="p-2.5">Kendaraan</th>
                      {isAdmin && <th className="p-2.5">Bengkel</th>}
                      <th className="p-2.5">No. Nota</th>
                      <th className="p-2.5">Tgl Selesai</th>
                      <th className="p-2.5 text-right">Total Tagihan (Rp)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {eligibleSpks.map((s) => {
                      const checked = selectedEligibleIds.includes(s.id);
                      const grand = s.billing_summary?.grandTotal || 0;
                      return (
                        <tr key={s.id} className={checked ? 'bg-purple-50/40' : 'hover:bg-gray-50'}>
                          <td className="p-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) setSelectedEligibleIds((prev) => [...prev, s.id]);
                                else setSelectedEligibleIds((prev) => prev.filter((id) => id !== s.id));
                              }}
                              className="w-4 h-4 rounded border-gray-300 text-purple-600"
                            />
                          </td>
                          <td className="p-2.5 font-bold text-gray-900">{s.nomorSPK || '-'}</td>
                          <td className="p-2.5">
                            <span className="font-semibold text-gray-800">{s.vehicle?.nomor_polisi || '-'}</span>
                            {s.vehicle?.merek_type && <span className="text-gray-500 block text-[11px]">{s.vehicle.merek_type}</span>}
                          </td>
                          {isAdmin && <td className="p-2.5 text-gray-700">{s.vendor?.nama_bengkel || '-'}</td>}
                          <td className="p-2.5 font-mono text-gray-700">{s.nomor_nota || '—'}</td>
                          <td className="p-2.5 text-gray-600">{formatDateShortId(s.tanggalSelesaiBengkel)}</td>
                          <td className="p-2.5 text-right font-mono font-bold text-emerald-800">
                            Rp {grand.toLocaleString('id-ID')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Bagian 2: Daftar Rekap Tagihan & Status Pembayaran */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-gray-800">
                2. Riwayat Rekap Tagihan / Invoice ({visibleBatches.length})
              </h3>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {[
                  { key: '', label: `Semua (${batches.length})` },
                  { key: 'DIAJUKAN', label: 'Diajukan' },
                  { key: 'VERIFIKASI_KEUANGAN', label: 'Verifikasi' },
                  { key: 'LUNAS', label: 'Lunas' },
                  { key: 'DITOLAK', label: 'Dikembalikan' }
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setStatusFilter(opt.key)}
                    className={`cursor-pointer px-2.5 py-1 rounded-full border font-semibold ${
                      statusFilter === opt.key
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white hover:bg-gray-100 text-gray-700 border-gray-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleBatches.length === 0 ? (
              <div className="p-6 text-center text-xs sm:text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                Belum ada rekap tagihan untuk filter yang dipilih.
              </div>
            ) : (
              <div className="space-y-3">
                {visibleBatches.map((batch) => {
                  const meta = INVOICE_STATUS_META[batch.status] || INVOICE_STATUS_META.DIAJUKAN;
                  const isExpanded = expandedBatchId === batch.id;
                  return (
                    <div key={batch.id} className="border border-gray-200 rounded-xl bg-white overflow-hidden shadow-2xs">
                      <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm sm:text-base text-gray-900 font-mono">{batch.nomor_rekap}</span>
                            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${meta.badgeClass}`}>
                              {meta.label}
                            </span>
                            {batch.periode && (
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">
                                Periode {batch.periode}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-600">
                            Bengkel: <strong className="text-gray-800">{batch.vendor?.nama_bengkel || '-'}</strong> •{' '}
                            Diajukan: <strong>{formatDateShortId(batch.tanggal_pengajuan)}</strong> •{' '}
                            <strong>{batch.jumlah_spk} SPK</strong>
                          </p>
                          {batch.status === 'LUNAS' && (
                            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1 inline-block">
                              ✅ <strong>Ref Bayar/SP2D:</strong> <span className="font-mono">{batch.nomor_referensi_bayar}</span> •{' '}
                              <strong>Tgl Transfer:</strong> {formatDateShortId(batch.tanggal_bayar)}
                            </p>
                          )}
                          {batch.catatan_keuangan && (
                            <p className="text-xs text-gray-600">
                              <strong>Catatan Keuangan:</strong> {batch.catatan_keuangan}
                            </p>
                          )}
                          {batch.catatan_vendor && (
                            <p className="text-xs text-gray-500">
                              <strong>Catatan Bengkel:</strong> {batch.catatan_vendor}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col md:items-end gap-2 shrink-0">
                          <div className="text-left md:text-right">
                            <span className="text-[11px] text-gray-500 block">Total Tagihan Rekap</span>
                            <span className="text-base sm:text-lg font-extrabold font-mono text-gray-900">
                              Rp {Number(batch.total_tagihan || 0).toLocaleString('id-ID')}
                            </span>
                            <span className="block text-[11px] text-gray-500 font-mono">
                              Part Rp {Number(batch.subtotal_sparepart || 0).toLocaleString('id-ID')} + Jasa Rp {Number(batch.subtotal_jasa || 0).toLocaleString('id-ID')}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => setExpandedBatchId(isExpanded ? null : batch.id)}
                              className="cursor-pointer px-2.5 py-1 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300"
                            >
                              {isExpanded ? '▲ Tutup Rincian' : `▼ Rincian (${batch.spks?.length || 0} SPK)`}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportBatchCsv(batch)}
                              className="cursor-pointer px-2.5 py-1 rounded-lg text-xs font-semibold bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300"
                            >
                              📊 Export CSV
                            </button>
                            {batch.lampiran_url && (
                              <a
                                href={batch.lampiran_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200"
                              >
                                📄 Lampiran ↗
                              </a>
                            )}
                            {isAdmin && batch.status === 'DIAJUKAN' && (
                              <button
                                type="button"
                                onClick={() => openStatusModal(batch, 'VERIFIKASI_KEUANGAN')}
                                className="cursor-pointer px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white"
                              >
                                🔍 Verifikasi Keuangan
                              </button>
                            )}
                            {isAdmin && ['DIAJUKAN', 'VERIFIKASI_KEUANGAN'].includes(batch.status) && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openStatusModal(batch, 'LUNAS')}
                                  className="cursor-pointer px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                  ✅ Tandai Lunas
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openStatusModal(batch, 'DITOLAK')}
                                  className="cursor-pointer px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200"
                                >
                                  ↩ Kembalikan
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-gray-200 bg-gray-50/70 p-3 overflow-x-auto">
                          {(!batch.spks || batch.spks.length === 0) ? (
                            <p className="text-xs text-gray-500 italic">
                              {batch.status === 'DITOLAK'
                                ? 'Rekap ini telah dikembalikan — seluruh SPK sudah dilepas kembali ke daftar Siap Ditagih.'
                                : 'Tidak ada rincian SPK terlampir.'}
                            </p>
                          ) : (
                            <table className="w-full text-xs text-left bg-white rounded-lg border border-gray-200">
                              <thead className="bg-gray-100 text-gray-600 border-b">
                                <tr>
                                  <th className="p-2">No. SPK</th>
                                  <th className="p-2">No. Polisi</th>
                                  <th className="p-2">No. Nota</th>
                                  <th className="p-2 text-right">Sparepart</th>
                                  <th className="p-2 text-right">Jasa</th>
                                  <th className="p-2 text-right">Total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                {batch.spks.map((s) => (
                                  <tr key={s.id}>
                                    <td className="p-2 font-bold text-gray-900">{s.nomorSPK || '-'}</td>
                                    <td className="p-2 text-gray-700">{s.vehicle?.nomor_polisi || '-'}</td>
                                    <td className="p-2 font-mono text-gray-600">{s.nomor_nota || '—'}</td>
                                    <td className="p-2 text-right font-mono">{Number(s.billing_summary?.subtotalSparepart || 0).toLocaleString('id-ID')}</td>
                                    <td className="p-2 text-right font-mono">{Number(s.billing_summary?.subtotalJasa || 0).toLocaleString('id-ID')}</td>
                                    <td className="p-2 text-right font-mono font-bold text-gray-900">
                                      Rp {Number(s.billing_summary?.grandTotal || 0).toLocaleString('id-ID')}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal Buat Rekap Tagihan Baru */}
      <dialog
        ref={createDialogRef}
        aria-labelledby="create-batch-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!submittingBatch) setShowCreateModal(false);
        }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-lg shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {showCreateModal && (
          <form onSubmit={handleCreateBatch} className="p-5 sm:p-6 space-y-4">
            <div className="flex justify-between items-start gap-2 pb-3 border-b">
              <div>
                <h1 id="create-batch-title" className="text-lg font-bold text-purple-900">
                  🧾 Ajukan Rekap Tagihan / Invoice Gabungan
                </h1>
                <p className="text-xs text-gray-500 mt-0.5">
                  {selectedEligibleSpks.length} SPK Arsip terpilih • Total: <strong className="font-mono text-gray-900">Rp {selectedTotal.toLocaleString('id-ID')}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setShowCreateModal(false)} className="cursor-pointer text-gray-400 hover:text-gray-700 font-bold text-lg">✕</button>
            </div>

            <div>
              <label htmlFor="rekap-nomor" className="block text-xs font-semibold text-gray-700 mb-1">
                Nomor Rekap / Invoice Gabungan <span className="text-red-500">*</span>
              </label>
              <input
                id="rekap-nomor"
                type="text"
                required
                minLength={3}
                maxLength={100}
                value={nomorRekap}
                onChange={(e) => setNomorRekap(e.target.value)}
                placeholder="Contoh: INV/IBM/2026/12/001"
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="rekap-periode" className="block text-xs font-semibold text-gray-700 mb-1">Periode Tagihan</label>
                <input
                  id="rekap-periode"
                  type="month"
                  value={periode}
                  onChange={(e) => setPeriode(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label htmlFor="rekap-tgl" className="block text-xs font-semibold text-gray-700 mb-1">Tanggal Pengajuan *</label>
                <input
                  id="rekap-tgl"
                  type="date"
                  required
                  value={tanggalPengajuan}
                  onChange={(e) => setTanggalPengajuan(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="rekap-file" className="block text-xs font-semibold text-gray-700 mb-1">
                Lampiran Surat Pengantar / Rekap Invoice PDF/Gambar (Opsional, maks 10 MB)
              </label>
              <input
                id="rekap-file"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                disabled={uploadingFile}
                onChange={(e) => handleUploadLampiran(e.target.files?.[0])}
                className="w-full text-xs text-gray-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-purple-50 file:text-purple-700 hover:file:bg-purple-100"
              />
              {uploadingFile && <p className="text-[11px] text-blue-600 mt-1 animate-pulse">Mengunggah lampiran...</p>}
              {lampiranUrl && <p className="text-[11px] text-emerald-700 mt-1 font-semibold">✓ Lampiran terunggah siap disimpan</p>}
            </div>

            <div>
              <label htmlFor="rekap-catatan" className="block text-xs font-semibold text-gray-700 mb-1">Catatan Bengkel (Opsional)</label>
              <textarea
                id="rekap-catatan"
                rows={2}
                maxLength={1000}
                value={catatanVendor}
                onChange={(e) => setCatatanVendor(e.target.value)}
                placeholder="Contoh: Rekap penagihan bulan Desember 2026 — mohon diproses pencairan ke rekening PT IBM."
                className="w-full p-2 border border-gray-300 rounded-lg text-sm"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
              <button type="button" disabled={submittingBatch} onClick={() => setShowCreateModal(false)} className="cursor-pointer px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700">
                Batal
              </button>
              <button type="submit" disabled={submittingBatch || uploadingFile || mixedVendorError} className="cursor-pointer disabled:opacity-50 px-5 py-2 text-sm rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-semibold">
                {submittingBatch ? 'Mengajukan...' : 'Ajukan Rekap Tagihan'}
              </button>
            </div>
          </form>
        )}
      </dialog>

      {/* Modal Update Status Pembayaran (Khusus ADMIN) */}
      <dialog
        ref={statusDialogRef}
        aria-labelledby="status-batch-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!updatingStatus) setStatusModal({ batch: null, targetStatus: '' });
        }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-md shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {statusModal.batch && (
          <form onSubmit={handleUpdateStatus} className="p-5 sm:p-6 space-y-4">
            <div className="flex justify-between items-start gap-2 pb-3 border-b">
              <div>
                <h1 id="status-batch-title" className="text-lg font-bold text-gray-900">
                  {statusModal.targetStatus === 'LUNAS'
                    ? '✅ Tandai Rekap Lunas / Dibayar'
                    : statusModal.targetStatus === 'DITOLAK'
                    ? '↩ Kembalikan Rekap Tagihan'
                    : '🔍 Verifikasi Keuangan'}
                </h1>
                <p className="text-xs text-gray-500 mt-0.5">
                  Rekap: <strong className="font-mono text-gray-800">{statusModal.batch.nomor_rekap}</strong> •{' '}
                  Rp {Number(statusModal.batch.total_tagihan || 0).toLocaleString('id-ID')}
                </p>
              </div>
              <button type="button" onClick={() => setStatusModal({ batch: null, targetStatus: '' })} className="cursor-pointer text-gray-400 hover:text-gray-700 font-bold text-lg">✕</button>
            </div>

            {statusModal.targetStatus === 'LUNAS' && (
              <>
                <div>
                  <label htmlFor="ref-bayar" className="block text-xs font-semibold text-gray-700 mb-1">
                    Nomor Referensi Bayar / SP2D / Bukti Transfer <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="ref-bayar"
                    type="text"
                    required
                    minLength={3}
                    maxLength={120}
                    value={nomorRefBayar}
                    onChange={(e) => setNomorRefBayar(e.target.value)}
                    placeholder="Contoh: SP2D-UH-2026-12089 / TRF-BNI-88219"
                    className="w-full p-2.5 border border-gray-300 rounded-lg text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="tgl-bayar" className="block text-xs font-semibold text-gray-700 mb-1">
                    Tanggal Transfer / Pembayaran <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="tgl-bayar"
                    type="date"
                    required
                    value={tanggalBayar}
                    onChange={(e) => setTanggalBayar(e.target.value)}
                    className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="catatan-keu" className="block text-xs font-semibold text-gray-700 mb-1">
                {statusModal.targetStatus === 'DITOLAK'
                  ? 'Alasan Pengembalian / Revisi *'
                  : 'Catatan Verifikasi / Keuangan (Opsional)'}
              </label>
              <textarea
                id="catatan-keu"
                rows={3}
                required={statusModal.targetStatus === 'DITOLAK'}
                minLength={statusModal.targetStatus === 'DITOLAK' ? 3 : 0}
                maxLength={1000}
                value={catatanKeuangan}
                onChange={(e) => setCatatanKeuangan(e.target.value)}
                placeholder={
                  statusModal.targetStatus === 'DITOLAK'
                    ? 'Jelaskan dokumen/nominal yang perlu diperbaiki bengkel...'
                    : 'Contoh: Berkas lengkap, masuk antrean pencairan Bagian Keuangan.'
                }
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
              <button type="button" disabled={updatingStatus} onClick={() => setStatusModal({ batch: null, targetStatus: '' })} className="cursor-pointer px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700">
                Batal
              </button>
              <button
                type="submit"
                disabled={updatingStatus}
                className={`cursor-pointer disabled:opacity-50 px-5 py-2 text-sm rounded-lg text-white font-semibold ${
                  statusModal.targetStatus === 'DITOLAK'
                    ? 'bg-red-600 hover:bg-red-700'
                    : statusModal.targetStatus === 'LUNAS'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {updatingStatus ? 'Menyimpan...' : 'Simpan Status'}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
};

export default InvoiceBatchPanel;
