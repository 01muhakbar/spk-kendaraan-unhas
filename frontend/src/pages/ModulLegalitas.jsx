import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import Select from 'react-select';
import ModalCetakSuratSamsat from '../components/ModalCetakSuratSamsat';
import ModalExportExcelLegalitas from '../components/ModalExportExcelLegalitas';
import LegalitasCostAnalytics from '../components/LegalitasCostAnalytics';
import Pagination from '../components/Pagination';
import { paginateItems } from '../utils/pagination';
import { API } from '../context/AuthContext';

const JENIS_PENGURUSAN_LABELS = {
  PAJAK_1_TAHUN: 'Pajak Tahunan',
  PLAT_5_TAHUN: 'Ganti Plat 5 Tahun',
  PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN: 'Pajak 1 Tahun & Plat 5 Tahun'
};

const MAX_BUKTI_BYTES = 4 * 1024 * 1024;
const ALLOWED_BUKTI_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

const IconDoc = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
  </svg>
);

const IconSpreadsheet = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    <line x1="3" y1="9" x2="21" y2="9" />
    <line x1="3" y1="15" x2="21" y2="15" />
    <line x1="9" y1="3" x2="9" y2="21" />
  </svg>
);

const IconEdit = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

const IconTrash = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

const IconUpload = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

const getDateUrgency = (dateStr) => {
  if (!dateStr) return 'none';
  const parsed = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return 'none';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const thirtyDays = new Date(today);
  thirtyDays.setDate(thirtyDays.getDate() + 30);
  if (parsed < today) return 'expired';
  if (parsed <= thirtyDays) return 'warning';
  return 'ok';
};

const recommendJenisPengurusan = (vehicle) => {
  if (!vehicle) return 'PAJAK_1_TAHUN';
  const pajakUrgency = getDateUrgency(vehicle.tgl_jatuh_tempo_pajak);
  const stnkUrgency = getDateUrgency(vehicle.tgl_jatuh_tempo_stnk);
  const pajakDue = pajakUrgency === 'expired' || pajakUrgency === 'warning';
  const stnkDue = stnkUrgency === 'expired' || stnkUrgency === 'warning';
  if (pajakDue && stnkDue) return 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN';
  if (stnkDue && !pajakDue) return 'PLAT_5_TAHUN';
  return 'PAJAK_1_TAHUN';
};

const DateStatusCell = ({ dateStr }) => {
  if (!dateStr) return <span className="text-gray-400">-</span>;
  const urgency = getDateUrgency(dateStr);
  if (urgency === 'expired') {
    return (
      <span className="inline-flex items-center gap-1.5 font-semibold text-red-700 whitespace-nowrap">
        <span>{dateStr}</span>
        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">Lewat</span>
      </span>
    );
  }
  if (urgency === 'warning') {
    return (
      <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800 whitespace-nowrap">
        <span>{dateStr}</span>
        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">&le;30 hr</span>
      </span>
    );
  }
  return <span className="text-gray-700 whitespace-nowrap">{dateStr}</span>;
};

