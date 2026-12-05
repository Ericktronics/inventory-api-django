import { useState } from "react";
import { useAuth } from "../auth/AuthContext.tsx";
import { createResource, listResource, updateResource } from "../api/resources.ts";
import ErrorMessage from "../components/ErrorMessage.tsx";
import Loading from "../components/Loading.tsx";
import Pagination from "../components/Pagination.tsx";
import ResourceForm from "../components/ResourceForm.tsx";
import useApi from "../hooks/useApi.ts";

const PATH = "/api/v1/suppliers/";
const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "true", label: "Active" },
  { value: "false", label: "Retired" },
];
const FIELDS = [
  { name: "name", label: "Name", required: true },
  { name: "email", label: "Email", type: "email" },
  { name: "phone", label: "Phone" },
  { name: "is_active", label: "Active", type: "checkbox" },
];
const EMPTY_VALUES = { name: "", email: "", phone: "", is_active: true };

export default function SuppliersPage() {
  const { user } = useAuth();
  const isStaff = Boolean(user?.is_staff);
  const [search, setSearch] = useState("");
  const [isActive, setIsActive] = useState("");
  const [page, setPage] = useState(1);
  // null: no form open; "new": create form; otherwise the supplier being edited.
  const [panel, setPanel] = useState(null);
  const [formError, setFormError] = useState(null);
  const [actionError, setActionError] = useState(null);

  const { data, error, loading, reload } = useApi(
    () => listResource(PATH, { search, is_active: isActive, page }),
    [search, isActive, page],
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

  // Retiring is a soft delete: the supplier keeps its history.
  async function retire(supplier) {
    setActionError(null);
    try {
      await updateResource(PATH, supplier.id, { is_active: false });
      reload();
    } catch (err) {
      setActionError(err);
    }
  }

  const rows = data?.results ?? [];

  return (
    <section>
      <h1>Suppliers</h1>
      <div className="toolbar">
        <label>
          Search{" "}
          <input type="search" value={search} onChange={changeFilter(setSearch)} />
        </label>
        <label>
          Status{" "}
          <select value={isActive} onChange={changeFilter(setIsActive)}>
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {isStaff && (
          <button type="button" onClick={() => openPanel("new")}>
            New supplier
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
                <th scope="col">Email</th>
                <th scope="col">Phone</th>
                <th scope="col">Status</th>
                {isStaff && <th scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((supplier) => (
                <tr key={supplier.id}>
                  <td>{supplier.name}</td>
                  <td>{supplier.email}</td>
                  <td>{supplier.phone}</td>
                  <td>{supplier.is_active ? "Active" : "Retired"}</td>
                  {isStaff && (
                    <td>
                      <button type="button" onClick={() => openPanel(supplier)}>
                        Edit
                      </button>
                      {supplier.is_active && (
                        <>
                          {" "}
                          <button type="button" onClick={() => retire(supplier)}>
                            Retire
                          </button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p>No suppliers found.</p>}
          <Pagination page={page} count={data?.count ?? 0} onPageChange={setPage} />
        </>
      )}
    </section>
  );
}
