import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { listCategories, listItems } from "../api/inventory.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import EmptyState from "../components/EmptyState.tsx";
import ErrorMessage, { toDisplayable } from "../components/ErrorMessage.tsx";
import ItemTable from "../components/ItemTable.tsx";
import Loading from "../components/Loading.tsx";
import Pagination from "../components/Pagination.tsx";
import { Button } from "../components/ui/button.tsx";
import { Card, CardContent } from "../components/ui/card.tsx";
import { Input } from "../components/ui/input.tsx";
import { Label } from "../components/ui/label.tsx";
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

// Native selects keep the filters working with plain form semantics; they share Input's styling.
const SELECT_CLASS =
  "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30";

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

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Items</h1>
        {user?.is_staff && (
          <Button asChild className="!text-primary-foreground !no-underline">
            <Link to="/items/new">New item</Link>
          </Button>
        )}
      </header>

      <Card className="py-4">
        <CardContent>
          <form
            aria-label="Filter items"
            className="!grid !max-w-none grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={applyFilters}
          >
            <div className="flex flex-col gap-1.5">
              <Label className="!items-start !text-left" htmlFor="filter-search">
                Search
              </Label>
              <Input
                id="filter-search"
                type="search"
                value={draft.search ?? ""}
                onChange={(e) => updateDraft("search", e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="!items-start !text-left" htmlFor="filter-category">
                Category
              </Label>
              <select
                id="filter-category"
                className={SELECT_CLASS}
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

            <div className="flex flex-col gap-1.5">
              <Label className="!items-start !text-left" htmlFor="filter-status">
                Status
              </Label>
              <select
                id="filter-status"
                className={SELECT_CLASS}
                value={draft.is_active ?? ""}
                onChange={(e) => updateDraft("is_active", e.target.value)}
              >
                <option value="">Active and inactive</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="!items-start !text-left" htmlFor="filter-min-price">
                Min price
              </Label>
              <Input
                id="filter-min-price"
                type="number"
                min="0"
                step="0.01"
                value={draft.min_price ?? ""}
                onChange={(e) => updateDraft("min_price", e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="!items-start !text-left" htmlFor="filter-max-price">
                Max price
              </Label>
              <Input
                id="filter-max-price"
                type="number"
                min="0"
                step="0.01"
                value={draft.max_price ?? ""}
                onChange={(e) => updateDraft("max_price", e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="!items-start !text-left" htmlFor="filter-ordering">
                Sort by
              </Label>
              <select
                id="filter-ordering"
                className={SELECT_CLASS}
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

            <div>
              <Button type="submit">Apply</Button>
            </div>
          </form>
        </CardContent>
      </Card>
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
