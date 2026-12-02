import React, { useState, useMemo } from 'react';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const LEGALITAS_CATEGORY_META = [
  {
    key: 'PAJAK_1_TAHUN',
    label: 'Pajak Tahunan',
    shortLabel: 'Pajak 1 Thn',
    colorHex: '#10b981',
    bgClass: 'bg-emerald-50 hover:bg-emerald-100/70 border-emerald-200',
    activeRing: 'ring-2 ring-emerald-500 border-emerald-400 bg-emerald-50',
    textClass: 'text-emerald-800',
    dotClass: 'bg-emerald-500',
    barClass: 'bg-emerald-500'
  },
  {
    key: 'PLAT_5_TAHUN',
    label: 'Ganti Plat 5 Tahun',
    shortLabel: 'Plat 5 Thn',
    colorHex: '#2563eb',
    bgClass: 'bg-blue-50 hover:bg-blue-100/70 border-blue-200',
    activeRing: 'ring-2 ring-blue-500 border-blue-400 bg-blue-50',
    textClass: 'text-blue-800',
    dotClass: 'bg-blue-600',
    barClass: 'bg-blue-600'
  },
  {
    key: 'PAJAK_1_TAHUN_DAN_PLAT_5_TAHUN',
    label: 'Pajak 1 Thn & Plat 5 Thn',
    shortLabel: 'Pajak & Plat',
    colorHex: '#f59e0b',
    bgClass: 'bg-amber-50 hover:bg-amber-100/70 border-amber-200',
    activeRing: 'ring-2 ring-amber-500 border-amber-400 bg-amber-50',
    textClass: 'text-amber-800',
    dotClass: 'bg-amber-500',
    barClass: 'bg-amber-500'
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

  // Donut SVG geometry (pure calculation via reduce)
  const radius = 58;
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
    return analytics.monthly.reduce((best, cur) => (cur.total > best.total ? cur : best), analytics.monthly[0]);
  }, [analytics.monthly, analytics.maxMonthTotal]);

  const displayedMonth = activeMonthIdx !== null ? analytics.monthly[activeMonthIdx] : defaultPeakMonth;

  // Monthly SVG chart geometry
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
    <div className="space-y-4 mb-5">
      {/* Header & Toggle Grafik */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
        <div>
          <h3 className="text-sm font-bold text-gray-800">
            Ringkasan Biaya Pengurusan Legalitas — {yearLabel}
          </h3>
          <p className="text-xs text-gray-500">
            Klik salah satu kartu jenis pengurusan untuk memfilter riwayat pembayaran di bawah.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCharts((prev) => !prev)}
          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 transition-colors self-start sm:self-auto shrink-0"
        >
          {showCharts ? '📉 Sembunyikan Grafik' : '📊 Tampilkan Grafik'}
        </button>
      </div>

      {/* 4 Kartu Ringkasan KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onSelectJenis('ALL')}
          className={`text-left p-4 rounded-xl border transition-all shadow-2xs ${
            selectedJenis === 'ALL'
              ? 'bg-gradient-to-br from-blue-700 to-indigo-800 text-white border-blue-800 ring-2 ring-blue-400 ring-offset-1'
              : 'bg-gradient-to-br from-blue-600 to-indigo-700 text-white border-blue-700 opacity-90 hover:opacity-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
              Total Biaya ({yearLabel})
            </span>
            <span className="text-xs bg-white/15 px-2 py-0.5 rounded-full font-semibold">
              {analytics.totalCount} trx
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold tracking-tight break-words">
            Rp {analytics.grandTotal.toLocaleString('id-ID')}
          </div>
          <div className="text-[11px] text-blue-100 mt-1">
            {selectedJenis === 'ALL' ? 'Menampilkan semua jenis pengurusan' : 'Klik untuk tampilkan semua jenis'}
          </div>
        </button>

        {analytics.categories.map((cat) => {
          const isSelected = selectedJenis === cat.key;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => onSelectJenis(isSelected ? 'ALL' : cat.key)}
              className={`text-left p-4 rounded-xl border transition-all shadow-2xs ${
                isSelected ? cat.activeRing : cat.bgClass
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className={`text-xs font-bold flex items-center gap-1.5 ${cat.textClass}`}>
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${cat.dotClass}`} />
                  <span className="truncate">{cat.label}</span>
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/80 text-gray-700 border border-gray-200 shrink-0">
                  {cat.percent.toFixed(1)}%
                </span>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-gray-900">
                Rp {cat.total.toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-gray-600 mt-1">
                {cat.count} transaksi {isSelected ? '• Filter Aktif' : '• Klik untuk filter'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Grafik Komposisi & Tren Bulanan (SVG Responsif) */}
      {showCharts && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Grafik 1: Donut + Horizontal Bars Komposisi */}
          <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl p-4 shadow-2xs flex flex-col justify-between">
            <div className="mb-3">
              <h4 className="text-sm font-bold text-gray-800">Komposisi per Jenis Pengurusan</h4>
              <p className="text-[11px] text-gray-500">
                Proporsi total biaya pada {yearLabel.toLowerCase()}.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4 my-auto">
              <div className="relative w-40 h-40 shrink-0">
                <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90" role="img" aria-label="Grafik donat komposisi biaya legalitas">
                  <circle
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="transparent"
                    stroke="#e5e7eb"
                    strokeWidth="22"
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
                        strokeWidth={isFocused ? 26 : 22}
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
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                    {inspectedCategory ? inspectedCategory.shortLabel : 'Total'}
                  </span>
                  <span className="text-sm font-extrabold text-gray-900 leading-tight mt-0.5">
                    {formatCompactRupiah(inspectedCategory ? inspectedCategory.total : analytics.grandTotal)}
                  </span>
                  {inspectedCategory && (
                    <span className="text-[10px] font-bold text-blue-600 mt-0.5">
                      {inspectedCategory.percent.toFixed(1)}%
                    </span>
                  )}
                </div>
              </div>

              <div className="w-full flex-1 space-y-2.5">
                {analytics.categories.map((cat) => (
                  <div
                    key={cat.key}
                    onMouseEnter={() => setActiveCategoryKey(cat.key)}
                    onMouseLeave={() => setActiveCategoryKey(null)}
                    onClick={() => onSelectJenis(selectedJenis === cat.key ? 'ALL' : cat.key)}
                    className={`p-2 rounded-lg border cursor-pointer transition-colors ${
                      activeCategoryKey === cat.key || selectedJenis === cat.key
                        ? 'bg-gray-50 border-gray-300'
                        : 'border-transparent hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-semibold text-gray-700 flex items-center gap-1.5 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${cat.dotClass}`} />
                        <span className="truncate">{cat.label}</span>
                      </span>
                      <span className="font-bold text-gray-900 shrink-0">{cat.percent.toFixed(1)}%</span>
                    </div>
                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${cat.barClass}`}
                        style={{ width: `${Math.max(cat.percent, cat.total > 0 ? 3 : 0)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-gray-500 mt-1">
                      <span>Rp {cat.total.toLocaleString('id-ID')}</span>
                      <span>{cat.count} transaksi</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Grafik 2: Stacked Bar Chart Bulanan (Jan - Des) */}
          <div className="lg:col-span-7 bg-white border border-gray-200 rounded-xl p-4 shadow-2xs flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-3">
              <div>
                <h4 className="text-sm font-bold text-gray-800">Tren Pengeluaran Bulanan (Jan–Des)</h4>
                <p className="text-[11px] text-gray-500">
                  Sentuh atau arahkan kursor ke batang bulan untuk melihat rincian biaya.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px]">
                {LEGALITAS_CATEGORY_META.map((meta) => (
                  <span key={meta.key} className="inline-flex items-center gap-1 text-gray-600 font-medium">
                    <span className={`w-2.5 h-2.5 rounded-xs ${meta.dotClass}`} />
                    {meta.shortLabel}
                  </span>
                ))}
              </div>
            </div>

            {analytics.grandTotal === 0 ? (
              <div className="flex-1 min-h-[180px] flex items-center justify-center bg-gray-50 rounded-lg border border-dashed border-gray-200 text-xs text-gray-500 p-4 text-center">
                Belum ada transaksi pembayaran legalitas pada {yearLabel.toLowerCase()}.
              </div>
            ) : (
              <>
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${chartW} ${chartH}`}
                    className="w-full min-w-[440px] h-auto select-none"
                    role="img"
                    aria-label="Grafik batang bertumpuk pengeluaran legalitas bulanan"
                  >
                    {/* Gridlines & Y-Axis Labels */}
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
                            stroke={ratio === 0 ? '#cbd5e1' : '#f1f5f9'}
                            strokeWidth="1"
                          />
                          <text
                            x={padLeft - 8}
                            y={y + 3.5}
                            textAnchor="end"
                            className="fill-gray-400 text-[10px]"
                          >
                            {formatCompactRupiah(val)}
                          </text>
                        </g>
                      );
                    })}

                    {/* Stacked Bars per Month */}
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
                          onClick={() => setActiveMonthIdx((prev) => (prev === m.idx ? null : m.idx))}
                        >
                          <rect
                            x={colX + 2}
                            y={padTop}
                            width={colStep - 4}
                            height={plotH}
                            rx="4"
                            fill={isHighlighted ? '#eff6ff' : 'transparent'}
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
                              rx="2"
                            />
                          ))}
                          <text
                            x={colX + colStep / 2}
                            y={padTop + plotH + 16}
                            textAnchor="middle"
                            className={`text-[10px] ${
                              isHighlighted ? 'fill-blue-700 font-bold' : 'fill-gray-500'
                            }`}
                          >
                            {m.shortName}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Detail Bulan Aktif / Puncak */}
                {displayedMonth && (
                  <div className="mt-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <div className="font-semibold text-gray-800">
                      {activeMonthIdx !== null ? 'Detail' : 'Puncak'} {displayedMonth.fullName}:{' '}
                      <span className="text-blue-700 font-bold">
                        Rp {displayedMonth.total.toLocaleString('id-ID')}
                      </span>{' '}
                      <span className="text-gray-500 font-normal">({displayedMonth.count} transaksi)</span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-600">
                      {LEGALITAS_CATEGORY_META.map((meta) => (
                        <span key={meta.key}>
                          {meta.shortLabel}:{' '}
                          <strong>Rp {(displayedMonth[meta.key] || 0).toLocaleString('id-ID')}</strong>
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
