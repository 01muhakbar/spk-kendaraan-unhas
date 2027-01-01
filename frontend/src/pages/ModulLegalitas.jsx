import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import Select, { components as selectComponents } from 'react-select';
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

const fieldClass =
  'w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13.5px] text-[#0f1d38] placeholder:text-[#94a3b8] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15 disabled:opacity-60 transition-colors';

const SearchIcon = ({ className = 'w-4 h-4' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="9" cy="9" r="5.5" />
    <path d="m13.5 13.5 3.5 3.5" />
  </svg>
);

const IconDoc = ({ className = 'w-3.5 h-3.5 shrink-0' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
  </svg>
);

const IconSpreadsheet = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-3.5 h-3.5 shrink-0"
    aria-hidden="true"
  >
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    <line x1="3" y1="9" x2="21" y2="9" />
    <line x1="3" y1="15" x2="21" y2="15" />
    <line x1="9" y1="3" x2="9" y2="21" />
  </svg>
);

const IconEdit = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-4 h-4"
    aria-hidden="true"
  >
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

const IconTrash = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-4 h-4"
    aria-hidden="true"
  >
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

const IconUpload = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-3.5 h-3.5 shrink-0"
    aria-hidden="true"
  >
    <path d="M10 12.5V3.5M6.75 6.75 10 3.5l3.25 3.25M4 14.5v1a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-1" />
  </svg>
);

