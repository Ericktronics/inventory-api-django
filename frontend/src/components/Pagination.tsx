import { Button } from "@/components/ui/button";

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
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-3 text-sm">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onPageChange(page - 1)}
        disabled={page <= 1}
      >
        Previous
      </Button>
      <span className="text-muted-foreground">
        Page {page} of {pageCount}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onPageChange(page + 1)}
        disabled={page >= pageCount}
      >
        Next
      </Button>
    </nav>
  );
}
