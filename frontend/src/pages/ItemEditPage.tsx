import { Link, useNavigate, useParams } from "react-router-dom";
import { getItem, listCategories, updateItem } from "../api/inventory.ts";
import ErrorMessage, { toDisplayable } from "../components/ErrorMessage.tsx";
import ItemForm, { toFormValues } from "../components/ItemForm.tsx";
import Loading from "../components/Loading.tsx";
import StaffOnly from "../components/StaffOnly.tsx";
import useApi from "../hooks/useApi.ts";

function EditItemForm({ id }: { id: string }) {
  const navigate = useNavigate();
  const item = useApi(() => getItem(id), [id]);
  const categories = useApi(listCategories, []);

  const error = toDisplayable(item.error || categories.error);
  if (error) return <ErrorMessage error={error} />;
  if (!item.data || !categories.data) return <Loading label="Loading item…" />;

  return (
    <ItemForm
      initial={toFormValues(item.data)}
      categories={categories.data.results}
      submitLabel="Save changes"
      onSave={async (payload) => {
        await updateItem(id, payload);
        navigate(`/items/${id}`);
      }}
    />
  );
}

export default function ItemEditPage() {
  const { id = "" } = useParams();
  return (
    <div>
      <p className="mb-2 text-sm">
        <Link to={`/items/${id}`} className="text-primary underline-offset-4 hover:underline">
          Back to item
        </Link>
      </p>
      <h1 className="mb-4 text-2xl font-semibold">Edit item</h1>
      <StaffOnly>
        <EditItemForm id={id} />
      </StaffOnly>
    </div>
  );
}
