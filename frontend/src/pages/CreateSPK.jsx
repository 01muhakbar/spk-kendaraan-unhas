import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Select, { components as selectComponents } from 'react-select';
import { useAuth } from '../context/AuthContext';
import { formatStatusOperasional } from '../constants/vehicleStandards';
import { formatDateShortId } from '../utils/tabelPekerjaan';

const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.PROD ? '' : 'http://localhost:5000');
const API = import.meta.env.VITE_API_URL || `${API_BASE}/api/v1`;

const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const FORM_GUIDE_SECTIONS = [
  { id: 'section-01', num: '01', title: 'Data kendaraan & pelapor', sub: 'Lembar 1 · Auto-Fill' },
  { id: 'section-02', num: '02', title: 'Dugaan kerusakan & foto awal', sub: 'Lembar 1, 3, 4 & 5' },
  { id: 'section-03', num: '03', title: 'Pemeriksaan fisik', sub: 'Lembar 3 · Opsional' },
  { id: 'section-04', num: '04', title: 'Tanda terima pekerjaan', sub: 'Lembar 5 · Opsional' }
];

const getLocalTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const CrestFallbackIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none" className="w-6 h-6" aria-hidden="true">
    <path
      d="M20 4 33 9v10.5c0 8.2-5.4 13.7-13 16.5-7.6-2.8-13-8.3-13-16.5V9L20 4Z"
      fill="#16357a"
      fillOpacity="0.1"
      stroke="#16357a"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path d="M20 10.5v16M13.5 17.5h13" stroke="#c81e1e" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="20" cy="17.5" r="3" fill="#eab308" />
  </svg>
);

const IconArrowLeft = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M15.5 10H4.5" />
    <path d="m9.25 5.25-4.75 4.75 4.75 4.75" />
  </svg>
);

const IconSend = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <line x1="22" y1="2" x2="11" y2="13" />
    <polygon points="22 2 15 22 11 13 2 9 22 2" />
  </svg>
);

const IconUpload = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M10 13.25V3.75" />
    <path d="m6.5 7.25 3.5-3.5 3.5 3.5" />
    <path d="M3.5 13.25v2a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-2" />
  </svg>
);

const IconSearch = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <circle cx="9" cy="9" r="5.75" />
    <path d="m13.5 13.5 3.5 3.5" />
  </svg>
);

const IconPlus = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M8 3.25v9.5M3.25 8h9.5" />
  </svg>
);

const IconImage = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="w-[18px] h-[18px] shrink-0 text-[#475569]" aria-hidden="true">
    <rect x="2.75" y="3.75" width="14.5" height="12.5" rx="2.25" />
    <circle cx="7.25" cy="8" r="1.25" />
    <path d="m3.5 14 4.25-3.75 3 2.5 2.5-2 3.25 3.25" />
  </svg>
);

const IconDocMini = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0 text-[#1f4bb3]" aria-hidden="true">
    <path d="M4.5 2h4.75L12.5 5.25V13a1.25 1.25 0 0 1-1.25 1.25H4.5A1.25 1.25 0 0 1 3.25 13V3.25A1.25 1.25 0 0 1 4.5 2Z" />
    <path d="M9 2v3.5h3.5M5.75 8.25h4.5M5.75 10.75h3" />
  </svg>
);

const IconInfoCircle = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-[18px] h-[18px] shrink-0 text-[#1f4bb3]" aria-hidden="true">
    <circle cx="10" cy="10" r="7.5" />
    <path d="M10 9.25v4.25" />
    <circle cx="10" cy="6.6" r="0.85" fill="currentColor" stroke="none" />
  </svg>
);

const IconLogout = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

const SearchVehicleControl = ({ children, ...props }) => (
  <selectComponents.Control {...props}>
    <span className="pl-3.5 text-[#7b8ba1] flex items-center pointer-events-none">
      <IconSearch />
    </span>
    {children}
  </selectComponents.Control>
);

const SectionCardHeader = ({ num, title, subtitle }) => (
  <div className="flex items-start gap-3 mb-5">
    <span
      className="inline-flex items-center justify-center w-7 h-7 rounded-[9px] bg-[#1f4bb3] text-white text-[12px] font-bold tracking-tight shrink-0 mt-0.5 shadow-[0_3px_10px_-3px_rgba(31,75,179,0.5)]"
      aria-hidden="true"
    >
      {num}
    </span>
    <div className="min-w-0">
      <h2 className="text-[16px] sm:text-[17px] font-bold text-[#0f1d38] leading-snug tracking-[-0.015em]">
        {title}
      </h2>
      {subtitle && (
        <p className="text-[12px] font-medium text-[#2451b8] mt-0.5">{subtitle}</p>
      )}
    </div>
  </div>
);

const AlurPenerbitanCard = ({ className = '' }) => (
  <div className={`rounded-2xl bg-[#eef3fb] border border-[#dce7f8] p-4 sm:p-5 ${className}`}>
    <div className="flex items-center gap-2">
      <IconInfoCircle />
      <h3 className="text-[14px] font-bold text-[#0f1d38]">Alur penerbitan SPK</h3>
    </div>
    <span className="inline-block mt-2.5 px-2.5 py-0.5 rounded-md bg-white border border-[#d6e2f5] text-[10px] font-bold uppercase tracking-[0.1em] text-[#1f4bb3]">
      Lembar 4 · Dashboard
    </span>
    <p className="mt-2.5 text-[12.5px] text-[#4b5b73] leading-[1.6]">
      SPK baru tersimpan dengan status <strong className="text-[#1f4bb3]">PENGAJUAN</strong>. Administrator menunjuk bengkel rekanan dan menerbitkan nomor SPK resmi lewat tindakan{' '}
      <strong className="text-[#1f4bb3]">Terbitkan SPK</strong> di Dashboard.
    </p>
  </div>
);

