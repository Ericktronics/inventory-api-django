export default function ErrorMessage({ error }) {
  if (!error) return null;
  const message = error.detail || error.message || "Something went wrong.";
  return <p role="alert" className="error">{message}</p>;
}
