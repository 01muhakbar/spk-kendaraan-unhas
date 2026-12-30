import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { API } from '../context/AuthContext';
import {
  INDENT_REASON_OPTIONS,
  PHYSICAL_STATUS_OPTIONS,
  addDaysIso,
  getLocalTodayISO,
  parseIndentInfo,
  formatIndentReason,
  formatPhysicalStatus
} from '../constants/repairStages';
import { computeLeadTimeDays, formatDateShortId } from '../utils/tabelPekerjaan';

const MAX_BUKTI_BYTES = 4 * 1024 * 1024;
const ALLOWED_BUKTI_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const isPdfUrl = (url) => Boolean(url && /\.pdf(\?|$)/i.test(url));

/**
 * Native <dialog> modal for managing repair sub-stages inside DALAM_PERBAIKAN:
 * - MENUNGGU_SPAREPART (auto Revised ETA = ETA Part + 1 hari, physical status reminder, optional PO proof)
 * - UPDATE_ETA (extend/revise ETA while preserving started_at and recording eta_history)
 * - DIKERJAKAN (Sparepart Tiba -> Lanjut Kerjakan, stops parts-waiting clock)
 * - SIAP_DIAMBIL (Signals Sopir & Admin when unit is ready before nota/billing finalization; stops Active Repair clock)
 */
