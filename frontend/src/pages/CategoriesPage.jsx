import { useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { createResource, deleteResource, listResource, updateResource } from "../api/resources.js";
import ErrorMessage from "../components/ErrorMessage.jsx";
import Loading from "../components/Loading.jsx";
import Pagination from "../components/Pagination.jsx";
import ResourceForm from "../components/ResourceForm.jsx";
import useApi from "../hooks/useApi.js";

const PATH = "/api/v1/categories/";
const ORDERING_OPTIONS = [
  { value: "name", label: "Name A–Z" },
  { value: "-name", label: "Name Z–A" },
  { value: "item_count", label: "Fewest items" },
  { value: "-item_count", label: "Most items" },
];
const FIELDS = [
  { name: "name", label: "Name", required: true },
  { name: "description", label: "Description", type: "textarea" },
];
const EMPTY_VALUES = { name: "", description: "" };
const PROTECTED_MESSAGE = "This category has items and cannot be deleted.";

export default function CategoriesPage() {
  const { user } = useAuth();
  const isStaff = Boolean(user?.is_staff);
  const [search, setSearch] = useState("");
  const [ordering, setOrdering] = useState("name");
  const [page, setPage] = useState(1);
  // null: no form open; "new": create form; otherwise the category being edited.
  const [panel, setPanel] = useState(null);
  const [formError, setFormError] = useState(null);
  const [actionError, setActionError] = useState(null);

  const { data, error, loading, reload } = useApi(
    () => listResource(PATH, { search, ordering, page }),
    [search, ordering, page],
  );

  function changeFilter(setter) {
    return (event) => {
      setter(event.target.value);
      setPage(1);
    };
  }

  function openPanel(next) {
    setFormError(null);
    setActionError(null);
    setPanel(next);
  }

  async function save(values) {
    setFormError(null);
    try {
      if (panel === "new") await createResource(PATH, values);
      else await updateResource(PATH, panel.id, values);
      setPanel(null);
      reload();
    } catch (err) {
      setFormError(err);
    }
  }

  async function remove(category) {
    if (!window.confirm(`Delete category "${category.name}"?`)) return;
    setActionError(null);
    try {
      await deleteResource(PATH, category.id);
      reload();
    } catch (err) {
      setActionError(err.code === "protected" ? { detail: PROTECTED_MESSAGE } : err);
    }
  }

  const rows = data?.results ?? [];

  return (
    <section>
      <h1>Categories</h1>
      <div className="toolbar">
        <label>
          Search{" "}
          <input
            type="search"
            value={search}
            onChange={changeFilter(setSearch)}
          />
        </label>
        <label>
          Sort by{" "}
          <select value={ordering} onChange={changeFilter(setOrdering)}>
            {ORDERING_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {isStaff && (
          <button type="button" onClick={() => openPanel("new")}>
            New category
          </button>
        )}
      </div>

      {isStaff && panel !== null && (
        <ResourceForm
          key={panel === "new" ? "new" : panel.id}
          fields={FIELDS}
          initialValues={panel === "new" ? EMPTY_VALUES : { ...EMPTY_VALUES, ...panel }}
          submitLabel={panel === "new" ? "Create" : "Save"}
          error={formError}
          onSubmit={save}
          onCancel={() => setPanel(null)}
        />
      )}

      <ErrorMessage error={actionError} />
      {loading && <Loading />}
      <ErrorMessage error={error} />

      {!loading && !error && (
        <>
          <table>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Description</th>
                <th scope="col">Items</th>
                {isStaff && <th scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((category) => (
                <tr key={category.id}>
                  <td>{category.name}</td>
                  <td>{category.description}</td>
                  <td>{category.item_count}</td>
                  {isStaff && (
                    <td>
                      <button type="button" onClick={() => openPanel(category)}>
                        Edit
                      </button>{" "}
                      <button type="button" onClick={() => remove(category)}>
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p>No categories found.</p>}
          <Pagination page={page} count={data?.count ?? 0} onPageChange={setPage} />
        </>
      )}
    </section>
  );
}
