import { useState, type FormEvent } from "react";
import { ApiError, type FieldErrors } from "../api/client.ts";
import { listActiveSuppliers, recordMovement, type RequestBody } from "../api/inventory.ts";
import useApi from "../hooks/useApi.ts";
import ErrorMessage, { type DisplayableError } from "./ErrorMessage.tsx";
import { Alert, AlertDescription } from "./ui/alert.tsx";
import { Button } from "./ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card.tsx";
import { Input } from "./ui/input.tsx";
import { Label } from "./ui/label.tsx";

const SELECT_CLASS =
  "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 dark:bg-input/30";
// Base form rules cap forms at 480px and centre labels; override them so fields fill the card.
const FORM_CLASS = "!max-w-none w-full text-left";
const FIELD_CLASS = "flex w-full flex-col gap-2 text-left";
const LABEL_CLASS = "items-start text-left";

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
    <Card>
      <form aria-label="Record movement" className={FORM_CLASS} onSubmit={handleSubmit}>
        <CardHeader>
          <CardTitle className="text-xl">Record movement</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className={FIELD_CLASS}>
            <Label htmlFor="movement-kind" className={LABEL_CLASS}>
              Kind
            </Label>
            <select
              className={SELECT_CLASS}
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

          <div className={FIELD_CLASS}>
            <Label htmlFor="movement-quantity" className={LABEL_CLASS}>
              Quantity
            </Label>
            <Input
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

          <div className={FIELD_CLASS}>
            <Label htmlFor="movement-note" className={LABEL_CLASS}>
              {isAdjust ? "Note (required)" : "Note"}
            </Label>
            <Input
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
              <div className={FIELD_CLASS}>
                <Label htmlFor="movement-supplier" className={LABEL_CLASS}>
                  Supplier
                </Label>
                <select
                  className={SELECT_CLASS}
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
            <Alert variant="destructive">
              <AlertDescription>
                <ul className="list-disc pl-5">
                  {Object.entries(error.fieldErrors).map(([field, messages]) => (
                    <li
                      key={field}
                    >{`${FIELD_LABELS[field] ?? field}: ${[messages].flat().join(" ")}`}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          ) : (
            <ErrorMessage error={error} />
          )}
          {saved && (
            <p role="status" className="text-sm text-muted-foreground">
              Movement recorded.
            </p>
          )}

          <Button type="submit" disabled={submitting} className="self-start">
            {submitting ? "Recording…" : "Record movement"}
          </Button>
        </CardContent>
      </form>
    </Card>
  );
}
