import { useState } from "react";
import ErrorMessage from "./ErrorMessage.jsx";

/**
 * Create/edit form shared by the catalog admin pages.
 *
 * fields: [{ name, label, type?: "text" | "email" | "textarea" | "checkbox", required? }]
 * error: the ApiError from the last submit. Field errors show next to their input;
 * other errors show at the top of the form.
 */
export default function ResourceForm({ fields, initialValues, submitLabel, error, onSubmit, onCancel }) {
  const [values, setValues] = useState(initialValues);
  const [saving, setSaving] = useState(false);

  const fieldError = (name) => error?.fieldErrors?.[name]?.[0];

  function update(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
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
                  onChange={(event) => update(field.name, event.target.checked)}
                />{" "}
                {field.label}
              </label>
              {message && <span className="field-error">{message}</span>}
            </div>
          );
        }

        const value = values[field.name] ?? "";
        const onChange = (event) => update(field.name, event.target.value);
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
