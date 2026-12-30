import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { API } from '../context/AuthContext';
import Pagination from './Pagination';

const ACTION_LABELS = {
  LOGIN: 'Login Akun',
  LOGIN_FAILED: 'Percobaan Login Gagal',
  LOGOUT: 'Logout Akun',
  REGISTER_CLIENT: 'Registrasi Sopir Baru',
  ADMIN_CREATE_USER: 'Buat Akun Baru',
  ADMIN_UPDATE_USER: 'Edit Data Akun',
  ADMIN_DELETE_USER: 'Hapus Akun',
  UPDATE_USER_STATUS: 'Ubah Status Akun',
  ADMIN_RESET_PASSWORD: 'Reset Password Akun',
  CREATE_SPK: 'Pengajuan SPK Baru',
  UPDATE_SPK: 'Edit Data SPK',
  APPROVE_SPK: 'Terbitkan SPK',
  REJECT_SPK: 'Tolak Pengajuan SPK',
  START_REPAIR: 'Mulai Perbaikan',
  FINISH_REPAIR: 'Selesaikan Perbaikan',
  ARCHIVE_SPK: 'Arsipkan SPK',
  ADMIN_STATUS_OVERRIDE: 'Override Status Admin',
  BULK_TRANSITION_SPK: 'Kelola Status Massal',
  VENDOR_NOTE: 'Catatan Kendala Bengkel',
  UPDATE_TABEL_PEKERJAAN: 'Sesuaikan Tabel Pekerjaan',
  UPLOAD_EVIDENCE: 'Unggah Bukti / Nota',
  DOWNLOAD_PDF: 'Unduh PDF SPK',
  EXPORT_CSV: 'Ekspor SPK (CSV)',
  EXPORT_JSON: 'Ekspor SPK (JSON)',
  IMPORT_SPK: 'Impor Data SPK',
  DELETE_SPK: 'Hapus SPK',
  BULK_DELETE_SPK: 'Hapus Massal SPK',
  RESTORE_SPK: 'Pulihkan SPK Terhapus',
  BAYAR_LEGALITAS: 'Pembayaran Pajak/STNK',
  UPDATE_LEGALITAS: 'Edit Riwayat Legalitas',
  DELETE_LEGALITAS: 'Hapus Riwayat Legalitas',
  UPLOAD_BUKTI_LEGALITAS: 'Unggah Bukti Legalitas',
  CETAK_SURAT_SAMSAT: 'Cetak Surat SAMSAT',
  EXPORT_EXCEL_LEGALITAS: 'Ekspor Rincian Biaya (Excel)',
  CREATE_VEHICLE: 'Tambah Kendaraan',
  UPDATE_VEHICLE: 'Edit Kendaraan',
  DELETE_VEHICLE: 'Hapus Kendaraan',
  IMPORT_VEHICLES: 'Impor Kendaraan',
  CREATE_VENDOR: 'Tambah Bengkel',
  UPDATE_VENDOR: 'Edit Bengkel',
  DELETE_VENDOR: 'Hapus Bengkel',
  CREATE_SIGNATORY: 'Tambah Pejabat/Teknisi',
  UPDATE_SIGNATORY: 'Edit Pejabat/Teknisi',
  DELETE_SIGNATORY: 'Hapus Pejabat/Teknisi',
  UPDATE_LOGO_SETTINGS: 'Ubah Logo Sistem',
  UPDATE_KOP_SETTINGS: 'Ubah Judul/Kop Surat',
  UPDATE_LEMBAR_SETTINGS: 'Ubah Teks Lembar SPK',
  UPDATE_SPK_NUMBERING_SETTINGS: 'Ubah Penomoran SPK',
  EXPORT_AUDIT_CSV: 'Ekspor Log Aktivitas (CSV)',
  EXPORT_AUDIT_JSON: 'Ekspor Log Aktivitas (JSON)'
};

