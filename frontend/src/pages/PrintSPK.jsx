import { useState, useEffect, useRef } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { fetchLogo, fetchKop, resolveLogoUrl, fetchLembar } from '../settings';
import { useAuth } from '../context/AuthContext';
import TabelPekerjaanModal from '../components/TabelPekerjaanModal';
import { formatSpkStatus } from '../constants/spkStatuses';
import {
  computeLeadTimeDays,
  exportSpkItemsToCsv,
  formatDateShortId,
  formatLeadTimeLabel
} from '../utils/tabelPekerjaan';

const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.PROD ? '' : 'http://localhost:5000');
const API = import.meta.env.VITE_API_URL || `${API_BASE}/api/v1`;

// ─── Utilitas Tanggal ───
const HARI_ID = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
const BULAN_ID = ['','Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

const ANGKA_TERBILANG = (n) => {
  const satuan = ['','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan',
    'sepuluh','sebelas','dua belas','tiga belas','empat belas','lima belas','enam belas',
    'tujuh belas','delapan belas','sembilan belas'];
  if (n < 20) return satuan[n];
  if (n < 100) return satuan[Math.floor(n/10)*10 - (Math.floor(n/10)*10 - Math.floor(n/10))] + (n%10 ? ' ' + satuan[n%10] : '');
  return '';
};

const PULUHAN = ['','','dua puluh','tiga puluh'];
const formatTanggalTerbilang = (dateString) => {
  if (!dateString) return '—';
  const d = new Date(dateString + 'T00:00:00');
  const tgl = d.getDate();
  const bln = BULAN_ID[d.getMonth() + 1];
  const thn = d.getFullYear(); // 2026

  let tglTerbilang = '';
  if (tgl === 1) tglTerbilang = 'satu';
  else if (tgl < 20) tglTerbilang = ANGKA_TERBILANG(tgl);
  else if (tgl < 30) tglTerbilang = (tgl === 20 ? 'dua puluh' : `dua puluh ${ANGKA_TERBILANG(tgl % 10)}`);
  else tglTerbilang = tgl === 30 ? 'tiga puluh' : 'tiga puluh satu';

  const ribuan = Math.floor(thn / 1000);
  const sisa = thn % 1000;
  const ratusan = Math.floor(sisa / 100);
  const puluhan = sisa % 100;
  let thnTerbilang = '';
  if (ribuan) thnTerbilang += `${ANGKA_TERBILANG(ribuan)} ribu`;
  if (ratusan) thnTerbilang += ` ${ANGKA_TERBILANG(ratusan)} ratus`;
  if (puluhan >= 20) thnTerbilang += ` ${PULUHAN[Math.floor(puluhan/10)]}${puluhan%10 ? ' '+ANGKA_TERBILANG(puluhan%10) : ''}`;
  else if (puluhan > 0) thnTerbilang += ` ${ANGKA_TERBILANG(puluhan)}`;

  return `hari ${HARI_ID[d.getDay()]} tanggal ${tglTerbilang} bulan ${bln} tahun ${thnTerbilang.trim()}`;
};

const AUTOMOTIVE_ACRONYMS = new Set([
  'BYD', 'SUV', 'MPV', 'EV', 'PHEV', 'HEV', 'BEV', 'AT', 'MT', 'A/T', 'M/T', 'CVT', 'DCT',
  'ABS', 'EBD', 'LED', 'GPS', 'AC', 'USB', 'TDI', 'CRDI', 'DOHC', 'SOHC', 'VVT-I',
  'VVTI', '4X2', '4X4', '2WD', '4WD', 'AWD', 'FWD', 'RWD', 'MB', 'STNK', 'BPKB', 'BMN', 'UNHAS'
]);

const capitalizeEachWord = (str) => {
  if (!str) return '';
  return String(str)
    .trim()
    .replace(/\bMB\.?\s*PENUMPANG\b/gi, 'Mobil Penumpang')
    .replace(/\bMB\.?\s*BARANG\b/gi, 'Mobil Barang')
    .split(/(\s+)/)
    .map((token) => {
      if (!token || /^\s+$/.test(token)) return token;
      const bareUpper = token.replace(/^[([{"']+|[)\]}"'.,;:]+$/g, '').toUpperCase();
      if (AUTOMOTIVE_ACRONYMS.has(bareUpper)) {
        return token.toUpperCase();
      }
      if (/[0-9]/.test(bareUpper) || /^[A-Z]{1,3}[/-][A-Z0-9]{1,4}$/.test(bareUpper)) {
        return token.toUpperCase();
      }
      return token.toLowerCase().replace(/(^|[/(-])([a-z])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);
    })
    .join('');
};

const formatDate = (dateString) => {
  if (!dateString) return '—';
  const d = new Date(dateString + 'T00:00:00');
  return `${d.getDate()} ${BULAN_ID[d.getMonth()+1]} ${d.getFullYear()}`;
};

const formatHariTanggal = (dateString) => {
  if (!dateString) return '—';
  const d = new Date(dateString + 'T00:00:00');
  return `${HARI_ID[d.getDay()]}, ${d.getDate()} ${BULAN_ID[d.getMonth()+1]} ${d.getFullYear()}`;
};

const KopSurat = ({ logoUrl, settings }) => {
  const s = settings || {};
  
  return (
    <div className="flex justify-between items-start mb-6 font-serif text-black">
      <div className="flex items-center gap-4">
        <div className="w-[90px] shrink-0">
          {logoUrl && <img src={logoUrl} alt="Logo" className="w-full h-auto object-contain" />}
        </div>
        <div className="flex flex-col text-left shrink-0">
          {s.KOP_KIRI_1 && <span className="text-[14px] tracking-wide leading-snug">{s.KOP_KIRI_1}</span>}
          {s.KOP_KIRI_2 && <span className="text-[14px] tracking-wide leading-snug">{s.KOP_KIRI_2}</span>}
          {s.KOP_KIRI_3 && <span className="text-[18px] font-bold tracking-widest leading-snug mt-0.5">{s.KOP_KIRI_3}</span>}
          {s.KOP_KIRI_4 && <span className="text-[16px] font-bold tracking-widest leading-snug">{s.KOP_KIRI_4}</span>}
        </div>
      </div>
      <div className="flex flex-col text-right text-[10px] leading-tight shrink-0 mt-2">
        {s.KOP_KANAN_1 && <span>{s.KOP_KANAN_1}</span>}
        {s.KOP_KANAN_2 && <span>{s.KOP_KANAN_2}</span>}
        {s.KOP_KANAN_3 && <span>{s.KOP_KANAN_3}</span>}
        {s.KOP_KANAN_4 && <span>{s.KOP_KANAN_4}</span>}
        {s.KOP_KANAN_5 && <span>{s.KOP_KANAN_5}</span>}
      </div>
    </div>
  );
};

const TTD = ({ label, nama, nipNik, isNIK = false }) => (
  <div className="text-center" style={{ width: '180px' }}>
    <p className="text-xs whitespace-pre-wrap">{label}</p>
    <div style={{ height: '60px' }}></div>
    <p className={`${nama && nama.startsWith('(') ? 'text-xs font-normal' : 'font-bold text-xs'}`}>{nama || '___________________'}</p>
    {nipNik && <p className="text-xs">{isNIK ? 'NIK' : 'NIP'}. {nipNik}</p>}
  </div>
);

const A4_WIDTH_PX = 794;

const SHEET_DEFS = [
  { id: 1, num: '01', title: 'Laporan kerusakan', subtitle: 'Laporan kendaraan dinas' },
  { id: 2, num: '02', title: 'Surat pengantar', subtitle: 'Pengantar pemeriksaan' },
  { id: 3, num: '03', title: 'Pemeriksaan fisik', subtitle: 'Bukti pengecekan kendaraan' },
  { id: 4, num: '04', title: 'Permintaan perbaikan', subtitle: 'Permintaan ke bengkel' },
  { id: 5, num: '05', title: 'Tanda terima', subtitle: 'Serah terima pekerjaan' }
];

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

const IconGrid = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <rect x="3" y="3" width="5.5" height="5.5" rx="1.2" />
    <rect x="11.5" y="3" width="5.5" height="5.5" rx="1.2" />
    <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.2" />
    <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.2" />
  </svg>
);

const IconLogout = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

const IconArrowLeft = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M15.5 10H4.5" />
    <path d="m9.25 5.25-4.75 4.75 4.75 4.75" />
  </svg>
);

const IconChevronRight = ({ rotated = false }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`w-4 h-4 shrink-0 transition-transform ${rotated ? 'rotate-90' : ''}`} aria-hidden="true">
    <path d="m7.75 5.5 4.5 4.5-4.5 4.5" />
  </svg>
);

const IconEdit = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M10.5 16.5h6.75" />
    <path d="M13.85 3.65a1.85 1.85 0 1 1 2.6 2.6L6.75 16l-3.5.85.85-3.5 9.75-9.7Z" />
  </svg>
);

const IconHistory = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M3.5 10a6.5 6.5 0 1 0 1.9-4.6L3.5 7.25" />
    <path d="M3.5 3.75v3.5h3.5" />
    <path d="M10 6.75V10l2.25 1.4" />
  </svg>
);

const IconDoc = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M5.75 2.75h5.5L15.25 6.75v10a1.5 1.5 0 0 1-1.5 1.5h-8a1.5 1.5 0 0 1-1.5-1.5v-12.5a1.5 1.5 0 0 1 1.5-1.5Z" />
    <path d="M11 2.75v4.25h4.25M7.5 10.5h5M7.5 13.5h3.5" />
  </svg>
);

const IconTable = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <rect x="2.75" y="4" width="14.5" height="12" rx="1.75" />
    <path d="M2.75 8.5h14.5M7.75 8.5V16M12.5 8.5V16" />
  </svg>
);

