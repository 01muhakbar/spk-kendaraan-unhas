import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Select from 'react-select';
import { useAuth } from '../context/AuthContext';
import { formatStatusOperasional } from '../constants/vehicleStandards';
import { formatDateShortId } from '../utils/tabelPekerjaan';

const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.PROD ? '' : 'http://localhost:5000');
const API = import.meta.env.VITE_API_URL || `${API_BASE}/api/v1`;

const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const getLocalTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const IconArrowLeft = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </svg>
);

const IconSend = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <line x1="22" y1="2" x2="11" y2="13" />
    <polygon points="22 2 15 22 11 13 2 9 22 2" />
  </svg>
);

const IconUpload = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

// Komponen untuk satu baris tabel pengecekan (Lembar 3)
const RowPengecekan = ({ row, index, canRemove, onChange, onRemove }) => (
  <tr className="border-b border-gray-200">
    <td className="p-2 text-center text-gray-500 w-8">{index + 1}</td>
    <td className="p-2">
      <input
        type="text"
        aria-label={`Komponen rusak baris ${index + 1}`}
        className="w-full p-1.5 border border-gray-300 rounded text-sm focus:ring-blue-500 focus:border-blue-500"
        placeholder="Nama komponen yang rusak..."
        value={row.komponenRusak}
        onChange={e => onChange(index, 'komponenRusak', e.target.value)}
      />
    </td>
    <td className="p-2 w-44">
      <select
        aria-label={`Rekomendasi baris ${index + 1}`}
        className="w-full p-1.5 border border-gray-300 rounded text-sm bg-white"
        value={row.rekomendasi}
        onChange={e => onChange(index, 'rekomendasi', e.target.value)}
      >
        <option value="">-- Pilih --</option>
        <option value="Perbaikan">Perbaikan</option>
        <option value="Penggantian">Penggantian</option>
        <option value="Perbaikan & Penggantian">Perbaikan &amp; Penggantian</option>
      </select>
    </td>
    <td className="p-2">
      <input
        type="text"
        aria-label={`Keterangan baris ${index + 1}`}
        className="w-full p-1.5 border border-gray-300 rounded text-sm focus:ring-blue-500 focus:border-blue-500"
        placeholder="Keterangan tambahan..."
        value={row.keterangan}
        onChange={e => onChange(index, 'keterangan', e.target.value)}
      />
    </td>
    <td className="p-2 text-center w-10">
      <button
        type="button"
        disabled={!canRemove}
        onClick={() => onRemove(index)}
        className="cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed text-red-500 hover:text-red-700 font-bold text-lg leading-none px-1"
        aria-label={`Hapus baris pengecekan ${index + 1}`}
      >
        ×
      </button>
    </td>
  </tr>
);

// Komponen untuk satu baris tabel pekerjaan (Lembar 5)
const RowPekerjaan = ({ row, index, canRemove, onChange, onRemove }) => (
  <tr className="border-b border-gray-200">
    <td className="p-2 text-center text-gray-500 w-8">{index + 1}</td>
    <td className="p-2">
      <input
        type="text"
        aria-label={`Jenis pekerjaan baris ${index + 1}`}
        className="w-full p-1.5 border border-gray-300 rounded text-sm focus:ring-blue-500 focus:border-blue-500"
        placeholder="Jenis pekerjaan dan spesifikasi..."
        value={row.jenisPekerjaan}
        onChange={e => onChange(index, 'jenisPekerjaan', e.target.value)}
      />
    </td>
    <td className="p-2 w-28">
      <input
        type="text"
        aria-label={`Satuan baris ${index + 1}`}
        className="w-full p-1.5 border border-gray-300 rounded text-sm focus:ring-blue-500 focus:border-blue-500"
        placeholder="Unit, Ls..."
        value={row.satuan}
        onChange={e => onChange(index, 'satuan', e.target.value)}
      />
    </td>
    <td className="p-2 w-24">
      <input
        type="number"
        min="0"
        step="any"
        aria-label={`Kuantitas baris ${index + 1}`}
        className="w-full p-1.5 border border-gray-300 rounded text-sm focus:ring-blue-500 focus:border-blue-500"
        placeholder="1"
        value={row.kuantitas}
        onChange={e => onChange(index, 'kuantitas', e.target.value)}
      />
    </td>
    <td className="p-2 text-center w-10">
      <button
        type="button"
        disabled={!canRemove}
        onClick={() => onRemove(index)}
        className="cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed text-red-500 hover:text-red-700 font-bold text-lg leading-none px-1"
        aria-label={`Hapus baris pekerjaan ${index + 1}`}
      >
        ×
      </button>
    </td>
  </tr>
);

