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

const selectClassName =
  "h-9 min-w-[120px] rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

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
    <section className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Categories</h1>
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
            Sort by
            <select
              value={ordering}
              onChange={changeFilter(setOrdering)}
              className={selectClassName}
            >
              {ORDERING_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Label>
        </div>
        {isStaff && (
          <Button type="button" className="ml-auto" onClick={() => openPanel("new")}>
            New category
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
                    <TableHead scope="col">Description</TableHead>
                    <TableHead scope="col" className="text-right">
                      Items
                    </TableHead>
                    {isStaff && <TableHead scope="col">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((category) => (
                    <TableRow key={category.id}>
                      <TableCell>{category.name}</TableCell>
                      <TableCell>{category.description}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {category.item_count}
                      </TableCell>
                      {isStaff && (
                        <TableCell>
                          <div className="flex gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => openPanel(category)}
                            >
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="xs"
                              onClick={() => remove(category)}
                            >
                              Delete
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          {rows.length === 0 && <EmptyState title="No categories found." />}
          <Pagination page={page} count={data?.count ?? 0} onPageChange={setPage} />
        </>
      )}
    </section>
  );
}