const ModulLegalitas = ({ vehicles, setVehicles, signatories = [], onEditVehicle }) => {
  const [activeTab, setActiveTab] = useState('jatuh-tempo');
  const [riwayat, setRiwayat] = useState([]);
  const [liveConnected, setLiveConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploadingBukti, setUploadingBukti] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [incompleteStnkVehicle, setIncompleteStnkVehicle] = useState(null);
  const [modalError, setModalError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState(null);

  // Jatuh Tempo filters
  const [jatuhTempoSearch, setJatuhTempoSearch] = useState('');
  const [jatuhTempoStatusFilter, setJatuhTempoStatusFilter] = useState('ALL');
  const [jatuhTempoPage, setJatuhTempoPage] = useState(1);

  // Riwayat filters
  const [riwayatSearch, setRiwayatSearch] = useState('');
  const [riwayatYearFilter, setRiwayatYearFilter] = useState(() => String(new Date().getFullYear()));
  const [riwayatJenisFilter, setRiwayatJenisFilter] = useState('ALL');
  const [riwayatPage, setRiwayatPage] = useState(1);

  // Laporan TCO states
  const [tcoYearFilter, setTcoYearFilter] = useState(() => String(new Date().getFullYear()));
  const [tcoSearch, setTcoSearch] = useState('');
  const [tcoSort, setTcoSort] = useState('grand_desc');
  const [tcoPage, setTcoPage] = useState(1);
  const [tcoData, setTcoData] = useState(null);
  const [loadingTco, setLoadingTco] = useState(false);

  // Delete confirmation modal states
  const [riwayatToDelete, setRiwayatToDelete] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingRecord, setDeletingRecord] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Modal Cetak Surat SAMSAT & Modal Export Excel
  const [showCetakSuratModal, setShowCetakSuratModal] = useState(false);
  const [vehicleToCetak, setVehicleToCetak] = useState(null);
  const [showExportExcelModal, setShowExportExcelModal] = useState(false);
  const [riwayatForExcel, setRiwayatForExcel] = useState(null);

  const submitLockRef = useRef(false);
  const paymentDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const buktiFileInputRef = useRef(null);

  const buildDefaultFormRincian = (yearStr, totalAmount = 0) => ([
    { uraian: `Pembayaran Biaya Pajak Kendaraan Tahun ${yearStr}`, nominal: Number(totalAmount) || 0 },
    { uraian: 'Pembayaran Biaya Transport Lokal', nominal: 0 }
  ]);

  const createInitialForm = () => ({
    vehicleId: '',
    jenisPengurusan: 'PAJAK_1_TAHUN',
    nomorPolisiBaru: '',
    tanggalPembayaran: new Date().toISOString().split('T')[0],
    biayaPengurusan: '',
    dokumenBuktiUrl: '',
    nomorDokumenBiaya: '',
    digunakanPada: '',
    useRincian: false,
    rincianBiaya: buildDefaultFormRincian(String(new Date().getFullYear()), 0)
  });

  const [formData, setFormData] = useState(createInitialForm);

  const fetchRiwayat = useCallback(async ({ silent = false } = {}) => {
    try {
      const res = await axios.get(`${API}/legalitas/riwayat`);
      setRiwayat(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      if (!silent) {
        setErrorMsg(`Gagal mengambil riwayat legalitas: ${err.response?.data?.error || err.message}`);
      }
    }
  }, []);

  const fetchTco = useCallback(async (year = tcoYearFilter, { silent = false } = {}) => {
    if (!silent) setLoadingTco(true);
    try {
      const res = await axios.get(`${API}/legalitas/tco`, { params: { year } });
      setTcoData(res.data || null);
    } catch (err) {
      if (!silent) {
        setErrorMsg(`Gagal memuat Laporan TCO: ${err.response?.data?.error || err.message}`);
      }
    } finally {
      if (!silent) setLoadingTco(false);
    }
  }, [tcoYearFilter]);

  useEffect(() => {
    const load = async () => {
      await fetchRiwayat();
    };
    load();
  }, [fetchRiwayat]);

  useEffect(() => {
    if (activeTab !== 'tco') return;
    const load = async () => {
      await fetchTco(tcoYearFilter);
    };
    load();
  }, [activeTab, tcoYearFilter, fetchTco]);

  // Realtime SSE untuk Modul Legalitas
  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    let es = null;
    try {
      es = new EventSource(`${API}/legalitas/events`, { withCredentials: true });
      es.addEventListener('connected', () => setLiveConnected(true));
      es.addEventListener('legalitas_update', (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload?.vehicle?.id) {
            setVehicles((prev) => prev.map((v) => (v.id === payload.vehicle.id ? { ...v, ...payload.vehicle } : v)));
          }
        } catch {
          // ignore malformed payload
        }
        fetchRiwayat({ silent: true });
        if (activeTab === 'tco') {
          fetchTco(tcoYearFilter, { silent: true });
        }
      });
      es.onerror = () => setLiveConnected(false);
    } catch {
      // fallback ignore
    }

    return () => {
      if (es) es.close();
      setLiveConnected(false);
    };
  }, [activeTab, tcoYearFilter, fetchRiwayat, fetchTco, setVehicles]);

  // Sync native <dialog> untuk Modal Pembayaran
  useEffect(() => {
    const dialog = paymentDialogRef.current;
    if (!dialog) return;
    if (showModal) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [showModal]);

  // Sync native <dialog> untuk Modal Konfirmasi Hapus
  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (riwayatToDelete) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [riwayatToDelete]);

  // UX Guardrail: Pengecekan kelengkapan spesifikasi STNK sebelum cetak
  const handleCetakSurat = (kendaraan) => {
    const missing = [];
    if (!kendaraan.no_rangka) missing.push('No. Rangka');
    if (!kendaraan.no_mesin) missing.push('No. Mesin');
    if (!kendaraan.warna) missing.push('Warna');
    if (!kendaraan.isi_silinder) missing.push('Isi Silinder (cc)');

    if (missing.length > 0) {
      setIncompleteStnkVehicle(kendaraan);
      setErrorMsg(
        `Tidak dapat mencetak Surat SAMSAT untuk ${kendaraan.nomor_polisi}: data STNK belum lengkap (${missing.join(', ')}). Lengkapi melalui Tab Master Kendaraan → tombol Edit.`
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setIncompleteStnkVehicle(null);
    setErrorMsg('');
    setVehicleToCetak(kendaraan);
    setShowCetakSuratModal(true);
  };

  const handleUploadBuktiFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setModalError('');

    if (!ALLOWED_BUKTI_TYPES.includes(file.type)) {
      setModalError('Format file bukti pembayaran harus JPG, PNG, WEBP, atau PDF.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_BUKTI_BYTES) {
      setModalError('Ukuran file bukti pembayaran maksimal 4 MB.');
      event.target.value = '';
      return;
    }

    setUploadingBukti(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await axios.post(`${API}/legalitas/upload-bukti`, fd);
      setFormData((prev) => ({ ...prev, dokumenBuktiUrl: data.url || '' }));
    } catch (err) {
      setModalError(err.response?.data?.error || err.message || 'Gagal mengunggah file bukti.');
    } finally {
      setUploadingBukti(false);
      event.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    setModalError('');
    setErrorMsg('');
    setSuccessMsg('');

    if (!formData.vehicleId) {
      setModalError('Kendaraan wajib dipilih.');
      return;
    }

    const needsNewPlate = ['PLAT_5_TAHUN', 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN'].includes(formData.jenisPengurusan);
    if (needsNewPlate && !(formData.nomorPolisiBaru || '').trim()) {
      setModalError('Nomor Polisi baru wajib diisi untuk pergantian plat 5 tahunan.');
      return;
    }

    const rincianCleaned = formData.useRincian
      ? formData.rincianBiaya
          .map((item) => ({
            uraian: String(item.uraian || '').trim(),
            nominal: Math.max(0, Math.round(Number(item.nominal) || 0))
          }))
          .filter((item) => item.uraian.length > 0)
      : null;

    if (formData.useRincian && (!rincianCleaned || rincianCleaned.length === 0)) {
      setModalError('Minimal harus terdapat 1 baris uraian rincian biaya.');
      return;
    }

    const computedBiaya = rincianCleaned && rincianCleaned.length > 0
      ? rincianCleaned.reduce((sum, item) => sum + item.nominal, 0)
      : Number(formData.biayaPengurusan);

    if (Number.isNaN(computedBiaya) || computedBiaya < 0) {
      setModalError('Biaya pengurusan harus berupa angka 0 atau lebih.');
      return;
    }

    submitLockRef.current = true;
    setLoading(true);
    try {
      const payload = {
        vehicleId: formData.vehicleId,
        jenisPengurusan: formData.jenisPengurusan,
        nomorPolisiBaru: needsNewPlate ? (formData.nomorPolisiBaru || '').trim().toUpperCase() : null,
        tanggalPembayaran: formData.tanggalPembayaran,
        biayaPengurusan: computedBiaya,
        dokumenBuktiUrl: (formData.dokumenBuktiUrl || '').trim() || null,
        nomorDokumenBiaya: (formData.nomorDokumenBiaya || '').trim() || null,
        digunakanPada: (formData.digunakanPada || '').trim() || null,
        ...(formData.useRincian ? { rincianBiaya: rincianCleaned } : (editId ? { rincianBiaya: null } : {}))
      };

      const res = editId
        ? await axios.put(`${API}/legalitas/${editId}`, payload)
        : await axios.post(`${API}/legalitas`, payload);

      setSuccessMsg(res.data?.message || 'Pembayaran legalitas berhasil disimpan.');
      setTimeout(() => setSuccessMsg(''), 6000);
      setShowModal(false);
      setModalError('');
      fetchRiwayat({ silent: true });
      if (activeTab === 'tco') fetchTco(tcoYearFilter, { silent: true });

      if (res.data?.vehicle?.id) {
        const updatedVehicle = res.data.vehicle;
        setVehicles((prev) => prev.map((v) => (v.id === updatedVehicle.id ? { ...v, ...updatedVehicle } : v)));
      }
    } catch (err) {
      setModalError(err.response?.data?.error || err.message || 'Gagal menyimpan pembayaran.');
    } finally {
      submitLockRef.current = false;
      setLoading(false);
    }
  };

  const openDeleteModal = (record) => {
    setRiwayatToDelete(record);
    setDeleteConfirmText('');
    setDeleteError('');
  };

  const handleConfirmDelete = async () => {
    if (!riwayatToDelete || deletingRecord) return;
    if (deleteConfirmText.trim().toUpperCase() !== 'HAPUS') return;
    setDeletingRecord(true);
    setDeleteError('');
    try {
      await axios.delete(`${API}/legalitas/${riwayatToDelete.id}`);
      setRiwayat((prev) => prev.filter((r) => r.id !== riwayatToDelete.id));
      setSuccessMsg(`Riwayat pembayaran ${riwayatToDelete.vehicle?.nomor_polisi || ''} berhasil dihapus.`);
      setTimeout(() => setSuccessMsg(''), 5000);
      setRiwayatToDelete(null);
      setDeleteConfirmText('');
      if (activeTab === 'tco') fetchTco(tcoYearFilter, { silent: true });
    } catch (err) {
      setDeleteError(err.response?.data?.error || err.message || 'Gagal menghapus riwayat.');
    } finally {
      setDeletingRecord(false);
    }
  };

  const openModal = (riwayatData = null, prefillVehicle = null) => {
    setModalError('');
    if (riwayatData) {
      const yearStr = (riwayatData.tanggal_pembayaran || '').slice(0, 4) || String(new Date().getFullYear());
      const hasSavedRincian = Array.isArray(riwayatData.rincian_biaya) && riwayatData.rincian_biaya.length > 0;
      const existingPlate =
        riwayatData.vehicle?.nomor_polisi ||
        vehicles.find((v) => String(v.id) === String(riwayatData.vehicleId))?.nomor_polisi ||
        '';
      setEditId(riwayatData.id);
      setFormData({
        vehicleId: riwayatData.vehicleId,
        jenisPengurusan: riwayatData.jenis_pengurusan,
        nomorPolisiBaru: existingPlate,
        tanggalPembayaran: riwayatData.tanggal_pembayaran,
        biayaPengurusan: riwayatData.biaya_pengurusan,
        dokumenBuktiUrl: riwayatData.bukti_dokumen_url || '',
        nomorDokumenBiaya: riwayatData.nomor_dokumen_biaya || '',
        digunakanPada: riwayatData.digunakan_pada || '',
        useRincian: hasSavedRincian,
        rincianBiaya: hasSavedRincian
          ? riwayatData.rincian_biaya.map((item) => ({
              uraian: item?.uraian || '',
              nominal: Number(item?.nominal) || 0
            }))
          : buildDefaultFormRincian(yearStr, riwayatData.biaya_pengurusan)
      });
    } else {
      setEditId(null);
      const baseForm = createInitialForm();
      if (prefillVehicle) {
        const recommendedJenis = recommendJenisPengurusan(prefillVehicle);
        baseForm.vehicleId = prefillVehicle.id;
        baseForm.jenisPengurusan = recommendedJenis;
        baseForm.nomorPolisiBaru = prefillVehicle.nomor_polisi || '';
      }
      setFormData(baseForm);
    }
    setShowModal(true);
  };

  const urgentVehiclesAll = vehicles.filter((v) => v.status_legalitas === 'WARNING' || v.status_legalitas === 'EXPIRED');
  const expiredCount = urgentVehiclesAll.filter((v) => v.status_legalitas === 'EXPIRED').length;
  const warningCount = urgentVehiclesAll.filter((v) => v.status_legalitas === 'WARNING').length;

  const selectedFormVehicle = vehicles.find((v) => String(v.id) === String(formData.vehicleId)) || null;

  const tabClass = (tab) =>
    `cursor-pointer flex-1 py-2.5 sm:py-3 px-2 sm:px-4 text-center font-semibold text-xs sm:text-sm transition-all border-b-2 leading-tight ${
      activeTab === tab
        ? 'border-blue-600 text-blue-700 bg-blue-50'
        : 'border-transparent text-gray-500 hover:bg-gray-50 hover:text-gray-700'
    }`;

  return (
    <div className="bg-white rounded-lg sm:p-2">
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg sm:text-xl font-bold text-gray-800">Papan Kerja Pengurusan Legalitas</h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                liveConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-gray-100 text-gray-500 border-gray-200'
              }`}
              title={liveConnected ? 'Tersinkronisasi otomatis secara realtime' : 'Menghubungkan sinkronisasi realtime...'}
            >
              <span className={`w-2 h-2 rounded-full ${liveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`}></span>
              {liveConnected ? 'Live Sync' : 'Offline'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Kelola pajak tahunan, pergantian plat 5 tahunan, cetak surat SAMSAT, SPJ Excel, dan laporan TCO kendaraan dinas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="cursor-pointer bg-blue-600 text-white px-4 py-2.5 sm:py-2 rounded-lg font-bold hover:bg-blue-700 text-sm w-full sm:w-auto text-center shrink-0 shadow-xs"
        >
          + Proses Pembayaran
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded mb-4 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="font-bold">Perhatian</p>
            <p>{errorMsg}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {incompleteStnkVehicle && onEditVehicle && (
              <button
                type="button"
                onClick={() => {
                  const target = incompleteStnkVehicle;
                  setIncompleteStnkVehicle(null);
                  setErrorMsg('');
                  onEditVehicle(target);
                }}
                className="cursor-pointer bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap"
              >
                Lengkapi STNK ({incompleteStnkVehicle.nomor_polisi}) &rarr;
              </button>
            )}
            <button
              type="button"
              onClick={() => { setErrorMsg(''); setIncompleteStnkVehicle(null); }}
              className="cursor-pointer text-red-600 hover:text-red-900 font-bold text-lg leading-none px-1"
              aria-label="Tutup peringatan"
            >
              &times;
            </button>
          </div>
        </div>
      )}

      {successMsg && (
        <div role="status" className="bg-green-50 border-l-4 border-green-500 text-green-800 p-3 rounded mb-4 text-sm flex justify-between items-center gap-2">
          <div>
            <p className="font-bold">Berhasil</p>
            <p>{successMsg}</p>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            className="cursor-pointer text-green-700 hover:text-green-900 font-bold text-xl leading-none shrink-0"
            aria-label="Tutup pemberitahuan"
          >
            &times;
          </button>
        </div>
      )}

      <div className="flex border-b mb-4" role="tablist" aria-label="Sub-tab Pengurusan Legalitas">
        <button type="button" role="tab" aria-selected={activeTab === 'jatuh-tempo'} onClick={() => setActiveTab('jatuh-tempo')} className={tabClass('jatuh-tempo')}>
          Jatuh Tempo ({urgentVehiclesAll.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'selesai'} onClick={() => setActiveTab('selesai')} className={tabClass('selesai')}>
          Selesai / Riwayat ({riwayat.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'tco'} onClick={() => setActiveTab('tco')} className={tabClass('tco')}>
          Laporan TCO
        </button>
      </div>

      {/* SUB-TAB 3: LAPORAN TCO */}
      {activeTab === 'tco' && (() => {
        const currentYearStr = String(new Date().getFullYear());
        const availableYears = tcoData?.availableYears?.length
          ? tcoData.availableYears
          : [currentYearStr];
        const rawItems = Array.isArray(tcoData?.items) ? tcoData.items : [];
        const query = tcoSearch.trim().toLowerCase();

        const filteredTco = rawItems
          .filter((row) => {
            if (!query) return true;
            const nopol = (row.vehicle?.nomor_polisi || '').toLowerCase();
            const merek = (row.vehicle?.merek_type || '').toLowerCase();
            const sopir = (row.vehicle?.nama_sopir || '').toLowerCase();
            return nopol.includes(query) || merek.includes(query) || sopir.includes(query);
          })
          .sort((a, b) => {
            if (tcoSort === 'grand_asc') return a.grandTotal - b.grandTotal;
            if (tcoSort === 'plate_asc') {
              return String(a.vehicle?.nomor_polisi || '').localeCompare(String(b.vehicle?.nomor_polisi || ''), 'id', { numeric: true });
            }
            return b.grandTotal - a.grandTotal;
          });

        const totalSpkFiltered = filteredTco.reduce((acc, r) => acc + (Number(r.totalSpk) || 0), 0);
        const totalLegFiltered = filteredTco.reduce((acc, r) => acc + (Number(r.totalLegalitas) || 0), 0);
        const grandTotalFiltered = totalSpkFiltered + totalLegFiltered;
        const tcoYearLabel = tcoYearFilter === 'ALL' ? 'Semua Tahun' : `Tahun ${tcoYearFilter}`;
        const hasTcoFilter = Boolean(query || tcoYearFilter !== currentYearStr || tcoSort !== 'grand_desc');
        const { items: paginatedTco, currentPage: safeTcoPage } = paginateItems(filteredTco, tcoPage);

        return (
          <div className="space-y-4">
            {/* Toolbar Filter TCO */}
            <div className="flex flex-col sm:flex-row gap-2 justify-between items-stretch sm:items-center bg-gray-50 p-3 rounded-xl border border-gray-200">
              <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2 flex-1">
                <select
                  aria-label="Filter Tahun Laporan TCO"
                  value={tcoYearFilter}
                  onChange={(e) => { setTcoYearFilter(e.target.value); setTcoPage(1); }}
                  className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm font-semibold bg-white focus:ring-2 focus:ring-blue-500"
                >
                  <option value="ALL">Semua Tahun</option>
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>Tahun {yr}</option>
                  ))}
                </select>
                <div className="relative flex-1 sm:max-w-xs">
                  <label htmlFor="tco-search-input" className="sr-only">Cari kendaraan di Laporan TCO</label>
                  <input
                    id="tco-search-input"
                    type="text"
                    value={tcoSearch}
                    onChange={(e) => { setTcoSearch(e.target.value); setTcoPage(1); }}
                    placeholder="Cari No. Polisi, Merek, atau Sopir..."
                    className="w-full pl-3 pr-8 py-1.5 text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {tcoSearch && (
                    <button
                      type="button"
                      onClick={() => { setTcoSearch(''); setTcoPage(1); }}
                      className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
                      aria-label="Hapus pencarian TCO"
                    >
                      ✕
                    </button>
                  )}
                </div>
                <select
                  aria-label="Urutkan Laporan TCO"
                  value={tcoSort}
                  onChange={(e) => { setTcoSort(e.target.value); setTcoPage(1); }}
                  className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white focus:ring-2 focus:ring-blue-500"
                >
                  <option value="grand_desc">Urut: Beban Tertinggi</option>
                  <option value="grand_asc">Urut: Beban Terendah</option>
                  <option value="plate_asc">Urut: No. Polisi (A-Z)</option>
                </select>
                {hasTcoFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setTcoYearFilter(currentYearStr);
                      setTcoSearch('');
                      setTcoSort('grand_desc');
                      setTcoPage(1);
                    }}
                    className="cursor-pointer px-3 py-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-300 hover:bg-gray-100 rounded-lg"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="text-xs text-gray-500 shrink-0">
                <strong className="text-gray-700">{filteredTco.length}</strong> kendaraan tercatat
              </div>
            </div>

            {/* 3 Kartu Ringkasan Total TCO */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70">
                <span className="block text-xs font-bold text-amber-800">Total Biaya Perbaikan SPK ({tcoYearLabel})</span>
                <span className="block text-xl font-extrabold text-gray-900 mt-1">
                  Rp {totalSpkFiltered.toLocaleString('id-ID')}
                </span>
                <span className="block text-[11px] text-gray-600 mt-0.5">
                  Dari SPK berstatus Selesai &amp; Arsip yang memiliki rincian biaya
                </span>
              </div>
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70">
                <span className="block text-xs font-bold text-emerald-800">Total Biaya Legalitas ({tcoYearLabel})</span>
                <span className="block text-xl font-extrabold text-gray-900 mt-1">
                  Rp {totalLegFiltered.toLocaleString('id-ID')}
                </span>
                <span className="block text-[11px] text-gray-600 mt-0.5">
                  Akumulasi pajak tahunan &amp; pergantian plat 5 tahunan
                </span>
              </div>
              <div className="p-4 rounded-xl border border-blue-800 bg-gradient-to-br from-blue-700 to-indigo-800 text-white">
                <span className="block text-xs font-bold text-blue-100">Grand Total Beban TCO ({tcoYearLabel})</span>
                <span className="block text-xl font-extrabold mt-1">
                  Rp {grandTotalFiltered.toLocaleString('id-ID')}
                </span>
                <span className="block text-[11px] text-blue-100 mt-0.5">
                  Gabungan biaya operasional pada {filteredTco.length} unit kendaraan
                </span>
              </div>
            </div>

            {loadingTco && !tcoData ? (
              <div className="p-8 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                Memuat kalkulasi Laporan TCO...
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="md:hidden space-y-3">
                  {filteredTco.length === 0 ? (
                    <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                      Belum ada beban biaya SPK maupun legalitas pada {tcoYearLabel.toLowerCase()}.
                    </div>
                  ) : (
                    paginatedTco.map(({ vehicle: v, totalSpk, spkCount, totalLegalitas, legalitasCount, grandTotal }) => (
                      <div key={v.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2">
                        <div className="flex justify-between items-start gap-2 border-b border-gray-100 pb-2">
                          <div>
                            <div className="font-bold text-sm text-gray-900 uppercase">{v.nomor_polisi}</div>
                            <div className="text-xs text-gray-500">{v.merek_type}</div>
                          </div>
                          <span className="text-xs font-bold text-red-700 bg-red-50 px-2.5 py-0.5 rounded-full border border-red-200">
                            Rp {grandTotal.toLocaleString('id-ID')}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-gray-400 block text-[11px]">Biaya SPK ({spkCount} trx)</span>
                            <span className={`font-semibold ${totalSpk > 0 ? 'text-gray-900' : 'text-gray-500'}`}>
                              Rp {totalSpk.toLocaleString('id-ID')}
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-400 block text-[11px]">Biaya Legalitas ({legalitasCount} trx)</span>
                            <span className="font-semibold text-gray-900">Rp {totalLegalitas.toLocaleString('id-ID')}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm text-gray-600">
                    <thead className="bg-gray-50 border-b text-gray-700">
                      <tr>
                        <th scope="col" className="p-3 whitespace-nowrap">No. Polisi</th>
                        <th scope="col" className="p-3">Merek / Type</th>
                        <th scope="col" className="p-3 whitespace-nowrap">Total Biaya SPK</th>
                        <th scope="col" className="p-3 whitespace-nowrap">Total Biaya Legalitas</th>
                        <th scope="col" className="p-3 whitespace-nowrap">Grand Total Beban</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedTco.map(({ vehicle: v, totalSpk, spkCount, spkWithCostCount, totalLegalitas, legalitasCount, grandTotal }) => (
                        <tr key={v.id} className="border-b hover:bg-gray-50">
                          <td className="p-3 font-bold text-gray-900 whitespace-nowrap">{v.nomor_polisi}</td>
                          <td className="p-3 text-gray-700">{v.merek_type}</td>
                          <td className="p-3 whitespace-nowrap">
                            <div className={totalSpk > 0 ? 'font-semibold text-gray-900' : 'text-gray-500'}>
                              Rp {totalSpk.toLocaleString('id-ID')}
                            </div>
                            <div className="text-[11px] text-gray-400">
                              {spkCount > 0
                                ? `${spkCount} SPK selesai${spkWithCostCount === 0 ? ' (biaya belum diisi)' : ''}`
                                : 'Belum ada SPK selesai'}
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <div className="font-semibold text-gray-900">Rp {totalLegalitas.toLocaleString('id-ID')}</div>
                            <div className="text-[11px] text-gray-400">{legalitasCount} transaksi</div>
                          </td>
                          <td className="p-3 font-bold text-red-700 whitespace-nowrap">
                            Rp {grandTotal.toLocaleString('id-ID')}
                          </td>
                        </tr>
                      ))}
                      {filteredTco.length === 0 && (
                        <tr>
                          <td colSpan="5" className="p-8 text-center text-gray-500">
                            Belum ada beban biaya SPK maupun legalitas pada {tcoYearLabel.toLowerCase()}.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  currentPage={safeTcoPage}
                  totalItems={filteredTco.length}
                  onPageChange={setTcoPage}
                />
              </>
            )}
          </div>
        );
      })()}

      {/* SUB-TAB 1: JATUH TEMPO */}
      {activeTab === 'jatuh-tempo' && (() => {
        const query = jatuhTempoSearch.trim().toLowerCase();
        const filteredUrgent = urgentVehiclesAll.filter((v) => {
          if (jatuhTempoStatusFilter !== 'ALL' && v.status_legalitas !== jatuhTempoStatusFilter) {
            return false;
          }
          if (!query) return true;
          return (
            (v.nomor_polisi || '').toLowerCase().includes(query) ||
            (v.merek_type || '').toLowerCase().includes(query) ||
            (v.nama_sopir || '').toLowerCase().includes(query)
          );
        });
        const hasUrgentFilter = Boolean(query || jatuhTempoStatusFilter !== 'ALL');
        const { items: paginatedUrgent, currentPage: safeJatuhTempoPage } = paginateItems(filteredUrgent, jatuhTempoPage);

        return (
          <div>
            {/* Filter & Pencarian Jatuh Tempo */}
            <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-2.5 mb-4 bg-gray-50 p-3 rounded-xl border border-gray-200">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => { setJatuhTempoStatusFilter('ALL'); setJatuhTempoPage(1); }}
                  className={`cursor-pointer px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    jatuhTempoStatusFilter === 'ALL'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  Semua ({urgentVehiclesAll.length})
                </button>
                <button
                  type="button"
                  onClick={() => { setJatuhTempoStatusFilter('EXPIRED'); setJatuhTempoPage(1); }}
                  className={`cursor-pointer px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    jatuhTempoStatusFilter === 'EXPIRED'
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                  }`}
                >
                  EXPIRED ({expiredCount})
                </button>
                <button
                  type="button"
                  onClick={() => { setJatuhTempoStatusFilter('WARNING'); setJatuhTempoPage(1); }}
                  className={`cursor-pointer px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    jatuhTempoStatusFilter === 'WARNING'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  WARNING ({warningCount})
                </button>
              </div>
              <div className="relative w-full md:w-80">
                <label htmlFor="jatuh-tempo-search" className="sr-only">Cari kendaraan jatuh tempo</label>
                <input
                  id="jatuh-tempo-search"
                  type="text"
                  value={jatuhTempoSearch}
                  onChange={(e) => { setJatuhTempoSearch(e.target.value); setJatuhTempoPage(1); }}
                  placeholder="Cari No. Polisi, Merek, atau Sopir..."
                  className="w-full pl-3 pr-8 py-1.5 text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {jatuhTempoSearch && (
                  <button
                    type="button"
                    onClick={() => { setJatuhTempoSearch(''); setJatuhTempoPage(1); }}
                    className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
                    aria-label="Hapus pencarian jatuh tempo"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Mobile Card List (< md) */}
            <div className="md:hidden space-y-3">
              {filteredUrgent.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                  {hasUrgentFilter ? (
                    <div className="space-y-2">
                      <p>Tidak ada kendaraan jatuh tempo yang cocok dengan filter.</p>
                      <button
                        type="button"
                        onClick={() => { setJatuhTempoSearch(''); setJatuhTempoStatusFilter('ALL'); setJatuhTempoPage(1); }}
                        className="cursor-pointer text-xs font-semibold text-blue-600 underline"
                      >
                        Reset Filter
                      </button>
                    </div>
                  ) : (
                    'Semua kendaraan dalam kondisi pajak aman.'
                  )}
                </div>
              ) : (
                paginatedUrgent.map(v => (
                  <div key={v.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2.5">
                    <div className="flex items-start justify-between gap-2 pb-2 border-b border-gray-100">
                      <div>
                        <div className="font-bold text-sm text-gray-900 uppercase">{v.nomor_polisi}</div>
                        <div className="text-xs text-gray-500">{v.merek_type}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${v.status_legalitas === 'EXPIRED' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>
                        {v.status_legalitas}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-gray-400 block text-[11px]">Jatuh Tempo Pajak (1 Thn)</span>
                        <DateStatusCell dateStr={v.tgl_jatuh_tempo_pajak} />
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[11px]">Jatuh Tempo STNK (5 Thn)</span>
                        <DateStatusCell dateStr={v.tgl_jatuh_tempo_stnk} />
                      </div>
                    </div>
                    <div className="flex gap-2 pt-2 border-t border-gray-100">
                      <button
                        type="button"
                        onClick={() => handleCetakSurat(v)}
                        className="cursor-pointer flex-1 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 px-3 py-2 rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <IconDoc /> Cetak Surat SAMSAT
                      </button>
                      <button
                        type="button"
                        onClick={() => openModal(null, v)}
                        className="cursor-pointer bg-green-600 text-white hover:bg-green-700 px-4 py-2 rounded-lg font-semibold text-xs transition-colors"
                      >
                        Bayar
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-600">
                <thead className="bg-gray-50 border-b text-gray-700">
                  <tr>
                    <th scope="col" className="p-3 whitespace-nowrap">No. Polisi</th>
                    <th scope="col" className="p-3">Merek / Type</th>
                    <th scope="col" className="p-3 whitespace-nowrap">Jatuh Tempo Pajak (1 Thn)</th>
                    <th scope="col" className="p-3 whitespace-nowrap">Jatuh Tempo STNK (5 Thn)</th>
                    <th scope="col" className="p-3 whitespace-nowrap">Status</th>
                    <th scope="col" className="p-3 text-center whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedUrgent.map(v => (
                    <tr key={v.id} className="border-b hover:bg-gray-50">
                      <td className="p-3 font-bold text-gray-900 whitespace-nowrap">{v.nomor_polisi}</td>
                      <td className="p-3 text-gray-700">{v.merek_type}</td>
                      <td className="p-3"><DateStatusCell dateStr={v.tgl_jatuh_tempo_pajak} /></td>
                      <td className="p-3"><DateStatusCell dateStr={v.tgl_jatuh_tempo_stnk} /></td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${v.status_legalitas === 'EXPIRED' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-800'}`}>
                          {v.status_legalitas}
                        </span>
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCetakSurat(v)}
                            className="cursor-pointer bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 px-2.5 py-1.5 rounded-lg font-semibold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            title="Cetak Surat Rekomendasi & Kuasa SAMSAT"
                          >
                            <IconDoc />
                            <span>Cetak Surat SAMSAT</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal(null, v)}
                            className="cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700 px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors whitespace-nowrap"
                          >
                            Bayar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredUrgent.length === 0 && (
                    <tr>
                      <td colSpan="6" className="p-8 text-center text-gray-500">
                        {hasUrgentFilter ? (
                          <div className="space-y-2">
                            <p className="font-medium text-gray-700">Tidak ada kendaraan jatuh tempo yang sesuai dengan filter.</p>
                            <button
                              type="button"
                              onClick={() => { setJatuhTempoSearch(''); setJatuhTempoStatusFilter('ALL'); setJatuhTempoPage(1); }}
                              className="cursor-pointer text-xs font-semibold text-blue-600 hover:text-blue-800 underline"
                            >
                              Reset Filter &amp; Pencarian
                            </button>
                          </div>
                        ) : (
                          'Semua kendaraan dalam kondisi pajak aman.'
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={safeJatuhTempoPage}
              totalItems={filteredUrgent.length}
              onPageChange={setJatuhTempoPage}
              filterSuffix={hasUrgentFilter ? (
                <span className="text-xs text-gray-500 ml-1">
                  (difilter dari {urgentVehiclesAll.length} kendaraan jatuh tempo)
                </span>
              ) : null}
            />
          </div>
        );
      })()}

      {/* SUB-TAB 2: SELESAI (RIWAYAT) */}
      {activeTab === 'selesai' && (() => {
        const currentYearStr = String(new Date().getFullYear());
        const yearsSet = new Set([currentYearStr]);
        for (const r of riwayat) {
          const y = String(r.tanggal_pembayaran || '').slice(0, 4);
          if (/^\d{4}$/.test(y)) yearsSet.add(y);
        }
        const availableYears = [...yearsSet].sort((a, b) => b.localeCompare(a));

        const keyword = riwayatSearch.trim().toLowerCase();
        const isFiltered = Boolean(keyword || riwayatJenisFilter !== 'ALL' || riwayatYearFilter !== currentYearStr);

        const yearScopedRiwayat = riwayat.filter(r => {
          if (riwayatYearFilter !== 'ALL' && !String(r.tanggal_pembayaran || '').startsWith(riwayatYearFilter)) {
            return false;
          }
          if (!keyword) return true;
          const nopol = (r.vehicle?.nomor_polisi || '').toLowerCase();
          const merek = (r.vehicle?.merek_type || '').toLowerCase();
          const jenisLabel = (JENIS_PENGURUSAN_LABELS[r.jenis_pengurusan] || '').toLowerCase();
          return nopol.includes(keyword) || merek.includes(keyword) || jenisLabel.includes(keyword);
        });

        const filteredRiwayat = yearScopedRiwayat.filter(r => (
          riwayatJenisFilter === 'ALL' || r.jenis_pengurusan === riwayatJenisFilter
        ));
        const { items: paginatedRiwayat, currentPage: safeRiwayatPage } = paginateItems(filteredRiwayat, riwayatPage);

        return (
          <div>
            <div className="flex flex-col sm:flex-row gap-2 justify-between items-stretch sm:items-center mb-4">
              <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2 flex-1">
                <select
                  aria-label="Filter Tahun Pembayaran"
                  value={riwayatYearFilter}
                  onChange={e => {
                    setRiwayatYearFilter(e.target.value);
                    setRiwayatPage(1);
                  }}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm font-semibold bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="ALL">Semua Tahun</option>
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>Tahun {yr}</option>
                  ))}
                </select>
                <div className="relative w-full sm:max-w-xs">
                  <label htmlFor="riwayat-search-input" className="sr-only">Cari riwayat pembayaran legalitas</label>
                  <input
                    id="riwayat-search-input"
                    type="text"
                    value={riwayatSearch}
                    onChange={e => {
                      setRiwayatSearch(e.target.value);
                      setRiwayatPage(1);
                    }}
                    placeholder="Cari No. Polisi atau merek kendaraan..."
                    className="border border-gray-300 rounded-lg pl-3 pr-8 py-2 text-sm w-full focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  {riwayatSearch && (
                    <button
                      type="button"
                      onClick={() => { setRiwayatSearch(''); setRiwayatPage(1); }}
                      className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
                      aria-label="Hapus pencarian riwayat"
                    >
                      ✕
                    </button>
                  )}
                </div>
                <select
                  aria-label="Filter Jenis Pengurusan"
                  value={riwayatJenisFilter}
                  onChange={e => {
                    setRiwayatJenisFilter(e.target.value);
                    setRiwayatPage(1);
                  }}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="ALL">Semua Jenis Pengurusan</option>
                  {Object.entries(JENIS_PENGURUSAN_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
                {isFiltered && (
                  <button
                    type="button"
                    onClick={() => {
                      setRiwayatSearch('');
                      setRiwayatYearFilter(currentYearStr);
                      setRiwayatJenisFilter('ALL');
                      setRiwayatPage(1);
                    }}
                    className="cursor-pointer px-3 py-2 text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
            </div>

            <LegalitasCostAnalytics
              records={yearScopedRiwayat}
              selectedYear={riwayatYearFilter}
              selectedJenis={riwayatJenisFilter}
              onSelectJenis={(jenis) => {
                setRiwayatJenisFilter(jenis);
                setRiwayatPage(1);
              }}
            />

            {/* Mobile Card List (< md) */}
            <div className="md:hidden space-y-3">
              {filteredRiwayat.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                  {isFiltered ? 'Tidak ada riwayat pembayaran yang cocok dengan filter.' : 'Belum ada riwayat pembayaran.'}
                </div>
              ) : (
                paginatedRiwayat.map(r => (
                  <div key={r.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2">
                    <div className="flex items-start justify-between gap-2 pb-2 border-b border-gray-100">
                      <div>
                        <div className="font-bold text-sm text-gray-900 uppercase">{r.vehicle?.nomor_polisi || '-'}</div>
                        <div className="text-xs text-gray-500">{r.tanggal_pembayaran}</div>
                      </div>
                      <span className="font-bold text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                        Rp {(Number(r.biaya_pengurusan) || 0).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="text-xs text-gray-700">
                      <span className="text-gray-400 block text-[11px]">Jenis Pengurusan</span>
                      <span className="font-medium">{JENIS_PENGURUSAN_LABELS[r.jenis_pengurusan] || r.jenis_pengurusan}</span>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100 items-center">
                      {r.bukti_dokumen_url && (
                        <a
                          href={r.bukti_dokumen_url}
                          target="_blank"
                          rel="noreferrer"
                          className="bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <IconDoc /> Lihat Bukti
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRiwayatForExcel(r);
                          setShowExportExcelModal(true);
                        }}
                        className="cursor-pointer bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <IconSpreadsheet /> Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => openModal(r)}
                        className="cursor-pointer flex-1 bg-gray-100 hover:bg-green-50 text-gray-700 hover:text-green-700 border border-gray-200 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1"
                        aria-label={`Edit pembayaran ${r.vehicle?.nomor_polisi || ''}`}
                      >
                        <IconEdit /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => openDeleteModal(r)}
                        className="cursor-pointer flex-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1"
                        aria-label={`Hapus pembayaran ${r.vehicle?.nomor_polisi || ''}`}
                      >
                        <IconTrash /> Hapus
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-600">
                <thead className="bg-gray-50 border-b text-gray-700">
                  <tr>
                    <th scope="col" className="p-3 whitespace-nowrap">Tgl Pembayaran</th>
                    <th scope="col" className="p-3 whitespace-nowrap">No. Polisi</th>
                    <th scope="col" className="p-3">Jenis Pengurusan</th>
                    <th scope="col" className="p-3 whitespace-nowrap">Biaya</th>
                    <th scope="col" className="p-3 text-center whitespace-nowrap">Bukti Dokumen</th>
                    <th scope="col" className="p-3 text-center whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRiwayat.map(r => (
                    <tr key={r.id} className="border-b hover:bg-gray-50">
                      <td className="p-3 whitespace-nowrap">{r.tanggal_pembayaran}</td>
                      <td className="p-3 font-bold text-gray-900 whitespace-nowrap">{r.vehicle?.nomor_polisi || '-'}</td>
                      <td className="p-3">{JENIS_PENGURUSAN_LABELS[r.jenis_pengurusan] || r.jenis_pengurusan}</td>
                      <td className="p-3 font-semibold text-gray-800 whitespace-nowrap">
                        Rp {(Number(r.biaya_pengurusan) || 0).toLocaleString('id-ID')}
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        {r.bukti_dokumen_url ? (
                          <a
                            href={r.bukti_dokumen_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 text-xs font-semibold"
                          >
                            <IconDoc /> Lihat
                          </a>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setRiwayatForExcel(r);
                              setShowExportExcelModal(true);
                            }}
                            className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition-colors"
                            title="Export Excel Rincian Biaya SPJ (.xlsx)"
                          >
                            <IconSpreadsheet /> Excel
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal(r)}
                            className="cursor-pointer p-2 rounded-md text-gray-600 hover:text-green-700 hover:bg-green-50 transition-colors"
                            title="Edit Riwayat Pembayaran"
                            aria-label={`Edit pembayaran ${r.vehicle?.nomor_polisi || ''}`}
                          >
                            <IconEdit />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteModal(r)}
                            className="cursor-pointer p-2 rounded-md text-gray-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                            title="Hapus Riwayat Pembayaran"
                            aria-label={`Hapus pembayaran ${r.vehicle?.nomor_polisi || ''}`}
                          >
                            <IconTrash />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredRiwayat.length === 0 && (
                    <tr>
                      <td colSpan="6" className="p-8 text-center text-gray-500">
                        {isFiltered ? 'Tidak ada riwayat pembayaran yang cocok dengan filter.' : 'Belum ada riwayat pembayaran.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={safeRiwayatPage}
              totalItems={filteredRiwayat.length}
              onPageChange={setRiwayatPage}
              filterSuffix={isFiltered ? (
                <span className="text-xs text-gray-500 ml-1">
                  (difilter dari total {riwayat.length} riwayat)
                </span>
              ) : null}
            />
          </div>
        );
      })()}

      {/* Modal Pembayaran Pajak / Legalitas (Native Dialog) */}
      <dialog
        ref={paymentDialogRef}
        aria-labelledby="legalitas-modal-title"
        onCancel={(e) => {
          if (loading || uploadingBukti) {
            e.preventDefault();
            return;
          }
          setShowModal(false);
          setModalError('');
        }}
        className={`m-auto p-0 rounded-xl w-[calc(100%-2rem)] ${formData.useRincian ? 'max-w-xl' : 'max-w-md'} shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs`}
      >
        {showModal && (
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
              <div>
                <h1 id="legalitas-modal-title" className="text-lg font-bold text-gray-900">
                  {editId ? 'Edit Pembayaran Legalitas' : 'Proses Pembayaran Legalitas'}
                </h1>
                <p className="text-xs text-gray-500 mt-0.5">
                  {editId
                    ? 'Perbarui data transaksi pembayaran pajak/STNK.'
                    : 'Catat pembayaran pajak 1 tahunan atau pergantian plat 5 tahunan.'}
                </p>
              </div>
              <button
                type="button"
                disabled={loading || uploadingBukti}
                onClick={() => { setShowModal(false); setModalError(''); }}
                className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none disabled:opacity-50"
                aria-label="Tutup modal pembayaran"
              >
                ✕
              </button>
            </div>

            {modalError && (
              <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4 leading-relaxed">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label htmlFor="legalitas-vehicle" className="block text-xs font-semibold mb-1 text-gray-700">
                  Pilih Kendaraan <span className="text-red-500">*</span>
                </label>
                <Select
                  inputId="legalitas-vehicle"
                  options={vehicles.map(v => ({ value: v.id, label: `${v.nomor_polisi} - ${v.merek_type}` }))}
                  value={vehicles.map(v => ({ value: v.id, label: `${v.nomor_polisi} - ${v.merek_type}` })).find(opt => opt.value.toString() === formData.vehicleId?.toString()) || null}
                  onChange={selected => {
                    const nextId = selected ? selected.value : '';
                    const found = vehicles.find((v) => String(v.id) === String(nextId));
                    setFormData((prev) => ({
                      ...prev,
                      vehicleId: nextId,
                      ...(!editId && found
                        ? {
                            jenisPengurusan: recommendJenisPengurusan(found),
                            nomorPolisiBaru: found.nomor_polisi || ''
                          }
                        : {})
                    }));
                  }}
                  placeholder="-- Cari/Pilih Kendaraan --"
                  isClearable={!editId}
                  isDisabled={Boolean(editId) || loading}
                  maxMenuHeight={220}
                  menuPlacement="auto"
                  styles={{
                    control: (base) => ({ ...base, minHeight: '40px', borderRadius: '0.5rem', borderColor: '#d1d5db' })
                  }}
                />
                {editId && (
                  <p className="text-[11px] text-gray-500 mt-1">
                    Unit kendaraan dikunci saat edit untuk mencegah riwayat berpindah ke kendaraan lain.
                  </p>
                )}
              </div>

              {selectedFormVehicle && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs grid grid-cols-2 gap-2">
                  <div>
                    <span className="block text-[11px] text-gray-500">Jatuh Tempo Pajak (1 Thn)</span>
                    <DateStatusCell dateStr={selectedFormVehicle.tgl_jatuh_tempo_pajak} />
                  </div>
                  <div>
                    <span className="block text-[11px] text-gray-500">Jatuh Tempo STNK (5 Thn)</span>
                    <DateStatusCell dateStr={selectedFormVehicle.tgl_jatuh_tempo_stnk} />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="legalitas-jenis" className="block text-xs font-semibold mb-1 text-gray-700">
                  Jenis Pengurusan <span className="text-red-500">*</span>
                </label>
                <select
                  id="legalitas-jenis"
                  disabled={loading}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  value={formData.jenisPengurusan}
                  onChange={e => {
                    const nextJenis = e.target.value;
                    setFormData((prev) => ({
                      ...prev,
                      jenisPengurusan: nextJenis,
                      nomorPolisiBaru:
                        prev.nomorPolisiBaru ||
                        selectedFormVehicle?.nomor_polisi ||
                        ''
                    }));
                  }}
                >
                  <option value="PAJAK_1_TAHUN">Pajak Tahunan (1 Tahun)</option>
                  <option value="PLAT_5_TAHUN">Pergantian Plat (5 Tahun)</option>
                  <option value="PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN">Pajak Tahunan (1 Tahun) dan Pergantian Plat (5 Tahun)</option>
                </select>
              </div>

              {['PLAT_5_TAHUN', 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN'].includes(formData.jenisPengurusan) && (
                <div>
                  <label htmlFor="legalitas-plat-baru" className="block text-xs font-semibold mb-1 text-gray-700">
                    Nomor Polisi Baru <span className="text-red-500">*</span>
                  </label>
                  <p id="legalitas-plat-hint" className="text-[11px] text-gray-500 mb-1">
                    Biarkan tetap sama jika nomor polisi tidak berubah, atau masukkan plat baru.
                  </p>
                  <input
                    id="legalitas-plat-baru"
                    type="text"
                    required
                    disabled={loading}
                    aria-describedby="legalitas-plat-hint"
                    placeholder="Contoh: DD 1234 XY"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 uppercase"
                    value={formData.nomorPolisiBaru}
                    onChange={e => setFormData({ ...formData, nomorPolisiBaru: e.target.value.toUpperCase() })}
                  />
                </div>
              )}

              <div>
                <label htmlFor="legalitas-tgl" className="block text-xs font-semibold mb-1 text-gray-700">
                  Tanggal Pembayaran <span className="text-red-500">*</span>
                </label>
                <input
                  id="legalitas-tgl"
                  type="date"
                  required
                  disabled={loading}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  value={formData.tanggalPembayaran}
                  onChange={e => setFormData({ ...formData, tanggalPembayaran: e.target.value })}
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="legalitas-biaya" className="block text-xs font-semibold text-gray-700">
                    Biaya Pengurusan (Rp) <span className="text-red-500">*</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={loading}
                      checked={Boolean(formData.useRincian)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const yearStr = (formData.tanggalPembayaran || '').slice(0, 4) || String(new Date().getFullYear());
                        setFormData((prev) => ({
                          ...prev,
                          useRincian: checked,
                          rincianBiaya:
                            prev.rincianBiaya && prev.rincianBiaya.length > 0
                              ? prev.rincianBiaya
                              : buildDefaultFormRincian(yearStr, prev.biayaPengurusan)
                        }));
                      }}
                      className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    Rinci komponen biaya
                  </label>
                </div>

                {!formData.useRincian ? (
                  <input
                    id="legalitas-biaya"
                    type="number"
                    required
                    min="0"
                    disabled={loading}
                    placeholder="Misal: 3500000"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    value={formData.biayaPengurusan}
                    onChange={e => setFormData({ ...formData, biayaPengurusan: e.target.value === '' ? '' : (parseInt(e.target.value, 10) || 0) })}
                  />
                ) : (
                  <div className="border border-emerald-200 bg-emerald-50/40 rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-gray-600">Daftar Rincian Item Biaya</span>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            rincianBiaya: [...(prev.rincianBiaya || []), { uraian: '', nominal: 0 }]
                          }))
                        }
                        className="cursor-pointer text-[11px] font-semibold text-emerald-700 bg-white border border-emerald-200 px-2 py-1 rounded hover:bg-emerald-50"
                      >
                        + Baris
                      </button>
                    </div>

                    {(formData.rincianBiaya || []).map((item, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                        <input
                          type="text"
                          required
                          disabled={loading}
                          placeholder="Uraian biaya"
                          className="col-span-7 bg-white border rounded px-2 py-1 text-xs"
                          value={item.uraian}
                          onChange={(e) => {
                            const updated = formData.rincianBiaya.map((row, rIdx) =>
                              rIdx === idx ? { ...row, uraian: e.target.value } : row
                            );
                            setFormData((prev) => ({ ...prev, rincianBiaya: updated }));
                          }}
                        />
                        <input
                          type="number"
                          min="0"
                          disabled={loading}
                          className="col-span-4 bg-white border rounded px-2 py-1 text-xs text-right font-mono"
                          value={item.nominal}
                          onChange={(e) => {
                            const val = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0);
                            const updated = formData.rincianBiaya.map((row, rIdx) =>
                              rIdx === idx ? { ...row, nominal: val } : row
                            );
                            const sum = updated.reduce((acc, row) => acc + (Number(row.nominal) || 0), 0);
                            setFormData((prev) => ({ ...prev, rincianBiaya: updated, biayaPengurusan: sum }));
                          }}
                        />
                        <button
                          type="button"
                          disabled={loading || formData.rincianBiaya.length <= 1}
                          onClick={() => {
                            const updated = formData.rincianBiaya.filter((_, rIdx) => rIdx !== idx);
                            const sum = updated.reduce((acc, row) => acc + (Number(row.nominal) || 0), 0);
                            setFormData((prev) => ({ ...prev, rincianBiaya: updated, biayaPengurusan: sum }));
                          }}
                          className="cursor-pointer col-span-1 text-red-500 hover:text-red-700 disabled:opacity-30 text-xs font-bold text-center"
                          aria-label={`Hapus baris rincian ${idx + 1}`}
                        >
                          ✕
                        </button>
                      </div>
                    ))}

                    <div className="pt-1.5 border-t border-emerald-200 flex justify-between items-center text-xs font-bold text-gray-800">
                      <span>Total Otomatis</span>
                      <span>
                        Rp{' '}
                        {(formData.rincianBiaya || [])
                          .reduce((acc, row) => acc + (Number(row.nominal) || 0), 0)
                          .toLocaleString('id-ID')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <input
                        type="text"
                        disabled={loading}
                        placeholder="No. Dokumen SPJ (opsional)"
                        className="bg-white border rounded px-2 py-1 text-xs"
                        value={formData.nomorDokumenBiaya}
                        onChange={(e) => setFormData({ ...formData, nomorDokumenBiaya: e.target.value })}
                      />
                      <input
                        type="text"
                        disabled={loading}
                        placeholder="Digunakan pada (misal: Kantor Pusat)"
                        className="bg-white border rounded px-2 py-1 text-xs"
                        value={formData.digunakanPada}
                        onChange={(e) => setFormData({ ...formData, digunakanPada: e.target.value })}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Bukti Pembayaran: Upload langsung + Opsi URL */}
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="legalitas-bukti-url" className="block text-xs font-semibold text-gray-700">
                    Bukti Pembayaran / SKPD / Kwitansi (Opsional)
                  </label>
                  <input
                    ref={buktiFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={handleUploadBuktiFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={loading || uploadingBukti}
                    onClick={() => buktiFileInputRef.current?.click()}
                    className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold disabled:opacity-50"
                  >
                    <IconUpload />
                    <span>{uploadingBukti ? 'Mengunggah...' : 'Unggah File'}</span>
                  </button>
                </div>
                <p id="legalitas-bukti-hint" className="text-[11px] text-gray-500">
                  Unggah foto/PDF (maks. 4 MB) agar tersimpan otomatis, atau tempel tautan dokumen eksternal (https://...).
                </p>
                <input
                  id="legalitas-bukti-url"
                  type="url"
                  disabled={loading || uploadingBukti}
                  aria-describedby="legalitas-bukti-hint"
                  placeholder="https://..."
                  className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  value={formData.dokumenBuktiUrl}
                  onChange={e => setFormData({ ...formData, dokumenBuktiUrl: e.target.value })}
                />
                {formData.dokumenBuktiUrl && (
                  <div className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-md px-2.5 py-1.5 text-xs">
                    <a
                      href={formData.dokumenBuktiUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-700 hover:underline font-medium truncate"
                    >
                      Lihat file bukti terlampir
                    </a>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, dokumenBuktiUrl: '' }))}
                      className="cursor-pointer text-red-600 hover:text-red-800 font-semibold shrink-0"
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-3 border-t">
                <button
                  type="button"
                  disabled={loading || uploadingBukti}
                  onClick={() => { setShowModal(false); setModalError(''); }}
                  className="cursor-pointer w-full sm:w-auto px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium text-sm disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading || uploadingBukti}
                  className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto bg-blue-600 text-white px-5 py-2 rounded-lg font-bold hover:bg-blue-700 disabled:opacity-50 text-sm"
                >
                  {loading ? 'Menyimpan...' : 'Simpan Pembayaran'}
                </button>
              </div>
            </form>
          </div>
        )}
      </dialog>

      {/* Modal Konfirmasi Hapus Riwayat Pembayaran (Native Dialog + Ketik HAPUS) */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby="legalitas-delete-title"
        onCancel={(e) => {
          if (deletingRecord) {
            e.preventDefault();
            return;
          }
          setRiwayatToDelete(null);
          setDeleteError('');
        }}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-md shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {riwayatToDelete && (
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 pb-3 border-b mb-4">
              <div>
                <h1 id="legalitas-delete-title" className="text-lg font-bold text-red-700">
                  Konfirmasi Hapus Riwayat Legalitas
                </h1>
                <p className="text-xs text-gray-500 mt-0.5">
                  Penghapusan transaksi memengaruhi total biaya tahunan &amp; Laporan TCO.
                </p>
              </div>
              <button
                type="button"
                disabled={deletingRecord}
                onClick={() => { setRiwayatToDelete(null); setDeleteError(''); }}
                className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
                aria-label="Tutup modal hapus riwayat"
              >
                ✕
              </button>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 mb-4 text-xs space-y-1">
              <p><span className="text-gray-500">No. Polisi:</span> <strong className="text-gray-900">{riwayatToDelete.vehicle?.nomor_polisi || '-'}</strong></p>
              <p><span className="text-gray-500">Tanggal Pembayaran:</span> <strong className="text-gray-800">{riwayatToDelete.tanggal_pembayaran || '-'}</strong></p>
              <p><span className="text-gray-500">Jenis Pengurusan:</span> <strong className="text-gray-800">{JENIS_PENGURUSAN_LABELS[riwayatToDelete.jenis_pengurusan] || riwayatToDelete.jenis_pengurusan}</strong></p>
              <p><span className="text-gray-500">Nominal Biaya:</span> <strong className="text-red-700">Rp {(Number(riwayatToDelete.biaya_pengurusan) || 0).toLocaleString('id-ID')}</strong></p>
            </div>

            <div className="bg-blue-50 border-l-4 border-blue-600 text-blue-900 p-3 rounded text-xs mb-4 leading-relaxed">
              <strong>Jejak Audit Keuangan:</strong> Snapshot lengkap transaksi ini akan tetap dicatat pada Tab <strong>Log Aktivitas</strong>. Gunakan tombol <strong>Edit</strong> jika hanya ingin mengoreksi nominal atau tanggal.
            </div>

            {deleteError && (
              <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-xs mb-4 leading-relaxed">
                {deleteError}
              </div>
            )}

            <div className="mb-5">
              <label htmlFor="delete-legalitas-confirm" className="block text-xs font-semibold text-gray-700 mb-1">
                Ketik <code className="bg-red-50 text-red-700 px-1.5 py-0.5 rounded font-bold">HAPUS</code> untuk mengonfirmasi:
              </label>
              <input
                id="delete-legalitas-confirm"
                type="text"
                autoComplete="off"
                value={deleteConfirmText}
                onChange={(e) => {
                  setDeleteConfirmText(e.target.value);
                  if (deleteError) setDeleteError('');
                }}
                placeholder="Ketik HAPUS"
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm uppercase focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                autoFocus
                disabled={deletingRecord}
                onClick={() => { setRiwayatToDelete(null); setDeleteError(''); }}
                className="cursor-pointer w-full sm:w-auto px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium text-gray-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingRecord || deleteConfirmText.trim().toUpperCase() !== 'HAPUS'}
                onClick={handleConfirmDelete}
                className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto px-5 py-2 text-sm rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50"
              >
                {deletingRecord ? 'Memproses...' : 'Hapus Riwayat'}
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Modal Konfigurasi Cetak Surat SAMSAT */}
      <ModalCetakSuratSamsat
        isOpen={showCetakSuratModal}
        onClose={() => {
          setShowCetakSuratModal(false);
          setVehicleToCetak(null);
        }}
        vehicle={vehicleToCetak}
        signatories={signatories}
      />

      {/* Modal Konfigurasi Ekspor Excel Perincian Biaya Legalitas */}
      <ModalExportExcelLegalitas
        isOpen={showExportExcelModal}
        onClose={() => {
          setShowExportExcelModal(false);
          setRiwayatForExcel(null);
        }}
        riwayat={riwayatForExcel}
        signatories={signatories}
        onSaved={() => {
          fetchRiwayat({ silent: true });
          if (activeTab === 'tco') fetchTco(tcoYearFilter, { silent: true });
        }}
      />
    </div>
  );
};

export default ModulLegalitas;