const CreateSPK = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isClient = user?.role === 'CLIENT';
  const isLockedClientVehicle = isClient && Boolean(user?.kendaraan_id);
  const isClientUnlinked = isClient && !user?.kendaraan_id;
  const navigate = useNavigate();

  const [kendaraans, setKendaraans] = useState([]);
  const [activeWarranties, setActiveWarranties] = useState([]);
  const [loadingVehicles, setLoadingVehicles] = useState(true);
  const [vehicleLiveConnected, setVehicleLiveConnected] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoUploadedNotice, setPhotoUploadedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const submitLockRef = useRef(false);
  const photoInputRef = useRef(null);
  const errorAlertRef = useRef(null);

  const [formData, setFormData] = useState(() => ({
    kendaraanId: user?.kendaraan_id ? String(user.kendaraan_id) : '',
    tanggalLaporan: getLocalTodayISO(),
    daftarKerusakan: [''],
    foto_kondisi_awal: '',
    // Lembar 3
    tanggalPengecekan: '',
    tabelPengecekan: [{ komponenRusak: '', rekomendasi: '', keterangan: '' }],
    // Lembar 5
    penerimaType: 'Otomatis',
    pelaporType: 'Otomatis',
    tabelPekerjaanType: 'Otomatis',
    tabelPekerjaan: [{ jenisPekerjaan: '', satuan: '', kuantitas: '' }]
  }));

  useEffect(() => {
    let cancelled = false;
    const fetchMasterData = async () => {
      setLoadingVehicles(true);
      try {
        const vehUrl = isAdmin ? `${API}/vehicles?operationalOnly=true` : `${API}/vehicles`;
        const resK = await axios.get(vehUrl);
        if (cancelled) return;
        const list = Array.isArray(resK.data) ? resK.data : [];
        setKendaraans(list);
        if (user?.kendaraan_id) {
          setFormData(prev => ({ ...prev, kendaraanId: String(user.kendaraan_id) }));
        } else if (list.length === 1) {
          setFormData(prev => ({ ...prev, kendaraanId: prev.kendaraanId || String(list[0].id) }));
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMsg(error?.response?.data?.error || 'Gagal memuat daftar kendaraan dari server. Silakan muat ulang halaman.');
        }
      } finally {
        if (!cancelled) setLoadingVehicles(false);
      }
    };
    fetchMasterData();
    return () => { cancelled = true; };
  }, [isAdmin, user?.kendaraan_id]);

  // Sinkronisasi realtime daftar kendaraan saat Admin menambah/mengubah Master Kendaraan di tab lain
  useEffect(() => {
    if (typeof EventSource === 'undefined' && !isClient) return undefined;

    const silentRefreshVehicles = async () => {
      try {
        const vehUrl = isAdmin ? `${API}/vehicles?operationalOnly=true` : `${API}/vehicles`;
        const resK = await axios.get(vehUrl);
        if (Array.isArray(resK.data)) setKendaraans(resK.data);
      } catch {
        // silent fallback
      }
    };

    let es = null;
    if (isAdmin && typeof EventSource !== 'undefined') {
      try {
        es = new EventSource(`${API}/vehicles/events`, { withCredentials: true });
        es.addEventListener('connected', () => setVehicleLiveConnected(true));
        es.addEventListener('vehicle_update', silentRefreshVehicles);
        es.onerror = () => setVehicleLiveConnected(false);
      } catch {
        // fallback ignore
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        silentRefreshVehicles();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (es) es.close();
      setVehicleLiveConnected(false);
    };
  }, [isAdmin, isClient]);

  const selectedKendaraan = kendaraans.find(k => String(k.id) === String(formData.kendaraanId));
  const isSelectedVehicleNonOperational = Boolean(
    selectedKendaraan?.status_operasional && selectedKendaraan.status_operasional !== 'AKTIF'
  );

  // Cek garansi aktif pada SPK sebelumnya untuk kendaraan yang dipilih (Cost Avoidance)
  useEffect(() => {
    const vehicleId = String(formData.kendaraanId || '').trim();
    if (!vehicleId) {
      setActiveWarranties([]);
      return undefined;
    }
    let active = true;
    const loadWarranties = async () => {
      try {
        const { data } = await axios.get(`${API}/spk/active-warranty/${encodeURIComponent(vehicleId)}`);
        if (active) setActiveWarranties(Array.isArray(data) ? data : []);
      } catch {
        if (active) setActiveWarranties([]);
      }
    };
    loadWarranties();
    return () => { active = false; };
  }, [formData.kendaraanId]);

  const vehicleOptions = kendaraans.map(k => ({
    value: String(k.id),
    label: `${(k.nomor_polisi || '').toUpperCase()} — ${k.merek_type || '-'}${k.unit_kerja ? ` [${k.unit_kerja}]` : ''}${k.nama_sopir ? ` (${k.nama_sopir})` : ''}`
  }));

  // Handlers: Daftar Kerusakan
  const handleKerusakanChange = (i, val) => {
    const newDaftar = [...formData.daftarKerusakan];
    newDaftar[i] = val;

    // Auto-sync ke tabel pengecekan (Lembar 3) dan tabel pekerjaan (Lembar 5) jika index ada
    const newPengecekan = [...formData.tabelPengecekan];
    if (newPengecekan[i]) {
      newPengecekan[i] = { ...newPengecekan[i], komponenRusak: val };
    }

    const newPekerjaan = [...formData.tabelPekerjaan];
    if (newPekerjaan[i]) {
      newPekerjaan[i] = { ...newPekerjaan[i], jenisPekerjaan: val };
    }

    setFormData(prev => ({
      ...prev,
      daftarKerusakan: newDaftar,
      tabelPengecekan: newPengecekan,
      tabelPekerjaan: newPekerjaan
    }));
  };

  const addKerusakan = () => {
    setFormData(prev => ({
      ...prev,
      daftarKerusakan: [...prev.daftarKerusakan, ''],
      tabelPengecekan: [...prev.tabelPengecekan, { komponenRusak: '', rekomendasi: '', keterangan: '' }],
      tabelPekerjaan: [...prev.tabelPekerjaan, { jenisPekerjaan: '', satuan: '', kuantitas: '' }]
    }));
  };

  const removeKerusakan = (i) => {
    setFormData(prev => {
      const newDaftar = prev.daftarKerusakan.filter((_, idx) => idx !== i);
      const newPengecekan = prev.tabelPengecekan.filter((_, idx) => idx !== i);
      const newPekerjaan = prev.tabelPekerjaan.filter((_, idx) => idx !== i);
      return {
        ...prev,
        daftarKerusakan: newDaftar.length ? newDaftar : [''],
        tabelPengecekan: newPengecekan.length ? newPengecekan : [{ komponenRusak: '', rekomendasi: '', keterangan: '' }],
        tabelPekerjaan: newPekerjaan.length ? newPekerjaan : [{ jenisPekerjaan: '', satuan: '', kuantitas: '' }]
      };
    });
  };

  // Handlers: Tabel Pengecekan
  const handlePengecekanChange = (i, field, val) => {
    setFormData(prev => {
      const arr = [...prev.tabelPengecekan];
      arr[i] = { ...arr[i], [field]: val };
      return { ...prev, tabelPengecekan: arr };
    });
  };
  const addPengecekan = () => setFormData(prev => ({
    ...prev,
    tabelPengecekan: [...prev.tabelPengecekan, { komponenRusak: '', rekomendasi: '', keterangan: '' }]
  }));
  const removePengecekan = (i) => {
    setFormData(prev => {
      if (prev.tabelPengecekan.length <= 1) return prev;
      return { ...prev, tabelPengecekan: prev.tabelPengecekan.filter((_, idx) => idx !== i) };
    });
  };

  // Handlers: Tabel Pekerjaan
  const handlePekerjaanChange = (i, field, val) => {
    setFormData(prev => {
      const arr = [...prev.tabelPekerjaan];
      arr[i] = { ...arr[i], [field]: val };
      return { ...prev, tabelPekerjaan: arr };
    });
  };
  const addPekerjaan = () => setFormData(prev => ({
    ...prev,
    tabelPekerjaan: [...prev.tabelPekerjaan, { jenisPekerjaan: '', satuan: '', kuantitas: '' }]
  }));
  const removePekerjaan = (i) => {
    setFormData(prev => {
      if (prev.tabelPekerjaan.length <= 1) return prev;
      return { ...prev, tabelPekerjaan: prev.tabelPekerjaan.filter((_, idx) => idx !== i) };
    });
  };

  const handleTanggalLaporanChange = (e) => {
    const newDate = e.target.value;
    setFormData(prev => ({
      ...prev,
      tanggalLaporan: newDate,
      ...(prev.tanggalPengecekan && prev.tanggalPengecekan === prev.tanggalLaporan
        ? { tanggalPengecekan: newDate }
        : {})
    }));
  };

  const handlePhotoUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMsg('');

    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      setErrorMsg('Format foto kondisi awal harus JPG, PNG, atau WEBP.');
      event.target.value = '';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setErrorMsg('Ukuran foto kondisi awal maksimal 4 MB.');
      event.target.value = '';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setUploadingPhoto(true);
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await axios.post(`${API}/spk/upload-evidence?type=kondisi_awal`, body);
      setFormData(prev => ({ ...prev, foto_kondisi_awal: data.url }));
      setPhotoUploadedNotice(true);
    } catch (err) {
      setPhotoUploadedNotice(false);
      setErrorMsg(err?.response?.data?.error || err?.response?.data?.message || 'Gagal mengunggah foto kondisi awal.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      requestAnimationFrame(() => errorAlertRef.current?.focus());
    } finally {
      setUploadingPhoto(false);
      event.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current || uploadingPhoto) return;
    setErrorMsg('');

    if (isClientUnlinked) {
      setErrorMsg('Akun Anda belum terhubung dengan kendaraan dinas. Silakan hubungi Admin Rektorat terlebih dahulu.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      requestAnimationFrame(() => errorAlertRef.current?.focus());
      return;
    }

    if (!formData.kendaraanId) {
      setErrorMsg('Nomor Polisi kendaraan wajib dipilih.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      requestAnimationFrame(() => errorAlertRef.current?.focus());
      return;
    }

    const cleanedKerusakan = formData.daftarKerusakan
      .map(item => String(item || '').trim())
      .filter(Boolean);
    if (cleanedKerusakan.length === 0) {
      setErrorMsg('Daftar dugaan kerusakan wajib diisi minimal 1 item yang valid.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      requestAnimationFrame(() => errorAlertRef.current?.focus());
      return;
    }

    const cleanedPengecekan = isAdmin
      ? formData.tabelPengecekan
          .map(row => ({
            komponenRusak: String(row.komponenRusak || '').trim(),
            rekomendasi: String(row.rekomendasi || '').trim(),
            keterangan: String(row.keterangan || '').trim()
          }))
          .filter(row => row.komponenRusak || row.rekomendasi || row.keterangan)
      : [];

    const cleanedPekerjaan = isAdmin && formData.tabelPekerjaanType !== 'Manual'
      ? formData.tabelPekerjaan
          .map(row => ({
            jenisPekerjaan: String(row.jenisPekerjaan || '').trim(),
            satuan: String(row.satuan || '').trim(),
            kuantitas: row.kuantitas !== undefined && row.kuantitas !== null ? String(row.kuantitas).trim() : ''
          }))
          .filter(row => row.jenisPekerjaan || row.satuan || row.kuantitas)
      : [];

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const payload = {
        vehicleId: formData.kendaraanId,
        tanggalLaporan: formData.tanggalLaporan,
        daftarKerusakan: cleanedKerusakan,
        foto_kondisi_awal: formData.foto_kondisi_awal?.trim() || null,
        pelaporType: formData.pelaporType,
        ...(isAdmin
          ? {
              tanggalPengecekan: formData.tanggalPengecekan || null,
              tabelPengecekan: cleanedPengecekan,
              penerimaType: formData.penerimaType,
              tabelPekerjaanType: formData.tabelPekerjaanType,
              tabelPekerjaan: cleanedPekerjaan
            }
          : {})
      };
      await axios.post(`${API}/spk`, payload);
      navigate('/', {
        replace: true,
        state: {
          spkCreatedNotice: 'Pengajuan SPK berhasil dikirim dan ditempatkan di bagian teratas daftar Riwayat SPK Terbaru.'
        }
      });
    } catch (error) {
      if (!error.response) {
        setErrorMsg('Gagal terhubung ke server (Network Error). Pastikan backend aktif.');
      } else {
        const dataErr = error.response?.data?.error || error.response?.data?.message;
        setErrorMsg(`Gagal membuat pengajuan SPK: ${typeof dataErr === 'string' ? dataErr : JSON.stringify(dataErr) || error.message}`);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      requestAnimationFrame(() => errorAlertRef.current?.focus());
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const inputClass = 'w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors bg-white';
  const readonlyClass = 'w-full p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg text-sm text-blue-900 font-medium';
  const sectionClass = 'bg-white p-5 sm:p-6 rounded-xl border border-gray-200 shadow-sm';
  const labelClass = 'block text-sm font-semibold text-gray-700 mb-1.5';

  return (
    <div className="max-w-5xl mx-auto py-4 sm:py-8 px-3 sm:px-4">
      {/* Top Bar Back Button + Header */}
      <div className="mb-4 flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="cursor-pointer inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-blue-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded"
        >
          <IconArrowLeft />
          <span>Kembali ke Dashboard</span>
        </button>
        {isAdmin && (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
              vehicleLiveConnected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-gray-100 text-gray-500 border-gray-200'
            }`}
            title={vehicleLiveConnected ? 'Daftar kendaraan tersinkronisasi realtime' : 'Menghubungkan sinkronisasi kendaraan...'}
          >
            <span className={`w-2 h-2 rounded-full ${vehicleLiveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`}></span>
            {vehicleLiveConnected ? 'Master Kendaraan Live' : 'Offline'}
          </span>
        )}
      </div>

      {/* Header */}
      <div className="bg-gradient-to-r from-blue-700 to-blue-500 text-white p-5 sm:p-6 rounded-xl mb-6 shadow-lg">
        <h1 className="text-xl sm:text-2xl font-bold">
          {isClient ? 'Ajukan Perbaikan Kendaraan Dinas' : 'Buat SPK Perbaikan Kendaraan'}
        </h1>
        <p className="text-blue-100 text-xs sm:text-sm mt-1">
          {isAdmin
            ? 'Isi satu formulir pengajuan — data akan otomatis terisi ke lembar dokumen SPK (Lembar 1–5).'
            : 'Ajukan permohonan perbaikan kendaraan dinas Anda — data kerusakan akan otomatis disinkronkan ke dokumen SPK setelah diverifikasi Administrator.'}
        </p>
      </div>

      {isClientUnlinked && (
        <div role="alert" className="bg-amber-50 border-l-4 border-amber-500 p-4 mb-6 text-sm text-amber-900 rounded-r shadow-sm">
          <p className="font-bold">Kendaraan Dinas Belum Terhubung ke Akun Anda</p>
          <p className="mt-0.5">
            Akun pengemudi Anda belum ditautkan ke kendaraan dinas mana pun di Master Kendaraan. Silakan hubungi Admin Rektorat agar kendaraan dinas Anda ditautkan terlebih dahulu sebelum mengajukan SPK.
          </p>
        </div>
      )}

      {errorMsg && (
        <div
          ref={errorAlertRef}
          tabIndex={-1}
          role="alert"
          className="bg-red-50 border-l-4 border-red-500 p-4 mb-6 text-sm text-red-700 rounded-r shadow-sm flex justify-between items-start gap-2 focus:outline-none focus:ring-2 focus:ring-red-400"
        >
          <div>
            <p className="font-bold">Perhatian</p>
            <p>{errorMsg}</p>
          </div>
          <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer font-bold text-lg leading-none" aria-label="Tutup pesan error">&times;</button>
        </div>
      )}

      {selectedKendaraan?.status_legalitas === 'EXPIRED' && (
        <div role="status" className="bg-amber-50 border-l-4 border-amber-500 p-4 mb-6 text-sm text-amber-800 rounded-r shadow-sm">
          <p className="font-bold">Informasi Legalitas Kendaraan</p>
          <p>
            Status pajak/legalitas kendaraan ini tercatat <strong>EXPIRED</strong>. Pembuatan SPK perbaikan tetap diizinkan —{' '}
            {isAdmin
              ? 'silakan lanjutkan pengajuan SPK dan selesaikan administrasi pajak pada Menu Legalitas bila diperlukan.'
              : 'silakan lanjutkan pengajuan SPK dan informasikan ke Admin Rektorat terkait perpanjangan pajak/STNK kendaraan.'}
          </p>
        </div>
      )}

      {isSelectedVehicleNonOperational && (
        <div role="alert" className="bg-red-50 border-l-4 border-red-500 p-4 mb-6 text-sm text-red-800 rounded-r shadow-sm">
          <p className="font-bold">Kendaraan Berstatus Non-Operasional ({formatStatusOperasional(selectedKendaraan.status_operasional)})</p>
          <p className="mt-0.5">
            Kendaraan dinas ini sedang berstatus <strong>{formatStatusOperasional(selectedKendaraan.status_operasional)}</strong> di Master Kendaraan, sehingga tidak dapat diajukan SPK perbaikan baru. Hubungi Admin Rektorat apabila status operasional perlu diperbarui.
          </p>
        </div>
      )}

      {activeWarranties.length > 0 && (
        <div role="status" className="bg-emerald-50 border-l-4 border-emerald-600 p-4 mb-6 text-xs sm:text-sm text-emerald-950 rounded-r shadow-sm space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-emerald-900">
              🛡️ Pengingat Garansi Masih Aktif ({activeWarranties.length} Riwayat SPK)
            </p>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
              Cek sebelum terbitkan biaya baru
            </span>
          </div>
          <p className="text-xs text-emerald-800">
            Kendaraan ini masih berada dalam masa garansi perbaikan sebelumnya. Pastikan kerusakan yang dilaporkan bukan komponen yang sama agar dapat diklaim garansi ke bengkel rekanan:
          </p>
          <div className="space-y-2">
            {activeWarranties.slice(0, 3).map((w) => (
              <div key={w.id} className="bg-white/90 border border-emerald-200 rounded-lg p-2.5 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-bold text-gray-900">
                    {w.nomorSPK} • {w.vendorName}
                  </span>
                  <span className="font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    Berlaku s.d. {formatDateShortId(w.tanggalBerakhirGaransi)}
                  </span>
                </div>
                {Array.isArray(w.items) && w.items.length > 0 && (
                  <p className="text-gray-700">
                    <span className="font-semibold">Item dikerjakan sebelumnya:</span>{' '}
                    {w.items.slice(0, 6).join(', ')}{w.items.length > 6 ? ` (+${w.items.length - 6} item lainnya)` : ''}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* SECTION 1: Data Kendaraan */}
        <div className={sectionClass}>
          <div className="flex items-center gap-2 mb-5 flex-wrap">
            <span className="bg-blue-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shrink-0">1</span>
            <h2 className="text-base sm:text-lg font-bold text-gray-800">Data Kendaraan &amp; Pelapor</h2>
            <span className="ml-auto text-xs text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full font-semibold">Lembar 1 • Auto-Fill</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="create-spk-vehicle" className={labelClass}>
                Nomor Polisi <span className="text-red-500">*</span>
              </label>
              {isLockedClientVehicle ? (
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 w-full p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg text-sm">
                    <span id="create-spk-vehicle" className="font-bold text-blue-950 uppercase tracking-wide">
                      {loadingVehicles
                        ? 'Memuat data kendaraan...'
                        : (selectedKendaraan?.nomor_polisi || user?.kendaraan?.nomor_polisi || '—')}
                    </span>
                    <span className="text-[11px] font-semibold bg-white text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full shrink-0">
                      Terikat Akun
                    </span>
                  </div>
                  <p id="create-spk-vehicle-hint" className="text-xs text-blue-700">
                    Kendaraan dinas terikat otomatis pada akun Anda dan tidak dapat diganti.
                  </p>
                </div>
              ) : (
                <Select
                  inputId="create-spk-vehicle"
                  name="vehicleId"
                  options={vehicleOptions}
                  value={vehicleOptions.find(opt => opt.value === String(formData.kendaraanId)) || null}
                  onChange={selected => setFormData(prev => ({ ...prev, kendaraanId: selected ? selected.value : '' }))}
                  placeholder={
                    loadingVehicles
                      ? 'Memuat daftar kendaraan...'
                      : isClientUnlinked
                      ? 'Belum ada kendaraan terikat pada akun Anda'
                      : '-- Cari No. Polisi, Merek, atau Sopir --'
                  }
                  isClearable={!isLockedClientVehicle}
                  isDisabled={isClientUnlinked || loadingVehicles}
                  isLoading={loadingVehicles}
                  styles={{
                    control: (base) => ({ ...base, minHeight: '42px', borderRadius: '0.5rem', borderColor: '#d1d5db' })
                  }}
                />
              )}
            </div>
            <div>
              <label htmlFor="create-spk-tanggal" className={labelClass}>
                Tanggal Laporan <span className="text-red-500">*</span>
              </label>
              <input
                id="create-spk-tanggal"
                name="tanggalLaporan"
                type="date"
                className={inputClass}
                value={formData.tanggalLaporan}
                onChange={handleTanggalLaporanChange}
                required
              />
            </div>
            <div>
              <label htmlFor="create-spk-merek" className={labelClass}>
                Merek / Type <span className="text-xs font-normal text-blue-500">(Otomatis dari Master)</span>
              </label>
              <input id="create-spk-merek" type="text" readOnly className={readonlyClass} value={selectedKendaraan?.merek_type || user?.kendaraan?.merek_type || '—'} />
            </div>
            <div>
              <label htmlFor="create-spk-jenis" className={labelClass}>
                Jenis Kendaraan <span className="text-xs font-normal text-blue-500">(Otomatis dari Master)</span>
              </label>
              <input id="create-spk-jenis" type="text" readOnly className={readonlyClass} value={selectedKendaraan?.jenis_kendaraan || '—'} />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="create-spk-sopir" className={labelClass}>
                Pengguna / Nama Sopir <span className="text-xs font-normal text-blue-500">(Otomatis dari Master)</span>
              </label>
              <input id="create-spk-sopir" type="text" readOnly className={readonlyClass} value={selectedKendaraan?.nama_sopir || '—'} />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="create-spk-pelapor-type" className={labelClass}>
                Pengisian Nama &quot;Yang Melaporkan / Sopir&quot; (Lembar 1)
              </label>
              <select
                id="create-spk-pelapor-type"
                name="pelaporType"
                className={inputClass}
                value={formData.pelaporType}
                onChange={e => setFormData(prev => ({ ...prev, pelaporType: e.target.value }))}
              >
                <option value="Otomatis">
                  {selectedKendaraan?.nama_sopir
                    ? `Otomatis (Tercetak: ${selectedKendaraan.nama_sopir})`
                    : 'Otomatis (Tercetak Nama Sopir dari Master)'}
                </option>
                <option value="Manual">Manual (Dikosongkan untuk tulis tangan)</option>
              </select>
            </div>
          </div>
        </div>

        {/* SECTION 2: Daftar Kerusakan (Lembar 1 & 4) */}
        <div className={sectionClass}>
          <div className="flex items-center gap-2 mb-5 flex-wrap">
            <span className="bg-blue-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shrink-0">2</span>
            <h2 className="text-base sm:text-lg font-bold text-gray-800">Daftar Dugaan Kerusakan &amp; Foto Awal</h2>
            <span className="ml-auto text-xs text-gray-500 font-medium">
              {formData.daftarKerusakan.length} / 17 item • Lembar 1, 3, 4 &amp; 5
            </span>
          </div>
          <div className="space-y-2">
            {formData.daftarKerusakan.map((kerusakan, i) => (
              <div key={i} className="flex gap-2 items-center">
                <span className="text-sm font-bold text-gray-500 w-6 text-right shrink-0">{i + 1}.</span>
                <input
                  type="text"
                  name={`daftarKerusakan_${i + 1}`}
                  maxLength={250}
                  aria-label={`Deskripsi kerusakan ke-${i + 1}`}
                  className="flex-1 p-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Contoh: Kanvas rem depan berbunyi saat direm..."
                  value={kerusakan}
                  onChange={e => handleKerusakanChange(i, e.target.value)}
                  required
                />
                {formData.daftarKerusakan.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeKerusakan(i)}
                    className="cursor-pointer text-red-500 hover:text-red-700 font-bold text-xl w-7 h-7 flex items-center justify-center rounded hover:bg-red-50"
                    aria-label={`Hapus kerusakan ke-${i + 1}`}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
            {formData.daftarKerusakan.length < 17 ? (
              <button
                type="button"
                onClick={addKerusakan}
                className="cursor-pointer text-sm text-blue-600 hover:text-blue-800 font-semibold hover:underline"
              >
                + Tambah Kerusakan
              </button>
            ) : (
              <span className="text-xs text-amber-700 font-medium">
                Batas maksimal 17 item kerusakan per pengajuan telah tercapai.
              </span>
            )}
          </div>

          <div className="mt-6 pt-5 border-t border-gray-200">
            <label htmlFor="create-spk-photo" className={labelClass}>
              Foto Kondisi Awal Kendaraan <span className="text-xs font-normal text-gray-500">(Opsional)</span>
            </label>
            <p id="create-spk-photo-hint" className="text-xs text-gray-500 mb-2">
              Format yang didukung: <strong>JPG, PNG, atau WEBP</strong> • Ukuran maksimal <strong>4 MB</strong>. Disimpan otomatis ke cloud &amp; database SPK.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={photoInputRef}
                id="create-spk-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingPhoto || submitting}
                aria-describedby="create-spk-photo-hint"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto || submitting}
                onClick={() => photoInputRef.current?.click()}
                className="cursor-pointer disabled:opacity-50 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-sm font-semibold transition-colors"
              >
                <IconUpload />
                <span>{uploadingPhoto ? 'Mengunggah Foto...' : (formData.foto_kondisi_awal ? 'Ganti Foto' : 'Pilih Foto Kondisi Awal')}</span>
              </button>
              {formData.foto_kondisi_awal && (
                <button
                  type="button"
                  disabled={uploadingPhoto || submitting}
                  onClick={() => {
                    setFormData(prev => ({ ...prev, foto_kondisi_awal: '' }));
                    setPhotoUploadedNotice(false);
                  }}
                  className="cursor-pointer px-3 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold"
                >
                  Hapus Foto
                </button>
              )}
            </div>
            {formData.foto_kondisi_awal && (
              <div className="mt-3 flex flex-col sm:flex-row sm:items-start gap-3">
                <img src={formData.foto_kondisi_awal} alt="Pratinjau foto kondisi awal kendaraan" className="h-32 w-auto rounded-lg border border-gray-300 object-cover shadow-2xs self-start" />
                <div className="space-y-1.5">
                  {photoUploadedNotice && (
                    <p role="status" className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                      <span>✓</span> Foto tersimpan di cloud — siap dilampirkan ke SPK
                    </p>
                  )}
                  <div>
                    <a
                      href={formData.foto_kondisi_awal}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 underline"
                    >
                      Buka gambar ukuran penuh &rarr;
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Info Alur untuk Pengemudi (CLIENT) */}
        {isClient && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 text-sm text-blue-900">
            <p className="font-bold mb-1">Alur Setelah Pengajuan Dikirim</p>
            <p className="text-blue-800 leading-relaxed text-xs sm:text-sm">
              Pengajuan Anda akan masuk ke daftar Riwayat SPK dengan status <strong>Pengajuan</strong> (masih dapat diedit atau dibatalkan sebelum disetujui). Selanjutnya Administrator Rektorat akan memverifikasi keluhan, menunjuk bengkel rekanan, dan menerbitkan Nomor SPK resmi secara real-time.
            </p>
          </div>
        )}

        {/* SECTION 3 & 4 khusus ADMIN (opsional saat pengajuan awal) */}
        {isAdmin && (
          <>
            {/* SECTION 3: Pengecekan Fisik (Lembar 3) */}
            <div className={sectionClass}>
              <div className="flex items-center gap-2 mb-5 flex-wrap">
                <span className="bg-blue-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shrink-0">3</span>
                <h2 className="text-base sm:text-lg font-bold text-gray-800">Hasil Pengecekan / Pemeriksaan Fisik</h2>
                <span className="ml-auto text-xs text-gray-500 font-medium">Lembar 3 • Opsional</span>
              </div>
              <div className="mb-4">
                <label htmlFor="create-spk-tgl-cek" className={labelClass}>Hari / Tanggal Pemeriksaan</label>
                <input
                  id="create-spk-tgl-cek"
                  type="date"
                  className={`${inputClass} max-w-xs`}
                  value={formData.tanggalPengecekan}
                  onChange={e => setFormData(prev => ({ ...prev, tanggalPengecekan: e.target.value }))}
                />
              </div>
              <div>
                <label className={labelClass}>Tabel Pengecekan Komponen</label>
                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr className="border-b border-gray-200">
                        <th scope="col" className="p-2 text-center w-8">#</th>
                        <th scope="col" className="p-2 text-left">Komponen Yang Rusak</th>
                        <th scope="col" className="p-2 text-left w-44">Rekomendasi</th>
                        <th scope="col" className="p-2 text-left">Keterangan</th>
                        <th scope="col" className="p-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {formData.tabelPengecekan.map((row, i) => (
                        <RowPengecekan
                          key={i}
                          row={row}
                          index={i}
                          canRemove={formData.tabelPengecekan.length > 1}
                          onChange={handlePengecekanChange}
                          onRemove={removePengecekan}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
                <button
                  type="button"
                  onClick={addPengecekan}
                  className="cursor-pointer mt-2 text-sm text-blue-600 hover:text-blue-800 font-semibold hover:underline"
                >
                  + Tambah Baris
                </button>
              </div>
            </div>

            {/* Info Alur Penerbitan SPK (Lembar 4) */}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 text-sm text-blue-900">
              <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                <p className="font-bold">Alur Penerbitan Nomor SPK &amp; Penunjukan Bengkel</p>
                <span className="text-[11px] font-semibold bg-white text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">Lembar 4 — Diisi di Dashboard</span>
              </div>
              <p className="text-blue-800 leading-relaxed">
                Pengajuan baru akan tersimpan dengan status <strong>PENGAJUAN</strong>. Penunjukan bengkel rekanan dan penerbitan Nomor SPK resmi dilakukan oleh Administrator melalui tombol <em>Terbitkan SPK</em> di Dashboard.
              </p>
            </div>

            {/* SECTION 4: Tanda Terima Pekerjaan (Lembar 5) */}
            <div className={sectionClass}>
              <div className="flex items-center gap-2 mb-5 flex-wrap">
                <span className="bg-blue-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shrink-0">4</span>
                <h2 className="text-base sm:text-lg font-bold text-gray-800">Tanda Terima Pekerjaan Perbaikan</h2>
                <span className="ml-auto text-xs text-gray-500 font-medium">Lembar 5 • Opsional</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
                <div>
                  <label htmlFor="create-spk-penerima-type" className={labelClass}>
                    Pengisian Nama &quot;Yang Menerima&quot; (Sopir/Pengguna)
                  </label>
                  <select
                    id="create-spk-penerima-type"
                    className={inputClass}
                    value={formData.penerimaType}
                    onChange={e => setFormData(prev => ({ ...prev, penerimaType: e.target.value }))}
                  >
                    <option value="Otomatis">Otomatis (Tercetak Nama Sopir)</option>
                    <option value="Manual">Manual (.........................................)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="create-spk-pekerjaan-type" className={labelClass}>
                    Pengisian Tabel Pekerjaan
                  </label>
                  <select
                    id="create-spk-pekerjaan-type"
                    className={inputClass}
                    value={formData.tabelPekerjaanType}
                    onChange={e => setFormData(prev => ({ ...prev, tabelPekerjaanType: e.target.value }))}
                  >
                    <option value="Otomatis">Otomatis (Tercetak dari Tabel Pekerjaan di Bawah)</option>
                    <option value="Manual">Manual (Dikosongkan untuk tulis tangan)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelClass}>Tabel Pekerjaan</label>
                {formData.tabelPekerjaanType === 'Manual' ? (
                  <div className="p-5 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-500 text-center italic">
                    Tabel pekerjaan akan dicetak kosong dengan baris tambahan agar dapat diisi secara manual menggunakan tulisan tangan.
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-gray-500 mb-2">
                      Baris pekerjaan otomatis mengikuti Daftar Dugaan Kerusakan dan dapat disesuaikan spesifikasi, satuan, serta kuantitasnya.
                    </p>
                    <div className="overflow-x-auto rounded-lg border border-gray-200">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50">
                          <tr className="border-b border-gray-200">
                            <th scope="col" className="p-2 text-center w-8">#</th>
                            <th scope="col" className="p-2 text-left">Jenis Pekerjaan &amp; Spesifikasi</th>
                            <th scope="col" className="p-2 text-left w-28">Satuan</th>
                            <th scope="col" className="p-2 text-left w-24">Kuantitas</th>
                            <th scope="col" className="p-2 w-10"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {formData.tabelPekerjaan.map((row, i) => (
                            <RowPekerjaan
                              key={i}
                              row={row}
                              index={i}
                              canRemove={formData.tabelPekerjaan.length > 1}
                              onChange={handlePekerjaanChange}
                              onRemove={removePekerjaan}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <button
                      type="button"
                      onClick={addPekerjaan}
                      className="cursor-pointer mt-2 text-sm text-blue-600 hover:text-blue-800 font-semibold hover:underline"
                    >
                      + Tambah Baris
                    </button>
                  </>
                )}
              </div>
            </div>
          </>
        )}

        {/* Submit */}
        <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pb-8">
          <button
            type="button"
            disabled={submitting}
            onClick={() => navigate('/')}
            className="cursor-pointer inline-flex items-center justify-center gap-2 bg-gray-100 border border-gray-300 text-gray-700 px-7 py-3 rounded-xl font-bold text-sm sm:text-base hover:bg-gray-200 transition-all shadow-xs"
          >
            <IconArrowLeft />
            <span>Kembali ke Dashboard</span>
          </button>
          <button
            type="submit"
            disabled={submitting || uploadingPhoto || isClientUnlinked || isSelectedVehicleNonOperational}
            className="cursor-pointer inline-flex items-center justify-center gap-2 bg-blue-600 text-white px-8 py-3 rounded-xl font-bold text-sm sm:text-base hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-all shadow-lg hover:shadow-xl"
          >
            <IconSend />
            <span>{submitting ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan SPK'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreateSPK;