const ROLE_BADGE_STYLES = {
  ADMIN: 'bg-amber-100 text-amber-900 border-amber-300',
  VENDOR: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  CLIENT: 'bg-sky-100 text-sky-900 border-sky-300'
};

const IconRefresh = ({ spinning = false }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`w-3.5 h-3.5 shrink-0 ${spinning ? 'animate-spin' : ''}`} aria-hidden="true">
    <polyline points="23 4 23 10 17 10" />
    <polyline points="1 20 1 14 7 14" />
    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
  </svg>
);

const IconDownload = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const IconEye = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const IconCopy = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const getDeviceIcon = (deviceInfo) => {
  if (!deviceInfo) return '🖥️';
  if (/\(Mobile\)|\(Tablet\)/i.test(deviceInfo)) return '📱';
  if (/\(API\)/i.test(deviceInfo)) return '🤖';
  return '💻';
};

const formatSummaryText = (item) => {
  const d = item.detail_perubahan && typeof item.detail_perubahan === 'object' ? item.detail_perubahan : {};
  if (item.aksi === 'LOGIN_FAILED') {
    return `Password tidak cocok (${d.role || 'USER'})`;
  }
  if (d.status_sebelum && d.status_sesudah) {
    const nomor = d.nomorSPK ? ` (${d.nomorSPK})` : '';
    const extra = d.catatan_admin ? ` — "${d.catatan_admin}"` : '';
    return `${d.status_sebelum} → ${d.status_sesudah}${nomor}${extra}`;
  }
  if (item.aksi === 'BULK_TRANSITION_SPK') {
    return `${d.updated_count || 0} SPK → ${d.targetStatus || '-'}${d.catatan_admin ? ` — "${d.catatan_admin}"` : ''}`;
  }
  if (item.aksi === 'VENDOR_NOTE') {
    return d.catatan_kendala || 'Catatan kendala bengkel';
  }
  if (item.aksi === 'UPDATE_TABEL_PEKERJAAN') {
    const count = Array.isArray(d.sesudah) ? d.sesudah.length : 0;
    return `${count} item pekerjaan${d.alasan_perubahan ? ` — "${d.alasan_perubahan}"` : ''}`;
  }
  if (item.aksi === 'BAYAR_LEGALITAS' || item.aksi === 'DELETE_LEGALITAS' || item.aksi === 'UPDATE_LEGALITAS') {
    const parts = [];
    if (d.nomor_polisi) parts.push(d.nomor_polisi);
    if (d.jenis_pengurusan) parts.push(d.jenis_pengurusan);
    if (d.biaya_pengurusan !== undefined && d.biaya_pengurusan !== null) {
      parts.push(`Rp ${(Number(d.biaya_pengurusan) || 0).toLocaleString('id-ID')}`);
    }
    if (parts.length > 0) return parts.join(' • ');
  }
  if (item.aksi === 'UPLOAD_BUKTI_LEGALITAS') {
    return d.filename ? `File: ${d.filename}` : 'Bukti pembayaran diunggah';
  }
  if (item.aksi === 'DOWNLOAD_PDF') {
    return d.nomorSPK ? `Unduh PDF ${d.nomorSPK}` : `Dokumen SPK #${String(item.entitas_id || '').slice(0, 8)}`;
  }
  if (item.aksi === 'CREATE_SPK') {
    const ref = d.nomorSPK || (d.status ? `Status awal: ${d.status}` : `SPK #${String(item.entitas_id || '').slice(0, 8)}`);
    return ref;
  }
  if (item.aksi === 'RESTORE_SPK') {
    return d.nomorSPK ? `Dipulihkan: ${d.nomorSPK}` : `SPK #${String(item.entitas_id || '').slice(0, 8)} dipulihkan`;
  }
  if (d.nomorSPK) {
    return `${d.nomorSPK}${d.status ? ` (${d.status})` : ''}`;
  }
  if (d.nomor_polisi) {
    return `${d.nomor_polisi}${d.merek_type ? ` (${d.merek_type})` : ''}`;
  }
  if (d.nama_bengkel || d.nama_lengkap || d.app_title) {
    return d.nama_bengkel || d.nama_lengkap || d.app_title;
  }
  if (Array.isArray(d.updated_keys) && d.updated_keys.length > 0) {
    return `Diperbarui (${d.updated_keys.length} kolom): ${d.updated_keys.slice(0, 3).join(', ')}${d.updated_keys.length > 3 ? '…' : ''}`;
  }
  if (d.target_email) return `Target: ${d.target_email}`;
  if (d.alasan_penolakan) return `Alasan: ${d.alasan_penolakan}`;
  if (d.status) return `Status: ${d.status}`;
  if (d.role) return `Role: ${d.role}`;
  if (d.type) return `Tipe: ${d.type}`;
  if (d.count !== undefined) return `Jumlah data: ${d.count}`;
  return '-';
};