// Komponen untuk satu baris tabel pengecekan (Lembar 3 — Desktop)
const RowPengecekan = ({ row, index, canRemove, onChange, onRemove }) => (
  <tr className="border-b border-[#edf2f8] last:border-b-0">
    <td className="py-2.5 px-3 text-center text-xs font-semibold text-[#64748b] w-9">{index + 1}</td>
    <td className="py-2.5 px-2">
      <input
        type="text"
        aria-label={`Komponen rusak baris ${index + 1}`}
        className="w-full min-h-[38px] px-3 py-1.5 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-lg text-[13px] text-[#0f1d38] placeholder:text-[#8694ab] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
        placeholder="Nama komponen yang rusak..."
        value={row.komponenRusak}
        onChange={e => onChange(index, 'komponenRusak', e.target.value)}
      />
    </td>
    <td className="py-2.5 px-2 w-44">
      <select
        aria-label={`Rekomendasi baris ${index + 1}`}
        className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#d6dfec] rounded-lg text-[13px] text-[#182640] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
        value={row.rekomendasi}
        onChange={e => onChange(index, 'rekomendasi', e.target.value)}
      >
        <option value="">Pilih rekomendasi</option>
        <option value="Perbaikan">Perbaikan</option>
        <option value="Penggantian">Penggantian</option>
        <option value="Perbaikan & Penggantian">Perbaikan &amp; Penggantian</option>
      </select>
    </td>
    <td className="py-2.5 px-2">
      <input
        type="text"
        aria-label={`Keterangan baris ${index + 1}`}
        className="w-full min-h-[38px] px-3 py-1.5 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-lg text-[13px] text-[#0f1d38] placeholder:text-[#8694ab] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
        placeholder="Keterangan tambahan..."
        value={row.keterangan}
        onChange={e => onChange(index, 'keterangan', e.target.value)}
      />
    </td>
    <td className="py-2.5 px-2 text-center w-11">
      <button
        type="button"
        disabled={!canRemove}
        onClick={() => onRemove(index)}
        className="cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] font-bold text-sm transition-colors"
        aria-label={`Hapus baris pengecekan ${index + 1}`}
      >
        ✕
      </button>
    </td>
  </tr>
);

// Komponen untuk satu baris tabel pekerjaan (Lembar 5 — Desktop)
const RowPekerjaan = ({ row, index, canRemove, onChange, onRemove }) => (
  <tr className="border-b border-[#edf2f8] last:border-b-0">
    <td className="py-2.5 px-3 text-center text-xs font-semibold text-[#64748b] w-9">{index + 1}</td>
    <td className="py-2.5 px-2">
      <input
        type="text"
        aria-label={`Jenis pekerjaan baris ${index + 1}`}
        className="w-full min-h-[38px] px-3 py-1.5 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-lg text-[13px] text-[#0f1d38] placeholder:text-[#8694ab] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
        placeholder="Jenis pekerjaan dan spesifikasi..."
        value={row.jenisPekerjaan}
        onChange={e => onChange(index, 'jenisPekerjaan', e.target.value)}
      />
    </td>
    <td className="py-2.5 px-2 w-28">
      <input
        type="text"
        aria-label={`Satuan baris ${index + 1}`}
        className="w-full min-h-[38px] px-2.5 py-1.5 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-lg text-[13px] text-[#0f1d38] placeholder:text-[#8694ab] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
        placeholder="Unit, Ls..."
        value={row.satuan}
        onChange={e => onChange(index, 'satuan', e.target.value)}
      />
    </td>
    <td className="py-2.5 px-2 w-24">
      <input
        type="number"
        min="0"
        step="any"
        aria-label={`Kuantitas baris ${index + 1}`}
        className="w-full min-h-[38px] px-2.5 py-1.5 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-lg text-[13px] text-[#0f1d38] placeholder:text-[#8694ab] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
        placeholder="1"
        value={row.kuantitas}
        onChange={e => onChange(index, 'kuantitas', e.target.value)}
      />
    </td>
    <td className="py-2.5 px-2 text-center w-11">
      <button
        type="button"
        disabled={!canRemove}
        onClick={() => onRemove(index)}
        className="cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] font-bold text-sm transition-colors"
        aria-label={`Hapus baris pekerjaan ${index + 1}`}
      >
        ✕
      </button>
    </td>
  </tr>
);

