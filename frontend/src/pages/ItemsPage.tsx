import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { downloadItemsCsv, listCategories, listItems } from "../api/inventory.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import EmptyState from "../components/EmptyState.tsx";
import ErrorMessage, { toDisplayable } from "../components/ErrorMessage.tsx";
import ItemTable from "../components/ItemTable.tsx";
import Loading from "../components/Loading.tsx";
import Pagination from "../components/Pagination.tsx";
import useApi from "../hooks/useApi.ts";

const FILTER_KEYS = [
  "search",
  "category",
  "is_active",
  "min_price",
  "max_price",
  "ordering",
] as const;

const ORDERINGS = [
  { value: "name", label: "Name A–Z" },
  { value: "-name", label: "Name Z–A" },
  { value: "price", label: "Price, low to high" },
  { value: "-price", label: "Price, high to low" },
  { value: "stock", label: "Stock, low to high" },
  { value: "-stock", label: "Stock, high to low" },
];

// The URL is the source of truth for filters and page, so a link reproduces the view.
type FilterKey = (typeof FILTER_KEYS)[number];
type Filters = Partial<Record<FilterKey | "page", string>>;

function readParams(searchParams: URLSearchParams): Filters {
  const params: Filters = {};
  for (const key of [...FILTER_KEYS, "page"] as const) {
    const value = searchParams.get(key);
    if (value) params[key] = value;
  }
  return params;
}

function buildSearch(filters: Filters) {
  const search = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    if (filters[key]) search.set(key, filters[key]);
  }
  return search;
}

export default function ItemsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.toString();
  const page = Number(searchParams.get("page")) || 1;

  const items = useApi(() => listItems(readParams(searchParams)), [query]);
  const categories = useApi(listCategories, []);

  // The form edits a draft and only writes to the URL on submit.
  const [draft, setDraft] = useState(() => readParams(searchParams));

  function updateDraft(key: FilterKey, value: string) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchParams(buildSearch(draft));
  }

  function goToPage(next: number) {
    const search = new URLSearchParams(searchParams);
    search.set("page", String(next));
    setSearchParams(search);
  }

  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<unknown>(null);

  async function handleDownload() {
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadItemsCsv(readParams(searchParams));
    } catch (error) {
      setDownloadError(error);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section>
      <header className="page-header">
        <h1>Items</h1>
        <div className="page-actions">
          <button type="button" onClick={handleDownload} disabled={downloading}>
            {downloading ? "Downloading…" : "Download CSV"}
          </button>
          {user?.is_staff && (
            <Link to="/items/new" className="button button-primary">
              New item
            </Link>
          )}
        </div>
      </header>
      <ErrorMessage error={toDisplayable(downloadError)} />

      <form aria-label="Filter items" className="toolbar" onSubmit={applyFilters}>
        <div className="field">
          <label htmlFor="filter-search">Search</label>
          <input
            id="filter-search"
            type="search"
            value={draft.search ?? ""}
            onChange={(e) => updateDraft("search", e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="filter-category">Category</label>
          <select
            id="filter-category"
            value={draft.category ?? ""}
            onChange={(e) => updateDraft("category", e.target.value)}
          >
            <option value="">All categories</option>
            {categories.data?.results.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="filter-status">Status</label>
          <select
            id="filter-status"
            value={draft.is_active ?? ""}
            onChange={(e) => updateDraft("is_active", e.target.value)}
          >
            <option value="">Active and inactive</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="filter-min-price">Min price</label>
          <input
            id="filter-min-price"
            type="number"
            min="0"
            step="0.01"
            value={draft.min_price ?? ""}
            onChange={(e) => updateDraft("min_price", e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="filter-max-price">Max price</label>
          <input
            id="filter-max-price"
            type="number"
            min="0"
            step="0.01"
            value={draft.max_price ?? ""}
            onChange={(e) => updateDraft("max_price", e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="filter-ordering">Sort by</label>
          <select
            id="filter-ordering"
            value={draft.ordering ?? ""}
            onChange={(e) => updateDraft("ordering", e.target.value)}
          >
            <option value="">Default</option>
            {ORDERINGS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <button type="submit">Apply</button>
      </form>
      <ErrorMessage error={toDisplayable(categories.error)} />

      {items.data ? (
        items.data.results.length > 0 ? (
          <>
            <ItemTable items={items.data.results} />
            <Pagination page={page} count={items.data.count} onPageChange={goToPage} />
          </>
        ) : (
          <EmptyState title="No items match these filters." />
        )
      ) : items.error ? (
        <ErrorMessage error={toDisplayable(items.error)} />
      ) : (
        <Loading label="Loading items…" />
      )}
    </section>
  );
}
