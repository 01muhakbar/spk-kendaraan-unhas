import { useState, useEffect, useRef } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Select from 'react-select';
import { useAuth } from '../context/AuthContext';

const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.PROD ? '' : 'http://localhost:5000');
const API = import.meta.env.VITE_API_URL || `${API_BASE}/api/v1`;

const GUIDE_SECTIONS = [
  { id: 'edit-sec-01', num: '01', title: 'Data Kendaraan & Pelapor', sub: 'Lembar 1 · Isi otomatis' },
  { id: 'edit-sec-02', num: '02', title: 'Daftar Dugaan Kerusakan', sub: 'Lembar 1 & 4' },
  { id: 'edit-sec-03', num: '03', title: 'Pemeriksaan Fisik', sub: 'Lembar 3' },
  { id: 'edit-sec-04', num: '04', title: 'Persetujuan & Bengkel', sub: 'Lembar 4' },
  { id: 'edit-sec-05', num: '05', title: 'Tanda Terima Pekerjaan', sub: 'Lembar 5' }
];

const capitalizeEachWord = (str) => {
  if (!str) return '';
  return String(str)
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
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

const IconLogout = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

const IconDocMini = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M4.5 2h4.75L12.5 5.25V13a1.25 1.25 0 0 1-1.25 1.25H4.5A1.25 1.25 0 0 1 3.25 13V3.25A1.25 1.25 0 0 1 4.5 2Z" />
    <path d="M9 2v3.5h3.5M5.75 8.25h4.5M5.75 10.75h3" />
  </svg>
);

const IconCarMini = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M3.75 8.75 5.1 5.4c.28-.65.88-1.05 1.55-1.05h4.7c.67 0 1.27.4 1.55 1.05l1.35 3.35" />
    <rect x="2.75" y="8.75" width="12.5" height="4.25" rx="1.25" />
    <path d="M5 13v1.5M13 13v1.5" />
  </svg>
);

const IconPlus = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M8 3.25v9.5M3.25 8h9.5" />
  </svg>
);

const IconTrash = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M3.25 4.75h11.5" />
    <path d="M13.5 4.75v9.5a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5v-9.5" />
    <path d="M6.75 4.75V3.5A1.25 1.25 0 0 1 8 2.25h2a1.25 1.25 0 0 1 1.25 1.25v1.25" />
  </svg>
);

const IconLockMini = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <rect x="3.5" y="8" width="11" height="7.5" rx="1.75" />
    <path d="M6 8V5.75a3 3 0 0 1 6 0V8" />
  </svg>
);

const IconSave = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M4.5 3.25h8.75L16.5 6.5v9.75a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V4.75a1.5 1.5 0 0 1 1-1.5Z" />
    <path d="M6.5 3.25v4.5h6V3.25" />
    <rect x="6.5" y="11.25" width="7" height="5.5" rx="0.75" />
  </svg>
);

const IconChevronRight = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="m6 4 4 4-4 4" />
  </svg>
);

