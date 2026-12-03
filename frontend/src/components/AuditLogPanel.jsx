import { useState, useEffect } from 'react';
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
  BAYAR_LEGALITAS: 'Pembayaran Pajak/STNK',
  UPDATE_LEGALITAS: 'Edit Riwayat Legalitas',
  DELETE_LEGALITAS: 'Hapus Riwayat Legalitas',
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
  EXPORT_AUDIT_CSV: 'Ekspor Log Aktivitas (CSV)',
  EXPORT_AUDIT_JSON: 'Ekspor Log Aktivitas (JSON)'
};

const ROLE_BADGE_STYLES = {
  ADMIN: 'bg-amber-100 text-amber-900 border-amber-300',
  VENDOR: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  CLIENT: 'bg-sky-100 text-sky-900 border-sky-300'
};

const getDeviceIcon = (deviceInfo) => {
  if (!deviceInfo) return '🖥️';
  if (/\(Mobile\)|\(Tablet\)/i.test(deviceInfo)) return '📱';
  if (/\(API\)/i.test(deviceInfo)) return '🤖';
  return '💻';
};

const formatSummaryText = (item) => {
  const d = item.detail_perubahan || {};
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
  if (item.aksi === 'BAYAR_LEGALITAS') {
    return `${d.nomor_polisi || ''} • ${d.jenis_pengurusan || ''} (Rp ${(Number(d.biaya_pengurusan) || 0).toLocaleString('id-ID')})`;
  }
  if (d.nomor_polisi) {
    return `${d.nomor_polisi}${d.merek_type ? ` (${d.merek_type})` : ''}`;
  }
  if (d.nama_bengkel || d.nama_lengkap || d.app_title) {
    return d.nama_bengkel || d.nama_lengkap || d.app_title;
  }
  if (d.target_email) return `Target: ${d.target_email}`;
  if (d.role) return `Role: ${d.role}`;
  if (d.type) return `Tipe: ${d.type}`;
  if (d.count !== undefined) return `Jumlah data: ${d.count}`;
  return '-';
};

