export const PAGE_SIZE = 20;

// Page controls for DRF page-number pagination. `count` is the total number of rows.
interface PaginationProps {
  page: number;
  count: number;
  onPageChange: (page: number) => void;
  pageSize?: number;
}

export default function Pagination({
  page,
  count,
  onPageChange,
  pageSize = PAGE_SIZE,
}: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(count / pageSize));
  return (
    <nav aria-label="Pagination" className="pagination">
      <button type="button" onClick={() => onPageChange(page - 1)} disabled={page <= 1}>
        Previous
      </button>
      <span>
        Page {page} of {pageCount}
      </span>
      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={page >= pageCount}
      >
        Next
      </button>
    </nav>
  );
}