const CreateSPK = ({ appTitle = 'SPK Kendaraan UNHAS', logoUrl = null }) => {
  const { user, logout } = useAuth();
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
  const [failedLogoUrl, setFailedLogoUrl] = useState(null);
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

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const scrollToSection = (sectionId) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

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

  const showLogo = Boolean(logoUrl) && failedLogoUrl !== logoUrl;
  const resolvedAlt = `Logo ${(appTitle || '').trim() || 'Universitas Hasanuddin'}`;

  const fieldInputClass =
    'w-full min-h-[46px] px-3.5 py-2.5 bg-[#f8fafd] hover:bg-[#f3f7fc] focus:bg-white border border-[#d6dfec] rounded-xl text-[16px] sm:text-[14px] text-[#0f1d38] placeholder:text-[#8694ab] transition-colors focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/12 disabled:bg-[#f1f5f9] disabled:text-[#64748b]';
  const selectInputClass =
    'w-full min-h-[46px] px-3.5 py-2.5 bg-[#f8fafd] hover:bg-[#f3f7fc] focus:bg-white border border-[#d6dfec] rounded-xl text-[16px] sm:text-[14px] text-[#0f1d38] transition-colors focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/12 cursor-pointer';
  const readonlyFieldClass =
    'w-full min-h-[42px] px-3.5 py-2 bg-[#edf2fa] border border-[#dce4f2] rounded-xl text-[13.5px] text-[#182640] font-medium';
  const cardClass =
    'bg-white p-5 sm:p-6 rounded-2xl border border-[#e3eaf5] shadow-[0_2px_10px_-4px_rgba(15,29,56,0.06)] scroll-mt-24';
  const labelClass = 'block text-[13px] font-semibold text-[#182640] mb-1.5';

  const reactSelectStyles = {
    control: (base, state) => ({
      ...base,
      minHeight: '46px',
      borderRadius: '0.75rem',
      backgroundColor: state.isFocused ? '#ffffff' : '#f8fafd',
      borderColor: state.isFocused ? '#2451b8' : '#d6dfec',
      boxShadow: state.isFocused ? '0 0 0 3px rgba(36, 81, 184, 0.12)' : 'none',
      '&:hover': {
        borderColor: state.isFocused ? '#2451b8' : '#b8c7dc'
      }
    }),
    placeholder: (base) => ({
      ...base,
      color: '#8694ab',
      fontSize: '0.875rem'
    }),
    singleValue: (base) => ({
      ...base,
      color: '#0f1d38',
      fontSize: '0.875rem',
      fontWeight: 500
    }),
    input: (base) => ({
      ...base,
      color: '#0f1d38',
      fontSize: '0.875rem'
    }),
    menu: (base) => ({
      ...base,
      borderRadius: '0.75rem',
      overflow: 'hidden',
      border: '1px solid #d6dfec',
      boxShadow: '0 14px 32px -12px rgba(11, 29, 74, 0.2)',
      zIndex: 30
    }),
    option: (base, state) => ({
      ...base,
      fontSize: '0.84rem',
      backgroundColor: state.isSelected
        ? '#1f4bb3'
        : state.isFocused
          ? '#eff4fc'
          : '#ffffff',
      color: state.isSelected ? '#ffffff' : '#0f1d38',
      cursor: 'pointer'
    })
  };

  return (
    <div className="min-h-dvh w-full bg-[#f1f5fb]">
      {/* Header Navy Terpadu (Khusus Admin) */}
      {isAdmin && (
        <header
          className="sticky top-0 z-40 text-white border-b border-white/10 shadow-sm print:hidden"
          style={{
            background: 'linear-gradient(135deg, #07163b 0%, #102a63 60%, #183a87 100%)'
          }}
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
            <Link
              to="/"
              className="flex items-center gap-2.5 sm:gap-3 min-w-0 hover:opacity-95 transition-opacity rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <div className="w-9 h-9 rounded-[10px] bg-white shadow-sm flex items-center justify-center p-1 shrink-0">
                {showLogo ? (
                  <img
                    src={logoUrl}
                    alt={resolvedAlt}
                    className="w-full h-full object-contain"
                    onError={() => setFailedLogoUrl(logoUrl)}
                  />
                ) : (
                  <CrestFallbackIcon />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[14.5px] sm:text-[15px] font-bold text-white leading-tight tracking-[-0.01em] truncate">
                  Kendaraan Dinas
                </p>
                <p className="text-[11px] sm:text-[11.5px] text-[#a7bce6] leading-tight mt-0.5 truncate">
                  Universitas Hasanuddin
                </p>
              </div>
            </Link>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <span
                className="hidden sm:inline-block text-[13px] font-medium text-[#d8e4fb] truncate max-w-[230px]"
                title={`${user?.nama_lengkap || 'Administrator Rektorat UNHAS'} (${user?.email || ''})`}
              >
                {user?.nama_lengkap || 'Administrator Rektorat UNHAS'}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white/12 border border-white/18 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#dce8ff]">
                {user?.role || 'ADMIN'}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Keluar dari akun"
                title="Keluar"
                className="cursor-pointer inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3.5 rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/25 border border-white/20 text-white text-[12.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <IconLogout />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Konten Utama */}
      <div className={`mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 pb-10 ${isAdmin ? 'max-w-[1200px]' : 'max-w-5xl'}`}>
        {/* Sub-bar Kembali & Live Badge */}
        <div className="mb-3.5 sm:mb-4 flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="cursor-pointer inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#1f4bb3] hover:text-[#153580] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] rounded-md py-1"
          >
            <IconArrowLeft />
            <span className="sm:hidden">Dashboard</span>
            <span className="hidden sm:inline">Kembali ke Dashboard</span>
          </button>

          {isAdmin && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-semibold border whitespace-nowrap ${
                vehicleLiveConnected
                  ? 'bg-[#ecfdf5] text-[#047857] border-[#bbf7d0]'
                  : 'bg-[#f1f5f9] text-[#64748b] border-[#e2e8f0]'
              }`}
              title={vehicleLiveConnected ? 'Daftar kendaraan tersinkronisasi realtime' : 'Menghubungkan sinkronisasi kendaraan...'}
            >
              <span className={`w-2 h-2 rounded-full ${vehicleLiveConnected ? 'bg-[#10b981] animate-pulse' : 'bg-[#94a3b8]'}`}></span>
              {vehicleLiveConnected ? 'Master Kendaraan Live' : 'Offline'}
            </span>
          )}
        </div>

        {/* Hero Banner Navy */}
        <section
          aria-labelledby="create-spk-heading"
          className="relative overflow-hidden rounded-[20px] px-5 py-5 sm:px-7 sm:py-6 text-white shadow-[0_14px_34px_-16px_rgba(11,29,74,0.42)] mb-5 sm:mb-6"
          style={{
            background: 'linear-gradient(120deg, #07163b 0%, #102a63 58%, #193e8f 100%)'
          }}
        >
          <svg
            viewBox="0 0 260 150"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 h-full w-56 sm:w-72 opacity-90"
          >
            <circle cx="205" cy="75" r="88" stroke="#9cc2ff" strokeOpacity="0.12" strokeWidth="1" />
            <circle
              cx="205"
              cy="75"
              r="62"
              stroke="#9cc2ff"
              strokeOpacity="0.16"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
            <circle cx="205" cy="75" r="36" stroke="#9cc2ff" strokeOpacity="0.12" strokeWidth="1" />
            <circle cx="152" cy="86" r="3" fill="#86efac" fillOpacity="0.75" />
          </svg>

          <div className="relative z-10">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#8db2f7]">
              {isAdmin ? 'Formulir Pengajuan · Lembar 1–5' : 'Formulir Pengajuan Perbaikan'}
            </p>
            <h1
              id="create-spk-heading"
              className="mt-1.5 text-[24px] sm:text-[28px] lg:text-[30px] font-bold text-white tracking-[-0.025em] leading-tight"
            >
              {isClient ? 'Ajukan Perbaikan Kendaraan Dinas' : 'Buat SPK Perbaikan Kendaraan'}
            </h1>
            <p className="mt-1.5 text-[13px] sm:text-[14px] text-[#b4c8ec] leading-relaxed">
              {isAdmin
                ? 'Isi satu formulir untuk melengkapi data yang akan dicetak pada dokumen SPK (Lembar 1–5).'
                : 'Ajukan permohonan perbaikan kendaraan dinas Anda — data kerusakan akan otomatis disinkronkan ke dokumen SPK setelah diverifikasi Administrator.'}
            </p>
          </div>
        </section>

        {/* Peringatan & Status */}
        {isClientUnlinked && (
          <div role="alert" className="bg-amber-50 border border-amber-200 p-4 mb-5 text-sm text-amber-900 rounded-2xl shadow-2xs">
            <p className="font-bold">Kendaraan Dinas Belum Terhubung ke Akun Anda</p>
            <p className="mt-0.5 leading-relaxed">
              Akun pengemudi Anda belum ditautkan ke kendaraan dinas mana pun di Master Kendaraan. Silakan hubungi Admin Rektorat agar kendaraan dinas Anda ditautkan terlebih dahulu sebelum mengajukan SPK.
            </p>
          </div>
        )}

        {errorMsg && (
          <div
            ref={errorAlertRef}
            tabIndex={-1}
            role="alert"
            className="bg-red-50 border border-red-200 p-4 mb-5 text-sm text-red-800 rounded-2xl shadow-2xs flex justify-between items-start gap-2 focus:outline-none focus:ring-2 focus:ring-red-400"
          >
            <div>
              <p className="font-bold">Perhatian</p>
              <p className="mt-0.5">{errorMsg}</p>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="cursor-pointer font-bold text-lg leading-none px-1"
              aria-label="Tutup pesan error"
            >
              &times;
            </button>
          </div>
        )}

        {selectedKendaraan?.status_legalitas === 'EXPIRED' && (
          <div role="status" className="bg-amber-50 border border-amber-200 p-4 mb-5 text-sm text-amber-900 rounded-2xl shadow-2xs">
            <p className="font-bold">Informasi Legalitas Kendaraan</p>
            <p className="mt-0.5 leading-relaxed">
              Status pajak/legalitas kendaraan ini tercatat <strong>EXPIRED</strong>. Pembuatan SPK perbaikan tetap diizinkan —{' '}
              {isAdmin
                ? 'silakan lanjutkan pengajuan SPK dan selesaikan administrasi pajak pada Menu Legalitas bila diperlukan.'
                : 'silakan lanjutkan pengajuan SPK dan informasikan ke Admin Rektorat terkait perpanjangan pajak/STNK kendaraan.'}
            </p>
          </div>
        )}

        {isSelectedVehicleNonOperational && (
          <div role="alert" className="bg-red-50 border border-red-200 p-4 mb-5 text-sm text-red-800 rounded-2xl shadow-2xs">
            <p className="font-bold">Kendaraan Berstatus Non-Operasional ({formatStatusOperasional(selectedKendaraan.status_operasional)})</p>
            <p className="mt-0.5 leading-relaxed">
              Kendaraan dinas ini sedang berstatus <strong>{formatStatusOperasional(selectedKendaraan.status_operasional)}</strong> di Master Kendaraan, sehingga tidak dapat diajukan SPK perbaikan baru. Hubungi Admin Rektorat apabila status operasional perlu diperbarui.
            </p>
          </div>
        )}

        {activeWarranties.length > 0 && (
          <div role="status" className="bg-emerald-50 border border-emerald-200 p-4 mb-5 text-xs sm:text-sm text-emerald-950 rounded-2xl shadow-2xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-emerald-900">
                Pengingat Garansi Masih Aktif ({activeWarranties.length} Riwayat SPK)
              </p>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                Cek sebelum terbitkan biaya baru
              </span>
            </div>
            <p className="text-xs text-emerald-800 leading-relaxed">
              Kendaraan ini masih berada dalam masa garansi perbaikan sebelumnya. Pastikan kerusakan yang dilaporkan bukan komponen yang sama agar dapat diklaim garansi ke bengkel rekanan:
            </p>
            <div className="space-y-2">
              {activeWarranties.slice(0, 3).map((w) => (
                <div key={w.id} className="bg-white/90 border border-emerald-200 rounded-xl p-3 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-bold text-[#0f1d38]">
                      {w.nomorSPK} • {w.vendorName}
                    </span>
                    <span className="font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                      Berlaku s.d. {formatDateShortId(w.tanggalBerakhirGaransi)}
                    </span>
                  </div>
                  {Array.isArray(w.items) && w.items.length > 0 && (
                    <p className="text-[#475569]">
                      <span className="font-semibold text-[#182640]">Item dikerjakan sebelumnya:</span>{' '}
                      {w.items.slice(0, 6).join(', ')}{w.items.length > 6 ? ` (+${w.items.length - 6} item lainnya)` : ''}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Grid 2 Kolom Desktop (Form Kiri + Panduan Sticky Kanan) */}
        <div className={isAdmin ? 'grid grid-cols-1 lg:grid-cols-[1fr_292px] xl:grid-cols-[1fr_308px] gap-5 sm:gap-6 items-start' : ''}>
          <form onSubmit={handleSubmit} className="space-y-5 min-w-0">
            {/* SECTION 01: Data Kendaraan & Pelapor */}
            <section id="section-01" className={cardClass}>
              <SectionCardHeader
                num="01"
                title="Data Kendaraan & Pelapor"
                subtitle="Lembar 1 · Auto-Fill"
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="create-spk-vehicle" className={labelClass}>
                    Nomor Polisi <span className="text-[#dc2626]" aria-hidden="true">*</span>
                  </label>
                  {isLockedClientVehicle ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 w-full min-h-[46px] px-3.5 py-2 bg-[#eef3fb] border border-[#cfe0fa] rounded-xl text-sm">
                        <span id="create-spk-vehicle" className="font-bold text-[#0f1d38] uppercase tracking-wide">
                          {loadingVehicles
                            ? 'Memuat data kendaraan...'
                            : (selectedKendaraan?.nomor_polisi || user?.kendaraan?.nomor_polisi || '—')}
                        </span>
                        <span className="text-[11px] font-semibold bg-white text-[#1f4bb3] border border-[#cfe0fa] px-2.5 py-0.5 rounded-full shrink-0">
                          Terikat Akun
                        </span>
                      </div>
                      <p id="create-spk-vehicle-hint" className="text-xs text-[#2451b8]">
                        Kendaraan dinas terikat otomatis pada akun Anda dan tidak dapat diganti.
                      </p>
                    </div>
                  ) : (
                    <Select
                      inputId="create-spk-vehicle"
                      name="vehicleId"
                      components={{ Control: SearchVehicleControl }}
                      options={vehicleOptions}
                      value={vehicleOptions.find(opt => opt.value === String(formData.kendaraanId)) || null}
                      onChange={selected => setFormData(prev => ({ ...prev, kendaraanId: selected ? selected.value : '' }))}
                      placeholder={
                        loadingVehicles
                          ? 'Memuat daftar kendaraan...'
                          : isClientUnlinked
                            ? 'Belum ada kendaraan terikat pada akun Anda'
                            : 'Cari nomor polisi, merek, atau sopir'
                      }
                      isClearable={!isLockedClientVehicle}
                      isDisabled={isClientUnlinked || loadingVehicles}
                      isLoading={loadingVehicles}
                      styles={reactSelectStyles}
                    />
                  )}
                </div>

                <div>
                  <label htmlFor="create-spk-tanggal" className={labelClass}>
                    Tanggal Laporan <span className="text-[#dc2626]" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="create-spk-tanggal"
                    name="tanggalLaporan"
                    type="date"
                    className={fieldInputClass}
                    value={formData.tanggalLaporan}
                    onChange={handleTanggalLaporanChange}
                    required
                  />
                </div>
              </div>

              {/* Kotak Auto-Fill dari Master Kendaraan */}
              <div className="mt-4 rounded-2xl bg-[#f4f7fd] border border-[#dfe8f7] p-4">
                <div className="flex items-start gap-2">
                  <div className="mt-0.5">
                    <IconDocMini />
                  </div>
                  <div>
                    <p className="text-[12.5px] font-bold text-[#1f4bb3] leading-snug">
                      Data dari Master Kendaraan
                    </p>
                    <p className="text-[11.5px] text-[#64748b] mt-0.5">
                      Isi otomatis setelah nomor polisi dipilih.
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="create-spk-merek" className="block text-[12px] font-semibold text-[#182640] mb-1">
                      Merek / Type
                    </label>
                    <input
                      id="create-spk-merek"
                      type="text"
                      readOnly
                      className={readonlyFieldClass}
                      value={selectedKendaraan?.merek_type || user?.kendaraan?.merek_type || '—'}
                    />
                  </div>
                  <div>
                    <label htmlFor="create-spk-jenis" className="block text-[12px] font-semibold text-[#182640] mb-1">
                      Jenis Kendaraan
                    </label>
                    <input
                      id="create-spk-jenis"
                      type="text"
                      readOnly
                      className={readonlyFieldClass}
                      value={selectedKendaraan?.jenis_kendaraan || '—'}
                    />
                  </div>
                  <div>
                    <label htmlFor="create-spk-sopir" className="block text-[12px] font-semibold text-[#182640] mb-1">
                      Pengguna / Nama Sopir
                    </label>
                    <input
                      id="create-spk-sopir"
                      type="text"
                      readOnly
                      className={readonlyFieldClass}
                      value={selectedKendaraan?.nama_sopir || '—'}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <label htmlFor="create-spk-pelapor-type" className={labelClass}>
                  Nama yang melaporkan / sopir
                </label>
                <select
                  id="create-spk-pelapor-type"
                  name="pelaporType"
                  className={selectInputClass}
                  value={formData.pelaporType}
                  onChange={e => setFormData(prev => ({ ...prev, pelaporType: e.target.value }))}
                >
                  <option value="Otomatis">
                    {selectedKendaraan?.nama_sopir
                      ? `Otomatis (tercetak: ${selectedKendaraan.nama_sopir})`
                      : 'Otomatis (tercetak nama sopir dari Master)'}
                  </option>
                  <option value="Manual">Manual (dikosongkan untuk tulis tangan)</option>
                </select>
              </div>
            </section>

            {/* SECTION 02: Daftar Dugaan Kerusakan & Foto Awal */}
            <section id="section-02" className={cardClass}>
              <SectionCardHeader
                num="02"
                title="Daftar Dugaan Kerusakan & Foto Awal"
                subtitle={`${formData.daftarKerusakan.length} / 17 item · Lembar 1, 3, 4 & 5`}
              />

              <div className="space-y-2.5">
                {formData.daftarKerusakan.map((kerusakan, i) => (
                  <div key={i} className="flex items-start gap-2.5">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#edf3ff] text-[#1f4bb3] text-[12px] font-bold shrink-0 mt-1">
                      {i + 1}
                    </span>
                    <textarea
                      rows={2}
                      name={`daftarKerusakan_${i + 1}`}
                      maxLength={250}
                      aria-label={`Deskripsi kerusakan ke-${i + 1}`}
                      className="flex-1 min-w-0 px-3.5 py-2.5 bg-[#f8fafd] hover:bg-[#f3f7fc] focus:bg-white border border-[#d6dfec] rounded-xl text-[16px] sm:text-[14px] text-[#0f1d38] placeholder:text-[#8694ab] leading-relaxed resize-y transition-colors focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/12"
                      placeholder="Contoh: Kanvas rem depan berbunyi saat direm..."
                      value={kerusakan}
                      onChange={e => handleKerusakanChange(i, e.target.value)}
                      required
                    />
                    {formData.daftarKerusakan.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeKerusakan(i)}
                        className="cursor-pointer w-8 h-8 mt-1 inline-flex items-center justify-center rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] font-bold text-sm shrink-0 transition-colors"
                        aria-label={`Hapus kerusakan ke-${i + 1}`}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-3">
                {formData.daftarKerusakan.length < 17 ? (
                  <button
                    type="button"
                    onClick={addKerusakan}
                    className="cursor-pointer inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1f4bb3] hover:text-[#153580] py-1 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                  >
                    <IconPlus />
                    <span>Tambah Kerusakan</span>
                  </button>
                ) : (
                  <span className="text-xs text-amber-700 font-medium">
                    Batas maksimal 17 item kerusakan per pengajuan telah tercapai.
                  </span>
                )}
              </div>

              {/* Area Upload Foto Kondisi Awal */}
              <div className="mt-5 rounded-2xl border border-dashed border-[#cbd6e8] bg-[#f8fafd] p-4 sm:p-5">
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5">
                    <IconImage />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="create-spk-photo" className="block text-[13.5px] font-bold text-[#0f1d38] leading-snug">
                      Foto Kondisi Awal Kendaraan <span className="font-semibold text-[#55657d]">(opsional)</span>
                    </label>
                    <p id="create-spk-photo-hint" className="text-[12px] text-[#64748b] mt-1 leading-relaxed">
                      JPG, PNG, atau WEBP · Maksimal 4 MB. Foto disimpan otomatis ke cloud dan basis data SPK.
                    </p>
                  </div>
                </div>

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

                <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={uploadingPhoto || submitting}
                    onClick={() => photoInputRef.current?.click()}
                    className="cursor-pointer disabled:opacity-50 w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#edf3ff] hover:bg-[#dce8ff] text-[#1f4bb3] border border-[#d2e2fc] text-[13px] font-semibold transition-colors"
                  >
                    <IconUpload />
                    <span>
                      {uploadingPhoto
                        ? 'Mengunggah Foto...'
                        : formData.foto_kondisi_awal
                          ? 'Ganti Foto Kondisi Awal'
                          : 'Pilih Foto Kondisi Awal'}
                    </span>
                  </button>

                  {formData.foto_kondisi_awal && (
                    <button
                      type="button"
                      disabled={uploadingPhoto || submitting}
                      onClick={() => {
                        setFormData(prev => ({ ...prev, foto_kondisi_awal: '' }));
                        setPhotoUploadedNotice(false);
                      }}
                      className="cursor-pointer w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] border border-[#fecaca] text-[12.5px] font-semibold transition-colors"
                    >
                      Hapus Foto
                    </button>
                  )}
                </div>

                {formData.foto_kondisi_awal && (
                  <div className="mt-4 pt-3.5 border-t border-[#e3eaf5] flex flex-col sm:flex-row sm:items-start gap-3">
                    <img
                      src={formData.foto_kondisi_awal}
                      alt="Pratinjau foto kondisi awal kendaraan"
                      className="h-32 w-auto rounded-xl border border-[#d6dfec] object-cover shadow-2xs self-start"
                    />
                    <div className="space-y-1.5">
                      {photoUploadedNotice && (
                        <p
                          role="status"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full"
                        >
                          <span>✓</span> Foto tersimpan di cloud — siap dilampirkan ke SPK
                        </p>
                      )}
                      <div>
                        <a
                          href={formData.foto_kondisi_awal}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-[#1f4bb3] hover:text-[#153580] underline"
                        >
                          Buka gambar ukuran penuh &rarr;
                        </a>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Info Alur untuk Pengemudi (CLIENT) */}
            {isClient && (
              <div className="rounded-2xl bg-[#eef3fb] border border-[#dce7f8] p-5 text-sm text-[#182640]">
                <p className="font-bold text-[#0f1d38] mb-1">Alur Setelah Pengajuan Dikirim</p>
                <p className="text-[#4b5b73] leading-relaxed text-xs sm:text-sm">
                  Pengajuan Anda akan masuk ke daftar Riwayat SPK dengan status <strong className="text-[#1f4bb3]">Pengajuan</strong> (masih dapat diedit atau dibatalkan sebelum disetujui). Selanjutnya Administrator Rektorat akan memverifikasi keluhan, menunjuk bengkel rekanan, dan menerbitkan Nomor SPK resmi secara real-time.
                </p>
              </div>
            )}

            {/* SECTION 03 & 04 khusus ADMIN */}
            {isAdmin && (
              <>
                {/* SECTION 03: Hasil Pengecekan / Pemeriksaan Fisik */}
                <section id="section-03" className={cardClass}>
                  <SectionCardHeader
                    num="03"
                    title="Hasil Pengecekan / Pemeriksaan Fisik"
                    subtitle="Lembar 3 · Opsional"
                  />

                  <div className="mb-5">
                    <label htmlFor="create-spk-tgl-cek" className={labelClass}>
                      Hari / Tanggal Pemeriksaan
                    </label>
                    <input
                      id="create-spk-tgl-cek"
                      type="date"
                      className={`${fieldInputClass} md:max-w-[260px]`}
                      value={formData.tanggalPengecekan}
                      onChange={e => setFormData(prev => ({ ...prev, tanggalPengecekan: e.target.value }))}
                    />
                  </div>

                  <div>
                    <p className={labelClass}>Tabel Pengecekan Komponen</p>

                    {/* Mobile Cards (< md) */}
                    <div className="md:hidden space-y-3">
                      {formData.tabelPengecekan.map((row, i) => (
                        <div key={i} className="rounded-2xl border border-[#e3eaf5] bg-[#fafcff] p-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#edf2f8]">
                            <span className="text-[12.5px] font-bold text-[#1f4bb3]">
                              Komponen {i + 1}
                            </span>
                            <button
                              type="button"
                              disabled={formData.tabelPengecekan.length <= 1}
                              onClick={() => removePengecekan(i)}
                              className="cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] font-bold text-xs"
                              aria-label={`Hapus komponen ${i + 1}`}
                            >
                              ✕
                            </button>
                          </div>

                          <div>
                            <label htmlFor={`cek-komponen-m-${i}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                              Komponen yang Rusak
                            </label>
                            <input
                              id={`cek-komponen-m-${i}`}
                              type="text"
                              className={fieldInputClass}
                              placeholder="Nama komponen yang rusak..."
                              value={row.komponenRusak}
                              onChange={e => handlePengecekanChange(i, 'komponenRusak', e.target.value)}
                            />
                          </div>

                          <div>
                            <label htmlFor={`cek-rek-m-${i}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                              Rekomendasi
                            </label>
                            <select
                              id={`cek-rek-m-${i}`}
                              className={selectInputClass}
                              value={row.rekomendasi}
                              onChange={e => handlePengecekanChange(i, 'rekomendasi', e.target.value)}
                            >
                              <option value="">Pilih rekomendasi</option>
                              <option value="Perbaikan">Perbaikan</option>
                              <option value="Penggantian">Penggantian</option>
                              <option value="Perbaikan & Penggantian">Perbaikan &amp; Penggantian</option>
                            </select>
                          </div>

                          <div>
                            <label htmlFor={`cek-ket-m-${i}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                              Keterangan
                            </label>
                            <input
                              id={`cek-ket-m-${i}`}
                              type="text"
                              className={fieldInputClass}
                              placeholder="Keterangan tambahan..."
                              value={row.keterangan}
                              onChange={e => handlePengecekanChange(i, 'keterangan', e.target.value)}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table (>= md) */}
                    <div
                      role="region"
                      aria-label="Tabel Pengecekan Komponen"
                      tabIndex={0}
                      className="hidden md:block overflow-x-auto rounded-xl border border-[#e3eaf5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                    >
                      <table className="w-full text-sm border-collapse">
                        <thead className="bg-[#f4f7fd] text-[#55657d] text-[12px] font-semibold border-b border-[#e3eaf5]">
                          <tr>
                            <th scope="col" className="py-2.5 px-3 text-center w-9">#</th>
                            <th scope="col" className="py-2.5 px-2 text-left">Komponen yang Rusak</th>
                            <th scope="col" className="py-2.5 px-2 text-left w-44">Rekomendasi</th>
                            <th scope="col" className="py-2.5 px-2 text-left">Keterangan</th>
                            <th scope="col" className="py-2.5 px-2 w-11"><span className="sr-only">Hapus</span></th>
                          </tr>
                        </thead>
                        <tbody className="bg-white">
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
                      className="cursor-pointer mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1f4bb3] hover:text-[#153580] py-1 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                    >
                      <IconPlus />
                      <span>Tambah Baris</span>
                    </button>
                  </div>
                </section>

                {/* Kartu Alur Penerbitan SPK (Mobile Only — di antara 03 dan 04) */}
                <AlurPenerbitanCard className="lg:hidden" />

                {/* SECTION 04: Tanda Terima Pekerjaan Perbaikan */}
                <section id="section-04" className={cardClass}>
                  <SectionCardHeader
                    num="04"
                    title="Tanda Terima Pekerjaan Perbaikan"
                    subtitle="Lembar 5 · Opsional"
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                    <div>
                      <label htmlFor="create-spk-penerima-type" className={labelClass}>
                        Nama yang menerima (sopir/pengguna)
                      </label>
                      <select
                        id="create-spk-penerima-type"
                        className={selectInputClass}
                        value={formData.penerimaType}
                        onChange={e => setFormData(prev => ({ ...prev, penerimaType: e.target.value }))}
                      >
                        <option value="Otomatis">Otomatis (tercetak nama sopir)</option>
                        <option value="Manual">Manual (.........................................)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="create-spk-pekerjaan-type" className={labelClass}>
                        Pengisian Tabel Pekerjaan
                      </label>
                      <select
                        id="create-spk-pekerjaan-type"
                        className={selectInputClass}
                        value={formData.tabelPekerjaanType}
                        onChange={e => setFormData(prev => ({ ...prev, tabelPekerjaanType: e.target.value }))}
                      >
                        <option value="Otomatis">Otomatis (tercetak dari tabel pekerjaan di bawah)</option>
                        <option value="Manual">Manual (dikosongkan untuk tulis tangan)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <p className={labelClass}>Tabel Pekerjaan</p>
                    {formData.tabelPekerjaanType === 'Manual' ? (
                      <div className="p-5 bg-[#f8fafd] border border-dashed border-[#cbd6e8] rounded-2xl text-[13px] text-[#64748b] text-center italic">
                        Tabel pekerjaan akan dicetak kosong dengan baris tambahan agar dapat diisi secara manual menggunakan tulisan tangan.
                      </div>
                    ) : (
                      <>
                        <p className="text-[12px] text-[#64748b] mb-3 leading-relaxed">
                          Baris pekerjaan mengikuti Daftar Dugaan Kerusakan. Spesifikasi, satuan, dan kuantitas dapat disesuaikan.
                        </p>

                        {/* Mobile Cards (< md) */}
                        <div className="md:hidden space-y-3">
                          {formData.tabelPekerjaan.map((row, i) => (
                            <div key={i} className="rounded-2xl border border-[#e3eaf5] bg-[#fafcff] p-3.5 space-y-3">
                              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#edf2f8]">
                                <span className="text-[12.5px] font-bold text-[#1f4bb3]">
                                  Pekerjaan {i + 1}
                                </span>
                                <button
                                  type="button"
                                  disabled={formData.tabelPekerjaan.length <= 1}
                                  onClick={() => removePekerjaan(i)}
                                  className="cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] font-bold text-xs"
                                  aria-label={`Hapus pekerjaan ${i + 1}`}
                                >
                                  ✕
                                </button>
                              </div>

                              <div>
                                <label htmlFor={`pek-jenis-m-${i}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                                  Jenis Pekerjaan &amp; Spesifikasi
                                </label>
                                <input
                                  id={`pek-jenis-m-${i}`}
                                  type="text"
                                  className={fieldInputClass}
                                  placeholder="Jenis pekerjaan dan spesifikasi..."
                                  value={row.jenisPekerjaan}
                                  onChange={e => handlePekerjaanChange(i, 'jenisPekerjaan', e.target.value)}
                                />
                              </div>

                              <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                  <label htmlFor={`pek-satuan-m-${i}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                                    Satuan
                                  </label>
                                  <input
                                    id={`pek-satuan-m-${i}`}
                                    type="text"
                                    className={fieldInputClass}
                                    placeholder="Unit, Ls..."
                                    value={row.satuan}
                                    onChange={e => handlePekerjaanChange(i, 'satuan', e.target.value)}
                                  />
                                </div>
                                <div>
                                  <label htmlFor={`pek-qty-m-${i}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                                    Kuantitas
                                  </label>
                                  <input
                                    id={`pek-qty-m-${i}`}
                                    type="number"
                                    min="0"
                                    step="any"
                                    className={fieldInputClass}
                                    placeholder="1"
                                    value={row.kuantitas}
                                    onChange={e => handlePekerjaanChange(i, 'kuantitas', e.target.value)}
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Desktop Table (>= md) */}
                        <div
                          role="region"
                          aria-label="Tabel Pekerjaan"
                          tabIndex={0}
                          className="hidden md:block overflow-x-auto rounded-xl border border-[#e3eaf5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                        >
                          <table className="w-full text-sm border-collapse">
                            <thead className="bg-[#f4f7fd] text-[#55657d] text-[12px] font-semibold border-b border-[#e3eaf5]">
                              <tr>
                                <th scope="col" className="py-2.5 px-3 text-center w-9">#</th>
                                <th scope="col" className="py-2.5 px-2 text-left">Jenis Pekerjaan &amp; Spesifikasi</th>
                                <th scope="col" className="py-2.5 px-2 text-left w-28">Satuan</th>
                                <th scope="col" className="py-2.5 px-2 text-left w-24">Kuantitas</th>
                                <th scope="col" className="py-2.5 px-2 w-11"><span className="sr-only">Hapus</span></th>
                              </tr>
                            </thead>
                            <tbody className="bg-white">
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
                          className="cursor-pointer mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1f4bb3] hover:text-[#153580] py-1 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                        >
                          <IconPlus />
                          <span>Tambah Baris</span>
                        </button>
                      </>
                    )}
                  </div>
                </section>
              </>
            )}

            {/* Footer Aksi Form */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pt-1">
              <p className="hidden md:block text-[12px] text-[#64748b]">
                <span className="text-[#dc2626] font-bold" aria-hidden="true">*</span> Wajib diisi
              </p>
              <div className="flex flex-col md:flex-row-reverse md:items-center gap-2.5 w-full md:w-auto">
                <button
                  type="submit"
                  disabled={submitting || uploadingPhoto || isClientUnlinked || isSelectedVehicleNonOperational}
                  className="cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed w-full md:w-auto min-h-[48px] px-6 py-3 rounded-xl font-semibold text-[14.5px] text-white bg-gradient-to-b from-[#2856c7] to-[#214bb2] hover:from-[#224cb5] hover:to-[#1a3e99] active:from-[#1b409c] active:to-[#153482] shadow-[0_6px_16px_-4px_rgba(33,75,178,0.45)] transition-all inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                >
                  <IconSend />
                  <span>{submitting ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan SPK'}</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => navigate('/')}
                  className="cursor-pointer w-full md:w-auto min-h-[48px] px-5 py-3 rounded-xl bg-white hover:bg-[#f6f9fe] active:bg-[#edf3fc] border border-[#d6dfec] text-[#1f4bb3] font-semibold text-[14px] transition-colors inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                >
                  <IconArrowLeft />
                  <span>Kembali ke Dashboard</span>
                </button>
              </div>
            </div>
          </form>

          {/* Sidebar Panduan Kanan (Desktop Only — Sticky) */}
          {isAdmin && (
            <aside aria-label="Panduan pengajuan SPK" className="hidden lg:block lg:sticky lg:top-20 space-y-4">
              <div className="bg-white rounded-2xl border border-[#e3eaf5] shadow-[0_2px_10px_-4px_rgba(15,29,56,0.06)] p-5">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#2451b8]">
                  Panduan Pengajuan
                </p>
                <h2 className="mt-1 text-[16px] font-bold text-[#0f1d38] tracking-[-0.015em]">
                  Bagian formulir
                </h2>

                <nav aria-label="Daftar bagian formulir" className="mt-4">
                  <ol className="space-y-2.5">
                    {FORM_GUIDE_SECTIONS.map((sec) => (
                      <li key={sec.id}>
                        <button
                          type="button"
                          onClick={() => scrollToSection(sec.id)}
                          className="cursor-pointer w-full text-left flex items-start gap-2.5 p-2 -mx-2 rounded-xl hover:bg-[#f4f7fd] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                        >
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#edf3ff] text-[#1f4bb3] text-[11px] font-bold shrink-0 mt-0.5">
                            {sec.num}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[13px] font-semibold text-[#182640] leading-snug">
                              {sec.title}
                            </span>
                            <span className="block text-[11.5px] text-[#64748b] mt-0.5">
                              {sec.sub}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </nav>
              </div>

              <AlurPenerbitanCard />
            </aside>
          )}
        </div>
      </div>
    </div>
  );
};

export default CreateSPK;