/** Admin panel displaying immutable multi-role audit logs with server-side filters, summary, and export. */
const AuditLogPanel = () => {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, totalItems: 0, totalPages: 1 });
  const [summary, setSummary] = useState({ total: 0, ADMIN: 0, VENDOR: 0, CLIENT: 0, today: 0 });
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
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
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
        setSummary(data.summary || { total: 0, ADMIN: 0, VENDOR: 0, CLIENT: 0, today: 0 });
        setFilterMeta(data.filters || { actions: [], entities: [] });
        setErrorMsg('');
      } catch (err) {
        if (!controller.signal.aborted) {
          setErrorMsg(err?.response?.data?.error || 'Gagal memuat log aktivitas sistem.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchAuditLogs();
    return () => controller.abort();
  }, [page, roleFilter, entitasFilter, aksiFilter, searchQuery, startDate, endDate, refreshTick]);

  const handleExport = async (format) => {
    setExporting(true);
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
      link.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err?.response?.data?.error || 'Gagal mengekspor log aktivitas.');
    } finally {
      setExporting(false);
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
  };

  const hasActiveFilter = Boolean(roleFilter || entitasFilter || aksiFilter || searchQuery || startDate || endDate);

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-gray-800">Log Aktivitas &amp; Audit Trail Sistem</h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Rekam jejak interaksi dan perubahan oleh Admin Rektorat, Bengkel Rekanan (Vendor), dan Sopir (Client). Bersifat permanen (read-only).
          </p>
        </div>
        <div className="grid grid-cols-3 sm:flex gap-2 w-full md:w-auto shrink-0">
          <button
            type="button"
            onClick={() => setRefreshTick((v) => v + 1)}
            className="bg-blue-50 hover:bg-blue-100 text-blue-700 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-blue-200 flex items-center justify-center gap-1"
          >
            🔄 Refresh
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('json')}
            className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium border border-gray-300 disabled:opacity-50 flex items-center justify-center"
          >
            Export JSON
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('csv')}
            className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium border border-gray-300 disabled:opacity-50 flex items-center justify-center"
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* Ringkasan Statistik Per Role */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => { setRoleFilter(''); setPage(1); }}
          className={`col-span-2 sm:col-span-1 text-left p-3 rounded-xl border transition-colors ${!roleFilter ? 'bg-blue-50 border-blue-300' : 'bg-gray-50 border-gray-200 hover:bg-gray-100'}`}
        >
          <p className="text-xs text-gray-500 font-semibold">Total Log (Sesuai Filter)</p>
          <p className="text-xl sm:text-2xl font-bold text-gray-800">{summary.total}</p>
        </button>
        <div className="p-3 rounded-xl border bg-indigo-50/60 border-indigo-200">
          <p className="text-xs text-indigo-700 font-semibold">Aktivitas Hari Ini</p>
          <p className="text-xl sm:text-2xl font-bold text-indigo-900">{summary.today}</p>
        </div>
        <button
          type="button"
          onClick={() => { setRoleFilter(roleFilter === 'ADMIN' ? '' : 'ADMIN'); setPage(1); }}
          className={`text-left p-3 rounded-xl border transition-colors ${roleFilter === 'ADMIN' ? 'bg-amber-100 border-amber-400' : 'bg-amber-50/60 border-amber-200 hover:bg-amber-100/70'}`}
        >
          <p className="text-xs text-amber-800 font-semibold">Role ADMIN</p>
          <p className="text-xl sm:text-2xl font-bold text-amber-950">{summary.ADMIN}</p>
        </button>
        <button
          type="button"
          onClick={() => { setRoleFilter(roleFilter === 'VENDOR' ? '' : 'VENDOR'); setPage(1); }}
          className={`text-left p-3 rounded-xl border transition-colors ${roleFilter === 'VENDOR' ? 'bg-emerald-100 border-emerald-400' : 'bg-emerald-50/60 border-emerald-200 hover:bg-emerald-100/70'}`}
        >
          <p className="text-xs text-emerald-800 font-semibold">Role VENDOR</p>
          <p className="text-xl sm:text-2xl font-bold text-emerald-950">{summary.VENDOR}</p>
        </button>
        <button
          type="button"
          onClick={() => { setRoleFilter(roleFilter === 'CLIENT' ? '' : 'CLIENT'); setPage(1); }}
          className={`text-left p-3 rounded-xl border transition-colors ${roleFilter === 'CLIENT' ? 'bg-sky-100 border-sky-400' : 'bg-sky-50/60 border-sky-200 hover:bg-sky-100/70'}`}
        >
          <p className="text-xs text-sky-800 font-semibold">Role CLIENT</p>
          <p className="text-xl sm:text-2xl font-bold text-sky-950">{summary.CLIENT}</p>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
        <div className="sm:col-span-2 lg:col-span-2">
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">Pencarian Cepat</label>
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari nama, email, No. SPK, perangkat, ID sesi, IP..."
            className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">Role Aktor</label>
          <select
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
        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">Modul / Entitas</label>
          <select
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
        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">Jenis Aktivitas</label>
          <select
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
        <div className="flex flex-col sm:flex-row gap-2 sm:items-end sm:col-span-2 lg:col-span-1">
          <div className="flex-1 min-w-0">
            <label className="block text-[11px] font-semibold text-gray-600 mb-1">Dari - Sampai</label>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
                className="w-full p-1.5 border border-gray-300 rounded-lg text-xs bg-white min-w-0"
                title="Tanggal mulai"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
                className="w-full p-1.5 border border-gray-300 rounded-lg text-xs bg-white min-w-0"
                title="Tanggal akhir"
              />
            </div>
          </div>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-100 shrink-0"
              title="Reset semua filter"
            >
              Reset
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
                    {item.created_at ? new Date(item.created_at).toLocaleString('id-ID') : '-'}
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
                      className="font-mono bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-md transition-colors"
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
                  onClick={() => setSelectedLog(item)}
                  className="text-blue-600 hover:text-blue-800 text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200"
                >
                  🔍 Detail
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Tabel Log Aktivitas (>= md) */}
      <div className="hidden md:block overflow-x-auto border border-gray-200 rounded-lg">
        <table className="w-full text-left text-sm text-gray-600">
          <thead className="bg-gray-50 border-b text-xs text-gray-700">
            <tr>
              <th className="p-3 whitespace-nowrap">Waktu</th>
              <th className="p-3">Aktor &amp; Role</th>
              <th className="p-3">Aktivitas</th>
              <th className="p-3">Entitas</th>
              <th className="p-3">Ringkasan Perubahan</th>
              <th className="p-3 whitespace-nowrap">Perangkat &amp; Sesi</th>
              <th className="p-3 whitespace-nowrap">IP Address</th>
              <th className="p-3 text-center">Detail</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="8" className="p-6 text-center text-gray-500 animate-pulse">
                  Memuat riwayat aktivitas...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan="8" className="p-6 text-center text-gray-500">
                  Tidak ada catatan aktivitas yang sesuai filter.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="border-b hover:bg-gray-50">
                  <td className="p-3 text-xs whitespace-nowrap text-gray-700">
                    {item.created_at ? new Date(item.created_at).toLocaleString('id-ID') : '-'}
                  </td>
                  <td className="p-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold text-gray-800 text-xs">
                        {item.actor?.nama_lengkap || 'Sistem'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${ROLE_BADGE_STYLES[item.actor?.role] || 'bg-gray-100 text-gray-700 border-gray-300'}`}>
                          {item.actor?.role || 'UNKNOWN'}
                        </span>
                        <span className="text-[11px] text-gray-400 truncate max-w-[140px]">
                          {item.actor?.email || ''}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="p-3">
                    <div className={`font-semibold text-xs ${item.aksi === 'LOGIN_FAILED' ? 'text-red-700' : 'text-gray-800'}`}>
                      {ACTION_LABELS[item.aksi] || item.aksi}
                    </div>
                    <div className="text-[10px] font-mono text-gray-400">{item.aksi}</div>
                  </td>
                  <td className="p-3 text-xs">
                    <span className="font-semibold text-gray-700">{item.entitas}</span>
                    <div className="text-[10px] font-mono text-gray-400 truncate max-w-[110px]" title={item.entitas_id}>
                      {item.entitas_id}
                    </div>
                  </td>
                  <td className="p-3 text-xs text-gray-700 max-w-xs truncate" title={formatSummaryText(item)}>
                    {formatSummaryText(item)}
                  </td>
                  <td className="p-3 text-xs">
                    {item.device_info || item.session_id ? (
                      <div className="flex flex-col gap-1 items-start">
                        {item.device_info && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-gray-700 font-medium whitespace-nowrap">
                            <span>{getDeviceIcon(item.device_info)}</span>
                            <span>{item.device_info}</span>
                          </span>
                        )}
                        {item.session_id && (
                          <button
                            type="button"
                            onClick={() => setSearchInput(item.session_id)}
                            className="text-[10px] font-mono bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-1.5 py-0.5 rounded transition-colors"
                            title="Klik untuk memfilter aktivitas dari sesi perangkat ini"
                          >
                            SID: {item.session_id}
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="p-3 text-xs font-mono text-gray-500 whitespace-nowrap">
                    {item.ip_address || '-'}
                  </td>
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => setSelectedLog(item)}
                      className="text-blue-600 hover:text-blue-800 text-xs font-semibold px-2 py-1 rounded bg-blue-50 hover:bg-blue-100"
                    >
                      🔍 Detail
                    </button>
                  </td>
                </tr>
              ))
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

      {/* Modal Detail Audit Log */}
      {selectedLog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-3 border-b mb-4">
              <div>
                <h3 className="text-lg font-bold text-gray-800">
                  {ACTION_LABELS[selectedLog.aksi] || selectedLog.aksi}
                </h3>
                <p className="text-xs text-gray-500 font-mono">
                  Log #{selectedLog.id} • {selectedLog.aksi}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedLog(null)} className="text-gray-400 hover:text-gray-700 font-bold text-lg">✕</button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-gray-50 p-3.5 rounded-lg border mb-4">
              <div><span className="text-gray-500">Aktor:</span> <strong>{selectedLog.actor?.nama_lengkap || '-'}</strong></div>
              <div><span className="text-gray-500">Role:</span> <strong>{selectedLog.actor?.role || '-'}</strong></div>
              <div><span className="text-gray-500">Email:</span> <strong>{selectedLog.actor?.email || '-'}</strong></div>
              <div><span className="text-gray-500">IP Address:</span> <strong className="font-mono">{selectedLog.ip_address || '-'}</strong></div>
              <div><span className="text-gray-500">Perangkat:</span> <strong>{selectedLog.device_info || '-'}</strong></div>
              <div><span className="text-gray-500">ID Sesi:</span> <strong className="font-mono">{selectedLog.session_id || '-'}</strong></div>
              <div><span className="text-gray-500">Entitas / ID:</span> <strong className="font-mono">{selectedLog.entitas} / {selectedLog.entitas_id}</strong></div>
              <div><span className="text-gray-500">Waktu:</span> <strong>{selectedLog.created_at ? new Date(selectedLog.created_at).toLocaleString('id-ID') : '-'}</strong></div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                Payload Detail Perubahan
              </h4>
              <pre className="bg-slate-900 text-slate-100 p-4 rounded-lg text-xs overflow-x-auto max-h-72">
                {JSON.stringify(selectedLog.detail_perubahan || {}, null, 2)}
              </pre>
            </div>

            <div className="flex justify-end mt-4 pt-3 border-t">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 font-medium"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AuditLogPanel;
