import { useState } from 'react';
import { Link } from 'react-router-dom';

const CrestFallbackIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 40 40"
    fill="none"
    className="w-6 h-6"
    aria-hidden="true"
  >
    <path
      d="M20 4 33 9v10.5c0 8.2-5.4 13.7-13 16.5-7.6-2.8-13-8.3-13-16.5V9L20 4Z"
      fill="#16357a"
      fillOpacity="0.1"
      stroke="#16357a"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M20 10.5v16M13.5 17.5h13"
      stroke="#c81e1e"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <circle cx="20" cy="17.5" r="3" fill="#eab308" />
  </svg>
);

const NavIcon = ({ id, className = 'w-[17px] h-[17px] shrink-0' }) => {
  const props = {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.85',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className,
    'aria-hidden': 'true'
  };

  switch (id) {
    case 'spk':
      return (
        <svg {...props}>
          <rect x="4" y="3.5" width="16" height="17" rx="2.25" />
          <path d="M8 8.5h8M8 12.5h8M8 16.5h5" />
        </svg>
      );
    case 'invoices':
      return (
        <svg {...props}>
          <path d="M5 3.5h14v17l-2.5-1.5-2.5 1.5-2-1.5-2 1.5-2.5-1.5L5 20.5v-17Z" />
          <path d="M8.5 8.5h7M8.5 12.5h5" />
        </svg>
      );
    case 'warranties':
      return (
        <svg {...props}>
          <path d="M12 3.5 19.5 6.5v5.5c0 4.6-3.1 7.9-7.5 9.5-4.4-1.6-7.5-4.9-7.5-9.5V6.5L12 3.5Z" />
          <path d="m9.2 12.2 1.9 1.9 3.8-4" />
        </svg>
      );
    case 'vehicles':
      return (
        <svg {...props}>
          <path d="M5 11.5 6.7 7c.35-.9 1.2-1.5 2.15-1.5h6.3c.95 0 1.8.6 2.15 1.5l1.7 4.5" />
          <rect x="3.5" y="11.5" width="17" height="5.5" rx="1.75" />
          <path d="M6.5 17v1.75M17.5 17v1.75" />
          <circle cx="7.25" cy="14.25" r="0.85" fill="currentColor" stroke="none" />
          <circle cx="16.75" cy="14.25" r="0.85" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'signatories':
      return (
        <svg {...props}>
          <circle cx="9.5" cy="8.5" r="3" />
          <path d="M4 18.5c.6-2.9 2.7-4.5 5.5-4.5s4.9 1.6 5.5 4.5" />
          <circle cx="17" cy="9.5" r="2.25" />
          <path d="M16.5 14.2c1.8.35 3.1 1.6 3.5 3.8" />
        </svg>
      );
    case 'vendors':
      return (
        <svg {...props}>
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.2-3.2a5.5 5.5 0 0 1-7.3 7.3l-6.4 6.4a2 2 0 1 1-2.8-2.8l6.4-6.4a5.5 5.5 0 0 1 7.3-7.3l-3.4 3Z" />
        </svg>
      );
    case 'legalitas':
      return (
        <svg {...props}>
          <path d="M12 4v16M7 20h10M5 8h14" />
          <path d="m6.5 8-2.2 5a2.5 2.5 0 0 0 4.4 0L6.5 8ZM17.5 8l-2.2 5a2.5 2.5 0 0 0 4.4 0L17.5 8Z" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </svg>
      );
    case 'audit':
    default:
      return (
        <svg {...props}>
          <path d="M3 12h4l2.5-6 4.5 12 2.5-6H21" />
        </svg>
      );
  }
};

const LogoutIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-4 h-4 shrink-0"
    aria-hidden="true"
  >
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

const PlusIcon = () => (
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
);

const SIDEBAR_GROUPS = [
  {
    label: 'OPERASIONAL',
    items: [
      { id: 'spk', label: 'Riwayat SPK' },
      { id: 'invoices', label: 'Tagihan & Pembayaran' },
      { id: 'warranties', label: 'Garansi Aktif' }
    ]
  },
  {
    label: 'DATA MASTER',
    items: [
      { id: 'vehicles', label: 'Master Kendaraan' },
      { id: 'signatories', label: 'Pejabat & Teknisi' },
      { id: 'vendors', label: 'Master Bengkel' },
      { id: 'legalitas', label: 'Legalitas' }
    ]
  },
  {
    label: 'ADMINISTRASI',
    items: [
      { id: 'settings', label: 'Pengaturan' },
      { id: 'audit', label: 'Log Aktivitas' }
    ]
  }
];

const ALL_ADMIN_MODULES = SIDEBAR_GROUPS.flatMap((group) => group.items);

const AdminDashboardShell = ({
  activeTab,
  onSwitchTab,
  pendingUsersCount = 0,
  user,
  logoUrl = null,
  appTitle = 'SPK Kendaraan UNHAS',
  onLogout,
  children
}) => {
  const [failedLogoUrl, setFailedLogoUrl] = useState(null);
  const showLogo = Boolean(logoUrl) && failedLogoUrl !== logoUrl;
  const resolvedAlt = `Logo ${(appTitle || '').trim() || 'Universitas Hasanuddin'}`;

  const scrollToMobileModules = () => {
    const el = document.getElementById('admin-mobile-modules');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleMobileModulePick = (tabId) => {
    onSwitchTab(tabId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const otherMobileModules = ALL_ADMIN_MODULES.filter((item) => item.id !== activeTab);
  const activeModuleMeta = ALL_ADMIN_MODULES.find((item) => item.id === activeTab);
  const showMobileBottomNav =
    activeTab === 'vehicles' || activeTab === 'legalitas' || activeTab === 'settings';
  const isMenuBottomActive = activeTab === 'settings';

  return (
    <div className="min-h-dvh w-full bg-[#f1f5fb] flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside
        aria-label="Navigasi Dashboard Rektorat"
        className="hidden lg:flex lg:flex-col lg:w-[248px] xl:w-[258px] lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh text-white border-r border-white/10 print:hidden"
        style={{
          background: 'linear-gradient(180deg, #09183c 0%, #0d2252 60%, #09193e 100%)'
        }}
      >
        {/* Brand Header */}
        <div className="px-5 py-5 flex items-center gap-3 border-b border-white/8">
          <div className="w-10 h-10 rounded-[11px] bg-white shadow-sm flex items-center justify-center p-1.5 shrink-0">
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
            <p className="text-[14.5px] font-bold text-white leading-tight tracking-[-0.01em] truncate">
              Kendaraan Dinas
            </p>
            <p className="text-[11.5px] text-[#9bb3df] leading-tight mt-0.5 truncate">
              Universitas Hasanuddin
            </p>
          </div>
        </div>

        {/* Grouped Vertical Navigation */}
        <nav aria-label="Menu utama admin" className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
          {SIDEBAR_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7c97ca]">
                {group.label}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const isActive = activeTab === item.id;
                  const showBadge = item.id === 'settings' && pendingUsersCount > 0;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => onSwitchTab(item.id)}
                        className={`cursor-pointer w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                          isActive
                            ? 'bg-[#2451b8] text-white shadow-[0_6px_16px_-6px_rgba(36,81,184,0.75)]'
                            : 'text-[#c6d6f2] hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <NavIcon
                            id={item.id}
                            className={`w-[17px] h-[17px] shrink-0 ${
                              isActive ? 'text-white' : 'text-[#8ea9db]'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {showBadge && (
                          <span
                            className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#f59e0b] text-[#0f1d38] text-[11px] font-bold inline-flex items-center justify-center leading-none shrink-0"
                            title={`${pendingUsersCount} akun sopir menunggu verifikasi`}
                          >
                            {pendingUsersCount}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Bottom Admin Account Card */}
        <div className="p-3.5 border-t border-white/8">
          <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3">
            <p
              className="text-[13px] font-semibold text-white truncate"
              title={`${user?.nama_lengkap || 'Administrator Rektorat UNHAS'} (${user?.email || ''})`}
            >
              {user?.nama_lengkap || 'Administrator Rektorat UNHAS'}
            </p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#9eb6e3]">
                {user?.role || 'ADMIN'}
              </span>
              <button
                type="button"
                onClick={onLogout}
                className="cursor-pointer inline-flex items-center gap-1.5 text-[12px] font-medium text-[#b9cdf0] hover:text-white px-2 py-1 rounded-lg hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <LogoutIcon />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header
        className="lg:hidden sticky top-0 z-40 text-white px-4 py-3 border-b border-white/10 shadow-sm print:hidden"
        style={{
          background: 'linear-gradient(135deg, #07163b 0%, #102a63 62%, #183a87 100%)'
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => handleMobileModulePick('spk')}
            className="cursor-pointer flex items-center gap-2.5 min-w-0 text-left rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
              <p className="text-[14.5px] font-bold text-white leading-tight tracking-[-0.01em] truncate">
                Kendaraan Dinas
              </p>
              <p className="text-[11px] text-[#a7bce6] leading-tight mt-0.5 truncate">
                Universitas Hasanuddin
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={scrollToMobileModules}
              className="cursor-pointer inline-flex items-center justify-center min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/25 border border-white/20 text-white text-[12.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Modul
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Keluar dari akun"
              title="Keluar"
              className="cursor-pointer inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/25 border border-white/20 text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <LogoutIcon />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0">
        <div
          className={`max-w-[1260px] mx-auto px-3.5 sm:px-6 lg:px-7 xl:px-8 py-4 sm:py-6 lg:py-7 ${
            showMobileBottomNav ? 'pb-24 lg:pb-7' : ''
          }`}
        >
          {/* Desktop Breadcrumb (ditampilkan pada modul selain Riwayat SPK, mis. Master Kendaraan) */}
          {activeTab !== 'spk' && activeModuleMeta && (
            <nav
              aria-label="Breadcrumb"
              className="hidden lg:flex items-center gap-2 text-[12.5px] text-[#55657d] mb-3.5"
            >
              <button
                type="button"
                onClick={() => onSwitchTab('spk')}
                className="cursor-pointer inline-flex items-center gap-1.5 font-medium text-[#55657d] hover:text-[#1f4bb3] transition-colors rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-3.5 h-3.5 text-[#7a8ba8]"
                  aria-hidden="true"
                >
                  <rect x="3" y="3" width="5.5" height="5.5" rx="1" />
                  <rect x="11.5" y="3" width="5.5" height="5.5" rx="1" />
                  <rect x="3" y="11.5" width="5.5" height="5.5" rx="1" />
                  <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1" />
                </svg>
                <span>Portal Rektorat</span>
              </button>
              <span className="text-[#94a3b8]" aria-hidden="true">&rsaquo;</span>
              <span className="font-semibold text-[#0f1d38]">{activeModuleMeta.label}</span>
            </nav>
          )}

          {/* Hero Banner Card */}
          <section
            aria-labelledby="dashboard-rektorat-heading"
            className="relative overflow-hidden rounded-[20px] px-5 py-5 sm:px-7 sm:py-6 text-white shadow-[0_14px_34px_-16px_rgba(11,29,74,0.42)] mb-5 sm:mb-6"
            style={{
              background: 'linear-gradient(120deg, #07163b 0%, #102a63 58%, #193e8f 100%)'
            }}
          >
            {/* Ornamen radar teknis halus */}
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
              <circle cx="152" cy="30" r="3" fill="#86efac" fillOpacity="0.7" />
            </svg>

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#8db2f7]">
                  <span className="lg:hidden">Rektorat Unhas · Admin</span>
                  <span className="hidden lg:inline">Portal Operasional · Rektorat Unhas</span>
                </p>
                <h1
                  id="dashboard-rektorat-heading"
                  className="mt-1.5 text-[24px] sm:text-[28px] lg:text-[30px] font-bold text-white tracking-[-0.025em] leading-tight"
                >
                  Dashboard Rektorat
                </h1>
                <p className="mt-1.5 text-[13px] sm:text-[14px] text-[#b4c8ec] leading-relaxed">
                  Kelola data master, verifikasi pengguna, dan persetujuan SPK.
                </p>
              </div>

              <Link
                to="/create-spk"
                className="w-full lg:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-white hover:bg-[#f2f6ff] active:bg-[#e5eeff] text-[#173a8a] font-semibold text-[14px] shadow-[0_6px_16px_-6px_rgba(7,22,59,0.45)] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <PlusIcon />
                <span>Buat SPK Baru</span>
              </Link>
            </div>
          </section>

          {/* Isi Tab Aktif */}
          {children}

          {/* Seksi Modul Lainnya (Mobile Only) */}
          <section
            id="admin-mobile-modules"
            aria-label="Modul lainnya"
            className="lg:hidden mt-6 pb-4 print:hidden"
          >
            <h2 className="text-[15px] font-bold text-[#0f1d38] tracking-[-0.01em] mb-3">
              Modul lainnya
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {otherMobileModules.map((item) => {
                const showBadge = item.id === 'settings' && pendingUsersCount > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMobileModulePick(item.id)}
                    className="cursor-pointer bg-white hover:bg-[#f7faff] active:bg-[#edf3fc] border border-[#dfe7f3] rounded-xl px-3.5 py-3 text-left flex items-center gap-2.5 shadow-[0_1px_2px_rgba(15,29,56,0.03)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                  >
                    <NavIcon id={item.id} className="w-[17px] h-[17px] shrink-0 text-[#2451b8]" />
                    <span className="text-[12.5px] font-semibold text-[#182640] leading-snug truncate">
                      {item.label}
                      {showBadge ? ` (${pendingUsersCount})` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar (Master Kendaraan) */}
      {showMobileBottomNav && (
        <nav
          aria-label="Navigasi cepat mobile"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#e3eaf5] px-2 py-1.5 shadow-[0_-6px_20px_-10px_rgba(15,29,56,0.12)] print:hidden"
        >
          <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
            {[
              { id: 'spk', label: 'Riwayat SPK' },
              { id: 'vehicles', label: 'Kendaraan' },
              { id: 'legalitas', label: 'Legalitas' }
            ].map((item) => {
              const isCurrent = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => handleMobileModulePick(item.id)}
                  className={`cursor-pointer flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl text-[11px] font-semibold transition-colors ${
                    isCurrent
                      ? 'bg-[#edf3ff] text-[#1f4bb3]'
                      : 'text-[#64748b] hover:text-[#0f1d38]'
                  }`}
                >
                  <NavIcon
                    id={item.id}
                    className={`w-[18px] h-[18px] ${isCurrent ? 'text-[#1f4bb3]' : 'text-[#64748b]'}`}
                  />
                  <span className="leading-none truncate">{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={scrollToMobileModules}
              className={`cursor-pointer flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl text-[11px] font-semibold transition-colors ${
                isMenuBottomActive
                  ? 'bg-[#edf3ff] text-[#1f4bb3]'
                  : 'text-[#64748b] hover:text-[#0f1d38]'
              }`}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.85"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-[18px] h-[18px]"
                aria-hidden="true"
              >
                <rect x="4" y="4" width="6.5" height="6.5" rx="1.4" />
                <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4" />
                <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4" />
                <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4" />
              </svg>
              <span className="leading-none">Menu</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
};

export default AdminDashboardShell;
