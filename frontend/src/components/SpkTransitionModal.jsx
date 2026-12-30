import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { API, useAuth } from '../context/AuthContext';
import {
  buildEditableTabelPekerjaan,
  computeFrontendBillingSummary,
  computeLeadTimeDays,
  computeWarrantyPreview,
  extractSpkBillingTotals,
  formatLeadTimeLabel,
  parseSpkJsonArray,
  parseWarrantyFromSpk,
  requiresManualJasaReason,
  resolveVendorRate
} from '../utils/tabelPekerjaan';
import ItemsBillingEditor from './ItemsBillingEditor';
import {
  ALL_SPK_STATUS_OPTIONS as ALL_STATUS_OPTIONS,
  STATUS_REQUIRES_VENDOR,
  SEQUENTIAL_TRANSITIONS as SEQUENTIAL_NEXT,
  formatSpkStatus
} from '../constants/spkStatuses';
import { parseChangeOrders } from '../constants/repairStages';

const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const MAX_NOTA_BYTES = 10 * 1024 * 1024;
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

/** Native <dialog> modal handling standard role transitions as well as Admin Full Status Override. */
const SpkTransitionModal = ({ spk, targetStatus, adminFullMode = false, vendors = [], onClose, onSuccess }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isFullControl = isAdmin && adminFullMode;
  const dialogRef = useRef(null);

  const todayLocal = getLocalTodayISO();
  const initialBilling = extractSpkBillingTotals(spk);
  const initialWarranty = parseWarrantyFromSpk(spk);

  const [selectedStatus, setSelectedStatus] = useState(targetStatus || spk?.status || 'PENGAJUAN');
  const [vendorId, setVendorId] = useState(spk?.vendorId || '');
  const [tanggalPersetujuan, setTanggalPersetujuan] = useState(spk?.tanggalPersetujuan || todayLocal);
  const [alasanPenolakan, setAlasanPenolakan] = useState(spk?.alasan_penolakan || '');
  const [catatanAdmin, setCatatanAdmin] = useState('');
  const [tanggalMasukBengkel, setTanggalMasukBengkel] = useState(spk?.tanggalMasukBengkel || todayLocal);
  const [tanggalSelesaiBengkel, setTanggalSelesaiBengkel] = useState(
    spk?.tanggalSelesaiBengkel || (spk?.tanggalMasukBengkel && spk.tanggalMasukBengkel > todayLocal ? spk.tanggalMasukBengkel : todayLocal)
  );
  const [isRekapHistoris, setIsRekapHistoris] = useState(Boolean(spk?.is_rekap_historis));
  const [garansiSatuan, setGaransiSatuan] = useState(initialWarranty.satuan || '');
  const [garansiNilai, setGaransiNilai] = useState(initialWarranty.nilai || '');
  const [fotoHasil, setFotoHasil] = useState(spk?.foto_hasil_perbaikan || '');
  const [notaUrl, setNotaUrl] = useState(spk?.nota_url || '');
  const [nomorNota, setNomorNota] = useState(spk?.nomor_nota || '');
  const [tanggalNota, setTanggalNota] = useState(spk?.tanggal_nota || '');
  const [keteranganBiaya, setKeteranganBiaya] = useState(initialBilling.ringkasan || '');
  const garansiSelectRef = useRef(null);
  const [konfirmasiSerahTerima, setKonfirmasiSerahTerima] = useState(false);

  const activeVendorObj = vendors.find((v) => String(v.id) === String(vendorId)) || spk?.vendor;
  const tarifJasaPersen = resolveVendorRate(activeVendorObj);

  const [pekerjaanRows, setPekerjaanRows] = useState(() => buildEditableTabelPekerjaan(spk, {
    defaultTanggalBeli: spk?.tanggalMasukBengkel || '',
    tarifJasaPersen
  }));

  const [uploadingField, setUploadingField] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [duplicateInfo, setDuplicateInfo] = useState(null);
  const [confirmDuplicateNota, setConfirmDuplicateNota] = useState(false);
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

  const billingSummary = computeFrontendBillingSummary(pekerjaanRows, tarifJasaPersen);
  const effectiveMasukDate = spk.tanggalMasukBengkel || tanggalMasukBengkel;
  const leadTimeDays = computeLeadTimeDays(effectiveMasukDate, tanggalSelesaiBengkel);
  const warrantyPreview = computeWarrantyPreview(garansiNilai, garansiSatuan, tanggalSelesaiBengkel);
  const hasNotaForArchive = Boolean((notaUrl && notaUrl.trim()) || (spk.nota_url && spk.nota_url.trim()));
  const archiveWithoutNota = effectiveTarget === 'ARSIP' && !hasNotaForArchive;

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
    const maxBytes = type === 'nota' ? MAX_NOTA_BYTES : MAX_PHOTO_BYTES;
    if (file.size > maxBytes) {
      setError(type === 'nota' ? 'Ukuran dokumen nota maksimal 10 MB.' : 'Ukuran foto hasil perbaikan maksimal 4 MB.');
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

    if (effectiveTarget === 'SELESAI') {
      if (!tanggalSelesaiBengkel) {
        setError('Tanggal Selesai Perbaikan wajib diisi.');
        return;
      }
      if (effectiveMasukDate && tanggalSelesaiBengkel < effectiveMasukDate) {
        setError(`Tanggal Selesai Perbaikan (${tanggalSelesaiBengkel}) tidak boleh lebih awal dari Tanggal Masuk Bengkel (${effectiveMasukDate}).`);
        return;
      }
      if (!garansiSatuan) {
        setError('Masa Garansi wajib dipilih (pilih Tanpa Garansi atau durasi Hari / Bulan / Tahun).');
        garansiSelectRef.current?.focus();
        return;
      }
      if (garansiSatuan !== 'TANPA_GARANSI') {
        const gNum = Number(garansiNilai);
        if (!Number.isInteger(gNum) || gNum < 1) {
          setError('Masukkan angka masa garansi yang valid (minimal 1), atau pilih Tanpa Garansi.');
          return;
        }
      }
      const nonBlankRows = pekerjaanRows.filter((r) => (
        String(r.jenisPekerjaan || '').trim() ||
        String(r.satuan || '').trim() ||
        String(r.kuantitas || '').trim() ||
        String(r.biayaSparepart || '').trim() ||
        String(r.jasaService || '').trim()
      ));
      if (nonBlankRows.length === 0) {
        setError('Tabel Pekerjaan wajib berisi minimal 1 Keterangan / Item Pekerjaan. Ketik nama pekerjaan atau klik "↺ Muat dari Laporan Sopir".');
        return;
      }
      for (let i = 0; i < nonBlankRows.length; i++) {
        const row = nonBlankRows[i];
        if (!String(row.jenisPekerjaan || '').trim()) {
          setError(`Baris ${i + 1}: Keterangan / Item Pekerjaan wajib diisi.`);
          return;
        }
        const needsReason = requiresManualJasaReason({
          biayaSparepart: row.biayaSparepart,
          jasaService: row.jasaService,
          tarifJasaPersen,
          jasaManual: row.jasaManual
        });
        if (needsReason && String(row.catatanJasaManual || '').trim().length < 3) {
          setError(`Baris ${i + 1} (${row.jenisPekerjaan}): Alasan Jasa Manual wajib diisi (minimal 3 karakter) karena tarif jasa menyimpang signifikan dari tarif standar ${tarifJasaPersen}%.`);
          return;
        }
      }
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
        payload.tanggalMasukBengkel = effectiveMasukDate;
        payload.tanggalSelesaiBengkel = tanggalSelesaiBengkel;
        payload.is_rekap_historis = Boolean(isRekapHistoris);
        if (fotoHasil && fotoHasil.trim()) payload.foto_hasil_perbaikan = fotoHasil.trim();
        if (notaUrl && notaUrl.trim()) payload.nota_url = notaUrl.trim();
        if (nomorNota.trim()) payload.nomor_nota = nomorNota.trim();
        if ((notaUrl && notaUrl.trim()) || nomorNota.trim()) {
          if (tanggalNota) payload.tanggal_nota = tanggalNota;
        } else {
          payload.tanggal_nota = null;
        }
        if (isAdmin && confirmDuplicateNota) payload.confirmDuplicateNota = true;
        if (garansiSatuan) {
          payload.garansiSatuan = garansiSatuan;
          if (garansiSatuan !== 'TANPA_GARANSI') payload.garansiNilai = Number(garansiNilai);
        }
        payload.ringkasan_biaya = keteranganBiaya.trim();
        payload.tabelPekerjaan = pekerjaanRows
          .filter((r) => (
            String(r.jenisPekerjaan || '').trim() ||
            String(r.satuan || '').trim() ||
            String(r.kuantitas || '').trim() ||
            String(r.biayaSparepart || '').trim() ||
            String(r.jasaService || '').trim()
          ))
          .map((r) => ({
            tanggalBeli: r.tanggalBeli || undefined,
            jenisPekerjaan: r.jenisPekerjaan,
            satuan: r.satuan,
            kuantitas: r.kuantitas,
            biayaSparepart: r.biayaSparepart === '' ? 0 : Number(r.biayaSparepart),
            jasaService: r.jasaService === '' ? undefined : Number(r.jasaService),
            jasaManual: Boolean(r.jasaManual),
            catatanJasaManual: r.jasaManual ? String(r.catatanJasaManual || '').trim() : ''
          }));
      } else if (effectiveTarget === 'ARSIP') {
        payload.konfirmasi_serah_terima = isFullControl ? true : konfirmasiSerahTerima;
      }

      if (isAdmin && catatanAdmin.trim()) {
        payload.catatan_admin = catatanAdmin.trim();
      }

      const { data } = await axios.patch(`${API}/spk/${spk.id}/transition`, payload, { timeout: 25000 });
      onSuccess?.(data);
    } catch (err) {
      const resData = err?.response?.data || {};
      if (err?.response?.status === 409 && resData.duplicateSpk) {
        setDuplicateInfo(resData);
      }
      const timeoutMsg = err?.code === 'ECONNABORTED'
        ? 'Koneksi ke server melebihi batas waktu (timeout). Silakan periksa jaringan dan coba klik Simpan Status kembali.'
        : !err?.response
        ? 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'
        : null;
      setError(resData.error || resData.message || timeoutMsg || 'Transisi status gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  const isWideModal = effectiveTarget === 'SELESAI';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="spk-transition-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!submitting && !uploadingField) onClose?.();
      }}
      className={`m-auto p-0 rounded-xl w-[calc(100%-1rem)] ${
        isWideModal ? 'max-w-6xl' : 'max-w-lg'
      } shadow-2xl border border-gray-200 bg-white max-h-[92vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs`}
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
          <strong className="text-gray-800">{spk.vehicle?.nomor_polisi || '-'}</strong> • Bengkel:{' '}
          <strong className="text-gray-800">{activeVendorObj?.nama_bengkel || '-'}</strong> • Status saat ini:{' '}
          <strong className="text-gray-800">{formatSpkStatus(spk.status)}</strong>
        </p>

        {isFullControl ? (
          <div className="bg-slate-50 border-l-4 border-slate-700 text-slate-800 p-3 rounded text-xs mb-4 leading-relaxed">
            <strong>Mode Admin Full Status Control:</strong> Admin dapat mengubah ke status mana pun (maju, loncat tahap, revisi mundur, atau buka kembali arsip/ditolak). Jika mengarsipkan tanpa nota fisik, SPK akan ditandai khusus sebagai <strong>ARSIP — Override Tanpa Nota</strong>.
          </div>
        ) : (
          isAdmin && ['DALAM_PERBAIKAN', 'SELESAI'].includes(effectiveTarget) && (
            <div className="bg-blue-50 border-l-4 border-blue-600 text-blue-800 p-3 rounded text-xs mb-4 leading-relaxed">
              <strong>Mode Admin Operational Override:</strong> Anda mengelola status perbaikan mewakili bengkel rekanan. Aktivitas ini dicatat ke Audit Log.
            </div>
          )
        )}

        {error && (
          <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs sm:text-sm mb-4 space-y-2">
            <p>{error}</p>
            {isAdmin && duplicateInfo?.requiresConfirmation && (
              <label className="flex items-start gap-2 pt-1 text-red-900 font-semibold cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={confirmDuplicateNota}
                  onChange={(e) => setConfirmDuplicateNota(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Konfirmasi Admin: Nomor Nota ini adalah <strong>Invoice Kolektif Lintas Kendaraan</strong> yang sah (catat di Audit Log).
                </span>
              </label>
            )}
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
                    <option key={v.id} value={v.id}>
                      {v.nama_bengkel} (Jasa {Number(v.tarif_jasa_persen ?? 10)}%)
                    </option>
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
                Mendukung tanggal lampau (backdate) untuk data historis. Otomatis tercetak pada Lembar 5.
              </p>
            </div>
          )}

          {effectiveTarget === 'SELESAI' && (
            <div className="space-y-4">
              {/* Blok 1: Jadwal Perbaikan & Garansi Terstruktur */}
              <fieldset className="border border-gray-200 rounded-xl p-3.5 bg-slate-50/50 space-y-3">
                <legend className="px-2 text-xs font-bold text-slate-700">
                  1. Jadwal Penyelesaian, SLA &amp; Garansi Terstruktur
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="transition-selesai-tgl-masuk" className="block text-xs font-semibold text-gray-700 mb-1">
                      Tanggal Masuk Bengkel *
                    </label>
                    <input
                      id="transition-selesai-tgl-masuk"
                      type="date"
                      required
                      value={effectiveMasukDate}
                      onChange={(e) => setTanggalMasukBengkel(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="transition-tgl-selesai" className="block text-xs font-semibold text-gray-700 mb-1">
                      Tanggal Selesai Perbaikan *
                    </label>
                    <input
                      id="transition-tgl-selesai"
                      type="date"
                      required
                      min={effectiveMasukDate || undefined}
                      value={tanggalSelesaiBengkel}
                      onChange={(e) => setTanggalSelesaiBengkel(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                    />
                    <p className="text-[11px] text-slate-600 mt-1">
                      Lead Time / SLA:{' '}
                      {isRekapHistoris ? (
                        <strong className="text-amber-800">Rekap Historis (Non-SLA)</strong>
                      ) : (
                        <strong className="text-blue-800">{formatLeadTimeLabel(leadTimeDays)}</strong>
                      )}
                    </p>
                  </div>
                  <div>
                    <label htmlFor="transition-garansi-satuan" className="block text-xs font-semibold text-gray-700 mb-1">
                      Masa Garansi <span className="text-red-500">*</span>
                    </label>
                    <div className="flex gap-1.5">
                      {garansiSatuan && garansiSatuan !== 'TANPA_GARANSI' && (
                        <input
                          id="transition-garansi-nilai"
                          type="text"
                          inputMode="numeric"
                          required
                          aria-label="Angka durasi garansi"
                          value={garansiNilai}
                          onChange={(e) => setGaransiNilai(e.target.value.replace(/[^\d]/g, ''))}
                          placeholder="3"
                          className="w-16 p-2 border border-gray-300 rounded-lg text-sm bg-white text-center font-semibold"
                        />
                      )}
                      <select
                        ref={garansiSelectRef}
                        id="transition-garansi-satuan"
                        required
                        value={garansiSatuan}
                        onChange={(e) => {
                          const next = e.target.value;
                          setGaransiSatuan(next);
                          if (!next || next === 'TANPA_GARANSI') setGaransiNilai('');
                          else if (!garansiNilai) setGaransiNilai(next === 'TAHUN' ? '1' : '3');
                        }}
                        className="flex-1 p-2 border border-gray-300 rounded-lg text-sm bg-white"
                      >
                        <option value="">-- Pilih Garansi --</option>
                        <option value="BULAN">Bulan</option>
                        <option value="HARI">Hari</option>
                        <option value="TAHUN">Tahun</option>
                        <option value="TANPA_GARANSI">Tanpa Garansi</option>
                      </select>
                    </div>
                    {warrantyPreview.label ? (
                      <p className="text-[11px] text-emerald-700 font-medium mt-1">
                        ✓ {warrantyPreview.label}
                      </p>
                    ) : (
                      <p className="text-[11px] text-gray-500 mt-1">
                        Pilih durasi garansi atau &ldquo;Tanpa Garansi&rdquo;.
                      </p>
                    )}
                  </div>
                </div>
                <div className="pt-1 border-t border-slate-200/80 space-y-1.5">
                  <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isRekapHistoris}
                      onChange={(e) => setIsRekapHistoris(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span>
                      <strong>Data Rekap Historis / Susulan (Non-SLA)</strong> — Centang untuk rekap tagihan lampau/lintas bulan agar tidak mendistorsi KPI rata-rata Lead Time bengkel.
                    </span>
                  </label>
                  {!isRekapHistoris && leadTimeDays !== null && leadTimeDays > 30 && (
                    <div role="status" className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      ⚠ Durasi tercatat <strong>{leadTimeDays} hari</strong> (&gt;30 hari). Jika ini adalah rekap tunggakan lintas bulan, disarankan mencentang <strong>Data Rekap Historis / Susulan</strong> atau memisahkan SPK per tanggal kunjungan.
                    </div>
                  )}
                </div>
              </fieldset>

              {/* Blok 2: Rincian Pekerjaan & Kalkulator Sparepart + Jasa Dinamis */}
              <fieldset className="border border-gray-200 rounded-xl p-3.5 bg-white space-y-3">
                <legend className="px-2 text-xs font-bold text-slate-700">
                  2. Tabel Pekerjaan Realisasi &amp; Rincian Biaya (Lembar 5 &amp; 5B)
                </legend>
                <ItemsBillingEditor
                  rows={pekerjaanRows}
                  onChangeRows={setPekerjaanRows}
                  tarifJasaPersen={tarifJasaPersen}
                  tanggalMasukBengkel={effectiveMasukDate}
                  tanggalSelesaiBengkel={tanggalSelesaiBengkel}
                  daftarKerusakan={parseSpkJsonArray(spk.daftarKerusakan)}
                  approvedAdditionalItems={parseChangeOrders(spk)
                    .filter((co) => co.status === 'APPROVED')
                    .flatMap((co) => (Array.isArray(co.items) ? co.items : []))}
                  disabled={submitting || Boolean(uploadingField)}
                />
                <div>
                  <label htmlFor="transition-ket-biaya" className="block text-xs font-semibold text-gray-700 mb-1">
                    Ringkasan / Catatan Pekerjaan (Opsional)
                  </label>
                  <input
                    id="transition-ket-biaya"
                    type="text"
                    maxLength={250}
                    value={keteranganBiaya}
                    onChange={(e) => setKeteranganBiaya(e.target.value)}
                    placeholder="Contoh: Penggantian sparepart & service berkala sesuai rincian"
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </fieldset>

              {/* Blok 3: Bukti Nota (Anti Double Billing) & Foto Hasil */}
              <fieldset className="border border-gray-200 rounded-xl p-3.5 bg-slate-50/50 space-y-3">
                <legend className="px-2 text-xs font-bold text-slate-700">
                  3. Dokumen Nota / Invoice (Audit Keuangan) &amp; Foto Hasil
                </legend>

                <div className={`rounded-lg p-2.5 text-xs border ${
                  notaUrl
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}>
                  {notaUrl ? (
                    <><strong>Status Audit: Selesai (Siap Arsip).</strong> Dokumen nota sudah terunggah dan siap diverifikasi ke Arsip.</>
                  ) : nomorNota.trim() ? (
                    <><strong>Nomor Nota tercatat, namun dokumen/foto nota belum diunggah.</strong> Status akan tetap <strong>Selesai (Menunggu Nota)</strong> hingga file bukti nota diunggah.</>
                  ) : (
                    <><strong>Catatan Tata Kelola:</strong> Jika nota fisik belum terbit sekarang, Anda tetap dapat menyimpan dengan status <strong>Selesai (Menunggu Nota)</strong> (kuning) — <em>Tanggal Nota</em> akan dibiarkan kosong dan dapat dilengkapi melalui tombol <strong>Unggah Nota Susulan</strong> sebelum masuk Arsip.</>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="transition-nomor-nota" className="block text-xs font-semibold text-gray-700 mb-1">
                      Nomor Nota / Invoice Bengkel {notaUrl ? '*' : '(Diisi jika nota ada)'}
                    </label>
                    <input
                      id="transition-nomor-nota"
                      type="text"
                      maxLength={100}
                      value={nomorNota}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setNomorNota(nextVal);
                        setDuplicateInfo(null);
                        setConfirmDuplicateNota(false);
                        if (!nextVal.trim() && !notaUrl) {
                          setTanggalNota('');
                        }
                      }}
                      placeholder="Contoh: INV/IBM/2026/0145"
                      className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="transition-tanggal-nota" className="block text-xs font-semibold text-gray-700 mb-1">
                      Tanggal Nota {notaUrl ? '*' : '(Aktif jika nota / nomor nota diisi)'}
                    </label>
                    <input
                      id="transition-tanggal-nota"
                      type="date"
                      required={Boolean(notaUrl)}
                      disabled={!notaUrl && !nomorNota.trim()}
                      value={(!notaUrl && !nomorNota.trim()) ? '' : tanggalNota}
                      onChange={(e) => setTanggalNota(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
                    />
                    {!notaUrl && !nomorNota.trim() && (
                      <p className="text-[11px] text-gray-500 mt-1">
                        Otomatis dikosongkan (NULL) sampai nota terbit agar tidak mengacaukan aging utang.
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="transition-nota-file" className="block text-xs font-semibold text-gray-700 mb-1">
                      Dokumen / Foto Nota Perbaikan (JPG/PNG/WEBP/PDF, maks 10 MB)
                    </label>
                    <p className="text-[11px] text-gray-500 mb-1.5">
                      Untuk kuitansi lebih dari 1 lembar (rekap historis), gabungkan menjadi 1 file PDF.
                    </p>
                    <input
                      id="transition-nota-file"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      disabled={Boolean(uploadingField) || submitting}
                      onChange={(e) => uploadEvidence(e, 'nota', (url) => {
                        setNotaUrl(url);
                        if (!tanggalNota) setTanggalNota(tanggalSelesaiBengkel || todayLocal);
                      })}
                      className="block w-full text-xs text-gray-600 file:cursor-pointer file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                    />
                    {uploadingField === 'nota' && <p className="text-xs text-blue-600 mt-1 animate-pulse">Mengunggah dokumen nota ke cloud...</p>}
                    {notaUrl && (
                      <div className="mt-2 flex items-center gap-3 bg-white border border-gray-200 rounded-lg p-2">
                        {isPdfUrl(notaUrl) ? (
                          <div className="w-12 h-12 rounded border border-gray-300 bg-gray-50 flex items-center justify-center text-xl shrink-0" aria-hidden="true">📄</div>
                        ) : (
                          <img src={notaUrl} alt="Pratinjau dokumen nota perbaikan" className="w-12 h-12 object-cover rounded border border-gray-300 shrink-0" />
                        )}
                        <div className="min-w-0 flex-1 text-xs space-y-0.5">
                          <p className="font-semibold text-emerald-700">✓ Nota tersimpan</p>
                          <div className="flex flex-wrap gap-3">
                            <a href={notaUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline font-medium">Buka ↗</a>
                            <button
                              type="button"
                              onClick={() => {
                                setNotaUrl('');
                                if (!nomorNota.trim()) setTanggalNota('');
                              }}
                              className="cursor-pointer text-red-600 hover:underline font-medium"
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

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
                      <div className="mt-2 flex items-center gap-3 bg-white border border-gray-200 rounded-lg p-2">
                        <img src={fotoHasil} alt="Pratinjau foto hasil perbaikan" className="w-12 h-12 object-cover rounded border border-gray-300 shrink-0" />
                        <div className="min-w-0 flex-1 text-xs space-y-0.5">
                          <p className="font-semibold text-emerald-700">✓ Foto tersimpan</p>
                          <div className="flex flex-wrap gap-3">
                            <a href={fotoHasil} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline font-medium">Buka ↗</a>
                            <button type="button" onClick={() => setFotoHasil('')} className="cursor-pointer text-red-600 hover:underline font-medium">Hapus</button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </fieldset>
            </div>
          )}

          {effectiveTarget === 'ARSIP' && (
            <>
              {archiveWithoutNota && (
                <div role="alert" className="bg-red-50 border-l-4 border-red-600 text-red-900 p-3 rounded text-xs leading-relaxed">
                  {isFullControl ? (
                    <>
                      <strong>Perhatian Audit (Override Tanpa Nota):</strong> SPK ini belum memiliki dokumen Nota Perbaikan. Jika tetap diarsipkan lewat Full Control, status akan ditandai khusus sebagai <strong>ARSIP — Override Tanpa Nota</strong> dan alasan wajib diisi di bawah.
                    </>
                  ) : (
                    <>
                      <strong>Arsip Diblokir (Menunggu Nota):</strong> Dokumen Nota Perbaikan belum diunggah. Harap unggah nota terlebih dahulu melalui tombol <strong>Unggah Nota Susulan</strong> sebelum mengarsipkan SPK.
                    </>
                  )}
                </div>
              )}
              {!isFullControl && (
                <label className="flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={konfirmasiSerahTerima}
                    onChange={(e) => setKonfirmasiSerahTerima(e.target.checked)}
                    className="mt-1 w-4 h-4"
                  />
                  <span>
                    Saya mengonfirmasi bahwa kendaraan telah diserahterimakan ke sopir/pengguna, dokumen nota sudah sesuai, dan data SPK ini siap dikunci permanen sebagai <strong>Arsip</strong>.
                  </span>
                </label>
              )}
            </>
          )}

          {isAdmin && (isFullControl || ['DALAM_PERBAIKAN', 'SELESAI'].includes(effectiveTarget)) && (
            <div>
              <label htmlFor="transition-catatan-admin" className="block text-xs font-semibold text-gray-700 mb-1">
                {(isNonLinear && effectiveTarget !== 'DITOLAK') || (isFullControl && archiveWithoutNota)
                  ? 'Catatan / Alasan Override Admin *'
                  : effectiveTarget === 'SELESAI'
                  ? 'Catatan Penyelesaian Admin (Wajib jika nota dan rincian biaya masih kosong)'
                  : 'Catatan Admin (Opsional)'}
              </label>
              <input
                id="transition-catatan-admin"
                type="text"
                maxLength={500}
                required={Boolean((isNonLinear && effectiveTarget !== 'DITOLAK') || (isFullControl && archiveWithoutNota))}
                value={catatanAdmin}
                onChange={(e) => setCatatanAdmin(e.target.value)}
                placeholder={
                  archiveWithoutNota
                    ? 'Contoh: Arsip darurat — nota fisik disimpan manual oleh Bendahara'
                    : isNonLinear
                    ? 'Contoh: Koreksi status atau penyesuaian alur administrasi'
                    : 'Contoh: Dikonfirmasi / diterima bagian RT'
                }
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
              />
            </div>
          )}

          <div className="sticky bottom-0 z-20 -mx-5 sm:-mx-6 px-5 sm:px-6 py-3 mt-4 bg-white/95 backdrop-blur-xs border-t border-gray-200 shadow-[0_-4px_12px_-6px_rgba(0,0,0,0.08)] flex flex-col-reverse sm:flex-row justify-between items-center gap-2">
            <div className="text-xs text-gray-600">
              {effectiveTarget === 'SELESAI' && (
                <span>
                  Grand Total:{' '}
                  <strong className="text-sm text-emerald-800 font-mono">
                    Rp {billingSummary.grandTotal.toLocaleString('id-ID')}
                  </strong>
                  {billingSummary.jumlahItemJasaManual > 0 && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                      {billingSummary.jumlahItemJasaManual} Manual
                    </span>
                  )}
                </span>
              )}
            </div>
            <div className="flex flex-col-reverse sm:flex-row gap-2 w-full sm:w-auto">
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
                disabled={
                  submitting ||
                  Boolean(uploadingField) ||
                  effectiveTarget === spk.status ||
                  (!isFullControl && archiveWithoutNota)
                }
                className={`cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2.5 sm:py-2 text-sm rounded-lg text-white font-semibold disabled:opacity-60 ${
                  effectiveTarget === 'SELESAI' && notaUrl
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                {submitting
                  ? 'Memproses...'
                  : effectiveTarget === 'SELESAI'
                  ? (notaUrl ? 'Simpan & Selesaikan (Siap Arsip)' : 'Simpan (Menunggu Nota)')
                  : 'Simpan Status'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </dialog>
  );
};

export default SpkTransitionModal;
