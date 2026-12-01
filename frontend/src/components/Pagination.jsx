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
  filterSuffix = null
}) => {
  const totalPages = Math.ceil(totalItems / pageSize);
  if (totalItems === 0 || totalPages <= 1) return null;

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);
  const pages = buildPageNumbers(safePage, totalPages);

  return (
    <div className="flex flex-col sm:flex-row justify-between items-center gap-3 px-3 py-3 border-t bg-white sm:px-6 mt-3">
      <div className="text-xs sm:text-sm text-gray-700 text-center sm:text-left">
        Menampilkan <span className="font-medium">{startItem}</span> hingga{' '}
        <span className="font-medium">{endItem}</span> dari{' '}
        <span className="font-medium">{totalItems}</span> hasil
        {filterSuffix}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          disabled={safePage === 1}
          className="px-2.5 sm:px-3 py-1.5 sm:py-1 border rounded-lg sm:rounded text-xs sm:text-sm font-medium bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Sebelumnya
        </button>
        <div className="flex flex-wrap justify-center gap-1">
          {pages.map((p, idx) => (
            <button
              key={p === '...' ? `ellipsis-${idx}` : `page-${p}`}
              type="button"
              onClick={() => p !== '...' && onPageChange(p)}
              disabled={p === '...'}
              className={`px-2.5 sm:px-3 py-1.5 sm:py-1 border rounded-lg sm:rounded text-xs sm:text-sm font-medium transition-colors ${
                p === safePage
                  ? 'bg-blue-600 text-white border-blue-600'
                  : p === '...'
                  ? 'bg-transparent border-transparent text-gray-500 cursor-default px-1'
                  : 'bg-white text-gray-700 hover:bg-gray-50'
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
          className="px-2.5 sm:px-3 py-1.5 sm:py-1 border rounded-lg sm:rounded text-xs sm:text-sm font-medium bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Selanjutnya
        </button>
      </div>
    </div>
  );
};

export default Pagination;
