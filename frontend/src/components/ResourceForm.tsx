import { useState, type ChangeEvent, type FormEvent } from "react";
import type { FieldErrors } from "../api/client.ts";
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
    <form onSubmit={handleSubmit} className="resource-form">
      {!error?.fieldErrors && <ErrorMessage error={error} />}
      {fields.map((field) => {
        const id = `field-${field.name}`;
        const message = fieldError(field.name);
        const common = { id, name: field.name, required: field.required, disabled: saving };

        if (field.type === "checkbox") {
          return (
            <div className="form-row" key={field.name}>
              <label>
                <input
                  {...common}
                  type="checkbox"
                  checked={Boolean(values[field.name])}
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    update(field.name, event.target.checked)
                  }
                />{" "}
                {field.label}
              </label>
              {message && <span className="field-error">{message}</span>}
            </div>
          );
        }

        const value = String(values[field.name] ?? "");
        const onChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
          update(field.name, event.target.value);
        return (
          <div className="form-row" key={field.name}>
            <label htmlFor={id}>{field.label}</label>
            {field.type === "textarea" ? (
              <textarea {...common} value={value} onChange={onChange} />
            ) : (
              <input {...common} type={field.type ?? "text"} value={value} onChange={onChange} />
            )}
            {message && <span className="field-error">{message}</span>}
          </div>
        );
      })}
      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {submitLabel}
        </button>
        <button type="button" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}
