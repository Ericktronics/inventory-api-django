import { useState, type FormEvent } from "react";
import { ApiError, type FieldErrors } from "../api/client.ts";
import type { Category, Item } from "../api/inventory.ts";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import ErrorMessage, { type DisplayableError } from "./ErrorMessage.tsx";

const FIELDS = ["sku", "name", "description", "category", "price", "reorder_level", "is_active"];

// Native select styled like Input. The Radix Select primitive renders no <select>, so it is not used here.
const SELECT_CLASS =
  "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

export interface ItemFormValues {
  sku: string;
  name: string;
  description: string;
  category: string;
  price: string;
  reorder_level: string;
  is_active: boolean;
}

const BLANK: ItemFormValues = {
  sku: "",
  name: "",
  description: "",
  category: "",
  price: "",
  reorder_level: "0",
  is_active: true,
};

// Turns an item from the API into form values. `stock` is never edited here.
export function toFormValues(item: Item): ItemFormValues {
  return {
    sku: item.sku,
    name: item.name,
    description: item.description ?? "",
    category: String(item.category),
    price: item.price,
    reorder_level: String(item.reorder_level),
    is_active: item.is_active ?? true,
  };
}

// Builds the request body. Only editable fields are sent, so `stock` never leaves the form.
function toPayload(values: ItemFormValues) {
  return {
    sku: values.sku,
    name: values.name,
    description: values.description,
    category: values.category === "" ? null : Number(values.category),
    price: values.price,
    reorder_level: values.reorder_level,
    is_active: values.is_active,
  };
}

// Checks the rules the browser cannot enforce here (the form is noValidate).
// The API repeats them; this only saves a round trip. An empty price is left to the API.
function clientErrors(values: ItemFormValues): FieldErrors {
  const errors: FieldErrors = {};
  const price = values.price.trim();
  if (price !== "" && !(Number(price) >= 0)) {
    errors.price = ["Price must be 0 or more."];
  }
  return errors;
}

function messageOf(messages: unknown): string {
  return [messages].flat().join(" ");
}

function FieldError({ id, messages }: { id: string; messages: unknown }) {
  if (!messages) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {messageOf(messages)}
    </p>
  );
}

/**
 * Shared create and edit form for items.
 * `onSave(payload)` returns a promise; DRF field errors are shown next to their fields.
 */
interface ItemFormProps {
  initial?: ItemFormValues;
  categories: Category[];
  submitLabel: string;
  onSave: (payload: ReturnType<typeof toPayload>) => Promise<unknown>;
}

export default function ItemForm({
  initial = BLANK,
  categories,
  submitLabel,
  onSave,
}: ItemFormProps) {
  const [values, setValues] = useState<ItemFormValues>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<DisplayableError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function update<K extends keyof ItemFormValues>(field: K, value: ItemFormValues[K]) {
    setValues((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setFormError(null);
    const local = clientErrors(values);
    if (Object.keys(local).length > 0) {
      setErrors(local);
      return;
    }
    setSubmitting(true);
    try {
      await onSave(toPayload(values));
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors) {
        const { non_field_errors: nonField, ...fieldErrors } = error.fieldErrors;
        setErrors(fieldErrors);
        // Errors for fields this form does not show still need to be visible.
        const hidden = Object.entries(fieldErrors).filter(([f]) => !FIELDS.includes(f));
        const messages = [nonField, ...hidden.map(([, m]) => m)].filter(Boolean);
        setFormError(messages.length ? { detail: messages.map(messageOf).join(" ") } : null);
      } else {
        setFormError(
          error instanceof ApiError ? error : { detail: "Could not reach the server. Try again." },
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const fieldError = (field: string) => ({
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `${field}-error` : undefined,
  });

  return (
    <Card className="mb-4">
      <CardContent>
        <form aria-label="Item" onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <ErrorMessage error={formError} />

          <div className="flex flex-col gap-1">
            <Label htmlFor="item-sku" className="items-start">
              SKU
            </Label>
            <Input
              id="item-sku"
              type="text"
              maxLength={40}
              required
              value={values.sku}
              onChange={(e) => update("sku", e.target.value)}
              {...fieldError("sku")}
            />
            <FieldError id="sku-error" messages={errors.sku} />
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="item-name" className="items-start">
              Name
            </Label>
            <Input
              id="item-name"
              type="text"
              required
              value={values.name}
              onChange={(e) => update("name", e.target.value)}
              {...fieldError("name")}
            />
            <FieldError id="name-error" messages={errors.name} />
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="item-description" className="items-start">
              Description
            </Label>
            <Textarea
              id="item-description"
              value={values.description}
              onChange={(e) => update("description", e.target.value)}
              {...fieldError("description")}
            />
            <FieldError id="description-error" messages={errors.description} />
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="item-category" className="items-start">
              Category
            </Label>
            <select
              id="item-category"
              className={SELECT_CLASS}
              required
              value={values.category}
              onChange={(e) => update("category", e.target.value)}
              {...fieldError("category")}
            >
              <option value="">Choose a category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <FieldError id="category-error" messages={errors.category} />
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="item-price" className="items-start">
              Price
            </Label>
            <Input
              id="item-price"
              type="number"
              min={0}
              step="0.01"
              required
              value={values.price}
              onChange={(e) => update("price", e.target.value)}
              {...fieldError("price")}
            />
            <FieldError id="price-error" messages={errors.price} />
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="item-reorder-level" className="items-start">
              Reorder level
            </Label>
            <Input
              id="item-reorder-level"
              type="number"
              step="1"
              min={0}
              required
              value={values.reorder_level}
              onChange={(e) => update("reorder_level", e.target.value)}
              {...fieldError("reorder_level")}
            />
            <FieldError id="reorder_level-error" messages={errors.reorder_level} />
          </div>

          <div className="flex flex-col gap-1">
            <Label className="font-normal">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={values.is_active}
                onChange={(e) => update("is_active", e.target.checked)}
                {...fieldError("is_active")}
              />{" "}
              Active
            </Label>
            <FieldError id="is_active-error" messages={errors.is_active} />
          </div>

          <div className="flex gap-2">
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving…" : submitLabel}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
