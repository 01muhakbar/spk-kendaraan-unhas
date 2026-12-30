const KpiIcon = ({ kind, active }) => {
  const props = {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 20 20',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.75',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className: 'w-4 h-4',
    'aria-hidden': 'true'
  };

  const badgeTone = {
    aging: active ? 'bg-white/20 text-white' : 'bg-[#fef0dc] text-[#b45309]',
    indent: active ? 'bg-white/20 text-white' : 'bg-[#fef3c7] text-[#b45309]',
    approval: active ? 'bg-white/20 text-white' : 'bg-[#e8f0fe] text-[#2451b8]',
    pickup: active ? 'bg-white/20 text-white' : 'bg-[#e6f7f4] text-[#0f766e]',
    nota: active ? 'bg-white/20 text-white' : 'bg-[#fef3c7] text-[#b45309]',
    cost: 'bg-[#e6f7ee] text-[#047857]'
  }[kind];

  const renderSvg = () => {
    switch (kind) {
      case 'aging':
        return (
          <svg {...props}>
            <circle cx="10" cy="10" r="7" />
            <path d="M10 6.5V10l2.4 1.4" />
          </svg>
        );
      case 'indent':
        return (
          <svg {...props}>
            <path d="M12.5 5.2a.8.8 0 0 0 0 1.1l1.2 1.2a.8.8 0 0 0 1.1 0l2.4-2.4a4.4 4.4 0 0 1-5.8 5.8l-5 5a1.6 1.6 0 1 1-2.3-2.3l5-5a4.4 4.4 0 0 1 5.8-5.8l-2.4 2.4Z" />
          </svg>
        );
      case 'approval':
        return (
          <svg {...props}>
            <rect x="4" y="3" width="12" height="14" rx="2" />
            <path d="M7.2 7.5h5.6M7.2 10.5h5.6M7.2 13.5h3.5" />
          </svg>
        );
      case 'pickup':
        return (
          <svg {...props}>
            <path d="M4.5 10 6 6.2c.3-.7.95-1.2 1.7-1.2h4.6c.75 0 1.4.5 1.7 1.2L15.5 10" />
            <rect x="3.2" y="10" width="13.6" height="4.5" rx="1.4" />
            <path d="M5.6 14.5v1.4M14.4 14.5v1.4" />
          </svg>
        );
      case 'nota':
        return (
          <svg {...props}>
            <path d="m5.5 10.4 3 3L15 7" />
          </svg>
        );
      case 'cost':
      default:
        return (
          <svg {...props}>
            <rect x="2.8" y="5" width="14.4" height="10" rx="2" />
            <circle cx="10" cy="10" r="2.2" />
          </svg>
        );
    }
  };

  return (
    <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg shrink-0 ${badgeTone}`}>
      {renderSvg()}
    </span>
  );
};

const AdminSpkKpiStrip = ({
  statusCounts,
  filterStatus,
  onToggleFilter,
  monthlyRealizedCost,
  currentMonthPrefix
}) => {
  const agingCount = statusCounts.AGING_SPK_TERBIT || 0;
  const indentCount = statusCounts.MENUNGGU_SPAREPART || 0;
  const indentAlert = statusCounts.INDENT_ALERT || 0;
  const approvalCount = statusCounts.MENUNGGU_PERSETUJUAN || 0;
  const highValueCo = statusCounts.HIGH_VALUE_CO || 0;
  const pickupCount = statusCounts.SIAP_DIAMBIL || 0;
  const notaCount = statusCounts.MENUNGGU_NOTA || 0;

  return (
    <section aria-label="Ringkasan operasional" className="mb-5 sm:mb-6">
      <h2 className="text-[15px] sm:text-[16px] font-bold text-[#0f1d38] tracking-[-0.01em] mb-3">
        Ringkasan operasional
      </h2>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3">
        {/* 1. Belum Masuk (>3 Hari) */}
        <button
          type="button"
          aria-pressed={filterStatus === 'AGING_SPK_TERBIT'}
          onClick={() => onToggleFilter('AGING_SPK_TERBIT')}
          className={`cursor-pointer text-left rounded-2xl p-3.5 sm:p-4 border transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
            filterStatus === 'AGING_SPK_TERBIT'
              ? 'bg-[#b45309] text-white border-[#92400e] shadow-sm'
              : agingCount > 0
                ? 'bg-[#fffaf2] hover:bg-[#fff4e3] border-[#f2d6b3] text-[#0f1d38]'
                : 'bg-white hover:bg-[#f8fafd] border-[#e3eaf5] text-[#0f1d38]'
          }`}
        >
          <KpiIcon kind="aging" active={filterStatus === 'AGING_SPK_TERBIT'} />
          <span
            className={`block mt-2.5 text-[24px] sm:text-[26px] font-bold leading-none tracking-[-0.02em] ${
              filterStatus === 'AGING_SPK_TERBIT'
                ? 'text-white'
                : agingCount > 0
                  ? 'text-[#9a4b0b]'
                  : 'text-[#0f1d38]'
            }`}
          >
            {agingCount}
          </span>
          <span
            className={`block mt-1.5 text-[11.5px] font-medium leading-snug ${
              filterStatus === 'AGING_SPK_TERBIT' ? 'text-amber-100' : 'text-[#55657d]'
            }`}
          >
            Belum Masuk (&gt;3 Hari)
          </span>
        </button>

        {/* 2. Menunggu Sparepart */}
        <button
          type="button"
          aria-pressed={filterStatus === 'MENUNGGU_SPAREPART'}
          onClick={() => onToggleFilter('MENUNGGU_SPAREPART')}
          className={`cursor-pointer text-left rounded-2xl p-3.5 sm:p-4 border transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
            filterStatus === 'MENUNGGU_SPAREPART'
              ? 'bg-[#2451b8] text-white border-[#1b3f96] shadow-sm'
              : indentAlert > 0
                ? 'bg-[#fff7f7] hover:bg-[#feecec] border-[#f5c2c2] text-[#0f1d38]'
                : 'bg-white hover:bg-[#f8fafd] border-[#e3eaf5] text-[#0f1d38]'
          }`}
        >
          <KpiIcon kind="indent" active={filterStatus === 'MENUNGGU_SPAREPART'} />
          <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
            <span className="text-[24px] sm:text-[26px] font-bold leading-none tracking-[-0.02em]">
              {indentCount}
            </span>
            {indentAlert > 0 && (
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  filterStatus === 'MENUNGGU_SPAREPART'
                    ? 'bg-white text-red-700'
                    : 'bg-red-600 text-white'
                }`}
              >
                {indentAlert} Lewat ETA/&gt;7h
              </span>
            )}
          </div>
          <span
            className={`block mt-1.5 text-[11.5px] font-medium leading-snug ${
              filterStatus === 'MENUNGGU_SPAREPART' ? 'text-blue-100' : 'text-[#55657d]'
            }`}
          >
            Menunggu Sparepart
          </span>
        </button>

        {/* 3. Persetujuan Biaya + */}
        <button
          type="button"
          aria-pressed={filterStatus === 'MENUNGGU_PERSETUJUAN'}
          onClick={() => onToggleFilter('MENUNGGU_PERSETUJUAN')}
          className={`cursor-pointer text-left rounded-2xl p-3.5 sm:p-4 border transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
            filterStatus === 'MENUNGGU_PERSETUJUAN'
              ? 'bg-[#2451b8] text-white border-[#1b3f96] shadow-sm'
              : highValueCo > 0
                ? 'bg-[#fff7f7] hover:bg-[#feecec] border-[#f5c2c2] text-[#0f1d38]'
                : 'bg-white hover:bg-[#f8fafd] border-[#e3eaf5] text-[#0f1d38]'
          }`}
        >
          <KpiIcon kind="approval" active={filterStatus === 'MENUNGGU_PERSETUJUAN'} />
          <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
            <span className="text-[24px] sm:text-[26px] font-bold leading-none tracking-[-0.02em]">
              {approvalCount}
            </span>
            {highValueCo > 0 && (
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  filterStatus === 'MENUNGGU_PERSETUJUAN'
                    ? 'bg-white text-red-700'
                    : 'bg-red-600 text-white'
                }`}
              >
                {highValueCo} &gt;Rp 2 Jt
              </span>
            )}
          </div>
          <span
            className={`block mt-1.5 text-[11.5px] font-medium leading-snug ${
              filterStatus === 'MENUNGGU_PERSETUJUAN' ? 'text-blue-100' : 'text-[#55657d]'
            }`}
          >
            Persetujuan Biaya +
          </span>
        </button>

        {/* 4. Siap Diambil */}
        <button
          type="button"
          aria-pressed={filterStatus === 'SIAP_DIAMBIL'}
          onClick={() => onToggleFilter('SIAP_DIAMBIL')}
          className={`cursor-pointer text-left rounded-2xl p-3.5 sm:p-4 border transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
            filterStatus === 'SIAP_DIAMBIL'
              ? 'bg-[#0f766e] text-white border-[#115e59] shadow-sm'
              : 'bg-white hover:bg-[#f8fafd] border-[#e3eaf5] text-[#0f1d38]'
          }`}
        >
          <KpiIcon kind="pickup" active={filterStatus === 'SIAP_DIAMBIL'} />
          <span className="block mt-2.5 text-[24px] sm:text-[26px] font-bold leading-none tracking-[-0.02em]">
            {pickupCount}
          </span>
          <span
            className={`block mt-1.5 text-[11.5px] font-medium leading-snug ${
              filterStatus === 'SIAP_DIAMBIL' ? 'text-teal-100' : 'text-[#55657d]'
            }`}
          >
            Siap Diambil
          </span>
        </button>

        {/* 5. Selesai — Menunggu Nota */}
        <button
          type="button"
          aria-pressed={filterStatus === 'MENUNGGU_NOTA'}
          onClick={() => onToggleFilter('MENUNGGU_NOTA')}
          className={`cursor-pointer text-left rounded-2xl p-3.5 sm:p-4 border transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
            filterStatus === 'MENUNGGU_NOTA'
              ? 'bg-[#b45309] text-white border-[#92400e] shadow-sm'
              : 'bg-white hover:bg-[#f8fafd] border-[#e3eaf5] text-[#0f1d38]'
          }`}
        >
          <KpiIcon kind="nota" active={filterStatus === 'MENUNGGU_NOTA'} />
          <span className="block mt-2.5 text-[24px] sm:text-[26px] font-bold leading-none tracking-[-0.02em]">
            {notaCount}
          </span>
          <span
            className={`block mt-1.5 text-[11.5px] font-medium leading-snug ${
              filterStatus === 'MENUNGGU_NOTA' ? 'text-amber-100' : 'text-[#55657d]'
            }`}
          >
            Selesai — Menunggu Nota
          </span>
        </button>

        {/* 6. Realisasi Biaya Bulanan */}
        <div className="rounded-2xl p-3.5 sm:p-4 border border-[#e3eaf5] bg-white text-[#0f1d38]">
          <KpiIcon kind="cost" active={false} />
          <span
            className="block mt-2.5 text-[20px] sm:text-[22px] font-bold leading-tight tracking-[-0.02em] text-[#047857] truncate"
            title={`Rp ${monthlyRealizedCost.toLocaleString('id-ID')}`}
          >
            Rp {monthlyRealizedCost.toLocaleString('id-ID')}
          </span>
          <span className="block mt-1.5 text-[11.5px] font-medium text-[#55657d] leading-snug">
            Realisasi Biaya ({currentMonthPrefix})
          </span>
        </div>
      </div>
    </section>
  );
};

export default AdminSpkKpiStrip;
