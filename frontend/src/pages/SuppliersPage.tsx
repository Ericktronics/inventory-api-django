import { useState } from "react";
import { useAuth } from "../auth/AuthContext.tsx";
import { createResource, listResource, updateResource } from "../api/resources.ts";
import EmptyState from "../components/EmptyState.tsx";
import ErrorMessage, { toDisplayable, type DisplayableError } from "../components/ErrorMessage.tsx";
import Loading from "../components/Loading.tsx";
import Pagination from "../components/Pagination.tsx";
import ResourceForm, {
  type ResourceField,
  type ResourceValues,
} from "../components/ResourceForm.tsx";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import useApi from "../hooks/useApi.ts";
import type { ChangeEvent } from "react";

import type { Supplier } from "../api/inventory.ts";

interface Page<T> {
  count: number;
  results: T[];
}

type Panel = Supplier | "new" | null;

const PATH = "/api/v1/suppliers/";
const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "true", label: "Active" },
  { value: "false", label: "Retired" },
];
const FIELDS: ResourceField[] = [
  { name: "name", label: "Name", required: true },
  { name: "email", label: "Email", type: "email" },
  { name: "phone", label: "Phone" },
  { name: "is_active", label: "Active", type: "checkbox" },
];
const EMPTY_VALUES = { name: "", email: "", phone: "", is_active: true };

const toValues = (supplier: Supplier): ResourceValues => ({
  name: supplier.name,
  email: supplier.email ?? "",
  phone: supplier.phone ?? "",
  is_active: supplier.is_active ?? true,
});

const selectClassName =
  "h-9 min-w-[120px] rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

export default function SuppliersPage() {
  const { user } = useAuth();
  const isStaff = Boolean(user?.is_staff);
  const [search, setSearch] = useState("");
  const [isActive, setIsActive] = useState("");
  const [page, setPage] = useState(1);
  // null: no form open; "new": create form; otherwise the supplier being edited.
  const [panel, setPanel] = useState<Panel>(null);
  const [formError, setFormError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<DisplayableError | null>(null);

  const { data, error, loading, reload } = useApi(
    () => listResource<Page<Supplier>>(PATH, { search, is_active: isActive, page }),
    [search, isActive, page],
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

  // Retiring is a soft delete: the supplier keeps its history.
  async function retire(supplier: Supplier) {
    if (!window.confirm(`Retire supplier "${supplier.name}"?`)) return;
    setActionError(null);
    try {
      await updateResource(PATH, supplier.id, { is_active: false });
      reload();
    } catch (err) {
      setActionError(toDisplayable(err));
    }
  }

  const rows = data?.results ?? [];

  return (
    <section className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Suppliers</h1>
      </header>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label>
            Search
            <Input
              type="search"
              value={search}
              onChange={changeFilter(setSearch)}
              className="min-w-[120px] w-auto"
            />
          </Label>
        </div>
        <div className="flex flex-col gap-1">
          <Label>
            Status
            <select
              value={isActive}
              onChange={changeFilter(setIsActive)}
              className={selectClassName}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Label>
        </div>
        {isStaff && (
          <Button type="button" className="ml-auto" onClick={() => openPanel("new")}>
            New supplier
          </Button>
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
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Name</TableHead>
                    <TableHead scope="col">Email</TableHead>
                    <TableHead scope="col">Phone</TableHead>
                    <TableHead scope="col">Status</TableHead>
                    {isStaff && <TableHead scope="col">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((supplier) => (
                    <TableRow key={supplier.id}>
                      <TableCell>{supplier.name}</TableCell>
                      <TableCell>{supplier.email}</TableCell>
                      <TableCell>{supplier.phone}</TableCell>
                      <TableCell>
                        <Badge variant={supplier.is_active ? "default" : "secondary"}>
                          {supplier.is_active ? "Active" : "Retired"}
                        </Badge>
                      </TableCell>
                      {isStaff && (
                        <TableCell>
                          <div className="flex gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => openPanel(supplier)}
                            >
                              Edit
                            </Button>
                            {supplier.is_active && (
                              <Button
                                type="button"
                                variant="destructive"
                                size="xs"
                                onClick={() => retire(supplier)}
                              >
                                Retire
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          {rows.length === 0 && <EmptyState title="No suppliers found." />}
          <Pagination page={page} count={data?.count ?? 0} onPageChange={setPage} />
        </>
      )}
    </section>
  );
}
