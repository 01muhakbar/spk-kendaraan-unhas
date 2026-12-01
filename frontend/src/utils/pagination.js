export const ROWS_PER_PAGE = 10;

/** Returns clamped currentPage and sliced items for client-side pagination. */
export const paginateItems = (items, page, pageSize = ROWS_PER_PAGE) => {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  return {
    currentPage,
    totalPages,
    items: items.slice(startIndex, startIndex + pageSize)
  };
};
