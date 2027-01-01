import { useMemo, useState } from 'react';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_MOBILE_EMPTY = ['Jan', 'Mar', 'Mei', 'Jul', 'Sep', 'Nov', 'Des'];
const MONTHS_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const LEGALITAS_CATEGORY_META = [
  {
    key: 'PAJAK_1_TAHUN',
    label: 'Pajak Tahunan',
    shortLabel: 'Pajak 1 Thn',
    colorHex: '#059669',
    cardClass: 'bg-[#e9f8f1] hover:bg-[#dff4ea] border-[#cdeee0]',
    activeRing: 'ring-2 ring-[#10b981] border-[#6ee7b7] bg-[#e9f8f1]',
    labelClass: 'text-[#047857]',
    dotClass: 'bg-[#059669]',
    barClass: 'bg-[#059669]'
  },
  {
    key: 'PLAT_5_TAHUN',
    label: 'Ganti Plat 5 Tahun',
    shortLabel: 'Plat 5 Thn',
    colorHex: '#1f4bb3',
    cardClass: 'bg-[#edf3ff] hover:bg-[#e3ecff] border-[#d5e3ff]',
    activeRing: 'ring-2 ring-[#1f4bb3] border-[#93b4fa] bg-[#edf3ff]',
    labelClass: 'text-[#1f4bb3]',
    dotClass: 'bg-[#1f4bb3]',
    barClass: 'bg-[#1f4bb3]'
  },
  {
    key: 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN',
    label: 'Pajak 1 Thn & Plat 5 Thn',
    shortLabel: 'Pajak & Plat',
    colorHex: '#a16207',
    cardClass: 'bg-[#fef6e4] hover:bg-[#fdefd2] border-[#fae4b7]',
    activeRing: 'ring-2 ring-[#d97706] border-[#f6c46d] bg-[#fef6e4]',
    labelClass: 'text-[#92400e]',
    dotClass: 'bg-[#a16207]',
    barClass: 'bg-[#d97706]'
  }
];

const formatCompactRupiah = (amount) => {
  const num = Number(amount) || 0;
  if (num >= 1_000_000_000) return `Rp ${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} M`;
  if (num >= 1_000_000) return `Rp ${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')} Jt`;
  if (num >= 1_000) return `Rp ${Math.round(num / 1_000)} Rb`;
  return `Rp ${num.toLocaleString('id-ID')}`;
};

const computeNiceYAxisMax = (maxVal) => {
  if (!maxVal || maxVal <= 0) return 1_000_000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const normalized = maxVal / magnitude;
  let niceFactor = 10;
  if (normalized <= 1.2) niceFactor = 1.2;
  else if (normalized <= 1.5) niceFactor = 1.5;
  else if (normalized <= 2) niceFactor = 2;
  else if (normalized <= 2.5) niceFactor = 2.5;
  else if (normalized <= 3) niceFactor = 3;
  else if (normalized <= 4) niceFactor = 4;
  else if (normalized <= 5) niceFactor = 5;
  else if (normalized <= 6) niceFactor = 6;
  else if (normalized <= 8) niceFactor = 8;
  return niceFactor * magnitude;
};

