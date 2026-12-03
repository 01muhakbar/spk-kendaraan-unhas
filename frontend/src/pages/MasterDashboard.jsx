import { useState, useEffect, useRef } from 'react';
import { Link, MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import Papa from 'papaparse';
import { fetchLogo, fetchKop, resolveLogoUrl, MAX_LOGO_BYTES, LOGO_TYPES, fetchLembar } from '../settings';
import { useAuth } from '../context/AuthContext';
import PrintSPK from './PrintSPK';
import ModulLegalitas from './ModulLegalitas';
import BudgetWidget from './BudgetWidget';
import ModalCetakSuratSamsat from '../components/ModalCetakSuratSamsat';
import UserManagementPanel from '../components/UserManagementPanel';
import SpkTransitionModal from '../components/SpkTransitionModal';
import BulkStatusModal from '../components/BulkStatusModal';
import VendorNoteModal from '../components/VendorNoteModal';
import TabelPekerjaanModal from '../components/TabelPekerjaanModal';
import AuditLogPanel from '../components/AuditLogPanel';
import Pagination from '../components/Pagination';
import { ROWS_PER_PAGE, paginateItems } from '../utils/pagination';
import { sortSpks } from '../utils/spkSort';
import JSZip from 'jszip';
import html2pdf from 'html2pdf.js';

const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.PROD ? '' : 'http://localhost:5000');
const API = import.meta.env.VITE_API_URL || `${API_BASE}/api/v1`;

const SPK_STATUS_BADGE = {
  PENGAJUAN: 'bg-gray-100 text-gray-800 border-gray-300',
  SPK_TERBIT: 'bg-blue-100 text-blue-800 border-blue-300',
  DALAM_PERBAIKAN: 'bg-amber-100 text-amber-800 border-amber-300',
  SELESAI: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  ARSIP: 'bg-purple-100 text-purple-800 border-purple-300',
  DITOLAK: 'bg-red-100 text-red-800 border-red-300'
};

