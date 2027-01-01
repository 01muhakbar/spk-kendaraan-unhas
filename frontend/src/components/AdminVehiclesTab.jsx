import Pagination from './Pagination';
import { ROWS_PER_PAGE, paginateItems } from '../utils/pagination';
import {
  STATUS_OPERASIONAL_META,
  STATUS_OPERASIONAL_OPTIONS,
  formatJenisBbm
} from '../constants/vehicleStandards';

const isStnkIncomplete = (v) =>
  !v.no_rangka || !v.no_mesin || !v.warna || v.isi_silinder == null;

const getStatusBadgeStyle = (status) => {
  const normalized = status || 'AKTIF';
  if (normalized === 'WARNING') {
    return {
      pill: 'bg-[#fef5e2] text-[#a16207]',
      dot: 'bg-[#f59e0b]',
      label: 'Pajak < 30 Hari'
    };
  }
  if (normalized === 'EXPIRED') {
    return {
      pill: 'bg-[#fdeeee] text-[#b91c1c]',
      dot: 'bg-[#dc2626]',
      label: 'Expired'
    };
  }
  return {
    pill: 'bg-[#e9f8f1] text-[#047857]',
    dot: 'bg-[#10b981]',
    label: 'Aktif'
  };
};

const CarSmallIcon = () => (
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
    <path d="M5 11.5 6.7 7c.35-.9 1.2-1.5 2.15-1.5h6.3c.95 0 1.8.6 2.15 1.5l1.7 4.5" />
    <rect x="3.5" y="11.5" width="17" height="5.5" rx="1.75" />
    <path d="M6.5 17v1.75M17.5 17v1.75" />
    <circle cx="7.25" cy="14.25" r="0.85" fill="currentColor" stroke="none" />
    <circle cx="16.75" cy="14.25" r="0.85" fill="currentColor" stroke="none" />
  </svg>
);

