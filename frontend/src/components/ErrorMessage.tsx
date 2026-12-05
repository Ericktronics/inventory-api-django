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