const MasterDashboard = ({ onSettingsSaved }) => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'ADMIN';
  const isVendor = user?.role === 'VENDOR';
  const isClient = user?.role === 'CLIENT';

  const [activeTab, setActiveTab] = useState('spk');
  const [transitionState, setTransitionState] = useState({ spk: null, targetStatus: null, adminFullMode: false });
  const [showBulkStatusModal, setShowBulkStatusModal] = useState(false);
  const [vendorNoteSpk, setVendorNoteSpk] = useState(null);
  const [pekerjaanModalState, setPekerjaanModalState] = useState({ spk: null, tab: 'editor' });
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveNotice, setLiveNotice] = useState('');
  
  // States for data
  const [vehicles, setVehicles] = useState([]);
  const [signatories, setSignatories] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [spks, setSpks] = useState([]);
  
  const [searchKeyword, setSearchKeyword] = useState('');
  const [vehicleSearchQuery, setVehicleSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [spkSortMode, setSpkSortMode] = useState('nomor_desc');
  
  // Pagination State
  const [spkPage, setSpkPage] = useState(1);
  const [vehiclePage, setVehiclePage] = useState(1);
  
  // Bulk Download States
  const [selectedSpkIds, setSelectedSpkIds] = useState([]);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState({ current: 0, total: 0 });
  
  // Settings State
  const [logoPreview, setLogoPreview] = useState(null);
  const [logoFile, setLogoFile] = useState(null);
  const [savedLogoUrl, setSavedLogoUrl] = useState(null);
  const [kopLoaded, setKopLoaded] = useState(false);
  const [savingLogo, setSavingLogo] = useState(false);
  const [savingKop, setSavingKop] = useState(false);
  const [logoError, setLogoError] = useState('');
  const [kopError, setKopError] = useState('');
  const logoInput = useRef(null);
  const logoSaveLock = useRef(false);
  const kopSaveLock = useRef(false);
  const loadRequest = useRef(0);
  const [kopSettings, setKopSettings] = useState({
    APP_TITLE: '',
    KOP_KIRI_1: '', KOP_KIRI_2: '', KOP_KIRI_3: '', KOP_KIRI_4: '',
    KOP_KANAN_1: '', KOP_KANAN_2: '', KOP_KANAN_3: '', KOP_KANAN_4: '', KOP_KANAN_5: ''
  });
  
  const [lembarSettings, setLembarSettings] = useState({
    LEMBAR1_PENGANTAR: '', LEMBAR1_DUGAAN: '', LEMBAR1_PENUTUP: '',
    LEMBAR2_JUDUL: '', LEMBAR2_PENGANTAR: '', LEMBAR2_PENUTUP: '',
    LEMBAR3_JUDUL: '', LEMBAR3_PENUTUP: '',
    LEMBAR4_JUDUL: '', LEMBAR4_PENGANTAR: '', LEMBAR4_PEKERJAAN: '', LEMBAR4_PENUTUP: '',
    LEMBAR5_JUDUL: '', LEMBAR5_PENGANTAR: ''
  });
  const [lembarLoaded, setLembarLoaded] = useState(false);
  const [savingLembar, setSavingLembar] = useState(false);
  const [lembarError, setLembarError] = useState('');
  const lembarSaveLock = useRef(false);
  
  // Loading state
  const [loading, setLoading] = useState(false);

  // States for Modals
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [showSignatoryModal, setShowSignatoryModal] = useState(false);
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [spkToDelete, setSpkToDelete] = useState(null);
  
  // Side Drawer Detail Kendaraan & STNK
  const [selectedVehicleDetail, setSelectedVehicleDetail] = useState(null);
  const [showDetailDrawer, setShowDetailDrawer] = useState(false);
  
  // Cetak Surat Rekomendasi & Kuasa SAMSAT
  const [showCetakSuratModal, setShowCetakSuratModal] = useState(false);
  const [vehicleForCetakSurat, setVehicleForCetakSurat] = useState(null);
  
  // Edit & Error states
  const [editData, setEditData] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState(() => location.state?.spkCreatedNotice || '');

  useEffect(() => {
    if (location.state?.spkCreatedNotice) {
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.pathname, location.state, navigate]);

  // Form Data States
  const initialVehicleForm = {
    nomor_polisi: '',
    merek_type: '',
    jenis_kendaraan: '',
    nama_sopir: '',
    model: '',
    warna: '',
    isi_silinder: '',
    jumlah_roda: 4,
    no_rangka: '',
    no_mesin: ''
  };
  const [vehicleForm, setVehicleForm] = useState(initialVehicleForm);
  const [signatoryForm, setSignatoryForm] = useState({ nama_lengkap: '', nip_nik: '', jabatan: '', kategori_peran: 'TEKNISI' });
  const [vendorForm, setVendorForm] = useState({ nama_bengkel: '', alamat_kontak: '' });

  const fileInputRef = useRef(null);
  const vehicleFileInputRef = useRef(null);

  useEffect(() => {
    fetchData(activeTab);
    return () => { loadRequest.current += 1; };
  }, [activeTab]);

  useEffect(() => {
    if (!user) return undefined;

    let noticeTimer = null;
    const showLiveNotice = (msg) => {
      setLiveNotice(msg);
      if (noticeTimer) clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => setLiveNotice(''), 6000);
    };

    const silentRefreshSpks = async () => {
      try {
        const res = await axios.get(`${API}/spk`);
        setSpks(res.data);
      } catch {
        // silent fallback ignore
      }
    };

    const es = new EventSource(`${API}/spk/events`, { withCredentials: true });
    es.addEventListener('connected', () => setLiveConnected(true));
    es.addEventListener('spk_update', (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'CREATED' || data.type === 'UPDATED' || data.type === 'TRANSITIONED' || data.type === 'PEKERJAAN_UPDATED') {
          if (data.spk) {
            setSpks((prev) => {
              const exists = prev.some((item) => item.id === data.spk.id);
              return exists
                ? prev.map((item) => (item.id === data.spk.id ? data.spk : item))
                : [data.spk, ...prev];
            });
            const label = data.spk.nomorSPK || data.spk.vehicle?.nomor_polisi || 'SPK';
            const noticeText = data.type === 'PEKERJAAN_UPDATED'
              ? `Update real-time: Tabel Pekerjaan (Lembar 5) ${label} disesuaikan${data.actorName ? ` (oleh ${data.actorName})` : ''}.`
              : `Update real-time: ${label} berstatus ${data.spk.status}${data.actorName ? ` (oleh ${data.actorName})` : ''}.`;
            showLiveNotice(noticeText);
          }
        } else if (data.type === 'BULK_TRANSITIONED') {
          const incomingList = Array.isArray(data.spks) ? data.spks : [];
          const revokedSet = new Set(Array.isArray(data.revokedIds) ? data.revokedIds : []);
          if (incomingList.length > 0 || revokedSet.size > 0) {
            setSpks((prev) => {
              const byId = new Map(incomingList.map((item) => [item.id, item]));
              const next = prev
                .filter((item) => !revokedSet.has(item.id))
                .map((item) => (byId.has(item.id) ? byId.get(item.id) : item));
              for (const item of incomingList) {
                if (!prev.some((existing) => existing.id === item.id)) {
                  next.unshift(item);
                }
              }
              return next;
            });
            const parts = [];
            if (incomingList.length > 0) parts.push(`${incomingList.length} SPK diperbarui`);
            if (revokedSet.size > 0) parts.push(`${revokedSet.size} SPK ditarik oleh Admin`);
            showLiveNotice(`Update massal real-time: ${parts.join(', ')}${data.actorName ? ` (oleh ${data.actorName})` : ''}.`);
          }
        } else if (data.type === 'SCOPE_REVOKED') {
          setSpks((prev) => prev.filter((item) => item.id !== data.spkId));
          showLiveNotice(`Update real-time: SPK ${data.nomorSPK || ''} dipindahkan ke status ${data.status || ''} oleh Admin.`);
        } else if (data.type === 'VENDOR_NOTE') {
          const label = data.spk?.nomorSPK || data.spk?.vehicle?.nomor_polisi || 'SPK';
          showLiveNotice(`Catatan bengkel baru pada ${label}${data.actorName ? ` (oleh ${data.actorName})` : ''}.`);
        } else if (data.type === 'DELETED') {
          setSpks((prev) => prev.filter((item) => item.id !== data.spkId));
          showLiveNotice(`Update real-time: SPK ${data.nomorSPK || ''} telah dihapus.`);
        } else if (data.type === 'BULK_DELETED' || data.type === 'IMPORTED') {
          silentRefreshSpks();
        }
      } catch {
        // ignore malformed event payload
      }
    });
    es.onerror = () => {
      setLiveConnected(false);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        silentRefreshSpks();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (noticeTimer) clearTimeout(noticeTimer);
      es.close();
      setLiveConnected(false);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [user]);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreview(savedLogoUrl);
      return;
    }
    const url = URL.createObjectURL(logoFile);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile, savedLogoUrl]);

  const fetchData = async (tab) => {
    const request = ++loadRequest.current;
    setLoading(true);
    setErrorMsg('');
    if (tab === 'settings') setKopLoaded(false);
    try {
      if (tab === 'spk') {
        const requests = [axios.get(`${API}/spk`)];
        if (isAdmin) requests.push(axios.get(`${API}/vendors`));
        const [spkRes, vendorRes] = await Promise.all(requests);
        if (request !== loadRequest.current) return;
        setSpks(spkRes.data);
        if (vendorRes) setVendors(vendorRes.data);
      } else if (tab === 'vehicles' || tab === 'legalitas') {
        const res = await axios.get(`${API}/vehicles`);
        if (request !== loadRequest.current) return;
        setVehicles(res.data);
      } else if (tab === 'signatories') {
        const res = await axios.get(`${API}/signatories`);
        if (request !== loadRequest.current) return;
        setSignatories(res.data);
      } else if (tab === 'vendors') {
        const res = await axios.get(`${API}/vendors`);
        if (request !== loadRequest.current) return;
        setVendors(res.data);
      } else if (tab === 'settings') {
        const [logo, kop, lembar] = await Promise.allSettled([fetchLogo(), fetchKop(), fetchLembar()]);
        if (request !== loadRequest.current) return;
        
        if (logo.status === 'fulfilled') {
          setSavedLogoUrl(resolveLogoUrl(logo.value.logo_url));
          setLogoError('');
        } else {
          setLogoError('Gagal memuat logo institusi.');
        }
        
        if (kop.status === 'fulfilled') {
          setKopSettings(kop.value);
          setKopLoaded(true);
          setKopError('');
        } else {
          setKopError('Gagal memuat kop surat. Penyimpanan judul dan kop belum tersedia.');
        }

        if (lembar.status === 'fulfilled') {
          setLembarSettings(lembar.value);
          setLembarLoaded(true);
          setLembarError('');
        } else {
          setLembarError('Gagal memuat pengaturan teks lembar cetak.');
        }
      }
    } catch (err) {
      console.error('Error fetching data:', err);
      if (request === loadRequest.current) setErrorMsg(`Gagal memuat data: ${getErrorMessage(err)}`);
    } finally {
      if (request === loadRequest.current) setLoading(false);
    }
  };

  // --- Modal Helpers --- //
  const openModal = (type, data = null) => {
    setErrorMsg('');
    setEditData(data);
    if (type === 'vehicle') {
      if (data) {
        setVehicleForm({
          nomor_polisi: data.nomor_polisi || '',
          merek_type: data.merek_type || '',
          jenis_kendaraan: data.jenis_kendaraan || '',
          nama_sopir: data.nama_sopir || '',
          model: data.model || '',
          warna: data.warna || '',
          isi_silinder: data.isi_silinder !== undefined && data.isi_silinder !== null ? data.isi_silinder : '',
          jumlah_roda: data.jumlah_roda !== undefined && data.jumlah_roda !== null
            ? data.jumlah_roda
            : (data.jenis_kendaraan && data.jenis_kendaraan.toLowerCase().includes('motor') ? 2 :
               (data.jenis_kendaraan && (data.jenis_kendaraan.toLowerCase().includes('bus') || data.jenis_kendaraan.toLowerCase().includes('truk'))) ? 6 : 4),
          no_rangka: data.no_rangka || '',
          no_mesin: data.no_mesin || ''
        });
      } else {
        setVehicleForm(initialVehicleForm);
      }
      setShowVehicleModal(true);
    } else if (type === 'signatory') {
      setSignatoryForm(data || { nama_lengkap: '', nip_nik: '', jabatan: '', kategori_peran: 'TEKNISI' });
      setShowSignatoryModal(true);
    } else if (type === 'vendor') {
      setVendorForm(data || { nama_bengkel: '', alamat_kontak: '' });
      setShowVendorModal(true);
    }
  };

  // --- CRUD Handlers --- //
  
  // Helper to extract error message
  const getErrorMessage = (err) => {
    if (!err.response) return 'Gagal terhubung ke server (Network Error). Pastikan backend aktif.';
    if (err.response.status === 413) return 'Ukuran logo maksimal 4 MB.';
    if (err.response.status === 404) return 'Fitur atau Endpoint tidak ditemukan. Mohon restart server backend Anda untuk memuat pembaruan terbaru.';
    const dataErr = err.response?.data?.error || err.response?.data?.message;
    if (typeof dataErr === 'string') return dataErr;
    return err.message || 'Terjadi kesalahan sistem.';
  };

  // Vehicle
  const handleSaveVehicle = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const payload = {
        ...vehicleForm,
        nomor_polisi: (vehicleForm.nomor_polisi || '').trim().toUpperCase(),
        merek_type: (vehicleForm.merek_type || '').trim(),
        jenis_kendaraan: (vehicleForm.jenis_kendaraan || '').trim(),
        nama_sopir: vehicleForm.nama_sopir?.trim() || null,
        model: vehicleForm.model?.trim() || null,
        warna: vehicleForm.warna?.trim() || null,
        isi_silinder: vehicleForm.isi_silinder !== '' && vehicleForm.isi_silinder !== null ? parseInt(vehicleForm.isi_silinder, 10) : null,
        jumlah_roda: vehicleForm.jumlah_roda ? parseInt(vehicleForm.jumlah_roda, 10) : 4,
        no_rangka: vehicleForm.no_rangka?.trim() ? vehicleForm.no_rangka.trim().toUpperCase() : null,
        no_mesin: vehicleForm.no_mesin?.trim() ? vehicleForm.no_mesin.trim().toUpperCase() : null
      };

      if (editData) {
        await axios.put(`${API}/vehicles/${editData.id}`, payload);
      } else {
        await axios.post(`${API}/vehicles`, payload);
      }
      setShowVehicleModal(false);
      fetchData('vehicles');
      if (selectedVehicleDetail && editData && selectedVehicleDetail.id === editData.id) {
        setSelectedVehicleDetail(prev => ({ ...prev, ...payload }));
      }
    } catch (err) { 
      const errMsg = getErrorMessage(err);
      if (err.response?.status === 409 || errMsg.includes('Nomor Rangka/Mesin sudah terdaftar')) {
        setErrorMsg('Gagal menyimpan: Nomor Rangka/Mesin sudah terdaftar pada kendaraan lain.');
      } else if (errMsg.includes('Validation error')) {
        setErrorMsg('Nomor Polisi tersebut sudah terdaftar di sistem.');
      } else {
        setErrorMsg(`Gagal menyimpan data kendaraan: ${errMsg}`);
      }
    }
  };
  const handleDeleteVehicle = async (id) => {
    if (window.confirm('Yakin hapus kendaraan ini?')) {
      await axios.delete(`${API}/vehicles/${id}`);
      fetchData('vehicles');
    }
  };

  // SPK
  const handleDeleteSPK = async () => {
    if (!spkToDelete) return;
    try {
      await axios.delete(`${API}/spk/${spkToDelete.id}`);
      setSpks(prev => prev.filter(spk => spk.id !== spkToDelete.id));
      setSuccessMsg('SPK berhasil dihapus.');
      setSpkToDelete(null);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setErrorMsg(`Gagal menghapus SPK: ${getErrorMessage(err)}`);
      setSpkToDelete(null);
    }
  };

  const handleServerExport = async (format) => {
    try {
      setErrorMsg('');
      const response = await axios.get(`${API}/spk/export/${format}`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `spk-export-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      setErrorMsg(`Gagal mengekspor ${format.toUpperCase()}: ${getErrorMessage(err)}`);
    }
  };

  const handleDownloadProtectedPdf = async (spk) => {
    try {
      setErrorMsg('');
      const response = await axios.get(`${API}/spk/${spk.id}/download-pdf`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      const safeNum = (spk.nomorSPK || spk.id).replace(/[^a-zA-Z0-9_-]/g, '-');
      link.download = `SPK_${safeNum}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      setErrorMsg(`Gagal mengunduh PDF: ${getErrorMessage(err)}`);
    }
  };

  const downloadSpkTemplate = () => {
    const templateData = [{
      Nomor_SPK: "217/RT/P-Kend/2026",
      Tanggal_Laporan: "2026-04-23",
      Nomor_Polisi: "DD 1926 XAY",
      Nama_Bengkel: "PT Inovasi Benua Maritim",
      Status: "DRAFT",
      Daftar_Kerusakan: "Lahar roda depan, Termostat, Kampas rem depan",
      nomorUrut: "217",
      tahun: "2026",
      tanggalPengecekan: "2026-04-23",
      tanggalPersetujuan: "2026-04-23",
      masaGaransi: "",
      tanggalMasukBengkel: "2026-04-23",
      penerimaType: "Manual",
      pelaporType: "Manual",
      tabelPekerjaanType: "Manual",
      tanggal_laporan: "2026-04-23",
      Rekomendasi: "Penggantian"
    }];
    const csvString = Papa.unparse(templateData);
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Template_Import_SPK.csv";
    link.click();
  };

  const handleBulkDeleteSPK = async () => {
    if (!window.confirm(`Apakah Anda yakin ingin menghapus ${selectedSpkIds.length} SPK secara permanen? Tindakan ini tidak dapat dibatalkan.`)) return;
    
    try {
      setLoading(true);
      const res = await axios.post(`${API}/spk/bulk-delete`, { ids: selectedSpkIds });
      setSuccessMsg(res.data.message || 'SPK terpilih berhasil dihapus.');
      setSelectedSpkIds([]);
      fetchData('spk');
    } catch (err) {
      setErrorMsg(`Gagal menghapus massal: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleBulkDownload = async () => {
    setIsDownloading(true);
    setDownloadProgress({ current: 0, total: selectedSpkIds.length });
    try {
      const zip = new JSZip();

      // [MENDALAM] Persiapkan CSS yang aman dari oklch untuk html2canvas
      let safeCssText = '';
      
      // Kumpulkan CSS dari <style> bawaan
      document.querySelectorAll('style').forEach(style => {
        safeCssText += style.innerHTML + '\n';
      });

      // Kumpulkan CSS dari <link rel="stylesheet"> (File CSS produksi Vite)
      const links = document.querySelectorAll('link[rel="stylesheet"]');
      for (const link of links) {
        try {
          const res = await fetch(link.href);
          const css = await res.text();
          safeCssText += css + '\n';
        } catch (e) {
          console.warn("Gagal fetch external CSS:", link.href, e);
        }
      }

      // Terapkan Smart Regex Parser untuk mengganti oklch menjadi HEX standar
      safeCssText = safeCssText
        .replace(/oklch\(\s*([\d.]+)(%?)[^)]*\)/g, (match, l, pct) => {
          let lightness = parseFloat(l);
          if (pct) lightness /= 100;
          if (lightness > 0.85) return '#f3f4f6'; // Background terang
          if (lightness > 0.5) return '#9ca3af';  // Border abu-abu
          return '#111827';                       // Teks gelap
        })
        .replace(/color-mix\([^)]+\)/g, 'inherit');

      for (let i = 0; i < selectedSpkIds.length; i++) {
        const id = selectedSpkIds[i];
        setDownloadProgress({ current: i + 1, total: selectedSpkIds.length });
        
        await new Promise((resolve) => {
          const container = document.createElement('div');
          container.style.position = 'absolute';
          container.style.left = '-9999px';
          container.style.top = '-9999px';
          container.style.width = '210mm';
          container.style.zIndex = '-1000';
          document.body.appendChild(container);
          
          const root = createRoot(container);
          
          const handleReady = async (element) => {
            try {
              const spkData = spks.find(s => s.id === id);
              const spkNum = spkData ? spkData.nomorSPK.replace(/\//g, '-') : id;
              
              const opt = {
                margin: 0,
                filename: `SPK_${spkNum}.pdf`,
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: { 
                  scale: 2, 
                  useCORS: true, 
                  windowWidth: 800,
                  onclone: (clonedDoc) => {
                    // Hapus SEMUA stylesheet asli dari clone agar html2canvas tidak mencoba me-load-nya dan crash
                    clonedDoc.querySelectorAll('style, link[rel="stylesheet"]').forEach(el => el.remove());
                    
                    // Suntikkan CSS buatan kita yang sudah bebas dari oklch dan color-mix
                    const safeStyle = clonedDoc.createElement('style');
                    safeStyle.innerHTML = safeCssText;
                    clonedDoc.head.appendChild(safeStyle);
                  }
                },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
              };
              
              const pdfBlob = await html2pdf().set(opt).from(element).outputPdf('blob');
              zip.file(`SPK_${spkNum}.pdf`, pdfBlob);
            } catch (err) {
              console.error("Gagal merender PDF untuk SPK ID:", id, err);
              zip.file(`ERROR_SPK_${id}.txt`, err.toString() + "\n" + (err.stack || ""));
            } finally {
              root.unmount();
              document.body.removeChild(container);
              resolve();
            }
          };
          
          root.render(
            <MemoryRouter initialEntries={[`/print/${id}?headless=true`]}>
              <Routes>
                <Route path="/print/:id" element={<PrintSPK onReady={handleReady} />} />
              </Routes>
            </MemoryRouter>
          );
        });
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const url = window.URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Batch_SPK_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(url);
      link.remove();
      
      setSuccessMsg('Berhasil mengunduh batch SPK!');
      setSelectedSpkIds([]);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (error) {
      console.error("Download gagal", error);
      setErrorMsg("Gagal mengunduh dokumen batch. Silakan coba lagi.");
    } finally {
      setIsDownloading(false);
      setDownloadProgress({ current: 0, total: 0 });
    }
  };

  const handleImportFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const extension = file.name.split('.').pop().toLowerCase();
    
    const processData = async (parsedData) => {
      try {
        setLoading(true);
        const res = await axios.post(`${API}/spk/import`, parsedData);
        setSuccessMsg(res.data.message || 'Data SPK berhasil diimpor!');
        fetchData('spk');
        setTimeout(() => setSuccessMsg(''), 8000); // 8 seconds to read longer messages
      } catch (err) {
        setErrorMsg(`Gagal mengimpor data: ${getErrorMessage(err)}`);
      } finally {
        setLoading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };

    if (extension === 'json') {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const parsedData = JSON.parse(event.target.result);
          processData(parsedData);
        } catch (error) {
          setErrorMsg('File JSON tidak valid.');
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      };
      reader.readAsText(file);
    } else if (extension === 'csv') {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          const data = results.data.map(row => {
            try {
              if (row.daftarKerusakan) row.daftarKerusakan = JSON.parse(row.daftarKerusakan);
              if (row.tabelPengecekan) row.tabelPengecekan = JSON.parse(row.tabelPengecekan);
              if (row.tabelPekerjaan) row.tabelPekerjaan = JSON.parse(row.tabelPekerjaan);
            } catch(err) {}
            return row;
          });
          processData(data);
        },
        error: (error) => {
          setErrorMsg(`Gagal membaca CSV: ${error.message}`);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      });
    } else {
      setErrorMsg('Format file tidak didukung. Gunakan .json atau .csv');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportVehicleCSV = () => {
    const exportData = vehicles.map(v => ({
      Nomor_Polisi: v.nomor_polisi || '',
      Merek_Type: v.merek_type || '',
      Jenis_Kendaraan: v.jenis_kendaraan || '',
      Pengguna_Sopir: v.nama_sopir || '',
      Model: v.model || '',
      Warna: v.warna || '',
      Isi_Silinder: v.isi_silinder != null ? `${v.isi_silinder} cc` : '',
      Jumlah_Roda: v.jumlah_roda || 4,
      No_Rangka: v.no_rangka || '',
      No_Mesin: v.no_mesin || '',
      Status_Legalitas: v.status_legalitas || 'AKTIF',
      Tgl_Jatuh_Tempo_Pajak: v.tgl_jatuh_tempo_pajak || '',
      Tgl_Jatuh_Tempo_STNK: v.tgl_jatuh_tempo_stnk || ''
    }));
    const csvString = Papa.unparse(exportData);
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Master_Kendaraan_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  const handleImportVehicleFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          setLoading(true);
          await axios.post(`${API}/vehicles/bulk`, results.data);
          setSuccessMsg('Data Kendaraan berhasil diimpor!');
          fetchData('vehicles');
          setTimeout(() => setSuccessMsg(''), 5000);
        } catch (err) {
          const errMsg = getErrorMessage(err);
          if (err.response?.status === 409 || errMsg.includes('Nomor Rangka/Mesin sudah terdaftar')) {
            setErrorMsg('Gagal mengimpor data kendaraan: Nomor Rangka/Mesin sudah terdaftar pada kendaraan lain.');
          } else {
            setErrorMsg(`Gagal mengimpor data kendaraan: ${errMsg}`);
          }
        } finally {
          setLoading(false);
          if (vehicleFileInputRef.current) vehicleFileInputRef.current.value = '';
        }
      },
      error: (error) => {
        setErrorMsg(`Gagal membaca CSV: ${error.message}`);
        if (vehicleFileInputRef.current) vehicleFileInputRef.current.value = '';
      }
    });
  };

  const downloadVehicleTemplate = () => {
    const templateData = [{
      Nomor_Polisi: "DD 1234 XX",
      Merek_Type: "Toyota Innova Reborn",
      Jenis_Kendaraan: "Minibus",
      Pengguna_Sopir: "Budi Santoso",
      Model: "Minibus",
      Warna: "Hitam Metalik",
      Isi_Silinder: 1998,
      Jumlah_Roda: 4,
      No_Rangka: "MHKW123456789",
      No_Mesin: "1TR1234567"
    }];
    const csvString = Papa.unparse(templateData);
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Template_Master_Kendaraan.csv";
    link.click();
  };

  // Signatory
  const handleSaveSignatory = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      if (editData) {
        await axios.put(`${API}/signatories/${editData.id}`, signatoryForm);
      } else {
        await axios.post(`${API}/signatories`, signatoryForm);
      }
      setShowSignatoryModal(false);
      fetchData('signatories');
    } catch (err) { 
      setErrorMsg(`Gagal menyimpan data pejabat: ${getErrorMessage(err)}`);
    }
  };
  const handleDeleteSignatory = async (id) => {
    if (window.confirm('Yakin hapus pejabat/teknisi ini?')) {
      await axios.delete(`${API}/signatories/${id}`);
      fetchData('signatories');
    }
  };

  // Vendor
  const handleSaveVendor = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      if (editData) {
        await axios.put(`${API}/vendors/${editData.id}`, vendorForm);
      } else {
        await axios.post(`${API}/vendors`, vendorForm);
      }
      setShowVendorModal(false);
      fetchData('vendors');
    } catch (err) { 
      setErrorMsg(`Gagal menyimpan data bengkel: ${getErrorMessage(err)}`);
    }
  };
  const handleDeleteVendor = async (id) => {
    if (window.confirm('Yakin hapus vendor/bengkel ini?')) {
      await axios.delete(`${API}/vendors/${id}`);
      fetchData('vendors');
    }
  };

  // Settings
  const handleLogoSelection = (event) => {
    const file = event.target.files[0];
    setErrorMsg('');
    setSuccessMsg('');
    if (!file) {
      setLogoFile(null);
      return;
    }
    if (!LOGO_TYPES.includes(file.type) || file.size > MAX_LOGO_BYTES) {
      setErrorMsg(!LOGO_TYPES.includes(file.type) ? 'Format logo harus JPG, PNG, atau GIF.' : 'Ukuran logo maksimal 4 MB.');
      setLogoFile(null);
      event.target.value = '';
      return;
    }
    setLogoFile(file);
  };

  const handleSaveLogo = async () => {
    if (!logoFile || logoSaveLock.current) return;
    logoSaveLock.current = true;
    setSavingLogo(true);
    setErrorMsg('');
    setSuccessMsg('');
    const formData = new FormData();
    formData.append('logo', logoFile);
    try {
      const { data } = await axios.post(`${API}/settings/logo`, formData);
      setSavedLogoUrl(resolveLogoUrl(data.logo_url));
      onSettingsSaved?.({ logo_url: data.logo_url });
      setSuccessMsg('Logo resmi berhasil diunggah dan disimpan!');
      setLogoError('');
      setLogoFile(null);
      if (logoInput.current) logoInput.current.value = '';
      setTimeout(() => setSuccessMsg(''), 5000); // Hilang dalam 5 detik
    } catch (err) {
      setLogoError(`Gagal menyimpan logo: ${getErrorMessage(err)}`);
    } finally {
      logoSaveLock.current = false;
      setSavingLogo(false);
    }
  };

  const handleSaveKopSettings = async (e, titleOnly = false) => {
    e.preventDefault();
    if (!kopLoaded || kopSaveLock.current) return;
    kopSaveLock.current = true;
    setSavingKop(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const values = titleOnly ? { APP_TITLE: kopSettings.APP_TITLE } : { ...kopSettings };
      await axios.post(`${API}/settings/kop`, values);
      onSettingsSaved?.(values);
      setSuccessMsg('Pengaturan teks dan tata letak Kop Surat berhasil disimpan!');
      setKopError('');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setKopError(`Gagal menyimpan pengaturan kop surat: ${getErrorMessage(err)}`);
    } finally {
      kopSaveLock.current = false;
      setSavingKop(false);
    }
  };

  const handleSaveLembarSettings = async (e) => {
    e.preventDefault();
    if (!lembarLoaded || lembarSaveLock.current) return;
    lembarSaveLock.current = true;
    setSavingLembar(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await axios.post(`${API}/settings/lembar`, lembarSettings);
      setSuccessMsg('Pengaturan teks lembar cetak berhasil disimpan!');
      setLembarError('');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setLembarError(`Gagal menyimpan pengaturan teks lembar: ${getErrorMessage(err)}`);
    } finally {
      lembarSaveLock.current = false;
      setSavingLembar(false);
    }
  };


  // --- Helper Classes --- //
  const tabClass = (tabId, isPrimary = false) =>
    `${isPrimary ? 'col-span-2 md:col-span-1' : ''} flex items-center justify-center gap-1.5 px-3 py-2.5 md:px-5 md:py-3 font-semibold text-xs md:text-sm rounded-lg md:rounded-none border md:border-0 md:border-b-2 transition-colors duration-200 text-center leading-tight md:whitespace-nowrap ${
      activeTab === tabId
        ? 'bg-blue-600 text-white border-blue-600 shadow-xs md:shadow-none md:bg-transparent md:text-blue-600 md:border-blue-600'
        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100 md:bg-transparent md:border-transparent md:text-gray-500 md:hover:text-gray-700 md:hover:border-gray-300'
    }`;
  const inputClass = "w-full p-2 border border-gray-300 rounded-md mb-4 text-sm focus:ring-blue-500 focus:border-blue-500";
  const btnClass = "bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg shadow text-sm font-medium transition-colors";
  
  // Alert Component for forms
  const ErrorAlert = () => errorMsg ? (
    <div role="alert" className="bg-red-50 border-l-4 border-red-500 p-3 mb-4 text-sm text-red-700 rounded shadow-sm">
      <p className="font-bold">Error!</p>
      <p>{errorMsg}</p>
    </div>
  ) : null;

  const SuccessAlert = () => successMsg ? (
    <div className="bg-green-50 border-l-4 border-green-500 p-3 mb-4 text-sm text-green-700 rounded shadow-sm flex justify-between items-center gap-2">
      <div>
        <p className="font-bold">Sukses!</p>
        <p>{successMsg}</p>
      </div>
      <button type="button" onClick={() => setSuccessMsg('')} className="text-green-700 hover:text-green-900 font-bold text-xl leading-none shrink-0">&times;</button>
    </div>
  ) : null;

  const dashboardTitle = isAdmin
    ? 'Dashboard Rektorat (Admin)'
    : isVendor
    ? 'Portal Bengkel Rekanan (Vendor)'
    : 'Portal Pengemudi (Client)';

  const dashboardSubtitle = isAdmin
    ? 'Kelola data master, verifikasi pengguna, dan alur persetujuan SPK secara terpusat.'
    : isVendor
    ? 'Pantau SPK yang ditugaskan ke bengkel Anda dan unggah bukti penyelesaian.'
    : 'Ajukan permohonan perbaikan kendaraan dinas dan pantau progres SPK Anda.';

  return (
    <div className="max-w-6xl mx-auto py-4 sm:py-8 px-3 sm:px-4">
      
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-5 sm:mb-8 gap-3 sm:gap-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 leading-tight">{dashboardTitle}</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">{dashboardSubtitle}</p>
        </div>
        {(isAdmin || isClient) && (
          <Link to="/create-spk" className="bg-green-600 text-white px-5 py-2.5 rounded-lg font-bold hover:bg-green-700 active:bg-green-800 transition-colors shadow w-full sm:w-auto text-center text-sm sm:text-base shrink-0">
            {isClient ? '+ Ajukan Perbaikan SPK' : '+ Buat SPK Baru'}
          </Link>
        )}
      </div>

      {isAdmin && <BudgetWidget />}

      {/* Tabs: Grid menu rapi di mobile agar tidak terpotong, horizontal underline bar di desktop */}
      <div
        role="tablist"
        aria-label="Navigasi Dashboard"
        className="bg-white rounded-t-xl shadow-sm border-b border-gray-200 p-2 md:p-0 grid grid-cols-2 md:flex md:overflow-x-auto gap-1.5 md:gap-0 [&::-webkit-scrollbar]:hidden"
      >
        <button type="button" role="tab" aria-selected={activeTab === 'spk'} onClick={() => setActiveTab('spk')} className={tabClass('spk', true)}>
          <span>📋</span>
          <span>Riwayat SPK</span>
        </button>
        {isAdmin && (
          <>
            <button type="button" role="tab" aria-selected={activeTab === 'vehicles'} onClick={() => setActiveTab('vehicles')} className={tabClass('vehicles')}>
              <span>🚗</span>
              <span>Master Kendaraan</span>
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'signatories'} onClick={() => setActiveTab('signatories')} className={tabClass('signatories')}>
              <span>👤</span>
              <span>Pejabat &amp; Teknisi</span>
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'vendors'} onClick={() => setActiveTab('vendors')} className={tabClass('vendors')}>
              <span>🔧</span>
              <span>Master Bengkel</span>
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'legalitas'} onClick={() => setActiveTab('legalitas')} className={tabClass('legalitas')}>
              <span>⚖️</span>
              <span>Legalitas</span>
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'settings'} onClick={() => setActiveTab('settings')} className={tabClass('settings')}>
              <span>⚙️</span>
              <span>Pengaturan</span>
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'audit'} onClick={() => setActiveTab('audit')} className={tabClass('audit')}>
              <span>📜</span>
              <span>Log Aktivitas</span>
            </button>
          </>
        )}
      </div>

      {/* Content Area */}
      <div className="bg-white rounded-b-xl shadow-md p-3.5 sm:p-6 min-h-[420px] sm:min-h-[500px]">
        {activeTab !== 'settings' && errorMsg && <ErrorAlert />}
        {loading ? (
          <div className="flex justify-center items-center h-64"><p className="text-gray-500 animate-pulse">Memuat data...</p></div>
        ) : (
          <>
            {/* TAB: SPK */}
            {activeTab === 'spk' && (() => {
              // Menghasilkan daftar status unik dari data SPK yang ada
              const uniqueStatuses = [...new Set(spks.map(s => s.status))].filter(Boolean);

              // Memfilter spk berdasarkan kata kunci (Nomor SPK atau Nomor Polisi) dan Status, lalu urutkan deterministik
              const filteredSpks = sortSpks(
                spks.filter(spk => {
                  const keywordLower = searchKeyword.toLowerCase();
                  const matchesKeyword =
                    (spk.nomorSPK || '').toLowerCase().includes(keywordLower) ||
                    (spk.vehicle?.nomor_polisi || '').toLowerCase().includes(keywordLower);

                  const matchesStatus = filterStatus ? spk.status === filterStatus : true;

                  return matchesKeyword && matchesStatus;
                }),
                spkSortMode
              );

              const { items: currentSpks, currentPage: safeSpkPage } = paginateItems(filteredSpks, spkPage, ROWS_PER_PAGE);

              const renderStatusActionButtons = (spk, isMobile = false) => {
                const btnBase = isMobile
                  ? 'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors'
                  : 'px-2 py-0.5 rounded text-[11px] font-semibold transition-colors';
                return (
                  <div className={`flex gap-1.5 flex-wrap ${isMobile ? 'justify-start' : 'justify-center'}`}>
                    {isAdmin && spk.status === 'PENGAJUAN' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setTransitionState({ spk, targetStatus: 'SPK_TERBIT' })}
                          className={`bg-blue-600 hover:bg-blue-700 text-white ${btnBase}`}
                        >
                          Terbitkan SPK
                        </button>
                        <button
                          type="button"
                          onClick={() => setTransitionState({ spk, targetStatus: 'DITOLAK' })}
                          className={`bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 ${btnBase}`}
                        >
                          Tolak
                        </button>
                      </>
                    )}
                    {(isAdmin || isVendor) && spk.status === 'SPK_TERBIT' && (
                      <button
                        type="button"
                        onClick={() => setTransitionState({ spk, targetStatus: 'DALAM_PERBAIKAN' })}
                        className={`bg-amber-500 hover:bg-amber-600 text-white ${btnBase}`}
                      >
                        Mulai Perbaikan
                      </button>
                    )}
                    {(isAdmin || isVendor) && spk.status === 'DALAM_PERBAIKAN' && (
                      <button
                        type="button"
                        onClick={() => setTransitionState({ spk, targetStatus: 'SELESAI' })}
                        className={`bg-emerald-600 hover:bg-emerald-700 text-white ${btnBase}`}
                      >
                        Selesaikan
                      </button>
                    )}
                    {isAdmin && spk.status === 'SELESAI' && (
                      <button
                        type="button"
                        onClick={() => setTransitionState({ spk, targetStatus: 'ARSIP', adminFullMode: false })}
                        className={`bg-purple-600 hover:bg-purple-700 text-white ${btnBase}`}
                      >
                        Arsipkan
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setTransitionState({ spk, targetStatus: spk.status, adminFullMode: true })}
                        className={`bg-slate-700 hover:bg-slate-800 text-white ${btnBase}`}
                        title="Kelola semua status SPK (Admin Full Control)"
                      >
                        Kelola Status
                      </button>
                    )}
                  </div>
                );
              };

              return (
                <div>
                  <SuccessAlert />
                  {liveNotice && (
                    <div className="bg-blue-50 border-l-4 border-blue-600 p-3 mb-4 text-xs sm:text-sm text-blue-800 rounded shadow-sm flex justify-between items-center gap-2">
                      <span>🔄 {liveNotice}</span>
                      <button type="button" onClick={() => setLiveNotice('')} className="text-blue-700 font-bold text-lg leading-none shrink-0">&times;</button>
                    </div>
                  )}

                  {/* Header & Toolbar Riwayat SPK */}
                  <div className="flex flex-col gap-3 mb-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-lg sm:text-xl font-bold text-gray-800">Riwayat SPK Terbaru</h2>
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                            liveConnected
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-gray-100 text-gray-500 border-gray-200'
                          }`}
                          title={liveConnected ? 'Terhubung ke pembaruan status real-time (SSE)' : 'Menyambungkan pembaruan otomatis...'}
                        >
                          <span className={`w-2 h-2 rounded-full shrink-0 ${liveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`}></span>
                          {liveConnected ? 'Live Sync' : 'Connecting...'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col lg:flex-row gap-2.5 lg:items-center lg:justify-between">
                      {(isAdmin || isVendor) && (
                        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full lg:w-auto">
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={downloadSpkTemplate}
                              className="bg-white hover:bg-blue-50 text-blue-600 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-blue-200 flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <span>📄</span>
                              <span>Template CSV</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleServerExport('json')}
                            className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium border border-gray-300 flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <span>📥</span>
                            <span>Export JSON</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleServerExport('csv')}
                            className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium border border-gray-300 flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <span>📊</span>
                            <span>Export CSV</span>
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={loading}
                                className="bg-blue-50 hover:bg-blue-100 text-blue-700 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-blue-200 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                              >
                                <span>📤</span>
                                <span>{loading ? 'Mengimpor...' : 'Import Data'}</span>
                              </button>
                              <input type="file" accept=".csv, .json" className="hidden" ref={fileInputRef} onChange={handleImportFile} disabled={loading} />
                            </>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:flex gap-2 w-full lg:w-auto lg:ml-auto">
                        <div className="relative w-full sm:w-56">
                          <input 
                            type="text" 
                            placeholder="Cari No. SPK atau Plat..." 
                            className="border border-gray-300 rounded-lg pl-8 pr-8 py-2 text-sm w-full focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                            value={searchKeyword}
                            onChange={(e) => {
                              setSearchKeyword(e.target.value);
                              setSpkPage(1);
                            }}
                          />
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-xs pointer-events-none">🔍</span>
                          {searchKeyword && (
                            <button
                              type="button"
                              onClick={() => {
                                setSearchKeyword('');
                                setSpkPage(1);
                              }}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded-full hover:bg-gray-100"
                              title="Hapus pencarian"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                        <select 
                          className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-full sm:w-44 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                          value={filterStatus}
                          onChange={(e) => {
                            setFilterStatus(e.target.value);
                            setSpkPage(1);
                          }}
                        >
                          <option value="">Semua Status</option>
                          {uniqueStatuses.map(status => (
                            <option key={status} value={status}>{status}</option>
                          ))}
                        </select>
                        <select
                          aria-label="Urutkan Riwayat SPK"
                          className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-full sm:w-56 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                          value={spkSortMode}
                          onChange={(e) => {
                            setSpkSortMode(e.target.value);
                            setSpkPage(1);
                          }}
                        >
                          <option value="nomor_desc">Urut: Tahun Terbaru &amp; No. SPK ↓</option>
                          <option value="nomor_asc">Urut: Tahun Terlama &amp; No. SPK ↑</option>
                          <option value="tanggal_desc">Urut: Tanggal Laporan Terbaru</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {isVendor && (
                    <div className="bg-slate-50 border border-slate-200 text-slate-700 rounded-lg px-3.5 py-2.5 mb-4 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <strong>Alur Kerja Bengkel:</strong> <code>SPK_TERBIT</code> → klik <strong>Mulai Perbaikan</strong> → <code>DALAM_PERBAIKAN</code> → klik <strong>Selesaikan</strong> (isi Nota/Biaya, Foto bersifat opsional). Gunakan tombol <strong>💬</strong> untuk mencatat kendala atau estimasi tambahan tanpa mengubah status.
                      </span>
                    </div>
                  )}

                  {/* Contextual Bulk Action Bar */}
                  {selectedSpkIds.length > 0 && (
                    <div className="sticky top-2 z-30 bg-blue-50/95 backdrop-blur-md border border-blue-200 rounded-xl p-3 mb-4 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 transition-all duration-200">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="bg-blue-600 text-white font-bold text-xs px-2.5 py-1 rounded-full shadow-xs">
                          {selectedSpkIds.length}
                        </span>
                        <span className="font-semibold text-sm text-blue-900">
                          SPK Terpilih
                        </span>
                        {selectedSpkIds.length < filteredSpks.length ? (
                          <button
                            type="button"
                            onClick={() => setSelectedSpkIds(filteredSpks.map(s => s.id))}
                            className="text-xs text-blue-700 hover:text-blue-900 font-medium underline transition-colors"
                          >
                            Pilih semua {filteredSpks.length} SPK
                          </button>
                        ) : (
                          <span className="text-xs text-blue-700 font-medium">
                            (Semua {filteredSpks.length} SPK terpilih)
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setShowBulkStatusModal(true)}
                            disabled={isDownloading || loading}
                            className="bg-slate-800 hover:bg-slate-900 text-white px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                          >
                            <span>⚡</span> Kelola Status ({selectedSpkIds.length})
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={handleBulkDeleteSPK}
                            disabled={isDownloading || loading}
                            className="bg-white hover:bg-red-50 text-red-600 border border-red-200 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-2xs hover:shadow-xs transition-all disabled:opacity-50"
                          >
                            <span>🗑️</span> Hapus ({selectedSpkIds.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleBulkDownload}
                          disabled={isDownloading || loading}
                          className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                        >
                          {isDownloading ? (
                            <>
                              <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                              <span>{downloadProgress.current}/{downloadProgress.total}...</span>
                            </>
                          ) : (
                            <>
                              <span>📥</span> Unduh ZIP ({selectedSpkIds.length})
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedSpkIds([])}
                          disabled={isDownloading}
                          className="bg-white/80 hover:bg-blue-100/60 text-gray-600 border border-gray-200 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium flex items-center justify-center transition-colors"
                          title="Batalkan pilihan"
                        >
                          ✕ Batal
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Mobile Card List (< md) */}
                  <div className="md:hidden space-y-3">
                    {filteredSpks.length > 0 && (
                      <label className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs font-semibold text-gray-700 cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                            checked={filteredSpks.length > 0 && selectedSpkIds.length === filteredSpks.length}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedSpkIds(filteredSpks.map(s => s.id));
                              } else {
                                setSelectedSpkIds([]);
                              }
                            }}
                          />
                          Pilih Semua SPK ({filteredSpks.length})
                        </span>
                        <span className="text-gray-400 font-normal">Hal {safeSpkPage}</span>
                      </label>
                    )}

                    {filteredSpks.length === 0 ? (
                      <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                        Belum ada data SPK yang sesuai.
                      </div>
                    ) : (
                      currentSpks.map(spk => {
                        const canDownloadPdf = !['PENGAJUAN', 'DITOLAK'].includes(spk.status);
                        const canEdit = (isAdmin && spk.status !== 'ARSIP') || (isClient && spk.status === 'PENGAJUAN');
                        const canDelete = (isAdmin && spk.status !== 'ARSIP') || (isClient && spk.status === 'PENGAJUAN');
                        const isChecked = selectedSpkIds.includes(spk.id);

                        return (
                          <div
                            key={spk.id}
                            className={`border rounded-xl p-3.5 shadow-2xs transition-colors ${
                              isChecked ? 'bg-blue-50/50 border-blue-300' : 'bg-white border-gray-200'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-gray-100">
                              <label className="flex items-start gap-2.5 min-w-0 cursor-pointer">
                                <input
                                  type="checkbox"
                                  className="mt-0.5 w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 shrink-0"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedSpkIds(prev => [...prev, spk.id]);
                                    } else {
                                      setSelectedSpkIds(prev => prev.filter(id => id !== spk.id));
                                    }
                                  }}
                                />
                                <div className="min-w-0">
                                  <div className="font-bold text-sm text-gray-900 break-words">
                                    {spk.nomorSPK || <span className="text-xs italic text-gray-400 font-normal">Menunggu Terbit</span>}
                                  </div>
                                  <div className="text-xs text-gray-500 mt-0.5">
                                    Tgl: {spk.tanggalLaporan || '-'}
                                  </div>
                                </div>
                              </label>
                              <span className={`px-2 py-0.5 text-[11px] rounded-full font-bold border whitespace-nowrap shrink-0 ${SPK_STATUS_BADGE[spk.status] || 'bg-gray-100 text-gray-800 border-gray-300'}`}>
                                {spk.status}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 py-2.5 text-xs">
                              <div>
                                <span className="text-gray-400 block text-[11px]">No. Polisi</span>
                                <span className="font-bold text-gray-800 uppercase">{spk.vehicle?.nomor_polisi || '-'}</span>
                              </div>
                              <div>
                                <span className="text-gray-400 block text-[11px]">Bengkel Tujuan</span>
                                <span className="font-medium text-gray-800 break-words">
                                  {spk.vendor?.nama_bengkel || <span className="italic text-gray-400">Belum ditetapkan</span>}
                                </span>
                              </div>
                            </div>

                            {spk.status === 'DITOLAK' && spk.alasan_penolakan && (
                              <div className="mb-2.5 text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                                <strong>Alasan ditolak:</strong> {spk.alasan_penolakan}
                              </div>
                            )}

                            {/* Tombol Transisi Status */}
                            <div className="mb-2.5">
                              {renderStatusActionButtons(spk, true)}
                            </div>

                            {/* Tombol Aksi Dokumen & Monitoring */}
                            <div className="flex flex-wrap gap-1.5 pt-2.5 border-t border-gray-100">
                              {(canDownloadPdf || isAdmin) && (
                                <Link
                                  to={`/print/${spk.id}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-blue-50 text-gray-700 hover:text-blue-700 border border-gray-200"
                                >
                                  <span>👁️</span> Pratinjau
                                </Link>
                              )}
                              {canEdit && (
                                <Link
                                  to={`/edit-spk/${spk.id}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-green-50 text-gray-700 hover:text-green-700 border border-gray-200"
                                >
                                  <span>✏️</span> Edit
                                </Link>
                              )}
                              {canDownloadPdf && (
                                <button
                                  type="button"
                                  onClick={() => handleDownloadProtectedPdf(spk)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-purple-50 text-gray-700 hover:text-purple-700 border border-gray-200"
                                >
                                  <span>📥</span> PDF
                                </button>
                              )}
                              {!['PENGAJUAN', 'DITOLAK'].includes(spk.status) && (isAdmin || isVendor) && (
                                <button
                                  type="button"
                                  onClick={() => setPekerjaanModalState({ spk, tab: 'editor' })}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-emerald-700 border border-gray-200"
                                >
                                  <span>🔧</span> Pekerjaan
                                </button>
                              )}
                              {!['PENGAJUAN', 'DITOLAK'].includes(spk.status) && (
                                <button
                                  type="button"
                                  onClick={() => setVendorNoteSpk(spk)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-amber-50 text-gray-700 hover:text-amber-700 border border-gray-200"
                                >
                                  <span>💬</span> Catatan
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setSpkToDelete(spk)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 ml-auto"
                                >
                                  <span>🗑️</span> Hapus
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Desktop Table (>= md) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-sm text-gray-600">
                      <thead className="bg-gray-50 text-gray-700 border-b">
                        <tr>
                          <th className="p-3 text-center w-10">
                            <input 
                              type="checkbox" 
                              className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer"
                              checked={filteredSpks.length > 0 && selectedSpkIds.length === filteredSpks.length}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedSpkIds(filteredSpks.map(s => s.id));
                                } else {
                                  setSelectedSpkIds([]);
                                }
                              }}
                            />
                          </th>
                          <th className="p-3 whitespace-nowrap">No. SPK</th>
                          <th className="p-3 whitespace-nowrap hidden md:table-cell">Tanggal Laporan</th>
                          <th className="p-3 whitespace-nowrap">No. Polisi</th>
                          <th className="p-3 whitespace-nowrap">Bengkel Tujuan</th>
                          <th className="p-3 text-center whitespace-nowrap">Status</th>
                          <th className="p-3 text-center whitespace-nowrap">Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSpks.length === 0 && <tr><td colSpan={7} className="p-4 text-center">Belum ada data SPK yang sesuai.</td></tr>}
                        {currentSpks.map(spk => {
                          const canDownloadPdf = !['PENGAJUAN', 'DITOLAK'].includes(spk.status);
                          const canEdit = (isAdmin && spk.status !== 'ARSIP') || (isClient && spk.status === 'PENGAJUAN');
                          const canDelete = (isAdmin && spk.status !== 'ARSIP') || (isClient && spk.status === 'PENGAJUAN');
                          return (
                          <tr key={spk.id} className={`border-b hover:bg-gray-50 ${selectedSpkIds.includes(spk.id) ? 'bg-blue-50/50' : ''}`}>
                            <td className="p-3 text-center">
                              <input 
                                type="checkbox"
                                className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer"
                                checked={selectedSpkIds.includes(spk.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedSpkIds(prev => [...prev, spk.id]);
                                  } else {
                                    setSelectedSpkIds(prev => prev.filter(id => id !== spk.id));
                                  }
                                }}
                              />
                            </td>
                            <td className="p-3 font-semibold">{spk.nomorSPK || <span className="text-xs italic text-gray-400">Menunggu Terbit</span>}</td>
                            <td className="p-3 hidden md:table-cell">{spk.tanggalLaporan}</td>
                            <td className="p-3">{spk.vehicle?.nomor_polisi || '-'}</td>
                            <td className="p-3">{spk.vendor?.nama_bengkel || <span className="text-xs italic text-gray-400">Belum ditetapkan</span>}</td>
                            <td className="p-3 text-center">
                              <div className="flex flex-col items-center gap-1.5">
                                <span className={`px-2.5 py-0.5 text-xs rounded-full font-bold border ${SPK_STATUS_BADGE[spk.status] || 'bg-gray-100 text-gray-800 border-gray-300'}`}>
                                  {spk.status}
                                </span>
                                {spk.status === 'DITOLAK' && spk.alasan_penolakan && (
                                  <span className="text-[11px] text-red-600 max-w-[160px] truncate" title={spk.alasan_penolakan}>
                                    Alasan: {spk.alasan_penolakan}
                                  </span>
                                )}
                                {renderStatusActionButtons(spk, false)}
                              </div>
                            </td>
                            <td className="p-3 text-center space-x-3 whitespace-nowrap">
                              {(canDownloadPdf || isAdmin) && (
                                <Link to={`/print/${spk.id}`} className="text-gray-600 hover:text-blue-600 transition-colors" title="Pratinjau">👁️</Link>
                              )}
                              {canEdit && (
                                <Link to={`/edit-spk/${spk.id}`} className="text-gray-600 hover:text-green-600 transition-colors" title="Edit">✏️</Link>
                              )}
                              {canDownloadPdf && (
                                <button
                                  type="button"
                                  onClick={() => handleDownloadProtectedPdf(spk)}
                                  className="text-gray-600 hover:text-purple-600 transition-colors"
                                  title="Download PDF Resmi"
                                >
                                  📥
                                </button>
                              )}
                              {!['PENGAJUAN', 'DITOLAK'].includes(spk.status) && (isAdmin || isVendor) && (
                                <button
                                  type="button"
                                  onClick={() => setPekerjaanModalState({ spk, tab: 'editor' })}
                                  className="text-gray-600 hover:text-emerald-600 transition-colors"
                                  title={isAdmin ? 'Monitoring & Koreksi Tabel Pekerjaan (Lembar 5)' : 'Sesuaikan Tabel Pekerjaan (Lembar 5)'}
                                >
                                  🔧
                                </button>
                              )}
                              {!['PENGAJUAN', 'DITOLAK'].includes(spk.status) && (
                                <button
                                  type="button"
                                  onClick={() => setVendorNoteSpk(spk)}
                                  className="text-gray-600 hover:text-amber-600 transition-colors"
                                  title="Catatan Kendala & Estimasi Bengkel"
                                >
                                  💬
                                </button>
                              )}
                              {canDelete && (
                                <button type="button" onClick={() => setSpkToDelete(spk)} className="text-gray-600 hover:text-red-600 transition-colors" title="Hapus">🗑️</button>
                              )}
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  
                  {/* Paginasi SPK */}
                  <Pagination
                    currentPage={safeSpkPage}
                    totalItems={filteredSpks.length}
                    pageSize={ROWS_PER_PAGE}
                    onPageChange={setSpkPage}
                  />
                </div>
              );
            })()}

            {/* TAB: VEHICLES */}
            {activeTab === 'vehicles' && (() => {
              const query = (vehicleSearchQuery || '').trim().toLowerCase();
              const filteredVehicles = vehicles.filter(v => {
                if (!query) return true;
                return (
                  (v.nomor_polisi || '').toLowerCase().includes(query) ||
                  (v.merek_type || '').toLowerCase().includes(query) ||
                  (v.jenis_kendaraan || '').toLowerCase().includes(query) ||
                  (v.nama_sopir || '').toLowerCase().includes(query) ||
                  (v.model || '').toLowerCase().includes(query) ||
                  (v.warna || '').toLowerCase().includes(query) ||
                  (v.no_rangka || '').toLowerCase().includes(query) ||
                  (v.no_mesin || '').toLowerCase().includes(query)
                );
              });

              const { items: currentVehicles, currentPage: safeVehiclePage } = paginateItems(filteredVehicles, vehiclePage, ROWS_PER_PAGE);
              return (
              <div>
                <div className="flex flex-col gap-3 mb-4">
                  <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
                    <h2 className="text-lg sm:text-xl font-bold text-gray-800">Data Kendaraan Dinas</h2>
                    <div className="relative w-full sm:w-80">
                      <input
                        type="text"
                        placeholder="Cari Nopol, Merek, Sopir, Rangka, Mesin..."
                        className="border border-gray-300 rounded-lg pl-9 pr-8 py-2 text-sm w-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                        value={vehicleSearchQuery}
                        onChange={(e) => {
                          setVehicleSearchQuery(e.target.value);
                          setVehiclePage(1);
                        }}
                      />
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm pointer-events-none">
                        🔍
                      </span>
                      {vehicleSearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setVehicleSearchQuery('');
                            setVehiclePage(1);
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded-full hover:bg-gray-100 transition-colors"
                          title="Hapus pencarian"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 items-center justify-end">
                    <button
                      type="button"
                      onClick={downloadVehicleTemplate}
                      className="bg-white hover:bg-blue-50 text-blue-600 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-blue-200 flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <span>📄</span> Template CSV
                    </button>
                    <button
                      type="button"
                      onClick={handleExportVehicleCSV}
                      className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium border border-gray-300 flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <span>📥</span> Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => vehicleFileInputRef.current?.click()}
                      className="col-span-2 sm:col-span-1 bg-blue-50 hover:bg-blue-100 text-blue-700 px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-blue-200 flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <span>📤</span> Import CSV
                    </button>
                    <input type="file" accept=".csv" className="hidden" ref={vehicleFileInputRef} onChange={handleImportVehicleFile} />
                    <button
                      type="button"
                      onClick={() => openModal('vehicle')}
                      className={`col-span-2 sm:col-span-1 ${btnClass} whitespace-nowrap flex items-center justify-center py-2.5 sm:py-2`}
                    >
                      + Tambah Kendaraan
                    </button>
                  </div>
                </div>

                {/* Mobile Card List (< md) */}
                <div className="md:hidden space-y-3">
                  {currentVehicles.length === 0 ? (
                    <div className="p-6 text-center text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                      {vehicleSearchQuery ? (
                        <div className="flex flex-col items-center justify-center gap-2">
                          <span className="text-2xl">🔍</span>
                          <p className="font-medium text-sm text-gray-700">
                            Tidak ada kendaraan yang cocok dengan &quot;{vehicleSearchQuery}&quot;
                          </p>
                          <p className="text-xs text-gray-400">
                            Coba periksa kata kunci Nomor Polisi, Merek, Sopir, No. Rangka, atau No. Mesin.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setVehicleSearchQuery('');
                              setVehiclePage(1);
                            }}
                            className="mt-2 text-xs font-semibold text-blue-600 hover:text-blue-800 underline"
                          >
                            Reset Pencarian
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm">Belum ada data kendaraan dinas.</p>
                      )}
                    </div>
                  ) : (
                    currentVehicles.map(v => (
                      <div key={v.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2.5">
                        <div className="flex items-start justify-between gap-2 pb-2 border-b border-gray-100">
                          <div>
                            <div className="font-bold text-base text-gray-900 uppercase">{v.nomor_polisi}</div>
                            <div className="text-xs text-gray-600 capitalize">{v.merek_type?.toLowerCase()}</div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
                            v.status_legalitas === 'AKTIF' ? 'bg-green-100 text-green-700' :
                            v.status_legalitas === 'WARNING' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-red-100 text-red-700'
                          }`}>
                            {v.status_legalitas === 'WARNING' ? 'Pajak < 30 Hari' : (v.status_legalitas || 'AKTIF')}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-gray-400 block text-[11px]">Jenis Kendaraan</span>
                            <span className="font-medium text-gray-800 capitalize">{v.jenis_kendaraan?.toLowerCase() || '-'}</span>
                          </div>
                          <div>
                            <span className="text-gray-400 block text-[11px]">Pengguna / Sopir</span>
                            <span className="font-medium text-gray-800 capitalize">{v.nama_sopir?.toLowerCase() || '-'}</span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-gray-100">
                          <button
                            type="button"
                            onClick={() => { setSelectedVehicleDetail(v); setShowDetailDrawer(true); }}
                            className="flex-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <span>👁️</span> Detail STNK
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal('vehicle', v)}
                            className="bg-gray-100 hover:bg-green-50 text-gray-700 hover:text-green-700 border border-gray-200 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <span>✏️</span> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteVehicle(v.id)}
                            className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <span>🗑️</span> Hapus
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm text-gray-600">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="p-3 whitespace-nowrap">No. Polisi</th>
                        <th className="p-3 whitespace-nowrap">Merek / Type</th>
                        <th className="p-3 whitespace-nowrap hidden md:table-cell">Jenis Kendaraan</th>
                        <th className="p-3 whitespace-nowrap">Pengguna / Sopir</th>
                        <th className="p-3 whitespace-nowrap">Status Legalitas</th>
                        <th className="p-3 text-center whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentVehicles.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-8 text-center text-gray-500">
                            {vehicleSearchQuery ? (
                              <div className="flex flex-col items-center justify-center gap-2">
                                <span className="text-2xl">🔍</span>
                                <p className="font-medium text-gray-700">
                                  Tidak ada kendaraan yang cocok dengan &quot;{vehicleSearchQuery}&quot;
                                </p>
                                <p className="text-xs text-gray-400">
                                  Coba periksa kata kunci Nomor Polisi, Merek, Sopir, No. Rangka, atau No. Mesin.
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setVehicleSearchQuery('');
                                    setVehiclePage(1);
                                  }}
                                  className="mt-2 text-xs font-semibold text-blue-600 hover:text-blue-800 underline"
                                >
                                  Reset Pencarian
                                </button>
                              </div>
                            ) : (
                              <p>Belum ada data kendaraan dinas.</p>
                            )}
                          </td>
                        </tr>
                      ) : (
                        currentVehicles.map(v => (
                          <tr key={v.id} className="border-b hover:bg-gray-50">
                            <td className="p-3 font-bold uppercase">{v.nomor_polisi}</td>
                            <td className="p-3 capitalize">{v.merek_type?.toLowerCase()}</td>
                            <td className="p-3 hidden md:table-cell capitalize">{v.jenis_kendaraan?.toLowerCase()}</td>
                            <td className="p-3 capitalize">{v.nama_sopir?.toLowerCase()}</td>
                            <td className="p-3">
                              <span className={`px-2 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
                                v.status_legalitas === 'AKTIF' ? 'bg-green-100 text-green-700' :
                                v.status_legalitas === 'WARNING' ? 'bg-yellow-100 text-yellow-700' :
                                'bg-red-100 text-red-700'
                              }`}>
                                {v.status_legalitas === 'WARNING' ? 'Pajak < 30 Hari' : (v.status_legalitas || 'AKTIF')}
                              </span>
                            </td>
                            <td className="p-3 text-center space-x-3 whitespace-nowrap">
                              <button type="button" onClick={() => { setSelectedVehicleDetail(v); setShowDetailDrawer(true); }} className="text-gray-600 hover:text-blue-600 transition-colors p-1 hover:bg-blue-50 rounded" title="Detail Legalitas (STNK)">👁️</button>
                              <button type="button" onClick={() => openModal('vehicle', v)} className="text-gray-600 hover:text-green-600 transition-colors p-1 hover:bg-green-50 rounded" title="Edit">✏️</button>
                              <button type="button" onClick={() => handleDeleteVehicle(v.id)} className="text-gray-600 hover:text-red-600 transition-colors p-1 hover:bg-red-50 rounded" title="Hapus">🗑️</button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                
                {/* Paginasi Kendaraan */}
                <Pagination
                  currentPage={safeVehiclePage}
                  totalItems={filteredVehicles.length}
                  pageSize={ROWS_PER_PAGE}
                  onPageChange={setVehiclePage}
                  filterSuffix={vehicleSearchQuery ? (
                    <span className="text-xs text-gray-500 ml-1">
                      (difilter dari total {vehicles.length} kendaraan)
                    </span>
                  ) : null}
                />
              </div>
              );
            })()}

            {/* TAB: SIGNATORIES */}
            {activeTab === 'signatories' && (
              <div>
                <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mb-4">
                  <h2 className="text-lg sm:text-xl font-bold text-gray-800">Data Pejabat &amp; Teknisi</h2>
                  <button type="button" onClick={() => openModal('signatory')} className={`${btnClass} w-full sm:w-auto text-center py-2.5 sm:py-2`}>
                    + Tambah Pejabat
                  </button>
                </div>

                {/* Mobile Card List (< md) */}
                <div className="md:hidden space-y-3">
                  {signatories.length === 0 ? (
                    <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                      Belum ada data pejabat / teknisi.
                    </div>
                  ) : (
                    signatories.map(s => (
                      <div key={s.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2">
                        <div className="flex items-start justify-between gap-2 pb-2 border-b border-gray-100">
                          <div>
                            <div className="font-bold text-sm text-gray-900">{s.nama_lengkap}</div>
                            <div className="text-xs text-gray-500 font-mono mt-0.5">NIP/NIK: {s.nip_nik || '-'}</div>
                          </div>
                          <span className="bg-gray-100 border border-gray-200 text-gray-700 px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0">
                            {s.kategori_peran}
                          </span>
                        </div>
                        <div className="text-xs text-gray-700">
                          <span className="text-gray-400 block text-[11px]">Jabatan Cetak</span>
                          <span className="font-medium">{s.jabatan}</span>
                        </div>
                        <div className="flex gap-2 pt-2 border-t border-gray-100">
                          <button
                            type="button"
                            onClick={() => openModal('signatory', s)}
                            className="flex-1 bg-gray-100 hover:bg-green-50 text-gray-700 hover:text-green-700 border border-gray-200 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <span>✏️</span> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSignatory(s.id)}
                            className="flex-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <span>🗑️</span> Hapus
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm text-gray-600">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="p-3 whitespace-nowrap">Nama Lengkap</th>
                        <th className="p-3 whitespace-nowrap hidden md:table-cell">NIP / NIK</th>
                        <th className="p-3 whitespace-nowrap">Jabatan Cetak</th>
                        <th className="p-3 whitespace-nowrap">Kategori (Role)</th>
                        <th className="p-3 text-center whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {signatories.map(s => (
                        <tr key={s.id} className="border-b hover:bg-gray-50">
                          <td className="p-3 font-bold">{s.nama_lengkap}</td>
                          <td className="p-3 hidden md:table-cell">{s.nip_nik}</td>
                          <td className="p-3">{s.jabatan}</td>
                          <td className="p-3"><span className="bg-gray-200 text-gray-700 px-2 py-0.5 rounded text-xs">{s.kategori_peran}</span></td>
                          <td className="p-3 text-center space-x-4">
                            <button type="button" onClick={() => openModal('signatory', s)} className="text-gray-600 hover:text-green-600 transition-colors" title="Edit">✏️</button>
                            <button type="button" onClick={() => handleDeleteSignatory(s.id)} className="text-gray-600 hover:text-red-600 transition-colors" title="Hapus">🗑️</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: VENDORS */}
            {activeTab === 'vendors' && (
              <div>
                <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mb-4">
                  <h2 className="text-lg sm:text-xl font-bold text-gray-800">Data Bengkel / Vendor</h2>
                  <button type="button" onClick={() => openModal('vendor')} className={`${btnClass} w-full sm:w-auto text-center py-2.5 sm:py-2`}>
                    + Tambah Bengkel
                  </button>
                </div>

                {/* Mobile Card List (< md) */}
                <div className="md:hidden space-y-3">
                  {vendors.length === 0 ? (
                    <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                      Belum ada data bengkel / vendor.
                    </div>
                  ) : (
                    vendors.map(v => (
                      <div key={v.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2">
                        <div className="font-bold text-sm text-gray-900">{v.nama_bengkel}</div>
                        <div className="text-xs text-gray-600 whitespace-pre-line">{v.alamat_kontak || '-'}</div>
                        <div className="flex gap-2 pt-2 border-t border-gray-100">
                          <button
                            type="button"
                            onClick={() => openModal('vendor', v)}
                            className="flex-1 bg-gray-100 hover:bg-green-50 text-gray-700 hover:text-green-700 border border-gray-200 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <span>✏️</span> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteVendor(v.id)}
                            className="flex-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <span>🗑️</span> Hapus
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm text-gray-600">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="p-3 whitespace-nowrap">Nama Bengkel</th>
                        <th className="p-3 whitespace-nowrap">Alamat & Kontak</th>
                        <th className="p-3 text-center whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vendors.map(v => (
                        <tr key={v.id} className="border-b hover:bg-gray-50">
                          <td className="p-3 font-bold">{v.nama_bengkel}</td>
                          <td className="p-3">{v.alamat_kontak}</td>
                          <td className="p-3 text-center space-x-4">
                            <button type="button" onClick={() => openModal('vendor', v)} className="text-gray-600 hover:text-green-600 transition-colors" title="Edit">✏️</button>
                            <button type="button" onClick={() => handleDeleteVendor(v.id)} className="text-gray-600 hover:text-red-600 transition-colors" title="Hapus">🗑️</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {/* TAB: LEGALITAS */}
            {activeTab === 'legalitas' && (
              <ModulLegalitas vehicles={vehicles} setVehicles={setVehicles} signatories={signatories} />
            )}
            {/* TAB: SETTINGS */}
            {activeTab === 'settings' && isAdmin && (
              <div>
                <h2 className="text-lg sm:text-xl font-bold mb-4 text-gray-800">Pengaturan Sistem</h2>
                <SuccessAlert />
                <div className="mb-6">
                  <UserManagementPanel />
                </div>
                
                <div className="bg-gray-50 p-4 sm:p-6 rounded-xl border border-gray-200 max-w-xl">
                  <h3 className="font-semibold text-base sm:text-lg text-gray-800 mb-2">Identitas Aplikasi</h3>
                  <p className="text-xs sm:text-sm text-gray-500 mb-4">Ubah judul aplikasi dan logo resmi yang muncul pada dokumen cetak SPK maupun navbar.</p>
                  
                  {kopError && (
                    <div className="bg-red-50 border-l-4 border-red-500 p-3 mb-4 text-sm text-red-700 rounded shadow-sm">
                      <p>{kopError}</p>
                      <button type="button" onClick={() => fetchData('settings')} className="text-blue-700 underline mt-1">Coba Muat Ulang</button>
                    </div>
                  )}

                  <fieldset disabled={!kopLoaded || savingKop} className="mb-6 min-w-0 disabled:opacity-60">
                    <label className="block text-xs font-semibold mb-1 text-gray-600">Judul Aplikasi</label>
                    <input 
                      type="text" 
                      className={inputClass} 
                      value={kopSettings.APP_TITLE || ''} 
                      onChange={e => setKopSettings({...kopSettings, APP_TITLE: e.target.value})} 
                      placeholder="SPK Kendaraan UNHAS" 
                    />
                    <div className="mt-2 sm:text-right">
                      <button type="button" onClick={e => handleSaveKopSettings(e, true)} className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 sm:py-2 rounded-lg font-semibold text-sm transition-colors shadow-sm">
                        💾 Simpan Judul
                      </button>
                    </div>
                  </fieldset>

                  <hr className="my-6 border-gray-300" />
                  
                  <h4 className="font-semibold text-gray-700 border-b border-gray-300 pb-2 mb-3">Logo Institusi</h4>
                  
                  {logoError && (
                    <div className="bg-red-50 border-l-4 border-red-500 p-3 mb-4 text-sm text-red-700 rounded shadow-sm">
                      <p>{logoError}</p>
                      <button type="button" onClick={() => fetchData('settings')} className="text-blue-700 underline mt-1">Coba Muat Ulang</button>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 mb-4">
                    <div className="w-24 h-24 shrink-0 bg-white border border-gray-300 rounded-md flex items-center justify-center overflow-hidden p-2 mx-auto sm:mx-0">
                      {logoPreview ? <img src={logoPreview} alt="Logo Preview" className="max-w-full max-h-full object-contain" /> : <span className="text-xs text-gray-400">Tanpa Logo</span>}
                    </div>
                    <div className="min-w-0 max-w-full flex-1">
                      <input ref={logoInput} aria-label="Logo Institusi" type="file" accept="image/jpeg,image/png,image/gif" disabled={savingLogo} onChange={handleLogoSelection} className="block w-full text-xs sm:text-sm text-gray-500 file:mr-3 file:py-2 file:px-3.5 file:rounded-md file:border-0 file:text-xs sm:file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" />
                    </div>
                  </div>
                  <button type="button" onClick={handleSaveLogo} disabled={!logoFile || savingLogo} aria-busy={savingLogo} className={`${btnClass} w-full sm:w-auto min-w-32 py-2.5 sm:py-2 disabled:opacity-50 disabled:cursor-not-allowed`}>{savingLogo ? 'Menyimpan...' : '💾 Simpan Logo'}</button>
                </div>
                
                <div className="bg-gray-50 p-4 sm:p-6 rounded-xl border border-gray-200 mt-6 max-w-4xl">
                  <h3 className="font-semibold text-lg text-gray-800 mb-2">Teks & Tata Letak Kop Surat</h3>
                  <p className="text-sm text-gray-500 mb-4">Atur baris teks identitas institusi (kiri) dan kontak (kanan).</p>
                  
                  {kopError && (
                    <div className="bg-red-50 border-l-4 border-red-500 p-3 mb-4 text-sm text-red-700 rounded shadow-sm">
                      <p>{kopError}</p>
                    </div>
                  )}

                  <form onSubmit={handleSaveKopSettings} className="space-y-6">
                    <fieldset disabled={!kopLoaded || savingKop} className="min-w-0 space-y-6 disabled:opacity-60">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      {/* Bagian Kiri */}
                      <div className="space-y-2">
                        <h4 className="font-semibold text-gray-700 border-b border-gray-300 pb-2 mb-3">Teks Utama (Sebelah Logo)</h4>
                        <div>
                          <label className="block text-xs font-semibold mb-1 text-gray-600">Baris 1</label>
                          <input type="text" className={inputClass} value={kopSettings.KOP_KIRI_1 || ''} onChange={e => setKopSettings({...kopSettings, KOP_KIRI_1: e.target.value})} placeholder="KEMENTERIAN PENDIDIKAN TINGGI, SAINS," />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1 text-gray-600">Baris 2</label>
                          <input type="text" className={inputClass} value={kopSettings.KOP_KIRI_2 || ''} onChange={e => setKopSettings({...kopSettings, KOP_KIRI_2: e.target.value})} placeholder="DAN TEKNOLOGI" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1 text-gray-600">Baris 3</label>
                          <input type="text" className={inputClass} value={kopSettings.KOP_KIRI_3 || ''} onChange={e => setKopSettings({...kopSettings, KOP_KIRI_3: e.target.value})} placeholder="UNIVERSITAS HASANUDDIN" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1 text-gray-600">Baris 4</label>
                          <input type="text" className={inputClass} value={kopSettings.KOP_KIRI_4 || ''} onChange={e => setKopSettings({...kopSettings, KOP_KIRI_4: e.target.value})} placeholder="Cth: FAKULTAS KEDOKTERAN (opsional)" />
                        </div>
                      </div>

                      {/* Bagian Kanan */}
                      <div className="space-y-2">
                        <h4 className="font-semibold text-gray-700 border-b border-gray-300 pb-2 mb-3">Teks Alamat & Kontak (Kanan)</h4>
                        <div>
                          <label className="block text-xs font-semibold mb-1 text-gray-600">Baris 1</label>
                          <input type="text" className={inputClass} value={kopSettings.KOP_KANAN_1 || ''} onChange={e => setKopSettings({...kopSettings, KOP_KANAN_1: e.target.value})} placeholder="Jalan Perintis Kemerdekaan Km. 10" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1 text-gray-600">Baris 2</label>
                          <input type="text" className={inputClass} value={kopSettings.KOP_KANAN_2 || ''} onChange={e => setKopSettings({...kopSettings, KOP_KANAN_2: e.target.value})} placeholder="Tamalanrea, Makassar 90245" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1 text-gray-600">Baris 3</label>
                          <input type="text" className={inputClass} value={kopSettings.KOP_KANAN_3 || ''} onChange={e => setKopSettings({...kopSettings, KOP_KANAN_3: e.target.value})} placeholder="Telepon (0411) 586200" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1 text-gray-600">Baris 4</label>
                          <input type="text" className={inputClass} value={kopSettings.KOP_KANAN_4 || ''} onChange={e => setKopSettings({...kopSettings, KOP_KANAN_4: e.target.value})} placeholder="e-mail: office@unhas.ac.id" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1 text-gray-600">Baris 5</label>
                          <input type="text" className={inputClass} value={kopSettings.KOP_KANAN_5 || ''} onChange={e => setKopSettings({...kopSettings, KOP_KANAN_5: e.target.value})} placeholder="Laman: www.unhas.ac.id" />
                        </div>
                      </div>
                    </div>
                    
                    <button type="submit" className={`${btnClass} w-full sm:w-auto py-2.5 sm:py-2`}>💾 Simpan Pengaturan Kop</button>
                    </fieldset>
                  </form>
                </div>

                <div className="bg-gray-50 p-4 sm:p-6 rounded-xl border border-gray-200 mt-6 max-w-4xl mb-8">
                  <h3 className="font-semibold text-lg text-gray-800 mb-2">Pengaturan Teks Lembar Cetak (1-5)</h3>
                  <p className="text-sm text-gray-500 mb-4">Ubah teks statis pada masing-masing lembar SPK. Gunakan <code>{'{'}{'{'}tanggal_laporan{'}'}{'}'}</code> atau <code>{'{'}{'{'}tanggal_masuk_bengkel{'}'}{'}'}</code> untuk menyisipkan variabel tanggal yang dinamis.</p>

                  {lembarError && (
                    <div className="bg-red-50 border-l-4 border-red-500 p-3 mb-4 text-sm text-red-700 rounded shadow-sm">
                      <p>{lembarError}</p>
                    </div>
                  )}

                  <form onSubmit={handleSaveLembarSettings} className="space-y-6">
                    <fieldset disabled={!lembarLoaded || savingLembar} className="min-w-0 space-y-6 disabled:opacity-60">
                      
                      {/* LEMBAR 1 */}
                      <div className="p-4 border border-gray-300 rounded bg-white shadow-sm">
                        <h4 className="font-bold text-gray-800 mb-3 text-lg border-b pb-2">Lembar 1</h4>
                        <div className="space-y-3">
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Teks Pengantar</label>
                            <textarea className={inputClass} rows="2" value={lembarSettings.LEMBAR1_PENGANTAR || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR1_PENGANTAR: e.target.value})}></textarea>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Teks Dugaan Kerusakan</label>
                            <textarea className={inputClass} rows="2" value={lembarSettings.LEMBAR1_DUGAAN || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR1_DUGAAN: e.target.value})}></textarea>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Teks Penutup</label>
                            <textarea className={inputClass} rows="2" value={lembarSettings.LEMBAR1_PENUTUP || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR1_PENUTUP: e.target.value})}></textarea>
                          </div>
                        </div>
                      </div>

                      {/* LEMBAR 2 */}
                      <div className="p-4 border border-gray-300 rounded bg-white shadow-sm">
                        <h4 className="font-bold text-gray-800 mb-3 text-lg border-b pb-2">Lembar 2</h4>
                        <div className="space-y-3">
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Judul Lembar</label>
                            <input type="text" className={inputClass} value={lembarSettings.LEMBAR2_JUDUL || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR2_JUDUL: e.target.value})} />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Teks Pengantar (Gunakan {'{'}{'{'}tanggal_laporan{'}'}{'}'})</label>
                            <textarea className={inputClass} rows="3" value={lembarSettings.LEMBAR2_PENGANTAR || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR2_PENGANTAR: e.target.value})}></textarea>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Teks Penutup</label>
                            <textarea className={inputClass} rows="2" value={lembarSettings.LEMBAR2_PENUTUP || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR2_PENUTUP: e.target.value})}></textarea>
                          </div>
                        </div>
                      </div>

                      {/* LEMBAR 3 */}
                      <div className="p-4 border border-gray-300 rounded bg-white shadow-sm">
                        <h4 className="font-bold text-gray-800 mb-3 text-lg border-b pb-2">Lembar 3</h4>
                        <div className="space-y-3">
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Judul Lembar</label>
                            <input type="text" className={inputClass} value={lembarSettings.LEMBAR3_JUDUL || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR3_JUDUL: e.target.value})} />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Teks Penutup</label>
                            <textarea className={inputClass} rows="2" value={lembarSettings.LEMBAR3_PENUTUP || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR3_PENUTUP: e.target.value})}></textarea>
                          </div>
                        </div>
                      </div>

                      {/* LEMBAR 4 */}
                      <div className="p-4 border border-gray-300 rounded bg-white shadow-sm">
                        <h4 className="font-bold text-gray-800 mb-3 text-lg border-b pb-2">Lembar 4</h4>
                        <div className="space-y-3">
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Judul Lembar</label>
                            <input type="text" className={inputClass} value={lembarSettings.LEMBAR4_JUDUL || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR4_JUDUL: e.target.value})} />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Teks Pengantar</label>
                            <textarea className={inputClass} rows="2" value={lembarSettings.LEMBAR4_PENGANTAR || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR4_PENGANTAR: e.target.value})}></textarea>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Teks Pekerjaan</label>
                            <textarea className={inputClass} rows="2" value={lembarSettings.LEMBAR4_PEKERJAAN || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR4_PEKERJAAN: e.target.value})}></textarea>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Teks Penutup</label>
                            <textarea className={inputClass} rows="2" value={lembarSettings.LEMBAR4_PENUTUP || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR4_PENUTUP: e.target.value})}></textarea>
                          </div>
                        </div>
                      </div>

                      {/* LEMBAR 5 */}
                      <div className="p-4 border border-gray-300 rounded bg-white shadow-sm">
                        <h4 className="font-bold text-gray-800 mb-3 text-lg border-b pb-2">Lembar 5</h4>
                        <div className="space-y-3">
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Judul Lembar</label>
                            <input type="text" className={inputClass} value={lembarSettings.LEMBAR5_JUDUL || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR5_JUDUL: e.target.value})} />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1 text-gray-600">Teks Pengantar (Gunakan {'{'}{'{'}tanggal_masuk_bengkel{'}'}{'}'} dan {'{'}{'{'}tanggal_masuk_terbilang{'}'}{'}'})</label>
                            <textarea className={inputClass} rows="3" value={lembarSettings.LEMBAR5_PENGANTAR || ''} onChange={e => setLembarSettings({...lembarSettings, LEMBAR5_PENGANTAR: e.target.value})}></textarea>
                          </div>
                        </div>
                      </div>

                      <button type="submit" className={`${btnClass} w-full sm:w-auto py-2.5 sm:py-2`}>💾 Simpan Pengaturan Teks Lembar</button>
                    </fieldset>
                  </form>
                </div>
              </div>
            )}

            {/* TAB: AUDIT LOGS */}
            {activeTab === 'audit' && isAdmin && (
              <AuditLogPanel />
            )}
          </>
        )}
      </div>

      {/* Modal Transisi Status SPK */}
      {transitionState.spk && (
        <SpkTransitionModal
          spk={transitionState.spk}
          targetStatus={transitionState.targetStatus}
          adminFullMode={Boolean(transitionState.adminFullMode)}
          vendors={vendors}
          onClose={() => setTransitionState({ spk: null, targetStatus: null, adminFullMode: false })}
          onSuccess={(updatedSpk) => {
            setSpks((prev) => prev.map((item) => (item.id === updatedSpk.id ? updatedSpk : item)));
            setTransitionState({ spk: null, targetStatus: null, adminFullMode: false });
            setSuccessMsg(`Status SPK berhasil diubah menjadi ${updatedSpk.status}.`);
            setTimeout(() => setSuccessMsg(''), 5000);
          }}
        />
      )}

      {/* Modal Kelola Status SPK Massal */}
      {showBulkStatusModal && (
        <BulkStatusModal
          selectedSpks={spks.filter((item) => selectedSpkIds.includes(item.id))}
          vendors={vendors}
          onClose={() => setShowBulkStatusModal(false)}
          onSuccess={(result) => {
            const updatedList = Array.isArray(result?.updatedSpks) ? result.updatedSpks : [];
            const updatedMap = new Map(updatedList.map((item) => [item.id, item]));
            setSpks((prev) => prev.map((item) => (updatedMap.has(item.id) ? updatedMap.get(item.id) : item)));
            setSelectedSpkIds([]);
            setShowBulkStatusModal(false);
            setSuccessMsg(result?.message || `${updatedList.length} SPK berhasil diperbarui secara massal.`);
            setTimeout(() => setSuccessMsg(''), 6000);
          }}
        />
      )}

      {/* Modal Penyesuaian & Monitoring Tabel Pekerjaan (Lembar 5) */}
      {pekerjaanModalState.spk && (
        <TabelPekerjaanModal
          spk={pekerjaanModalState.spk}
          initialTab={pekerjaanModalState.tab}
          onClose={() => setPekerjaanModalState({ spk: null, tab: 'editor' })}
          onSaved={(updatedSpk) => {
            setSpks((prev) => prev.map((item) => (item.id === updatedSpk.id ? updatedSpk : item)));
            setPekerjaanModalState((prev) => ({ ...prev, spk: updatedSpk }));
            setSuccessMsg(`Tabel Pekerjaan (Lembar 5) untuk ${updatedSpk.nomorSPK || 'SPK'} berhasil diperbarui.`);
            setTimeout(() => setSuccessMsg(''), 5000);
          }}
        />
      )}

      {/* Modal Catatan Kendala & Estimasi Bengkel */}
      {vendorNoteSpk && (
        <VendorNoteModal
          spk={vendorNoteSpk}
          onClose={() => setVendorNoteSpk(null)}
          onNoteAdded={() => {
            setSuccessMsg('Catatan kendala / estimasi bengkel berhasil disimpan.');
            setTimeout(() => setSuccessMsg(''), 5000);
          }}
        />
      )}

      {/* Modal Hapus SPK */}
      {spkToDelete && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-5 sm:p-6 rounded-xl w-full max-w-md shadow-xl text-center max-h-[90vh] overflow-y-auto">
            <div className="text-red-500 text-5xl mb-4">⚠️</div>
            <h3 className="text-lg font-bold mb-2">Konfirmasi Hapus</h3>
            <p className="text-gray-600 text-sm mb-6">
              Apakah Anda yakin ingin menghapus SPK Nomor <span className="font-bold">{spkToDelete.nomorSPK}</span>?<br/>
              Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex flex-col-reverse sm:flex-row justify-center gap-2.5 sm:gap-3">
              <button type="button" onClick={() => setSpkToDelete(null)} className="w-full sm:w-auto px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 font-semibold rounded-lg transition-colors">Batal</button>
              <button type="button" onClick={handleDeleteSPK} className="w-full sm:w-auto px-5 py-2.5 text-white bg-red-600 hover:bg-red-700 font-semibold rounded-lg transition-colors shadow">Ya, Hapus</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Vehicle (Fase 2: Redesain UI Form Tambah/Edit Kendaraan 2 Kolom Grid) */}
      {showVehicleModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 md:p-8 rounded-xl w-full max-w-4xl shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-5 pb-3 border-b">
              <div>
                <h3 className="text-xl font-bold text-gray-800">
                  {editData ? 'Edit Kendaraan' : 'Tambah Kendaraan Baru'}
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  Kelola data operasional dan legalitas STNK kendaraan dinas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowVehicleModal(false)}
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
                title="Tutup Modal"
              >
                ✕
              </button>
            </div>

            <ErrorAlert />

            <form className="grid grid-cols-1 md:grid-cols-2 gap-6" onSubmit={handleSaveVehicle}>
              {/* Kolom Kiri: Identitas Operasional */}
              <div className="space-y-4 md:border-r md:pr-6">
                <h3 className="font-semibold text-gray-700 border-b pb-2 flex items-center gap-2">
                  <span>🚗</span> Informasi Operasional
                </h3>
                <div>
                  <label className="block text-xs font-semibold mb-1 text-gray-600">
                    Nomor Polisi <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    className={`${inputClass} mb-0 uppercase`}
                    value={vehicleForm.nomor_polisi}
                    onChange={e => setVehicleForm({...vehicleForm, nomor_polisi: e.target.value.toUpperCase()})}
                    placeholder="DD 1234 XX"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">Format plat resmi (contoh: DD 1234 XX)</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-gray-600">
                    Merek / Type <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    className={`${inputClass} mb-0`}
                    value={vehicleForm.merek_type}
                    onChange={e => setVehicleForm({...vehicleForm, merek_type: e.target.value})}
                    placeholder="Toyota Innova Reborn"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-gray-600">
                    Jenis Kendaraan <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    className={`${inputClass} mb-0`}
                    value={vehicleForm.jenis_kendaraan}
                    onChange={e => setVehicleForm({...vehicleForm, jenis_kendaraan: e.target.value})}
                    placeholder="Minibus / Sedan / SUV / Pick Up"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-gray-600">
                    Pengguna / Nama Sopir
                  </label>
                  <input
                    type="text"
                    className={`${inputClass} mb-0`}
                    value={vehicleForm.nama_sopir || ''}
                    onChange={e => setVehicleForm({...vehicleForm, nama_sopir: e.target.value})}
                    placeholder="Nama Lengkap Pengguna / Sopir Dinas"
                  />
                </div>
              </div>

              {/* Kolom Kanan: Identitas Sesuai STNK */}
              <div className="space-y-4 md:pl-2">
                <h3 className="font-semibold text-gray-700 border-b pb-2 flex items-center gap-2">
                  <span>📄</span> Identitas Legal (STNK)
                </h3>
                <div>
                  <label className="block text-xs font-semibold mb-1 text-gray-600">
                    Model
                  </label>
                  <input
                    type="text"
                    className={`${inputClass} mb-0`}
                    value={vehicleForm.model || ''}
                    onChange={e => setVehicleForm({...vehicleForm, model: e.target.value})}
                    placeholder="Misal: Minibus"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-gray-600">
                    Warna
                  </label>
                  <input
                    type="text"
                    className={`${inputClass} mb-0`}
                    value={vehicleForm.warna || ''}
                    onChange={e => setVehicleForm({...vehicleForm, warna: e.target.value})}
                    placeholder="Misal: Hitam Metalik"
                  />
                </div>

                {/* Tambahkan suffix 'cc' menggunakan absolute positioning Tailwind */}
                <div className="relative">
                  <label className="block text-xs font-semibold mb-1 text-gray-600">
                    Isi Silinder
                  </label>
                  <input
                    type="number"
                    min="0"
                    className={`${inputClass} mb-0 pr-10`}
                    value={vehicleForm.isi_silinder !== undefined && vehicleForm.isi_silinder !== null ? vehicleForm.isi_silinder : ''}
                    onChange={e => setVehicleForm({...vehicleForm, isi_silinder: e.target.value})}
                    placeholder="1500"
                  />
                  <span className="absolute right-3 top-8 text-gray-500 text-sm font-medium">cc</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-gray-600">
                    Jumlah Roda (SAMSAT)
                  </label>
                  <select
                    className={`${inputClass} mb-0`}
                    value={vehicleForm.jumlah_roda !== undefined && vehicleForm.jumlah_roda !== null ? vehicleForm.jumlah_roda : 4}
                    onChange={e => setVehicleForm({...vehicleForm, jumlah_roda: parseInt(e.target.value, 10)})}
                  >
                    <option value={4}>Roda 4 (Mobil Penumpang / Minibus / Sedan / Pick Up)</option>
                    <option value={2}>Roda 2 (Sepeda Motor)</option>
                    <option value={6}>Roda 6 (Bus Kampus / Truk Operasional)</option>
                    <option value={3}>Roda 3 (Motor Roda Tiga / Viar)</option>
                    <option value={10}>Roda 10 (Truk Tronton / Alat Berat)</option>
                  </select>
                  <p className="text-[11px] text-gray-400 mt-1">Konfigurasi roda untuk dokumen resmi SAMSAT</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-gray-600">
                    Nomor Rangka
                  </label>
                  <input
                    type="text"
                    className={`${inputClass} mb-0 uppercase tracking-wide font-mono`}
                    value={vehicleForm.no_rangka || ''}
                    onChange={e => setVehicleForm({...vehicleForm, no_rangka: e.target.value.toUpperCase()})}
                    placeholder="MHKW1234..."
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-gray-600">
                    Nomor Mesin
                  </label>
                  <input
                    type="text"
                    className={`${inputClass} mb-0 uppercase tracking-wide font-mono`}
                    value={vehicleForm.no_mesin || ''}
                    onChange={e => setVehicleForm({...vehicleForm, no_mesin: e.target.value.toUpperCase()})}
                    placeholder="1TR1234..."
                  />
                </div>
              </div>

              {/* Tombol Aksi membentang penuh di bawah */}
              <div className="col-span-1 md:col-span-2 flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 mt-4 pt-4 border-t">
                <button
                  type="button"
                  onClick={() => setShowVehicleModal(false)}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-gray-600 bg-gray-100 sm:bg-transparent hover:bg-gray-100 rounded-lg text-sm font-medium transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className={`${btnClass} w-full sm:w-auto px-5 py-2.5 sm:py-2 text-sm font-medium`}
                >
                  Simpan Kendaraan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Side Drawer Detail Kendaraan & STNK (Fase 3: Tampilan Detail) */}
      {showDetailDrawer && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-xs z-40 transition-opacity"
          onClick={() => setShowDetailDrawer(false)}
        />
      )}
      <aside
        className={`fixed top-0 right-0 z-50 h-full w-full sm:w-96 md:w-[440px] bg-white shadow-2xl border-l border-gray-200 transform transition-transform duration-300 ease-in-out flex flex-col ${
          showDetailDrawer && selectedVehicleDetail ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {selectedVehicleDetail && (
          <>
            {/* Drawer Header */}
            <div className="p-5 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  Detail Legalitas & STNK
                </span>
                <h3 className="text-lg font-bold text-gray-800 mt-1 flex items-center gap-2">
                  <span>🚗</span> {selectedVehicleDetail.nomor_polisi}
                </h3>
              </div>
              <button
                onClick={() => setShowDetailDrawer(false)}
                className="text-gray-400 hover:text-gray-600 p-2 rounded-lg hover:bg-gray-200 transition-colors"
                title="Tutup Detail"
              >
                ✕
              </button>
            </div>

            {/* Drawer Content */}
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {/* Card Status Legalitas */}
              <div className="bg-white border rounded-xl p-4 shadow-xs">
                <div className="flex items-center justify-between pb-3 border-b mb-3">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Status Pajak & Legalitas</span>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                    selectedVehicleDetail.status_legalitas === 'AKTIF' ? 'bg-green-100 text-green-700 border border-green-200' :
                    selectedVehicleDetail.status_legalitas === 'WARNING' ? 'bg-yellow-100 text-yellow-700 border border-yellow-200' :
                    'bg-red-100 text-red-700 border border-red-200'
                  }`}>
                    {selectedVehicleDetail.status_legalitas === 'WARNING' ? 'Pajak < 30 Hari' : (selectedVehicleDetail.status_legalitas || 'AKTIF')}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-gray-400 block">Jatuh Tempo Pajak (1 Thn)</span>
                    <span className="font-semibold text-gray-700">
                      {selectedVehicleDetail.tgl_jatuh_tempo_pajak || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-400 block">Jatuh Tempo STNK (5 Thn)</span>
                    <span className="font-semibold text-gray-700">
                      {selectedVehicleDetail.tgl_jatuh_tempo_stnk || '-'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card Data Operasional */}
              <div className="bg-white border rounded-xl p-4 shadow-xs">
                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 pb-2 border-b flex items-center gap-1.5">
                  <span>📋</span> Data Operasional
                </h4>
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500 text-xs">Nomor Polisi:</span>
                    <span className="font-bold text-gray-800">{selectedVehicleDetail.nomor_polisi}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500 text-xs">Merek / Type:</span>
                    <span className="font-medium text-gray-800">{selectedVehicleDetail.merek_type}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500 text-xs">Jenis Kendaraan:</span>
                    <span className="font-medium text-gray-800">{selectedVehicleDetail.jenis_kendaraan}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500 text-xs">Pengguna / Sopir:</span>
                    <span className="font-medium text-gray-800">{selectedVehicleDetail.nama_sopir || '-'}</span>
                  </div>
                </div>
              </div>

              {/* Card Spesifikasi Legal STNK */}
              <div className="bg-white border rounded-xl p-4 shadow-xs">
                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 pb-2 border-b flex items-center gap-1.5">
                  <span>📄</span> Identitas Legal (STNK)
                </h4>
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500 text-xs">Model:</span>
                    <span className="font-medium text-gray-800">{selectedVehicleDetail.model || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500 text-xs">Warna:</span>
                    <span className="font-medium text-gray-800">{selectedVehicleDetail.warna || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500 text-xs">Isi Silinder:</span>
                    <span className="font-medium text-gray-800">
                      {selectedVehicleDetail.isi_silinder != null ? `${selectedVehicleDetail.isi_silinder} cc` : '-'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500 text-xs">Jumlah Roda:</span>
                    <span className="font-medium text-gray-800">
                      {selectedVehicleDetail.jumlah_roda === 2 ? 'Roda 2 (dua)' :
                       selectedVehicleDetail.jumlah_roda === 6 ? 'Roda 6 (enam)' :
                       selectedVehicleDetail.jumlah_roda === 3 ? 'Roda 3 (tiga)' :
                       selectedVehicleDetail.jumlah_roda === 10 ? 'Roda 10 (sepuluh)' :
                       selectedVehicleDetail.jumlah_roda ? `Roda ${selectedVehicleDetail.jumlah_roda} (${selectedVehicleDetail.jumlah_roda === 4 ? 'empat' : selectedVehicleDetail.jumlah_roda})` :
                       ((selectedVehicleDetail.jenis_kendaraan && selectedVehicleDetail.jenis_kendaraan.toLowerCase().includes('motor')) ? 'Roda 2 (dua)' :
                        (selectedVehicleDetail.jenis_kendaraan && (selectedVehicleDetail.jenis_kendaraan.toLowerCase().includes('bus') || selectedVehicleDetail.jenis_kendaraan.toLowerCase().includes('truk'))) ? 'Roda 6 (enam)' :
                        'Roda 4 (empat)')}
                    </span>
                  </div>
                  <div className="pt-2 border-t">
                    <span className="text-gray-500 text-xs block mb-1">Nomor Rangka:</span>
                    <span className="font-mono font-semibold text-gray-800 bg-gray-50 px-2 py-1 rounded border block text-xs tracking-wider break-all">
                      {selectedVehicleDetail.no_rangka || '-'}
                    </span>
                  </div>
                  <div className="pt-2">
                    <span className="text-gray-500 text-xs block mb-1">Nomor Mesin:</span>
                    <span className="font-mono font-semibold text-gray-800 bg-gray-50 px-2 py-1 rounded border block text-xs tracking-wider break-all">
                      {selectedVehicleDetail.no_mesin || '-'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-gray-200 bg-gray-50 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  if (!selectedVehicleDetail.no_rangka || !selectedVehicleDetail.no_mesin || !selectedVehicleDetail.warna || !selectedVehicleDetail.isi_silinder) {
                    setErrorMsg("Gagal mencetak! Lengkapi data spesifikasi STNK (No. Rangka, Mesin, Warna, cc) melalui tombol Edit terlebih dahulu.");
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    return;
                  }
                  setErrorMsg('');
                  setVehicleForCetakSurat(selectedVehicleDetail);
                  setShowCetakSuratModal(true);
                }}
                className="w-full bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white py-2.5 px-4 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 shadow-xs"
              >
                <span>📄</span> Cetak Surat SAMSAT
              </button>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowDetailDrawer(false);
                    openModal('vehicle', selectedVehicleDetail);
                  }}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2 px-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <span>✏️</span> Edit Kendaraan
                </button>
                <button
                  type="button"
                  onClick={() => setShowDetailDrawer(false)}
                  className="px-4 py-2 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 rounded-lg text-sm font-medium transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          </>
        )}
      </aside>

      {/* Modal Signatory */}
      {showSignatoryModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-5 sm:p-6 rounded-xl w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold mb-4">{editData ? 'Edit Pejabat' : 'Tambah Pejabat Baru'}</h3>
            <ErrorAlert />
            <form onSubmit={handleSaveSignatory}>
              <label className="block text-xs font-semibold mb-1 text-gray-600">Nama Lengkap (beserta gelar)</label>
              <input type="text" required className={inputClass} value={signatoryForm.nama_lengkap} onChange={e => setSignatoryForm({...signatoryForm, nama_lengkap: e.target.value})} />
              <label className="block text-xs font-semibold mb-1 text-gray-600">NIP / NIK</label>
              <input type="text" required className={inputClass} value={signatoryForm.nip_nik} onChange={e => setSignatoryForm({...signatoryForm, nip_nik: e.target.value})} />
              <label className="block text-xs font-semibold mb-1 text-gray-600">Jabatan Cetak</label>
              <input type="text" required className={inputClass} value={signatoryForm.jabatan} onChange={e => setSignatoryForm({...signatoryForm, jabatan: e.target.value})} />
              <label className="block text-xs font-semibold mb-1 text-gray-600">Kategori Peran (Role)</label>
              <select required className={inputClass} value={signatoryForm.kategori_peran} onChange={e => setSignatoryForm({...signatoryForm, kategori_peran: e.target.value})}>
                <option value="DIREKTUR">Direktur (Penandatangan Lembar 4)</option>
                <option value="KASUBDIT">Kepala Subdit (Lembar 4 & 5)</option>
                <option value="KASI_TU">Kepala Seksi TU (Lembar 2)</option>
                <option value="TEKNISI">Teknisi Otomotif (Lembar 3 & 5)</option>
              </select>
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 mt-4">
                <button type="button" onClick={() => setShowSignatoryModal(false)} className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-gray-600 bg-gray-100 sm:bg-transparent hover:bg-gray-100 rounded-lg font-medium text-sm">Batal</button>
                <button type="submit" className={`${btnClass} w-full sm:w-auto py-2.5 sm:py-2`}>Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Vendor */}
      {showVendorModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-5 sm:p-6 rounded-xl w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold mb-4">{editData ? 'Edit Bengkel' : 'Tambah Bengkel Baru'}</h3>
            <ErrorAlert />
            <form onSubmit={handleSaveVendor}>
              <label className="block text-xs font-semibold mb-1 text-gray-600">Nama Bengkel / Vendor</label>
              <input type="text" required className={inputClass} value={vendorForm.nama_bengkel} onChange={e => setVendorForm({...vendorForm, nama_bengkel: e.target.value})} />
              <label className="block text-xs font-semibold mb-1 text-gray-600">Alamat & Kontak</label>
              <textarea required className={inputClass} rows="3" value={vendorForm.alamat_kontak} onChange={e => setVendorForm({...vendorForm, alamat_kontak: e.target.value})}></textarea>
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 mt-4">
                <button type="button" onClick={() => setShowVendorModal(false)} className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-gray-600 bg-gray-100 sm:bg-transparent hover:bg-gray-100 rounded-lg font-medium text-sm">Batal</button>
                <button type="submit" className={`${btnClass} w-full sm:w-auto py-2.5 sm:py-2`}>Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Cetak Surat Rekomendasi & Kuasa SAMSAT */}
      <ModalCetakSuratSamsat
        isOpen={showCetakSuratModal}
        onClose={() => {
          setShowCetakSuratModal(false);
          setVehicleForCetakSurat(null);
        }}
        vehicle={vehicleForCetakSurat}
        signatories={signatories}
      />

    </div>
  );
};

export default MasterDashboard;