const IconCard = ({ className = 'w-4 h-4 shrink-0' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
    <path d="M2.5 10h19M6.5 15h4" />
  </svg>
);

const IconCar = ({ className = 'w-4 h-4 shrink-0' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M5 11.5 6.7 7c.35-.9 1.2-1.5 2.15-1.5h6.3c.95 0 1.8.6 2.15 1.5l1.7 4.5" />
    <rect x="3.5" y="11.5" width="17" height="5.5" rx="1.75" />
    <path d="M6.5 17v1.75M17.5 17v1.75" />
    <circle cx="7.25" cy="14.25" r="0.85" fill="currentColor" stroke="none" />
    <circle cx="16.75" cy="14.25" r="0.85" fill="currentColor" stroke="none" />
  </svg>
);

const VehicleSelectControl = ({ children, ...props }) => (
  <selectComponents.Control {...props}>
    <span className="pl-3 text-[#7a8ba8] flex items-center pointer-events-none">
      <SearchIcon className="w-4 h-4" />
    </span>
    {children}
  </selectComponents.Control>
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
  if (!dateStr) return <span className="text-[#94a3b8]">–</span>;
  const urgency = getDateUrgency(dateStr);
  if (urgency === 'expired') {
    return (
      <span className="inline-flex items-center gap-1.5 font-bold text-[#b91c1c] whitespace-nowrap tabular-nums">
        <span>{dateStr}</span>
        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#fdeeee] text-[#b91c1c] border border-[#f9d2d2]">
          Lewat
        </span>
      </span>
    );
  }
  if (urgency === 'warning') {
    return (
      <span className="inline-flex items-center gap-1.5 font-bold text-[#a16207] whitespace-nowrap tabular-nums">
        <span>{dateStr}</span>
        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#fef5e2] text-[#a16207] border border-[#fae5b8]">
          &le;30 hr
        </span>
      </span>
    );
  }
  return <span className="text-[#1e293b] font-semibold whitespace-nowrap tabular-nums">{dateStr}</span>;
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

  const buildDefaultFormRincian = (yearStr, totalAmount = 0) => [
    { uraian: `Pembayaran Biaya Pajak Kendaraan Tahun ${yearStr}`, nominal: Number(totalAmount) || 0 },
    { uraian: 'Pembayaran Biaya Transport Lokal', nominal: 0 }
  ];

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

  const fetchTco = useCallback(
    async (year = tcoYearFilter, { silent = false } = {}) => {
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
    },
    [tcoYearFilter]
  );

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
            setVehicles((prev) =>
              prev.map((v) => (v.id === payload.vehicle.id ? { ...v, ...payload.vehicle } : v))
            );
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

    const needsNewPlate = ['PLAT_5_TAHUN', 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN'].includes(
      formData.jenisPengurusan
    );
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

    const computedBiaya =
      rincianCleaned && rincianCleaned.length > 0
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
        nomorPolisiBaru: needsNewPlate
          ? (formData.nomorPolisiBaru || '').trim().toUpperCase()
          : null,
        tanggalPembayaran: formData.tanggalPembayaran,
        biayaPengurusan: computedBiaya,
        dokumenBuktiUrl: (formData.dokumenBuktiUrl || '').trim() || null,
        nomorDokumenBiaya: (formData.nomorDokumenBiaya || '').trim() || null,
        digunakanPada: (formData.digunakanPada || '').trim() || null,
        ...(formData.useRincian
          ? { rincianBiaya: rincianCleaned }
          : editId
            ? { rincianBiaya: null }
            : {})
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
        setVehicles((prev) =>
          prev.map((v) => (v.id === updatedVehicle.id ? { ...v, ...updatedVehicle } : v))
        );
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
      setSuccessMsg(
        `Riwayat pembayaran ${riwayatToDelete.vehicle?.nomor_polisi || ''} berhasil dihapus.`
      );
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
      const yearStr =
        (riwayatData.tanggal_pembayaran || '').slice(0, 4) || String(new Date().getFullYear());
      const hasSavedRincian =
        Array.isArray(riwayatData.rincian_biaya) && riwayatData.rincian_biaya.length > 0;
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

  const urgentVehiclesAll = vehicles.filter(
    (v) => v.status_legalitas === 'WARNING' || v.status_legalitas === 'EXPIRED'
  );
  const expiredCount = urgentVehiclesAll.filter((v) => v.status_legalitas === 'EXPIRED').length;
  const warningCount = urgentVehiclesAll.filter((v) => v.status_legalitas === 'WARNING').length;

  const selectedFormVehicle =
    vehicles.find((v) => String(v.id) === String(formData.vehicleId)) || null;
  const vehicleOptions = vehicles.map((v) => ({
    value: v.id,
    label: `${v.nomor_polisi} - ${v.merek_type}`
  }));

  return (
    <div className="space-y-4 md:space-y-0 md:bg-white md:rounded-2xl md:border md:border-[#e3eaf5] md:shadow-[0_2px_10px_-4px_rgba(15,29,56,0.06)] md:p-5 lg:p-6">
      {/* Header Card (White card on mobile, flush header on desktop) */}
      <div className="bg-white md:bg-transparent rounded-2xl md:rounded-none border border-[#e3eaf5] md:border-0 p-4 md:p-0 shadow-[0_1px_3px_rgba(15,29,56,0.03)] md:shadow-none md:mb-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-start sm:items-center justify-between lg:justify-start gap-2.5">
              <h2 className="text-[19px] sm:text-[21px] font-bold text-[#0f1d38] tracking-[-0.02em] leading-snug">
                Papan Kerja Pengurusan Legalitas
              </h2>
              <span
                className={`lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-semibold border whitespace-nowrap shrink-0 ${
                  liveConnected
                    ? 'bg-[#e9f8f1] text-[#047857] border-[#cdeee0]'
                    : 'bg-[#f1f5f9] text-[#64748b] border-[#e2e8f0]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    liveConnected ? 'bg-[#10b981] animate-pulse' : 'bg-[#94a3b8]'
                  }`}
                />
                {liveConnected ? 'Live Sync' : 'Offline'}
              </span>
            </div>
            <p className="text-[12.5px] sm:text-[13px] text-[#55657d] mt-1 leading-relaxed">
              Kelola pajak tahunan, pergantian plat 5 tahunan, cetak surat SAMSAT, SPJ Excel, dan
              laporan TCO kendaraan dinas.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span
              className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-semibold border whitespace-nowrap shrink-0 ${
                liveConnected
                  ? 'bg-[#e9f8f1] text-[#047857] border-[#cdeee0]'
                  : 'bg-[#f1f5f9] text-[#64748b] border-[#e2e8f0]'
              }`}
              title={
                liveConnected
                  ? 'Tersinkronisasi otomatis secara realtime'
                  : 'Menghubungkan sinkronisasi realtime...'
              }
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  liveConnected ? 'bg-[#10b981] animate-pulse' : 'bg-[#94a3b8]'
                }`}
              />
              {liveConnected ? 'Live Sync' : 'Offline'}
            </span>

            <button
              type="button"
              onClick={() => openModal()}
              className="cursor-pointer w-full lg:w-auto min-h-[42px] lg:min-h-[38px] px-4 py-2 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] active:bg-[#15347d] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <path d="M10 4.5v11M4.5 10h11" />
              </svg>
              <span>Proses Pembayaran</span>
            </button>
          </div>
        </div>
      </div>

      {/* Alert Error */}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] p-3.5 md:mb-4 text-[13px] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <div>
            <p className="font-bold">Perhatian</p>
            <p className="mt-0.5 leading-relaxed">{errorMsg}</p>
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
                className="cursor-pointer bg-[#1f4bb3] hover:bg-[#193d94] text-white px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap"
              >
                Lengkapi STNK ({incompleteStnkVehicle.nomor_polisi}) &rarr;
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setIncompleteStnkVehicle(null);
              }}
              className="cursor-pointer text-[#b91c1c] hover:text-[#7f1d1d] font-bold text-lg leading-none px-1"
              aria-label="Tutup peringatan"
            >
              &times;
            </button>
          </div>
        </div>
      )}

      {/* Alert Success */}
      {successMsg && (
        <div
          role="status"
          className="rounded-xl bg-[#e9f8f1] border border-[#b7e7d0] text-[#065f46] px-4 py-3 md:mb-4 text-[13px] flex justify-between items-center gap-2"
        >
          <div>
            <span className="font-bold">Berhasil: </span>
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            className="cursor-pointer text-[#047857] hover:text-[#064e3b] font-bold text-xl leading-none shrink-0 px-1"
            aria-label="Tutup pemberitahuan"
          >
            &times;
          </button>
        </div>
      )}

      {/* 3 Segmented Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Sub-tab Pengurusan Legalitas"
        className="p-1 rounded-2xl bg-[#eaf0fa] border border-[#dde6f5] grid grid-cols-3 gap-1 md:mb-4"
      >
        {[
          { id: 'jatuh-tempo', label: `Jatuh Tempo (${urgentVehiclesAll.length})` },
          { id: 'selesai', label: `Selesai / Riwayat (${riwayat.length})` },
          { id: 'tco', label: 'Laporan TCO' }
        ].map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`cursor-pointer py-2.5 px-2 sm:px-4 rounded-xl text-center text-[12px] sm:text-[13.5px] leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
                isSelected
                  ? 'bg-[#1f4bb3] text-white font-semibold shadow-xs border-b-2 border-[#16388c]'
                  : 'text-[#475569] hover:text-[#0f1d38] font-semibold border-b-2 border-transparent'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: JATUH TEMPO */}
      {activeTab === 'jatuh-tempo' &&
        (() => {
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
          const { items: paginatedUrgent, currentPage: safeJatuhTempoPage } = paginateItems(
            filteredUrgent,
            jatuhTempoPage
          );

          return (
            <div className="space-y-3.5">
              {/* Filter Pills & Search */}
              <div className="flex flex-col md:flex-row md:items-center gap-2.5 md:bg-[#f6f8fc] md:border md:border-[#e6ecf5] md:rounded-xl md:p-2.5">
                <div className="flex flex-wrap gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setJatuhTempoStatusFilter('ALL');
                      setJatuhTempoPage(1);
                    }}
                    className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
                      jatuhTempoStatusFilter === 'ALL'
                        ? 'bg-[#1f4bb3] text-white border-[#1f4bb3] shadow-2xs'
                        : 'bg-[#eef3fb] text-[#334155] border-[#dde6f5] hover:bg-[#e2ecfa]'
                    }`}
                  >
                    Semua ({urgentVehiclesAll.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setJatuhTempoStatusFilter('EXPIRED');
                      setJatuhTempoPage(1);
                    }}
                    className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
                      jatuhTempoStatusFilter === 'EXPIRED'
                        ? 'bg-[#dc2626] text-white border-[#dc2626] shadow-2xs'
                        : 'bg-[#fdeeee] text-[#b91c1c] border-[#f9d2d2] hover:bg-[#fbdcdc]'
                    }`}
                  >
                    EXPIRED ({expiredCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setJatuhTempoStatusFilter('WARNING');
                      setJatuhTempoPage(1);
                    }}
                    className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
                      jatuhTempoStatusFilter === 'WARNING'
                        ? 'bg-[#d97706] text-white border-[#d97706] shadow-2xs'
                        : 'bg-[#fef5e2] text-[#a16207] border-[#fae5b8] hover:bg-[#fdebcb]'
                    }`}
                  >
                    WARNING ({warningCount})
                  </button>
                </div>

                <div className="relative flex-1 min-w-0">
                  <label htmlFor="jatuh-tempo-search" className="sr-only">
                    Cari kendaraan jatuh tempo
                  </label>
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7a8ba8] pointer-events-none">
                    <SearchIcon />
                  </span>
                  <input
                    id="jatuh-tempo-search"
                    type="text"
                    value={jatuhTempoSearch}
                    onChange={(e) => {
                      setJatuhTempoSearch(e.target.value);
                      setJatuhTempoPage(1);
                    }}
                    placeholder="Cari no. polisi, merek, atau sopir..."
                    className="w-full min-h-[42px] md:min-h-[38px] pl-10 pr-8 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13.5px] text-[#0f1d38] placeholder:text-[#8495ad] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
                  />
                  {jatuhTempoSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setJatuhTempoSearch('');
                        setJatuhTempoPage(1);
                      }}
                      className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7a8ba8] hover:text-[#0f1d38] p-1"
                      aria-label="Hapus pencarian jatuh tempo"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile Card List (< md) */}
              <div className="md:hidden space-y-2.5">
                {filteredUrgent.length === 0 ? (
                  <div className="p-6 text-center bg-white rounded-2xl border border-[#e3eaf5]">
                    {hasUrgentFilter ? (
                      <div className="space-y-2">
                        <p className="text-[13.5px] font-semibold text-[#0f1d38]">
                          Tidak ada kendaraan jatuh tempo yang cocok dengan filter.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setJatuhTempoSearch('');
                            setJatuhTempoStatusFilter('ALL');
                            setJatuhTempoPage(1);
                          }}
                          className="cursor-pointer text-[12.5px] font-semibold text-[#1f4bb3] hover:underline"
                        >
                          Reset Filter
                        </button>
                      </div>
                    ) : (
                      <p className="text-[13.5px] text-[#55657d]">
                        Semua kendaraan dalam kondisi pajak aman.
                      </p>
                    )}
                  </div>
                ) : (
                  paginatedUrgent.map((v) => (
                    <article
                      key={v.id}
                      className="bg-white rounded-2xl border border-[#e3eaf5] p-3.5 shadow-[0_1px_2px_rgba(15,29,56,0.03)] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center shrink-0 mt-0.5">
                            <IconCar />
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-[14.5px] text-[#0f1d38] uppercase leading-tight truncate">
                              {v.nomor_polisi}
                            </div>
                            <div className="text-[12px] text-[#55657d] uppercase mt-0.5 truncate">
                              {v.merek_type || '–'}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
                            v.status_legalitas === 'EXPIRED'
                              ? 'bg-[#fdeeee] text-[#b91c1c]'
                              : 'bg-[#fef5e2] text-[#a16207]'
                          }`}
                        >
                          {v.status_legalitas}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#f5f8fd] border border-[#ebf0f8] px-3 py-2.5 text-[12px]">
                        <div>
                          <span className="block text-[11px] font-medium text-[#64748b] mb-0.5">
                            Pajak (1 Thn)
                          </span>
                          <DateStatusCell dateStr={v.tgl_jatuh_tempo_pajak} />
                        </div>
                        <div>
                          <span className="block text-[11px] font-medium text-[#64748b] mb-0.5">
                            STNK (5 Thn)
                          </span>
                          <DateStatusCell dateStr={v.tgl_jatuh_tempo_stnk} />
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCetakSurat(v)}
                          className="cursor-pointer flex-1 min-h-[38px] px-3 py-2 rounded-xl bg-[#edf3ff] hover:bg-[#e1ebff] text-[#1f4bb3] border border-[#d6e4ff] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <IconDoc />
                          <span>Cetak Surat SAMSAT</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openModal(null, v)}
                          className="cursor-pointer min-h-[38px] px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065f46] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shadow-2xs"
                        >
                          <IconCard className="w-3.5 h-3.5 shrink-0" />
                          <span>Bayar</span>
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>

              {/* Desktop Table (>= md) */}
              <div
                tabIndex={0}
                role="region"
                aria-label="Tabel Kendaraan Jatuh Tempo Legalitas"
                className="hidden md:block overflow-x-auto rounded-xl border border-[#e6ecf5]"
              >
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#f4f7fc] border-b border-[#e6ecf5] text-[12px] font-semibold text-[#475569]">
                      <th scope="col" className="py-3 px-4 whitespace-nowrap">
                        No. Polisi
                      </th>
                      <th scope="col" className="py-3 px-4">
                        Merek / Type
                      </th>
                      <th scope="col" className="py-3 px-4 whitespace-nowrap">
                        Jatuh Tempo Pajak (1 Thn)
                      </th>
                      <th scope="col" className="py-3 px-4 whitespace-nowrap">
                        Jatuh Tempo STNK (5 Thn)
                      </th>
                      <th scope="col" className="py-3 px-4 whitespace-nowrap">
                        Status
                      </th>
                      <th scope="col" className="py-3 px-4 text-right whitespace-nowrap">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef2f8] bg-white text-[13px]">
                    {paginatedUrgent.map((v, idx) => (
                      <tr
                        key={v.id}
                        className={`transition-colors hover:bg-[#f5f8ff] ${
                          idx % 2 === 1 ? 'bg-[#fafcff]' : 'bg-white'
                        }`}
                      >
                        <td className="py-3.5 px-4 font-bold text-[#0f1d38] uppercase whitespace-nowrap">
                          {v.nomor_polisi}
                        </td>
                        <td className="py-3.5 px-4 text-[#475569]">{v.merek_type || '–'}</td>
                        <td className="py-3.5 px-4">
                          <DateStatusCell dateStr={v.tgl_jatuh_tempo_pajak} />
                        </td>
                        <td className="py-3.5 px-4">
                          <DateStatusCell dateStr={v.tgl_jatuh_tempo_stnk} />
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              v.status_legalitas === 'EXPIRED'
                                ? 'bg-[#fdeeee] text-[#b91c1c]'
                                : 'bg-[#fef5e2] text-[#a16207]'
                            }`}
                          >
                            {v.status_legalitas}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCetakSurat(v)}
                              title="Cetak Surat Rekomendasi & Kuasa SAMSAT"
                              className="cursor-pointer bg-[#edf3ff] hover:bg-[#dfeaff] text-[#1f4bb3] border border-[#d6e4ff] px-3 py-1.5 rounded-lg font-semibold text-[12px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <IconDoc />
                              <span>Cetak Surat SAMSAT</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openModal(null, v)}
                              className="cursor-pointer bg-[#047857] hover:bg-[#065f46] text-white px-3.5 py-1.5 rounded-lg font-semibold text-[12px] transition-colors whitespace-nowrap shadow-2xs"
                            >
                              Bayar
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredUrgent.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 px-6 text-center text-[#55657d]">
                          {hasUrgentFilter ? (
                            <div className="space-y-2">
                              <p className="font-semibold text-[#0f1d38]">
                                Tidak ada kendaraan jatuh tempo yang sesuai dengan filter.
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  setJatuhTempoSearch('');
                                  setJatuhTempoStatusFilter('ALL');
                                  setJatuhTempoPage(1);
                                }}
                                className="cursor-pointer text-[12.5px] font-semibold text-[#1f4bb3] hover:underline"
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
                compactMobile
                filterSuffix={
                  hasUrgentFilter ? (
                    <span className="text-xs text-[#64748b] ml-1">
                      (difilter dari {urgentVehiclesAll.length} kendaraan jatuh tempo)
                    </span>
                  ) : null
                }
              />
            </div>
          );
        })()}

      {/* SUB-TAB 2: SELESAI / RIWAYAT */}
      {activeTab === 'selesai' &&
        (() => {
          const currentYearStr = String(new Date().getFullYear());
          const yearsSet = new Set([currentYearStr]);
          for (const r of riwayat) {
            const y = String(r.tanggal_pembayaran || '').slice(0, 4);
            if (/^\d{4}$/.test(y)) yearsSet.add(y);
          }
          const availableYears = [...yearsSet].sort((a, b) => b.localeCompare(a));

          const keyword = riwayatSearch.trim().toLowerCase();
          const isFiltered = Boolean(
            keyword || riwayatJenisFilter !== 'ALL' || riwayatYearFilter !== currentYearStr
          );

          const yearScopedRiwayat = riwayat.filter((r) => {
            if (
              riwayatYearFilter !== 'ALL' &&
              !String(r.tanggal_pembayaran || '').startsWith(riwayatYearFilter)
            ) {
              return false;
            }
            if (!keyword) return true;
            const nopol = (r.vehicle?.nomor_polisi || '').toLowerCase();
            const merek = (r.vehicle?.merek_type || '').toLowerCase();
            const jenisLabel = (JENIS_PENGURUSAN_LABELS[r.jenis_pengurusan] || '').toLowerCase();
            return nopol.includes(keyword) || merek.includes(keyword) || jenisLabel.includes(keyword);
          });

          const filteredRiwayat = yearScopedRiwayat.filter(
            (r) => riwayatJenisFilter === 'ALL' || r.jenis_pengurusan === riwayatJenisFilter
          );
          const { items: paginatedRiwayat, currentPage: safeRiwayatPage } = paginateItems(
            filteredRiwayat,
            riwayatPage
          );
          const riwayatYearLabel =
            riwayatYearFilter === 'ALL' ? 'semua tahun' : `tahun ${riwayatYearFilter}`;

          return (
            <div className="space-y-3.5">
              {/* Filter Bar: Desktop 1 row; Mobile search on top + 2-col selects below */}
              <div className="flex flex-col md:flex-row md:items-center gap-2.5 md:bg-[#f6f8fc] md:border md:border-[#e6ecf5] md:rounded-xl md:p-2.5">
                <div className="relative flex-1 min-w-0 order-1 md:order-2">
                  <label htmlFor="riwayat-search-input" className="sr-only">
                    Cari riwayat pembayaran legalitas
                  </label>
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7a8ba8] pointer-events-none">
                    <SearchIcon />
                  </span>
                  <input
                    id="riwayat-search-input"
                    type="text"
                    value={riwayatSearch}
                    onChange={(e) => {
                      setRiwayatSearch(e.target.value);
                      setRiwayatPage(1);
                    }}
                    placeholder="Cari no. polisi atau merek kendaraan..."
                    className="w-full min-h-[42px] md:min-h-[38px] pl-10 pr-8 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13.5px] text-[#0f1d38] placeholder:text-[#8495ad] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
                  />
                  {riwayatSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setRiwayatSearch('');
                        setRiwayatPage(1);
                      }}
                      className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7a8ba8] hover:text-[#0f1d38] p-1"
                      aria-label="Hapus pencarian riwayat"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 md:contents gap-2.5 order-2">
                  <select
                    aria-label="Filter Tahun Pembayaran"
                    value={riwayatYearFilter}
                    onChange={(e) => {
                      setRiwayatYearFilter(e.target.value);
                      setRiwayatPage(1);
                    }}
                    className="cursor-pointer md:order-1 min-h-[42px] md:min-h-[38px] px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13px] font-semibold text-[#0f1d38] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
                  >
                    <option value="ALL">Semua Tahun</option>
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        Tahun {yr}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter Jenis Pengurusan"
                    value={riwayatJenisFilter}
                    onChange={(e) => {
                      setRiwayatJenisFilter(e.target.value);
                      setRiwayatPage(1);
                    }}
                    className="cursor-pointer md:order-3 min-h-[42px] md:min-h-[38px] px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13px] font-semibold text-[#0f1d38] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
                  >
                    <option value="ALL">Semua Jenis Pengurusan</option>
                    {Object.entries(JENIS_PENGURUSAN_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                {isFiltered && (
                  <button
                    type="button"
                    onClick={() => {
                      setRiwayatSearch('');
                      setRiwayatYearFilter(currentYearStr);
                      setRiwayatJenisFilter('ALL');
                      setRiwayatPage(1);
                    }}
                    className="cursor-pointer order-3 md:order-4 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[12px] font-semibold text-[#475569] transition-colors shrink-0"
                  >
                    Reset Filter
                  </button>
                )}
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

              {/* Mobile Riwayat Section (< md) */}
              <div className="md:hidden">
                {filteredRiwayat.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#e3eaf5] p-5 shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
                    <h4 className="text-[15px] font-bold text-[#0f1d38]">Riwayat pembayaran</h4>
                    <p className="text-[12px] text-[#64748b] mt-0.5">
                      {riwayatYearFilter === 'ALL' ? 'Semua Tahun' : `Tahun ${riwayatYearFilter}`}
                    </p>
                    <div className="mt-5 mb-2 flex flex-col items-center text-center gap-2">
                      <span className="w-10 h-10 rounded-xl bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center">
                        <IconDoc className="w-5 h-5" />
                      </span>
                      <p className="text-[14px] font-bold text-[#0f1d38]">
                        {isFiltered
                          ? 'Tidak ada riwayat yang cocok.'
                          : 'Belum ada riwayat pembayaran.'}
                      </p>
                      <p className="text-[12.5px] text-[#64748b]">
                        {isFiltered
                          ? 'Coba ubah filter tahun, jenis pengurusan, atau kata kunci.'
                          : `Tidak ada transaksi pada ${riwayatYearLabel}.`}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {paginatedRiwayat.map((r) => (
                      <article
                        key={r.id}
                        className="bg-white rounded-2xl border border-[#e3eaf5] p-3.5 shadow-[0_1px_2px_rgba(15,29,56,0.03)] space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#eef2f8]">
                          <div className="min-w-0">
                            <div className="font-bold text-[14.5px] text-[#0f1d38] uppercase truncate">
                              {r.vehicle?.nomor_polisi || '–'}
                            </div>
                            <div className="text-[12px] text-[#64748b] tabular-nums">
                              {r.tanggal_pembayaran}
                            </div>
                          </div>
                          <span className="font-bold text-[12.5px] text-[#047857] bg-[#e9f8f1] border border-[#cdeee0] px-2.5 py-0.5 rounded-full whitespace-nowrap tabular-nums">
                            Rp {(Number(r.biaya_pengurusan) || 0).toLocaleString('id-ID')}
                          </span>
                        </div>
                        <div className="text-[12.5px]">
                          <span className="text-[#64748b] block text-[11px]">Jenis Pengurusan</span>
                          <span className="font-semibold text-[#1e293b]">
                            {JENIS_PENGURUSAN_LABELS[r.jenis_pengurusan] || r.jenis_pengurusan}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#eef2f8] items-center">
                          {r.bukti_dokumen_url && (
                            <a
                              href={r.bukti_dokumen_url}
                              target="_blank"
                              rel="noreferrer"
                              className="bg-[#edf3ff] text-[#1f4bb3] border border-[#d6e4ff] px-3 py-1.5 rounded-xl text-[12px] font-semibold inline-flex items-center gap-1"
                            >
                              <IconDoc /> Bukti
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setRiwayatForExcel(r);
                              setShowExportExcelModal(true);
                            }}
                            className="cursor-pointer bg-[#e9f8f1] hover:bg-[#daf3e7] text-[#047857] border border-[#cdeee0] px-3 py-1.5 rounded-xl text-[12px] font-semibold inline-flex items-center gap-1"
                          >
                            <IconSpreadsheet /> Excel
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal(r)}
                            aria-label={`Edit pembayaran ${r.vehicle?.nomor_polisi || ''}`}
                            className="cursor-pointer flex-1 bg-white hover:bg-[#f4f7fc] text-[#334155] border border-[#d6dfec] py-1.5 rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1"
                          >
                            <IconEdit /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteModal(r)}
                            aria-label={`Hapus pembayaran ${r.vehicle?.nomor_polisi || ''}`}
                            className="cursor-pointer flex-1 bg-[#fdeeee] hover:bg-[#fbdcdc] text-[#b91c1c] border border-[#f9d2d2] py-1.5 rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1"
                          >
                            <IconTrash /> Hapus
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              {/* Desktop Table (>= md) */}
              <div
                tabIndex={0}
                role="region"
                aria-label="Tabel Riwayat Pembayaran Legalitas"
                className="hidden md:block overflow-x-auto rounded-2xl border border-[#e3eaf5] bg-white p-3"
              >
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#f4f7fc] text-[12px] font-semibold text-[#334155]">
                      <th scope="col" className="py-3 px-4 rounded-l-xl whitespace-nowrap">
                        Tgl Pembayaran
                      </th>
                      <th scope="col" className="py-3 px-4 whitespace-nowrap">
                        No. Polisi
                      </th>
                      <th scope="col" className="py-3 px-4">
                        Jenis Pengurusan
                      </th>
                      <th scope="col" className="py-3 px-4 whitespace-nowrap">
                        Biaya
                      </th>
                      <th scope="col" className="py-3 px-4 text-center whitespace-nowrap">
                        Bukti Dokumen
                      </th>
                      <th scope="col" className="py-3 px-4 text-right rounded-r-xl whitespace-nowrap">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef2f8] text-[13px]">
                    {paginatedRiwayat.map((r) => (
                      <tr key={r.id} className="hover:bg-[#f6f9ff] transition-colors">
                        <td className="py-3.5 px-4 text-[#475569] whitespace-nowrap tabular-nums">
                          {r.tanggal_pembayaran}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-[#0f1d38] uppercase whitespace-nowrap">
                          {r.vehicle?.nomor_polisi || '–'}
                        </td>
                        <td className="py-3.5 px-4 text-[#334155]">
                          {JENIS_PENGURUSAN_LABELS[r.jenis_pengurusan] || r.jenis_pengurusan}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-[#0f1d38] whitespace-nowrap tabular-nums">
                          Rp {(Number(r.biaya_pengurusan) || 0).toLocaleString('id-ID')}
                        </td>
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          {r.bukti_dokumen_url ? (
                            <a
                              href={r.bukti_dokumen_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#edf3ff] text-[#1f4bb3] hover:bg-[#dfeaff] border border-[#d6e4ff] text-[12px] font-semibold"
                            >
                              <IconDoc /> Lihat
                            </a>
                          ) : (
                            <span className="text-[#94a3b8]">–</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setRiwayatForExcel(r);
                                setShowExportExcelModal(true);
                              }}
                              title="Export Excel Rincian Biaya SPJ (.xlsx)"
                              className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#e9f8f1] hover:bg-[#d8f3e6] text-[#047857] border border-[#cdeee0] text-[12px] font-semibold transition-colors"
                            >
                              <IconSpreadsheet /> Excel
                            </button>
                            <button
                              type="button"
                              onClick={() => openModal(r)}
                              title="Edit Riwayat Pembayaran"
                              aria-label={`Edit pembayaran ${r.vehicle?.nomor_polisi || ''}`}
                              className="cursor-pointer w-8 h-8 rounded-lg text-[#55657d] hover:text-[#047857] hover:bg-[#e9f8f1] inline-flex items-center justify-center transition-colors"
                            >
                              <IconEdit />
                            </button>
                            <button
                              type="button"
                              onClick={() => openDeleteModal(r)}
                              title="Hapus Riwayat Pembayaran"
                              aria-label={`Hapus pembayaran ${r.vehicle?.nomor_polisi || ''}`}
                              className="cursor-pointer w-8 h-8 rounded-lg text-[#55657d] hover:text-[#b91c1c] hover:bg-[#fdeeee] inline-flex items-center justify-center transition-colors"
                            >
                              <IconTrash />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredRiwayat.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-12 px-6 text-center">
                          <div className="flex flex-col items-center gap-2">
                            <span className="w-10 h-10 rounded-xl bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center">
                              <IconDoc className="w-5 h-5" />
                            </span>
                            <p className="text-[14px] font-bold text-[#0f1d38]">
                              {isFiltered
                                ? 'Tidak ada riwayat pembayaran yang cocok dengan filter.'
                                : 'Belum ada riwayat pembayaran.'}
                            </p>
                            <p className="text-[12.5px] text-[#64748b]">
                              {isFiltered
                                ? 'Coba ubah filter tahun, jenis pengurusan, atau kata kunci.'
                                : `Tidak ada transaksi pada ${riwayatYearLabel}.`}
                            </p>
                          </div>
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
                compactMobile
                filterSuffix={
                  isFiltered ? (
                    <span className="text-xs text-[#64748b] ml-1">
                      (difilter dari total {riwayat.length} riwayat)
                    </span>
                  ) : null
                }
              />
            </div>
          );
        })()}

      {/* SUB-TAB 3: LAPORAN TCO */}
      {activeTab === 'tco' &&
        (() => {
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
                return String(a.vehicle?.nomor_polisi || '').localeCompare(
                  String(b.vehicle?.nomor_polisi || ''),
                  'id',
                  { numeric: true }
                );
              }
              return b.grandTotal - a.grandTotal;
            });

          const totalSpkFiltered = filteredTco.reduce((acc, r) => acc + (Number(r.totalSpk) || 0), 0);
          const totalLegFiltered = filteredTco.reduce(
            (acc, r) => acc + (Number(r.totalLegalitas) || 0),
            0
          );
          const grandTotalFiltered = totalSpkFiltered + totalLegFiltered;
          const tcoYearLabel = tcoYearFilter === 'ALL' ? 'Semua Tahun' : `Tahun ${tcoYearFilter}`;
          const hasTcoFilter = Boolean(
            query || tcoYearFilter !== currentYearStr || tcoSort !== 'grand_desc'
          );
          const { items: paginatedTco, currentPage: safeTcoPage } = paginateItems(
            filteredTco,
            tcoPage
          );

          return (
            <div className="space-y-3.5 sm:space-y-4">
              {/* Filter Bar TCO */}
              <div className="flex flex-col md:flex-row md:items-center gap-2.5 md:bg-[#f6f8fc] md:border md:border-[#e6ecf5] md:rounded-xl md:p-2.5">
                <div className="relative flex-1 min-w-0 order-1 md:order-2">
                  <label htmlFor="tco-search-input" className="sr-only">
                    Cari kendaraan di Laporan TCO
                  </label>
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7a8ba8] pointer-events-none">
                    <SearchIcon />
                  </span>
                  <input
                    id="tco-search-input"
                    type="text"
                    value={tcoSearch}
                    onChange={(e) => {
                      setTcoSearch(e.target.value);
                      setTcoPage(1);
                    }}
                    placeholder="Cari no. polisi, merek, atau sopir..."
                    className="w-full min-h-[42px] md:min-h-[38px] pl-10 pr-8 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13.5px] text-[#0f1d38] placeholder:text-[#8495ad] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
                  />
                  {tcoSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setTcoSearch('');
                        setTcoPage(1);
                      }}
                      className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7a8ba8] hover:text-[#0f1d38] p-1"
                      aria-label="Hapus pencarian TCO"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 md:contents gap-2.5 order-2">
                  <select
                    aria-label="Filter Tahun Laporan TCO"
                    value={tcoYearFilter}
                    onChange={(e) => {
                      setTcoYearFilter(e.target.value);
                      setTcoPage(1);
                    }}
                    className="cursor-pointer md:order-1 min-h-[42px] md:min-h-[38px] px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13px] font-semibold text-[#0f1d38] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
                  >
                    <option value="ALL">Semua Tahun</option>
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        Tahun {yr}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Urutkan Laporan TCO"
                    value={tcoSort}
                    onChange={(e) => {
                      setTcoSort(e.target.value);
                      setTcoPage(1);
                    }}
                    className="cursor-pointer md:order-3 min-h-[42px] md:min-h-[38px] px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13px] font-semibold text-[#0f1d38] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
                  >
                    <option value="grand_desc">Urut: Beban Tertinggi</option>
                    <option value="grand_asc">Urut: Beban Terendah</option>
                    <option value="plate_asc">Urut: No. Polisi (A-Z)</option>
                  </select>
                </div>

                <div className="order-3 md:order-4 flex items-center gap-2 shrink-0">
                  <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-[#edf3ff] md:bg-white text-[#1f4bb3] md:text-[#475569] border border-[#d6e4ff] md:border-[#d6dfec] text-[11.5px] font-bold whitespace-nowrap tabular-nums">
                    {filteredTco.length} kendaraan tercatat
                  </span>
                  {hasTcoFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setTcoYearFilter(currentYearStr);
                        setTcoSearch('');
                        setTcoSort('grand_desc');
                        setTcoPage(1);
                      }}
                      className="cursor-pointer px-3 py-1.5 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[12px] font-semibold text-[#475569]"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* 3 Kartu Ringkasan TCO (Mobile: Navy full-width top + 2 col below; Desktop: 3 col SPK | Legalitas | Grand Total) */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5">
                <div className="order-2 md:order-1 p-4 sm:p-5 rounded-2xl border border-[#fae4b7] bg-[#fef6e4] flex flex-col justify-between">
                  <span className="block text-[12px] font-bold text-[#92400e] leading-snug">
                    Total Biaya Perbaikan SPK ({tcoYearLabel})
                  </span>
                  <span className="block text-[22px] sm:text-[26px] font-extrabold text-[#0f1d38] mt-2 leading-tight tabular-nums">
                    Rp {totalSpkFiltered.toLocaleString('id-ID')}
                  </span>
                  <span className="block text-[11.5px] text-[#64748b] mt-2 leading-snug">
                    Dari SPK berstatus Selesai &amp; Arsip yang memiliki rincian biaya
                  </span>
                </div>

                <div className="order-3 md:order-2 p-4 sm:p-5 rounded-2xl border border-[#cdeee0] bg-[#e9f8f1] flex flex-col justify-between">
                  <span className="block text-[12px] font-bold text-[#047857] leading-snug">
                    Total Biaya Legalitas ({tcoYearLabel})
                  </span>
                  <span className="block text-[22px] sm:text-[26px] font-extrabold text-[#0f1d38] mt-2 leading-tight tabular-nums">
                    Rp {totalLegFiltered.toLocaleString('id-ID')}
                  </span>
                  <span className="block text-[11.5px] text-[#64748b] mt-2 leading-snug">
                    Akumulasi pajak tahunan &amp; pergantian plat 5 tahunan
                  </span>
                </div>

                <div
                  className="col-span-2 md:col-span-1 order-1 md:order-3 p-4 sm:p-5 rounded-2xl border border-[#162d5e] text-white shadow-[0_8px_22px_-12px_rgba(11,29,74,0.5)] flex flex-col justify-between"
                  style={{
                    background: 'linear-gradient(135deg, #0d1f48 0%, #173169 100%)'
                  }}
                >
                  <span className="block text-[12px] font-bold text-[#c5d7f5] leading-snug">
                    Grand Total Beban TCO ({tcoYearLabel})
                  </span>
                  <span className="block text-[24px] sm:text-[26px] font-extrabold text-white mt-2 leading-tight tabular-nums">
                    Rp {grandTotalFiltered.toLocaleString('id-ID')}
                  </span>
                  <span className="block text-[11.5px] text-[#a7bfe8] mt-2 leading-snug">
                    Gabungan biaya operasional pada {filteredTco.length} unit kendaraan
                  </span>
                </div>
              </div>

              {loadingTco && !tcoData ? (
                <div className="p-10 text-center text-[13.5px] text-[#55657d] bg-white rounded-2xl border border-[#e3eaf5]">
                  Memuat kalkulasi Laporan TCO...
                </div>
              ) : (
                <>
                  {/* Mobile Card List (< md) */}
                  <div className="md:hidden">
                    {filteredTco.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-[#e3eaf5] p-5 shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
                        <h4 className="text-[15px] font-bold text-[#0f1d38]">
                          Beban biaya per kendaraan
                        </h4>
                        <p className="text-[12px] text-[#64748b] mt-0.5">
                          {filteredTco.length} kendaraan tercatat
                        </p>
                        <div className="mt-5 mb-2 flex flex-col items-center text-center gap-2">
                          <span className="w-10 h-10 rounded-xl bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center">
                            <IconCard className="w-5 h-5" />
                          </span>
                          <p className="text-[14px] font-bold text-[#0f1d38]">
                            Belum ada beban biaya SPK maupun legalitas.
                          </p>
                          <p className="text-[12.5px] text-[#64748b]">
                            Tidak ada beban biaya tercatat pada {tcoYearLabel.toLowerCase()}.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {paginatedTco.map(
                          ({
                            vehicle: v,
                            totalSpk,
                            spkCount,
                            totalLegalitas,
                            legalitasCount,
                            grandTotal
                          }) => (
                            <article
                              key={v.id}
                              className="bg-white rounded-2xl border border-[#e3eaf5] p-3.5 shadow-[0_1px_2px_rgba(15,29,56,0.03)] space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#eef2f8]">
                                <div className="min-w-0">
                                  <div className="font-bold text-[14.5px] text-[#0f1d38] uppercase truncate">
                                    {v.nomor_polisi}
                                  </div>
                                  <div className="text-[12px] text-[#64748b] truncate">
                                    {v.merek_type}
                                  </div>
                                </div>
                                <span className="text-[12.5px] font-bold text-[#b91c1c] bg-[#fdeeee] px-2.5 py-0.5 rounded-full border border-[#f9d2d2] whitespace-nowrap tabular-nums">
                                  Rp {grandTotal.toLocaleString('id-ID')}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2.5 text-[12px]">
                                <div className="rounded-xl bg-[#f5f8fd] px-3 py-2">
                                  <span className="text-[#64748b] block text-[11px]">
                                    Biaya SPK ({spkCount} trx)
                                  </span>
                                  <span className="font-bold text-[#0f1d38] tabular-nums">
                                    Rp {totalSpk.toLocaleString('id-ID')}
                                  </span>
                                </div>
                                <div className="rounded-xl bg-[#f5f8fd] px-3 py-2">
                                  <span className="text-[#64748b] block text-[11px]">
                                    Biaya Legalitas ({legalitasCount} trx)
                                  </span>
                                  <span className="font-bold text-[#0f1d38] tabular-nums">
                                    Rp {totalLegalitas.toLocaleString('id-ID')}
                                  </span>
                                </div>
                              </div>
                            </article>
                          )
                        )}
                      </div>
                    )}
                  </div>

                  {/* Desktop Table (>= md) */}
                  <div
                    tabIndex={0}
                    role="region"
                    aria-label="Tabel Laporan TCO Kendaraan Dinas"
                    className="hidden md:block overflow-x-auto rounded-2xl border border-[#e3eaf5] bg-white p-3"
                  >
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#f4f7fc] text-[12px] font-semibold text-[#334155]">
                          <th scope="col" className="py-3 px-4 rounded-l-xl whitespace-nowrap">
                            No. Polisi
                          </th>
                          <th scope="col" className="py-3 px-4">
                            Merek / Type
                          </th>
                          <th scope="col" className="py-3 px-4 whitespace-nowrap">
                            Total Biaya SPK
                          </th>
                          <th scope="col" className="py-3 px-4 whitespace-nowrap">
                            Total Biaya Legalitas
                          </th>
                          <th scope="col" className="py-3 px-4 rounded-r-xl whitespace-nowrap">
                            Grand Total Beban
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef2f8] text-[13px]">
                        {paginatedTco.map(
                          ({
                            vehicle: v,
                            totalSpk,
                            spkCount,
                            spkWithCostCount,
                            totalLegalitas,
                            legalitasCount,
                            grandTotal
                          }) => (
                            <tr key={v.id} className="hover:bg-[#f6f9ff] transition-colors">
                              <td className="py-3.5 px-4 font-bold text-[#0f1d38] uppercase whitespace-nowrap">
                                {v.nomor_polisi}
                              </td>
                              <td className="py-3.5 px-4 text-[#475569]">{v.merek_type}</td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div
                                  className={`tabular-nums ${
                                    totalSpk > 0
                                      ? 'font-bold text-[#0f1d38]'
                                      : 'font-medium text-[#64748b]'
                                  }`}
                                >
                                  Rp {totalSpk.toLocaleString('id-ID')}
                                </div>
                                <div className="text-[11px] text-[#64748b]">
                                  {spkCount > 0
                                    ? `${spkCount} SPK selesai${
                                        spkWithCostCount === 0 ? ' (biaya belum diisi)' : ''
                                      }`
                                    : 'Belum ada SPK selesai'}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="font-bold text-[#0f1d38] tabular-nums">
                                  Rp {totalLegalitas.toLocaleString('id-ID')}
                                </div>
                                <div className="text-[11px] text-[#64748b]">
                                  {legalitasCount} transaksi
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-extrabold text-[#b91c1c] whitespace-nowrap tabular-nums">
                                Rp {grandTotal.toLocaleString('id-ID')}
                              </td>
                            </tr>
                          )
                        )}
                        {filteredTco.length === 0 && (
                          <tr>
                            <td colSpan={5} className="py-12 px-6 text-center">
                              <div className="flex flex-col items-center gap-2">
                                <span className="w-10 h-10 rounded-xl bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center">
                                  <IconCard className="w-5 h-5" />
                                </span>
                                <p className="text-[14px] font-bold text-[#0f1d38]">
                                  Belum ada beban biaya SPK maupun legalitas.
                                </p>
                                <p className="text-[12.5px] text-[#64748b]">
                                  Tidak ada beban biaya tercatat pada {tcoYearLabel.toLowerCase()}.
                                </p>
                              </div>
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
                    compactMobile
                  />
                </>
              )}
            </div>
          );
        })()}

      {/* Modal Pembayaran Pajak / Legalitas (Native Dialog: Full-screen Mobile, Centered Desktop) */}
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
        className={`m-0 sm:m-auto p-0 w-full max-w-full h-dvh max-h-dvh sm:w-[calc(100%-2rem)] ${
          formData.useRincian ? 'sm:max-w-[620px]' : 'sm:max-w-[540px]'
        } sm:h-auto sm:max-h-[92dvh] rounded-none sm:rounded-[22px] border-0 sm:border sm:border-[#dfe7f3] bg-white shadow-2xl overflow-hidden backdrop:bg-[#09152f]/50 backdrop:backdrop-blur-[2px]`}
      >
        {showModal && (
          <div className="flex flex-col h-dvh sm:h-auto sm:max-h-[92dvh] bg-[#f8fafd]">
            {/* Modal Header */}
            <div className="px-5 pt-4 pb-4 sm:px-6 sm:pt-5 sm:pb-4 bg-white border-b border-[#e9eff8] shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    disabled={loading || uploadingBukti}
                    onClick={() => {
                      setShowModal(false);
                      setModalError('');
                    }}
                    className="sm:hidden cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[12.5px] font-semibold text-[#182640] disabled:opacity-50"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-3.5 h-3.5"
                      aria-hidden="true"
                    >
                      <path d="M15.5 10h-11M9 5.5 4.5 10 9 14.5" />
                    </svg>
                    <span>Kembali</span>
                  </button>

                  <span className="hidden sm:inline-flex w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] items-center justify-center shrink-0">
                    <IconCard className="w-4 h-4" />
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#1f4bb3] truncate">
                    Legalitas / Pembayaran
                  </span>
                </div>

                <button
                  type="button"
                  disabled={loading || uploadingBukti}
                  onClick={() => {
                    setShowModal(false);
                    setModalError('');
                  }}
                  aria-label="Tutup modal pembayaran"
                  className="hidden sm:inline-flex cursor-pointer items-center justify-center w-9 h-9 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[#475569] transition-colors disabled:opacity-50"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="w-4 h-4"
                    aria-hidden="true"
                  >
                    <path d="M5.5 5.5 14.5 14.5M14.5 5.5l-9 9" />
                  </svg>
                </button>
              </div>

              <h1
                id="legalitas-modal-title"
                className="mt-2.5 text-[22px] sm:text-[24px] font-bold text-[#0f1d38] tracking-[-0.02em] leading-tight"
              >
                {editId ? 'Edit Pembayaran Legalitas' : 'Proses Pembayaran Legalitas'}
              </h1>
              <p className="mt-1 text-[13px] text-[#55657d] leading-relaxed">
                {editId
                  ? 'Perbarui data transaksi pembayaran pajak/STNK.'
                  : 'Catat pembayaran pajak 1 tahunan atau pergantian plat 5 tahunan.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
              {/* Scrollable Form Fields */}
              <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 space-y-4">
                <p className="text-[12px] text-[#64748b]">
                  Kolom bertanda <span className="text-[#dc2626] font-bold">*</span> wajib diisi.
                </p>

                {modalError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] p-3 text-[12.5px] leading-relaxed"
                  >
                    {modalError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="legalitas-vehicle"
                    className="block text-[12.5px] font-bold text-[#0f1d38] mb-1.5"
                  >
                    Pilih Kendaraan <span className="text-[#dc2626]">*</span>
                  </label>
                  <Select
                    inputId="legalitas-vehicle"
                    components={{ Control: VehicleSelectControl }}
                    options={vehicleOptions}
                    value={
                      vehicleOptions.find(
                        (opt) => opt.value.toString() === formData.vehicleId?.toString()
                      ) || null
                    }
                    onChange={(selected) => {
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
                    placeholder="Cari/Pilih Kendaraan"
                    isClearable={!editId}
                    isDisabled={Boolean(editId) || loading}
                    maxMenuHeight={220}
                    menuPlacement="auto"
                    styles={{
                      control: (base, state) => ({
                        ...base,
                        minHeight: '44px',
                        borderRadius: '0.75rem',
                        borderColor: state.isFocused ? '#2451b8' : '#d6dfec',
                        boxShadow: state.isFocused ? '0 0 0 2px rgba(36, 81, 184, 0.15)' : 'none',
                        backgroundColor: '#ffffff',
                        fontSize: '13.5px',
                        '&:hover': { borderColor: '#b9c8e0' }
                      }),
                      placeholder: (base) => ({ ...base, color: '#64748b' }),
                      singleValue: (base) => ({ ...base, color: '#0f1d38', fontWeight: 600 })
                    }}
                  />
                  {editId && (
                    <p className="text-[11.5px] text-[#64748b] mt-1">
                      Unit kendaraan dikunci saat edit untuk mencegah riwayat berpindah ke kendaraan
                      lain.
                    </p>
                  )}
                </div>

                {selectedFormVehicle && (
                  <div className="bg-white border border-[#e3eaf5] rounded-xl p-3 text-[12px] grid grid-cols-2 gap-3">
                    <div>
                      <span className="block text-[11px] font-medium text-[#64748b] mb-0.5">
                        Jatuh Tempo Pajak (1 Thn)
                      </span>
                      <DateStatusCell dateStr={selectedFormVehicle.tgl_jatuh_tempo_pajak} />
                    </div>
                    <div>
                      <span className="block text-[11px] font-medium text-[#64748b] mb-0.5">
                        Jatuh Tempo STNK (5 Thn)
                      </span>
                      <DateStatusCell dateStr={selectedFormVehicle.tgl_jatuh_tempo_stnk} />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="legalitas-jenis"
                    className="block text-[12.5px] font-bold text-[#0f1d38] mb-1.5"
                  >
                    Jenis Pengurusan <span className="text-[#dc2626]">*</span>
                  </label>
                  <select
                    id="legalitas-jenis"
                    disabled={loading}
                    className={`${fieldClass} cursor-pointer font-medium`}
                    value={formData.jenisPengurusan}
                    onChange={(e) => {
                      const nextJenis = e.target.value;
                      setFormData((prev) => ({
                        ...prev,
                        jenisPengurusan: nextJenis,
                        nomorPolisiBaru:
                          prev.nomorPolisiBaru || selectedFormVehicle?.nomor_polisi || ''
                      }));
                    }}
                  >
                    <option value="PAJAK_1_TAHUN">Pajak Tahunan (1 Tahun)</option>
                    <option value="PLAT_5_TAHUN">Pergantian Plat (5 Tahun)</option>
                    <option value="PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN">
                      Pajak Tahunan (1 Tahun) dan Pergantian Plat (5 Tahun)
                    </option>
                  </select>
                </div>

                {['PLAT_5_TAHUN', 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN'].includes(
                  formData.jenisPengurusan
                ) && (
                  <div>
                    <label
                      htmlFor="legalitas-plat-baru"
                      className="block text-[12.5px] font-bold text-[#0f1d38] mb-1"
                    >
                      Nomor Polisi Baru <span className="text-[#dc2626]">*</span>
                    </label>
                    <p id="legalitas-plat-hint" className="text-[11.5px] text-[#64748b] mb-1.5">
                      Biarkan tetap sama jika nomor polisi tidak berubah, atau masukkan plat baru.
                    </p>
                    <input
                      id="legalitas-plat-baru"
                      type="text"
                      required
                      disabled={loading}
                      aria-describedby="legalitas-plat-hint"
                      placeholder="Contoh: DD 1234 XY"
                      className={`${fieldClass} uppercase font-semibold tracking-wide`}
                      value={formData.nomorPolisiBaru}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          nomorPolisiBaru: e.target.value.toUpperCase()
                        })
                      }
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="legalitas-tgl"
                    className="block text-[12.5px] font-bold text-[#0f1d38] mb-1.5"
                  >
                    Tanggal Pembayaran <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="legalitas-tgl"
                    type="date"
                    required
                    disabled={loading}
                    className={`${fieldClass} font-medium`}
                    value={formData.tanggalPembayaran}
                    onChange={(e) =>
                      setFormData({ ...formData, tanggalPembayaran: e.target.value })
                    }
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="legalitas-biaya"
                      className="block text-[12.5px] font-bold text-[#0f1d38]"
                    >
                      Biaya Pengurusan (Rp) <span className="text-[#dc2626]">*</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#047857] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        disabled={loading}
                        checked={Boolean(formData.useRincian)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const yearStr =
                            (formData.tanggalPembayaran || '').slice(0, 4) ||
                            String(new Date().getFullYear());
                          setFormData((prev) => ({
                            ...prev,
                            useRincian: checked,
                            rincianBiaya:
                              prev.rincianBiaya && prev.rincianBiaya.length > 0
                                ? prev.rincianBiaya
                                : buildDefaultFormRincian(yearStr, prev.biayaPengurusan)
                          }));
                        }}
                        className="w-4 h-4 rounded border-[#b9c8e0] text-[#059669] focus:ring-[#059669]"
                      />
                      <span>Rinci komponen biaya</span>
                    </label>
                  </div>

                  {!formData.useRincian ? (
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[13.5px] font-bold text-[#55657d] pointer-events-none">
                        Rp
                      </span>
                      <input
                        id="legalitas-biaya"
                        type="number"
                        required
                        min="0"
                        disabled={loading}
                        placeholder="Misal: 3500000"
                        className={`${fieldClass} pl-10 font-medium tabular-nums`}
                        value={formData.biayaPengurusan}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            biayaPengurusan:
                              e.target.value === '' ? '' : parseInt(e.target.value, 10) || 0
                          })
                        }
                      />
                    </div>
                  ) : (
                    <div className="border border-[#b7e7d0] bg-[#f1fbf6] rounded-2xl p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-bold text-[#065f46]">
                          Daftar Rincian Item Biaya
                        </span>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() =>
                            setFormData((prev) => ({
                              ...prev,
                              rincianBiaya: [
                                ...(prev.rincianBiaya || []),
                                { uraian: '', nominal: 0 }
                              ]
                            }))
                          }
                          className="cursor-pointer text-[11.5px] font-semibold text-[#047857] bg-white border border-[#b7e7d0] px-2.5 py-1 rounded-lg hover:bg-[#e9f8f1]"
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
                            className="col-span-7 bg-white border border-[#d6dfec] rounded-lg px-2.5 py-1.5 text-[12.5px] text-[#0f1d38]"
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
                            className="col-span-4 bg-white border border-[#d6dfec] rounded-lg px-2.5 py-1.5 text-[12.5px] text-right font-mono text-[#0f1d38]"
                            value={item.nominal}
                            onChange={(e) => {
                              const val =
                                e.target.value === ''
                                  ? 0
                                  : Math.max(0, parseInt(e.target.value, 10) || 0);
                              const updated = formData.rincianBiaya.map((row, rIdx) =>
                                rIdx === idx ? { ...row, nominal: val } : row
                              );
                              const sum = updated.reduce(
                                (acc, row) => acc + (Number(row.nominal) || 0),
                                0
                              );
                              setFormData((prev) => ({
                                ...prev,
                                rincianBiaya: updated,
                                biayaPengurusan: sum
                              }));
                            }}
                          />
                          <button
                            type="button"
                            disabled={loading || formData.rincianBiaya.length <= 1}
                            onClick={() => {
                              const updated = formData.rincianBiaya.filter(
                                (_, rIdx) => rIdx !== idx
                              );
                              const sum = updated.reduce(
                                (acc, row) => acc + (Number(row.nominal) || 0),
                                0
                              );
                              setFormData((prev) => ({
                                ...prev,
                                rincianBiaya: updated,
                                biayaPengurusan: sum
                              }));
                            }}
                            className="cursor-pointer col-span-1 text-[#dc2626] hover:text-[#991b1b] disabled:opacity-30 text-xs font-bold text-center"
                            aria-label={`Hapus baris rincian ${idx + 1}`}
                          >
                            ✕
                          </button>
                        </div>
                      ))}

                      <div className="pt-2 border-t border-[#cdeee0] flex justify-between items-center text-[13px] font-bold text-[#0f1d38]">
                        <span>Total Otomatis</span>
                        <span className="tabular-nums">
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
                          className="bg-white border border-[#d6dfec] rounded-lg px-2.5 py-1.5 text-[12px]"
                          value={formData.nomorDokumenBiaya}
                          onChange={(e) =>
                            setFormData({ ...formData, nomorDokumenBiaya: e.target.value })
                          }
                        />
                        <input
                          type="text"
                          disabled={loading}
                          placeholder="Digunakan pada (misal: Kantor Pusat)"
                          className="bg-white border border-[#d6dfec] rounded-lg px-2.5 py-1.5 text-[12px]"
                          value={formData.digunakanPada}
                          onChange={(e) =>
                            setFormData({ ...formData, digunakanPada: e.target.value })
                          }
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Bukti Pembayaran Card */}
                <div className="bg-white border border-[#e3eaf5] rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <label
                        htmlFor="legalitas-bukti-url"
                        className="block text-[13px] font-bold text-[#0f1d38]"
                      >
                        Bukti Pembayaran / SKPD / Kwitansi
                      </label>
                      <span className="block text-[11.5px] text-[#64748b] mt-0.5">Opsional</span>
                    </div>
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
                      className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#edf3ff] hover:bg-[#dfeaff] text-[#1f4bb3] border border-[#d6e4ff] text-[12.5px] font-semibold disabled:opacity-50 shrink-0 transition-colors"
                    >
                      <IconUpload />
                      <span>{uploadingBukti ? 'Mengunggah...' : 'Unggah File'}</span>
                    </button>
                  </div>

                  <p id="legalitas-bukti-hint" className="text-[12px] text-[#64748b] leading-relaxed">
                    Unggah foto/PDF (maks. 4 MB) agar tersimpan otomatis, atau tempel tautan
                    dokumen eksternal.
                  </p>

                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7a8ba8] pointer-events-none">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-4 h-4"
                        aria-hidden="true"
                      >
                        <path d="M8.5 11.5 11.5 8.5M7 9l-1.8 1.8a2.8 2.8 0 0 0 4 4L11 13M13 11l1.8-1.8a2.8 2.8 0 0 0-4-4L9 7" />
                      </svg>
                    </span>
                    <input
                      id="legalitas-bukti-url"
                      type="url"
                      disabled={loading || uploadingBukti}
                      aria-describedby="legalitas-bukti-hint"
                      placeholder="https://..."
                      className={`${fieldClass} pl-10`}
                      value={formData.dokumenBuktiUrl}
                      onChange={(e) =>
                        setFormData({ ...formData, dokumenBuktiUrl: e.target.value })
                      }
                    />
                  </div>

                  {formData.dokumenBuktiUrl && (
                    <div className="flex items-center justify-between gap-2 bg-[#f5f8fd] border border-[#cdeee0] rounded-xl px-3 py-2 text-[12px]">
                      <a
                        href={formData.dokumenBuktiUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#1f4bb3] hover:underline font-semibold truncate"
                      >
                        Lihat file bukti terlampir
                      </a>
                      <button
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, dokumenBuktiUrl: '' }))}
                        className="cursor-pointer text-[#dc2626] hover:text-[#991b1b] font-semibold shrink-0"
                      >
                        Hapus
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Footer */}
              <div className="px-5 py-3.5 sm:px-6 sm:py-4 bg-white border-t border-[#e6ecf5] flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={loading || uploadingBukti}
                  onClick={() => {
                    setShowModal(false);
                    setModalError('');
                  }}
                  className="cursor-pointer min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#182640] border border-[#d6dfec] font-semibold text-[13.5px] disabled:opacity-50 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading || uploadingBukti}
                  className="cursor-pointer disabled:cursor-not-allowed flex-1 sm:flex-none min-h-[42px] px-5 py-2 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] active:bg-[#15347d] text-white font-semibold text-[13.5px] inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)] disabled:opacity-60 transition-colors"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-4 h-4 shrink-0"
                    aria-hidden="true"
                  >
                    <path d="m4.5 10.5 3.5 3.5 7.5-8" />
                  </svg>
                  <span>{loading ? 'Menyimpan...' : 'Simpan Pembayaran'}</span>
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
        className="m-auto p-0 rounded-2xl w-[calc(100%-2rem)] max-w-md shadow-2xl border border-[#dfe7f3] bg-white max-h-[90dvh] overflow-y-auto backdrop:bg-[#09152f]/50 backdrop:backdrop-blur-[2px]"
      >
        {riwayatToDelete && (
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 pb-3.5 border-b border-[#eef2f8] mb-4">
              <div>
                <h1 id="legalitas-delete-title" className="text-[17px] font-bold text-[#b91c1c]">
                  Konfirmasi Hapus Riwayat Legalitas
                </h1>
                <p className="text-[12px] text-[#64748b] mt-0.5">
                  Penghapusan transaksi memengaruhi total biaya tahunan &amp; Laporan TCO.
                </p>
              </div>
              <button
                type="button"
                disabled={deletingRecord}
                onClick={() => {
                  setRiwayatToDelete(null);
                  setDeleteError('');
                }}
                className="cursor-pointer p-1 text-[#64748b] hover:text-[#0f1d38] font-bold text-lg leading-none"
                aria-label="Tutup modal hapus riwayat"
              >
                ✕
              </button>
            </div>

            <div className="bg-[#f5f8fd] border border-[#e3eaf5] rounded-xl p-3.5 mb-4 text-[12.5px] space-y-1">
              <p>
                <span className="text-[#64748b]">No. Polisi:</span>{' '}
                <strong className="text-[#0f1d38] uppercase">
                  {riwayatToDelete.vehicle?.nomor_polisi || '–'}
                </strong>
              </p>
              <p>
                <span className="text-[#64748b]">Tanggal Pembayaran:</span>{' '}
                <strong className="text-[#1e293b]">
                  {riwayatToDelete.tanggal_pembayaran || '–'}
                </strong>
              </p>
              <p>
                <span className="text-[#64748b]">Jenis Pengurusan:</span>{' '}
                <strong className="text-[#1e293b]">
                  {JENIS_PENGURUSAN_LABELS[riwayatToDelete.jenis_pengurusan] ||
                    riwayatToDelete.jenis_pengurusan}
                </strong>
              </p>
              <p>
                <span className="text-[#64748b]">Nominal Biaya:</span>{' '}
                <strong className="text-[#b91c1c] tabular-nums">
                  Rp {(Number(riwayatToDelete.biaya_pengurusan) || 0).toLocaleString('id-ID')}
                </strong>
              </p>
            </div>

            <div className="bg-[#eef4ff] border border-[#d6e4ff] text-[#1e3a8a] p-3 rounded-xl text-[12px] mb-4 leading-relaxed">
              <strong>Jejak Audit Keuangan:</strong> Snapshot lengkap transaksi ini akan tetap
              dicatat pada Tab <strong>Log Aktivitas</strong>. Gunakan tombol <strong>Edit</strong>{' '}
              jika hanya ingin mengoreksi nominal atau tanggal.
            </div>

            {deleteError && (
              <div
                role="alert"
                className="bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] p-3 rounded-xl text-[12px] mb-4 leading-relaxed"
              >
                {deleteError}
              </div>
            )}

            <div className="mb-5">
              <label
                htmlFor="delete-legalitas-confirm"
                className="block text-[12.5px] font-semibold text-[#182640] mb-1.5"
              >
                Ketik{' '}
                <code className="bg-[#fdeeee] text-[#b91c1c] px-1.5 py-0.5 rounded font-bold">
                  HAPUS
                </code>{' '}
                untuk mengonfirmasi:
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
                className={`${fieldClass} uppercase`}
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-[#eef2f8]">
              <button
                type="button"
                autoFocus
                disabled={deletingRecord}
                onClick={() => {
                  setRiwayatToDelete(null);
                  setDeleteError('');
                }}
                className="cursor-pointer w-full sm:w-auto min-h-[40px] px-4 py-2 text-[13px] rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] font-semibold text-[#334155]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingRecord || deleteConfirmText.trim().toUpperCase() !== 'HAPUS'}
                onClick={handleConfirmDelete}
                className="cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto min-h-[40px] px-5 py-2 text-[13px] rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-semibold disabled:opacity-50"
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
