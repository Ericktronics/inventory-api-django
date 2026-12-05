import type { FieldErrors } from "../api/client.ts";

export interface DisplayableError {
  detail?: string;
  message?: string;
}

export default function ErrorMessage({ error }: { error?: DisplayableError | null }) {
  if (!error) return null;
  const message = error.detail || error.message || "Something went wrong.";
  return (
    <p role="alert" className="error">
      {message}
    </p>
  );
}

// Narrows a caught or stored `unknown` error to something ErrorMessage can show.
export function toDisplayable(
  error: unknown,
): (DisplayableError & { fieldErrors?: FieldErrors | null }) | null {
  if (!error) return null;
  if (error instanceof Error) return error;
  return {};
}
