import { useState } from "react";
import { ApiError } from "../api/client.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import { createResource, deleteResource, listResource, updateResource } from "../api/resources.ts";
import EmptyState from "../components/EmptyState.tsx";
import ErrorMessage, { toDisplayable, type DisplayableError } from "../components/ErrorMessage.tsx";
import Loading from "../components/Loading.tsx";
import Pagination from "../components/Pagination.tsx";
import ResourceForm, {
  type ResourceField,
  type ResourceValues,
} from "../components/ResourceForm.tsx";
import useApi from "../hooks/useApi.ts";
import type { ChangeEvent } from "react";

import type { Category } from "../api/inventory.ts";

interface Page<T> {
  count: number;
  results: T[];
}

type Panel = Category | "new" | null;

const PATH = "/api/v1/categories/";
const ORDERING_OPTIONS = [
  { value: "name", label: "Name A–Z" },
  { value: "-name", label: "Name Z–A" },
  { value: "item_count", label: "Fewest items" },
  { value: "-item_count", label: "Most items" },
];
const FIELDS: ResourceField[] = [
  { name: "name", label: "Name", required: true },
  { name: "description", label: "Description", type: "textarea" },
];
const EMPTY_VALUES = { name: "", description: "" };

const toValues = (category: Category): ResourceValues => ({
  name: category.name,
  description: category.description ?? "",
});
const PROTECTED_MESSAGE = "This category has items and cannot be deleted.";

export default function CategoriesPage() {
  const { user } = useAuth();
  const isStaff = Boolean(user?.is_staff);
  const [search, setSearch] = useState("");
  const [ordering, setOrdering] = useState("name");
  const [page, setPage] = useState(1);
  // null: no form open; "new": create form; otherwise the category being edited.
  const [panel, setPanel] = useState<Panel>(null);
  const [formError, setFormError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<DisplayableError | null>(null);

  const { data, error, loading, reload } = useApi(
    () => listResource<Page<Category>>(PATH, { search, ordering, page }),
    [search, ordering, page],
  );

  function changeFilter(setter: (value: string) => void) {
    return (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setter(event.target.value);
      setPage(1);
    };
  }

  function openPanel(next: Panel) {
    setFormError(null);
    setActionError(null);
    setPanel(next);
  }

  async function save(values: ResourceValues) {
    setFormError(null);
    if (panel === null) return;
    try {
      if (panel === "new") await createResource(PATH, values);
      else await updateResource(PATH, panel.id, values);
      setPanel(null);
      reload();
    } catch (err) {
      setFormError(err);
    }
  }

  async function remove(category: Category) {
    if (!window.confirm(`Delete category "${category.name}"?`)) return;
    setActionError(null);
    try {
      await deleteResource(PATH, category.id);
      reload();
    } catch (err) {
      setActionError(
        err instanceof ApiError && err.code === "protected"
          ? { detail: PROTECTED_MESSAGE }
          : toDisplayable(err),
      );
    }
  }

  const rows = data?.results ?? [];

  return (
    <section>
      <header className="page-header">
        <h1>Categories</h1>
      </header>
      <div className="toolbar">
        <label>
          Search
          <input type="search" value={search} onChange={changeFilter(setSearch)} />
        </label>
        <label>
          Sort by
          <select value={ordering} onChange={changeFilter(setOrdering)}>
            {ORDERING_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {isStaff && (
          <button type="button" className="toolbar-action" onClick={() => openPanel("new")}>
            New category
          </button>
        )}
      </div>

      {isStaff && panel !== null && (
        <ResourceForm
          key={panel === "new" ? "new" : panel.id}
          fields={FIELDS}
          initialValues={panel === "new" ? EMPTY_VALUES : toValues(panel)}
          submitLabel={panel === "new" ? "Create" : "Save"}
          error={toDisplayable(formError)}
          onSubmit={save}
          onCancel={() => setPanel(null)}
        />
      )}

      <ErrorMessage error={actionError} />
      {loading && <Loading />}
      <ErrorMessage error={toDisplayable(error)} />

      {!loading && !error && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Description</th>
                  <th scope="col" className="num">
                    Items
                  </th>
                  {isStaff && <th scope="col">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((category) => (
                  <tr key={category.id}>
                    <td>{category.name}</td>
                    <td>{category.description}</td>
                    <td className="num">{category.item_count}</td>
                    {isStaff && (
                      <td>
                        <button type="button" onClick={() => openPanel(category)}>
                          Edit
                        </button>{" "}
                        <button type="button" className="danger" onClick={() => remove(category)}>
                          Delete
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length === 0 && <EmptyState title="No categories found." />}
          <Pagination page={page} count={data?.count ?? 0} onPageChange={setPage} />
        </>
      )}
    </section>
  );
}
