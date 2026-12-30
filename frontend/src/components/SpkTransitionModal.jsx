import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';
import { buildEditableTabelPekerjaan, parseSpkJsonArray } from '../utils/tabelPekerjaan';
import {
  ALL_SPK_STATUS_OPTIONS as ALL_STATUS_OPTIONS,
  STATUS_REQUIRES_VENDOR,
  SEQUENTIAL_TRANSITIONS as SEQUENTIAL_NEXT,
  formatSpkStatus
} from '../constants/spkStatuses';

const MAX_EVIDENCE_BYTES = 4 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_NOTA_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

const getLocalTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const isPdfUrl = (url) => Boolean(url && /\.pdf(\?|$)/i.test(url));

const extractInitialCost = (rincianBiaya) => {
  const items = parseSpkJsonArray(rincianBiaya).filter((item) => item && typeof item === 'object');
  if (items.length === 0) return { total: '', keterangan: '' };
  const total = items.reduce((sum, item) => sum + (Number(item.biaya) || 0), 0);
  const firstDesc = items.find((item) => typeof item.keterangan === 'string' && item.keterangan.trim())?.keterangan || '';
  return {
    total: total > 0 ? String(total) : '',
    keterangan: firstDesc
  };
};

/** Native <dialog> modal handling standard role transitions as well as Admin Full Status Override. */
const SpkTransitionModal = ({ spk, targetStatus, adminFullMode = false, vendors = [], onClose, onSuccess }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isFullControl = isAdmin && adminFullMode;
  const dialogRef = useRef(null);

  const initialCost = extractInitialCost(spk?.rincian_biaya);
  const todayLocal = getLocalTodayISO();

  const [selectedStatus, setSelectedStatus] = useState(targetStatus || spk?.status || 'PENGAJUAN');
  const [vendorId, setVendorId] = useState(spk?.vendorId || '');
  const [tanggalPersetujuan, setTanggalPersetujuan] = useState(spk?.tanggalPersetujuan || todayLocal);
  const [alasanPenolakan, setAlasanPenolakan] = useState(spk?.alasan_penolakan || '');
  const [catatanAdmin, setCatatanAdmin] = useState('');
  const [tanggalMasukBengkel, setTanggalMasukBengkel] = useState(spk?.tanggalMasukBengkel || todayLocal);
  const [masaGaransi, setMasaGaransi] = useState(spk?.masaGaransi || '');
  const [fotoHasil, setFotoHasil] = useState(spk?.foto_hasil_perbaikan || '');
  const [notaUrl, setNotaUrl] = useState(spk?.nota_url || '');
  const [totalBiaya, setTotalBiaya] = useState(initialCost.total);
  const [keteranganBiaya, setKeteranganBiaya] = useState(initialCost.keterangan);
  const [konfirmasiSerahTerima, setKonfirmasiSerahTerima] = useState(false);
  const [pekerjaanRows, setPekerjaanRows] = useState(() => buildEditableTabelPekerjaan(spk));
  const [editPekerjaanOpen, setEditPekerjaanOpen] = useState(false);

  const [uploadingField, setUploadingField] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [nextNumberPreview, setNextNumberPreview] = useState(null);
  const [loadingNextNumber, setLoadingNextNumber] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (spk && targetStatus && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [spk, targetStatus]);

  const effectiveTarget = isFullControl ? selectedStatus : targetStatus;
  const isNonLinear = Boolean(spk) && isFullControl && (
    spk.status === 'ARSIP' ||
    !SEQUENTIAL_NEXT.has(`${spk.status}->${effectiveTarget}`)
  );
  const needsVendorSelection =
    effectiveTarget === 'SPK_TERBIT' ||
    (isFullControl && STATUS_REQUIRES_VENDOR.has(effectiveTarget));

  useEffect(() => {
    if (!isAdmin || !spk || spk.nomorSPK || !needsVendorSelection) {
      return undefined;
    }
    let active = true;
    const loadNextNumber = async () => {
      setLoadingNextNumber(true);
      try {
        const params = spk.tanggalLaporan
          ? `?tanggalLaporan=${encodeURIComponent(spk.tanggalLaporan)}`
          : '';
        const { data } = await axios.get(`${API}/spk/next-number${params}`);
        if (active && data?.nomorSPK) {
          setNextNumberPreview(data);
        }
      } catch {
        if (active) setNextNumberPreview(null);
      } finally {
        if (active) setLoadingNextNumber(false);
      }
    };
    loadNextNumber();
    return () => {
      active = false;
    };
  }, [isAdmin, spk, needsVendorSelection]);

  if (!spk || !targetStatus) return null;

  const uploadEvidence = async (event, type, setter) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');

    const allowed = type === 'nota' ? ALLOWED_NOTA_MIME : ALLOWED_IMAGE_MIME;
    if (!allowed.includes(file.type)) {
      setError(
        type === 'nota'
          ? 'Format dokumen nota harus JPG, PNG, WEBP, atau PDF.'
          : 'Format foto hasil perbaikan harus JPG, PNG, atau WEBP.'
      );
      event.target.value = '';
      return;
    }
    if (file.size > MAX_EVIDENCE_BYTES) {
      setError('Ukuran file bukti maksimal 4 MB.');
      event.target.value = '';
      return;
    }

    setUploadingField(type);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const { data } = await axios.post(`${API}/spk/upload-evidence?type=${type}`, formData);
      setter(data.url);
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.message || 'Gagal mengunggah file bukti.');
    } finally {
      setUploadingField('');
      event.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || uploadingField) return;
    if (effectiveTarget === spk.status) {
      setError(`Status SPK sudah berada pada ${formatSpkStatus(spk.status)}. Pilih status tujuan yang berbeda.`);
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        targetStatus: effectiveTarget,
        ...(isFullControl ? { adminOverride: true } : {})
      };

      if (needsVendorSelection) {
        if (vendorId) payload.vendorId = vendorId;
        if (tanggalPersetujuan) payload.tanggalPersetujuan = tanggalPersetujuan;
      }

      if (effectiveTarget === 'DITOLAK') {
        payload.alasan_penolakan = alasanPenolakan;
      } else if (effectiveTarget === 'DALAM_PERBAIKAN') {
        payload.tanggalMasukBengkel = tanggalMasukBengkel;
      } else if (effectiveTarget === 'SELESAI') {
        if (fotoHasil && fotoHasil.trim()) payload.foto_hasil_perbaikan = fotoHasil.trim();
        if (notaUrl && notaUrl.trim()) payload.nota_url = notaUrl.trim();
        payload.masaGaransi = masaGaransi.trim();
        if (totalBiaya !== '') {
          const parsedTotal = Number(totalBiaya);
          if (!Number.isFinite(parsedTotal) || parsedTotal < 0) {
            setError('Total biaya perbaikan harus berupa angka >= 0.');
            setSubmitting(false);
            return;
          }
          payload.rincian_biaya = [{ keterangan: keteranganBiaya.trim() || 'Total Perbaikan', biaya: parsedTotal }];
        }
        if (editPekerjaanOpen) {
          payload.tabelPekerjaan = pekerjaanRows;
        }
      } else if (effectiveTarget === 'ARSIP') {
        payload.konfirmasi_serah_terima = isFullControl ? true : konfirmasiSerahTerima;
      }

      if (isAdmin && catatanAdmin.trim()) {
        payload.catatan_admin = catatanAdmin.trim();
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
    <dialog
      ref={dialogRef}
      aria-labelledby="spk-transition-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!submitting && !uploadingField) onClose?.();
      }}
      className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-lg shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
    >
      <div className="p-5 sm:p-6">
        <div className="flex justify-between items-start gap-2 pb-3 border-b mb-4">
          <h1 id="spk-transition-modal-title" className="text-lg font-bold text-gray-800">
            {isFullControl ? (
              <>Kelola Status SPK (Full Control)</>
            ) : (
              <>Ubah Status SPK → <span className="text-blue-700">{formatSpkStatus(effectiveTarget)}</span></>
            )}
          </h1>
          <button
            type="button"
            disabled={submitting || Boolean(uploadingField)}
            onClick={onClose}
            aria-label="Tutup modal ubah status"
            className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <p className="text-xs text-gray-500 mb-4 leading-relaxed">
          No. SPK: <strong className="text-gray-800">{spk.nomorSPK || 'Menunggu Terbit'}</strong> • Kendaraan:{' '}
          <strong className="text-gray-800">{spk.vehicle?.nomor_polisi || '-'}</strong> • Status saat ini:{' '}
          <strong className="text-gray-800">{formatSpkStatus(spk.status)}</strong>
        </p>

        {isFullControl ? (
          <div className="bg-slate-50 border-l-4 border-slate-700 text-slate-800 p-3 rounded text-xs mb-4 leading-relaxed">
            <strong>Mode Admin Full Status Control:</strong> Admin dapat mengubah ke status mana pun (maju, loncat tahap, revisi mundur, atau buka kembali arsip/ditolak). Semua perubahan dicatat ke Audit Log dan tersinkron real-time.
          </div>
        ) : (
          isAdmin && ['DALAM_PERBAIKAN', 'SELESAI'].includes(effectiveTarget) && (
            <div className="bg-blue-50 border-l-4 border-blue-600 text-blue-800 p-3 rounded text-xs mb-4 leading-relaxed">
              <strong>Mode Admin Operational Override:</strong> Anda mengelola status perbaikan mewakili bengkel rekanan. Aktivitas ini dicatat ke Audit Log.
            </div>
          )
        )}

        {error && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isFullControl && (
            <div>
              <label htmlFor="transition-target-status" className="block text-xs font-semibold text-gray-700 mb-1">
                Pilih Target Status SPK *
              </label>
              <select
                id="transition-target-status"
                autoFocus
                required
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setError('');
                }}
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm font-medium bg-white"
              >
                {ALL_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          )}

          {needsVendorSelection && (
            <>
              <div>
                <label htmlFor="transition-vendor-id" className="block text-xs font-semibold text-gray-700 mb-1">
                  Bengkel Rekanan {(!spk.vendorId || effectiveTarget === 'SPK_TERBIT') ? '*' : '(Opsional ubah bengkel)'}
                </label>
                <select
                  id="transition-vendor-id"
                  autoFocus={!isFullControl}
                  required={!spk.vendorId || effectiveTarget === 'SPK_TERBIT'}
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="">-- Pilih Bengkel --</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>{v.nama_bengkel}</option>
                  ))}
                </select>
              </div>
              {(!spk.nomorSPK || effectiveTarget === 'SPK_TERBIT') && (
                <div>
                  <label htmlFor="transition-tgl-setuju" className="block text-xs font-semibold text-gray-700 mb-1">
                    Tanggal Persetujuan *
                  </label>
                  <input
                    id="transition-tgl-setuju"
                    type="date"
                    required
                    value={tanggalPersetujuan}
                    onChange={(e) => setTanggalPersetujuan(e.target.value)}
                    className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              )}
              {!spk.nomorSPK && (
                <div className="text-xs text-blue-900 bg-blue-50 border border-blue-200 p-3 rounded-lg space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">Estimasi Nomor SPK Resmi:</span>
                    {loadingNextNumber ? (
                      <span className="text-blue-600 animate-pulse">Menghitung...</span>
                    ) : nextNumberPreview?.nomorSPK ? (
                      <span className="font-mono font-bold text-sm text-blue-800 bg-white border border-blue-200 px-2 py-0.5 rounded">
                        {nextNumberPreview.nomorSPK}
                      </span>
                    ) : (
                      <span className="text-blue-700 italic">Otomatis dari server</span>
                    )}
                  </div>
                  <p className="text-[11px] text-blue-700 leading-relaxed">
                    Dihitung otomatis berdasarkan <strong>Tanggal Laporan ({spk.tanggalLaporan || '-'})</strong>
                    {nextNumberPreview?.tahun ? ` → Tahun Anggaran ${nextNumberPreview.tahun}` : ''}
                    {nextNumberPreview?.config
                      ? ` • Auto-Reset Tahunan: ${nextNumberPreview.config.autoResetTahunan ? 'Aktif' : 'Nonaktif'}`
                      : ''}.
                  </p>
                </div>
              )}
            </>
          )}

          {effectiveTarget === 'DITOLAK' && (
            <div>
              <label htmlFor="transition-alasan-tolak" className="block text-xs font-semibold text-gray-700 mb-1">
                Alasan Penolakan *
              </label>
              <textarea
                id="transition-alasan-tolak"
                autoFocus={!isFullControl}
                required
                rows={3}
                maxLength={1000}
                value={alasanPenolakan}
                onChange={(e) => setAlasanPenolakan(e.target.value)}
                placeholder="Jelaskan alasan pengajuan ditolak..."
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>
          )}

          {effectiveTarget === 'DALAM_PERBAIKAN' && (
            <div>
              <label htmlFor="transition-tgl-masuk" className="block text-xs font-semibold text-gray-700 mb-1">
                Tanggal Kendaraan Masuk Bengkel *
              </label>
              <input
                id="transition-tgl-masuk"
                autoFocus={!isFullControl}
                type="date"
                required
                value={tanggalMasukBengkel}
                onChange={(e) => setTanggalMasukBengkel(e.target.value)}
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
              <p className="text-[11px] text-gray-500 mt-1">
                Tanggal ini akan otomatis tercetak pada Lembar 5 (Tanda Terima Pekerjaan).
              </p>
            </div>
          )}

          {effectiveTarget === 'SELESAI' && (
            <>
              <div>
                <label htmlFor="transition-foto-hasil" className="block text-xs font-semibold text-gray-700 mb-1">
                  Foto Hasil Perbaikan (JPG/PNG/WEBP, maks 4 MB) <span className="font-normal text-gray-500">(Opsional)</span>
                </label>
                <input
                  id="transition-foto-hasil"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={Boolean(uploadingField) || submitting}
                  onChange={(e) => uploadEvidence(e, 'hasil_perbaikan', setFotoHasil)}
                  className="block w-full text-xs text-gray-600 file:cursor-pointer file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                />
                {uploadingField === 'hasil_perbaikan' && <p className="text-xs text-blue-600 mt-1 animate-pulse">Mengunggah foto ke cloud...</p>}
                {fotoHasil && (
                  <div className="mt-2 flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-lg p-2">
                    <img src={fotoHasil} alt="Pratinjau foto hasil perbaikan" className="w-14 h-14 object-cover rounded border border-gray-300 shrink-0" />
                    <div className="min-w-0 flex-1 text-xs space-y-1">
                      <p className="font-semibold text-emerald-700">✓ Foto tersimpan di cloud</p>
                      <div className="flex flex-wrap gap-3">
                        <a href={fotoHasil} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline font-medium">
                          Buka Penuh ↗
                        </a>
                        <button type="button" onClick={() => setFotoHasil('')} className="cursor-pointer text-red-600 hover:underline font-medium">
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="transition-nota-file" className="block text-xs font-semibold text-gray-700 mb-1">
                  Dokumen / Foto Nota Perbaikan (JPG/PNG/WEBP/PDF, maks 4 MB){' '}
                  <span className="font-normal text-gray-500">
                    {isAdmin ? '(Opsional jika ada Total Biaya atau Catatan Admin)' : '(Wajib jika Total Biaya kosong)'}
                  </span>
                </label>
                <input
                  id="transition-nota-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  disabled={Boolean(uploadingField) || submitting}
                  onChange={(e) => uploadEvidence(e, 'nota', setNotaUrl)}
                  className="block w-full text-xs text-gray-600 file:cursor-pointer file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                />
                {uploadingField === 'nota' && <p className="text-xs text-blue-600 mt-1 animate-pulse">Mengunggah dokumen nota ke cloud...</p>}
                {notaUrl && (
                  <div className="mt-2 flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-lg p-2">
                    {isPdfUrl(notaUrl) ? (
                      <div className="w-14 h-14 rounded border border-gray-300 bg-white flex items-center justify-center text-xl shrink-0" aria-hidden="true">
                        📄
                      </div>
                    ) : (
                      <img src={notaUrl} alt="Pratinjau dokumen nota perbaikan" className="w-14 h-14 object-cover rounded border border-gray-300 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1 text-xs space-y-1">
                      <p className="font-semibold text-emerald-700">✓ Dokumen nota tersimpan di cloud</p>
                      <div className="flex flex-wrap gap-3">
                        <a href={notaUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline font-medium">
                          Buka Nota ↗
                        </a>
                        <button type="button" onClick={() => setNotaUrl('')} className="cursor-pointer text-red-600 hover:underline font-medium">
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="transition-total-biaya" className="block text-xs font-semibold text-gray-700 mb-1">
                    Total Biaya (Rp)
                  </label>
                  <input
                    id="transition-total-biaya"
                    type="number"
                    min="0"
                    value={totalBiaya}
                    onChange={(e) => setTotalBiaya(e.target.value)}
                    placeholder="Contoh: 500000"
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="transition-masa-garansi" className="block text-xs font-semibold text-gray-700 mb-1">
                    Masa Garansi
                  </label>
                  <input
                    id="transition-masa-garansi"
                    type="text"
                    maxLength={100}
                    value={masaGaransi}
                    onChange={(e) => setMasaGaransi(e.target.value)}
                    placeholder="Contoh: 3 Bulan"
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="transition-ket-biaya" className="block text-xs font-semibold text-gray-700 mb-1">
                  Ringkasan Pekerjaan / Biaya
                </label>
                <input
                  id="transition-ket-biaya"
                  type="text"
                  maxLength={250}
                  value={keteranganBiaya}
                  onChange={(e) => setKeteranganBiaya(e.target.value)}
                  placeholder="Contoh: Penggantian oli dan kampas rem"
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                />
                {!isAdmin && (
                  <p className="text-[11px] text-gray-500 mt-1">
                    Tips: Mengisi Total Biaya (Rp) tetap valid menyelesaikan SPK meskipun nota belum diunggah.
                  </p>
                )}
              </div>

              <div className="border border-gray-200 rounded-lg p-3 bg-gray-50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-gray-700">
                    Tabel Pekerjaan Realisasi — Lembar 5 ({pekerjaanRows.length} item)
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditPekerjaanOpen((prev) => !prev)}
                    className="cursor-pointer text-xs font-semibold text-blue-700 hover:underline"
                  >
                    {editPekerjaanOpen ? 'Tutup Editor' : '✏️ Sesuaikan Daftar Pekerjaan'}
                  </button>
                </div>
                {editPekerjaanOpen && (
                  <div className="mt-3 space-y-2">
                    {pekerjaanRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                        <input
                          type="text"
                          maxLength={250}
                          aria-label={`Jenis pekerjaan baris ${idx + 1}`}
                          value={row.jenisPekerjaan}
                          onChange={(e) => setPekerjaanRows((prev) => prev.map((r, i) => (i === idx ? { ...r, jenisPekerjaan: e.target.value } : r)))}
                          placeholder="Jenis Pekerjaan *"
                          className="col-span-6 p-1.5 border border-gray-300 rounded text-xs bg-white"
                        />
                        <input
                          type="text"
                          maxLength={50}
                          aria-label={`Satuan baris ${idx + 1}`}
                          value={row.satuan}
                          onChange={(e) => setPekerjaanRows((prev) => prev.map((r, i) => (i === idx ? { ...r, satuan: e.target.value } : r)))}
                          placeholder="Satuan"
                          className="col-span-3 p-1.5 border border-gray-300 rounded text-xs bg-white"
                        />
                        <input
                          type="text"
                          maxLength={30}
                          aria-label={`Kuantitas baris ${idx + 1}`}
                          value={row.kuantitas}
                          onChange={(e) => setPekerjaanRows((prev) => prev.map((r, i) => (i === idx ? { ...r, kuantitas: e.target.value } : r)))}
                          placeholder="Qty"
                          className="col-span-2 p-1.5 border border-gray-300 rounded text-xs bg-white text-center"
                        />
                        <button
                          type="button"
                          onClick={() => pekerjaanRows.length > 1 && setPekerjaanRows((prev) => prev.filter((_, i) => i !== idx))}
                          disabled={pekerjaanRows.length <= 1}
                          className="cursor-pointer col-span-1 text-red-500 text-xs font-bold disabled:opacity-30"
                          title="Hapus baris"
                          aria-label={`Hapus baris pekerjaan ${idx + 1}`}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                    {pekerjaanRows.length < 30 && (
                      <button
                        type="button"
                        onClick={() => setPekerjaanRows((prev) => [...prev, { jenisPekerjaan: '', satuan: '', kuantitas: '' }])}
                        className="cursor-pointer text-xs text-blue-600 font-semibold hover:underline"
                      >
                        + Tambah Pekerjaan
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {effectiveTarget === 'ARSIP' && !isFullControl && (
            <label className="flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900 cursor-pointer">
              <input
                type="checkbox"
                checked={konfirmasiSerahTerima}
                onChange={(e) => setKonfirmasiSerahTerima(e.target.checked)}
                className="mt-1 w-4 h-4"
              />
              <span>
                Saya mengonfirmasi bahwa kendaraan telah diserahterimakan ke sopir/pengguna dan data SPK ini siap dikunci permanen sebagai <strong>Arsip</strong>.
              </span>
            </label>
          )}

          {isAdmin && (isFullControl || ['DALAM_PERBAIKAN', 'SELESAI'].includes(effectiveTarget)) && (
            <div>
              <label htmlFor="transition-catatan-admin" className="block text-xs font-semibold text-gray-700 mb-1">
                {isNonLinear && effectiveTarget !== 'DITOLAK'
                  ? 'Catatan / Alasan Override Admin *'
                  : effectiveTarget === 'SELESAI'
                  ? 'Catatan Penyelesaian Admin (Wajib jika nota dan total biaya belum diisi)'
                  : 'Catatan Admin (Opsional)'}
              </label>
              <input
                id="transition-catatan-admin"
                type="text"
                maxLength={500}
                required={Boolean(isNonLinear && effectiveTarget !== 'DITOLAK')}
                value={catatanAdmin}
                onChange={(e) => setCatatanAdmin(e.target.value)}
                placeholder={
                  isNonLinear
                    ? 'Contoh: Koreksi status atau penyesuaian alur administrasi'
                    : 'Contoh: Dikonfirmasi / diterima bagian RT'
                }
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
            <button
              type="button"
              disabled={submitting || Boolean(uploadingField)}
              onClick={onClose}
              className="cursor-pointer disabled:opacity-50 w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || Boolean(uploadingField) || effectiveTarget === spk.status}
              className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2.5 sm:py-2 text-sm rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold disabled:opacity-60"
            >
              {submitting ? 'Memproses...' : 'Simpan Status'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
};

export default SpkTransitionModal;