const SectionHeader = ({ num, title, subtitle }) => (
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

// Komponen untuk satu baris tabel pengecekan (Lembar 3 — Desktop)
const RowPengecekan = ({ row, index, onChange, onRemove }) => (
  <tr className="border-b border-[#edf2f8] last:border-b-0">
    <td className="py-2.5 px-3 text-center text-xs font-semibold text-[#64748b] w-10">
      {String(index + 1).padStart(2, '0')}
    </td>
    <td className="py-2.5 px-2">
      <input
        type="text"
        aria-label={`Komponen rusak baris ${index + 1}`}
        className="w-full min-h-[38px] px-3 py-1.5 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-lg text-[13px] text-[#0f1d38] placeholder:text-[#8694ab] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
        placeholder="Nama komponen yang rusak..."
        value={row.komponenRusak}
        onChange={(e) => onChange(index, 'komponenRusak', e.target.value)}
      />
    </td>
    <td className="py-2.5 px-2 w-44">
      <select
        aria-label={`Rekomendasi baris ${index + 1}`}
        className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#d6dfec] rounded-lg text-[13px] text-[#182640] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15 cursor-pointer"
        value={row.rekomendasi}
        onChange={(e) => onChange(index, 'rekomendasi', e.target.value)}
      >
        <option value="">-- Pilih --</option>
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
        onChange={(e) => onChange(index, 'keterangan', e.target.value)}
      />
    </td>
    <td className="py-2.5 px-2 text-center w-12">
      <button
        type="button"
        onClick={() => onRemove(index)}
        className="cursor-pointer w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] transition-colors"
        aria-label={`Hapus baris pengecekan ${index + 1}`}
      >
        <IconTrash />
      </button>
    </td>
  </tr>
);

// Komponen untuk satu baris tabel pekerjaan (Lembar 5 — Desktop)
const RowPekerjaan = ({ row, index, onChange, onRemove }) => (
  <tr className="border-b border-[#edf2f8] last:border-b-0">
    <td className="py-2.5 px-3 text-center text-xs font-semibold text-[#64748b] w-10">
      {String(index + 1).padStart(2, '0')}
    </td>
    <td className="py-2.5 px-2">
      <input
        type="text"
        aria-label={`Jenis pekerjaan baris ${index + 1}`}
        className="w-full min-h-[38px] px-3 py-1.5 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-lg text-[13px] text-[#0f1d38] placeholder:text-[#8694ab] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
        placeholder="Jenis pekerjaan dan spesifikasi..."
        value={row.jenisPekerjaan}
        onChange={(e) => onChange(index, 'jenisPekerjaan', e.target.value)}
      />
    </td>
    <td className="py-2.5 px-2 w-28">
      <input
        type="text"
        aria-label={`Satuan baris ${index + 1}`}
        className="w-full min-h-[38px] px-2.5 py-1.5 bg-[#f8fafd] focus:bg-white border border-[#d6dfec] rounded-lg text-[13px] text-[#0f1d38] placeholder:text-[#8694ab] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15"
        placeholder="Unit, Ls..."
        value={row.satuan}
        onChange={(e) => onChange(index, 'satuan', e.target.value)}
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
        onChange={(e) => onChange(index, 'kuantitas', e.target.value)}
      />
    </td>
    <td className="py-2.5 px-2 text-center w-12">
      <button
        type="button"
        onClick={() => onRemove(index)}
        className="cursor-pointer w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] transition-colors"
        aria-label={`Hapus baris pekerjaan ${index + 1}`}
      >
        <IconTrash />
      </button>
    </td>
  </tr>
);

const EditSPK = ({ appTitle = 'SPK Kendaraan UNHAS', logoUrl = null }) => {
  const { id } = useParams();
  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const navigate = useNavigate();

  const [kendaraans, setKendaraans] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [signatories, setSignatories] = useState([]);
  const [nomorUrut, setNomorUrut] = useState('');
  const [nomorSPKFull, setNomorSPKFull] = useState('');
  const [spkStatus, setSpkStatus] = useState('PENGAJUAN');
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [failedLogoUrl, setFailedLogoUrl] = useState(null);
  const [activeSection, setActiveSection] = useState('edit-sec-01');
  const [errorMsg, setErrorMsg] = useState('');

  const errorAlertRef = useRef(null);

  const [formData, setFormData] = useState({
    kendaraanId: '',
    vendorId: '',
    tanggalLaporan: new Date().toISOString().split('T')[0],
    daftarKerusakan: [''],
    foto_kondisi_awal: '',
    // Lembar 3
    tanggalPengecekan: '',
    tabelPengecekan: [{ komponenRusak: '', rekomendasi: '', keterangan: '' }],
    // Lembar 4
    tanggalPersetujuan: '',
    // Lembar 5
    tanggalMasukBengkel: '',
    masaGaransi: '',
    pelaporType: 'Otomatis',
    penerimaType: 'Otomatis',
    tabelPekerjaanType: 'Otomatis',
    tabelPekerjaan: [{ jenisPekerjaan: '', satuan: '', kuantitas: '' }]
  });

  useEffect(() => {
    let cancelled = false;
    const fetchMasterData = async () => {
      setLoadingInitial(true);
      try {
        const requests = [
          axios.get(`${API}/vehicles`),
          axios.get(`${API}/signatories`),
          axios.get(`${API}/spk/${id}`)
        ];
        if (isAdmin) requests.push(axios.get(`${API}/vendors`));
        const [resK, resS, resSPK, resV] = await Promise.all(requests);
        if (cancelled) return;
        setKendaraans(Array.isArray(resK.data) ? resK.data : []);
        setSignatories(Array.isArray(resS.data) ? resS.data : []);
        if (resV) setVendors(Array.isArray(resV.data) ? resV.data : []);

        const spk = resSPK.data;
        const parseJSON = (str, fallback) => {
          if (!str) return fallback;
          if (typeof str === 'string') {
            try { return JSON.parse(str); } catch { return fallback; }
          }
          return str;
        };

        const parsedKerusakan = parseJSON(spk.daftarKerusakan, ['']);
        const parsedPengecekan = parseJSON(spk.tabelPengecekan, [{ komponenRusak: '', rekomendasi: '', keterangan: '' }]);
        const parsedPekerjaan = parseJSON(spk.tabelPekerjaan, [{ jenisPekerjaan: '', satuan: '', kuantitas: '' }]);

        setNomorUrut(spk.nomorUrut != null ? spk.nomorUrut.toString() : '');
        setNomorSPKFull(spk.nomorSPK || '');
        setSpkStatus(spk.status || 'PENGAJUAN');
        setFormData({
          kendaraanId: spk.vehicleId ? spk.vehicleId.toString() : '',
          vendorId: spk.vendorId ? spk.vendorId.toString() : '',
          tanggalLaporan: spk.tanggalLaporan || new Date().toISOString().split('T')[0],
          daftarKerusakan: Array.isArray(parsedKerusakan) && parsedKerusakan.length > 0 ? parsedKerusakan : [''],
          foto_kondisi_awal: spk.foto_kondisi_awal || '',
          tanggalPengecekan: spk.tanggalPengecekan || '',
          tabelPengecekan: Array.isArray(parsedPengecekan) && parsedPengecekan.length > 0
            ? parsedPengecekan
            : [{ komponenRusak: '', rekomendasi: '', keterangan: '' }],
          tanggalPersetujuan: spk.tanggalPersetujuan || '',
          tanggalMasukBengkel: spk.tanggalMasukBengkel || '',
          masaGaransi: spk.masaGaransi || '',
          pelaporType: spk.pelaporType || 'Otomatis',
          penerimaType: spk.penerimaType || 'Otomatis',
          tabelPekerjaanType: spk.tabelPekerjaanType || 'Otomatis',
          tabelPekerjaan: Array.isArray(parsedPekerjaan) && parsedPekerjaan.length > 0
            ? parsedPekerjaan
            : [{ jenisPekerjaan: '', satuan: '', kuantitas: '' }]
        });
      } catch (error) {
        if (!cancelled) {
          console.error('Error fetching master data:', error);
          setErrorMsg(error?.response?.data?.message || error?.response?.data?.error || 'Gagal memuat data SPK.');
        }
      } finally {
        if (!cancelled) setLoadingInitial(false);
      }
    };
    fetchMasterData();
    return () => { cancelled = true; };
  }, [id, isAdmin]);

  const selectedKendaraan = kendaraans.find((k) => k.id.toString() === formData.kendaraanId);

  const vehicleOptions = kendaraans.map((k) => ({
    value: k.id,
    label: `${(k.nomor_polisi || '').toUpperCase()} - ${capitalizeEachWord(k.merek_type)}`
  }));

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const scrollToSection = (sectionId) => {
    setActiveSection(sectionId);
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

    setFormData((prev) => ({
      ...prev,
      daftarKerusakan: newDaftar,
      tabelPengecekan: newPengecekan,
      tabelPekerjaan: newPekerjaan
    }));
  };

  const addKerusakan = () => {
    setFormData((prev) => ({
      ...prev,
      daftarKerusakan: [...prev.daftarKerusakan, ''],
      tabelPengecekan: [...prev.tabelPengecekan, { komponenRusak: '', rekomendasi: '', keterangan: '' }],
      tabelPekerjaan: [...prev.tabelPekerjaan, { jenisPekerjaan: '', satuan: '', kuantitas: '' }]
    }));
  };

  const removeKerusakan = (i) => {
    setFormData((prev) => {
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
    setFormData((prev) => {
      const arr = [...prev.tabelPengecekan];
      arr[i] = { ...arr[i], [field]: val };
      return { ...prev, tabelPengecekan: arr };
    });
  };
  const addPengecekan = () =>
    setFormData((prev) => ({
      ...prev,
      tabelPengecekan: [...prev.tabelPengecekan, { komponenRusak: '', rekomendasi: '', keterangan: '' }]
    }));
  const removePengecekan = (i) => {
    setFormData((prev) => {
      const arr = prev.tabelPengecekan.filter((_, idx) => idx !== i);
      return {
        ...prev,
        tabelPengecekan: arr.length ? arr : [{ komponenRusak: '', rekomendasi: '', keterangan: '' }]
      };
    });
  };

  // Handlers: Tabel Pekerjaan
  const handlePekerjaanChange = (i, field, val) => {
    setFormData((prev) => {
      const arr = [...prev.tabelPekerjaan];
      arr[i] = { ...arr[i], [field]: val };
      return { ...prev, tabelPekerjaan: arr };
    });
  };
  const addPekerjaan = () =>
    setFormData((prev) => ({
      ...prev,
      tabelPekerjaan: [...prev.tabelPekerjaan, { jenisPekerjaan: '', satuan: '', kuantitas: '' }]
    }));
  const removePekerjaan = (i) => {
    setFormData((prev) => {
      const arr = prev.tabelPekerjaan.filter((_, idx) => idx !== i);
      return {
        ...prev,
        tabelPekerjaan: arr.length ? arr : [{ jenisPekerjaan: '', satuan: '', kuantitas: '' }]
      };
    });
  };

  const handleTanggalLaporanChange = (e) => {
    const newDate = e.target.value;
    setFormData((prev) => {
      const updates = { tanggalLaporan: newDate };
      if (!prev.tanggalPengecekan || prev.tanggalPengecekan === prev.tanggalLaporan) {
        updates.tanggalPengecekan = newDate;
      }
      if (!prev.tanggalMasukBengkel || prev.tanggalMasukBengkel === prev.tanggalLaporan) {
        updates.tanggalMasukBengkel = newDate;
      }
      if (!prev.tanggalPersetujuan || prev.tanggalPersetujuan === prev.tanggalLaporan) {
        updates.tanggalPersetujuan = newDate;
      }
      return { ...prev, ...updates };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const { vendorId, ...restForm } = formData;
      const payload = { ...restForm, vehicleId: formData.kendaraanId };
      if (isAdmin && vendorId) payload.vendorId = vendorId;
      await axios.put(`${API}/spk/${id}`, payload);
      if (['PENGAJUAN', 'DITOLAK'].includes(spkStatus)) {
        navigate('/', { replace: true });
      } else {
        navigate(`/print/${id}`);
      }
    } catch (error) {
      if (!error.response) {
        setErrorMsg('Gagal terhubung ke server (Network Error). Pastikan backend aktif.');
      } else {
        const dataErr = error.response?.data?.error || error.response?.data?.message;
        setErrorMsg(`Gagal memperbarui SPK: ${typeof dataErr === 'string' ? dataErr : JSON.stringify(dataErr) || error.message}`);
      }
      console.error(error);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      requestAnimationFrame(() => errorAlertRef.current?.focus());
    } finally {
      setSubmitting(false);
    }
  };

  const kasubdit = signatories.find((s) => s.kategori_peran === 'KASUBDIT');
  const showLogo = Boolean(logoUrl) && failedLogoUrl !== logoUrl;
  const resolvedAlt = `Logo ${(appTitle || '').trim() || 'Universitas Hasanuddin'}`;

  // Ambil prefix & suffix Nomor SPK aktual agar tetap akurat lintas tahun
  const slashIdx = nomorSPKFull.indexOf('/');
  const spkPrefixDisplay = slashIdx > 0 ? nomorSPKFull.slice(0, slashIdx) : (nomorUrut || '—');
  const spkSuffixDisplay = slashIdx > 0 ? nomorSPKFull.slice(slashIdx) : `/RT/P-Kend/${new Date().getFullYear()}`;
  const spkBadgeLabel = nomorSPKFull || (nomorUrut ? `${nomorUrut}${spkSuffixDisplay}` : 'Menunggu Nomor SPK');
  const nopolBadgeLabel = selectedKendaraan?.nomor_polisi ? selectedKendaraan.nomor_polisi.toUpperCase() : '—';

  const fieldInputClass =
    'w-full min-h-[46px] px-3.5 py-2.5 bg-[#f8fafd] hover:bg-[#f3f7fc] focus:bg-white border border-[#d6dfec] rounded-xl text-[16px] sm:text-[14px] text-[#0f1d38] placeholder:text-[#8694ab] transition-colors focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/12 disabled:bg-[#f1f5f9] disabled:text-[#64748b]';
  const selectInputClass =
    'w-full min-h-[46px] px-3.5 py-2.5 bg-[#f8fafd] hover:bg-[#f3f7fc] focus:bg-white border border-[#d6dfec] rounded-xl text-[16px] sm:text-[14px] text-[#0f1d38] transition-colors focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/12 cursor-pointer';
  const readonlyFieldClass =
    'w-full min-h-[42px] px-3.5 py-2 bg-[#edf2fa] border border-[#dce4f2] rounded-xl text-[13.5px] text-[#182640] font-medium capitalize';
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
        {/* Sub-bar Kembali + Badge Master Kendaraan (Mobile) */}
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
            <span className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#ecfdf5] text-[#047857] border border-[#bbf7d0] whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#10b981]" aria-hidden="true" />
              <span>Data Master Kendaraan</span>
            </span>
          )}
        </div>

        {/* Hero Banner Navy */}
        <section
          aria-labelledby="edit-spk-heading"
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
              Formulir Edit · Lembar 1–5
            </p>
            <h1
              id="edit-spk-heading"
              className="mt-1.5 text-[24px] sm:text-[28px] lg:text-[30px] font-bold text-white tracking-[-0.025em] leading-tight"
            >
              Edit SPK Perbaikan Kendaraan
            </h1>
            <p className="mt-1.5 text-[13px] sm:text-[14px] text-[#b4c8ec] leading-relaxed">
              Perbarui data SPK yang sudah ada, lalu simpan untuk melihat pratinjau cetak.
            </p>

            {/* Info Pills: Nomor SPK & Plat Kendaraan */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 border border-white/15 text-[12px] font-semibold text-white font-mono">
                <IconDocMini />
                <span>{spkBadgeLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 border border-white/15 text-[12px] font-semibold text-white uppercase">
                <IconCarMini />
                <span>{nopolBadgeLabel}</span>
              </span>
            </div>
          </div>
        </section>

        {/* Pesan Error */}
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

        {loadingInitial ? (
          <div className="bg-white rounded-2xl border border-[#e3eaf5] p-12 text-center shadow-[0_2px_10px_-4px_rgba(15,29,56,0.06)]">
            <div className="animate-spin rounded-full h-9 w-9 border-2 border-[#c7d7f5] border-t-[#1f4bb3] mx-auto mb-3" />
            <p className="text-sm font-medium text-[#55657d]">Memuat data SPK untuk diedit...</p>
          </div>
        ) : (
          <div className={isAdmin ? 'grid grid-cols-1 lg:grid-cols-[1fr_292px] xl:grid-cols-[1fr_308px] gap-5 sm:gap-6 items-start' : ''}>
            <form onSubmit={handleSubmit} className="space-y-5 min-w-0">
              {/* SECTION 01: Data Kendaraan & Pelapor */}
              <section id="edit-sec-01" className={cardClass}>
                <SectionHeader
                  num="01"
                  title="Data Kendaraan & Pelapor"
                  subtitle="Lembar 1 · Isi otomatis"
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="edit-spk-vehicle" className={labelClass}>
                      Nomor Polisi <span className="text-[#dc2626]" aria-hidden="true">*</span>
                    </label>
                    <Select
                      inputId="edit-spk-vehicle"
                      options={vehicleOptions}
                      value={vehicleOptions.find((opt) => opt.value.toString() === formData.kendaraanId) || null}
                      onChange={(selected) =>
                        setFormData((prev) => ({ ...prev, kendaraanId: selected ? selected.value.toString() : '' }))
                      }
                      placeholder="-- Cari/Pilih No. Polisi --"
                      isClearable
                      styles={reactSelectStyles}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-spk-tanggal" className={labelClass}>
                      Tanggal Laporan <span className="text-[#dc2626]" aria-hidden="true">*</span>
                    </label>
                    <input
                      id="edit-spk-tanggal"
                      type="date"
                      className={fieldInputClass}
                      value={formData.tanggalLaporan}
                      onChange={handleTanggalLaporanChange}
                      required
                    />
                  </div>
                </div>

                {/* Kotak Data dari Master Kendaraan */}
                <div className="mt-4 rounded-2xl bg-[#f4f7fd] border border-[#dfe8f7] p-4">
                  <div className="flex items-start gap-2">
                    <div className="mt-0.5 text-[#1f4bb3]">
                      <IconDocMini />
                    </div>
                    <div>
                      <p className="text-[12.5px] font-bold text-[#1f4bb3] leading-snug">
                        Data dari Master Kendaraan
                      </p>
                      <p className="text-[11.5px] text-[#64748b] mt-0.5">
                        Terisi otomatis dari nomor polisi yang dipilih.
                      </p>
                    </div>
                  </div>

                  <div className="mt-3.5 grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="edit-spk-merek" className="block text-[12px] font-semibold text-[#182640] mb-1">
                        Merek / Type
                      </label>
                      <input
                        id="edit-spk-merek"
                        type="text"
                        readOnly
                        className={readonlyFieldClass}
                        value={selectedKendaraan?.merek_type?.toLowerCase() || '—'}
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-spk-jenis" className="block text-[12px] font-semibold text-[#182640] mb-1">
                        Jenis Kendaraan
                      </label>
                      <input
                        id="edit-spk-jenis"
                        type="text"
                        readOnly
                        className={readonlyFieldClass}
                        value={selectedKendaraan?.jenis_kendaraan?.toLowerCase() || '—'}
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-spk-sopir" className="block text-[12px] font-semibold text-[#182640] mb-1">
                        Pengguna / Nama Sopir
                      </label>
                      <input
                        id="edit-spk-sopir"
                        type="text"
                        readOnly
                        className={readonlyFieldClass}
                        value={selectedKendaraan?.nama_sopir?.toLowerCase() || '—'}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4">
                  <label htmlFor="edit-spk-pelapor" className={labelClass}>
                    Pengisian Nama &quot;Yang Melaporkan/Sopir&quot;
                  </label>
                  <select
                    id="edit-spk-pelapor"
                    className={selectInputClass}
                    value={formData.pelaporType}
                    onChange={(e) => setFormData((prev) => ({ ...prev, pelaporType: e.target.value }))}
                  >
                    <option value="Otomatis">Otomatis (Tercetak Nama Sopir)</option>
                    <option value="Manual">Manual (.........................................)</option>
                  </select>
                </div>
              </section>

              {/* SECTION 02: Daftar Dugaan Kerusakan */}
              <section id="edit-sec-02" className={cardClass}>
                <SectionHeader
                  num="02"
                  title="Daftar Dugaan Kerusakan"
                  subtitle="Lembar 1 & 4"
                />

                <div className="space-y-2.5">
                  {formData.daftarKerusakan.map((kerusakan, i) => (
                    <div key={i} className="flex items-center gap-2.5">
                      <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] text-[12px] font-bold shrink-0">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <input
                        type="text"
                        aria-label={`Deskripsi kerusakan ke-${i + 1}`}
                        className={fieldInputClass}
                        placeholder="Deskripsi kerusakan..."
                        value={kerusakan}
                        onChange={(e) => handleKerusakanChange(i, e.target.value)}
                        required
                      />
                      {formData.daftarKerusakan.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeKerusakan(i)}
                          className="cursor-pointer w-9 h-9 inline-flex items-center justify-center rounded-xl bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626] shrink-0 transition-colors"
                          aria-label={`Hapus kerusakan ke-${i + 1}`}
                        >
                          <IconTrash />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {formData.daftarKerusakan.length < 17 && (
                  <button
                    type="button"
                    onClick={addKerusakan}
                    className="cursor-pointer mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1f4bb3] hover:text-[#153580] py-1 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                  >
                    <IconPlus />
                    <span>Tambah Kerusakan</span>
                  </button>
                )}
              </section>

              {/* SECTION 03: Hasil Pengecekan / Pemeriksaan Fisik */}
              <section id="edit-sec-03" className={cardClass}>
                <SectionHeader
                  num="03"
                  title="Hasil Pengecekan / Pemeriksaan Fisik"
                  subtitle="Lembar 3"
                />

                <div className="mb-5">
                  <label htmlFor="edit-spk-tgl-cek" className={labelClass}>
                    Hari / Tanggal Pemeriksaan
                  </label>
                  <input
                    id="edit-spk-tgl-cek"
                    type="date"
                    className={`${fieldInputClass} md:max-w-[260px]`}
                    value={formData.tanggalPengecekan}
                    onChange={(e) => setFormData((prev) => ({ ...prev, tanggalPengecekan: e.target.value }))}
                  />
                </div>

                <div>
                  <p className={labelClass}>Tabel Pengecekan Komponen</p>

                  {/* Mobile Cards (< md) */}
                  <div className="md:hidden space-y-3">
                    {formData.tabelPengecekan.map((row, i) => (
                      <div key={i} className="rounded-2xl border border-[#e3eaf5] bg-[#fafcff] p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#edf2f8]">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#e8f0fe] text-[#1f4bb3] text-[11px] font-bold uppercase tracking-wide">
                            Komponen {String(i + 1).padStart(2, '0')}
                          </span>
                          <button
                            type="button"
                            onClick={() => removePengecekan(i)}
                            className="cursor-pointer w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626]"
                            aria-label={`Hapus komponen ${i + 1}`}
                          >
                            <IconTrash />
                          </button>
                        </div>

                        <div>
                          <label htmlFor={`edit-cek-komp-m-${i}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                            Komponen Yang Rusak
                          </label>
                          <input
                            id={`edit-cek-komp-m-${i}`}
                            type="text"
                            className={fieldInputClass}
                            placeholder="Nama komponen yang rusak..."
                            value={row.komponenRusak}
                            onChange={(e) => handlePengecekanChange(i, 'komponenRusak', e.target.value)}
                          />
                        </div>

                        <div>
                          <label htmlFor={`edit-cek-rek-m-${i}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                            Rekomendasi
                          </label>
                          <select
                            id={`edit-cek-rek-m-${i}`}
                            className={selectInputClass}
                            value={row.rekomendasi}
                            onChange={(e) => handlePengecekanChange(i, 'rekomendasi', e.target.value)}
                          >
                            <option value="">-- Pilih --</option>
                            <option value="Perbaikan">Perbaikan</option>
                            <option value="Penggantian">Penggantian</option>
                            <option value="Perbaikan & Penggantian">Perbaikan &amp; Penggantian</option>
                          </select>
                        </div>

                        <div>
                          <label htmlFor={`edit-cek-ket-m-${i}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                            Keterangan
                          </label>
                          <input
                            id={`edit-cek-ket-m-${i}`}
                            type="text"
                            className={fieldInputClass}
                            placeholder="Keterangan tambahan..."
                            value={row.keterangan}
                            onChange={(e) => handlePengecekanChange(i, 'keterangan', e.target.value)}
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
                          <th scope="col" className="py-2.5 px-3 text-center w-10">#</th>
                          <th scope="col" className="py-2.5 px-2 text-left">Komponen Yang Rusak</th>
                          <th scope="col" className="py-2.5 px-2 text-left w-44">Rekomendasi</th>
                          <th scope="col" className="py-2.5 px-2 text-left">Keterangan</th>
                          <th scope="col" className="py-2.5 px-2 text-center w-12">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white">
                        {formData.tabelPengecekan.map((row, i) => (
                          <RowPengecekan
                            key={i}
                            row={row}
                            index={i}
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

              {/* SECTION 04: Persetujuan & Penunjukan Bengkel */}
              <section id="edit-sec-04" className={cardClass}>
                <SectionHeader
                  num="04"
                  title="Persetujuan & Penunjukan Bengkel"
                  subtitle="Lembar 4"
                />

                <div className="space-y-4">
                  <div>
                    <label htmlFor="edit-spk-nomor" className={labelClass}>
                      Nomor Surat Perintah Kerja (SPK)
                    </label>
                    <div className="flex items-center border border-[#d6dfec] rounded-xl overflow-hidden bg-[#f4f7fd]">
                      <input
                        id="edit-spk-nomor"
                        type="text"
                        readOnly
                        className="w-20 sm:w-24 min-h-[46px] px-3 py-2 text-[14px] font-bold font-mono text-center bg-white text-[#0f1d38] border-r border-[#d6dfec] focus:outline-none"
                        value={spkPrefixDisplay}
                      />
                      <div className="flex-1 min-w-0 px-3.5 py-2.5 text-[13.5px] text-[#55657d] font-mono truncate">
                        {spkSuffixDisplay}
                      </div>
                      <span className="pr-3.5 text-[#8694ab] shrink-0" title="Nomor SPK dikunci otomatis oleh sistem">
                        <IconLockMini />
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {isAdmin && (
                      <div>
                        <label htmlFor="edit-spk-vendor" className={labelClass}>
                          Tujuan Bengkel / Vendor
                        </label>
                        <select
                          id="edit-spk-vendor"
                          className={selectInputClass}
                          value={formData.vendorId}
                          onChange={(e) => setFormData((prev) => ({ ...prev, vendorId: e.target.value }))}
                        >
                          <option value="">-- Belum Ditetapkan --</option>
                          {vendors.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.nama_bengkel}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label htmlFor="edit-spk-tgl-setuju" className={labelClass}>
                        Tanggal Persetujuan
                      </label>
                      <input
                        id="edit-spk-tgl-setuju"
                        type="date"
                        className={fieldInputClass}
                        value={formData.tanggalPersetujuan}
                        onChange={(e) => setFormData((prev) => ({ ...prev, tanggalPersetujuan: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div>
                    <p className={labelClass}>
                      Penandatangan Kolom &quot;Disetujui&quot; · <span className="text-[#2451b8]">Otomatis</span>
                    </p>
                    <div className="rounded-xl bg-[#f0f5fd] border border-[#dce7f8] px-4 py-3">
                      <p className="text-[13.5px] font-bold text-[#143580]">
                        {kasubdit?.nama_lengkap || 'Baharuddin, S.S., M. Si.'}
                      </p>
                      <p className="text-[12px] text-[#4b5b73] mt-0.5">
                        {kasubdit?.jabatan || 'Kepala Subdit. Kerumahtanggaan dan Keprotokolan'}
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* SECTION 05: Tanda Terima Pekerjaan Perbaikan */}
              <section id="edit-sec-05" className={cardClass}>
                <SectionHeader
                  num="05"
                  title="Tanda Terima Pekerjaan Perbaikan"
                  subtitle="Lembar 5"
                />

                <div className="space-y-4 mb-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="edit-spk-tgl-masuk" className={labelClass}>
                        Masuk Tanggal
                      </label>
                      <input
                        id="edit-spk-tgl-masuk"
                        type="date"
                        className={fieldInputClass}
                        value={formData.tanggalMasukBengkel}
                        onChange={(e) => setFormData((prev) => ({ ...prev, tanggalMasukBengkel: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-spk-garansi" className={labelClass}>
                        Garansi Perbaikan / Pemeliharaan
                      </label>
                      <input
                        id="edit-spk-garansi"
                        type="text"
                        className={fieldInputClass}
                        placeholder="Contoh: 1 (satu) bulan"
                        value={formData.masaGaransi}
                        onChange={(e) => setFormData((prev) => ({ ...prev, masaGaransi: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="edit-spk-penerima" className={labelClass}>
                      Pengisian Nama &quot;Yang Menerima&quot; (Sopir/Pengguna)
                    </label>
                    <select
                      id="edit-spk-penerima"
                      className={selectInputClass}
                      value={formData.penerimaType}
                      onChange={(e) => setFormData((prev) => ({ ...prev, penerimaType: e.target.value }))}
                    >
                      <option value="Otomatis">Otomatis (Tercetak Nama Sopir)</option>
                      <option value="Manual">Manual (.........................................)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="edit-spk-pekerjaan-type" className={labelClass}>
                      Pengisian Tabel Pekerjaan
                    </label>
                    <select
                      id="edit-spk-pekerjaan-type"
                      className={selectInputClass}
                      value={formData.tabelPekerjaanType}
                      onChange={(e) => setFormData((prev) => ({ ...prev, tabelPekerjaanType: e.target.value }))}
                    >
                      <option value="Otomatis">Otomatis (Sesuai Daftar Kerusakan)</option>
                      <option value="Manual">Manual (Dikosongkan untuk tulis tangan)</option>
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
                      {/* Mobile Cards (< md) */}
                      <div className="md:hidden space-y-3">
                        {formData.tabelPekerjaan.map((row, i) => (
                          <div key={i} className="rounded-2xl border border-[#e3eaf5] bg-[#fafcff] p-3.5 space-y-3">
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#edf2f8]">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#e8f0fe] text-[#1f4bb3] text-[11px] font-bold uppercase tracking-wide">
                                Pekerjaan {String(i + 1).padStart(2, '0')}
                              </span>
                              <button
                                type="button"
                                onClick={() => removePekerjaan(i)}
                                className="cursor-pointer w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#fef2f2] hover:bg-[#fee2e2] text-[#dc2626]"
                                aria-label={`Hapus pekerjaan ${i + 1}`}
                              >
                                <IconTrash />
                              </button>
                            </div>

                            <div>
                              <label htmlFor={`edit-pek-jenis-m-${i}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                                Jenis Pekerjaan &amp; Spesifikasi
                              </label>
                              <input
                                id={`edit-pek-jenis-m-${i}`}
                                type="text"
                                className={fieldInputClass}
                                placeholder="Jenis pekerjaan dan spesifikasi..."
                                value={row.jenisPekerjaan}
                                onChange={(e) => handlePekerjaanChange(i, 'jenisPekerjaan', e.target.value)}
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                              <div>
                                <label htmlFor={`edit-pek-satuan-m-${i}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                                  Satuan
                                </label>
                                <input
                                  id={`edit-pek-satuan-m-${i}`}
                                  type="text"
                                  className={fieldInputClass}
                                  placeholder="Unit, Ls..."
                                  value={row.satuan}
                                  onChange={(e) => handlePekerjaanChange(i, 'satuan', e.target.value)}
                                />
                              </div>
                              <div>
                                <label htmlFor={`edit-pek-qty-m-${i}`} className="block text-[12px] font-semibold text-[#182640] mb-1">
                                  Kuantitas
                                </label>
                                <input
                                  id={`edit-pek-qty-m-${i}`}
                                  type="number"
                                  min="0"
                                  step="any"
                                  className={fieldInputClass}
                                  placeholder="1"
                                  value={row.kuantitas}
                                  onChange={(e) => handlePekerjaanChange(i, 'kuantitas', e.target.value)}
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
                              <th scope="col" className="py-2.5 px-3 text-center w-10">#</th>
                              <th scope="col" className="py-2.5 px-2 text-left">Jenis Pekerjaan &amp; Spesifikasi</th>
                              <th scope="col" className="py-2.5 px-2 text-left w-28">Satuan</th>
                              <th scope="col" className="py-2.5 px-2 text-left w-24">Kuantitas</th>
                              <th scope="col" className="py-2.5 px-2 text-center w-12">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="bg-white">
                            {formData.tabelPekerjaan.map((row, i) => (
                              <RowPekerjaan
                                key={i}
                                row={row}
                                index={i}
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

              {/* Footer Aksi Form */}
              <div className="pt-2 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="hidden md:block min-w-0">
                  <p className="text-[12.5px] font-bold text-[#0f1d38] truncate">
                    SPK {spkBadgeLabel}
                  </p>
                  <p className="text-[11.5px] text-[#64748b]">
                    Perubahan akan menimpa data SPK lama.
                  </p>
                </div>

                <div className="flex flex-col md:flex-row-reverse md:items-center gap-2.5 w-full md:w-auto">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed w-full md:w-auto min-h-[48px] px-6 py-3 rounded-xl font-semibold text-[14px] text-white bg-gradient-to-b from-[#2856c7] to-[#214bb2] hover:from-[#224cb5] hover:to-[#1a3e99] active:from-[#1b409c] active:to-[#153482] shadow-[0_6px_16px_-4px_rgba(33,75,178,0.45)] transition-all inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                  >
                    <IconSave />
                    <span>{submitting ? 'Menyimpan Pembaruan...' : 'Simpan Pembaruan & Lihat Pratinjau Cetak'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => navigate('/')}
                    className="cursor-pointer w-full md:w-auto min-h-[48px] px-5 py-3 rounded-xl bg-white hover:bg-[#f6f9fe] active:bg-[#edf3fc] border border-[#d6dfec] text-[#1f4bb3] font-semibold text-[14px] transition-colors inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                  >
                    <IconArrowLeft />
                    <span className="md:hidden">Kembali</span>
                    <span className="hidden md:inline">Kembali ke Dashboard</span>
                  </button>
                </div>

                <p className="md:hidden text-center text-[11.5px] text-[#64748b] pt-0.5">
                  Perubahan akan menimpa data SPK lama.
                </p>
              </div>
            </form>

            {/* Sidebar Panduan Kanan (Desktop Only — Sticky) */}
            {isAdmin && (
              <aside aria-label="Panduan edit SPK" className="hidden lg:block lg:sticky lg:top-20 space-y-4">
                <div className="bg-white rounded-2xl border border-[#e3eaf5] shadow-[0_2px_10px_-4px_rgba(15,29,56,0.06)] p-5">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#2451b8]">
                    Panduan Edit SPK
                  </p>
                  <h2 className="mt-1 text-[16px] font-bold text-[#0f1d38] tracking-[-0.015em]">
                    Bagian formulir
                  </h2>

                  <nav aria-label="Daftar bagian formulir edit SPK" className="mt-4">
                    <ol className="space-y-1.5">
                      {GUIDE_SECTIONS.map((sec) => {
                        const isActive = activeSection === sec.id;
                        return (
                          <li key={sec.id}>
                            <button
                              type="button"
                              onClick={() => scrollToSection(sec.id)}
                              className={`cursor-pointer w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
                                isActive
                                  ? 'bg-[#edf3ff] border-[#d2e2fc]'
                                  : 'bg-transparent border-transparent hover:bg-[#f6f9fe]'
                              }`}
                            >
                              <span className="flex items-start gap-2.5 min-w-0">
                                <span
                                  className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-[11px] font-bold shrink-0 mt-0.5 ${
                                    isActive
                                      ? 'bg-[#1f4bb3] text-white'
                                      : 'bg-[#f1f5f9] text-[#55657d]'
                                  }`}
                                >
                                  {sec.num}
                                </span>
                                <span className="min-w-0">
                                  <span
                                    className={`block text-[12.5px] font-semibold leading-snug ${
                                      isActive ? 'text-[#1f4bb3]' : 'text-[#182640]'
                                    }`}
                                  >
                                    {sec.title}
                                  </span>
                                  <span className="block text-[11px] text-[#64748b] mt-0.5">
                                    {sec.sub}
                                  </span>
                                </span>
                              </span>
                              {isActive && (
                                <span className="text-[#1f4bb3]">
                                  <IconChevronRight />
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  </nav>
                </div>

                <div className="rounded-2xl bg-[#eef3fb] border border-[#dce7f8] p-4 sm:p-5">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#1f4bb3]">
                    Petunjuk Pengisian
                  </p>
                  <p className="mt-2 text-[12.5px] text-[#4b5b73] leading-[1.6]">
                    Kolom bertanda <strong className="text-[#dc2626]">*</strong> wajib diisi. Kolom Otomatis mengikuti data kendaraan dan pejabat dari Master Data.
                  </p>
                </div>
              </aside>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default EditSPK;
