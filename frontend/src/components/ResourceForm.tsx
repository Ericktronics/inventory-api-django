import { useState, type ChangeEvent, type FormEvent } from "react";
import type { FieldErrors } from "../api/client.ts";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import ErrorMessage, { type DisplayableError } from "./ErrorMessage.tsx";

/**
 * Create/edit form shared by the catalog admin pages.
 *
 * fields: [{ name, label, type?: "text" | "email" | "textarea" | "checkbox", required? }]
 * error: the ApiError from the last submit. Field errors show next to their input;
 * other errors show at the top of the form.
 */
export interface ResourceField {
  name: string;
  label: string;
  type?: "text" | "email" | "textarea" | "checkbox";
  required?: boolean;
}

export type ResourceValues = Record<string, string | boolean | null | undefined>;

interface ResourceFormProps {
  fields: ResourceField[];
  initialValues: ResourceValues;
  submitLabel: string;
  error?: (DisplayableError & { fieldErrors?: FieldErrors | null }) | null;
  onSubmit: (values: ResourceValues) => Promise<unknown> | unknown;
  onCancel: () => void;
}

export default function ResourceForm({
  fields,
  initialValues,
  submitLabel,
  error,
  onSubmit,
  onCancel,
}: ResourceFormProps) {
  const [values, setValues] = useState<ResourceValues>(initialValues);
  const [saving, setSaving] = useState(false);

  const fieldError = (name: string): string | undefined => {
    const messages = error?.fieldErrors?.[name];
    return Array.isArray(messages) ? String(messages[0]) : undefined;
  };

  function update(name: string, value: string | boolean) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      await onSubmit(values);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="mb-4">
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {!error?.fieldErrors && <ErrorMessage error={error} />}
          {fields.map((field) => {
            const id = `field-${field.name}`;
            const message = fieldError(field.name);
            const common = { id, name: field.name, required: field.required, disabled: saving };

            if (field.type === "checkbox") {
              return (
                <div className="flex flex-col gap-1" key={field.name}>
                  <Label className="font-normal">
                    <input
                      {...common}
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={Boolean(values[field.name])}
                      onChange={(event: ChangeEvent<HTMLInputElement>) =>
                        update(field.name, event.target.checked)
                      }
                    />{" "}
                    {field.label}
                  </Label>
                  {message && (
                    <span className="field-error text-sm text-destructive">{message}</span>
                  )}
                </div>
              );
            }

            const value = String(values[field.name] ?? "");
            const onChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
              update(field.name, event.target.value);
            return (
              <div className="flex flex-col gap-1" key={field.name}>
                <Label htmlFor={id} className="items-start">
                  {field.label}
                </Label>
                {field.type === "textarea" ? (
                  <Textarea {...common} value={value} onChange={onChange} />
                ) : (
                  <Input
                    {...common}
                    type={field.type ?? "text"}
                    value={value}
                    onChange={onChange}
                    aria-invalid={message ? true : undefined}
                  />
                )}
                {message && <span className="field-error text-sm text-destructive">{message}</span>}
              </div>
            );
          })}
          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>
              {submitLabel}
            </Button>
            <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
