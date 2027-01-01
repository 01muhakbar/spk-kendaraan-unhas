import { useEffect, useId, useRef, useState } from 'react';
import {
  STATUS_OPERASIONAL_META,
  formatJenisBbm,
  formatStatusOperasional,
  getVehicleAgeLabel
} from '../constants/vehicleStandards';

const TABS = [
  { id: 'pajak', label: 'Pajak' },
  { id: 'operasional', label: 'Operasional' },
  { id: 'stnk', label: 'Identitas STNK' }
];

const formatJumlahRoda = (vehicle) => {
  if (vehicle.jumlah_roda === 2) return 'Roda 2 (dua)';
  if (vehicle.jumlah_roda === 6) return 'Roda 6 (enam)';
  if (vehicle.jumlah_roda === 3) return 'Roda 3 (tiga)';
  if (vehicle.jumlah_roda === 10) return 'Roda 10 (sepuluh)';
  if (vehicle.jumlah_roda) {
    return `Roda ${vehicle.jumlah_roda} (${vehicle.jumlah_roda === 4 ? 'empat' : vehicle.jumlah_roda})`;
  }
  const jenis = (vehicle.jenis_kendaraan || '').toLowerCase();
  if (jenis.includes('motor')) return 'Roda 2 (dua)';
  if (jenis.includes('bus') || jenis.includes('truk')) return 'Roda 6 (enam)';
  return 'Roda 4 (empat)';
};

const getLegalitasMeta = (status) => {
  const normalized = status || 'AKTIF';
  if (normalized === 'WARNING') {
    return {
      dot: 'bg-[#f59e0b]',
      heroPill: 'bg-white text-[#b45309]',
      cardPill: 'bg-[#fef5e2] text-[#a16207] border border-[#fae5b8]',
      label: 'Pajak < 30 Hari',
      upperLabel: 'PAJAK < 30 HARI'
    };
  }
  if (normalized === 'EXPIRED') {
    return {
      dot: 'bg-[#dc2626]',
      heroPill: 'bg-white text-[#b91c1c]',
      cardPill: 'bg-[#fdeeee] text-[#b91c1c] border border-[#f9d2d2]',
      label: 'Expired',
      upperLabel: 'EXPIRED'
    };
  }
  return {
    dot: 'bg-[#10b981]',
    heroPill: 'bg-white text-[#047857]',
    cardPill: 'bg-[#e9f8f1] text-[#047857] border border-[#cdeee0]',
    label: 'Aktif',
    upperLabel: 'AKTIF'
  };
};

