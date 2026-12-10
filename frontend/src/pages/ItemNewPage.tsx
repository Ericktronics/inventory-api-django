import { Link, useNavigate } from "react-router-dom";
import { createItem, listCategories } from "../api/inventory.ts";
import ErrorMessage, { toDisplayable } from "../components/ErrorMessage.tsx";
import ItemForm from "../components/ItemForm.tsx";
import Loading from "../components/Loading.tsx";
import StaffOnly from "../components/StaffOnly.tsx";
import useApi from "../hooks/useApi.ts";

function NewItemForm() {
  const navigate = useNavigate();
  const categories = useApi(listCategories, []);

  if (categories.error) return <ErrorMessage error={toDisplayable(categories.error)} />;
  if (!categories.data) return <Loading label="Loading categories…" />;

  return (
    <ItemForm
      categories={categories.data.results}
      submitLabel="Create item"
      onSave={async (payload) => {
        const item = await createItem(payload);
        navigate(`/items/${item.id}`);
      }}
    />
  );
}

export default function ItemNewPage() {
  return (
    <div>
      <p className="mb-2 text-sm">
        <Link to="/items" className="text-primary underline-offset-4 hover:underline">
          Back to items
        </Link>
      </p>
      <h1 className="mb-4 text-2xl font-semibold">New item</h1>
      <StaffOnly>
        <NewItemForm />
      </StaffOnly>
    </div>
  );
}
