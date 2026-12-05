import { useState } from "react";
import { ApiError } from "../api/client.js";
import { listActiveSuppliers, recordMovement } from "../api/inventory.js";
import useApi from "../hooks/useApi.js";
import ErrorMessage from "./ErrorMessage.jsx";

const KINDS = [
  { value: "receive", label: "Receive" },
  { value: "issue", label: "Issue" },
  { value: "adjust", label: "Adjustment" },
];

const FIELD_LABELS = {
  kind: "Kind",
  quantity: "Quantity",
  note: "Note",
  supplier: "Supplier",
  non_field_errors: "Movement",
};

const EMPTY_FORM = { kind: "receive", quantity: "", note: "", supplier: "" };
const NETWORK_ERROR = new Error("Could not reach the server. Try again.");

// Only staff with the movement permission see this form; the backend enforces it too.
export default function MovementForm({ itemId, onRecorded }) {
  const suppliers = useApi(listActiveSuppliers, []);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isReceive = form.kind === "receive";
  const isAdjust = form.kind === "adjust";

  function update(field, value) {
    setSaved(false);
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setSubmitting(true);
    // Supplier only applies to receive; other kinds never send it.
    const body = { kind: form.kind, quantity: Number(form.quantity), note: form.note };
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
    <form aria-label="Record movement" onSubmit={handleSubmit}>
      <h2>Record movement</h2>

      <label htmlFor="movement-kind">Kind</label>
      <select id="movement-kind" value={form.kind} onChange={(e) => update("kind", e.target.value)}>
        {KINDS.map((kind) => (
          <option key={kind.value} value={kind.value}>
            {kind.label}
          </option>
        ))}
      </select>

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

      <label htmlFor="movement-note">{isAdjust ? "Note (required)" : "Note"}</label>
      <input
        id="movement-note"
        type="text"
        maxLength={255}
        required={isAdjust}
        value={form.note}
        onChange={(e) => update("note", e.target.value)}
      />

      {isReceive && (
        <>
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
          {suppliers.error && <ErrorMessage error={suppliers.error} />}
        </>
      )}

      {error?.fieldErrors ? (
        <ul className="field-errors">
          {Object.entries(error.fieldErrors).map(([field, messages]) => (
            <li key={field}>
              {`${FIELD_LABELS[field] ?? field}: ${[messages].flat().join(" ")}`}
            </li>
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