const TrendChartIcon = ({ className = 'w-4 h-4' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M3.5 15.5h13M4.5 12.5l3.5-3.5 3 2.5 4.5-5" />
    <path d="M13 6.5h2.5V9" />
  </svg>
);

/**
 * Displays yearly/overall legalitas cost KPI cards (clickable to filter by type)
 * alongside responsive SVG composition (donut + horizontal bars) and monthly stacked bar charts.
 */
const LegalitasCostAnalytics = ({
  records = [],
  selectedYear,
  selectedJenis,
  onSelectJenis
}) => {
  const [showCharts, setShowCharts] = useState(true);
  const [activeCategoryKey, setActiveCategoryKey] = useState(null);
  const [activeMonthIdx, setActiveMonthIdx] = useState(null);

  const analytics = useMemo(() => {
    const byCategory = {};
    for (const meta of LEGALITAS_CATEGORY_META) {
      byCategory[meta.key] = { ...meta, total: 0, count: 0, percent: 0 };
    }

    const monthly = MONTHS_SHORT.map((shortName, idx) => ({
      idx,
      shortName,
      fullName: MONTHS_FULL[idx],
      PAJAK_1_TAHUN: 0,
      PLAT_5_TAHUN: 0,
      PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN: 0,
      total: 0,
      count: 0
    }));

    let grandTotal = 0;
    let totalCount = 0;

    for (const row of records) {
      const cost = Number(row.biaya_pengurusan) || 0;
      const jenis = row.jenis_pengurusan;
      grandTotal += cost;
      totalCount += 1;

      if (byCategory[jenis]) {
        byCategory[jenis].total += cost;
        byCategory[jenis].count += 1;
      }

      const dateStr = String(row.tanggal_pembayaran || '');
      const monthMatch = dateStr.match(/^\d{4}-(\d{2})-/);
      if (monthMatch) {
        const mIdx = parseInt(monthMatch[1], 10) - 1;
        if (mIdx >= 0 && mIdx < 12) {
          monthly[mIdx].total += cost;
          monthly[mIdx].count += 1;
          if (Object.hasOwn(monthly[mIdx], jenis)) {
            monthly[mIdx][jenis] += cost;
          }
        }
      }
    }

    const categories = LEGALITAS_CATEGORY_META.map((meta) => {
      const entry = byCategory[meta.key];
      const percent = grandTotal > 0 ? (entry.total / grandTotal) * 100 : 0;
      return { ...entry, percent };
    });

    const maxMonthTotal = Math.max(...monthly.map((m) => m.total), 0);
    const yAxisMax = computeNiceYAxisMax(maxMonthTotal);

    return {
      grandTotal,
      totalCount,
      categories,
      monthly,
      maxMonthTotal,
      yAxisMax
    };
  }, [records]);

  const yearLabel = selectedYear === 'ALL' ? 'Semua Tahun' : `Tahun ${selectedYear}`;

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const donutSlices = useMemo(() => {
    const nonZeroSlices = analytics.categories.filter((c) => c.total > 0);
    return nonZeroSlices.reduce((acc, cat) => {
      const prevOffset = acc.length > 0 ? acc[acc.length - 1].nextOffset : 0;
      const length = (cat.percent / 100) * circumference;
      acc.push({
        ...cat,
        strokeDasharray: `${length} ${circumference}`,
        strokeDashoffset: -prevOffset,
        nextOffset: prevOffset + length
      });
      return acc;
    }, []);
  }, [analytics.categories, circumference]);

  const inspectedCategory = activeCategoryKey
    ? analytics.categories.find((c) => c.key === activeCategoryKey)
    : null;

  const defaultPeakMonth = useMemo(() => {
    if (analytics.maxMonthTotal <= 0) return null;
    return analytics.monthly.reduce(
      (best, cur) => (cur.total > best.total ? cur : best),
      analytics.monthly[0]
    );
  }, [analytics.monthly, analytics.maxMonthTotal]);

  const displayedMonth =
    activeMonthIdx !== null ? analytics.monthly[activeMonthIdx] : defaultPeakMonth;

  const chartW = 600;
  const chartH = 220;
  const padLeft = 64;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 28;
  const plotW = chartW - padLeft - padRight;
  const plotH = chartH - padTop - padBottom;
  const colStep = plotW / 12;
  const barW = Math.min(28, colStep * 0.62);
  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="space-y-3.5 sm:space-y-4 mb-4 sm:mb-5">
      {/* Header & Toggle Grafik */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white md:bg-[#f5f8fd] border border-[#e3eaf5] rounded-2xl px-4 py-3.5">
        <div className="min-w-0">
          <h3 className="text-[14.5px] sm:text-[15px] font-bold text-[#0f1d38] leading-snug">
            Ringkasan Biaya Pengurusan Legalitas — {yearLabel}
          </h3>
          <p className="text-[12px] text-[#55657d] mt-0.5 leading-relaxed">
            Pilih salah satu kartu jenis pengurusan untuk memfilter riwayat pembayaran di bawah.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCharts((prev) => !prev)}
          className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#182640] border border-[#d6dfec] text-[12.5px] font-semibold transition-colors self-start sm:self-auto shrink-0 shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
        >
          <TrendChartIcon className="w-3.5 h-3.5 text-[#1f4bb3]" />
          <span>{showCharts ? 'Sembunyikan Grafik' : 'Tampilkan Grafik'}</span>
        </button>
      </div>

      {/* 4 Kartu Ringkasan KPI (2x2 on Mobile, 4-col on Desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <button
          type="button"
          onClick={() => onSelectJenis('ALL')}
          className={`cursor-pointer text-left p-3.5 sm:p-4 rounded-2xl border transition-all shadow-[0_6px_18px_-10px_rgba(11,29,74,0.45)] flex flex-col justify-between ${
            selectedJenis === 'ALL'
              ? 'border-[#193469] ring-2 ring-[#2451b8]/35'
              : 'border-[#162d5e] opacity-95 hover:opacity-100'
          }`}
          style={{
            background: 'linear-gradient(135deg, #0d1f48 0%, #173169 100%)'
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11.5px] sm:text-[12px] font-semibold text-[#c5d7f5] leading-snug">
              Total Biaya ({yearLabel})
            </span>
            <span className="hidden sm:inline-flex text-[11px] bg-white/14 text-white px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0">
              {analytics.totalCount} trx
            </span>
          </div>
          <div className="mt-2 sm:mt-2.5 text-[20px] sm:text-[24px] font-extrabold text-white tracking-tight tabular-nums leading-tight">
            Rp {analytics.grandTotal.toLocaleString('id-ID')}
          </div>
          <div className="mt-1.5 sm:hidden">
            <span className="inline-flex text-[10.5px] bg-white/15 text-white px-2 py-0.5 rounded-full font-bold">
              {analytics.totalCount} trx
            </span>
          </div>
          <div className="text-[11px] text-[#a7bfe8] mt-1.5 leading-snug">
            {selectedJenis === 'ALL'
              ? 'Menampilkan semua jenis pengurusan'
              : 'Klik untuk tampilkan semua jenis'}
          </div>
        </button>

        {analytics.categories.map((cat) => {
          const isSelected = selectedJenis === cat.key;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => onSelectJenis(isSelected ? 'ALL' : cat.key)}
              className={`cursor-pointer text-left p-3.5 sm:p-4 rounded-2xl border transition-all shadow-[0_1px_3px_rgba(15,29,56,0.03)] flex flex-col justify-between ${
                isSelected ? cat.activeRing : cat.cardClass
              }`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <span className={`text-[11.5px] sm:text-[12px] font-bold leading-snug ${cat.labelClass}`}>
                  {cat.label}
                </span>
                <span className="hidden sm:inline-flex text-[11px] font-bold px-2 py-0.5 rounded-full bg-white text-[#182640] border border-[#e2e8f2] shrink-0 tabular-nums">
                  {cat.percent.toFixed(1)}%
                </span>
              </div>
              <div className="mt-2 sm:mt-2.5 text-[20px] sm:text-[24px] font-extrabold text-[#0f1d38] tracking-tight tabular-nums leading-tight">
                Rp {cat.total.toLocaleString('id-ID')}
              </div>
              <div className="mt-1.5 sm:hidden">
                <span className="inline-flex text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-white/90 text-[#182640] border border-[#e2e8f2] tabular-nums">
                  {cat.percent.toFixed(1)}%
                </span>
              </div>
              <div className="text-[11px] text-[#55657d] mt-1.5 leading-snug">
                {cat.count} transaksi &middot; {isSelected ? 'Filter aktif' : 'Klik untuk filter'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Grafik Komposisi & Tren Bulanan (SVG Responsif) */}
      {showCharts && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4">
          {/* Grafik 1: Donut + Horizontal Bars Komposisi */}
          <div className="lg:col-span-6 bg-white border border-[#e3eaf5] rounded-2xl p-4 sm:p-5 shadow-[0_1px_3px_rgba(15,29,56,0.03)] flex flex-col justify-between">
            <div className="mb-3.5">
              <h4 className="text-[15px] font-bold text-[#0f1d38]">Komposisi per Jenis Pengurusan</h4>
              <p className="text-[12px] text-[#55657d] mt-0.5">
                Proporsi total biaya pada {yearLabel.toLowerCase()}.
              </p>
            </div>

            <div className="flex flex-row items-center gap-4 sm:gap-5 my-auto">
              <div className="relative w-28 h-28 sm:w-36 sm:h-36 shrink-0">
                <svg
                  viewBox="0 0 160 160"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label="Grafik donat komposisi biaya legalitas"
                >
                  <circle
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="transparent"
                    stroke="#e5ecf6"
                    strokeWidth="20"
                  />
                  {donutSlices.map((slice) => {
                    const isFocused = activeCategoryKey === slice.key || selectedJenis === slice.key;
                    return (
                      <circle
                        key={slice.key}
                        cx="80"
                        cy="80"
                        r={radius}
                        fill="transparent"
                        stroke={slice.colorHex}
                        strokeWidth={isFocused ? 24 : 20}
                        strokeDasharray={slice.strokeDasharray}
                        strokeDashoffset={slice.strokeDashoffset}
                        className="cursor-pointer transition-all duration-200"
                        onMouseEnter={() => setActiveCategoryKey(slice.key)}
                        onMouseLeave={() => setActiveCategoryKey(null)}
                        onClick={() => onSelectJenis(selectedJenis === slice.key ? 'ALL' : slice.key)}
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2 pointer-events-none">
                  <span className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#64748b]">
                    {inspectedCategory ? inspectedCategory.shortLabel : 'TOTAL'}
                  </span>
                  <span className="text-[14px] sm:text-[15px] font-extrabold text-[#0f1d38] leading-tight mt-0.5 tabular-nums">
                    {formatCompactRupiah(
                      inspectedCategory ? inspectedCategory.total : analytics.grandTotal
                    )}
                  </span>
                  {inspectedCategory && (
                    <span className="text-[10px] font-bold text-[#1f4bb3] mt-0.5 tabular-nums">
                      {inspectedCategory.percent.toFixed(1)}%
                    </span>
                  )}
                </div>
              </div>

              <div className="flex-1 min-w-0 space-y-2.5">
                {analytics.categories.map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    onMouseEnter={() => setActiveCategoryKey(cat.key)}
                    onMouseLeave={() => setActiveCategoryKey(null)}
                    onClick={() => onSelectJenis(selectedJenis === cat.key ? 'ALL' : cat.key)}
                    className={`w-full text-left px-2.5 py-2 rounded-xl border cursor-pointer transition-colors ${
                      activeCategoryKey === cat.key || selectedJenis === cat.key
                        ? 'bg-[#f5f8fd] border-[#d6dfec]'
                        : 'border-transparent hover:bg-[#f8faff]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px] mb-1">
                      <span className="font-bold text-[#0f1d38] flex items-center gap-1.5 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dotClass}`} />
                        <span className="truncate">{cat.label}</span>
                      </span>
                      <span className="font-bold text-[#0f1d38] shrink-0 tabular-nums">
                        {cat.percent.toFixed(1)}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[#eef2f8] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${cat.barClass}`}
                        style={{ width: `${Math.max(cat.percent, cat.total > 0 ? 3 : 0)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-[#64748b] mt-1 tabular-nums">
                      <span>Rp {cat.total.toLocaleString('id-ID')}</span>
                      <span>{cat.count} transaksi</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Grafik 2: Stacked Bar Chart Bulanan (Jan - Des) */}
          <div className="lg:col-span-6 bg-white border border-[#e3eaf5] rounded-2xl p-4 sm:p-5 shadow-[0_1px_3px_rgba(15,29,56,0.03)] flex flex-col">
            <div className="mb-3">
              <h4 className="text-[15px] font-bold text-[#0f1d38]">Tren Pengeluaran Bulanan (Jan–Des)</h4>
              <p className="text-[12px] text-[#55657d] mt-0.5">
                Sentuh atau arahkan kursor ke batang bulan untuk melihat rincian biaya.
              </p>
              <div className="flex flex-wrap gap-3 mt-2.5 text-[11.5px]">
                {LEGALITAS_CATEGORY_META.map((meta) => (
                  <span
                    key={meta.key}
                    className="inline-flex items-center gap-1.5 text-[#475569] font-medium"
                  >
                    <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                    {meta.shortLabel}
                  </span>
                ))}
              </div>
            </div>

            {analytics.grandTotal === 0 ? (
              <div className="flex-1 min-h-[168px] flex flex-col justify-between bg-[#f4f7fc] rounded-xl border border-[#e6ecf5] px-4 pt-6 pb-3 text-center">
                <div className="my-auto flex flex-col items-center gap-2">
                  <span className="w-9 h-9 rounded-xl bg-[#e8f0fe] text-[#1f4bb3] inline-flex items-center justify-center">
                    <TrendChartIcon className="w-4 h-4" />
                  </span>
                  <p className="text-[13px] font-bold text-[#0f1d38]">
                    Belum ada transaksi pembayaran legalitas pada {yearLabel.toLowerCase()}.
                  </p>
                </div>

                {/* Axis labels preview */}
                <div className="pt-3 mt-3 border-t border-[#e2e9f4]">
                  <div className="hidden sm:grid grid-cols-12 text-[10.5px] font-medium text-[#7a8ba8]">
                    {MONTHS_SHORT.map((m) => (
                      <span key={m}>{m}</span>
                    ))}
                  </div>
                  <div className="grid sm:hidden grid-cols-7 text-[10.5px] font-medium text-[#7a8ba8]">
                    {MONTHS_MOBILE_EMPTY.map((m) => (
                      <span key={m}>{m}</span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${chartW} ${chartH}`}
                    className="w-full min-w-[420px] h-auto select-none"
                    role="img"
                    aria-label="Grafik batang bertumpuk pengeluaran legalitas bulanan"
                  >
                    {yTicks.map((ratio) => {
                      const val = analytics.yAxisMax * ratio;
                      const y = padTop + plotH - ratio * plotH;
                      return (
                        <g key={ratio}>
                          <line
                            x1={padLeft}
                            y1={y}
                            x2={chartW - padRight}
                            y2={y}
                            stroke={ratio === 0 ? '#cbd5e1' : '#eef2f8'}
                            strokeWidth="1"
                          />
                          <text
                            x={padLeft - 8}
                            y={y + 3.5}
                            textAnchor="end"
                            className="fill-[#7a8ba8] text-[10px]"
                          >
                            {formatCompactRupiah(val)}
                          </text>
                        </g>
                      );
                    })}

                    {analytics.monthly.map((m) => {
                      const colX = padLeft + m.idx * colStep;
                      const barX = colX + (colStep - barW) / 2;
                      const isHighlighted = displayedMonth?.idx === m.idx;

                      const segments = LEGALITAS_CATEGORY_META.reduce((acc, meta) => {
                        const val = m[meta.key] || 0;
                        if (val <= 0) return acc;
                        const prevTopY = acc.length > 0 ? acc[acc.length - 1].y : padTop + plotH;
                        const segH = Math.max((val / analytics.yAxisMax) * plotH, 2);
                        const segY = prevTopY - segH;
                        acc.push({
                          key: meta.key,
                          color: meta.colorHex,
                          y: segY,
                          h: segH
                        });
                        return acc;
                      }, []);

                      return (
                        <g
                          key={m.shortName}
                          className="cursor-pointer"
                          onMouseEnter={() => setActiveMonthIdx(m.idx)}
                          onMouseLeave={() => setActiveMonthIdx(null)}
                          onClick={() =>
                            setActiveMonthIdx((prev) => (prev === m.idx ? null : m.idx))
                          }
                        >
                          <rect
                            x={colX + 2}
                            y={padTop}
                            width={colStep - 4}
                            height={plotH}
                            rx="4"
                            fill={isHighlighted ? '#edf3ff' : 'transparent'}
                          />
                          {segments.map((seg) => (
                            <rect
                              key={seg.key}
                              x={barX}
                              y={seg.y}
                              width={barW}
                              height={seg.h}
                              fill={seg.color}
                              opacity={displayedMonth && !isHighlighted ? 0.72 : 1}
                              rx="2.5"
                            />
                          ))}
                          <text
                            x={colX + colStep / 2}
                            y={padTop + plotH + 16}
                            textAnchor="middle"
                            className={`text-[10px] ${
                              isHighlighted ? 'fill-[#1f4bb3] font-bold' : 'fill-[#64748b]'
                            }`}
                          >
                            {m.shortName}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {displayedMonth && (
                  <div className="mt-2.5 bg-[#f5f8fd] border border-[#e3eaf5] rounded-xl px-3.5 py-2.5 text-[12px] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <div className="font-semibold text-[#0f1d38]">
                      {activeMonthIdx !== null ? 'Detail' : 'Puncak'} {displayedMonth.fullName}:{' '}
                      <span className="text-[#1f4bb3] font-bold tabular-nums">
                        Rp {displayedMonth.total.toLocaleString('id-ID')}
                      </span>{' '}
                      <span className="text-[#64748b] font-normal">
                        ({displayedMonth.count} transaksi)
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#55657d] tabular-nums">
                      {LEGALITAS_CATEGORY_META.map((meta) => (
                        <span key={meta.key}>
                          {meta.shortLabel}:{' '}
                          <strong className="text-[#0f1d38]">
                            Rp {(displayedMonth[meta.key] || 0).toLocaleString('id-ID')}
                          </strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LegalitasCostAnalytics;
