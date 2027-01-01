import React from 'react';
import { ROWS_PER_PAGE } from '../utils/pagination';

const buildPageNumbers = (currentPage, totalPages) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, '...', totalPages];
  }
  if (currentPage >= totalPages - 3) {
    return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
};

/** Shared pagination bar displaying range summary, page buttons, and prev/next controls. */
const Pagination = ({
  currentPage,
  totalItems,
  pageSize = ROWS_PER_PAGE,
  onPageChange,
  filterSuffix = null,
  compactMobile = false
}) => {
  const totalPages = Math.ceil(totalItems / pageSize);
  if (totalItems === 0 || totalPages <= 1) return null;

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);
  const pages = buildPageNumbers(safePage, totalPages);

  return (
    <nav
      aria-label="Navigasi halaman"
      className={
        compactMobile
          ? 'mt-4 pt-3.5 md:border-t md:border-[#e6ecf4] md:bg-white'
          : 'flex flex-col md:flex-row justify-between items-center gap-3 pt-4 mt-4 border-t border-[#e6ecf4] bg-white'
      }
    >
      {compactMobile ? (
        <>
          {/* Compact Mobile Bar (< md) */}
          <div className="flex md:hidden items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#55657d] tabular-nums">
              {startItem}–{endItem} dari {totalItems}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Halaman sebelumnya"
                onClick={() => onPageChange(Math.max(1, safePage - 1))}
                disabled={safePage === 1}
                className="cursor-pointer w-8 h-8 rounded-full bg-white border border-[#d6dfec] text-[#334155] hover:bg-[#f4f7fc] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5" aria-hidden="true">
                  <path d="m12.5 5-5 5 5 5" />
                </svg>
              </button>
              <span className="min-w-[54px] h-8 px-2.5 rounded-full bg-[#edf3ff] text-[#1f4bb3] text-[12px] font-bold inline-flex items-center justify-center tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                aria-label="Halaman selanjutnya"
                onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
                disabled={safePage === totalPages}
                className="cursor-pointer w-8 h-8 rounded-full bg-white border border-[#d6dfec] text-[#334155] hover:bg-[#f4f7fc] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5" aria-hidden="true">
                  <path d="m7.5 5 5 5-5 5" />
                </svg>
              </button>
            </div>
          </div>

          {/* Desktop Bar (>= md) */}
          <div className="hidden md:flex justify-between items-center gap-3">
            <div className="text-[13px] text-[#55657d]">
              Menampilkan <span className="font-semibold text-[#0f1d38]">{startItem}</span> hingga{' '}
              <span className="font-semibold text-[#0f1d38]">{endItem}</span> dari{' '}
              <span className="font-semibold text-[#0f1d38]">{totalItems}</span> hasil
              {filterSuffix}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onPageChange(Math.max(1, safePage - 1))}
                disabled={safePage === 1}
                className="inline-flex items-center justify-center cursor-pointer h-8 px-3 border border-[#d6dfec] rounded-lg text-[12.5px] font-semibold bg-white text-[#334155] hover:bg-[#f4f7fc] disabled:opacity-45 disabled:cursor-not-allowed transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
              >
                Sebelumnya
              </button>

              <div className="flex items-center gap-1">
                {pages.map((p, idx) => (
                  <button
                    key={p === '...' ? `ellipsis-${idx}` : `page-${p}`}
                    type="button"
                    aria-current={p === safePage ? 'page' : undefined}
                    onClick={() => p !== '...' && onPageChange(p)}
                    disabled={p === '...'}
                    className={`min-w-[30px] h-8 px-2 border rounded-full text-[12.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
                      p === safePage
                        ? 'bg-[#1f4bb3] text-white border-[#1f4bb3] shadow-[0_3px_10px_-3px_rgba(31,75,179,0.5)]'
                        : p === '...'
                          ? 'bg-transparent border-transparent text-[#64748b] cursor-default px-1'
                          : 'cursor-pointer bg-white text-[#334155] border-[#d6dfec] hover:bg-[#f4f7fc]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
                disabled={safePage === totalPages}
                className="inline-flex items-center justify-center gap-1 cursor-pointer h-8 px-3 border border-[#d6dfec] rounded-lg text-[12.5px] font-semibold bg-white text-[#334155] hover:bg-[#f4f7fc] disabled:opacity-45 disabled:cursor-not-allowed transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
              >
                <span>Selanjutnya</span>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5" aria-hidden="true">
                  <path d="m7.5 5 5 5-5 5" />
                </svg>
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="text-[12.5px] sm:text-[13px] text-[#55657d] text-center md:text-left">
            Menampilkan <span className="font-semibold text-[#0f1d38]">{startItem}</span> hingga{' '}
            <span className="font-semibold text-[#0f1d38]">{endItem}</span> dari{' '}
            <span className="font-semibold text-[#0f1d38]">{totalItems}</span> hasil
            {filterSuffix}
          </div>

          {/* Mobile: angka halaman dulu, lalu tombol Sebelumnya / Selanjutnya; Desktop: satu baris rapi */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => onPageChange(Math.max(1, safePage - 1))}
              disabled={safePage === 1}
              className="hidden sm:inline-flex items-center justify-center cursor-pointer h-8 px-3 border border-[#d6dfec] rounded-lg text-[12.5px] font-semibold bg-white text-[#334155] hover:bg-[#f4f7fc] disabled:opacity-45 disabled:cursor-not-allowed transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
            >
              Sebelumnya
            </button>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {pages.map((p, idx) => (
                <button
                  key={p === '...' ? `ellipsis-${idx}` : `page-${p}`}
                  type="button"
                  aria-current={p === safePage ? 'page' : undefined}
                  onClick={() => p !== '...' && onPageChange(p)}
                  disabled={p === '...'}
                  className={`min-w-[32px] h-8 px-2 border rounded-lg text-[12.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
                    p === safePage
                      ? 'bg-[#1f4bb3] text-white border-[#1f4bb3] shadow-[0_3px_10px_-3px_rgba(31,75,179,0.5)]'
                      : p === '...'
                        ? 'bg-transparent border-transparent text-[#64748b] cursor-default px-1'
                        : 'cursor-pointer bg-white text-[#334155] border-[#d6dfec] hover:bg-[#f4f7fc]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
              disabled={safePage === totalPages}
              className="hidden sm:inline-flex items-center justify-center cursor-pointer h-8 px-3 border border-[#d6dfec] rounded-lg text-[12.5px] font-semibold bg-white text-[#334155] hover:bg-[#f4f7fc] disabled:opacity-45 disabled:cursor-not-allowed transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
            >
              Selanjutnya
            </button>

            {/* Mobile Prev/Next Row */}
            <div className="flex sm:hidden items-center justify-center gap-2 mt-0.5">
              <button
                type="button"
                onClick={() => onPageChange(Math.max(1, safePage - 1))}
                disabled={safePage === 1}
                className="cursor-pointer h-8 px-3.5 border border-[#d6dfec] rounded-lg text-[12.5px] font-semibold bg-white text-[#334155] hover:bg-[#f4f7fc] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
                disabled={safePage === totalPages}
                className="cursor-pointer h-8 px-3.5 border border-[#d6dfec] rounded-lg text-[12.5px] font-semibold bg-white text-[#334155] hover:bg-[#f4f7fc] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                Selanjutnya
              </button>
            </div>
          </div>
        </>
      )}
    </nav>
  );
};

export default Pagination;