const IconPrinter = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M5.5 7V3.25h9V7" />
    <rect x="3" y="7" width="14" height="6.5" rx="1.75" />
    <path d="M5.5 11.75h9v5h-9z" fill="white" />
  </svg>
);

const IconDownload = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M10 3.75v9.5" />
    <path d="m6.5 9.75 3.5 3.5 3.5-3.5" />
    <path d="M3.5 13.75v1.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-1.5" />
  </svg>
);

const IconCheckTiny = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="m3.5 8.25 3 3 6-6.5" />
  </svg>
);

const PrintSPK = ({ onReady, appTitle = 'Sistem Informasi Manajemen Aset Kendaraan Dinas Unhas', headerLogoUrl = null }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [spk, setSpk] = useState(null);
  const [pejabat, setPejabat] = useState([]);
  const [logoUrl, setLogoUrl] = useState(null);
  const [failedHeaderLogo, setFailedHeaderLogo] = useState(null);
  const [kopSettings, setKopSettings] = useState(null);
  const [lembarSettings, setLembarSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [pekerjaanModalTab, setPekerjaanModalTab] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingRincianPdf, setDownloadingRincianPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [activeSheet, setActiveSheet] = useState(1);
  const [mobileSheetMenuOpen, setMobileSheetMenuOpen] = useState(false);
  const [zoomMode, setZoomMode] = useState('fit');
  const [fitScale, setFitScale] = useState(1);
  const [contentHeight, setContentHeight] = useState(0);

  const previewProbeRef = useRef(null);
  const printContentRef = useRef(null);

  const isAutoDownload = new URLSearchParams(location.search).get('autoDownload') === 'true';
  const isHeadless = new URLSearchParams(location.search).get('headless') === 'true';

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  useEffect(() => {
    const controller = new AbortController();
    const fetchAll = async () => {
      setLoading(true);
      setLoadError('');
      const options = { signal: controller.signal };
      const results = await Promise.allSettled([
        axios.get(`${API}/spk/${id}`, options),
        axios.get(`${API}/signatories`, options),
        fetchLogo(options),
        fetchKop(options),
        fetchLembar(options)
      ]);
      if (controller.signal.aborted) return;
      const [spkResult, sdm, logo, kop, lembar] = results;
      if (spkResult.status === 'fulfilled') setSpk(spkResult.value.data);
      if (sdm.status === 'fulfilled') setPejabat(sdm.value.data);
      if (logo.status === 'fulfilled') setLogoUrl(resolveLogoUrl(logo.value.logo_url));
      if (kop.status === 'fulfilled') setKopSettings(kop.value);
      if (lembar.status === 'fulfilled') setLembarSettings(lembar.value);
      const failed = [];
      if (spkResult.status === 'rejected') {
        const errStatus = spkResult.reason?.response?.status;
        if (errStatus === 403) {
          setLoadError(spkResult.reason?.response?.data?.message || 'Akses ditolak: Anda tidak memiliki izin melihat dokumen SPK ini.');
          setLoading(false);
          return;
        }
        failed.push('data SPK');
      }
      if (sdm.status === 'rejected') failed.push('data pejabat');
      
      if (failed.length) {
        setLoadError(`Gagal memuat ${failed.join(', ')}. Dokumen belum siap dicetak.`);
      } else {
        if (logo.status === 'rejected') console.warn('Gagal memuat logo institusi, dokumen akan dicetak tanpa logo.');
        if (kop.status === 'rejected') console.warn('Gagal memuat pengaturan kop surat, menggunakan nilai bawaan (fallback).');
        if (lembar.status === 'rejected') console.warn('Gagal memuat pengaturan teks lembar, menggunakan nilai bawaan.');
      }
      setLoading(false);
    };
    fetchAll();
    return () => controller.abort();
  }, [id, retry]);

  useEffect(() => {
    if (!loading && spk && !loadError) {
      // Manipulasi judul dokumen untuk penamaan file PDF
      const originalTitle = document.title;
      const safeNomorSPK = spk.nomorSPK ? spk.nomorSPK.replace(/\//g, '-') : 'UNHAS';
      const platNomor = spk.vehicle?.nomor_polisi ? spk.vehicle.nomor_polisi.replace(/\s+/g, '-') : 'TANPA-PLAT';
      document.title = `SPK_${safeNomorSPK}_${platNomor}`;

      const queryParams = new URLSearchParams(location.search);
      // Baik autoPrint maupun autoDownload sekarang memicu print native karena limitasi html2canvas
      let printTimer;
      if (queryParams.get('autoPrint') === 'true' || queryParams.get('autoDownload') === 'true') {
        printTimer = setTimeout(() => {
          window.print();
        }, 800);
      }

      // Panggil callback onReady untuk bulk download jika ada
      if (onReady) {
        setTimeout(() => {
          const el = document.getElementById('print-container');
          if (el) onReady(el);
        }, 1000); // Beri sedikit waktu untuk render image/logo
      }

      // Cleanup: mengembalikan judul dokumen semula ketika komponen dilepas (unmount)
      return () => {
        clearTimeout(printTimer);
        document.title = originalTitle;
      };
    }
  }, [loading, spk, loadError, location.search]);

  useEffect(() => {
    if (loading || !spk || loadError || isAutoDownload || isHeadless) return undefined;

    const updateMetrics = () => {
      if (previewProbeRef.current) {
        const availableWidth = previewProbeRef.current.clientWidth;
        if (availableWidth > 0) {
          setFitScale(Math.min(1, availableWidth / A4_WIDTH_PX));
        }
      }
      if (printContentRef.current) {
        setContentHeight(printContentRef.current.offsetHeight);
      }
    };

    updateMetrics();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateMetrics);
      if (previewProbeRef.current) observer.observe(previewProbeRef.current);
      if (printContentRef.current) observer.observe(printContentRef.current);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateMetrics);
    return () => window.removeEventListener('resize', updateMetrics);
  }, [loading, spk, loadError, isAutoDownload, isHeadless, activeSheet, zoomMode]);

  const handleBack = () => {
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  const handleDownloadPDF = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    setPdfError('');
    try {
      const response = await axios.get(`${API}/spk/${id}/download-pdf`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      const safeNum = spk?.nomorSPK ? spk.nomorSPK.replace(/\//g, '-') : id;
      link.download = `SPK_${safeNum}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      let msg = 'Gagal mengunduh PDF resmi. Pastikan status SPK minimal SPK Terbit.';
      const rawData = err?.response?.data;
      if (rawData instanceof Blob) {
        try {
          const parsed = JSON.parse(await rawData.text());
          msg = parsed?.message || parsed?.error || msg;
        } catch {
          // gunakan pesan default
        }
      } else if (rawData?.message || rawData?.error) {
        msg = rawData.message || rawData.error;
      }
      setPdfError(msg);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadRincianPDF = async () => {
    if (downloadingRincianPdf) return;
    setDownloadingRincianPdf(true);
    setPdfError('');
    try {
      const response = await axios.get(`${API}/spk/${id}/download-rincian-pdf`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      const safeNum = spk?.nomorSPK ? spk.nomorSPK.replace(/\//g, '-') : id;
      link.download = `Lampiran5B_Biaya_${safeNum}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      let msg = 'Gagal mengunduh Lampiran Rincian Biaya (Lembar 5B).';
      const rawData = err?.response?.data;
      if (rawData instanceof Blob) {
        try {
          const parsed = JSON.parse(await rawData.text());
          msg = parsed?.message || parsed?.error || msg;
        } catch {
          // default msg
        }
      } else if (rawData?.message || rawData?.error) {
        msg = rawData.message || rawData.error;
      }
      setPdfError(msg);
    } finally {
      setDownloadingRincianPdf(false);
    }
  };

  const handleExportItemsCSV = () => {
    if (!spk) return;
    const csv = exportSpkItemsToCsv(spk);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    const safeNum = spk?.nomorSPK ? spk.nomorSPK.replace(/\//g, '-') : id;
    link.download = `Rincian_Item_${safeNum}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
  };

  if (loading) return (
    <div className="flex items-center justify-center min-h-screen px-4">
      <div className="text-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto mb-3"></div>
        <p className="text-gray-500 text-sm sm:text-base">Memuat dokumen...</p>
      </div>
    </div>
  );
  if (loadError) return (
    <div className="max-w-md mx-auto p-6 sm:p-8 text-center">
      <div className="bg-red-50 border border-red-200 rounded-xl p-5 shadow-xs">
        <p role="alert" className="text-red-700 text-sm mb-4">{loadError}</p>
        <div className="flex flex-col sm:flex-row justify-center gap-2.5">
          <button
            type="button"
            onClick={handleBack}
            className="px-4 py-2 rounded-lg bg-white border border-gray-300 text-gray-700 text-sm font-semibold hover:bg-gray-100"
          >
            ⬅️ Kembali
          </button>
          <button
            type="button"
            onClick={() => setRetry(value => value + 1)}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
          >
            🔄 Muat ulang dokumen
          </button>
        </div>
      </div>
    </div>
  );
  if (!spk) return <div className="p-8 text-center text-red-500 font-semibold">Data SPK tidak ditemukan.</div>;

  const kasiTU       = pejabat.find(p => p.kategori_peran === 'KASI_TU');
  const teknisi1     = pejabat.filter(p => p.kategori_peran === 'TEKNISI')[0];
  const teknisi2     = pejabat.filter(p => p.kategori_peran === 'TEKNISI')[1];
  const kepalaSubdit = pejabat.find(p => p.kategori_peran === 'KASUBDIT');

  const { vehicle: kendaraan, vendor } = spk;
  
  const parseJSON = (data, fallback) => {
    if (!data) return fallback;
    if (typeof data === 'string') {
      try { return JSON.parse(data); } catch { return fallback; }
    }
    return data;
  };

  const tabelPengecekan = parseJSON(spk.tabelPengecekan, []);
  const tabelPekerjaan  = parseJSON(spk.tabelPekerjaan, []);
  const daftarKerusakan = parseJSON(spk.daftarKerusakan, []);
  const listKerusakanAktif = daftarKerusakan.filter(item => item && item.trim() !== "");

  const replaceVars = (text) => {
    if (!text || !spk) return text;
    const effectiveSelesai = spk.tanggalSelesaiBengkel || spk.tanggalMasukBengkel;
    let res = text.replace(/\{\{tanggal_laporan\}\}/g, formatDate(spk.tanggalLaporan));
    res = res.replace(/\{\{tanggal_masuk_bengkel\}\}/g, formatDate(spk.tanggalMasukBengkel));
    res = res.replace(/\{\{tanggal_masuk_terbilang\}\}/g, formatTanggalTerbilang(spk.tanggalMasukBengkel));
    res = res.replace(/\{\{tanggal_selesai_bengkel\}\}/g, formatDate(effectiveSelesai));
    res = res.replace(/\{\{tanggal_selesai_terbilang\}\}/g, formatTanggalTerbilang(effectiveSelesai));
    return res;
  };
  const leadTimeDays = computeLeadTimeDays(spk.tanggalMasukBengkel, spk.tanggalSelesaiBengkel);
  const hasAnyTanggalBeli = spk.tabelPekerjaanType !== 'Manual' && tabelPekerjaan.some((r) => Boolean(r?.tanggalBeli));

  const isAdmin = user?.role === 'ADMIN';
  const isVendor = user?.role === 'VENDOR';
  const canEditTabelPekerjaan =
    (isAdmin && spk.status !== 'ARSIP') ||
    (isVendor && ['SPK_TERBIT', 'DALAM_PERBAIKAN'].includes(spk.status));
  const canViewPekerjaanHistory = isAdmin || isVendor;
  const activeScale = (isAutoDownload || isHeadless || zoomMode === 'full') ? 1 : fitScale;
  const showSingleSheetOnScreen = !(isAutoDownload || isHeadless);
  const currentSheetDef = SHEET_DEFS.find((s) => s.id === activeSheet) || SHEET_DEFS[0];
  const resolvedBrandLogo = logoUrl || headerLogoUrl;
  const showHeaderLogo = Boolean(resolvedBrandLogo) && failedHeaderLogo !== resolvedBrandLogo;
  // Ubah text-xs menjadi text-sm agar dokumen lebih terbaca (standar instansi)
  const pageClass = `bg-white text-black mx-auto ${(isAutoDownload || isHeadless) ? 'h-[296mm]' : 'shadow-sm border border-[#dfe7f3] h-[297mm]'} print:shadow-none print:border-none print:m-0 break-after-page last:break-after-auto text-sm w-[210mm] print:h-auto print:min-h-[297mm] p-[20mm] box-border relative flex flex-col`;
  const sheetVisClass = (sheetId) =>
    showSingleSheetOnScreen && activeSheet !== sheetId ? 'hidden print:flex' : '';

  const toolbarBtnClass =
    'cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#f4f7fd] active:bg-[#e8f0fe] border border-[#d6dfec] text-[#182640] text-[12.5px] font-semibold shadow-[0_1px_2px_rgba(15,29,56,0.03)] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]';
  const mobileBtnClass =
    'cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 inline-flex items-center justify-center gap-2 min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-white hover:bg-[#f4f7fd] active:bg-[#e8f0fe] border border-[#d6dfec] text-[#0f1d38] text-[13.5px] font-semibold shadow-[0_1px_2px_rgba(15,29,56,0.03)] transition-colors whitespace-nowrap';

  return (
    <div className={`min-h-dvh flex flex-col print:block print:bg-white print:p-0 print:pb-0 ${(isAutoDownload || isHeadless) ? 'bg-white' : 'bg-[#f1f5fb]'}`}>
      {!(isAutoDownload || isHeadless) && isAdmin && (
        <>
          {/* Header Navy Desktop */}
          <header
            className="hidden lg:block sticky top-0 z-30 text-white border-b border-white/10 shadow-sm print:hidden"
            style={{
              background: 'linear-gradient(135deg, #07163b 0%, #102a63 60%, #183a87 100%)'
            }}
          >
            <div className="max-w-[1280px] mx-auto px-6 py-3 flex items-center justify-between gap-4">
              <Link
                to="/"
                className="flex items-center gap-3 min-w-0 hover:opacity-95 transition-opacity rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <div className="w-9 h-9 rounded-[10px] bg-white shadow-sm flex items-center justify-center p-1 shrink-0">
                  {showHeaderLogo ? (
                    <img
                      src={resolvedBrandLogo}
                      alt="Logo Universitas Hasanuddin"
                      className="w-full h-full object-contain"
                      onError={() => setFailedHeaderLogo(resolvedBrandLogo)}
                    />
                  ) : (
                    <CrestFallbackIcon />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-bold text-white leading-tight truncate">
                    {(appTitle || '').trim() || 'Sistem Informasi Manajemen Aset Kendaraan Dinas Unhas'}
                  </p>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9eb6e3] mt-0.5 leading-tight">
                    Universitas Hasanuddin
                  </p>
                </div>
              </Link>

              <div className="flex items-center gap-3 shrink-0">
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#dce8ff] hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-white/10 transition-colors"
                >
                  <IconGrid />
                  <span>Dashboard</span>
                </Link>
                <div className="flex items-center gap-2 bg-white/10 border border-white/15 rounded-xl px-3 py-1.5">
                  <span className="text-[12.5px] font-medium text-white truncate max-w-[220px]">
                    {user?.nama_lengkap || 'Administrator Rektorat UNHAS'}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#f59e0b] text-[#0f1d38] text-[10px] font-bold uppercase leading-none">
                    {user?.role || 'ADMIN'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="cursor-pointer inline-flex items-center gap-1.5 text-[13px] font-medium text-[#dce8ff] hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-white/10 transition-colors"
                >
                  <IconLogout />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          </header>

          {/* Header Navy Mobile */}
          <header
            className="lg:hidden sticky top-0 z-30 text-white border-b border-white/10 shadow-sm print:hidden"
            style={{
              background: 'linear-gradient(135deg, #07163b 0%, #102a63 60%, #183a87 100%)'
            }}
          >
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-[10px] bg-white shadow-sm flex items-center justify-center p-1 shrink-0">
                  {showHeaderLogo ? (
                    <img
                      src={resolvedBrandLogo}
                      alt="Logo Universitas Hasanuddin"
                      className="w-full h-full object-contain"
                      onError={() => setFailedHeaderLogo(resolvedBrandLogo)}
                    />
                  ) : (
                    <CrestFallbackIcon />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[15px] font-bold text-white leading-tight truncate">
                    Aset Kendaraan Unhas
                  </p>
                  <p className="text-[11.5px] text-[#a7bce6] leading-tight mt-0.5 truncate">
                    Universitas Hasanuddin
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleBack}
                aria-label="Kembali ke halaman sebelumnya"
                className="cursor-pointer w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/25 border border-white/18 text-white inline-flex items-center justify-center shrink-0 transition-colors"
              >
                <IconArrowLeft />
              </button>
            </div>
          </header>
        </>
      )}

      {/* Bar Judul & Toolbar Aksi */}
      {!(isAutoDownload || isHeadless) && (
        <div className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 pt-4 sm:pt-5 pb-3.5 print:hidden">
          <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-1.5 text-[12px] text-[#64748b] mb-2">
            <Link to="/" className="hover:text-[#1f4bb3] transition-colors">Dashboard</Link>
            <span aria-hidden="true">›</span>
            <span className="text-[#334155] font-medium">Dokumen Kendaraan</span>
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-[24px] sm:text-[26px] font-bold text-[#0f1d38] tracking-[-0.025em] leading-tight">
                Pratinjau Dokumen SPK
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="text-[13.5px] font-semibold text-[#55657d] font-mono">
                  {spk.nomorSPK || 'Menunggu Nomor SPK'}
                </span>
                {spk.status && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-[#ecfdf5] text-[#047857] border border-[#bbf7d0] whitespace-nowrap">
                    <IconCheckTiny />
                    <span>{formatSpkStatus(spk.status)}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Deretan Tombol Aksi Desktop */}
            <div className="hidden lg:flex items-center gap-2 flex-wrap justify-end">
              {canEditTabelPekerjaan && (
                <button
                  type="button"
                  onClick={() => setPekerjaanModalTab('editor')}
                  className={toolbarBtnClass}
                >
                  <IconEdit />
                  <span>Sesuaikan</span>
                </button>
              )}
              {canViewPekerjaanHistory && (
                <button
                  type="button"
                  onClick={() => setPekerjaanModalTab('history')}
                  className={toolbarBtnClass}
                >
                  <IconHistory />
                  <span>Riwayat</span>
                </button>
              )}
              {(isAdmin || isVendor) && (
                <button
                  type="button"
                  onClick={handleDownloadRincianPDF}
                  disabled={downloadingRincianPdf}
                  className={toolbarBtnClass}
                  title="Unduh Lampiran Rincian Biaya Per Item (Lembar 5B) untuk Bagian Keuangan & SPI"
                >
                  <IconDoc />
                  <span>{downloadingRincianPdf ? 'Mengunduh...' : 'Lampiran 5B'}</span>
                </button>
              )}
              {(isAdmin || isVendor) && tabelPekerjaan.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportItemsCSV}
                  className={toolbarBtnClass}
                  title="Unduh Rincian Item Pekerjaan & Biaya dalam format CSV / Excel"
                >
                  <IconTable />
                  <span>CSV Item</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className={toolbarBtnClass}
              >
                <IconPrinter />
                <span>Cetak</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadPDF}
                disabled={downloadingPdf}
                className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-b from-[#2856c7] to-[#214bb2] hover:from-[#224cb5] hover:to-[#1a3e99] text-white text-[12.5px] font-semibold shadow-[0_4px_12px_-3px_rgba(33,75,178,0.45)] transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
              >
                <IconDownload />
                <span>{downloadingPdf ? 'Mengunduh...' : 'PDF 5 Lembar'}</span>
              </button>
            </div>
          </div>

          {pdfError && (
            <div role="alert" className="mt-3 bg-red-50 border border-red-200 text-red-800 px-4 py-2.5 rounded-xl text-xs sm:text-sm flex items-center justify-between gap-2">
              <span>{pdfError}</span>
              <button
                type="button"
                onClick={() => setPdfError('')}
                className="cursor-pointer font-bold text-red-700 hover:text-red-900 text-base leading-none shrink-0"
                aria-label="Tutup pesan error unduh PDF"
              >
                &times;
              </button>
            </div>
          )}
        </div>
      )}

      {/* Area Pratinjau 2 Kolom (Sidebar Lembar + Kanvas Dokumen A4) */}
      <div className={(isAutoDownload || isHeadless) ? '' : 'flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 pb-8 print:max-w-none print:p-0'}>
        <div className={(isAutoDownload || isHeadless) ? '' : 'grid grid-cols-1 lg:grid-cols-[248px_1fr] gap-5 items-start print:block'}>
          {/* Sidebar Kiri Daftar 5 Lembar (Desktop) */}
          {!(isAutoDownload || isHeadless) && (
            <aside
              aria-label="Navigasi 5 lembar dokumen SPK"
              className="hidden lg:block lg:sticky lg:top-20 bg-white rounded-2xl border border-[#e3eaf5] shadow-[0_2px_10px_-4px_rgba(15,29,56,0.05)] p-4 print:hidden"
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#64748b]">
                Dokumen SPK
              </p>
              <h2 className="mt-1 text-[15px] font-bold text-[#0f1d38] mb-3.5">
                5 lembar dokumen
              </h2>

              <nav aria-label="Daftar lembar SPK">
                <ol className="space-y-1.5">
                  {SHEET_DEFS.map((sheet) => {
                    const isActive = activeSheet === sheet.id;
                    return (
                      <li key={sheet.id}>
                        <button
                          type="button"
                          aria-current={isActive ? 'page' : undefined}
                          onClick={() => setActiveSheet(sheet.id)}
                          className={`cursor-pointer w-full text-left flex items-start gap-2.5 p-2.5 rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
                            isActive
                              ? 'bg-[#edf3ff] border-[#d2e2fc]'
                              : 'bg-transparent border-transparent hover:bg-[#f6f9fe]'
                          }`}
                        >
                          <span
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-[11px] font-bold shrink-0 mt-0.5 ${
                              isActive
                                ? 'bg-[#1f4bb3] text-white'
                                : 'bg-[#f1f5f9] text-[#55657d]'
                            }`}
                          >
                            {sheet.num}
                          </span>
                          <span className="min-w-0">
                            <span
                              className={`block text-[13px] font-semibold leading-snug ${
                                isActive ? 'text-[#1f4bb3]' : 'text-[#182640]'
                              }`}
                            >
                              {sheet.title}
                            </span>
                            <span className="block text-[11px] text-[#64748b] mt-0.5 leading-snug">
                              {sheet.subtitle}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </nav>

              <div className="mt-4 pt-3.5 border-t border-[#edf2f8]">
                <button
                  type="button"
                  onClick={handleBack}
                  className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#f4f7fd] border border-[#d6dfec] text-[#334155] text-[12.5px] font-semibold transition-colors"
                >
                  <IconArrowLeft />
                  <span>Kembali</span>
                </button>
              </div>
            </aside>
          )}

          {/* Kolom Kanan: Switcher Mobile / Header Lembar Desktop + Kanvas Surat */}
          <div className="min-w-0 print:w-auto">
            {!(isAutoDownload || isHeadless) && (
              <>
                {/* Pemilih Lembar Interaktif Mobile */}
                <div className="lg:hidden mb-3.5 print:hidden">
                  <button
                    type="button"
                    aria-expanded={mobileSheetMenuOpen}
                    onClick={() => setMobileSheetMenuOpen((prev) => !prev)}
                    className="cursor-pointer w-full bg-white hover:bg-[#fafcff] border border-[#dfe7f3] rounded-2xl px-4 py-3.5 shadow-[0_1px_3px_rgba(15,29,56,0.04)] flex items-center justify-between gap-3 text-left transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#edf3ff] text-[#1f4bb3] shrink-0">
                        <IconDoc />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#64748b]">
                          Lembar {currentSheetDef.num} / 05
                        </p>
                        <p className="text-[16px] font-bold text-[#0f1d38] leading-snug truncate">
                          {currentSheetDef.title}
                        </p>
                      </div>
                    </div>
                    <span className="text-[#64748b]">
                      <IconChevronRight rotated={mobileSheetMenuOpen} />
                    </span>
                  </button>

                  {mobileSheetMenuOpen && (
                    <div className="mt-2 bg-white border border-[#dfe7f3] rounded-2xl p-2 shadow-lg space-y-1">
                      {SHEET_DEFS.map((sheet) => {
                        const isActive = activeSheet === sheet.id;
                        return (
                          <button
                            key={sheet.id}
                            type="button"
                            onClick={() => {
                              setActiveSheet(sheet.id);
                              setMobileSheetMenuOpen(false);
                            }}
                            className={`cursor-pointer w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                              isActive ? 'bg-[#edf3ff] text-[#1f4bb3]' : 'hover:bg-[#f6f9fe] text-[#182640]'
                            }`}
                          >
                            <span
                              className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-[11px] font-bold shrink-0 ${
                                isActive ? 'bg-[#1f4bb3] text-white' : 'bg-[#f1f5f9] text-[#55657d]'
                              }`}
                            >
                              {sheet.num}
                            </span>
                            <div className="min-w-0">
                              <p className="text-[13.5px] font-semibold leading-snug">{sheet.title}</p>
                              <p className="text-[11px] text-[#64748b]">{sheet.subtitle}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Bar Judul Lembar Aktif Desktop */}
                <div className="hidden lg:flex items-center justify-between gap-3 mb-4 bg-white border border-[#e3eaf5] rounded-2xl px-4 py-3 shadow-[0_1px_3px_rgba(15,29,56,0.03)] print:hidden">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] shrink-0">
                      <IconDoc />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#64748b]">
                        Lembar {currentSheetDef.num} / 05
                      </p>
                      <p className="text-[14.5px] font-bold text-[#0f1d38] leading-snug">
                        {currentSheetDef.title}
                      </p>
                    </div>
                  </div>
                  {fitScale < 1 && (
                    <button
                      type="button"
                      onClick={() => setZoomMode((prev) => (prev === 'fit' ? 'full' : 'fit'))}
                      className="cursor-pointer bg-[#edf3ff] hover:bg-[#dce8ff] text-[#1f4bb3] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0"
                    >
                      {zoomMode === 'full' ? `Fit Layar (${Math.round(fitScale * 100)}%)` : 'Perbesar 100%'}
                    </button>
                  )}
                </div>

                {/* Probe lebar layar & opsi zoom mobile jika diperbesar */}
                <div ref={previewProbeRef} className="w-full h-0 overflow-hidden pointer-events-none print:hidden" aria-hidden="true" />
              </>
            )}

            <div className={(isAutoDownload || isHeadless) ? '' : 'overflow-x-auto print:overflow-visible'}>
              <div className={(isAutoDownload || isHeadless) ? '' : `flex ${zoomMode === 'full' && fitScale < 1 ? 'justify-start' : 'justify-center'} print:block`}>
                <div
                  className="relative print:!w-auto print:!h-auto"
                  style={
                    !(isAutoDownload || isHeadless) && activeScale < 1
                      ? {
                          width: `${A4_WIDTH_PX * activeScale}px`,
                          height: contentHeight ? `${contentHeight * activeScale}px` : 'auto'
                        }
                      : undefined
                  }
                >
                  <div
                    id="print-container"
                    ref={printContentRef}
                    className={`flex flex-col items-center print:gap-0 print:py-0 print:!transform-none ${(isAutoDownload || isHeadless) ? 'gap-0 py-0' : 'gap-6 sm:gap-8'}`}
                    style={
                      !(isAutoDownload || isHeadless) && activeScale < 1
                        ? {
                            width: `${A4_WIDTH_PX}px`,
                            transform: `scale(${activeScale})`,
                            transformOrigin: 'top left'
                          }
                        : undefined
                    }
                  >
        {/* LEMBAR 1 */}
        <div className={`${pageClass} ${sheetVisClass(1)}`}>
          <KopSurat logoUrl={logoUrl} settings={kopSettings} />
          <table className="mb-6 w-full">
            <tbody>
              <tr>
                <td className="w-28 align-top">Kepada Yth.</td>
                <td className="w-4 align-top">:</td>
                <td>
                  <p className="font-semibold">{kasiTU?.jabatan || 'Kepala Seksi Tata Usaha dan Rumah Tangga'}</p>
                  <p>Universitas Hasanuddin</p>
                  <p>di Makassar</p>
                </td>
              </tr>
            </tbody>
          </table>

          <p className="mb-3 text-justify leading-relaxed whitespace-pre-wrap">
            {replaceVars(lembarSettings?.LEMBAR1_PENGANTAR) || 'Dengan hormat dilaporkan bahwa kendaraan dinas operasional Universitas Hasanuddin:'}
          </p>

          <table className="mb-4 w-full">
            <tbody>
              <tr><td className="w-40 py-0.5">Nomor Polisi</td><td className="w-4">:</td><td className="font-bold">{kendaraan?.nomor_polisi?.toUpperCase() || '-'}</td></tr>
              <tr><td className="py-0.5">Merek / Type</td><td>:</td><td>{capitalizeEachWord(kendaraan?.merek_type) || '-'}</td></tr>
              <tr><td className="py-0.5">Jenis Kendaraan</td><td>:</td><td>{capitalizeEachWord(kendaraan?.jenis_kendaraan) || '-'}</td></tr>
              <tr><td className="py-0.5">Pengguna / Sopir</td><td>:</td><td>{capitalizeEachWord(kendaraan?.nama_sopir) || '-'}</td></tr>
              <tr><td className="py-0.5">Tanggal Laporan</td><td>:</td><td>Makassar, {formatDate(spk.tanggalLaporan)}</td></tr>
            </tbody>
          </table>

          <p className="mb-2 font-semibold whitespace-pre-wrap">{replaceVars(lembarSettings?.LEMBAR1_DUGAAN) || 'Adapun dugaan kerusakan sebagai berikut:'}</p>
          <ol className="list-decimal pl-6 mb-4 space-y-2">
            {listKerusakanAktif.map((item, i) => (
              <li key={i} className="min-h-[24px] pb-1 border-b border-gray-200 border-dotted w-full">
                {item}
              </li>
            ))}
          </ol>

          <p className="mt-6 mb-8 text-justify whitespace-pre-wrap">
            {replaceVars(lembarSettings?.LEMBAR1_PENUTUP) || 'Demikian laporan ini dibuat dengan sebenar-benarnya untuk dapat ditindaklanjuti sebagaimana mestinya.'}
          </p>

          <div className="mt-12 flex justify-end break-inside-avoid">
            <TTD
              label={`Makassar, ${formatDate(spk.tanggalLaporan)}\nYang Melaporkan / Sopir,`}
              nama={spk.pelaporType === 'Manual' ? '(.........................................)' : capitalizeEachWord(kendaraan?.nama_sopir)}
            />
          </div>
        </div>

        {/* LEMBAR 2 */}
        <div className={`${pageClass} ${sheetVisClass(2)}`}>
          <KopSurat logoUrl={logoUrl} settings={kopSettings} />
          <table className="mb-4 w-full">
            <tbody>
              <tr>
                <td className="w-1/3 py-0.5">Tanggal</td>
                <td className="w-4">:</td>
                <td>Makassar, {formatDate(spk.tanggalLaporan)}</td>
              </tr>
              <tr>
                <td className="py-0.5 align-top">Kepada Yth.</td>
                <td className="align-top">:</td>
                <td>
                  <p>{kepalaSubdit?.jabatan || 'Kepala Subdit. Kerumahtanggaan dan Keprotokolan'}</p>
                  <p>Universitas Hasanuddin</p>
                  <p>di Makassar</p>
                </td>
              </tr>
            </tbody>
          </table>

          <h3 className="text-center font-bold text-sm uppercase mb-6 whitespace-pre-wrap">
            {replaceVars(lembarSettings?.LEMBAR2_JUDUL) || 'Surat Pengantar Pemeriksaan Kendaraan Dinas'}
          </h3>

          <p className="mb-4 text-justify leading-relaxed whitespace-pre-wrap">
            {replaceVars(lembarSettings?.LEMBAR2_PENGANTAR) || `Bersama ini kami sampaikan bahwa berdasarkan bukti pengecekan fisik terlampir pada tanggal ${formatDate(spk.tanggalLaporan)}, mohon bantuan Tim Teknisi Kendaraan Dinas Universitas Hasanuddin untuk melakukan pemeriksaan/pengecekan fisik terhadap kendaraan dinas dengan data sebagai berikut:`}
          </p>

          <table className="mb-4 w-full ml-4">
            <tbody>
              <tr><td className="w-40 py-0.5">Nomor Polisi</td><td className="w-4">:</td><td className="font-bold">{kendaraan?.nomor_polisi?.toUpperCase() || '-'}</td></tr>
              <tr><td className="py-0.5">Merek / Type</td><td>:</td><td>{capitalizeEachWord(kendaraan?.merek_type) || '-'}</td></tr>
              <tr><td className="py-0.5">Jenis Kendaraan</td><td>:</td><td>{capitalizeEachWord(kendaraan?.jenis_kendaraan) || '-'}</td></tr>
              <tr><td className="py-0.5">Pengguna / Sopir</td><td>:</td><td>{capitalizeEachWord(kendaraan?.nama_sopir) || '-'}</td></tr>
            </tbody>
          </table>

          <p className="text-justify whitespace-pre-wrap">
            {replaceVars(lembarSettings?.LEMBAR2_PENUTUP) || 'Demikian surat pengantar ini dibuat untuk dapat ditindaklanjuti sebagaimana mestinya.'}
          </p>

          <div className="mt-12 flex justify-end pt-10 break-inside-avoid">
            <div className="text-right" style={{ width: '220px' }}>
              <p className="mb-2">Makassar, {formatDate(spk.tanggalLaporan)}</p>
              <p>{kasiTU?.jabatan || 'Kepala Seksi Tata Usaha dan RT'},</p>
              <div style={{ height: '70px' }}></div>
              <p className="font-bold">{kasiTU?.nama_lengkap || 'Jayadi Arifin, SE'}</p>
              <p>NIP. {kasiTU?.nip_nik || '197209162014091001'}</p>
            </div>
          </div>
        </div>

        {/* LEMBAR 3 */}
        <div className={`${pageClass} ${sheetVisClass(3)}`}>
          <KopSurat logoUrl={logoUrl} settings={kopSettings} />
          <h3 className="text-center font-bold text-sm uppercase mb-4 whitespace-pre-wrap">
            {replaceVars(lembarSettings?.LEMBAR3_JUDUL) || 'Bukti Pengecekan / Pemeriksaan Fisik Kendaraan Dinas'}
          </h3>

          <table className="mb-4 w-full">
            <tbody>
              <tr><td className="w-40 py-0.5">Nomor Polisi</td><td className="w-4">:</td><td className="font-bold">{kendaraan?.nomor_polisi?.toUpperCase() || '-'}</td></tr>
              <tr><td className="py-0.5">Merek / Type</td><td>:</td><td>{capitalizeEachWord(kendaraan?.merek_type) || '-'}</td></tr>
              <tr><td className="py-0.5">Hari / Tanggal</td><td>:</td><td>{formatHariTanggal(spk.tanggalPengecekan)}</td></tr>
            </tbody>
          </table>

          <table className="w-full mb-6 text-xs border-b border-r border-black border-separate border-spacing-0">
            <thead>
              <tr>
                <th rowSpan="2" className="bg-gray-100 align-middle border-t border-l border-black p-1.5 text-center w-8 bg-clip-padding">No.</th>
                <th rowSpan="2" className="bg-gray-100 align-middle border-t border-l border-black p-1.5 text-left bg-clip-padding">Komponen Yang Dicek</th>
                <th colSpan="2" className="bg-gray-100 align-middle border-t border-l border-black p-1.5 text-center w-40 bg-clip-padding">Rekomendasi Hasil Pemeriksaan</th>
                <th rowSpan="2" className="bg-gray-100 align-middle border-t border-l border-black p-1.5 text-left w-40 bg-clip-padding">Keterangan</th>
              </tr>
              <tr>
                <th className="bg-gray-100 border-t border-l border-black p-1.5 text-center w-20 bg-clip-padding">Perbaikan</th>
                <th className="bg-gray-100 border-t border-l border-black p-1.5 text-center w-20 bg-clip-padding">Penggantian</th>
              </tr>
            </thead>
            <tbody>
              {tabelPengecekan.length > 0 ? tabelPengecekan.map((row, i) => (
                <tr key={i}>
                  <td className="border-t border-l border-black p-1.5 text-center">{i + 1}</td>
                  <td className="border-t border-l border-black p-1.5">{row.komponenRusak}</td>
                  <td className="border-t border-l border-black p-1.5 text-center">{row.rekomendasi === 'Perbaikan' ? '✓' : ''}</td>
                  <td className="border-t border-l border-black p-1.5 text-center">{row.rekomendasi === 'Penggantian' ? '✓' : ''}</td>
                  <td className="border-t border-l border-black p-1.5">{row.keterangan}</td>
                </tr>
              )) : (
                Array.from({length: 5}).map((_, i) => (
                  <tr key={i} style={{ height: '22px' }}>
                    <td className="border-t border-l border-black p-1 text-center text-gray-400">{i+1}</td>
                    <td className="border-t border-l border-black p-1"></td>
                    <td className="border-t border-l border-black p-1"></td>
                    <td className="border-t border-l border-black p-1"></td>
                    <td className="border-t border-l border-black p-1"></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div className="mt-12 pt-8 break-inside-avoid">
            <p className="mb-8 whitespace-pre-wrap">{replaceVars(lembarSettings?.LEMBAR3_PENUTUP) || 'Demikian hasil pengecekan ini kami laporkan untuk dapat ditindaklanjuti.'}</p>
            <p className="font-semibold mb-4">Tim Teknisi Otomotif Unhas</p>
            <div className="flex flex-col gap-5 mt-2">
              <div className="flex items-end gap-2">
                <div className="w-6 pb-1">1.</div>
                <div className="w-56">
                  <p className="font-bold">{teknisi1?.nama_lengkap || 'Arifuddin, ST'}</p>
                  <p>NIP. {teknisi1?.nip_nik || '7371123008640002'}</p>
                </div>
                <div className="ml-4 pb-1">(…… …………………………)</div>
              </div>
              <div className="flex items-end gap-2">
                <div className="w-6 pb-1">2.</div>
                <div className="w-56">
                  <p className="font-bold">{teknisi2?.nama_lengkap || 'Syaripuddin, S.E'}</p>
                  <p>NIP. {teknisi2?.nip_nik || '198508272018015001'}</p>
                </div>
                <div className="ml-4 pb-1">(…… …………………………)</div>
              </div>
            </div>
          </div>
        </div>

        {/* LEMBAR 4 */}
        <div className={`${pageClass} ${sheetVisClass(4)}`}>
          <KopSurat logoUrl={logoUrl} settings={kopSettings} />
          <h3 className="text-center font-bold text-sm uppercase mb-0.5 whitespace-pre-wrap">
            {replaceVars(lembarSettings?.LEMBAR4_JUDUL) || 'PERMINTAAN PEMERIKSAAN / PERBAIKAN KENDARAAN'}
          </h3>
          <p className="text-center text-xs mb-4">Nomor: <span className="font-semibold">{spk.nomorSPK}</span></p>

          <table className="mb-3 w-full">
            <tbody>
              <tr>
                <td className="w-24 py-0.5 align-top">Kepada Yth.</td>
                <td className="w-4 align-top">:</td>
                <td>
                  <p className="font-semibold">{vendor?.nama_bengkel || '___________________'}</p>
                  <p>{vendor?.alamat_kontak || ''}</p>
                </td>
              </tr>
            </tbody>
          </table>

          <p className="mb-3 text-justify leading-relaxed whitespace-pre-wrap">
            {replaceVars(lembarSettings?.LEMBAR4_PENGANTAR) || 'Mohon diperiksa/ diperbaiki Kendaraan Dinas Universitas Hasanuddin:'}
          </p>

          <table className="mb-3 w-full ml-4">
            <tbody>
              <tr><td className="w-40 py-0.5">Nomor Polisi</td><td className="w-4">:</td><td className="font-bold">{kendaraan?.nomor_polisi?.toUpperCase() || '-'}</td></tr>
              <tr><td className="py-0.5">Merek / Type</td><td>:</td><td>{capitalizeEachWord(kendaraan?.merek_type) || '-'}</td></tr>
              <tr><td className="py-0.5">Jenis Kendaraan</td><td>:</td><td>{capitalizeEachWord(kendaraan?.jenis_kendaraan) || '-'}</td></tr>
              <tr><td className="py-0.5">Pengguna / Sopir</td><td>:</td><td>{capitalizeEachWord(kendaraan?.nama_sopir) || '-'}</td></tr>
            </tbody>
          </table>

          <p className="mb-1 font-semibold whitespace-pre-wrap">{replaceVars(lembarSettings?.LEMBAR4_PEKERJAAN) || 'Adapun pekerjaan yang dimohonkan:'}</p>
          <ol className="list-decimal pl-6 mb-4 space-y-0.5">
            {listKerusakanAktif.map((item, i) => <li key={i}>{item}</li>)}
          </ol>

          <p className="text-justify whitespace-pre-wrap">
            {replaceVars(lembarSettings?.LEMBAR4_PENUTUP) || 'Demikian surat permintaan ini disampaikan, atas perhatian dan kerja samanya diucapkan terima kasih.'}
          </p>

          <div className="mt-12 pt-6 mb-4 flex justify-center break-inside-avoid">
            <div className="text-center" style={{ minWidth: '260px' }}>
              <p className="mb-1 text-sm">Makassar, {formatDate(spk.tanggalPersetujuan)}</p>
              <p className="font-semibold mb-3 text-sm">Disetujui:</p>
              <p className="text-sm">Kepala Subdit. Kerumahtanggaan</p>
              <p className="text-sm">dan Keprotokolan,</p>
              <div style={{ height: '70px' }}></div>
              <p className="font-bold text-sm">{kepalaSubdit?.nama_lengkap || 'Baharuddin, S.S., M. Si.'}</p>
              <p className="text-sm">NIP. {kepalaSubdit?.nip_nik || '197512172014091003'}</p>
            </div>
          </div>
        </div>

        {/* LEMBAR 5 */}
        <div className={`${pageClass} ${sheetVisClass(5)}`}>
          <KopSurat logoUrl={logoUrl} settings={kopSettings} />
          <h3 className="text-center font-bold text-sm uppercase mb-4 whitespace-pre-wrap">
            {replaceVars(lembarSettings?.LEMBAR5_JUDUL) || 'Tanda Terima Pekerjaan Perbaikan Kendaraan Dinas'}
          </h3>

          <p className="mb-3 text-justify leading-relaxed whitespace-pre-wrap">
            {replaceVars(lembarSettings?.LEMBAR5_PENGANTAR) || `Pada hari ini, ${formatHariTanggal(spk.tanggalSelesaiBengkel || spk.tanggalMasukBengkel)} atau ${formatTanggalTerbilang(spk.tanggalSelesaiBengkel || spk.tanggalMasukBengkel)}, telah diserahterimakan kendaraan dinas sebagai berikut:`}
          </p>

          <table className="mb-3 w-full ml-4">
            <tbody>
              <tr><td className="w-44 py-0.5">Nomor Polisi (DD)</td><td className="w-4">:</td><td className="font-bold">{kendaraan?.nomor_polisi?.toUpperCase() || '-'}</td></tr>
              <tr><td className="py-0.5">Jenis Kendaraan</td><td>:</td><td>{capitalizeEachWord(kendaraan?.jenis_kendaraan) || '-'}</td></tr>
              <tr><td className="py-0.5">Merek / Type</td><td>:</td><td>{capitalizeEachWord(kendaraan?.merek_type) || '-'}</td></tr>
              <tr><td className="py-0.5">Masuk Tanggal</td><td>:</td><td>{formatDate(spk.tanggalMasukBengkel)}</td></tr>
              <tr>
                <td className="py-0.5">Selesai Tanggal</td>
                <td>:</td>
                <td>
                  {spk.tanggalSelesaiBengkel ? formatDate(spk.tanggalSelesaiBengkel) : '—'}
                  {spk.is_rekap_historis
                    ? ' (Rekap Historis / Non-SLA)'
                    : leadTimeDays !== null
                    ? ` (${formatLeadTimeLabel(leadTimeDays)})`
                    : ''}
                </td>
              </tr>
              <tr><td className="py-0.5">Garansi Perbaikan</td><td>:</td><td className="font-semibold">{spk.masaGaransi || '—'}</td></tr>
            </tbody>
          </table>

          <div className="flex items-center justify-between mb-1">
            <p className="font-semibold">Tabel Pekerjaan:</p>
            {!(isAutoDownload || isHeadless) && (canEditTabelPekerjaan || canViewPekerjaanHistory) && (
              <div className="flex gap-2 print:hidden">
                {canEditTabelPekerjaan && (
                  <button
                    type="button"
                    onClick={() => setPekerjaanModalTab('editor')}
                    className="text-xs font-semibold px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors"
                  >
                    ✏️ Sesuaikan Pekerjaan
                  </button>
                )}
                {canViewPekerjaanHistory && (
                  <button
                    type="button"
                    onClick={() => setPekerjaanModalTab('history')}
                    className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-colors"
                  >
                    📋 Riwayat
                  </button>
                )}
              </div>
            )}
          </div>
          <table className="w-full mb-3 text-xs border-b border-r border-black border-separate border-spacing-0">
            <thead>
              <tr className="bg-gray-100">
                <th className="border-t border-l border-black p-1.5 text-center w-8">No.</th>
                {hasAnyTanggalBeli && (
                  <th className="border-t border-l border-black p-1.5 text-center w-24">Tgl Beli</th>
                )}
                <th className="border-t border-l border-black p-1.5 text-left">Jenis Pekerjaan &amp; Spesifikasi</th>
                <th className="border-t border-l border-black p-1.5 text-center w-20">Satuan</th>
                <th className="border-t border-l border-black p-1.5 text-center w-20">Kuantitas</th>
              </tr>
            </thead>
            <tbody>
              {spk.tabelPekerjaanType === 'Manual' ? (
                Array.from({ length: 11 }).map((_, index) => (
                  <tr key={index} className="h-6 text-xs">
                    <td className="border-t border-l border-black p-1 text-center">{index + 1}</td>
                    <td className="border-t border-l border-black p-1"></td>
                    <td className="border-t border-l border-black p-1"></td>
                    <td className="border-t border-l border-black p-1"></td>
                  </tr>
                ))
              ) : tabelPekerjaan.length > 0 ? tabelPekerjaan.map((row, i) => (
                <tr key={i}>
                  <td className="border-t border-l border-black p-1.5 text-center">{i + 1}</td>
                  {hasAnyTanggalBeli && (
                    <td className="border-t border-l border-black p-1.5 text-center whitespace-nowrap">
                      {row.tanggalBeli ? formatDateShortId(row.tanggalBeli) : '—'}
                    </td>
                  )}
                  <td className="border-t border-l border-black p-1.5">{row.jenisPekerjaan}</td>
                  <td className="border-t border-l border-black p-1.5 text-center">{row.satuan}</td>
                  <td className="border-t border-l border-black p-1.5 text-center">{row.kuantitas}</td>
                </tr>
              )) : Array.from({length: 4}).map((_, i) => (
                <tr key={i} style={{ height: '22px' }}>
                  <td className="border-t border-l border-black p-1 text-center text-gray-400">{i+1}</td>
                  <td className="border-t border-l border-black p-1"></td>
                  <td className="border-t border-l border-black p-1"></td>
                  <td className="border-t border-l border-black p-1"></td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-2 pt-2 border-t border-gray-400 break-inside-avoid">
            <div className="grid grid-cols-2 gap-2 mb-1">
              <div className="text-center">
                <p className="text-xs">Yang Menerima,</p>
                <p className="text-xs font-semibold">Sopir / Pengguna</p>
                <div style={{ height: '35px' }}></div>
                {spk.penerimaType === 'Manual' ? (
                  <p className="text-sm">(.........................................)</p>
                ) : (
                  <p className="font-bold text-sm">{capitalizeEachWord(kendaraan?.nama_sopir) || '___________________'}</p>
                )}
              </div>
              <div className="text-center">
                <p className="text-sm">Yang Menyerahkan,</p>
                <p className="text-sm font-semibold">Pihak Bengkel</p>
                <div style={{ height: '35px' }}></div>
                <p className="text-sm">(.........................................)</p>
                <p className="font-bold text-sm mt-1">{vendor?.nama_bengkel || '___________________'}</p>
              </div>
            </div>
            
            <div className="mt-0 flex justify-between text-left">
              
              {/* Kolom Kiri: Tim Teknisi Unhas */}
              <div className="w-1/2 pr-4">
                <p className="font-semibold text-sm mb-1">Tim Teknisi Unhas</p>
                <div className="flex flex-col gap-2">
                  <div className="flex items-end gap-2">
                    <div className="w-48">
                      <p className="font-bold text-sm">{teknisi1?.nama_lengkap || 'Arifuddin, ST'}</p>
                      <p className="text-sm">NIP. {teknisi1?.nip_nik || '7371123008640002'}</p>
                    </div>
                    <div className="text-sm pb-1">(……………………)</div>
                  </div>
                  <div className="flex items-end gap-2">
                    <div className="w-48">
                      <p className="font-bold text-sm">{teknisi2?.nama_lengkap || 'Syaripuddin, S.E'}</p>
                      <p className="text-sm">NIP. {teknisi2?.nip_nik || '198508272018015001'}</p>
                    </div>
                    <div className="text-sm pb-1">(……………………)</div>
                  </div>
                </div>
              </div>

              {/* Kolom Kanan: Mengetahui & Kepala Subdit */}
              <div className="w-1/2 text-center">
                <p className="font-semibold text-sm mb-0">Mengetahui:</p>
                <p className="text-sm">Kepala Subdit. Kerumahtanggaan<br/>dan Keprotokolan,</p>
                <div style={{ height: '35px' }}></div>
                <div>
                  <p className="font-bold text-sm">{kepalaSubdit?.nama_lengkap || 'Baharuddin, S.S., M. Si.'}</p>
                  <p className="text-sm">NIP. {kepalaSubdit?.nip_nik || '197512172014091003'}</p>
                </div>
              </div>

            </div>
          </div>
        </div>

            </div>
          </div>
        </div>
            </div>

            {/* Grid Tombol Aksi Mobile (2 Kolom di Bawah Dokumen) */}
            {!(isAutoDownload || isHeadless) && (
              <div className="lg:hidden mt-4 space-y-2.5 print:hidden">
                {fitScale < 1 && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setZoomMode((prev) => (prev === 'fit' ? 'full' : 'fit'))}
                      className="cursor-pointer text-[11.5px] font-semibold text-[#1f4bb3] bg-[#edf3ff] hover:bg-[#dce8ff] px-3 py-1 rounded-lg transition-colors"
                    >
                      {zoomMode === 'fit' ? 'Perbesar 100% (Geser)' : `Fit Layar (${Math.round(fitScale * 100)}%)`}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadPDF}
                    disabled={downloadingPdf}
                    className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 inline-flex items-center justify-center gap-2 min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-gradient-to-b from-[#2856c7] to-[#214bb2] hover:from-[#224cb5] hover:to-[#1a3e99] text-white text-[13.5px] font-semibold shadow-[0_6px_16px_-4px_rgba(33,75,178,0.45)] transition-all whitespace-nowrap"
                  >
                    <IconDownload />
                    <span>{downloadingPdf ? 'Mengunduh...' : 'PDF 5 Lembar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className={mobileBtnClass}
                  >
                    <IconPrinter />
                    <span>Cetak</span>
                  </button>
                  {canEditTabelPekerjaan && (
                    <button
                      type="button"
                      onClick={() => setPekerjaanModalTab('editor')}
                      className={mobileBtnClass}
                    >
                      <IconEdit />
                      <span>Sesuaikan</span>
                    </button>
                  )}
                  {canViewPekerjaanHistory && (
                    <button
                      type="button"
                      onClick={() => setPekerjaanModalTab('history')}
                      className={mobileBtnClass}
                    >
                      <IconHistory />
                      <span>Riwayat</span>
                    </button>
                  )}
                  {(isAdmin || isVendor) && (
                    <button
                      type="button"
                      onClick={handleDownloadRincianPDF}
                      disabled={downloadingRincianPdf}
                      className={mobileBtnClass}
                    >
                      <IconDoc />
                      <span>{downloadingRincianPdf ? 'Mengunduh...' : 'Lampiran 5B'}</span>
                    </button>
                  )}
                  {(isAdmin || isVendor) && tabelPekerjaan.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportItemsCSV}
                      className={mobileBtnClass}
                    >
                      <IconTable />
                      <span>CSV Item</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer Status Lembar */}
      {!(isAutoDownload || isHeadless) && (
        <footer className="mt-auto border-t border-[#e3eaf5] bg-white/85 px-4 sm:px-6 py-3 print:hidden">
          <div className="max-w-[1280px] mx-auto flex items-center justify-between gap-2 text-[12px] text-[#55657d]">
            <span className="hidden sm:inline">Universitas Hasanuddin / Aset Kendaraan Dinas</span>
            <span className="sm:hidden">Aset Kendaraan Unhas</span>
            <span className="font-semibold text-[#334155]">Lembar {activeSheet} dari 5</span>
          </div>
        </footer>
      )}

      {pekerjaanModalTab && (
        <TabelPekerjaanModal
          spk={spk}
          initialTab={pekerjaanModalTab}
          onClose={() => setPekerjaanModalTab(null)}
          onSaved={(updatedSpk) => {
            setSpk(updatedSpk);
          }}
        />
      )}
    </div>
  );
};

export default PrintSPK;