/** Admin panel displaying immutable multi-role audit logs with realtime SSE, WITA dates, full-fit table, and export. */
const AuditLogPanel = () => {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, totalItems: 0, totalPages: 1 });
  const [summary, setSummary] = useState({ total: 0, ADMIN: 0, VENDOR: 0, CLIENT: 0, today: 0, todayDate: '' });
  const [filterMeta, setFilterMeta] = useState({ actions: [], entities: [] });

  const [roleFilter, setRoleFilter] = useState('');
  const [entitasFilter, setEntitasFilter] = useState('');
  const [aksiFilter, setAksiFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [exportingFormat, setExportingFormat] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);
  const [copiedPayload, setCopiedPayload] = useState(false);

  const detailDialogRef = useRef(null);
  const isDateRangeInvalid = Boolean(startDate && endDate && startDate > endDate);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Realtime SSE untuk Log Aktivitas (debounced agar hemat beban saat batch event)
  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    let es = null;
    let debounceTimer = null;
    try {
      es = new EventSource(`${API}/admin/audit-logs/events`, { withCredentials: true });
      es.addEventListener('connected', () => setLiveConnected(true));
      es.addEventListener('audit_update', () => {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          setRefreshTick((v) => v + 1);
        }, 400);
      });
      es.onerror = () => setLiveConnected(false);
    } catch {
      // fallback manual refresh
    }

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      if (es) es.close();
      setLiveConnected(false);
    };
  }, []);

  // Sync native <dialog> untuk Modal Detail
  useEffect(() => {
    const el = detailDialogRef.current;
    if (!el) return;
    if (selectedLog) {
      if (!el.open) el.showModal();
    } else if (el.open) {
      el.close();
    }
  }, [selectedLog]);

  useEffect(() => {
    if (isDateRangeInvalid) return undefined;
    const controller = new AbortController();
    const fetchAuditLogs = async () => {
      try {
        const params = { page, limit: 20 };
        if (roleFilter) params.role = roleFilter;
        if (entitasFilter) params.entitas = entitasFilter;
        if (aksiFilter) params.aksi = aksiFilter;
        if (searchQuery) params.search = searchQuery;
        if (startDate) params.startDate = startDate;
        if (endDate) params.endDate = endDate;

        const { data } = await axios.get(`${API}/admin/audit-logs`, {
          params,
          signal: controller.signal
        });
        if (controller.signal.aborted) return;
        setItems(Array.isArray(data.items) ? data.items : []);
        setPagination(data.pagination || { page: 1, limit: 20, totalItems: 0, totalPages: 1 });
        setSummary(data.summary || { total: 0, ADMIN: 0, VENDOR: 0, CLIENT: 0, today: 0, todayDate: '' });
        setFilterMeta(data.filters || { actions: [], entities: [] });
        setErrorMsg('');
      } catch (err) {
        if (!controller.signal.aborted) {
          setErrorMsg(err?.response?.data?.error || 'Gagal memuat log aktivitas sistem.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    fetchAuditLogs();
    return () => controller.abort();
  }, [page, roleFilter, entitasFilter, aksiFilter, searchQuery, startDate, endDate, refreshTick, isDateRangeInvalid]);

  const handleManualRefresh = () => {
    setRefreshing(true);
    setRefreshTick((v) => v + 1);
  };

  const handleExport = async (format) => {
    if (isDateRangeInvalid) {
      setErrorMsg('Tanggal mulai tidak boleh lebih besar dari tanggal akhir.');
      return;
    }
    setExportingFormat(format);
    setErrorMsg('');
    try {
      const params = { format };
      if (roleFilter) params.role = roleFilter;
      if (entitasFilter) params.entitas = entitasFilter;
      if (aksiFilter) params.aksi = aksiFilter;
      if (searchQuery) params.search = searchQuery;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const response = await axios.get(`${API}/admin/audit-logs/export`, {
        params,
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `audit-logs-${summary.todayDate || new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setRefreshTick((v) => v + 1);
    } catch (err) {
      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          setErrorMsg(parsed.error || 'Gagal mengekspor log aktivitas.');
        } catch {
          setErrorMsg('Gagal mengekspor log aktivitas.');
        }
      } else {
        setErrorMsg(err?.response?.data?.error || 'Gagal mengekspor log aktivitas.');
      }
    } finally {
      setExportingFormat('');
    }
  };

  const handleCopyPayload = async () => {
    if (!selectedLog) return;
    try {
      const text = JSON.stringify(selectedLog.detail_perubahan ?? {}, null, 2);
      await navigator.clipboard.writeText(text);
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  const resetFilters = () => {
    setRoleFilter('');
    setEntitasFilter('');
    setAksiFilter('');
    setSearchInput('');
    setSearchQuery('');
    setStartDate('');
    setEndDate('');
    setPage(1);
    setErrorMsg('');
  };

  const isTodayActive = Boolean(summary.todayDate && startDate === summary.todayDate && endDate === summary.todayDate);
  const toggleTodayFilter = () => {
    if (!summary.todayDate) return;
    if (isTodayActive) {
      setStartDate('');
      setEndDate('');
    } else {
      setStartDate(summary.todayDate);
      setEndDate(summary.todayDate);
    }
    setPage(1);
  };

  const hasActiveFilter = Boolean(roleFilter || entitasFilter || aksiFilter || searchQuery || startDate || endDate);

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg sm:text-xl font-bold text-gray-800">Log Aktivitas &amp; Audit Trail Sistem</h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                liveConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-gray-100 text-gray-500 border-gray-200'
              }`}
              title={liveConnected ? 'Terhubung ke aliran log realtime' : 'Menghubungkan sinkronisasi realtime...'}
            >
              <span className={`w-2 h-2 rounded-full ${liveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`}></span>
              {liveConnected ? 'Live Sync' : 'Offline'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Rekam jejak interaksi Admin Rektorat, Bengkel Rekanan (Vendor), dan Sopir (Client) dalam zona waktu WITA. Bersifat permanen (read-only).
          </p>
        </div>
        <div className="grid grid-cols-3 sm:flex gap-2 w-full md:w-auto shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={handleManualRefresh}
            className="cursor-pointer disabled:opacity-60 bg-blue-50 hover:bg-blue-100 text-blue-700 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-blue-200 inline-flex items-center justify-center gap-1.5"
          >
            <IconRefresh spinning={refreshing} />
            <span>{refreshing ? 'Memuat...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(exportingFormat) || isDateRangeInvalid}
            onClick={() => handleExport('json')}
            className="cursor-pointer bg-gray-100 hover:bg-gray-200 text-gray-700 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium border border-gray-300 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            <IconDownload />
            <span>{exportingFormat === 'json' ? 'Mengekspor...' : 'Export JSON'}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(exportingFormat) || isDateRangeInvalid}
            onClick={() => handleExport('csv')}
            className="cursor-pointer bg-gray-100 hover:bg-gray-200 text-gray-700 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium border border-gray-300 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            <IconDownload />
            <span>{exportingFormat === 'csv' ? 'Mengekspor...' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Statistik Per Role & Hari Ini (1-Klik Filter) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => { setRoleFilter(''); setPage(1); }}
          className={`cursor-pointer col-span-2 sm:col-span-1 text-left p-3 rounded-xl border transition-colors ${!roleFilter ? 'bg-blue-50 border-blue-300 ring-1 ring-blue-300' : 'bg-gray-50 border-gray-200 hover:bg-gray-100'}`}
        >
          <p className="text-xs text-gray-500 font-semibold">Total Log (Sesuai Filter)</p>
          <p className="text-xl sm:text-2xl font-bold text-gray-800">{summary.total}</p>
        </button>
        <button
          type="button"
          onClick={toggleTodayFilter}
          className={`cursor-pointer text-left p-3 rounded-xl border transition-colors ${isTodayActive ? 'bg-indigo-100 border-indigo-400 ring-1 ring-indigo-400' : 'bg-indigo-50/60 border-indigo-200 hover:bg-indigo-100/70'}`}
          title="Klik untuk memfilter aktivitas hari ini (WITA)"
        >
          <p className="text-xs text-indigo-700 font-semibold">Aktivitas Hari Ini</p>
          <p className="text-xl sm:text-2xl font-bold text-indigo-900">{summary.today}</p>
        </button>
        <button
          type="button"
          onClick={() => { setRoleFilter(roleFilter === 'ADMIN' ? '' : 'ADMIN'); setPage(1); }}
          className={`cursor-pointer text-left p-3 rounded-xl border transition-colors ${roleFilter === 'ADMIN' ? 'bg-amber-100 border-amber-400 ring-1 ring-amber-400' : 'bg-amber-50/60 border-amber-200 hover:bg-amber-100/70'}`}
        >
          <p className="text-xs text-amber-800 font-semibold">Role ADMIN</p>
          <p className="text-xl sm:text-2xl font-bold text-amber-950">{summary.ADMIN}</p>
        </button>
        <button
          type="button"
          onClick={() => { setRoleFilter(roleFilter === 'VENDOR' ? '' : 'VENDOR'); setPage(1); }}
          className={`cursor-pointer text-left p-3 rounded-xl border transition-colors ${roleFilter === 'VENDOR' ? 'bg-emerald-100 border-emerald-400 ring-1 ring-emerald-400' : 'bg-emerald-50/60 border-emerald-200 hover:bg-emerald-100/70'}`}
        >
          <p className="text-xs text-emerald-800 font-semibold">Role VENDOR</p>
          <p className="text-xl sm:text-2xl font-bold text-emerald-950">{summary.VENDOR}</p>
        </button>
        <button
          type="button"
          onClick={() => { setRoleFilter(roleFilter === 'CLIENT' ? '' : 'CLIENT'); setPage(1); }}
          className={`cursor-pointer text-left p-3 rounded-xl border transition-colors ${roleFilter === 'CLIENT' ? 'bg-sky-100 border-sky-400 ring-1 ring-sky-400' : 'bg-sky-50/60 border-sky-200 hover:bg-sky-100/70'}`}
        >
          <p className="text-xs text-sky-800 font-semibold">Role CLIENT</p>
          <p className="text-xl sm:text-2xl font-bold text-sky-950">{summary.CLIENT}</p>
        </button>
      </div>

      {/* Filter Bar 2-Baris Lega */}
      <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-200 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-2 lg:col-span-4">
            <label htmlFor="audit-search-input" className="block text-[11px] font-semibold text-gray-600 mb-1">Pencarian Cepat</label>
            <div className="relative">
              <input
                id="audit-search-input"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari nama, email, No. SPK, perangkat, SID, IP..."
                className="w-full pl-3 pr-8 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => { setSearchInput(''); setSearchQuery(''); setPage(1); }}
                  className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
                  aria-label="Hapus pencarian log"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="audit-role-filter" className="block text-[11px] font-semibold text-gray-600 mb-1">Role Aktor</label>
            <select
              id="audit-role-filter"
              value={roleFilter}
              onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
              className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
            >
              <option value="">Semua Role</option>
              <option value="ADMIN">ADMIN (Rektorat)</option>
              <option value="VENDOR">VENDOR (Bengkel)</option>
              <option value="CLIENT">CLIENT (Sopir)</option>
            </select>
          </div>
          <div className="lg:col-span-3">
            <label htmlFor="audit-entity-filter" className="block text-[11px] font-semibold text-gray-600 mb-1">Modul / Entitas</label>
            <select
              id="audit-entity-filter"
              value={entitasFilter}
              onChange={(e) => { setEntitasFilter(e.target.value); setPage(1); }}
              className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
            >
              <option value="">Semua Entitas</option>
              {filterMeta.entities.map((ent) => (
                <option key={ent} value={ent}>{ent}</option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-3">
            <label htmlFor="audit-action-filter" className="block text-[11px] font-semibold text-gray-600 mb-1">Jenis Aktivitas</label>
            <select
              id="audit-action-filter"
              value={aksiFilter}
              onChange={(e) => { setAksiFilter(e.target.value); setPage(1); }}
              className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
            >
              <option value="">Semua Aktivitas</option>
              {filterMeta.actions.map((act) => (
                <option key={act} value={act}>{ACTION_LABELS[act] || act}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Baris 2: Rentang Tanggal Lega & Tombol Reset */}
        <div className="flex flex-wrap items-end gap-2.5 pt-2 border-t border-gray-200/80">
          <div className="w-full sm:w-44">
            <label htmlFor="audit-start-date" className="block text-[11px] font-semibold text-gray-600 mb-1">Dari Tanggal (WITA)</label>
            <input
              id="audit-start-date"
              type="date"
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
              className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm bg-white"
            />
          </div>
          <div className="w-full sm:w-44">
            <label htmlFor="audit-end-date" className="block text-[11px] font-semibold text-gray-600 mb-1">Sampai Tanggal (WITA)</label>
            <input
              id="audit-end-date"
              type="date"
              value={endDate}
              onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
              className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm bg-white"
            />
          </div>
          {isDateRangeInvalid && (
            <span role="alert" className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-lg">
              Tanggal mulai tidak boleh lebih besar dari tanggal akhir.
            </span>
          )}
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="cursor-pointer px-3.5 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-100 ml-auto"
            >
              Reset Semua Filter
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm">
          {errorMsg}
        </div>
      )}

      {/* Mobile Card List (< md) */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200 animate-pulse">
            Memuat riwayat aktivitas...
          </div>
        ) : items.length === 0 ? (
          <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
            Tidak ada catatan aktivitas yang sesuai filter.
          </div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs space-y-2">
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-gray-100">
                <div className="min-w-0">
                  <div className="font-bold text-xs text-gray-900">
                    {ACTION_LABELS[item.aksi] || item.aksi}
                  </div>
                  <div className="text-[11px] text-gray-400 mt-0.5">
                    {item.created_at ? new Date(item.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }) : '-'}
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${ROLE_BADGE_STYLES[item.actor?.role] || 'bg-gray-100 text-gray-700 border-gray-300'}`}>
                  {item.actor?.role || 'UNKNOWN'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-gray-400 block text-[11px]">Aktor</span>
                  <span className="font-semibold text-gray-800 break-words">{item.actor?.nama_lengkap || 'Sistem'}</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[11px]">Entitas</span>
                  <span className="font-semibold text-gray-700">{item.entitas}</span>
                </div>
              </div>
              <div className="text-xs text-gray-700 bg-gray-50 rounded-lg p-2 border border-gray-100 break-words">
                {formatSummaryText(item)}
              </div>
              {(item.device_info || item.session_id) && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {item.device_info && (
                    <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-md font-medium">
                      <span>{getDeviceIcon(item.device_info)}</span>
                      <span>{item.device_info}</span>
                    </span>
                  )}
                  {item.session_id && (
                    <button
                      type="button"
                      onClick={() => setSearchInput(item.session_id)}
                      className="cursor-pointer font-mono bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-md transition-colors"
                      title="Filter seluruh aktivitas dari sesi perangkat ini"
                    >
                      SID: {item.session_id}
                    </button>
                  )}
                </div>
              )}
              <div className="flex items-center justify-between pt-1 text-[11px] text-gray-400">
                <span className="font-mono">IP: {item.ip_address || '-'}</span>
                <button
                  type="button"
                  onClick={() => { setCopiedPayload(false); setSelectedLog(item); }}
                  className="cursor-pointer text-blue-700 hover:text-blue-900 text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 inline-flex items-center gap-1"
                >
                  <IconEye /> Detail
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Tabel Log Aktivitas Desktop (>= md) — Pas Tanpa Terpotong */}
      <div className="hidden md:block overflow-x-auto border border-gray-200 rounded-lg">
        <table className="w-full text-left text-sm text-gray-600">
          <thead className="bg-gray-50 border-b text-xs text-gray-700">
            <tr>
              <th scope="col" className="p-2.5 whitespace-nowrap">Waktu (WITA)</th>
              <th scope="col" className="p-2.5">Aktor &amp; Role</th>
              <th scope="col" className="p-2.5">Aktivitas &amp; Entitas</th>
              <th scope="col" className="p-2.5">Ringkasan Perubahan</th>
              <th scope="col" className="p-2.5">Perangkat, Sesi &amp; IP</th>
              <th scope="col" className="p-2.5 text-center whitespace-nowrap">Detail</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="6" className="p-6 text-center text-gray-500 animate-pulse">
                  Memuat riwayat aktivitas...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan="6" className="p-6 text-center text-gray-500">
                  Tidak ada catatan aktivitas yang sesuai filter.
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const summaryText = formatSummaryText(item);
                return (
                  <tr key={item.id} className="border-b hover:bg-gray-50">
                    <td className="p-2.5 text-xs whitespace-nowrap text-gray-700 align-top">
                      {item.created_at
                        ? new Date(item.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' })
                        : '-'}
                    </td>
                    <td className="p-2.5 align-top">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold text-gray-900 text-xs leading-snug">
                          {item.actor?.nama_lengkap || 'Sistem'}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${ROLE_BADGE_STYLES[item.actor?.role] || 'bg-gray-100 text-gray-700 border-gray-300'}`}>
                            {item.actor?.role || 'UNKNOWN'}
                          </span>
                          <span className="text-[11px] text-gray-400 truncate max-w-[140px]" title={item.actor?.email || ''}>
                            {item.actor?.email || ''}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="p-2.5 align-top">
                      <div className={`font-semibold text-xs leading-snug ${item.aksi === 'LOGIN_FAILED' ? 'text-red-700' : 'text-gray-900'}`}>
                        {ACTION_LABELS[item.aksi] || item.aksi}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          {item.entitas}
                        </span>
                        <span className="text-[10px] font-mono text-gray-400">{item.aksi}</span>
                      </div>
                    </td>
                    <td className="p-2.5 text-xs text-gray-700 max-w-[230px] align-top" title={summaryText}>
                      <div className="line-clamp-2 break-words">{summaryText}</div>
                    </td>
                    <td className="p-2.5 text-xs align-top">
                      <div className="flex flex-col gap-1 items-start">
                        {item.device_info && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-gray-700 font-medium whitespace-nowrap">
                            <span>{getDeviceIcon(item.device_info)}</span>
                            <span>{item.device_info}</span>
                          </span>
                        )}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {item.session_id && (
                            <button
                              type="button"
                              onClick={() => setSearchInput(item.session_id)}
                              className="cursor-pointer text-[10px] font-mono bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-1.5 py-0.5 rounded transition-colors"
                              title="Klik untuk memfilter aktivitas dari sesi perangkat ini"
                            >
                              SID: {item.session_id}
                            </button>
                          )}
                          <span className="text-[10px] font-mono text-gray-500 whitespace-nowrap">
                            IP: {item.ip_address || '-'}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="p-2.5 text-center align-top whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => { setCopiedPayload(false); setSelectedLog(item); }}
                        className="cursor-pointer text-blue-700 hover:text-blue-900 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 inline-flex items-center gap-1"
                        aria-label={`Lihat detail log #${item.id}`}
                      >
                        <IconEye /> Detail
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Pagination
        currentPage={pagination.page}
        totalItems={pagination.totalItems}
        pageSize={pagination.limit}
        onPageChange={setPage}
      />

      {/* Modal Detail Audit Log (Native Dialog) */}
      <dialog
        ref={detailDialogRef}
        aria-labelledby="audit-detail-title"
        onCancel={() => setSelectedLog(null)}
        className="m-auto p-0 rounded-xl w-[calc(100%-2rem)] max-w-2xl shadow-2xl border border-gray-200 bg-white max-h-[90vh] overflow-y-auto backdrop:bg-black/50 backdrop:backdrop-blur-xs"
      >
        {selectedLog && (
          <div className="p-5 sm:p-6">
            <div className="flex justify-between items-start gap-2 pb-3 border-b mb-4">
              <div>
                <h1 id="audit-detail-title" className="text-lg font-bold text-gray-900">
                  {ACTION_LABELS[selectedLog.aksi] || selectedLog.aksi}
                </h1>
                <p className="text-xs text-gray-500 font-mono mt-0.5">
                  Log #{selectedLog.id} • {selectedLog.aksi}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 font-bold text-lg leading-none"
                aria-label="Tutup modal detail log"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-gray-50 p-3.5 rounded-lg border mb-4">
              <div><span className="text-gray-500">Aktor:</span> <strong className="text-gray-900">{selectedLog.actor?.nama_lengkap || '-'}</strong></div>
              <div><span className="text-gray-500">Role:</span> <strong className="text-gray-900">{selectedLog.actor?.role || '-'}</strong></div>
              <div><span className="text-gray-500">Email:</span> <strong className="text-gray-900">{selectedLog.actor?.email || '-'}</strong></div>
              <div><span className="text-gray-500">IP Address:</span> <strong className="font-mono text-gray-900">{selectedLog.ip_address || '-'}</strong></div>
              <div><span className="text-gray-500">Perangkat:</span> <strong className="text-gray-900">{selectedLog.device_info || '-'}</strong></div>
              <div><span className="text-gray-500">ID Sesi:</span> <strong className="font-mono text-gray-900">{selectedLog.session_id || '-'}</strong></div>
              <div><span className="text-gray-500">Entitas / ID:</span> <strong className="font-mono text-gray-900 break-all">{selectedLog.entitas} / {selectedLog.entitas_id}</strong></div>
              <div><span className="text-gray-500">Waktu (WITA):</span> <strong className="text-gray-900">{selectedLog.created_at ? new Date(selectedLog.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }) : '-'}</strong></div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Payload Detail Perubahan
                </h2>
                <button
                  type="button"
                  onClick={handleCopyPayload}
                  className="cursor-pointer inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300"
                >
                  <IconCopy />
                  <span>{copiedPayload ? 'Tersalin!' : 'Salin JSON'}</span>
                </button>
              </div>
              <pre className="bg-slate-900 text-emerald-300 text-xs p-3.5 rounded-lg overflow-x-auto max-h-72 font-mono leading-relaxed">
                {JSON.stringify(selectedLog.detail_perubahan ?? {}, null, 2)}
              </pre>
            </div>

            <div className="flex justify-end pt-4 mt-4 border-t">
              <button
                type="button"
                autoFocus
                onClick={() => setSelectedLog(null)}
                className="cursor-pointer px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-semibold text-gray-700"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
};

export default AuditLogPanel;
