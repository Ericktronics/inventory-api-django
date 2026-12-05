import { useState, type FormEvent } from "react";
import { ApiError, type FieldErrors } from "../api/client.ts";
import { listActiveSuppliers, recordMovement, type RequestBody } from "../api/inventory.ts";
import useApi from "../hooks/useApi.ts";
import ErrorMessage, { type DisplayableError } from "./ErrorMessage.tsx";

interface MovementFormValues {
  kind: string;
  quantity: string;
  note: string;
  supplier: string;
}

const KINDS = [
  { value: "receive", label: "Receive" },
  { value: "issue", label: "Issue" },
  { value: "adjust", label: "Adjustment" },
];

const FIELD_LABELS: Record<string, string> = {
  kind: "Kind",
  quantity: "Quantity",
  note: "Note",
  supplier: "Supplier",
  non_field_errors: "Movement",
};

const EMPTY_FORM: MovementFormValues = { kind: "receive", quantity: "", note: "", supplier: "" };
const NETWORK_ERROR = new Error("Could not reach the server. Try again.");

// Only staff with the movement permission see this form; the backend enforces it too.
interface MovementFormProps {
  itemId: string | number;
  onRecorded: () => void;
}

export default function MovementForm({ itemId, onRecorded }: MovementFormProps) {
  const suppliers = useApi(listActiveSuppliers, []);
  const [form, setForm] = useState<MovementFormValues>(EMPTY_FORM);
  const [error, setError] = useState<
    (DisplayableError & { fieldErrors?: FieldErrors | null }) | null
  >(null);
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isReceive = form.kind === "receive";
  const isAdjust = form.kind === "adjust";

  function update<K extends keyof MovementFormValues>(field: K, value: MovementFormValues[K]) {
    setSaved(false);
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setSubmitting(true);
    // Supplier only applies to receive; other kinds never send it.
    const body: RequestBody = { kind: form.kind, quantity: Number(form.quantity), note: form.note };
    if (isReceive && form.supplier) body.supplier = Number(form.supplier);
    try {
      await recordMovement(itemId, body);
      setForm(EMPTY_FORM);
      setSaved(true);
      onRecorded();
    } catch (err) {
      setError(err instanceof ApiError ? err : NETWORK_ERROR);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="movement-form" aria-label="Record movement" onSubmit={handleSubmit}>
      <h2>Record movement</h2>

      <div className="field">
        <label htmlFor="movement-kind">Kind</label>
        <select
          id="movement-kind"
          value={form.kind}
          onChange={(e) => update("kind", e.target.value)}
        >
          {KINDS.map((kind) => (
            <option key={kind.value} value={kind.value}>
              {kind.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="movement-quantity">Quantity</label>
        <input
          id="movement-quantity"
          type="number"
          step="1"
          // Adjustments are signed; receive and issue must be positive.
          min={isAdjust ? undefined : 1}
          required
          value={form.quantity}
          onChange={(e) => update("quantity", e.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="movement-note">{isAdjust ? "Note (required)" : "Note"}</label>
        <input
          id="movement-note"
          type="text"
          maxLength={255}
          required={isAdjust}
          value={form.note}
          onChange={(e) => update("note", e.target.value)}
        />
      </div>

      {isReceive && (
        <>
          <div className="field">
            <label htmlFor="movement-supplier">Supplier</label>
            <select
              id="movement-supplier"
              value={form.supplier}
              onChange={(e) => update("supplier", e.target.value)}
            >
              <option value="">No supplier</option>
              {suppliers.data?.results.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
          </div>
          {suppliers.error && <ErrorMessage error={suppliers.error} />}
        </>
      )}

      {error?.fieldErrors ? (
        <ul className="field-errors">
          {Object.entries(error.fieldErrors).map(([field, messages]) => (
            <li key={field}>{`${FIELD_LABELS[field] ?? field}: ${[messages].flat().join(" ")}`}</li>
          ))}
        </ul>
      ) : (
        <ErrorMessage error={error} />
      )}
      {saved && <p role="status">Movement recorded.</p>}

      <button type="submit" disabled={submitting}>
        {submitting ? "Recording…" : "Record movement"}
      </button>
    </form>
  );
}