const EyeIcon = () => (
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
    <path d="M1.5 12s4-7.5 10.5-7.5S22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EditIcon = () => (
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

const TrashIcon = () => (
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

const AdminVehiclesTab = ({
  vehicles,
  vehicleLiveConnected,
  loading,
  successMsg,
  onClearSuccess,
  vehicleSearchQuery,
  setVehicleSearchQuery,
  vehicleStatusFilter,
  setVehicleStatusFilter,
  vehicleUnitFilter,
  setVehicleUnitFilter,
  vehicleOperationalFilter,
  setVehicleOperationalFilter,
  vehiclePage,
  setVehiclePage,
  vehicleFileInputRef,
  onDownloadTemplate,
  onExportCsv,
  onImportFile,
  onOpenAdd,
  onOpenEdit,
  onOpenDetail,
  onOpenDelete
}) => {
  const vehicleStats = vehicles.reduce(
    (acc, v) => {
      const st = v.status_legalitas || 'AKTIF';
      if (st === 'AKTIF') acc.AKTIF += 1;
      else if (st === 'WARNING') acc.WARNING += 1;
      else if (st === 'EXPIRED') acc.EXPIRED += 1;
      if (isStnkIncomplete(v)) acc.INCOMPLETE_STNK += 1;
      if (v.status_operasional && v.status_operasional !== 'AKTIF') acc.NON_OP += 1;
      return acc;
    },
    { AKTIF: 0, WARNING: 0, EXPIRED: 0, INCOMPLETE_STNK: 0, NON_OP: 0 }
  );

  const availableUnits = [
    ...new Set(vehicles.map((v) => (v.unit_kerja || '').trim()).filter(Boolean))
  ].sort((a, b) => a.localeCompare(b, 'id'));

  const query = (vehicleSearchQuery || '').trim().toLowerCase();
  const filteredVehicles = vehicles.filter((v) => {
    if (vehicleStatusFilter === 'INCOMPLETE_STNK' && !isStnkIncomplete(v)) return false;
    if (
      ['AKTIF', 'WARNING', 'EXPIRED'].includes(vehicleStatusFilter) &&
      (v.status_legalitas || 'AKTIF') !== vehicleStatusFilter
    ) {
      return false;
    }
    if (vehicleUnitFilter && (v.unit_kerja || '') !== vehicleUnitFilter) return false;
    if (vehicleOperationalFilter) {
      const opStatus = v.status_operasional || 'AKTIF';
      if (vehicleOperationalFilter === 'NON_AKTIF_ALL') {
        if (opStatus === 'AKTIF') return false;
      } else if (opStatus !== vehicleOperationalFilter) {
        return false;
      }
    }
    if (!query) return true;
    return (
      (v.nomor_polisi || '').toLowerCase().includes(query) ||
      (v.merek_type || '').toLowerCase().includes(query) ||
      (v.jenis_kendaraan || '').toLowerCase().includes(query) ||
      (v.unit_kerja || '').toLowerCase().includes(query) ||
      (v.kode_aset || '').toLowerCase().includes(query) ||
      (v.tahun_pembuatan != null && String(v.tahun_pembuatan).includes(query)) ||
      (v.nama_sopir || '').toLowerCase().includes(query) ||
      (v.model || '').toLowerCase().includes(query) ||
      (v.warna || '').toLowerCase().includes(query) ||
      (v.no_rangka || '').toLowerCase().includes(query) ||
      (v.no_mesin || '').toLowerCase().includes(query)
    );
  });

  const { items: currentVehicles, currentPage: safeVehiclePage } = paginateItems(
    filteredVehicles,
    vehiclePage,
    ROWS_PER_PAGE
  );
  const hasVehicleFilter = Boolean(
    vehicleSearchQuery || vehicleStatusFilter || vehicleUnitFilter || vehicleOperationalFilter
  );

  const resetAllFilters = () => {
    setVehicleSearchQuery('');
    setVehicleStatusFilter('');
    setVehicleUnitFilter('');
    setVehicleOperationalFilter('');
    setVehiclePage(1);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {successMsg && (
        <div
          role="status"
          className="rounded-xl bg-[#e9f8f1] border border-[#b7e7d0] px-4 py-3 text-[13px] text-[#065f46] flex items-center justify-between gap-3 shadow-2xs"
        >
          <div>
            <span className="font-bold">Berhasil: </span>
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={onClearSuccess}
            aria-label="Tutup pemberitahuan"
            className="cursor-pointer text-[#047857] hover:text-[#064e3b] font-bold text-lg leading-none shrink-0 px-1"
          >
            &times;
          </button>
        </div>
      )}

      {/* 3 Summary KPI Cards */}
      <section aria-label="Ringkasan kendaraan dinas" className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            setVehicleStatusFilter('');
            setVehiclePage(1);
          }}
          className={`cursor-pointer bg-white rounded-2xl border px-3.5 py-3 sm:px-5 sm:py-4 text-left shadow-[0_1px_3px_rgba(15,29,56,0.03)] transition-colors ${
            !vehicleStatusFilter
              ? 'border-[#c8d8f5] ring-1 ring-[#2451b8]/15'
              : 'border-[#e3eaf5] hover:border-[#cddaf0]'
          }`}
        >
          <span className="block text-[11.5px] sm:text-[12.5px] font-medium text-[#55657d] truncate">
            Total kendaraan
          </span>
          <span className="block mt-1 text-[22px] sm:text-[26px] font-bold text-[#0f1d38] leading-tight tabular-nums">
            {vehicles.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setVehicleStatusFilter(vehicleStatusFilter === 'AKTIF' ? '' : 'AKTIF');
            setVehiclePage(1);
          }}
          className={`cursor-pointer bg-white rounded-2xl border px-3.5 py-3 sm:px-5 sm:py-4 text-left shadow-[0_1px_3px_rgba(15,29,56,0.03)] transition-colors ${
            vehicleStatusFilter === 'AKTIF'
              ? 'border-[#86efac] ring-1 ring-[#10b981]/20'
              : 'border-[#e3eaf5] hover:border-[#cddaf0]'
          }`}
        >
          <span className="block text-[11.5px] sm:text-[12.5px] font-medium text-[#55657d] truncate">
            Aktif
          </span>
          <span className="block mt-1 text-[22px] sm:text-[26px] font-bold text-[#047857] leading-tight tabular-nums">
            {vehicleStats.AKTIF}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setVehicleStatusFilter(vehicleStatusFilter === 'EXPIRED' ? '' : 'EXPIRED');
            setVehiclePage(1);
          }}
          className={`cursor-pointer bg-white rounded-2xl border px-3.5 py-3 sm:px-5 sm:py-4 text-left shadow-[0_1px_3px_rgba(15,29,56,0.03)] transition-colors ${
            vehicleStatusFilter === 'EXPIRED'
              ? 'border-[#fca5a5] ring-1 ring-[#dc2626]/20'
              : 'border-[#e3eaf5] hover:border-[#cddaf0]'
          }`}
        >
          <span className="block text-[11.5px] sm:text-[12.5px] font-medium text-[#55657d] truncate">
            Expired
          </span>
          <span className="block mt-1 text-[22px] sm:text-[26px] font-bold text-[#b91c1c] leading-tight tabular-nums">
            {vehicleStats.EXPIRED}
          </span>
        </button>
      </section>

      {/* Main Panel (Card on Desktop, Open Flow on Mobile) */}
      <section
        aria-labelledby="data-kendaraan-heading"
        className="md:bg-white md:rounded-2xl md:border md:border-[#e3eaf5] md:shadow-[0_2px_10px_-4px_rgba(15,29,56,0.06)] md:p-5 lg:p-6"
      >
        <input
          type="file"
          accept=".csv"
          className="hidden"
          ref={vehicleFileInputRef}
          onChange={onImportFile}
          disabled={loading}
        />

        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-3.5">
          <div className="flex items-center justify-between lg:justify-start gap-2.5">
            <h2
              id="data-kendaraan-heading"
              className="text-[18px] sm:text-[20px] font-bold text-[#0f1d38] tracking-[-0.015em]"
            >
              Data Kendaraan Dinas
            </h2>
            <span
              className={`lg:hidden inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 ${
                vehicleLiveConnected
                  ? 'bg-[#e9f8f1] text-[#047857] border-[#cdeee0]'
                  : 'bg-[#f1f5f9] text-[#64748b] border-[#e2e8f0]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  vehicleLiveConnected ? 'bg-[#10b981] animate-pulse' : 'bg-[#94a3b8]'
                }`}
              />
              {vehicleLiveConnected ? 'Live Sync' : 'Connecting...'}
            </span>
          </div>

          {/* Action Buttons: Mobile stacks primary full-width then 3-col CSV; Desktop single row with Live Sync */}
          <div className="flex flex-col md:flex-row md:flex-wrap md:items-center gap-2">
            <span
              className={`hidden lg:inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 ${
                vehicleLiveConnected
                  ? 'bg-[#e9f8f1] text-[#047857] border-[#cdeee0]'
                  : 'bg-[#f1f5f9] text-[#64748b] border-[#e2e8f0]'
              }`}
              title={
                vehicleLiveConnected
                  ? 'Terhubung ke sinkronisasi real-time Master Kendaraan (SSE)'
                  : 'Menyambungkan pembaruan otomatis...'
              }
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  vehicleLiveConnected ? 'bg-[#10b981] animate-pulse' : 'bg-[#94a3b8]'
                }`}
              />
              {vehicleLiveConnected ? 'Live Sync' : 'Connecting...'}
            </span>

            {/* Primary CTA on top for Mobile, on right for Desktop */}
            <button
              type="button"
              onClick={onOpenAdd}
              className="cursor-pointer md:order-last w-full md:w-auto min-h-[42px] md:min-h-[36px] px-4 py-2 md:py-1.5 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] active:bg-[#15347d] text-white text-[13.5px] md:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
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
              <span>Tambah Kendaraan</span>
            </button>

            {/* 3 CSV Utility Buttons */}
            <div className="grid grid-cols-3 md:flex md:items-center gap-2">
              <button
                type="button"
                onClick={onDownloadTemplate}
                className="cursor-pointer min-h-[38px] md:min-h-[36px] px-2.5 md:px-3 py-1.5 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#182640] border border-[#d6dfec] text-[11.5px] md:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-3.5 h-3.5 text-[#55657d] shrink-0"
                  aria-hidden="true"
                >
                  <path d="M11.5 3.5H6a1.5 1.5 0 0 0-1.5 1.5v10A1.5 1.5 0 0 0 6 16.5h8a1.5 1.5 0 0 0 1.5-1.5V7.5l-4-4Z" />
                  <path d="M11.5 3.5v4h4M7.5 11h5M7.5 13.5h3.5" />
                </svg>
                <span>Template CSV</span>
              </button>

              <button
                type="button"
                onClick={() => onExportCsv(hasVehicleFilter ? filteredVehicles : vehicles)}
                title={
                  hasVehicleFilter
                    ? `Export ${filteredVehicles.length} kendaraan sesuai filter aktif`
                    : `Export semua ${vehicles.length} kendaraan ke CSV`
                }
                className="cursor-pointer min-h-[38px] md:min-h-[36px] px-2.5 md:px-3 py-1.5 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#182640] border border-[#d6dfec] text-[11.5px] md:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-3.5 h-3.5 text-[#55657d] shrink-0"
                  aria-hidden="true"
                >
                  <path d="M10 3.5v8.5M6.75 8.75 10 12l3.25-3.25M4 14.5v1a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-1" />
                </svg>
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => vehicleFileInputRef.current?.click()}
                title="Impor kendaraan baru dari CSV (duplikat otomatis dilewati agar data lama tetap aman)"
                className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 min-h-[38px] md:min-h-[36px] px-2.5 md:px-3 py-1.5 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#182640] border border-[#d6dfec] text-[11.5px] md:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-3.5 h-3.5 text-[#55657d] shrink-0"
                  aria-hidden="true"
                >
                  <path d="M10 12V3.5M6.75 6.75 10 3.5l3.25 3.25M4 14.5v1a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-1" />
                </svg>
                <span>Import CSV</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filter Pills + Search/Selects (Mobile: Search first, Pills second; Desktop: Pills first, Search second) */}
        <div className="flex flex-col gap-3 mb-4">
          {/* Quick Status Pills */}
          <div className="order-2 md:order-1 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setVehicleStatusFilter('');
                setVehiclePage(1);
              }}
              className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
                !vehicleStatusFilter
                  ? 'bg-[#1f4bb3] text-white border-[#1f4bb3] shadow-2xs'
                  : 'bg-[#eef3fb] hover:bg-[#e3ecfa] text-[#334155] border-[#dde6f5]'
              }`}
            >
              Semua ({vehicles.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setVehicleStatusFilter(vehicleStatusFilter === 'AKTIF' ? '' : 'AKTIF');
                setVehiclePage(1);
              }}
              className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
                vehicleStatusFilter === 'AKTIF'
                  ? 'bg-[#059669] text-white border-[#059669] shadow-2xs'
                  : 'bg-[#e9f8f1] hover:bg-[#d8f3e6] text-[#047857] border-[#cdeee0]'
              }`}
            >
              Aktif ({vehicleStats.AKTIF})
            </button>

            <button
              type="button"
              onClick={() => {
                setVehicleStatusFilter(vehicleStatusFilter === 'WARNING' ? '' : 'WARNING');
                setVehiclePage(1);
              }}
              className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
                vehicleStatusFilter === 'WARNING'
                  ? 'bg-[#d97706] text-white border-[#d97706] shadow-2xs'
                  : 'bg-[#fef5e2] hover:bg-[#fdebcb] text-[#a16207] border-[#fae5b8]'
              }`}
            >
              Pajak &lt; 30 Hari ({vehicleStats.WARNING})
            </button>

            <button
              type="button"
              onClick={() => {
                setVehicleStatusFilter(vehicleStatusFilter === 'EXPIRED' ? '' : 'EXPIRED');
                setVehiclePage(1);
              }}
              className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
                vehicleStatusFilter === 'EXPIRED'
                  ? 'bg-[#dc2626] text-white border-[#dc2626] shadow-2xs'
                  : 'bg-[#fdeeee] hover:bg-[#fbdcdc] text-[#b91c1c] border-[#f9d2d2]'
              }`}
            >
              Expired ({vehicleStats.EXPIRED})
            </button>

            <button
              type="button"
              onClick={() => {
                setVehicleStatusFilter(
                  vehicleStatusFilter === 'INCOMPLETE_STNK' ? '' : 'INCOMPLETE_STNK'
                );
                setVehiclePage(1);
              }}
              title="Kendaraan yang Warna, Isi Silinder, No. Rangka, atau No. Mesin-nya belum lengkap"
              className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
                vehicleStatusFilter === 'INCOMPLETE_STNK'
                  ? 'bg-[#334155] text-white border-[#334155] shadow-2xs'
                  : 'bg-[#eef2f8] hover:bg-[#e2e9f4] text-[#334155] border-[#dce4f0]'
              }`}
            >
              STNK Belum Lengkap ({vehicleStats.INCOMPLETE_STNK})
            </button>

            {vehicleStats.NON_OP > 0 && (
              <button
                type="button"
                onClick={() => {
                  setVehicleOperationalFilter(
                    vehicleOperationalFilter === 'NON_AKTIF_ALL' ? '' : 'NON_AKTIF_ALL'
                  );
                  setVehiclePage(1);
                }}
                className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
                  vehicleOperationalFilter === 'NON_AKTIF_ALL'
                    ? 'bg-[#7c3aed] text-white border-[#7c3aed] shadow-2xs'
                    : 'bg-[#f3eeff] hover:bg-[#e8deff] text-[#6d28d9] border-[#e2d6fe]'
                }`}
              >
                Non-Operasional ({vehicleStats.NON_OP})
              </button>
            )}
          </div>

          {/* Search Input & Filter Selects */}
          <div className="order-1 md:order-2 flex flex-col md:flex-row gap-2.5 items-stretch md:items-center">
            <div className="relative flex-1 min-w-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4 text-[#7a8ba8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                <circle cx="9" cy="9" r="5.5" />
                <path d="m13.5 13.5 3.5 3.5" />
              </svg>
              <input
                type="text"
                aria-label="Cari kendaraan dinas"
                placeholder="Cari no. polisi, merek, unit kerja, kode aset, sopir, rangka..."
                className="w-full min-h-[42px] md:min-h-[40px] pl-10 pr-9 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13.5px] text-[#0f1d38] placeholder:text-[#8495ad] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15 transition-colors"
                value={vehicleSearchQuery}
                onChange={(e) => {
                  setVehicleSearchQuery(e.target.value);
                  setVehiclePage(1);
                }}
              />
              {vehicleSearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setVehicleSearchQuery('');
                    setVehiclePage(1);
                  }}
                  title="Hapus pencarian"
                  aria-label="Hapus pencarian"
                  className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7a8ba8] hover:text-[#182640] p-1 rounded-full hover:bg-[#f1f5fb] transition-colors"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="w-3.5 h-3.5"
                    aria-hidden="true"
                  >
                    <path d="M5.5 5.5 14.5 14.5M14.5 5.5l-9 9" />
                  </svg>
                </button>
              )}
            </div>

            {availableUnits.length > 0 && (
              <select
                aria-label="Filter Unit Kerja"
                value={vehicleUnitFilter}
                onChange={(e) => {
                  setVehicleUnitFilter(e.target.value);
                  setVehiclePage(1);
                }}
                className="cursor-pointer min-h-[42px] md:min-h-[40px] px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13px] font-medium text-[#182640] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15 md:max-w-[210px]"
              >
                <option value="">Semua Unit Kerja</option>
                {availableUnits.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter Status Operasional"
              value={vehicleOperationalFilter}
              onChange={(e) => {
                setVehicleOperationalFilter(e.target.value);
                setVehiclePage(1);
              }}
              className="cursor-pointer min-h-[42px] md:min-h-[40px] px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13px] font-semibold text-[#182640] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15 md:w-[195px]"
            >
              <option value="">Semua Operasional</option>
              {STATUS_OPERASIONAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Mobile Vehicle Cards (< md) */}
        <div className="md:hidden space-y-2.5">
          {currentVehicles.length === 0 ? (
            <div className="p-6 text-center bg-white rounded-2xl border border-[#e3eaf5]">
              {hasVehicleFilter ? (
                <div className="flex flex-col items-center gap-2">
                  <p className="font-semibold text-[13.5px] text-[#0f1d38]">
                    Tidak ada kendaraan yang sesuai dengan filter
                    {vehicleSearchQuery ? ` "${vehicleSearchQuery}"` : ''}.
                  </p>
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="cursor-pointer mt-1 text-[12.5px] font-semibold text-[#1f4bb3] hover:underline"
                  >
                    Reset Filter &amp; Pencarian
                  </button>
                </div>
              ) : (
                <p className="text-[13.5px] text-[#55657d]">Belum ada data kendaraan dinas.</p>
              )}
            </div>
          ) : (
            currentVehicles.map((v) => {
              const statusMeta = getStatusBadgeStyle(v.status_legalitas);
              const opStatus = v.status_operasional || 'AKTIF';
              const opMeta = STATUS_OPERASIONAL_META[opStatus] || STATUS_OPERASIONAL_META.AKTIF;
              const subLineParts = [
                v.jenis_kendaraan,
                v.model,
                v.unit_kerja || v.nama_sopir || '–'
              ].filter(Boolean);

              return (
                <article
                  key={v.id}
                  className="bg-white rounded-2xl border border-[#e3eaf5] px-3.5 py-3 shadow-[0_1px_2px_rgba(15,29,56,0.03)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center shrink-0">
                        <CarSmallIcon />
                      </span>
                      <span className="font-bold text-[14.5px] text-[#0f1d38] uppercase tracking-tight truncate">
                        {v.nomor_polisi}
                      </span>
                      {opStatus !== 'AKTIF' && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${opMeta.badge}`}
                        >
                          {opMeta.label}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap ${statusMeta.pill}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dot}`} />
                        <span>{statusMeta.label}</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => onOpenDetail(v)}
                        title="Detail Aset, Legalitas & STNK"
                        aria-label={`Detail STNK ${v.nomor_polisi}`}
                        className="cursor-pointer w-7 h-7 rounded-lg text-[#55657d] hover:text-[#1f4bb3] hover:bg-[#edf3ff] inline-flex items-center justify-center transition-colors"
                      >
                        <EyeIcon />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenEdit(v)}
                        title="Edit Data Kendaraan"
                        aria-label={`Edit ${v.nomor_polisi}`}
                        className="cursor-pointer w-7 h-7 rounded-lg text-[#55657d] hover:text-[#047857] hover:bg-[#e9f8f1] inline-flex items-center justify-center transition-colors"
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDelete(v)}
                        title="Hapus Kendaraan"
                        aria-label={`Hapus ${v.nomor_polisi}`}
                        className="cursor-pointer w-7 h-7 rounded-lg text-[#55657d] hover:text-[#b91c1c] hover:bg-[#fdeeee] inline-flex items-center justify-center transition-colors"
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>

                  <p className="mt-1.5 text-[13px] font-bold text-[#0f1d38] uppercase leading-snug">
                    {v.merek_type || '–'}
                    {v.tahun_pembuatan ? ` (${v.tahun_pembuatan})` : ''}
                  </p>

                  <p className="mt-0.5 text-[11.5px] text-[#64748b] leading-snug">
                    {subLineParts.join(' · ')}
                  </p>
                </article>
              );
            })
          )}
        </div>

        {/* Desktop Table (>= md) */}
        <div
          tabIndex={0}
          role="region"
          aria-label="Tabel Data Kendaraan Dinas"
          className="hidden md:block overflow-x-auto rounded-xl border border-[#e6ecf5]"
        >
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f4f7fc] border-b border-[#e6ecf5] text-[12px] font-semibold text-[#475569]">
                <th scope="col" className="py-3 px-4 whitespace-nowrap">
                  No. Polisi
                </th>
                <th scope="col" className="py-3 px-4 whitespace-nowrap">
                  Merek / Tahun
                </th>
                <th scope="col" className="py-3 px-4 whitespace-nowrap">
                  Jenis / Model
                </th>
                <th scope="col" className="py-3 px-4 whitespace-nowrap">
                  Unit Kerja &amp; Sopir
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
              {currentVehicles.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-6 text-center text-[#55657d]">
                    {hasVehicleFilter ? (
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <p className="font-semibold text-[#0f1d38]">
                          Tidak ada kendaraan yang sesuai dengan filter
                          {vehicleSearchQuery ? ` "${vehicleSearchQuery}"` : ''}.
                        </p>
                        <p className="text-[12px] text-[#64748b]">
                          Coba periksa kata kunci Nomor Polisi, Merek, Unit Kerja, Kode Aset,
                          Sopir, atau Rangka.
                        </p>
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="cursor-pointer mt-2 text-[12.5px] font-semibold text-[#1f4bb3] hover:underline"
                        >
                          Reset Filter &amp; Pencarian
                        </button>
                      </div>
                    ) : (
                      <p>Belum ada data kendaraan dinas.</p>
                    )}
                  </td>
                </tr>
              ) : (
                currentVehicles.map((v, idx) => {
                  const statusMeta = getStatusBadgeStyle(v.status_legalitas);
                  const opStatus = v.status_operasional || 'AKTIF';
                  const opMeta = STATUS_OPERASIONAL_META[opStatus] || STATUS_OPERASIONAL_META.AKTIF;
                  return (
                    <tr
                      key={v.id}
                      className={`transition-colors hover:bg-[#f5f8ff] ${
                        idx % 2 === 1 ? 'bg-[#fafcff]' : 'bg-white'
                      }`}
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap align-middle">
                        <div className="font-bold uppercase text-[#0f1d38]">{v.nomor_polisi}</div>
                        {v.kode_aset && (
                          <div className="text-[11px] font-mono text-[#64748b] mt-0.5">
                            {v.kode_aset}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-middle text-[#334155]">
                        <div className="font-medium text-[#1e293b]">{v.merek_type || '–'}</div>
                        {(v.tahun_pembuatan || v.jenis_bbm) && (
                          <div className="text-[11.5px] text-[#64748b] mt-0.5">
                            {v.tahun_pembuatan || ''}
                            {v.tahun_pembuatan && v.jenis_bbm ? ' · ' : ''}
                            {v.jenis_bbm ? formatJenisBbm(v.jenis_bbm) : ''}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-middle text-[#475569]">
                        <span>{v.jenis_kendaraan || '–'}</span>
                        {v.model && <span className="text-[#64748b]"> &middot; {v.model}</span>}
                      </td>

                      <td className="py-3.5 px-4 align-middle text-[#475569]">
                        {v.unit_kerja && (
                          <div className="font-medium text-[#1e293b]">{v.unit_kerja}</div>
                        )}
                        <div className={v.unit_kerja ? 'text-[12px] text-[#64748b]' : ''}>
                          {v.nama_sopir || <span className="text-[#94a3b8]">–</span>}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-semibold whitespace-nowrap ${statusMeta.pill}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dot}`} />
                            <span>{statusMeta.label}</span>
                          </span>
                          {opStatus !== 'AKTIF' && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border whitespace-nowrap ${opMeta.badge}`}
                            >
                              {opMeta.label}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap align-middle">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(v)}
                            title="Detail Aset, Legalitas & STNK"
                            aria-label={`Detail STNK ${v.nomor_polisi}`}
                            className="cursor-pointer w-8 h-8 rounded-lg text-[#55657d] hover:text-[#1f4bb3] hover:bg-[#edf3ff] inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                          >
                            <EyeIcon />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenEdit(v)}
                            title="Edit Data Kendaraan"
                            aria-label={`Edit ${v.nomor_polisi}`}
                            className="cursor-pointer w-8 h-8 rounded-lg text-[#55657d] hover:text-[#047857] hover:bg-[#e9f8f1] inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                          >
                            <EditIcon />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDelete(v)}
                            title="Hapus Kendaraan (dilindungi jika masih memiliki riwayat)"
                            aria-label={`Hapus ${v.nomor_polisi}`}
                            className="cursor-pointer w-8 h-8 rounded-lg text-[#55657d] hover:text-[#b91c1c] hover:bg-[#fdeeee] inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                          >
                            <TrashIcon />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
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
          compactMobile
          filterSuffix={
            hasVehicleFilter ? (
              <span className="text-xs text-[#64748b] ml-1">
                (difilter dari total {vehicles.length} kendaraan)
              </span>
            ) : null
          }
        />
      </section>
    </div>
  );
};

export default AdminVehiclesTab;
