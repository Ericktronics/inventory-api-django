import { useSearchParams } from "react-router-dom";
import { listLowStock } from "../api/inventory.ts";
import EmptyState from "../components/EmptyState.tsx";
import ErrorMessage, { toDisplayable } from "../components/ErrorMessage.tsx";
import ItemTable from "../components/ItemTable.tsx";
import Loading from "../components/Loading.tsx";
import Pagination from "../components/Pagination.tsx";
import useApi from "../hooks/useApi.ts";

export default function LowStockPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get("page")) || 1;
  const items = useApi(() => listLowStock({ page }), [page]);

  return (
    <section className="flex flex-col gap-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Low stock</h1>
      </header>
      {items.data ? (
        items.data.results.length > 0 ? (
          <>
            <ItemTable items={items.data.results} />
            <Pagination
              page={page}
              count={items.data.count}
              onPageChange={(next) => setSearchParams({ page: String(next) })}
            />
          </>
        ) : (
          <EmptyState title="Nothing is low on stock." />
        )
      ) : items.error ? (
        <ErrorMessage error={toDisplayable(items.error)} />
      ) : (
        <Loading label="Loading low-stock items…" />
      )}
    </section>
  );
}