const RepairStageModal = ({ spk, targetStage, onClose, onSuccess }) => {
  const dialogRef = useRef(null);
  const todayLocal = getLocalTodayISO();
  const existingIndent = parseIndentInfo(spk);

  const [items, setItems] = useState(() => (
    existingIndent?.items?.length > 0 ? existingIndent.items : ['']
  ));
  const [alasanInden, setAlasanInden] = useState(existingIndent?.alasan_inden || '');
  const [etaPart, setEtaPart] = useState(existingIndent?.eta_part || '');
  const [revisedEtaSelesai, setRevisedEtaSelesai] = useState(existingIndent?.revised_eta_selesai || '');
  const [revisedEtaTouched, setRevisedEtaTouched] = useState(Boolean(existingIndent?.revised_eta_selesai));
  const [statusFisik, setStatusFisik] = useState(existingIndent?.status_fisik_kendaraan || 'MENGINAP_BENGKEL');
  const [buktiUrl, setBuktiUrl] = useState(existingIndent?.bukti_url || '');
  const [tanggalTiba, setTanggalTiba] = useState(todayLocal);
  const [catatan, setCatatan] = useState('');

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (spk && targetStage && !dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [spk, targetStage]);

  if (!spk || !targetStage) return null;

  const estimatedIndentDays = etaPart ? computeLeadTimeDays(todayLocal, etaPart) : null;
  const recommendProof = estimatedIndentDays !== null && estimatedIndentDays > 3;
  const etaHistory = Array.isArray(existingIndent?.eta_history) ? existingIndent.eta_history : [];

  const handleEtaPartChange = (nextEta) => {
    setEtaPart(nextEta);
    const autoPlusOne = addDaysIso(nextEta, 1) || nextEta;
    if (!revisedEtaTouched || !revisedEtaSelesai || revisedEtaSelesai < nextEta) {
      setRevisedEtaSelesai(autoPlusOne);
    }
  };

  const handleUploadBukti = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    if (!ALLOWED_BUKTI_MIME.includes(file.type)) {
      setError('Format bukti pemesanan harus JPG, PNG, WEBP, atau PDF.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_BUKTI_BYTES) {
      setError('Ukuran file bukti pemesanan maksimal 4 MB.');
      event.target.value = '';
      return;
    }
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const { data } = await axios.post(`${API}/spk/upload-evidence?type=bukti_inden`, fd);
      setBuktiUrl(data.url);
    } catch (err) {
      setError(err?.response?.data?.error || 'Gagal mengunggah bukti pemesanan.');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || uploading) return;
    setError('');

    const payload = { tahap_perbaikan: targetStage };

    if (targetStage === 'MENUNGGU_SPAREPART') {
      const cleanedItems = items.map((x) => x.trim()).filter(Boolean);
      if (cleanedItems.length === 0) {
        setError('Masukkan minimal 1 nama/spesifikasi sparepart yang sedang dipesan.');
        return;
      }
      if (!alasanInden) {
        setError('Alasan inden wajib dipilih.');
        return;
      }
      if (!etaPart || !revisedEtaSelesai) {
        setError('Estimasi Tiba Part (ETA) dan Estimasi Selesai Baru wajib diisi.');
        return;
      }
      if (revisedEtaSelesai < etaPart) {
        setError('Estimasi Selesai Baru tidak boleh lebih awal dari Estimasi Tiba Part (ETA).');
        return;
      }
      payload.items = cleanedItems;
      payload.alasan_inden = alasanInden;
      payload.eta_part = etaPart;
      payload.revised_eta_selesai = revisedEtaSelesai;
      payload.status_fisik_kendaraan = statusFisik;
      if (buktiUrl) payload.bukti_url = buktiUrl;
      if (catatan.trim()) payload.catatan = catatan.trim();
    } else if (targetStage === 'UPDATE_ETA') {
      if (!etaPart || !revisedEtaSelesai) {
        setError('Estimasi Tiba Part (ETA) baru dan Estimasi Selesai Baru wajib diisi.');
        return;
      }
      if (revisedEtaSelesai < etaPart) {
        setError('Estimasi Selesai Baru tidak boleh lebih awal dari Estimasi Tiba Part (ETA).');
        return;
      }
      payload.eta_part = etaPart;
      payload.revised_eta_selesai = revisedEtaSelesai;
      if (catatan.trim()) payload.catatan = catatan.trim();
    } else {
      payload.tanggal_tiba = tanggalTiba || todayLocal;
      if (catatan.trim()) payload.catatan = catatan.trim();
    }

    setSubmitting(true);
    try {
      const { data } = await axios.patch(`${API}/spk/${spk.id}/repair-stage`, payload);
      onSuccess?.(data);
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.message || 'Gagal memperbarui tahap perbaikan.');
    } finally {
      setSubmitting(false);
    }
  };

  const modalTitle = targetStage === 'MENUNGGU_SPAREPART'
    ? 'Tunda: Menunggu Sparepart (Inden)'
    : targetStage === 'UPDATE_ETA'
    ? 'Perbarui Estimasi Tiba Sparepart (ETA)'
    : targetStage === 'SIAP_DIAMBIL'
    ? 'Tandai Kendaraan Siap Diambil'
    : 'Sparepart Tiba → Lanjut Kerjakan';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="repair-stage-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!submitting && !uploading) onClose?.();
      }}
      className="m-auto p-0 rounded-xl w-[calc(100%-1.5rem)] max-w-xl shadow-2xl border border-gray-200 bg-white max-h-[92vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
    >
      <div className="p-5 sm:p-6">
        <div className="flex justify-between items-start gap-2 pb-3 border-b mb-4">
          <div>
            <h1 id="repair-stage-modal-title" className="text-lg font-bold text-gray-800">
              {modalTitle}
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
            aria-label="Tutup modal tahap perbaikan"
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

        <form onSubmit={handleSubmit} className="space-y-4">
          {targetStage === 'MENUNGGU_SPAREPART' && (
            <>
              <div className="bg-amber-50 border-l-4 border-amber-500 text-amber-900 p-3 rounded text-xs leading-relaxed">
                Durasi tunggu sparepart dicatat terpisah dari <strong>Active Repair Time</strong> (kinerja mekanik) dan tampil langsung bagi <strong>Admin Rektorat</strong> &amp; <strong>Pengemudi</strong>.
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Item Sparepart yang Dipesan <span className="text-red-500">*</span>
                </label>
                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <div key={idx} className="flex gap-1.5 items-center">
                      <input
                        type="text"
                        required={idx === 0}
                        maxLength={200}
                        aria-label={`Item sparepart inden ${idx + 1}`}
                        value={item}
                        onChange={(e) => setItems((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                        placeholder="Contoh: Modul pintu geser kiri / Motor kipas BYD"
                        className="flex-1 p-2 border border-gray-300 rounded-lg text-sm bg-white"
                      />
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="cursor-pointer p-2 text-red-500 hover:text-red-700 font-bold text-xs"
                          aria-label={`Hapus item sparepart ${idx + 1}`}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {items.length < 20 && (
                  <button
                    type="button"
                    onClick={() => setItems((prev) => [...prev, ''])}
                    className="cursor-pointer mt-1.5 text-xs font-semibold text-blue-700 hover:underline"
                  >
                    + Tambah Item Sparepart
                  </button>
                )}
              </div>

              <div>
                <label htmlFor="indent-alasan" className="block text-xs font-semibold text-gray-700 mb-1">
                  Alasan Inden <span className="text-red-500">*</span>
                </label>
                <select
                  id="indent-alasan"
                  required
                  value={alasanInden}
                  onChange={(e) => setAlasanInden(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="">-- Pilih Alasan Inden --</option>
                  {INDENT_REASON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="indent-eta-part" className="block text-xs font-semibold text-gray-700 mb-1">
                    Estimasi Tiba Part (ETA) <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="indent-eta-part"
                    type="date"
                    required
                    value={etaPart}
                    onChange={(e) => handleEtaPartChange(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="indent-revised-eta" className="block text-xs font-semibold text-gray-700 mb-1">
                    Estimasi Selesai Baru <span className="text-gray-400 font-normal">(Otomatis +1 hari)</span>
                  </label>
                  <input
                    id="indent-revised-eta"
                    type="date"
                    required
                    min={etaPart || undefined}
                    value={revisedEtaSelesai}
                    onChange={(e) => {
                      setRevisedEtaTouched(true);
                      setRevisedEtaSelesai(e.target.value);
                    }}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                  />
                </div>
              </div>

              <fieldset className="border border-gray-200 rounded-lg p-3 bg-slate-50/70 space-y-2">
                <legend className="px-1.5 text-xs font-bold text-gray-700">
                  Status Fisik Kendaraan <span className="text-red-500">*</span>
                </legend>
                {PHYSICAL_STATUS_OPTIONS.map((opt) => (
                  <label key={opt.value} className="flex items-start gap-2.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="status_fisik_kendaraan"
                      value={opt.value}
                      checked={statusFisik === opt.value}
                      onChange={() => setStatusFisik(opt.value)}
                      className="mt-0.5"
                    />
                    <span>
                      <strong className="text-gray-900">{opt.label}</strong>
                      <span className="block text-gray-600">{opt.desc}</span>
                    </span>
                  </label>
                ))}
                {statusFisik === 'DIPAKAI_SEMENTARA' && (
                  <div className="mt-2 bg-sky-50 border border-sky-200 text-sky-950 rounded-lg p-2.5 text-[11px] leading-relaxed">
                    <strong>Catatan untuk Admin &amp; Pengemudi:</strong> Kendaraan hanya digunakan sementara sambil menunggu barang tiba — unit <strong>wajib dibawa kembali ke bengkel</strong> begitu sparepart datang untuk pemasangan final (perbaikan belum tuntas).
                  </div>
                )}
              </fieldset>

              <div>
                <label htmlFor="indent-bukti-file" className="block text-xs font-semibold text-gray-700 mb-1">
                  Bukti Pemesanan / PO / Info Stok Distributor (JPG/PNG/WEBP/PDF, maks 4 MB){' '}
                  <span className={`font-normal ${recommendProof ? 'text-amber-700 font-semibold' : 'text-gray-500'}`}>
                    {recommendProof ? '(Disarankan — estimasi inden > 3 hari)' : '(Opsional)'}
                  </span>
                </label>
                <input
                  id="indent-bukti-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  disabled={uploading || submitting}
                  onChange={handleUploadBukti}
                  className="block w-full text-xs text-gray-600 file:cursor-pointer file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-800 hover:file:bg-amber-100"
                />
                {uploading && <p className="text-xs text-blue-600 mt-1 animate-pulse">Mengunggah bukti pemesanan...</p>}
                {buktiUrl && (
                  <div className="mt-2 flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-lg p-2 text-xs">
                    {isPdfUrl(buktiUrl) ? (
                      <div className="w-10 h-10 rounded border bg-white flex items-center justify-center text-lg">📄</div>
                    ) : (
                      <img src={buktiUrl} alt="Bukti pemesanan sparepart" className="w-10 h-10 object-cover rounded border" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-emerald-700">✓ Bukti pemesanan tersimpan</p>
                      <div className="flex gap-3">
                        <a href={buktiUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline">Buka ↗</a>
                        <button type="button" onClick={() => setBuktiUrl('')} className="cursor-pointer text-red-600 hover:underline">Hapus</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="indent-catatan" className="block text-xs font-semibold text-gray-700 mb-1">
                  Catatan Tambahan (Opsional)
                </label>
                <textarea
                  id="indent-catatan"
                  rows={2}
                  maxLength={500}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Info distributor, nomor resi, atau keterangan teknis lainnya..."
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </>
          )}

          {targetStage === 'UPDATE_ETA' && (
            <div className="space-y-3">
              <div className="bg-amber-50 border-l-4 border-amber-500 text-amber-950 p-3 rounded text-xs leading-relaxed">
                Gunakan ini jika pengiriman sparepart mundur. Tanggal mulai inden <strong>tetap dipertahankan</strong> dan riwayat ETA sebelumnya otomatis tersimpan untuk transparansi audit.
              </div>
              {existingIndent && (
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs space-y-1">
                  <p><strong>Sparepart:</strong> {(existingIndent.items || []).join(', ')}</p>
                  <p>
                    <strong>ETA Saat Ini:</strong> {formatDateShortId(existingIndent.eta_part)} •{' '}
                    <strong>Estimasi Selesai:</strong> {formatDateShortId(existingIndent.revised_eta_selesai)}
                  </p>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="update-eta-part" className="block text-xs font-semibold text-gray-700 mb-1">
                    ETA Tiba Part Baru <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="update-eta-part"
                    type="date"
                    required
                    value={etaPart}
                    onChange={(e) => handleEtaPartChange(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="update-revised-eta" className="block text-xs font-semibold text-gray-700 mb-1">
                    Estimasi Selesai Baru <span className="text-gray-400 font-normal">(Otomatis +1 hari)</span>
                  </label>
                  <input
                    id="update-revised-eta"
                    type="date"
                    required
                    min={etaPart || undefined}
                    value={revisedEtaSelesai}
                    onChange={(e) => {
                      setRevisedEtaTouched(true);
                      setRevisedEtaSelesai(e.target.value);
                    }}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="update-eta-reason" className="block text-xs font-semibold text-gray-700 mb-1">
                  Alasan Perubahan ETA (Opsional / Disarankan)
                </label>
                <input
                  id="update-eta-reason"
                  type="text"
                  maxLength={500}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Pengiriman dari gudang Jakarta tertunda 2 hari (resi #...)"
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              {etaHistory.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[11px] space-y-1">
                  <span className="font-bold text-slate-700 block">Riwayat Perubahan ETA ({etaHistory.length}×):</span>
                  {etaHistory.map((h, i) => (
                    <div key={i} className="text-slate-600">
                      • {formatDateShortId(h.prev_eta_part)} → <strong>{formatDateShortId(h.new_eta_part)}</strong>
                      {h.reason ? ` (${h.reason})` : ''}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {targetStage === 'DIKERJAKAN' && (
            <div className="space-y-3">
              {existingIndent && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs space-y-1 text-amber-950">
                  <p className="font-bold">Ringkasan Jeda Inden Saat Ini:</p>
                  <p><strong>Part:</strong> {(existingIndent.items || []).join(', ')}</p>
                  <p>
                    <strong>Alasan:</strong> {formatIndentReason(existingIndent.alasan_inden)} •{' '}
                    <strong>Status Fisik:</strong> {formatPhysicalStatus(existingIndent.status_fisik_kendaraan)}
                  </p>
                  <p>
                    <strong>Mulai Tunggu:</strong> {formatDateShortId(existingIndent.started_at)} •{' '}
                    <strong>ETA:</strong> {formatDateShortId(existingIndent.eta_part)}
                  </p>
                </div>
              )}
              <div>
                <label htmlFor="resume-tanggal-tiba" className="block text-xs font-semibold text-gray-700 mb-1">
                  Tanggal Sparepart Tiba / Lanjut Pengerjaan *
                </label>
                <input
                  id="resume-tanggal-tiba"
                  type="date"
                  required
                  value={tanggalTiba}
                  onChange={(e) => setTanggalTiba(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
                />
                <p className="text-[11px] text-gray-500 mt-1">
                  Sistem otomatis menghentikan penghitung <strong>Durasi Tunggu Part</strong> dan melanjutkan <strong>Active Repair Time</strong>.
                </p>
              </div>
              <div>
                <label htmlFor="resume-catatan" className="block text-xs font-semibold text-gray-700 mb-1">
                  Catatan Bengkel (Opsional)
                </label>
                <input
                  id="resume-catatan"
                  type="text"
                  maxLength={500}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Sparepart diterima lengkap, mulai pemasangan hari ini"
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </div>
          )}

          {targetStage === 'SIAP_DIAMBIL' && (
            <div className="space-y-3">
              <div className="bg-teal-50 border-l-4 border-teal-600 text-teal-950 p-3 rounded text-xs leading-relaxed space-y-1.5">
                <p>
                  <strong>Kapan fitur ini dipakai?</strong> Khusus bila kendaraan sudah selesai secara fisik dan siap dijemput sopir, <strong>tetapi rincian biaya/nota belum siap diinput sekarang</strong>.
                </p>
                <p className="text-teal-900">
                  Jika rincian biaya &amp; nota sudah siap, Anda <strong>tidak perlu melewati tahap ini</strong> — langsung klik tombol <strong>Selesaikan</strong>. Waktu tunggu penjemputan setelah ditandai <em>Siap Diambil</em> otomatis dipisahkan agar tidak membebani <strong>Active Repair Time</strong> bengkel.
                </p>
              </div>
              <div>
                <label htmlFor="pickup-catatan" className="block text-xs font-semibold text-gray-700 mb-1">
                  Info Penjemputan / PIC Bengkel (Opsional)
                </label>
                <input
                  id="pickup-catatan"
                  type="text"
                  maxLength={500}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Unit lulus uji jalan, kunci siap diambil di front office (PIC: Pak Budi)"
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </div>
          )}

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
              disabled={submitting || uploading}
              className={`cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2 text-sm rounded-lg text-white font-semibold disabled:opacity-60 ${
                targetStage === 'MENUNGGU_SPAREPART' || targetStage === 'UPDATE_ETA'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : targetStage === 'SIAP_DIAMBIL'
                  ? 'bg-teal-600 hover:bg-teal-700'
                  : 'bg-blue-700 hover:bg-blue-800'
              }`}
            >
              {submitting
                ? 'Menyimpan...'
                : targetStage === 'MENUNGGU_SPAREPART'
                ? 'Aktifkan Status Tunggu Part'
                : targetStage === 'UPDATE_ETA'
                ? 'Simpan ETA Baru'
                : targetStage === 'SIAP_DIAMBIL'
                ? 'Konfirmasi Siap Diambil'
                : 'Lanjut Pengerjaan'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
};

export default RepairStageModal;
