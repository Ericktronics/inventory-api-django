import { useSearchParams } from "react-router-dom";
import { listLowStock } from "../api/inventory.js";
import EmptyState from "../components/EmptyState.jsx";
import ErrorMessage from "../components/ErrorMessage.jsx";
import ItemTable from "../components/ItemTable.jsx";
import Loading from "../components/Loading.jsx";
import Pagination from "../components/Pagination.jsx";
import useApi from "../hooks/useApi.js";

export default function LowStockPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get("page")) || 1;
  const items = useApi(() => listLowStock({ page }), [page]);

  return (
    <section>
      <h1>Low stock</h1>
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
        <ErrorMessage error={items.error} />
      ) : (
        <Loading label="Loading low-stock items…" />
      )}
    </section>
  );
}