const CarIcon = ({ className = 'w-5 h-5' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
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

const ShieldCheckIcon = ({ className = 'w-4 h-4' }) => (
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
    <path d="M12 3.5 19.5 6.5v5.5c0 4.6-3.1 7.9-7.5 9.5-4.4-1.6-7.5-4.9-7.5-9.5V6.5L12 3.5Z" />
    <path d="m9.2 12.2 1.9 1.9 3.8-4" />
  </svg>
);

const DocIcon = ({ className = 'w-4 h-4' }) => (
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
    <path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5L14 3.5Z" />
    <path d="M14 3.5v5h5M8.5 13h7M8.5 16.5h4.5" />
  </svg>
);

const KeyValueRow = ({ label, value, mono = false }) => (
  <div className="flex items-start justify-between gap-4 py-1.5">
    <span className="text-[12.5px] text-[#55657d] shrink-0">{label}</span>
    <span
      className={`text-[13px] font-bold text-[#0f1d38] text-right break-words ${
        mono ? 'font-mono' : ''
      }`}
    >
      {value || '–'}
    </span>
  </div>
);

const VehicleDetailDrawer = ({
  isOpen,
  vehicle,
  drawerNotice = '',
  onClose,
  onEdit,
  onCetakSamsat,
  onSetDrawerNotice
}) => {
  const dialogRef = useRef(null);
  const pressedOutsideRef = useRef(false);
  const tabRefs = useRef({});
  const titleId = useId();
  const currentKey = isOpen && vehicle ? `${vehicle.id ?? vehicle.nomor_polisi}` : null;
  const [tabState, setTabState] = useState({ key: null, tab: 'pajak' });
  const activeSubTab = tabState.key === currentKey ? tabState.tab : 'pajak';
  const setActiveSubTab = (tab) => setTabState({ key: currentKey, tab });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && vehicle) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen, vehicle]);

  const isPointerOutside = (e) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  const handlePointerDown = (e) => {
    pressedOutsideRef.current = isPointerOutside(e);
  };

  const handlePointerUp = (e) => {
    if (pressedOutsideRef.current && isPointerOutside(e)) {
      onClose();
    }
    pressedOutsideRef.current = false;
  };

  const handleTabKeyDown = (e, idx) => {
    let nextIdx = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const nextId = TABS[nextIdx].id;
      setActiveSubTab(nextId);
      tabRefs.current[nextId]?.focus();
    }
  };

  const missingStnkFields = [];
  if (vehicle) {
    if (!vehicle.warna) missingStnkFields.push('warna');
    if (vehicle.isi_silinder == null) missingStnkFields.push('isi silinder (cc)');
    if (!vehicle.no_rangka) missingStnkFields.push('nomor rangka');
    if (!vehicle.no_mesin) missingStnkFields.push('nomor mesin');
  }
  const stnkIncomplete = missingStnkFields.length > 0;
  const legalitasMeta = getLegalitasMeta(vehicle?.status_legalitas);
  const opStatusKey = vehicle?.status_operasional || 'AKTIF';
  const opMeta = STATUS_OPERASIONAL_META[opStatusKey] || STATUS_OPERASIONAL_META.AKTIF;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      className="ml-auto mr-0 my-0 p-0 h-dvh max-h-dvh w-full max-w-full sm:w-[460px] md:w-[500px] bg-[#f8fafd] border-0 sm:border-l sm:border-[#dfe7f3] shadow-2xl overflow-hidden backdrop:bg-[#09152f]/45 backdrop:backdrop-blur-[1.5px]"
    >
      {isOpen && vehicle && (
        <div className="flex flex-col h-dvh bg-[#f8fafd]">
          {/* Sticky Top Bar */}
          <div className="px-4 sm:px-5 py-3.5 bg-white border-b border-[#e6ecf5] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[12.5px] font-semibold text-[#182640] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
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
                <span className="sm:hidden">Kembali</span>
                <span className="hidden sm:inline">Master kendaraan</span>
              </button>
              <span className="text-[11px] font-bold uppercase tracking-[0.11em] text-[#55657d] truncate">
                Detail Legalitas &amp; STNK
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel detail kendaraan"
              className="hidden sm:inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[12.5px] font-semibold text-[#334155] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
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
              <span>Tutup</span>
            </button>
          </div>

          {/* Navy Vehicle Identity Header Card */}
          <div className="px-4 sm:px-5 pt-4 pb-3 bg-white border-b border-[#eef2f8] shrink-0">
            <div
              className="rounded-2xl px-4 py-3.5 text-white flex items-center justify-between gap-3 shadow-[0_8px_20px_-10px_rgba(9,24,60,0.55)]"
              style={{
                background: 'linear-gradient(125deg, #0b1c43 0%, #132c63 100%)'
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/12 border border-white/15 flex items-center justify-center text-[#c7dafc] shrink-0">
                  <CarIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h1
                    id={titleId}
                    className="text-[19px] sm:text-[20px] font-bold text-white uppercase tracking-[-0.015em] leading-tight truncate"
                  >
                    {vehicle.nomor_polisi}
                  </h1>
                  <p className="text-[11.5px] text-[#b4c8ec] uppercase mt-0.5 truncate">
                    {vehicle.merek_type || '–'}
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-bold whitespace-nowrap shrink-0 shadow-xs ${legalitasMeta.heroPill}`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${legalitasMeta.dot}`} />
                <span>{legalitasMeta.label}</span>
              </span>
            </div>

            {/* 3 Segmented Tabs */}
            <div
              role="tablist"
              aria-label="Bagian detail kendaraan"
              className="mt-3.5 p-1 rounded-xl bg-[#eef3fb] grid grid-cols-3 gap-1"
            >
              {TABS.map((tab, idx) => {
                const selected = activeSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => { tabRefs.current[tab.id] = el; }}
                    id={`${titleId}-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    tabIndex={selected ? 0 : -1}
                    aria-selected={selected}
                    onClick={() => setActiveSubTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={`cursor-pointer relative py-2 px-2 rounded-lg text-[12.5px] sm:text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
                      selected
                        ? 'bg-[#1f4bb3] text-white font-semibold shadow-xs border-b-2 border-[#16388c]'
                        : 'text-[#4a5d7a] hover:text-[#0f1d38] font-medium border-b-2 border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Tab Panels */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
            {/* TAB 1: PAJAK */}
            <div
              role="tabpanel"
              aria-labelledby={`${titleId}-tab-pajak`}
              hidden={activeSubTab !== 'pajak'}
              tabIndex={activeSubTab === 'pajak' ? 0 : undefined}
              className="space-y-3.5 focus:outline-none"
            >
              {/* Card Status Pajak & Legalitas */}
              <div className="bg-white rounded-2xl border border-[#e3eaf5] p-4 shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#eef2f8]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center shrink-0">
                      <ShieldCheckIcon />
                    </span>
                    <h2 className="text-[14.5px] font-bold text-[#0f1d38] truncate">
                      Status pajak &amp; legalitas
                    </h2>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${legalitasMeta.cardPill}`}
                  >
                    {legalitasMeta.upperLabel}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-3.5">
                  <div className="rounded-xl bg-[#f5f8fd] border border-[#ebf0f8] px-3.5 py-3">
                    <span className="block text-[11.5px] font-medium text-[#64748b]">
                      Jatuh Tempo Pajak (1 Thn)
                    </span>
                    <span className="block mt-1 text-[14px] font-bold text-[#0f1d38] tabular-nums">
                      {vehicle.tgl_jatuh_tempo_pajak || '–'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#f5f8fd] border border-[#ebf0f8] px-3.5 py-3">
                    <span className="block text-[11.5px] font-medium text-[#64748b]">
                      Jatuh Tempo STNK (5 Thn)
                    </span>
                    <span className="block mt-1 text-[14px] font-bold text-[#0f1d38] tabular-nums">
                      {vehicle.tgl_jatuh_tempo_stnk || '–'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card Ringkasan Data Operasional & Aset */}
              <div className="bg-white rounded-2xl border border-[#e3eaf5] p-4 shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
                <div className="flex items-center gap-2.5 pb-3 border-b border-[#eef2f8]">
                  <span className="w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center shrink-0">
                    <CarIcon className="w-4 h-4" />
                  </span>
                  <h2 className="text-[14.5px] font-bold text-[#0f1d38]">
                    Data operasional &amp; aset
                  </h2>
                </div>
                <div className="mt-2.5 divide-y divide-[#f3f6fb]">
                  <KeyValueRow label="Nomor Polisi" value={vehicle.nomor_polisi} />
                  <KeyValueRow label="Merek / Type" value={vehicle.merek_type} />
                  <KeyValueRow label="Jenis Kendaraan" value={vehicle.jenis_kendaraan} />
                  <KeyValueRow label="Pengguna / Sopir" value={vehicle.nama_sopir} />
                </div>
              </div>
            </div>

            {/* TAB 2: OPERASIONAL */}
            <div
              role="tabpanel"
              aria-labelledby={`${titleId}-tab-operasional`}
              hidden={activeSubTab !== 'operasional'}
              tabIndex={activeSubTab === 'operasional' ? 0 : undefined}
              className="focus:outline-none"
            >
              <div className="bg-white rounded-2xl border border-[#e3eaf5] p-4 shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#eef2f8]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center shrink-0">
                      <CarIcon className="w-4 h-4" />
                    </span>
                    <h2 className="text-[14.5px] font-bold text-[#0f1d38] truncate">
                      Data operasional &amp; aset
                    </h2>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-bold border whitespace-nowrap shrink-0 ${opMeta.badge}`}
                  >
                    {formatStatusOperasional(vehicle.status_operasional)}
                  </span>
                </div>

                <div className="mt-2.5 divide-y divide-[#f3f6fb]">
                  <KeyValueRow label="Nomor Polisi" value={vehicle.nomor_polisi} />
                  <KeyValueRow label="Kode Aset / BMN" value={vehicle.kode_aset} mono />
                  <KeyValueRow label="Merek / Type" value={vehicle.merek_type} />
                  <KeyValueRow label="Jenis Kendaraan" value={vehicle.jenis_kendaraan} />
                  <KeyValueRow
                    label="Tahun / Usia Aset"
                    value={
                      vehicle.tahun_pembuatan
                        ? `${vehicle.tahun_pembuatan} (${getVehicleAgeLabel(vehicle.tahun_pembuatan)})`
                        : '–'
                    }
                  />
                  <KeyValueRow label="Jenis BBM" value={vehicle.jenis_bbm ? formatJenisBbm(vehicle.jenis_bbm) : '–'} />
                  <KeyValueRow label="Unit Kerja / Fakultas" value={vehicle.unit_kerja} />
                  <KeyValueRow label="Pengguna / Sopir" value={vehicle.nama_sopir} />
                </div>
              </div>
            </div>

            {/* TAB 3: IDENTITAS STNK */}
            <div
              role="tabpanel"
              aria-labelledby={`${titleId}-tab-stnk`}
              hidden={activeSubTab !== 'stnk'}
              tabIndex={activeSubTab === 'stnk' ? 0 : undefined}
              className="focus:outline-none"
            >
              <div className="bg-white rounded-2xl border border-[#e3eaf5] p-4 shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
                <div className="flex items-center gap-2.5 pb-3 border-b border-[#eef2f8]">
                  <span className="w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center shrink-0">
                    <DocIcon />
                  </span>
                  <h2 className="text-[14.5px] font-bold text-[#0f1d38]">
                    Identitas legal (STNK)
                  </h2>
                </div>

                <div className="mt-2.5 divide-y divide-[#f3f6fb]">
                  <KeyValueRow label="Model" value={vehicle.model} />
                  <KeyValueRow label="Warna" value={vehicle.warna} />
                  <KeyValueRow
                    label="Isi Silinder"
                    value={vehicle.isi_silinder != null ? `${vehicle.isi_silinder} cc` : '–'}
                  />
                  <KeyValueRow label="Jumlah Roda" value={formatJumlahRoda(vehicle)} />
                </div>

                <div className="mt-3.5 pt-3 border-t border-[#eef2f8] space-y-3">
                  <div>
                    <span className="block text-[12px] font-medium text-[#55657d] mb-1.5">
                      Nomor Rangka
                    </span>
                    <div className="bg-[#f4f7fb] border border-[#e3eaf5] rounded-xl px-3.5 py-2.5 font-mono text-[13px] font-semibold text-[#0f1d38] tracking-wide break-all">
                      {vehicle.no_rangka || '–'}
                    </div>
                  </div>
                  <div>
                    <span className="block text-[12px] font-medium text-[#55657d] mb-1.5">
                      Nomor Mesin
                    </span>
                    <div className="bg-[#f4f7fb] border border-[#e3eaf5] rounded-xl px-3.5 py-2.5 font-mono text-[13px] font-semibold text-[#0f1d38] tracking-wide break-all">
                      {vehicle.no_mesin || '–'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="px-4 sm:px-5 py-4 bg-white border-t border-[#e6ecf5] space-y-2.5 shrink-0">
            {(stnkIncomplete || drawerNotice) && (
              <div
                role={drawerNotice ? 'alert' : 'status'}
                className={`rounded-xl px-3.5 py-3 text-[12.5px] leading-relaxed border flex items-start gap-2.5 ${
                  drawerNotice
                    ? 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
                    : 'bg-[#fff8eb] border-[#fde6bc] text-[#854d0e]'
                }`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    drawerNotice ? 'text-[#dc2626]' : 'text-[#b45309]'
                  }`}
                  aria-hidden="true"
                >
                  <path d="M10 3.2 18 17H2L10 3.2Z" />
                  <path d="M10 8v4M10 14.5h.01" />
                </svg>
                <div>
                  <p className="font-bold">
                    {drawerNotice ? 'Tidak dapat mencetak Surat SAMSAT' : 'Data STNK belum lengkap'}
                  </p>
                  <p className="mt-0.5">
                    Untuk mencetak surat SAMSAT, lengkapi {missingStnkFields.join(', ')}.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (stnkIncomplete) {
                  onSetDrawerNotice(`Lengkapi data STNK (${missingStnkFields.join(', ')}) terlebih dahulu.`);
                  return;
                }
                onCetakSamsat(vehicle);
              }}
              className={`cursor-pointer w-full min-h-[42px] px-4 py-2.5 rounded-xl text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
                stnkIncomplete
                  ? 'bg-[#f1f5fb] hover:bg-[#e7eef9] text-[#55657d] border border-[#dfe7f3]'
                  : 'bg-[#059669] hover:bg-[#047857] text-white shadow-xs'
              }`}
            >
              {stnkIncomplete ? (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-4 h-4 shrink-0"
                  aria-hidden="true"
                >
                  <rect x="4" y="9" width="12" height="8" rx="2" />
                  <path d="M7 9V6.5a3 3 0 0 1 6 0V9" />
                </svg>
              ) : (
                <DocIcon className="w-4 h-4 shrink-0" />
              )}
              <span>Cetak Surat SAMSAT</span>
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onEdit(vehicle)}
                className="cursor-pointer flex-1 min-h-[42px] px-4 py-2.5 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] active:bg-[#15347d] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-4 h-4 shrink-0"
                  aria-hidden="true"
                >
                  <path d="M13.5 3.5a2.12 2.12 0 1 1 3 3L7 16l-3.5 1 1-3.5 9-10Z" />
                </svg>
                <span>{stnkIncomplete ? 'Lengkapi Data STNK' : 'Edit Kendaraan'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer min-h-[42px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#334155] border border-[#d6dfec] text-[13.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
};

export default VehicleDetailDrawer;
