import { Link, useNavigate } from "react-router-dom";
import { createItem, listCategories } from "../api/inventory.js";
import ErrorMessage from "../components/ErrorMessage.jsx";
import ItemForm from "../components/ItemForm.jsx";
import Loading from "../components/Loading.jsx";
import StaffOnly from "../components/StaffOnly.jsx";
import useApi from "../hooks/useApi.js";

function NewItemForm() {
  const navigate = useNavigate();
  const categories = useApi(listCategories, []);

  if (categories.error) return <ErrorMessage error={categories.error} />;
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
      <p>
        <Link to="/items">Back to items</Link>
      </p>
      <h1>New item</h1>
      <StaffOnly>
        <NewItemForm />
      </StaffOnly>
    </div>
  );
}
