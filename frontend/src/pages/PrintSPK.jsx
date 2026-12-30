import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { fetchLogo, fetchKop, resolveLogoUrl, fetchLembar } from '../settings';
import { useAuth } from '../context/AuthContext';
import TabelPekerjaanModal from '../components/TabelPekerjaanModal';
import { formatSpkStatus } from '../constants/spkStatuses';
import {
  computeLeadTimeDays,
  exportSpkItemsToCsv,
  extractSpkBillingTotals,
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

const capitalizeEachWord = (str) => {
  if (!str) return '';
  return str.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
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

const PrintSPK = ({ onReady }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [spk, setSpk] = useState(null);
  const [pejabat, setPejabat] = useState([]);
  const [logoUrl, setLogoUrl] = useState(null);
  const [kopSettings, setKopSettings] = useState(null);
  const [lembarSettings, setLembarSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [pekerjaanModalTab, setPekerjaanModalTab] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingRincianPdf, setDownloadingRincianPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [zoomMode, setZoomMode] = useState('fit');
  const [fitScale, setFitScale] = useState(1);
  const [contentHeight, setContentHeight] = useState(0);

  const previewProbeRef = useRef(null);
  const printContentRef = useRef(null);

  const isAutoDownload = new URLSearchParams(location.search).get('autoDownload') === 'true';
  const isHeadless = new URLSearchParams(location.search).get('headless') === 'true';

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
  }, [loading, spk, loadError, isAutoDownload, isHeadless]);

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
  const billingSummary = extractSpkBillingTotals(spk);
  const leadTimeDays = computeLeadTimeDays(spk.tanggalMasukBengkel, spk.tanggalSelesaiBengkel);
  const hasAnyTanggalBeli = spk.tabelPekerjaanType !== 'Manual' && tabelPekerjaan.some((r) => Boolean(r?.tanggalBeli));

  const isAdmin = user?.role === 'ADMIN';
  const isVendor = user?.role === 'VENDOR';
  const canEditTabelPekerjaan =
    (isAdmin && spk.status !== 'ARSIP') ||
    (isVendor && ['SPK_TERBIT', 'DALAM_PERBAIKAN'].includes(spk.status));
  const canViewPekerjaanHistory = isAdmin || isVendor;
  const activeScale = (isAutoDownload || isHeadless || zoomMode === 'full') ? 1 : fitScale;
  // Ubah text-xs menjadi text-sm agar dokumen lebih terbaca (standar instansi)
  const pageClass = `bg-white text-black mx-auto ${(isAutoDownload || isHeadless) ? 'h-[296mm]' : 'shadow-md border border-gray-300 h-[297mm]'} print:shadow-none print:border-none print:m-0 break-after-page last:break-after-auto text-sm w-[210mm] print:h-auto print:min-h-[297mm] p-[20mm] box-border relative flex flex-col`;

  return (
    <div className={`min-h-screen pb-10 sm:pb-16 print:bg-white print:p-0 print:pb-0 ${(isAutoDownload || isHeadless) ? 'bg-white' : 'bg-gray-200'}`}>
      {!(isAutoDownload || isHeadless) && (
        <div className="bg-white border-b border-gray-200 px-3 py-3 sm:px-6 sm:py-4 print:hidden sticky top-0 z-20 shadow-sm">
          <div className="max-w-6xl mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base sm:text-xl font-bold text-gray-800 leading-tight">
                  Pratinjau Dokumen SPK
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span className="text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md font-mono text-xs sm:text-sm font-semibold break-all">
                    {spk.nomorSPK || 'Menunggu Nomor SPK'}
                  </span>
                  {spk.status && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 border border-gray-200">
                      {formatSpkStatus(spk.status)}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={handleBack}
                className="lg:hidden bg-gray-100 border border-gray-300 hover:bg-gray-200 active:bg-gray-300 text-gray-700 px-3 py-1.5 rounded-lg font-semibold text-xs shadow-2xs transition-colors flex items-center gap-1 shrink-0"
              >
                <span>⬅️</span>
                <span>Kembali</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 w-full lg:w-auto lg:justify-end">
              {canEditTabelPekerjaan && (
                <button
                  type="button"
                  onClick={() => setPekerjaanModalTab('editor')}
                  className={`${canViewPekerjaanHistory ? '' : 'col-span-2 sm:col-span-1'} bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white px-3 sm:px-4 py-2.5 sm:py-2 rounded-lg font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 text-xs sm:text-sm`}
                >
                  <span>✏️</span>
                  <span>Sesuaikan Pekerjaan</span>
                </button>
              )}
              {canViewPekerjaanHistory && (
                <button
                  type="button"
                  onClick={() => setPekerjaanModalTab('history')}
                  className={`${canEditTabelPekerjaan ? '' : 'col-span-2 sm:col-span-1'} bg-slate-700 hover:bg-slate-800 active:bg-slate-900 text-white px-3 sm:px-4 py-2.5 sm:py-2 rounded-lg font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 text-xs sm:text-sm`}
                >
                  <span>📋</span>
                  <span>Riwayat Pekerjaan</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleBack}
                className="hidden lg:flex bg-gray-100 border border-gray-300 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg font-bold shadow-2xs transition-colors items-center justify-center gap-1.5 text-sm"
              >
                <span>⬅️</span>
                <span>Kembali</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadPDF}
                disabled={downloadingPdf}
                className="bg-purple-600 hover:bg-purple-700 active:bg-purple-800 text-white px-3 sm:px-5 py-2.5 sm:py-2 rounded-lg font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 text-xs sm:text-sm disabled:opacity-60"
              >
                <span>📥</span>
                <span>{downloadingPdf ? 'Mengunduh...' : 'Download PDF'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadRincianPDF}
                disabled={downloadingRincianPdf}
                className="bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white px-3 sm:px-4 py-2.5 sm:py-2 rounded-lg font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 text-xs sm:text-sm disabled:opacity-60"
                title="Unduh Lampiran Rincian Biaya Per Item (Lembar 5B) untuk Bagian Keuangan & SPI"
              >
                <span>📑</span>
                <span>{downloadingRincianPdf ? 'Mengunduh...' : 'Lampiran Biaya 5B'}</span>
              </button>
              {tabelPekerjaan.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportItemsCSV}
                  className="bg-teal-600 hover:bg-teal-700 text-white px-3 py-2.5 sm:py-2 rounded-lg font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 text-xs sm:text-sm"
                  title="Unduh Rincian Item Pekerjaan & Biaya dalam format CSV / Excel"
                >
                  <span>📊</span>
                  <span>CSV Item</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white px-3 sm:px-5 py-2.5 sm:py-2 rounded-lg font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 text-xs sm:text-sm"
              >
                <span>🖨️</span>
                <span>Cetak Printer</span>
              </button>
            </div>
          </div>
          {pdfError && (
            <div role="alert" className="max-w-6xl mx-auto mt-3 bg-red-50 border-l-4 border-red-500 text-red-700 px-3.5 py-2.5 rounded text-xs sm:text-sm flex items-center justify-between gap-2">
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

      <div className={(isAutoDownload || isHeadless) ? '' : 'w-full px-3 sm:px-6 py-4 sm:py-8 overflow-x-auto print:overflow-visible print:p-0'}>
        {!(isAutoDownload || isHeadless) && (
          <>
            <div ref={previewProbeRef} className="w-full h-0 overflow-hidden pointer-events-none print:hidden" aria-hidden="true" />
            {fitScale < 1 && (
              <div className="max-w-md mx-auto mb-3 bg-white/95 border border-gray-300 rounded-xl px-3 py-2 shadow-2xs flex items-center justify-between gap-2 text-xs print:hidden">
                <span className="text-gray-600 font-medium">
                  Pratinjau A4: <strong className="text-gray-900">{zoomMode === 'full' ? '100% (Geser)' : `Fit Layar (${Math.round(fitScale * 100)}%)`}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setZoomMode((prev) => (prev === 'fit' ? 'full' : 'fit'))}
                  className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg font-semibold transition-colors shrink-0"
                >
                  {zoomMode === 'fit' ? '🔍 Perbesar 100%' : '📐 Fit Layar'}
                </button>
              </div>
            )}
          </>
        )}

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
        <div className={pageClass}>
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
        <div className={pageClass}>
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
        <div className={pageClass}>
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
        <div className={pageClass}>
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
        <div className={pageClass}>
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
                  {leadTimeDays !== null ? ` (${formatLeadTimeLabel(leadTimeDays)})` : ''}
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

          {(billingSummary.grandTotal > 0 || spk.nomor_nota) && (
            <div className="mb-3 p-2.5 bg-slate-50 border border-gray-400 text-xs">
              <div className="flex flex-wrap justify-between items-center gap-2 mb-1">
                <span className="font-bold">Ringkasan Biaya Perbaikan:</span>
                {spk.nomor_nota && (
                  <span>
                    No. Nota: <strong>{spk.nomor_nota}</strong>
                    {spk.tanggal_nota ? ` (${formatDate(spk.tanggal_nota)})` : ''}
                  </span>
                )}
              </div>
              {billingSummary.isStructured ? (
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <span>
                    Sparepart: <strong>Rp {billingSummary.subtotalSparepart.toLocaleString('id-ID')}</strong> • Jasa Service ({billingSummary.tarifJasaPersen}%):{' '}
                    <strong>Rp {billingSummary.subtotalJasa.toLocaleString('id-ID')}</strong>
                  </span>
                  <span className="font-bold text-sm">
                    Grand Total: Rp {billingSummary.grandTotal.toLocaleString('id-ID')}
                  </span>
                </div>
              ) : (
                <div className="font-bold">
                  Total Biaya Perbaikan: Rp {billingSummary.grandTotal.toLocaleString('id-ID')}
                </div>
              )}
              <p className="text-[10px] text-gray-600 italic mt-0.5">
                Rincian biaya per item tercetak pada Lampiran Rincian Biaya (Lembar 5B).
              </p>
            </div>
          )}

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
